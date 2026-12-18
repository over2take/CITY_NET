import React from 'react';
import type { SheetSection, SheetData, SheetFieldValue } from '../sheets/types';
import {
  INVENTORY_FIELD, CARRY_STATES, readInventory, writeInventory, blankItem, itemEnc,
  type InventoryItem,
} from '../sheets/inventory';
import { equippedLine, itemLines, itemsWorkedOn, gearRow, slotCounters, installCounters, countersInUse, spellSlots, withKinds, type ItemsShown, type ItemAction } from '../sheets/gearItems';
import { GearItemLine, GearSlots } from './GearItemLine';
import { GearTypeTables } from './GearTypeTables';
import { typesOf } from '../sheets/gearTypes';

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
   * Read-only, but played (2026-12-15, the user: a player given an NPC may use it, not change it): WEAR and
   * ATTUNE as on one's own sheet; its lines, and what is installed, the GM's.
   */
  useOnly?: boolean;
  onFieldChange: (fieldId: string, value: SheetFieldValue) => void;
  /** Buttons the rows may carry. The first that applies to a row is the one drawn, so a
   *  drug offers CONSUME and a skillplug offers LOAD without either knowing about the
   *  other. */
  rowActions?: RowAction[];
  /** A custom system's items and slots (7e3b): a line of an item's name gets WEAR and ATTUNE under it. */
  itemsShown?: ItemsShown;
  /** The game's kinds of action, for what a line TAKES (2026-12-17). */
  kinds?: ItemsShown['kinds'];
  /** The viewer is the GM: ATTUNE ANYWAY, and this character's own count of a slot. */
  gm?: boolean;
  /** Asks the server to wear, take off, attune or end an item, or set a slot's count (the itemAction socket). */
  onItem?: (action: ItemAction) => void;
  /** Why the server last refused one of those. */
  refused?: string | null;
  /** A line's DAMAGE or DICE read as typed (8a3c2). */
  onReadGearDice?: (text: string) => Promise<import('../sheets/gearDice').GearDiceRead | null>;
  /** PLAYERS CHANGE GEAR off at this table, for a player (G6b): the columns shown but not changed. */
  columnsLocked?: boolean;
}

export function InventorySection({ section, data, readOnly, useOnly = false, onFieldChange, rowActions, itemsShown: given, kinds, gm = false, onItem, refused, onReadGearDice, columnsLocked = false }: Props) {
  const items = readInventory(data);
  const itemsShown = withKinds(given, kinds);
  const still = readOnly && !useOnly;
  // A system's items (7e3b): which line draws which, and what the last save worked out.
  const worked = itemsWorkedOn(data as Record<string, unknown>);
  const lineItems = itemLines(itemsShown, items);
  // The slots spells are prepared in are with them on ACTIONS (2026-12-17).
  const theirs = spellSlots(itemsShown);
  // Only the slots and installs something on this sheet uses (2026-11-22): no STRAIN on a sorcerer with no cyberware.
  const using = countersInUse(lineItems, worked);
  const counters = slotCounters(itemsShown, worked).filter((c) => using.has(c.id) && !theirs.has(c.id));
  const installs = installCounters(itemsShown, worked).filter((c) => using.has(c.id));
  /** Whether a line is an item installed (7e4c): kept as it is, named and in place, until REMOVE. */
  const locked = (i: number) => lineItems.has(i) && !!worked.items.find((w) => w.id === lineItems.get(i)!.id)?.installed;
  /** Whether a line is an item worn, attuned or installed: on you, so EQUIPPED on GEAR's bands (G3). */
  const onYou = (i: number) => {
    const w = lineItems.has(i) ? worked.items.find((x) => x.id === lineItems.get(i)!.id) : undefined;
    return !!(w && (w.worn || w.attuned || w.installed));
  };
  /** Whether a line is equipped, so on ACTIONS (2026-12-16). */
  const equipped = (i: number) => equippedLine(items[i], lineItems.has(i) ? worked.items.find((w) => w.id === lineItems.get(i)!.id) : undefined);
  // Encumbrance is Cities Without Number's. A system with no carrying rule gets the table
  // without the column, rather than a rule invented for it.
  const showEnc = section.inventoryEnc === true;
  // A custom system with item types (8a3a): a table per type instead of the one list.
  const typed = typesOf(itemsShown).length > 0;

  const write = (next: InventoryItem[]) => onFieldChange(INVENTORY_FIELD, writeInventory(next));
  /** Under a line that is a system's item: its WEAR and ATTUNE (7e3b). */
  const underLine = (i: number) => {
    if (!lineItems.has(i)) return null;
    const it = lineItems.get(i)!;
    const row = gearRow(it, worked, itemsShown?.slots ?? [], { gm, readOnly: still || !onItem || (useOnly && !!itemsShown?.installs?.some((s) => s.id === it.needs)), installs: itemsShown?.installs ?? [] });
    return (
      <GearItemLine item={it} row={row} onItem={onItem} />
    );
  };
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
      <GearSlots counters={counters} installs={installs} gm={gm && !readOnly} onItem={onItem} />
      {/* As long as the gear is (the user, 2026-12-12, answer A): the tab's body scrolls as one, so a taller window shows more of
          it and MONEY follows; a box of its own here stayed 360px in any window, a small scroll inside the big one. The tab strip
          sits outside the body, so it never moves. */}
      <div data-testid="gear-list" style={{ paddingRight: '4px' }}>
        {typed && itemsShown ? (
          <GearTypeTables items={items} itemsShown={itemsShown} readOnly={readOnly} columnsLocked={columnsLocked} write={write} locked={locked} equipped={equipped} on={onYou} under={(i) => underLine(i)} onReadDice={onReadGearDice} />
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
