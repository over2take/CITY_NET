// Selling things back to a shop.
//
// Works out what a basket is worth and what the sheet should look like afterwards, and
// does neither of those from anything the client said. The window sends "this catalogue,
// this id, this many"; ownership is re-derived here from the sheet itself, and the price
// comes from the book table and the shop's rate.
//
// Pure, like purchase.js: it takes a sheet and hands back a payout and a patch. Nothing
// here touches a database or a socket, so every rule below can be argued with in a test.

const owned = require('./owned');
// The merged catalogue: built-in tables plus whatever a GM uploaded. An uploaded item
// sells for its uploaded price, the same way it was bought for it.
const prices = require('./catalogueStore');
const buyback = require('./buyback');

const sheetSlots = require('./sheetSlots');
const { knowsSheet } = require('./availability');
const customSystems = require('../systemBuilder/runtime');
const { installedNames } = require('../systemBuilder/items');
const { sellRefusal, taughtBy } = require('./spellTrade');

/**
 * Every field one weapon or vehicle row owns, for the system this sheet belongs to.
 *
 * Read from sheetSlots.js, which is generated from the sheet templates, rather than written
 * down here. The hand-written list this replaced was CWN-only and wrong even for CWN: it
 * cleared mount columns a vehicle does not have (range, mag, notes), missed the ones it does
 * (type, skill, atk) and missed the fittings, so selling a car left half of it on the sheet.
 * A Cyberpunk RED weapon has a `rof` no CWN list would ever have cleared.
 *
 * Cleared together or not at all, and a vehicle takes its mounted guns with it - a sheet
 * describing weapons bolted to nothing is worse than either.
 */
const weaponFields = (system, i) => sheetSlots.rowFields(system, 'weapon', i);
const vehicleFields = (system, i) => sheetSlots.rowFields(system, 'vehicle', i);

/**
 * What one line is worth, and what emptying it does to the sheet.
 *
 * Places are consumed in the order `ownedItems` found them, which is stable but otherwise
 * arbitrary - there is no rule in the book about which of two identical pistols you hand
 * over, and inventing one would be inventing a rule.
 */
const takeFrom = (line, wanted, state) => {
  let left = wanted;
  for (const at of line.at) {
    if (left <= 0) break;
    const take = Math.min(left, at.qty);

    if (at.source === owned.SOURCES.INVENTORY) {
      const row = state.inventory[at.index];
      if (!row) continue;
      const have = Math.max(1, Math.floor(Number(row.qty) || 1));
      const next = have - take;
      // A row that reaches zero goes entirely, rather than sitting there reading x0.
      if (next <= 0) state.inventoryDropped.add(at.index);
      else row.qty = next;
    } else if (at.source === owned.SOURCES.WEAPON) {
      weaponFields(state.system, at.slot).forEach((f) => { state.patch[f] = ''; });
    } else if (at.source === owned.SOURCES.STASH) {
      state.stashDropped.add(at.index);
    } else if (at.source === owned.SOURCES.CYBERWARE) {
      state.cyberDropped.add(at.index);
      /**
       * Chrome coming out of a body, counted so somebody can be told.
       *
       * The book puts surgery and a complications roll on removal and this app models
       * neither, so the sale itself is clean - the row goes, the strain goes with it, and
       * nothing is rolled. That is a gap the table has to fill, and it is only fillable if
       * the player is told it exists rather than finding out later that their doctor never
       * got involved.
       */
      if (at.placed) state.fromBody += take;
    } else if (at.source === owned.SOURCES.VEHICLE) {
      vehicleFields(state.system, at.slot).forEach((f) => { state.patch[f] = ''; });
    }

    left -= take;
  }
  return wanted - left;
};

/**
 * Work out a whole basket at once.
 *
 * Returns `{ ok: true, payout, patch, sold }` or `{ ok: false, reason, itemId }`. The
 * patch is a flat object of sheet fields to write, which is the shape the sheet mutation
 * already takes.
 *
 * `reason` is one of:
 *   'no_system' - no known game system, so nobody can say which fields a row owns
 *   'empty'     - nothing in the basket
 *   'not_sold'  - this shop does not deal in that catalogue
 *   'not_owned' - they do not have that many of it
 *   'not_bought' - a custom system's item shops don't buy back, or a spell learned from a class (9d3e), `message` why
 *   'installed' - a custom system's item installed in them (7e4): its line is kept until it is removed
 *
 * An unpriced item - homebrew, a renamed row, a quest item - is sellable for nothing
 * rather than refused. That is a deliberate call: the player gets it off their sheet and
 * the GM settles up directly, which is what a GM would do at a table anyway.
 */
