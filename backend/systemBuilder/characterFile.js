// A character as a file (Phase 9; approved mockup docs/mockups/dead-characters.html, section 4, 2026-12-22): EXPORT saves one at
// the level they are now, with full health and fully rested, any time, and IMPORT reads it back unchanged.
//
//   { citynet_character: 1, system: { id, origin, name, version }, saved, name, sheet, health: { max }, armor: { melee, ranged }, money }
//
// IMPORT's other ways in (sheetImport.js) read what a player fills in on a form. This is the whole sheet: the picks and what
// was picked under them, spells learned, what is worn, increases, levels gained, gear with its own columns. What belongs to
// the table and not the character stays behind (TABLE_KEYS): the turn, a called rest, conditions and what they changed, a
// seat in a vehicle. So do the values a sheet only shows (health, cash), which live on the token and in the bank: the
// maximum and the armor class are written beside the sheet, and the money only in words, as it is never paid in.
//
// FULLY RESTED is every rest the game has, taken until nothing moves: what a rest refills is full, and what none does stays
// as it is. A number with no maximum that every rest adds to (days since something) counts rests, and is left alone. No marks are rolled for (IMPROVE BY USE): a file isn't a night's sleep, so they are kept.
//
// The file is trusted, as the table is (the user, 2026-12-22), but read with care: only the shapes a sheet holds, so a file
// edited by hand can be wrong about a character and never break the page.
//
// Pure: the table's half is sheets/characterFile.js.

const { restOn, fullHealth } = require('./resting');
const { restsOf, reachOf } = require('./rests');
const { fieldsOf, effectiveSheet } = require('./sheet');
const { ownWords } = require('./terms');
const { creatingNow, CREATING_KEY } = require('./creation');
const { heldOf } = require('./choices');
const { conditionsOf } = require('./conditions');
const { linesOf } = require('./itemTypes');
const { MARKS_KEY } = require('./improveByUse');

/** What a file is known by, and the only version there is. */
const FORMAT = 'citynet_character';
const VERSION = 1;
/** The longest file read: a full sheet is a few tens of thousands of characters. */
const MOST = 600000;
const NAME_MOST = 80;

/**
 * What the sheet keeps for the table, or works out again on every save: never in a file, nor taken from one, as only OWN_KEYS
 * are. A key new to the sheet goes in one or the other (a test looks for any in neither, which a file would quietly lose).
 */
const TABLE_KEYS = ['_token_max', '_band_condition', '_conditions_applied', '_condition_values', '_rest_call', '_turn', '_hp_temp', '_health', '_worked', '_revealed', '_defense_adjust', '_own_numbers'];
/** Which vehicle they sit in (sheets/vehicleState.js OCCUPANCY_FIELDS, held equal by a test). */
const SEAT_KEYS = ['in_vehicle', 'ride_owner', 'ride_vehicle', 'vehicle_seat'];
/** What stays with the player as they are brought a character: their seat, and how their portrait is drawn, as it stays too. */
const STAYS = [...SEAT_KEYS, 'portrait_shadow_filter'];
/** The character's own under a name starting with _, and the shape each takes: 'n' a whole number, 'o' an object, 'l' a list or object. */
const OWN_KEYS = {
  _choices: 'o', _creating: 'o', _gauges: 'o', _health_base: 'o', _health_levels: 'o', _increases: 'l', _learned: 'l', _leveling: 'o', _levels_owed: 'n', _luck: 'n', _marks: 'l',
  _max_adjust: 'n', _pools: 'o', _recovery: 'o', _resistances: 'l', _rolled: 'o', _slots: 'o', _spent: 'l', _uses: 'o', _use_materials: 'l', _worn: 'l', _xp: 'n',
};
/** Rests are taken over and over until a whole round of them moves nothing: at most this many rounds. */
const ROUNDS = 60;

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const fits = (shape, v) => (shape === 'n' ? Number.isInteger(v) : shape === 'o' ? isPlainObject(v) : isPlainObject(v) || Array.isArray(v));
const scalar = (v) => v === null || ['string', 'number', 'boolean'].includes(typeof v);

/** A sheet's own fields that only show what lives elsewhere: HP, AC, cash. */
const elsewhere = (definition) => new Set(fieldsOf(effectiveSheet(definition)).filter((f) => f && typeof f.source === 'string').map((f) => f.id));

