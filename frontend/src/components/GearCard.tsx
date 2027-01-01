import React, { useEffect, useEffectEvent, useRef, useState } from 'react';
import { CARRY_STATES, type InventoryItem } from '../sheets/inventory';
import type { DamageTypeShown, ItemsShown } from '../sheets/gearItems';
import { rollsFrom, itemWas, saidWas, withLineName, takesWas, valueText, withLineTakes, withLineValue, withCastMod, type Cell, type LineColumns } from '../sheets/gearTypes';
import { diceWords, SHAPES, shapeText, insertName, namesFor, type GearDiceRead } from '../sheets/gearDice';
import { takesFrom } from '../sheets/actionKinds';
import { FormulaIcon } from './FormulaIcon';
import { DamageRows } from './DamageRows';
import { HealsPicker } from './HealsPicker';
import { NeedsPicker } from './NeedsPicker';
import { TakesPicker } from './TakesPicker';
import { ToggleSwitch } from './ToggleSwitch';
import { LIMITS, needsToPick, withLineHeals, withLineMark, withLineNeeds, withLineWords } from '../sheets/lineMore';
import { damageParts } from '../sheets/damageRows';

// A line's card, opened by its ✎ (8a3c1, 8e2b; out of GearTypeTables 2026-12-17): NAME and HOW MANY, every column as a box, LOCATION, DONE
// and REMOVE. The one card for a thing on GEAR and for a spell in SPELLBOOK.EXE and on ACTIONS, so each is changed, and said to be UNIQUE,
// the same way.

const input: React.CSSProperties = {
  background: 'color-mix(in srgb, var(--black) 50%, transparent)', border: '1px solid var(--green)', color: 'var(--green)',
  fontFamily: 'inherit', fontSize: '0.7rem', padding: '1px 4px', width: '100%', boxSizing: 'border-box', minWidth: 0,
};
const small: React.CSSProperties = { fontSize: '0.55rem', letterSpacing: '1px', opacity: 0.65 };
const smallButton: React.CSSProperties = { fontSize: '0.5rem', padding: '0 5px', letterSpacing: '1px', flexShrink: 0 };

/** A column's box under ✎: the line's own value, its item's faint where it has none, "none" where neither. */
function CellBox({ cell, label, readOnly, onType, focus = false }: { cell: Cell; label: string; readOnly: boolean; onType: (typed: string) => void; focus?: boolean }) {
  const { column } = cell;
  const given = cell.given !== undefined ? valueText(cell.given) : 'none';
  if (column.kind === 'pick') {
    return (
      // As wide as its longest word (asked 2026-11-20), not the whole card: GRADE beside 90-wide number boxes.
      <select aria-label={label} value={valueText(cell.own)} disabled={readOnly} autoFocus={focus} style={{ ...input, width: 'auto', maxWidth: '100%' }} onChange={(e) => onType(e.target.value)}>
        <option value="">{given}</option>
        {(column.options ?? []).map((w) => <option key={w} value={w}>{w}</option>)}
      </select>
    );
  }
  const number = column.kind === 'number' || column.kind === 'count';
  return (
    <input aria-label={label} type={number ? 'number' : 'text'} min={column.kind === 'count' ? 0 : undefined} step={column.kind === 'count' ? 1 : 'any'}
      value={valueText(cell.own)} placeholder={given} readOnly={readOnly} autoFocus={focus} onChange={(e) => onType(e.target.value)}
      style={{ ...input, ...(number ? { width: '90px' } : {}) }} />
  );
}

/**
 * One box of dice under ✎ (8a3c2; decision 4 of the gear mockup; its own since 8b2c, a DAMAGE's part being one): what is
 * typed (`value`), something faint under it (the item's), and what ROLL would read (`text`); under it, what that reads on
 * this character, worked out by the server as ROLL would, or what is wrong with it; and eˣ, as the builder's formula box
 * has it: SHAPE writes a common one, INSERT puts in one of the system's names.
 */