const planSale = ({ data, items, catalogues, locationPct, globalPct, system }) => {
  /**
   * The system is required, not defaulted.
   *
   * It decides which fields a sold weapon or vehicle takes with it. Guessing CWN for a
   * Cyberpunk RED sheet would clear CWN's ten weapon fields and leave `rof` behind, which is
   * exactly the half-deleted row this module exists to prevent. Better to refuse.
   */
  if (!knowsSheet(system)) return { ok: false, reason: 'no_system' };
  if (!Array.isArray(items) || items.length === 0) return { ok: false, reason: 'empty' };

  const pct = buyback.buybackPct(locationPct, globalPct);
  const lines = owned.ownedItems(data, system);
  // A custom system's items installed (7e4): their lines stay, and no shop buys them.
  const definition = customSystems.definitionOf(system);
  const installed = definition ? installedNames(definition, data) : new Set();
  const taught = definition ? taughtBy(definition, data) : null;
  const byKey = new Map(lines.map((l) => [l.key, l]));

  const state = {
    system,
    patch: {},
    inventory: owned.readJsonRows(data && data[owned.INVENTORY_FIELD])
      .map((r) => (r && typeof r === 'object' ? { ...r } : r)),
    inventoryDropped: new Set(),
    stashDropped: new Set(),
    cyberDropped: new Set(),
    /** How many pieces came out of a body, for the surgery warning. */
    fromBody: 0,
  };

  let payout = 0;
  const sold = [];
  /** Guards against the same line appearing twice in one basket and being paid twice. */
  const takenSoFar = new Map();

  for (const raw of items) {
    const catalogue = raw && raw.catalogue ? String(raw.catalogue) : null;
    const id = raw && raw.id ? String(raw.id) : null;
    const key = catalogue && id ? `${catalogue}/${id}` : `?/${prices.normaliseName(raw && raw.label)}`;
    const want = Math.max(0, Math.floor(Number(raw && raw.qty) || 0));
    if (want <= 0) continue;

    // A shop only buys what it sells. Unpriced things have no catalogue and are taken
    // anywhere, since no storefront is the right one for a quest item.
    if (catalogue && !catalogues.includes(catalogue)) {
      return { ok: false, reason: 'not_sold', itemId: id };
    }

    const line = byKey.get(key);
    const already = takenSoFar.get(key) || 0;
    if (!line || line.qty - already < want) {
      return { ok: false, reason: 'not_owned', itemId: id || key };
    }
    if (installed.has(String(line.label || '').trim().toLowerCase())) return { ok: false, reason: 'installed', itemId: id || key };
    const no = definition ? sellRefusal(definition, data, line, taught) : null;
    if (no) return { ok: false, reason: 'not_bought', itemId: id || key, message: `${line.label}: ${no.toLowerCase()}.` };
    takenSoFar.set(key, already + want);

    // Priced from the book table on this side, never from anything the client sent.
    // One-of-a-kind items too (8a7a3c2): kept out of the shops, bought back at their own price.
    const unit = catalogue && id ? prices.sellPriceOf(catalogue, id) : null;
    const each = buyback.buybackValue(unit, pct);
    payout += each * want;
    sold.push({ catalogue, id, label: line.label, qty: want, each });
  }

  if (sold.length === 0) return { ok: false, reason: 'empty' };

  // Emptying happens only once the whole basket has been checked, so a basket that fails
  // half way leaves the sheet untouched.
  for (const entry of sold) {
    const key = entry.catalogue && entry.id
      ? `${entry.catalogue}/${entry.id}`
      : `?/${prices.normaliseName(entry.label)}`;
    takeFrom(byKey.get(key), entry.qty, state);
  }

  if (state.inventoryDropped.size || state.inventory.some((r, i) => r && !state.inventoryDropped.has(i))) {
    state.patch[owned.INVENTORY_FIELD] = JSON.stringify(
      state.inventory.filter((_r, i) => !state.inventoryDropped.has(i)),
    );
  }
  if (state.stashDropped.size) {
    const stash = owned.readJsonRows(data && data[owned.STASH_FIELD]);
    state.patch[owned.STASH_FIELD] = JSON.stringify(
      stash.filter((_r, i) => !state.stashDropped.has(i)),
    );
  }
  if (state.cyberDropped.size) {
    const rows = Array.isArray(data && data.cyberware) ? data.cyberware : [];
    state.patch.cyberware = rows.filter((_r, i) => !state.cyberDropped.has(i));
  }

  return {
    ok: true,
    payout,
    patch: state.patch,
    sold,
    pct,
    /**
     * How many pieces of installed chrome this sale took out of a body.
     *
     * Reported rather than acted on: the app does not model extraction surgery, so this
     * is what lets a window say so before the player clicks, and say so again on the
     * receipt. Zero for a sale that touched nothing installed.
     */
    fromBody: state.fromBody,
  };
};

module.exports = { planSale, weaponFields, vehicleFields };