/** The gear as a sheet keeps it, lines that aren't lines left out; as text or a list, as it came. */
const gearFrom = (value) => {
  if (typeof value !== 'string' && !Array.isArray(value)) return undefined;
  const rows = linesOf({ inventory: value }).filter((r) => typeof r.name === 'string');
  return Array.isArray(value) ? rows : JSON.stringify(rows);
};

/** Only what is the character's own, in the shapes a sheet holds. */
const ownOnly = (definition, data) => {
  const shown = elsewhere(definition);
  const out = {};
  for (const [k, v] of Object.entries(isPlainObject(data) ? data : {})) {
    if (k === '__proto__' || STAYS.includes(k) || shown.has(k)) continue;
    if (k.startsWith('_')) { if (OWN_KEYS[k] && fits(OWN_KEYS[k], v)) out[k] = v; continue; }
    if (k === 'inventory') { const gear = gearFrom(v); if (gear !== undefined) out[k] = gear; continue; }
    if (scalar(v)) out[k] = v;
  }
  return out;
};

/** What this game calls its health: the model's own word, or the system's HP. */
const healthWord = (definition) => {
  const { health } = reachOf(definition);
  const { hp } = ownWords(definition);
  return (health && health.label) || (hp && hp.short) || 'HP';
};

/**
 * The character fully rested: { sheet, token, changes }. `work` works the sheet's formulas out, as a save does. `changes`
 * are what moved, [{ label, from, to }], health first.
 */
const rested = (definition, data, token, work) => {
  const { [MARKS_KEY]: marks, ...unmarked } = data;
  let sheet = work({ ...unmarked });
  const moved = new Map();
  const note = (c) => moved.set(c.what, { label: c.label, from: moved.has(c.what) ? moved.get(c.what).from : c.from, to: c.to });
  const reach = reachOf(definition);
  let t = token ? { current: num(token.current), max: num(token.max), temp: Math.max(0, num(token.temp)) } : null;
  if (reach.health && reach.health.model !== 'none') {
    const before = t ? t.current : 0;
    const full = fullHealth(reach.health, t || {}, sheet);
    sheet = work({ ...sheet, ...full.patch });
    if (t) {
      t = full.token;
      note({ what: 'health', label: healthWord(definition), from: before, to: t.current });
      if (num(token.temp) > 0) note({ what: 'temp', label: 'TEMP', from: num(token.temp), to: 0 });
    }
  }
  const rests = restsOf(definition);
  // The highest each die can show, so what one refills by dice is full at once.
  const high = () => 1 - 2 ** -32;
  const start = sheet;
  const counting = new Set();
  for (let round = 0; round < ROUNDS; round += 1) {
    const before = sheet;
    for (const r of rests) {
      const done = restOn({ definition, restId: r.id, sheet, token: t, conditions: [], rng: high });
      if (!done.ok) continue;
      done.changes.forEach(note);
      sheet = work({ ...sheet, ...done.sheetPatch });
    }
    // Still going up the second time with nothing to stop it: it counts rests.
    if (round > 0) for (const [id, max] of reach.numbers) if (!max && num(sheet[id]) > num(before[id])) counting.add(id);
    if (counting.size) {
      sheet = work({ ...sheet, ...Object.fromEntries([...counting].map((id) => [id, start[id] ?? 0])) });
      counting.forEach((id) => moved.delete(id));
    }
    if (JSON.stringify(sheet) === JSON.stringify(before)) break;
  }
  return { sheet: marks === undefined ? sheet : { ...sheet, [MARKS_KEY]: marks }, token: t, changes: [...moved.values()].filter((c) => c.from !== c.to) };
};

/** What a character is, in a few words: "SOLDIER 4, MAGE 1", from what they hold in the lists with levels; blank with none. */
const isWords = (definition, sheet) => heldOf(definition, sheet)
  .filter((p) => p.active && p.list.levelled === true && Number.isInteger(p.level))
  .map((p) => `${String(p.option.label || p.option.id).toUpperCase()} ${p.level}`).join(', ');

const nameOf = (sheet, or) => (typeof sheet.name === 'string' && sheet.name.trim() ? sheet.name.trim().slice(0, NAME_MOST) : or);

/** A file's own name: "wren.json". */
const fileName = (name) => `${String(name).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'character'}.json`;

/**
 * A character's file. `system` { id, origin, name, version }; `data` their sheet; `token` { current, max, temp, melee, ranged,
 * conditions: [{ id }], down } or null with none on the map; `money` their balances in words. Answers { ok: true, file, name, is, rows } with
 * what the window compares, [{ label, now, file }], or { ok: false, error }.
 */