function DiceInput({ value, placeholder, text, column, label, onType, onRead, focus = false, readOnly = false, damage = false, place }: {
  /** A DAMAGE's: it may read how much its hit hit by. */ damage?: boolean;
  value: string; placeholder: string; text: string; column: string; label: string;
  onType: (typed: string) => void; onRead: (text: string) => Promise<GearDiceRead | null>; focus?: boolean; readOnly?: boolean;
  /** Where a DAMAGE's part (8b2c) puts its box and its words: the box beside its TYPE, the words under both. */
  place?: (field: React.ReactNode, help: React.ReactNode) => React.ReactElement;
}) {
  const [open, setOpen] = useState(false);
  // What the server said, kept with the text it was said of: an answer for older text is never shown.
  const [read, setRead] = useState<{ text: string; result: GearDiceRead | null } | null>(null);
  const input = useRef<HTMLInputElement | null>(null);
  const cursor = useRef(0);
  // Asked again only when the text changes, a moment after typing stops: the reader is a new function each render.
  const ask = useEffectEvent((t: string) => onRead(t));
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => { void ask(text).then((result) => { if (live) setRead({ text, result }); }); }, 300);
    return () => { live = false; clearTimeout(timer); };
  }, [text]);
  const result = read?.text === text ? read.result : null;
  const { words, bad } = diceWords(text, result, column);
  const names = namesFor(result?.names ?? [], damage);
  const put = (next: string) => onType(next);
  const field = (
    <span style={{ display: 'flex', gap: '4px', minWidth: 0 }}>
      <input ref={input} aria-label={label} type="text" value={value} placeholder={placeholder}
        aria-invalid={bad || undefined} spellCheck={false} autoFocus={focus} readOnly={readOnly}
        onChange={(e) => { onType(e.target.value); cursor.current = e.target.selectionStart ?? e.target.value.length; }}
        onSelect={(e) => { cursor.current = (e.target as HTMLInputElement).selectionStart ?? 0; }}
        // \`input\` here is the box's ref, not the style of that name: its width said outright, so it shrinks beside a part's TYPE (8b2c).
        style={{ ...input, flex: 1, width: '100%', minWidth: 0, ...(bad ? { borderColor: 'var(--danger)' } : {}) }} />
      {/* eˣ helps write it: nothing to write where it can't be changed (G6b). */}
      {!readOnly && <button type="button" aria-label={`Help writing ${label}`} aria-expanded={open} title="Help writing it" onClick={() => setOpen((o) => !o)}
        style={{
          width: 24, flexShrink: 0, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
          border: `1px solid ${open ? 'var(--cyan)' : 'var(--green)'}`, color: open ? 'var(--cyan)' : 'var(--green)',
          background: open ? 'color-mix(in srgb, var(--cyan) 18%, transparent)' : 'none',
        }}>
        <FormulaIcon size={13} />
      </button>}
    </span>
  );
  const help = (
    <>
      <span role="status" aria-label={`${label} on this character`} style={{ fontSize: '0.6rem', letterSpacing: '1px', color: bad ? 'var(--danger)' : 'var(--cyan)', overflowWrap: 'anywhere' }}>{words}</span>
      {open && (
        <span role="group" aria-label={`Help writing ${label}`} style={{ border: '1px solid var(--cyan)', padding: '5px 7px', display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.6rem' }}>
          <span style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={small}>SHAPE</span>
            {SHAPES.map((s) => (
              <button key={s} type="button" className="utility-btn" onClick={() => put(shapeText(s, names))} style={{ fontSize: '0.55rem', padding: '1px 6px' }}>{s}</button>
            ))}
          </span>
          {names.length > 0 && (
            <span style={{ display: 'flex', gap: '2px 10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={small}>INSERT</span>
              {names.map((n) => (
                <button key={n.token} type="button" onMouseDown={(e) => e.preventDefault()}
                  onClick={() => { const next = insertName(text, Math.min(cursor.current || text.length, text.length), n.token); put(next.text); cursor.current = next.cursor; input.current?.focus(); }}
                  style={{ background: 'none', border: 0, padding: 0, color: 'var(--cyan)', fontFamily: 'inherit', fontSize: '0.6rem', cursor: 'pointer' }}>
                  {n.token} <span style={{ opacity: 0.6 }}>{n.label}</span>
                </button>
              ))}
            </span>
          )}
          <span style={{ ...small, fontSize: '0.5rem' }}>Reads this character&apos;s own numbers. A name the system hasn&apos;t got is said here, never rolled.</span>
        </span>
      )}
    </>
  );
  if (place) return place(field, help);
  return <span style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}>{field}{help}</span>;
}

/** What a DAMAGE of several parts comes to on this character, all told (8b2c): IN ALL, as the builder says it. */
function WholeRead({ text, label, onRead }: { text: string; label: string; onRead: (text: string) => Promise<GearDiceRead | null> }) {
  const [read, setRead] = useState<{ text: string; result: GearDiceRead | null } | null>(null);
  const ask = useEffectEvent((t: string) => onRead(t));
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => { void ask(text).then((result) => { if (live) setRead({ text, result }); }); }, 300);
    return () => { live = false; clearTimeout(timer); };
  }, [text]);
  const result = read?.text === text ? read.result : null;
  if (!result || !result.ok || 'blank' in result) return null;
  const r = result as Extract<GearDiceRead, { low: number }>;
  return <span role="status" aria-label={`${label} in all`} style={{ fontSize: '0.6rem', letterSpacing: '1px', color: 'var(--cyan)' }}>IN ALL: {r.low === r.high ? r.low : `${r.low} to ${r.high}`}</span>;
}

