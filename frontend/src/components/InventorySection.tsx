import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { themeRoot } from '../utils/themeRoot';
import { bookOf } from '../sheets/spellbook';
import { SpellbookWindow } from './SpellbookWindow';
import type { SheetSection, SheetData, SheetFieldValue } from '../sheets/types';
import {
  INVENTORY_FIELD, CARRY_STATES, readInventory, writeInventory, blankItem, itemEnc,
  type InventoryItem,
} from '../sheets/inventory';
import { equippedLine, itemLines, itemsWorkedOn, gearRow, slotCounters, installCounters, countersInUse, itemUses, withSpellsSaid, type ItemsShown, type ItemAction } from '../sheets/gearItems';
import { workedOn, type ChoicesAction } from '../sheets/choicesShown';
import { GearItemLine, GearSlots } from './GearItemLine';
import { GearTypeTables } from './GearTypeTables';
import { typesOf, type GearCount } from '../sheets/gearTypes';
import { poolsWorkedOn, poolLines, waysToPay, castDamageColumn, healColumn, castHitColumn, spendThenHeal, type CastAction, type CastAnswer } from '../sheets/casting';
import { materialsOfLine, castUseBox } from '../sheets/materials';
import { CastingBand } from './CastingBand';

// Everything a character carries that is not a weapon.
//
// Structured rows rather than the textarea every system had, because a textarea cannot be
// counted: ammunition, stims, rations and rope all have quantities, and Encumbrance has to
// add them up.
//
// Weapons stay in their own section - they carry combat stats and feed the attack picker -
// but share this vocabulary, so Readied and Stowed mean one thing across the whole sheet.
//
// Its own file because SheetRenderer is long enough, and because this is the first sheet
// feature in a while that belongs to every system rather than to Cities Without Number.

const input: React.CSSProperties = {
  background: 'color-mix(in srgb, var(--black) 50%, transparent)',
  border: '1px solid var(--green)',
  color: 'var(--green)',
  fontFamily: 'inherit',
  fontSize: '0.7rem',
  padding: '1px 4px',
  width: '100%',
  boxSizing: 'border-box',
};

const heading: React.CSSProperties = {
  fontSize: '0.55rem', opacity: 0.65, letterSpacing: '1px',
};

/**
 * An extra button on the rows that want one.
 *
 * Generic on purpose. This table is on all four systems and the only thing that needs a
 * per-row button so far is a Cities Without Number drug, so the rule about which rows get
 * one and what pressing it does is supplied from outside rather than known in here.
 */
export interface RowAction {
  label: string;
  /** Nothing is drawn for a row this returns null for. */
  applies: (item: InventoryItem) => boolean;
  enabled: (item: InventoryItem) => boolean;
  /** Tooltip, and the whole explanation when the button is disabled. */
  title: (item: InventoryItem) => string;
  onAct: (index: number) => void;
}

interface Props {
  section: SheetSection;
  data: SheetData;
  readOnly: boolean;
  /**
   * Read-only, but played (2026-12-15, the user: a player given an NPC may use it, not change it): WEAR, ATTUNE, PREPARE, CAST, its
   * pools and uses as on one's own sheet; its lines, and what is installed, the GM's.
   */
  useOnly?: boolean;
  onFieldChange: (fieldId: string, value: SheetFieldValue) => void;
  /** Buttons the rows may carry. The first that applies to a row is the one drawn, so a
   *  drug offers CONSUME and a skillplug offers LOAD without either knowing about the
   *  other. */
  rowActions?: RowAction[];
  /** A custom system's items and slots (7e3b): a line of an item's name gets WEAR and ATTUNE under it. */
  itemsShown?: ItemsShown;
  /** The viewer is the GM: ATTUNE ANYWAY, and this character's own count of a slot. */
  gm?: boolean;
  /** Asks the server to wear, take off, attune or end an item, or set a slot's count (the itemAction socket). */
  onItem?: (action: ItemAction) => void;
  /** Ticks an item feature's uses, as the CHOICES block does. */
  onChoices?: (action: ChoicesAction) => void;
  /** Why the server last refused one of those. */
  refused?: string | null;
  /** A line of gear's DAMAGE or DICE rolled (8a3b). */
  onGearRoll?: (line: number, column: string, above?: number, aim?: boolean) => Promise<import('../sheets/casting').GearRollAnswer | null> | void;
  /** A line's DAMAGE or DICE read as typed (8a3c2). */
  onReadGearDice?: (text: string) => Promise<import('../sheets/gearDice').GearDiceRead | null>;
  /** Every line's DAMAGE and DICE read at once, for their worked-out numbers (8e1). */
  onReadGearLines?: (texts: string[]) => Promise<import('../sheets/gearDice').GearDiceRead[] | null>;
  /** A line's COUNT spent by its button or reloaded (8a4b). */
  onGearCount?: GearCount;
  /** PLAYERS CHANGE GEAR off at this table, for a player (G6b): the columns shown but not changed. */
  columnsLocked?: boolean;
  /** A spell cast (9d3c, the castFromPool socket), answered by the server; its DAMAGE is rolled after. */
  onCast?: (action: CastAction) => Promise<CastAnswer | null>;
  /** The game's rests by name, for when each casting pool comes back. */
  rests?: { id: string; name: string }[];
}