const buildFile = (definition, { system, data, token = null, money = [], who = 'Character', saved = new Date().toISOString(), work = (d) => d }) => {
  if (creatingNow(definition, data)) return { ok: false, error: 'Finish making them first' };
  // Without the table's own first, so a condition's change isn't saved as theirs.
  const { sheet, token: t, changes } = rested(definition, ownOnly(definition, data), token, work);
  const own = ownOnly(definition, sheet);
  const name = nameOf(own, who);
  const names = new Map(conditionsOf(definition).map((c) => [c.id, c.name]));
  const on = (token ? token.conditions || [] : []).map((c) => names.get(c.id) || c.id);
  const rows = [
    ...changes.map((c) => ({ label: c.label, now: String(c.from), file: String(c.to) })),
    ...(token && token.down ? [{ label: 'DOWN', now: 'YES', file: 'NO' }] : []),
    ...(on.length ? [{ label: 'CONDITIONS', now: on.join(', '), file: 'NONE' }] : []),
    ...(money.length ? [{ label: 'MONEY', now: money.join(', '), file: 'WRITTEN DOWN, NOT PAID IN' }] : []),
  ];
  return {
    ok: true,
    name,
    is: isWords(definition, own),
    rows,
    file: {
      [FORMAT]: VERSION,
      system,
      saved,
      name,
      sheet: own,
      ...(t && t.max > 0 ? { health: { max: t.max } } : {}),
      ...(token && Number.isInteger(token.melee) ? { armor: { melee: token.melee, ranged: Number.isInteger(token.ranged) ? token.ranged : null } } : {}),
      ...(money.length ? { money } : {}),
    },
  };
};

/** Whether something read as JSON is a character's file, well made or not. */
const isFile = (raw) => isPlainObject(raw) && raw[FORMAT] !== undefined;

const sameWords = (a, b) => typeof a === 'string' && typeof b === 'string' && a.trim().toLowerCase() === b.trim().toLowerCase();

/** A whole number in range, or null. */
const whole = (v, most) => (Number.isInteger(v) && v >= 0 && v <= most ? v : null);

/**
 * A file read for the game here, `system` { id, origin, name, version }: { ok: true, name, is, sheet, max, armor, money, items, from }, or
 * { ok: false, error }. A game is the same by its id, by where it came from, or by its name.
 */
const readFile = (definition, raw, system) => {
  if (!isFile(raw)) return { ok: false, error: 'That isn\'t a CITY_NET character' };
  if (raw[FORMAT] !== VERSION) return { ok: false, error: 'That character was saved by a newer CITY_NET' };
  if (!isPlainObject(raw.sheet)) return { ok: false, error: 'That file has no character in it' };
  if (JSON.stringify(raw).length > MOST) return { ok: false, error: 'That file is too big to be a character' };
  const from = isPlainObject(raw.system) ? raw.system : {};
  const ids = [from.id, from.origin].filter((x) => typeof x === 'string' && x);
  if (!ids.some((x) => x === system.id || x === system.origin) && !sameWords(from.name, system.name)) {
    return { ok: false, error: `That character is from ${typeof from.name === 'string' && from.name.trim() ? from.name.trim().slice(0, NAME_MOST).toUpperCase() : 'another game'}. This table plays ${String(system.name).toUpperCase()}` };
  }
  const sheet = ownOnly(definition, raw.sheet);
  // Only a finished one: the flow's halfway place is no use without the table it was rolled at.
  if (creatingNow(definition, sheet)) delete sheet[CREATING_KEY];
  const armor = isPlainObject(raw.armor) && whole(raw.armor.melee, 99) !== null ? { melee: raw.armor.melee, ranged: whole(raw.armor.ranged, 99) } : null;
  const max = isPlainObject(raw.health) ? whole(raw.health.max, 99999) : null;
  return {
    ok: true,
    name: nameOf(sheet, 'Character'),
    is: isWords(definition, sheet),
    sheet,
    max: max || null,
    hp: healthWord(definition),
    armor,
    money: (Array.isArray(raw.money) ? raw.money : []).filter((m) => typeof m === 'string').slice(0, 20).map((m) => m.slice(0, 60)),
    items: linesOf(sheet).length,
    version: Number.isInteger(from.version) ? from.version : null,
  };
};

module.exports = { FORMAT, VERSION, MOST, TABLE_KEYS, SEAT_KEYS, STAYS, OWN_KEYS, ownOnly, rested, buildFile, isFile, readFile, fileName, isWords, healthWord };