/**
 * A DAMAGE or DICE under ✎: this line's own dice, which ROLL rolls, its item's faint until typed over and back when cleared.
 * A DAMAGE where the game has damage types is written a part at a time (8b2c, as the builder's ITEMS page, 8b2b): each part's
 * dice with its own eˣ and words, its TYPE, + PART, IN ALL under several; its item's faint in the first part while the line
 * has none of its own. A text the rows can't say, and a DICE, the one box.
 */
function DiceBox({ cell, label, onType, onRead: ask, damageTypes, focus = false, readOnly = false }: {
  cell: Cell; label: string; onType: (typed: string) => void; onRead: (text: string) => Promise<GearDiceRead | null>;
  damageTypes?: DamageTypeShown[]; focus?: boolean; readOnly?: boolean;
}) {
  const own = valueText(cell.own);
  const onRead = (text: string) => ask(withCastMod(text, cell.castMod));
  const given = cell.given !== undefined ? valueText(cell.given) : '';
  const one = <DiceInput value={own} placeholder={given || 'none'} text={own || given} column={cell.column.label} label={label} onType={onType} onRead={onRead} focus={focus} readOnly={readOnly} damage={cell.column.kind === 'damage'} />;
  if (cell.column.kind !== 'damage' || !damageTypes?.length) return one;
  // MOST LINES ARE comes by name; the rows pick by id.
  const usual = cell.column.usual ? damageTypes.find((t) => t.name.trim().toUpperCase() === cell.column.usual)?.id ?? null : null;
  const several = own.trim() !== '' && damageParts(own).length > 1;
  return (
    <DamageRows value={own} onChange={onType} types={damageTypes} usual={usual} given={given} label={label} readOnly={readOnly} compact
      renderDice={({ i, dice, onDice, label: partLabel, place }) => (
        <DiceInput damage value={dice} placeholder={i === 0 && !own ? given || 'none' : ''} text={dice || (i === 0 && !own ? given : '')}
          column={cell.column.label} label={partLabel} onType={onDice} onRead={onRead} focus={focus && i === 0} readOnly={readOnly} place={place} />
      )}
      fallback={one} whole={several ? <WholeRead text={own} label={label} onRead={onRead} /> : null} />
  );
}

/**
 * The card of one line. Its item's values are faint until typed over, "none" where it has none. In the tab's width (`wide`) two columns,
 * its DAMAGE boxes on the right. `columnsLocked`, PLAYERS CHANGE GEAR off (G6b): every column shown, none changed. `where`, a WHERE box.
 */