export function InventorySection({ section, data, readOnly, useOnly = false, onFieldChange, rowActions, itemsShown: gameItems, gm = false, onItem, onChoices, refused, onGearRoll, onReadGearDice, onReadGearLines, onGearCount, columnsLocked = false, onCast, rests = [] }: Props) {
  const items = readInventory(data);
  const still = readOnly && !useOnly;
  // A system's items (7e3b): which line draws which, and what the last save worked out.
  const worked = itemsWorkedOn(data as Record<string, unknown>);
  // A spell's HIT from this character's class, and its DC (9d6e3a).
  const itemsShown = withSpellsSaid(gameItems, worked);
  const lineItems = itemLines(itemsShown, items);
  const worksOut = workedOn(data as Record<string, unknown>);
  const uses = lineItems.size ? worksOut.uses : {};
  // Only the slots and installs something on this sheet uses (2026-11-22): no STRAIN on a sorcerer with no cyberware.
  const using = countersInUse(lineItems, worked);
  const counters = slotCounters(itemsShown, worked).filter((c) => using.has(c.id));
  const installs = installCounters(itemsShown, worked).filter((c) => using.has(c.id));
  // The casting pools (9d3c): the band over the gear, and what pays for a spell's CAST.
  const pools = poolsWorkedOn(data as Record<string, unknown>);
  // SPELLBOOK.EXE (9d3d): every spell in the book, opened from SPELLBOOK ▸ and drawn outside the sheet.
  const book = bookOf(itemsShown, items, worked, { gm, readOnly: still || !onItem });
  const [bookOpen, setBookOpen] = useState(false);
  // A spell line neither prepared nor always ready: left to the book on GEAR (2026-12-09, the approved 3A).
  const inBook = (i: number) => { const w = lineItems.has(i) ? worked.items.find((x) => x.id === lineItems.get(i)!.id) : undefined; return !!w?.spell && !w.ready && !w.attuned; };
  const [bookPos, setBookPos] = useState({ x: 140, y: 90 });
  const who = typeof (data as Record<string, unknown>).name === 'string' && String((data as Record<string, unknown>).name).trim() ? String((data as Record<string, unknown>).name).trim() : '';
  /** Whether a line is an item installed (7e4c): kept as it is, named and in place, until REMOVE. */
  const locked = (i: number) => lineItems.has(i) && !!worked.items.find((w) => w.id === lineItems.get(i)!.id)?.installed;
  /** Whether a line is an item worn, attuned or installed: on you, so EQUIPPED on GEAR's bands (G3). */
  const onYou = (i: number) => {
    const w = lineItems.has(i) ? worked.items.find((x) => x.id === lineItems.get(i)!.id) : undefined;
    return !!(w && (w.worn || w.attuned || w.installed));
  };
  /** Whether a line is equipped: using one that isn't asks first (2026-12-16). */
  const equipped = (i: number) => equippedLine(items[i], lineItems.has(i) ? worked.items.find((w) => w.id === lineItems.get(i)!.id) : undefined);
  // Encumbrance is Cities Without Number's. A system with no carrying rule gets the table
  // without the column, rather than a rule invented for it.
  const showEnc = section.inventoryEnc === true;
  // A custom system with item types (8a3a): a table per type instead of the one list.
  const typed = typesOf(itemsShown).length > 0;

  const write = (next: InventoryItem[]) => onFieldChange(INVENTORY_FIELD, writeInventory(next));
  /** Under a line that is a system's item: its WEAR, ATTUNE and uses (7e3b). */
  const underLine = (i: number) => {
    if (!lineItems.has(i)) return null;
    const it = lineItems.get(i)!;
    const row = gearRow(it, worked, itemsShown?.slots ?? [], { gm, readOnly: still || !onItem || (useOnly && !!itemsShown?.installs?.some((s) => s.id === it.needs)), installs: itemsShown?.installs ?? [] });
    // CAST, then its HIT and its DAMAGE, each once the server has the one before in the log (the mockup's: one line, then the
    // dice). A HIT that missed a waiting attack, the caster's own or the NPC's the GM attacks as, stops there (9d6c2; mockup
    // spell-details, answer 3A); not aimed, both roll.
    const cast = onCast && !still ? async (action: CastAction) => {
      const answer = await onCast(action);
      if (!answer?.ok || !onGearRoll) return;
      const hit = castHitColumn(itemsShown, items[i]);
      if (hit) {
        const rolled = await onGearRoll(i, hit);
        if (rolled && rolled.ok && rolled.hit === false) return;
      }
      const column = castDamageColumn(itemsShown, items[i]);
      // Cast higher (9d6c1): the DAMAGE adds its AT HIGHER LEVELS for each level above, as the server answered. With no HIT
      // (9d6c3b; mockup save-spell-target), aimed: a waiting attack takes it to its target, as a HIT would.
      const heals = healColumn(itemsShown, items[i]);
      const damaged = column ? onGearRoll(i, column, answer.above, hit ? undefined : true) : null;
      // Its HEALING (2026-12-15), as many levels higher, after its DAMAGE where it has both; sent on from the tray.
      if (heals) { await damaged; void onGearRoll(i, heals, answer.above); }
    } : undefined;
    return (
      <GearItemLine item={it} row={row} uses={itemUses(it, uses)} worked={worksOut} canUse={!still && !!onChoices} onItem={onItem} onChoices={onChoices}
        pay={row.cast ? waysToPay(it, pools) : null} onCast={cast}
        // USE beside CAST (9d6d3b): for a spell whose materials a use takes, kept by spell on the sheet.
        use={row.cast ? castUseBox(materialsOfLine(itemsShown, items, items[i]), data, it.id) : null} />
    );
  };
  // USE on a potion (2026-12-15; mockup healing-spells): one spent, then its HEALING rolled, to send from the tray.
  const useOne = spendThenHeal(onGearCount, onGearRoll, itemsShown, items);
  const patch = (i: number, change: Partial<InventoryItem>) =>
    write(items.map((it, n) => (n === i ? { ...it, ...change } : it)));

  // The action column is only laid out when something actually uses it, so a system with
  // no per-row button loses no width to an empty column.
  /** The button a row gets, if any. */
  const actionFor = (item: InventoryItem): RowAction | undefined =>
    readOnly ? undefined : (rowActions ?? []).find((a) => a.applies(item));
  const showAction = items.some((it) => actionFor(it) !== undefined);
  const columns = [
    '1fr', '48px',
    ...(showEnc ? ['48px', '28px'] : []),
    '84px', '1fr',
    ...(showAction ? ['auto'] : []),
    ...(readOnly ? [] : ['20px']),
  ].join(' ');

  return (
    // Typed GEAR keeps 8px between its parts, as inside it: the counters, then FIND (G4; the user found them too close).
    <div style={{ display: 'flex', flexDirection: 'column', gap: typed ? '8px' : '5px' }}>
      {/* Kept in view with SPELLBOOK ▸ in its head (9d6d3d); with no pool, the book's button stays on the SPELLS band. */}
      <CastingBand lines={poolLines(pools, rests)} onPool={still ? undefined : onChoices} onOpenBook={() => setBookOpen((o) => !o)} />
      {/* With spells, or a casting pool and none yet (the user, 2026-12-09: "how do I open the spell book?"). */}
      {bookOpen && (book.length > 0 || pools.length > 0) && createPortal(
        <SpellbookWindow who={who} spells={book} shown={itemsShown} worked={worked} gm={gm} onItem={onItem}
          pos={bookPos} setPos={setBookPos} onClose={() => setBookOpen(false)} />,
        themeRoot(),
      )}
      <GearSlots counters={counters} installs={installs} gm={gm && !readOnly} onItem={onItem} />
      {/* As long as the gear is (the user, 2026-12-12, answer A): the tab's body scrolls as one, so a taller window shows more of
          it and MONEY follows; a box of its own here stayed 360px in any window, a small scroll inside the big one. The tab strip
          sits outside the body, so it never moves. */}
      <div data-testid="gear-list" style={{ paddingRight: '4px' }}>
        {typed && itemsShown ? (
          <GearTypeTables items={items} itemsShown={itemsShown} readOnly={readOnly} columnsLocked={columnsLocked} write={write} locked={locked} equipped={equipped} on={onYou} under={(i) => underLine(i)} inBook={inBook} onOpenBook={book.length > 0 && !poolLines(pools, rests).length ? () => setBookOpen((o) => !o) : undefined} onRoll={onGearRoll} onReadDice={onReadGearDice} onReadLines={onReadGearLines} readVersion={data} onCount={useOne} />
        ) : (
        <div style={{ display: 'grid', gridTemplateColumns: columns, gap: '4px 6px', alignItems: 'center' }}>
          <div style={heading}>ITEM</div>
          <div style={heading}>QTY</div>
          {showEnc && <div style={heading} title="Encumbrance of one of them">ENC</div>}
          {showEnc && (
            <div style={heading} title="Three of these bundle into one item of Encumbrance (p48)">x3</div>
          )}
          <div style={heading}>WHERE</div>
          <div style={heading} title="Where a stashed item actually is">LOCATION</div>
          {showAction && <div />}
          {!readOnly && <div />}

          {items.map((item, i) => (
            <React.Fragment key={i}>
              <input
                aria-label={`Item ${i + 1} name`}
                value={item.name}
                readOnly={readOnly || locked(i)}
                title={locked(i) ? 'Installed: REMOVE it first' : undefined}
                onChange={(e) => patch(i, { name: e.target.value })}
                style={input}
              />
              <input
                aria-label={`Item ${i + 1} quantity`}
                type="number"
                min="1"
                value={item.qty}
                readOnly={readOnly}
                onChange={(e) => patch(i, { qty: Math.max(1, Number(e.target.value) || 1) })}
                style={{ ...input, textAlign: 'center' }}
              />
              {showEnc && (
                <input
                  aria-label={`Item ${i + 1} encumbrance`}
                  type="number"
                  min="0"
                  value={item.enc}
                  placeholder="0"
                  readOnly={readOnly}
                  onChange={(e) => patch(i, { enc: e.target.value })}
                  style={{ ...input, textAlign: 'center' }}
                />
              )}
              {showEnc && (
                <input
                  aria-label={`Item ${i + 1} bundles`}
                  type="checkbox"
                  checked={item.bundled}
                  disabled={readOnly}
                  onChange={(e) => patch(i, { bundled: e.target.checked })}
                  style={{ accentColor: 'var(--green)', margin: 0 }}
                />
              )}
              <select
                aria-label={`Item ${i + 1} carried`}
                value={item.carry}
                disabled={readOnly || locked(i)}
                title={locked(i) ? 'Installed: REMOVE it first' : undefined}
                onChange={(e) => patch(i, { carry: e.target.value as InventoryItem['carry'] })}
                style={input}
              >
                {CARRY_STATES.map((c) => (
                  <option key={c.value} value={c.value} title={c.title}>
                    {c.value === 'stash' ? 'STASH' : c.value.toUpperCase()}
                  </option>
                ))}
              </select>
              <input
                aria-label={`Item ${i + 1} location`}
                value={item.location}
                readOnly={readOnly}
                placeholder={item.carry === 'stash' ? 'where is it?' : ''}
                onChange={(e) => patch(i, { location: e.target.value })}
                style={input}
              />
              {showAction && (() => {
                const action = actionFor(item);
                if (!action) return <div />;
                return (
                  <button
                    type="button"
                    aria-label={`${action.label} ${item.name}`}
                    className="utility-btn"
                    disabled={!action.enabled(item)}
                    title={action.title(item)}
                    onClick={() => action.onAct(i)}
                    style={{ fontSize: '0.55rem', padding: '1px 6px', whiteSpace: 'nowrap' }}
                  >{action.label}</button>
                );
              })()}
              {!readOnly && (
                <button
                  type="button"
                  aria-label={`Remove item ${i + 1}`}
                  disabled={locked(i)}
                  title={locked(i) ? 'Installed: REMOVE it first' : undefined}
                  onClick={() => write(items.filter((_, n) => n !== i))}
                  style={{
                    background: 'none', border: 'none', color: 'var(--danger)',
                    cursor: locked(i) ? 'not-allowed' : 'pointer', opacity: locked(i) ? 0.35 : 1, padding: 0, fontSize: '0.8rem', lineHeight: 1,
                  }}
                >×</button>
              )}
              {underLine(i)}
            </React.Fragment>
          ))}
        </div>
        )}

        {refused && lineItems.size > 0 && (
          <div role="alert" style={{ fontSize: '0.6rem', color: 'var(--warning)', padding: '2px 0' }}>{refused}</div>
        )}
        {items.length === 0 && (
          <div style={{ fontSize: '0.65rem', opacity: 0.5, padding: '4px 0' }}>
            Nothing carried. Ammunition, stims, rations, rope — anything with a number
            beside it belongs here.
          </div>
        )}
      </div>

      {!readOnly && !typed && (
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <button
            type="button"
            className="utility-btn"
            style={{ fontSize: '0.6rem', padding: '2px 10px' }}
            onClick={() => write([...items, blankItem()])}
          >+ ITEM</button>
          {showEnc && items.length > 0 && (
            <span style={{ fontSize: '0.6rem', opacity: 0.6 }}>
              {items.reduce((n, it) => n + itemEnc(it), 0)} Enc of this is on you.
            </span>
          )}
        </div>
      )}
    </div>
  );
}