export function GearCard({ line, index: i, columns, itemsShown, lines, readOnly = false, columnsLocked = false, lockedTitle, wide = false, focusAt = null, where = false, style, onLine, onRemove, onClose, onReadDice }: {
  line: InventoryItem;
  index: number;
  columns: LineColumns;
  itemsShown: ItemsShown;
  /** The whole gear, for which of the game's items are carried (ITEMS NEEDED). */
  lines: InventoryItem[];
  readOnly?: boolean;
  columnsLocked?: boolean;
  /** Installed: why it keeps its name and can't be removed. */
  lockedTitle?: string;
  wide?: boolean;
  /** The box it starts at: a column's id, 'name', or none. */
  focusAt?: string | null;
  where?: boolean;
  style?: React.CSSProperties;
  onLine: (next: InventoryItem) => void;
  onRemove: () => void;
  onClose: () => void;
  onReadDice?: (text: string) => Promise<GearDiceRead | null>;
}) {
  // A spell is in the book or not (2026-12-12): no HOW MANY.
  const spell = columns.type.cast === 'pools';
  const stashed = line.carry === 'stash';
  const pairs: React.CSSProperties = { display: 'grid', gridTemplateColumns: '90px minmax(0, 1fr)', gap: '3px 8px', alignItems: 'center', minWidth: 0 };
  /** Made its own (G5b): said, with the item's value, who changed it when, and THE ITEM'S to put it back. */
  const uniqueRow = (label: string, was: string, back: () => void) => (
    <>
      <span />
      <span role="group" aria-label={`Item ${i + 1} ${label} is unique`} style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap', minWidth: 0 }}>
        <span style={{ ...smallButton, border: '1px solid var(--warning)', color: 'var(--warning)', padding: '0 4px' }}>UNIQUE</span>
        {!columnsLocked && (
          <button type="button" className="utility-btn" aria-label={`Item ${i + 1} ${label}: the item's`} title="Back to the item's own" onClick={back} style={smallButton}>THE ITEM&apos;S</button>
        )}
        <span style={{ ...small, overflowWrap: 'anywhere', textAlign: 'left' }}>{was}</span>
      </span>
    </>
  );
  /** A column's label and box, and UNIQUE under it where the line made it its own. */
  const box = (cell: Cell) => (
    <React.Fragment key={cell.column.id}>
      {/* Beside its box's top, not halfway down a DAMAGE with its words and eˣ open under it. */}
      <span style={{ ...small, textAlign: 'right', alignSelf: 'start', paddingTop: '4px' }}>{cell.column.label.toUpperCase()}{cell.column.kind === 'number' && cell.column.unit ? ` (${cell.column.unit})` : ''}</span>
      {rollsFrom(cell.column.kind) && onReadDice
        ? <DiceBox cell={cell} label={`Item ${i + 1} ${cell.column.label}`} readOnly={columnsLocked} focus={focusAt === cell.column.id} onType={(typed) => onLine(withLineValue(line, cell.column, typed))} onRead={onReadDice} damageTypes={itemsShown.damage_types} />
        : <CellBox cell={cell} label={`Item ${i + 1} ${cell.column.label}`} readOnly={readOnly || columnsLocked} focus={focusAt === cell.column.id} onType={(typed) => onLine(withLineValue(line, cell.column, typed))} />}
      {cell.unique && uniqueRow(cell.column.label, itemWas(cell, line), () => onLine(withLineValue(line, cell.column, '')))}
    </React.Fragment>
  );
  // What using it TAKES of a turn (2026-12-17), in a game with kinds of action: the builder's own picker, the item's or the type's until picked.
  const { takes } = columns;
  const takesBox = takes && (
    <>
      <span style={{ ...small, textAlign: 'right' }} title="What using it takes of a turn">TAKES</span>
      <TakesPicker definition={{ format: 1, name: '', action_kinds: { on: true, list: itemsShown.kinds } }} takes={takes.own && takesFrom(takes.own.kind, takes.own.count)} type={{ takes: takes.given }} as={takes.ofItem ? 'THE ITEM' : 'ITS TYPE'}
        name={`Item ${i + 1}`} label={`Item ${i + 1} takes`} disabled={readOnly || columnsLocked} style={{ ...input, width: 'auto', maxWidth: '100%' }} onChange={(next) => onLine(withLineTakes(line, next))} />
      {takes.unique && uniqueRow('takes', takesWas(takes, line), () => onLine(withLineTakes(line, undefined)))}
    </>
  );
  // What the builder asks of an item beside its columns (2026-12-17; sheets/lineMore.ts): who its HEALING heals, its MARKs, ITEMS NEEDED, WORDS.
  const { more } = columns;
  const held = readOnly || columnsLocked;
  const [find, setFind] = useState<Record<string, string>>({});
  const nameOf = (words: string) => <span style={{ ...small, textAlign: 'right', alignSelf: 'start', paddingTop: '4px' }}>{words}</span>;
  const made = (id: string, back: () => void) => { const said = columns.said?.find((s) => s.id === id); return said && uniqueRow(said.label, saidWas(said, line), back); };
  const moreBoxes = more && (
    <>
      {more.heals && <>
        {nameOf('HEALS')}
        <HealsPicker name={`Item ${i + 1}`} heals={more.heals.value} disabled={held} style={{ fontSize: '0.5rem', padding: '1px 6px', letterSpacing: '1px' }} onPick={(h) => onLine(withLineHeals(line, h, more.heals!.given))} />
        {made('_heals', () => onLine({ ...line, heals: undefined }))}
      </>}
      {more.marks.length > 0 && <>
        {nameOf('MARKS')}
        <span role="group" aria-label={`Item ${i + 1} marks`} style={{ display: 'flex', gap: '4px 14px', flexWrap: 'wrap' }}>
          {more.marks.map((m) => <ToggleSwitch key={m.column.id} on={m.value} label={(m.column.label || m.column.id).toUpperCase()} name={`Item ${i + 1} ${m.column.label || m.column.id}`} disabled={held} style={{ fontSize: '0.6rem' }}
            onChange={(on) => onLine(withLineMark(line, m.column, on, m.given))} />)}
        </span>
        {more.marks.map((m) => <React.Fragment key={m.column.id}>{made(m.column.id, () => onLine(withLineMark(line, m.column, m.given, m.given)))}</React.Fragment>)}
      </>}
      {more.needs.map(({ column, value, given }) => (
        <React.Fragment key={column.id}>
          {nameOf((column.label || column.id).toUpperCase())}
          <span style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
            <NeedsPicker name={`Item ${i + 1} ${column.label || column.id}`} needs={value} readOnly={held} onChange={(next) => onLine(withLineNeeds(line, column, next, given))}
              labelOf={(id) => itemsShown.list.find((x) => x.id === id)?.label.trim() || id} find={find[column.id] ?? ''} onFind={(typed) => setFind((was) => ({ ...was, [column.id]: typed }))}
              found={needsToPick(itemsShown, lines, line, value, find[column.id] ?? '').slice(0, 8)} style={input} />
          </span>
          {made(column.id, () => onLine(withLineNeeds(line, column, given, given)))}
        </React.Fragment>
      ))}
      {nameOf('WORDS')}
      <textarea aria-label={`Item ${i + 1} words`} rows={2} maxLength={LIMITS.words} value={more.words.value} readOnly={held} placeholder="What it does" style={{ ...input, resize: 'vertical', lineHeight: 1.45 }}
        onChange={(e) => onLine(withLineWords(line, e.target.value, more.words.given))} />
      {made('_description', () => onLine({ ...line, description: undefined }))}
    </>
  );
  const damages = columns.cells.filter((c) => c.column.kind === 'damage');
  // Two or more DAMAGE boxes together, as the table's one DAMAGE head has them; one is a box like any other.
  const grouped = damages.length > 1;
  const damageGroup = grouped && (
    <div key="damage" role="group" aria-label={`Item ${i + 1} damage`} style={{ ...pairs, gridColumn: '1 / -1', borderLeft: '2px solid var(--dark-green)', paddingLeft: '6px' }}>
      <span style={{ ...small, gridColumn: '1 / -1', textAlign: 'left' }}>DAMAGE</span>
      {damages.map(box)}
    </div>
  );
  // Two columns only in the tab's width, and only with DAMAGE boxes for the right one.
  const twoColumns = wide && damages.length > 0;
  const rest = columns.cells.filter((c) => c.column.kind !== 'damage');
  const top = (
    <>
      <span style={{ ...small, textAlign: 'right' }}>NAME</span>
      <input aria-label={`Item ${i + 1} name`} value={line.name} readOnly={!!lockedTitle} title={lockedTitle} autoFocus={focusAt === 'name'}
        onChange={(e) => onLine(withLineName(line, e.target.value, columns.item))} style={input} />
      {made('_name', () => onLine({ ...line, name: columns.item!.label }))}
      {!spell && <>
      <span style={{ ...small, textAlign: 'right' }}>HOW MANY</span>
      <input aria-label={`Item ${i + 1} quantity`} type="number" min="1" value={line.qty}
        onChange={(e) => onLine({ ...line, qty: Math.max(1, Number(e.target.value) || 1) })} style={{ ...input, width: '90px' }} />
      </>}
      {/* PLAYERS CHANGE GEAR off (G6b): said once, above the columns. */}
      {columnsLocked && columns.cells.length > 0 && (
        <>
          <span />
          <span role="note" aria-label={`Item ${i + 1} columns`} style={{ ...small, color: 'var(--warning)', opacity: 1 }}>ONLY THE GM CHANGES THESE AT THIS TABLE</span>
        </>
      )}
      {takesBox}
    </>
  );
  // One column: each box in its place, the DAMAGE group where the first DAMAGE is.
  const inOrder = columns.cells.flatMap((c) => (c.column.kind !== 'damage' || !grouped ? [box(c)] : c === damages[0] ? [damageGroup] : []));
  const location = (
    <>
      {/* A spell's, where it has no line of GEAR to say it: in the book, or put away with the STASH. */}
      {where && (
        <>
          <span style={{ ...small, textAlign: 'right' }}>WHERE</span>
          <select aria-label={`Item ${i + 1} carried`} value={line.carry} onChange={(e) => onLine({ ...line, carry: e.target.value as InventoryItem['carry'] })} style={{ ...input, width: 'auto', justifySelf: 'start' }}>
            {CARRY_STATES.map((c) => <option key={c.value} value={c.value} title={c.title}>{c.value === 'stash' ? 'STASH' : c.value.toUpperCase()}</option>)}
          </select>
        </>
      )}
      <span style={{ ...small, textAlign: 'right' }} title="Where a stashed item actually is">LOCATION</span>
      <input aria-label={`Item ${i + 1} location`} value={line.location} placeholder={stashed ? 'where is it?' : ''}
        onChange={(e) => onLine({ ...line, location: e.target.value })} style={input} />
    </>
  );
  const foot = (
    <span style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
      <button type="button" className="utility-btn" onClick={onClose} style={{ fontSize: '0.55rem', padding: '1px 10px' }}>DONE</button>
      <span style={{ ...small, fontSize: '0.5rem' }} title="Opening another line closes this one">or ✎ again</span>
      <button type="button" aria-label={`Remove item ${i + 1}`} disabled={!!lockedTitle} title={lockedTitle ?? 'Remove it from the sheet'} onClick={onRemove}
        style={{ marginLeft: 'auto', background: 'none', border: '1px solid var(--danger)', color: 'var(--danger)', fontFamily: 'inherit', fontSize: '0.55rem', letterSpacing: '1px', padding: '1px 8px', cursor: lockedTitle ? 'not-allowed' : 'pointer', opacity: lockedTitle ? 0.35 : 1 }}>REMOVE</button>
    </span>
  );
  return twoColumns ? (
    <div role="group" aria-label={`Item ${i + 1} columns`} style={{ ...style, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '6px 16px', alignItems: 'start', fontSize: '0.6rem', padding: '3px 0' }}>
      <div style={pairs}>{top}{rest.map(box)}{moreBoxes}{location}</div>
      <div role="group" aria-label={`Item ${i + 1} damage`} style={{ ...pairs, borderLeft: '2px solid var(--dark-green)', paddingLeft: '8px' }}>
        <span style={{ ...small, gridColumn: '1 / -1', textAlign: 'left' }}>DAMAGE</span>
        {damages.map(box)}
      </div>
      <div style={{ gridColumn: '1 / -1' }}>{foot}</div>
    </div>
  ) : (
    <div role="group" aria-label={`Item ${i + 1} columns`} style={{ ...style, ...pairs, fontSize: '0.6rem', padding: '3px 0' }}>
      {top}
      {inOrder}
      {moreBoxes}
      {location}
      <span />
      {foot}
    </div>
  );
}
