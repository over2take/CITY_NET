import React, { useEffect, useEffectEvent, useRef, useState } from 'react';
import { CARRY_STATES, type InventoryItem } from '../sheets/inventory';
import type { ItemsShown } from '../sheets/gearItems';
import { gearTables, rollsFrom, gearBands, foundIn, uniqueCells, uniqueTitle, itemWas, valueText, withLineValue, newLineOf, shownCells, cellWords, countOf, type Cell, type CountAnswer, type CountKind, type TableRow, type TypeShown } from '../sheets/gearTypes';
import { healsOf } from '../sheets/healTo';
import { useGearBands } from '../hooks/useGearBands';
import { diceWords, SHAPES, shapeText, insertName, type GearDiceRead } from '../sheets/gearDice';
import { FormulaIcon } from './FormulaIcon';
import { DamageRows } from './DamageRows';
import { damageParts } from '../sheets/damageRows';
import type { DamageTypeShown } from '../sheets/gearItems';
import { cellShown, textsToRead } from '../sheets/gearWorked';
import { useGearReads } from '../hooks/useGearReads';
import { useElementWidth } from '../hooks/useElementWidth';
import { tablePlan, gridTemplate, reserveOf, reserveWords, type TablePlan } from '../sheets/gearTable';
import { HelpHint } from './HelpHint';
import { IconLook } from './IconLook';
import { materialsOfLine, materialWords } from '../sheets/materials';

// A custom system's gear by item type (8a3a; approved mockup docs/mockups/item-types.html, 2026-11-14), each thing one
// compact line (8a3c1; approved mockup docs/mockups/gear-compact.html, 2026-11-15, after the user saw SHEET.EXE's table
// scroll sideways): its name, how many, where it is, ✎ and × on top; under it only the columns it has, as words, its
// item's faint, ROLL beside a DAMAGE or DICE; an empty column one it doesn't have. ✎ opens every column as a box, one line
// at a time, closed by DONE, ✎ again or opening another; a line made by hand opens so. One layout in SHEET.EXE and the
// standalone tab, the wider fitting more on a line. What goes where is sheets/gearTypes.ts; the lines are the one
// inventory, written back whole. A COUNT reads "AMMO 4 / 6" with its button (FIRE) and RELOAD beside it (8a4b), done by
// the server, which asks which carried line to reload from when there are several. The lines in bands (G2; approved mockup
// docs/mockups/sheet-gear-layout.html, layout A): EQUIPPED, USABLE and PACK by each type's ON THE SHEET, a group per type,
// in hand first; STASH, closed to start, whatever the type; a band's head closes it and the sheet remembers. A thing is
// made by hand from the row of + buttons at the top; a closed band something lands in pulses, then stays bright until
// opened; PLAYERS CHANGE GEAR off, a player's card shows the columns without changing them (G6b); a line changed from its item says UNIQUE, each column it made its own too, with THE ITEM'S to put it back and
// the item's value and who changed it when, and "unique" in FIND lists them (G5b; no count at the top, the user: FIND
// is enough and saves the room); FIND at the top, always shown, keeps only the lines it matches, every band open while it has words (G4);
// a thing worn, attuned or installed is in EQUIPPED whatever its type. One line a thing (G3; the same mockup, decision 3): its name, how many,
// the columns it has as words with ROLL, FIRE and RELOAD, where it is carried; a click on it opens the card, every column a
// box with NAME, HOW MANY, LOCATION and REMOVE, one card at a time; ✎ at the end of every line opens it too. A line with
// nothing filled in at all, on it or its item, says FILL IN, which opens the card at its first box: a column blank beside
// others filled is one that doesn't apply (8a3c1), so says nothing (the user, 2026-11-22). A PICK ONE box is as wide as its
// words.

interface Props {
  /** A spell line not castable now (2026-12-09): left to SPELLBOOK.EXE, counted on SPELLS. */
  inBook?: (index: number) => boolean;
  /** Opens SPELLBOOK.EXE: its button heads the SPELLS band (2026-12-09: moved there from over the gear). */
  onOpenBook?: () => void;
  items: InventoryItem[];
  itemsShown: ItemsShown;
  readOnly: boolean;
  write: (next: InventoryItem[]) => void;
  /** Whether a line is an item installed: kept named and in place. */
  locked: (index: number) => boolean;
  /**
   * PLAYERS CHANGE GEAR off at this table, for a player (G6b; decided 2026-11-20): every column shown in the card but not
   * changed, said once; no FILL IN or THE ITEM'S. The name, how many, where and REMOVE still theirs. The server holds it too.
   */
  columnsLocked?: boolean;
  /** Whether a line is an item worn, attuned or installed: on you, so in EQUIPPED whatever its type's band. */
  on?: (index: number) => boolean;
  /** What goes under a line: an item's WEAR, ATTUNE and uses. */
  under: (index: number) => React.ReactNode;
  /** A DAMAGE or DICE rolled into the log (8a3b), where the viewer may roll: read only or not, as a stat's ROLL. */
  onRoll?: (index: number, column: string) => void;
  /** A DAMAGE or DICE as typed under ✎, read as ROLL would on this character (8a3c2): its words line and eˣ. */
  onReadDice?: (text: string) => Promise<GearDiceRead | null>;
  /**
   * Every DAMAGE and DICE on the lines read at once (8e1): what each comes to on this character, for its worked-out number
   * on the line and its "?". Asked again when the lines or `readVersion` (the sheet) change. Without it, ROLL as before.
   */
  onReadLines?: (texts: string[]) => Promise<GearDiceRead[] | null>;
  /** The sheet as it is now: a change asks the lines again, their numbers following its stats. */
  readVersion?: unknown;
  /**
   * A COUNT's button (FIRE, USE) or RELOAD, done by the server (8a4b): the line by its place, the column by id, RELOAD's
   * `from` the carried line picked once asked. Null where no answer came.
   */
  onCount?: (index: number, column: string, kind: CountKind, from?: number) => Promise<CountAnswer | null>;
}

/**
 * A worked-out number as its button (8e1; mockup gear-table): a solid box, the theme's color, a lone d20's bonus larger;
 * the item's faint as its words were, a line's own bright.
 */
const workedButton = (bonus: boolean, items: boolean): React.CSSProperties => ({
  background: 'none', border: '1px solid var(--green)', color: 'var(--green)', fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap',
  fontSize: bonus ? '0.85rem' : '0.72rem', fontWeight: 'bold', padding: '0 6px', lineHeight: 1.5, opacity: items ? 0.85 : 1,
  display: 'inline-flex', alignItems: 'center',
});

/** A head of a type's table (8e2a): small, once, over its column. */
const headCell: React.CSSProperties = { fontSize: '0.5rem', letterSpacing: '1px', opacity: 0.75, borderBottom: '1px solid var(--dark-green)', paddingBottom: '2px', whiteSpace: 'nowrap', alignSelf: 'end', textAlign: 'left' };

const input: React.CSSProperties = {
  background: 'color-mix(in srgb, var(--black) 50%, transparent)', border: '1px solid var(--green)', color: 'var(--green)',
  fontFamily: 'inherit', fontSize: '0.7rem', padding: '1px 4px', width: '100%', boxSizing: 'border-box', minWidth: 0,
};
const heading: React.CSSProperties = { fontSize: '0.55rem', opacity: 0.85, letterSpacing: '1px' };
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
function DiceInput({ value, placeholder, text, column, label, onType, onRead, focus = false, readOnly = false, place }: {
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
  const names = result?.names ?? [];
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
function DiceBox({ cell, label, onType, onRead, damageTypes, focus = false, readOnly = false }: {
  cell: Cell; label: string; onType: (typed: string) => void; onRead: (text: string) => Promise<GearDiceRead | null>;
  damageTypes?: DamageTypeShown[]; focus?: boolean; readOnly?: boolean;
}) {
  const own = valueText(cell.own);
  const given = cell.given !== undefined ? valueText(cell.given) : '';
  const one = <DiceInput value={own} placeholder={given || 'none'} text={own || given} column={cell.column.label} label={label} onType={onType} onRead={onRead} focus={focus} readOnly={readOnly} />;
  if (cell.column.kind !== 'damage' || !damageTypes?.length) return one;
  // MOST LINES ARE comes by name; the rows pick by id.
  const usual = cell.column.usual ? damageTypes.find((t) => t.name.trim().toUpperCase() === cell.column.usual)?.id ?? null : null;
  const several = own.trim() !== '' && damageParts(own).length > 1;
  return (
    <DamageRows value={own} onChange={onType} types={damageTypes} usual={usual} given={given} label={label} readOnly={readOnly} compact
      renderDice={({ i, dice, onDice, label: partLabel, place }) => (
        <DiceInput value={dice} placeholder={i === 0 && !own ? given || 'none' : ''} text={dice || (i === 0 && !own ? given : '')}
          column={cell.column.label} label={partLabel} onType={onDice} onRead={onRead} focus={focus && i === 0} readOnly={readOnly} place={place} />
      )}
      fallback={one} whole={several ? <WholeRead text={own} label={label} onRead={onRead} /> : null} />
  );
}

export function GearTypeTables({ items, itemsShown, readOnly, columnsLocked = false, write, locked, on, under, onRoll, onReadDice, onReadLines, readVersion, onCount, inBook, onOpenBook }: Props) {
  // The one line open under ✎, by its place in the inventory.
  const [open, setOpen] = useState<number | null>(null);
  // The box the open card starts at: a column's id from FILL IN, 'name' for a line made by hand, else none.
  const [focusAt, setFocusAt] = useState<string | null>(null);
  // A COUNT's RELOAD asking which carried line to take from, or what the server said no with, on the line that asked.
  const [asked, setAsked] = useState<{ index: number; column: string; label: string; from: { line: number; name: string; qty: number }[] } | null>(null);
  const [said, setSaid] = useState<{ index: number; text: string } | null>(null);
  // Waiting on the server: the buttons held, so a quick second FIRE never spends from an answer not yet back.
  const [busy, setBusy] = useState(false);
  // − on a line of 1 (9d6d3c; approved mockup material-components, answer 9A): asking, on the line, before it is taken off.
  const [lastAsked, setLastAsked] = useState<number | null>(null);
  const tables = gearTables(itemsShown, items);
  // How wide the GEAR tab is drawn (8e2a): what each type's row holds.
  const [measure, width] = useElementWidth();
  // What each DAMAGE and DICE comes to on this character (8e1), every line's at once.
  const reads = useGearReads(
    textsToRead(tables.flatMap((t) => t.rows.flatMap((r) => shownCells(r.columns).map((c) => ({ kind: c.column.kind, text: valueText(c.value) }))))),
    onRoll ? onReadLines : undefined, readVersion);
  const typeLook = (name: string | null) => (name ? (itemsShown.damage_types ?? []).find((t) => t.name.trim().toUpperCase() === name) : undefined);
  const patch = (i: number, next: InventoryItem) => write(items.map((it, n) => (n === i ? next : it)));
  const remove = (i: number) => {
    write(items.filter((_, n) => n !== i));
    setOpen((o) => (o === null || o === i ? null : o > i ? o - 1 : o));
    // Lines after it move up: what was asked or said of one is no longer where it was.
    setAsked(null);
    setSaid(null);
    setLastAsked(null);
  };
  const count = (index: number, column: string, label: string, kind: CountKind, from?: number) => {
    if (!onCount) return;
    setBusy(true);
    setAsked(null);
    setSaid(null);
    void onCount(index, column, kind, from).then((answer) => {
      setBusy(false);
      if (!answer) setSaid({ index, text: 'No answer from the server: try again' });
      else if ('ask' in answer) setAsked({ index, column, label, from: answer.ask });
      else if (!answer.ok) setSaid({ index, text: answer.error });
    });
  };
  const bands = gearBands(itemsShown, items, on);
  // The counts of everything, not of what FIND shows: clearing it is nothing landing anywhere.
  const { shut, toggle, openBand, news } = useGearBands(Object.fromEntries(bands.map((b) => [b.band, b.count])));
  // FIND (G4): as typed, not kept; while it has words every band is open and shows only its matches.
  const [find, setFind] = useState('');
  const finding = find.trim() !== '';
  // Spells not castable now left to the book (2026-12-09), but FIND finds every line.
  const shown = foundIn(finding || !inBook ? bands : gearBands(itemsShown, items, on, inBook), find);
  const found = shown.reduce((n, b) => n + b.count, 0);
  const bandOfType = (type: TypeShown) => (type.cast === 'pools' ? 'spells' : type.on_sheet === 'equipped' || type.on_sheet === 'usable' ? type.on_sheet : 'pack');
  /**
   * One line a thing (G3), by its place; a click opens its card. `tagged`, in the STASH, says its type. With `plan`, a row of
   * its type's table (8e2a; mockup gear-table): its name's cell (how many, UNIQUE, where carried, ✎), a cell under each head,
   * what the width can't hold folded under it, named.
   */
  const lineView = ({ index: i, line, columns: lc }: TableRow, type: TypeShown, tagged = false, plan?: TablePlan) => {
    const cells = shownCells(lc);
    // Blank on the line and its item alike. Only every column blank is FILL IN: one blank beside others filled doesn't apply.
    const blank = lc.cells.filter((c) => c.own === undefined && c.given === undefined);
    const nothingFilled = blank.length > 0 && blank.length === lc.cells.length;
    const editing = open === i;
    const unique = uniqueCells(lc).length > 0;
    const stashed = line.carry === 'stash';
    const lockedTitle = locked(i) ? 'Installed: REMOVE it first' : undefined;
    const name = line.name.trim() || 'UNNAMED';
    const openAt = (at: string | null) => { setOpen(editing && at === null ? null : i); setFocusAt(at); };
    // A click anywhere on the line but its buttons and boxes opens or closes the card.
    const opens = (e: React.MouseEvent) => { if (!readOnly && !(e.target as HTMLElement).closest('button, input, select, a')) openAt(null); };
    /** A column's cell: its words, or its worked-out button and "?"; named (WORD) where no head says it. */
    const cellView = (cell: Cell, withWord: boolean) => {
      const label = `Item ${i + 1} ${cell.column.label}`;
      const rolls = rollsFrom(cell.column.kind) && onRoll;
      // A COUNT (8a4b; decision 6 of the gear mockup): "AMMO 4 / 6", its button and RELOAD beside it, like ROLL.
      const left = cell.column.kind === 'count' && onCount ? countOf(line, cell) : null;
      const word = cell.column.label.toUpperCase();
      const button = (cell.column.button || 'USE').toUpperCase();
      const reload = cell.column.reload ?? [];
      // Worked out on this character (8e1): the sum done as the button, the formula behind its "?"; as typed where it
      // has no plain sum or won't roll; as before until the server has read it.
      const shown = rolls ? cellShown(valueText(cell.value), reads.get(valueText(cell.value))) : null;
      return (
        <span key={cell.column.id} role="note" aria-label={`${label}: ${cellWords(cell, line)}`} style={{ display: 'inline-flex', gap: '4px', alignItems: 'center', flexWrap: 'wrap', textAlign: 'left',
          // Words wrap in their column (RANGE, NOTES); a number and its buttons keep together.
          ...(cell.column.kind === 'text' ? { overflowWrap: 'anywhere' } : { whiteSpace: 'nowrap' }) }}>
          {withWord && <b style={{ ...small, fontWeight: 'normal' }}>{word}</b>}
          {shown?.kind === 'roll' ? (
            <button type="button" className="utility-btn" aria-label={`Roll ${label}`} title={`Roll ${valueText(cell.value)}`}
              onClick={() => onRoll!(i, cell.column.id)} style={workedButton(shown.parts.length === 1 && /^[+−]\d+$/.test(shown.parts[0].text), cell.own === undefined)}>
              {shown.parts.map((p, k) => {
                const look = typeLook(p.type);
                return (
                  <React.Fragment key={k}>
                    {k > 0 && <span style={{ opacity: 0.7, margin: '0 4px' }}>+</span>}
                    <span data-testid="worked">{p.text}</span>
                    {look && <span aria-hidden style={{ display: 'inline-flex', marginLeft: '2px' }}><IconLook icon={look.icon} drawn={look.drawn} size={11} /></span>}
                  </React.Fragment>
                );
              })}
            </button>
          ) : (
            <span title={cell.own === undefined ? 'As the item has it' : 'This line\'s own'} style={{ opacity: cell.own === undefined ? 0.7 : 1 }}>{cellWords(cell, line)}</span>
          )}
          {rolls && shown?.kind !== 'roll' && shown?.kind !== 'wont' && (
            <button type="button" className="utility-btn" aria-label={`Roll ${label}`} title={`Roll ${valueText(cell.value)}`}
              onClick={() => onRoll(i, cell.column.id)} style={smallButton}>ROLL</button>
          )}
          {/* A caster with no casting class rolls 1d20 alone, for the GM to judge (9d6e3a; mockup class-spell-hit, answer 5A). */}
          {cell.classless && <span style={{ ...small, color: 'var(--warning)' }}>NO CASTING CLASS</span>}
          {shown && shown.kind !== 'reading' && <HelpHint text={cell.why ? `${cell.why}: ${shown.hint}` : shown.hint} />}
          {/* Who it heals (2026-12-15; mockup healing-spells), as the item says; a line made by hand's, one. */}
          {cell.column.kind === 'heal' && rolls && <span style={{ ...small, border: '1px solid currentColor', padding: '0 4px', lineHeight: 1.5, opacity: 0.75 }}>{healsOf(lc.item?.heals).said}</span>}
          {left && (
            <button type="button" className="utility-btn" aria-label={`${button} ${label}`} disabled={busy || left.now <= 0}
              title={left.now <= 0 ? `No ${word} left` : `Use one of the ${word}`}
              onClick={() => count(i, cell.column.id, word, 'spend')} style={smallButton}>{button}</button>
          )}
          {left && reload.length > 0 && (
            <button type="button" className="utility-btn" aria-label={`Reload ${label}`} disabled={busy || left.now >= left.most}
              title={left.now >= left.most ? `The ${word} is full` : `From ${reload.join(' or ')} you carry`}
              onClick={() => count(i, cell.column.id, word, 'reload')} style={smallButton}>RELOAD</button>
          )}
          {/* What it reloads from, carried (8e2a; the user: "a weapon may only hold 20 but the player could have 800"). */}
          {left && reload.length > 0 && (
            <span role="note" aria-label={`${label} carried`} style={{ ...small, opacity: 0.85 }}>· {reserveWords(reserveOf(items, reload, i))}</span>
          )}
        </span>
      );
    };
    const nameView = readOnly
      ? <span style={{ color: 'var(--green)', overflowWrap: 'anywhere' }}>{name}</span>
      : <button type="button" aria-label={`${name}, item ${i + 1}`} aria-expanded={editing} title={editing ? 'Close its card' : 'Open its card: every column, to change'}
          onClick={() => openAt(null)}
          style={{ background: 'none', border: 0, padding: 0, color: 'var(--green)', fontFamily: 'inherit', fontSize: '0.75rem', textAlign: 'left', cursor: 'pointer', overflowWrap: 'anywhere', textDecoration: editing ? 'underline' : 'none', opacity: line.name.trim() ? 1 : 0.6 }}>{name}</button>;
    // A spell is in the book or not (2026-12-12): never ×2, and no HOW MANY on its card.
    const spell = type.cast === 'pools';
    const qtyView = line.qty > 1 && !spell && <span title="How many">×{line.qty}</span>;
    // Its MARKs that are on (9d6c1; approved mockup spell-details): RITUAL, CONCENTRATION, beside its name.
    const marksView = lc.marks.map((m) => (
      <span key={m} role="note" aria-label={`${name} is ${m}`} style={{ ...smallButton, border: '1px solid var(--warning)', color: 'var(--warning)', padding: '0 4px' }}>{m}</span>
    ));
    // Changed from its item (G5b): the GM sees it at a glance, the item's value and who changed it on hover.
    const uniqueView = unique && (
      <span role="note" aria-label={`Item ${i + 1} is unique`} title={uniqueTitle({ index: i, line, columns: lc })}
        style={{ ...smallButton, border: '1px solid var(--warning)', color: 'var(--warning)', padding: '0 4px', cursor: 'help' }}>UNIQUE</span>
    );
    // Where a stashed thing is, as words (its box is in the card).
    const stashedView = stashed && line.location && (
      <span style={{ display: 'inline-flex', gap: '4px', whiteSpace: 'nowrap' }}><b style={{ ...small, fontWeight: 'normal' }}>STASHED</b>{line.location}</span>
    );
    const fillIn = !readOnly && !columnsLocked && !editing && nothingFilled && (
      <button type="button" aria-label={`Fill in item ${i + 1}: ${blank.map((c) => c.column.label.toUpperCase()).join(', ')}`}
        title={`Blank: ${blank.map((c) => c.column.label.toUpperCase()).join(', ')}`} onClick={() => openAt(blank[0].column.id)}
        style={{ ...smallButton, background: 'none', border: '1px dashed var(--green)', color: 'var(--green)', fontFamily: 'inherit', cursor: 'pointer', opacity: 0.8 }}>FILL IN</button>
    );
    // ✎: the card, as a click on the line opens it, for whoever doesn't think to click a name.
    const pencil = !readOnly && (
      <button type="button" aria-label={`Edit item ${i + 1}`} aria-expanded={editing} title={editing ? 'Close its card' : 'Every column, to change'} onClick={() => openAt(null)}
        style={{ marginLeft: plan ? 0 : 'auto', background: editing ? 'var(--green)' : 'none', color: editing ? 'var(--black)' : 'var(--green)', border: '1px solid var(--green)', cursor: 'pointer', padding: '0 4px', fontSize: '0.7rem', lineHeight: 1.2, fontFamily: 'inherit' }}>✎</button>
    );
    // − and + (9d6d3c; approved mockup material-components, answers 8A and 9A): on the line's second row, beside STOWED and ✎,
    // set apart by a rule and a gap, full-size, the number between, never on the name (which opens the line). − at 1 asks
    // first. Not on a spell (in the book or not) nor on an item installed (REMOVE first).
    const lineName = line.name.trim() || `item ${i + 1}`;
    const step: React.CSSProperties = { width: '26px', height: '22px', padding: 0, background: 'none', border: '1px solid var(--green)', color: 'var(--green)', fontFamily: 'inherit', fontSize: '0.85rem', lineHeight: 1, cursor: 'pointer' };
    const stepper = !readOnly && !spell && !locked(i) && (
      <span role="group" aria-label={`How many ${lineName}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', marginLeft: '6px', paddingLeft: '10px', borderLeft: '1px solid var(--dark-green)' }}>
        {lastAsked === i ? (
          <span role="group" aria-label={`Take off the last ${lineName}?`} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', ...small, opacity: 1, color: 'var(--warning)' }}>
            TAKE OFF THE LAST?
            <button type="button" onClick={() => remove(i)} style={{ ...smallButton, background: 'none', border: '1px solid var(--danger)', color: 'var(--danger)', fontFamily: 'inherit', cursor: 'pointer' }}>REMOVE</button>
            <button type="button" onClick={() => setLastAsked(null)} style={{ ...smallButton, background: 'none', border: '1px solid var(--green)', color: 'var(--green)', fontFamily: 'inherit', cursor: 'pointer' }}>KEEP</button>
          </span>
        ) : (
          <>
            <button type="button" aria-label={`One fewer ${lineName}`} title={line.qty > 1 ? 'One fewer' : 'The last one: asks first'} style={step}
              onClick={() => { if (line.qty > 1) patch(i, { ...line, qty: line.qty - 1 }); else setLastAsked(i); }}>−</button>
            <span style={{ minWidth: '2ch', textAlign: 'center', fontSize: '0.7rem' }}>{line.qty}</span>
            <button type="button" aria-label={`One more ${lineName}`} title="One more" style={step} onClick={() => patch(i, { ...line, qty: line.qty + 1 })}>+</button>
          </>
        )}
      </span>
    );
    // Where it is carried, one click to change.
    const carrySelect = (
      <select aria-label={`Item ${i + 1} carried`} value={line.carry} disabled={readOnly || locked(i)} title={lockedTitle ?? 'Where it is carried'}
        // Moved into the stash or out of it (G2): the band it lands in opens, so the line isn't lost from sight.
        onChange={(e) => { const carry = e.target.value as InventoryItem['carry']; patch(i, { ...line, carry }); openBand(carry === 'stash' ? 'stash' : bandOfType(type)); }}
        style={{ ...input, width: 'auto', marginLeft: readOnly && !plan ? 'auto' : 0, fontSize: '0.55rem', letterSpacing: '1px', padding: '0 2px' }}>
        {CARRY_STATES.map((c) => <option key={c.value} value={c.value} title={c.title}>{c.value === 'stash' ? 'STASH' : c.value.toUpperCase()}</option>)}
      </select>
    );
    // A row of the table (8e2a): spanning the row, what comes under it; a cell for each head, a dim dash where it has none.
    const full: React.CSSProperties | undefined = plan ? { gridColumn: '1 / -1' } : undefined;
    const byId = new Map(cells.map((c) => [c.column.id, c]));
    const folded = plan ? plan.folded.map((c) => byId.get(c.id)).filter((c): c is Cell => !!c) : [];
    const rowCell: React.CSSProperties = { padding: '5px 0 3px', minWidth: 0, fontSize: '0.7rem', cursor: readOnly ? 'default' : 'pointer', alignSelf: 'center', textAlign: 'left' };
    const none = <span style={{ ...small, opacity: 0.4 }}>—</span>;
    // A spell's MATERIALS (9d6d3b; approved mockup material-components): each carried or not, cyan or red, never stopping it.
    const materials = materialsOfLine(itemsShown, items, line);
    const materialsView = materials.length > 0 && (
      <span role="note" aria-label={`Item ${i + 1} MATERIALS: ${materials.map(materialWords).join('; ')}`} style={{ display: 'inline-flex', gap: '4px 8px', alignItems: 'center', flexWrap: 'wrap', fontSize: '0.7rem' }}>
        <b style={{ ...small, fontWeight: 'normal' }}>MATERIALS</b>
        {materials.map((m) => <span key={m.item} style={{ color: m.has >= m.count ? 'var(--cyan)' : 'var(--danger)' }}>{materialWords(m)}</span>)}
      </span>
    );
    const tableRow = plan && (
      <>
        <div onClick={opens} style={{ ...rowCell, display: 'flex', flexDirection: 'column', gap: '2px', alignItems: 'flex-start' }}>
          <span style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>{nameView}{marksView}{qtyView}{uniqueView}</span>
          <span style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>{carrySelect}{pencil}{stepper}{fillIn}{stashedView}</span>
        </div>
        {plan.heads.map((h) => {
          const mine = h.columns.map((c) => byId.get(c.id)).filter((c): c is Cell => !!c);
          return (
            <div key={h.key} onClick={opens} style={rowCell}>
              {!mine.length ? none : h.damage
                // Every DAMAGE under one head, a button each, each named where there are two or more (mockup answer 3).
                ? <span style={{ display: 'flex', flexDirection: 'column', gap: '3px', alignItems: 'flex-start' }}>
                    {mine.map((c) => (
                      <span key={c.column.id} style={{ display: 'inline-flex', gap: '5px', alignItems: 'center' }}>
                        {cellView(c, false)}{h.columns.length > 1 && <span style={{ ...small, fontSize: '0.5rem' }}>{c.column.label.toUpperCase()}</span>}
                      </span>
                    ))}
                  </span>
                : cellView(mine[0], false)}
            </div>
          );
        })}
        {folded.length > 0 && (
          // Each on a line of its own, RANGE, then AMMO, then NOTES (the user, 2026-11-25: it reads better, as the mockup had it).
          <div onClick={opens} style={{ ...full, display: 'flex', flexDirection: 'column', gap: '2px', alignItems: 'flex-start', fontSize: '0.7rem', paddingBottom: '3px', cursor: readOnly ? 'default' : 'pointer' }}>
            {folded.map((c) => cellView(c, true))}
          </div>
        )}
        {materialsView && <div style={{ ...full, paddingBottom: '3px' }}>{materialsView}</div>}
      </>
    );
    return (
      <div key={i} data-testid={`gear-line-${i}`} style={plan ? { display: 'contents' } : { borderLeft: `1px solid ${editing ? 'var(--green)' : 'var(--dark-green)'}`, padding: '2px 0 4px 8px', display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0, opacity: stashed ? 0.6 : 1 }}>
        {/* In the STASH, whatever its type: the type said, so GUNS and WEAPONS still read apart. */}
        {tagged && <span style={small}>{type.label.toUpperCase()}</span>}
        {plan ? tableRow : (
          <div onClick={opens} style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 12px', alignItems: 'center', fontSize: '0.7rem', minWidth: 0, cursor: readOnly ? 'default' : 'pointer' }}>
            {nameView}
            {marksView}
            {qtyView}
            {uniqueView}
            {/* Only the columns it has, as words: its item's faint, ROLL beside a DAMAGE or DICE (8a3b). */}
            {cells.map((cell) => cellView(cell, true))}
            {materialsView}
            {stashedView}
            {fillIn}
            {pencil}
            {carrySelect}
            {stepper}
          </div>
        )}
        {/* RELOAD with more than one kind carried (Pistol Rounds, AP Rounds): which, asked on the line. */}
        {asked && asked.index === i && (
          <div role="group" aria-label={`Item ${i + 1} reload ${asked.label} from`} style={{ ...full, display: 'flex', flexWrap: 'wrap', gap: '4px 6px', alignItems: 'center', fontSize: '0.6rem' }}>
            <span style={small}>RELOAD {asked.label} FROM</span>
            {asked.from.map((s) => (
              <button key={s.line} type="button" className="utility-btn" disabled={busy} onClick={() => count(i, asked.column, asked.label, 'reload', s.line)}
                style={{ fontSize: '0.55rem', padding: '1px 6px' }}>{s.name} ×{s.qty}</button>
            ))}
            <button type="button" onClick={() => setAsked(null)}
              style={{ background: 'none', border: 0, color: 'var(--green)', fontFamily: 'inherit', fontSize: '0.55rem', letterSpacing: '1px', cursor: 'pointer', opacity: 0.75 }}>CANCEL</button>
          </div>
        )}
        {said && said.index === i && (
          <span role="status" style={{ ...full, fontSize: '0.6rem', color: 'var(--warning)' }}>{said.text}</span>
        )}
        {/* The card: NAME and HOW MANY, every column as a box, its item's value faint until typed over, "none" where it has
            none; LOCATION; DONE and REMOVE. Under its row, across the table (8e2a); in the tab's width two columns, its DAMAGE
            boxes on the right, under the same DAMAGE word the table has (8e2b; mockup gear-table, answer 7 A). */}
        {editing && (() => {
          const pairs: React.CSSProperties = { display: 'grid', gridTemplateColumns: '90px minmax(0, 1fr)', gap: '3px 8px', alignItems: 'center', minWidth: 0 };
          /** A column's label and box, and UNIQUE under it where the line made it its own. */
          const box = (cell: Cell) => (
            <React.Fragment key={cell.column.id}>
              {/* Beside its box's top, not halfway down a DAMAGE with its words and eˣ open under it. */}
              <span style={{ ...small, textAlign: 'right', alignSelf: 'start', paddingTop: '4px' }}>{cell.column.label.toUpperCase()}{cell.column.kind === 'number' && cell.column.unit ? ` (${cell.column.unit})` : ''}</span>
              {rollsFrom(cell.column.kind) && onReadDice
                ? <DiceBox cell={cell} label={`Item ${i + 1} ${cell.column.label}`} readOnly={columnsLocked} focus={focusAt === cell.column.id} onType={(typed) => patch(i, withLineValue(line, cell.column, typed))} onRead={onReadDice} damageTypes={itemsShown.damage_types} />
                : <CellBox cell={cell} label={`Item ${i + 1} ${cell.column.label}`} readOnly={readOnly || columnsLocked} focus={focusAt === cell.column.id} onType={(typed) => patch(i, withLineValue(line, cell.column, typed))} />}
              {/* Made its own (G5b): said, with the item's value, who changed it when, and THE ITEM'S to put it back. */}
              {cell.unique && (
                <>
                  <span />
                  <span role="group" aria-label={`Item ${i + 1} ${cell.column.label} is unique`} style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap', minWidth: 0 }}>
                    <span style={{ ...smallButton, border: '1px solid var(--warning)', color: 'var(--warning)', padding: '0 4px' }}>UNIQUE</span>
                    {!columnsLocked && (
                      <button type="button" className="utility-btn" aria-label={`Item ${i + 1} ${cell.column.label}: the item's`} title="Back to the item's own"
                        onClick={() => patch(i, withLineValue(line, cell.column, ''))} style={smallButton}>THE ITEM&apos;S</button>
                    )}
                    <span style={{ ...small, overflowWrap: 'anywhere', textAlign: 'left' }}>{itemWas(cell, line)}</span>
                  </span>
                </>
              )}
            </React.Fragment>
          );
          const damages = lc.cells.filter((c) => c.column.kind === 'damage');
          // Two or more DAMAGE boxes together, as the table's one DAMAGE head has them; one is a box like any other.
          const grouped = damages.length > 1;
          const damageGroup = grouped && (
            <div key="damage" role="group" aria-label={`Item ${i + 1} damage`} style={{ ...pairs, gridColumn: '1 / -1', borderLeft: '2px solid var(--dark-green)', paddingLeft: '6px' }}>
              <span style={{ ...small, gridColumn: '1 / -1', textAlign: 'left' }}>DAMAGE</span>
              {damages.map(box)}
            </div>
          );
          // Two columns only in the tab's width, and only with DAMAGE boxes for the right one.
          const twoColumns = !!plan?.wide && damages.length > 0;
          const rest = lc.cells.filter((c) => c.column.kind !== 'damage');
          const top = (
            <>
              <span style={{ ...small, textAlign: 'right' }}>NAME</span>
              <input aria-label={`Item ${i + 1} name`} value={line.name} readOnly={locked(i)} title={lockedTitle} autoFocus={focusAt === 'name'}
                onChange={(e) => patch(i, { ...line, name: e.target.value })} style={input} />
              {!spell && <>
              <span style={{ ...small, textAlign: 'right' }}>HOW MANY</span>
              <input aria-label={`Item ${i + 1} quantity`} type="number" min="1" value={line.qty}
                onChange={(e) => patch(i, { ...line, qty: Math.max(1, Number(e.target.value) || 1) })} style={{ ...input, width: '90px' }} />
              </>}
              {/* PLAYERS CHANGE GEAR off (G6b): said once, above the columns. */}
              {columnsLocked && lc.cells.length > 0 && (
                <>
                  <span />
                  <span role="note" aria-label={`Item ${i + 1} columns`} style={{ ...small, color: 'var(--warning)', opacity: 1 }}>ONLY THE GM CHANGES THESE AT THIS TABLE</span>
                </>
              )}
            </>
          );
          // One column: each box in its place, the DAMAGE group where the first DAMAGE is.
          const inOrder = lc.cells.flatMap((c) => (c.column.kind !== 'damage' || !grouped ? [box(c)] : c === damages[0] ? [damageGroup] : []));
          const location = (
            <>
              <span style={{ ...small, textAlign: 'right' }} title="Where a stashed item actually is">LOCATION</span>
              <input aria-label={`Item ${i + 1} location`} value={line.location} placeholder={stashed ? 'where is it?' : ''}
                onChange={(e) => patch(i, { ...line, location: e.target.value })} style={input} />
            </>
          );
          const foot = (
            <span style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="utility-btn" onClick={() => setOpen(null)} style={{ fontSize: '0.55rem', padding: '1px 10px' }}>DONE</button>
              <span style={{ ...small, fontSize: '0.5rem' }} title="Opening another line closes this one">or ✎ again</span>
              <button type="button" aria-label={`Remove item ${i + 1}`} disabled={locked(i)} title={lockedTitle ?? 'Remove it from the sheet'} onClick={() => remove(i)}
                style={{ marginLeft: 'auto', background: 'none', border: '1px solid var(--danger)', color: 'var(--danger)', fontFamily: 'inherit', fontSize: '0.55rem', letterSpacing: '1px', padding: '1px 8px', cursor: locked(i) ? 'not-allowed' : 'pointer', opacity: locked(i) ? 0.35 : 1 }}>REMOVE</button>
            </span>
          );
          return twoColumns ? (
            <div role="group" aria-label={`Item ${i + 1} columns`} style={{ ...full, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '6px 16px', alignItems: 'start', fontSize: '0.6rem', padding: '3px 0' }}>
              <div style={pairs}>{top}{rest.map(box)}{location}</div>
              <div role="group" aria-label={`Item ${i + 1} damage`} style={{ ...pairs, borderLeft: '2px solid var(--dark-green)', paddingLeft: '8px' }}>
                <span style={{ ...small, gridColumn: '1 / -1', textAlign: 'left' }}>DAMAGE</span>
                {damages.map(box)}
              </div>
              <div style={{ gridColumn: '1 / -1' }}>{foot}</div>
            </div>
          ) : (
            <div role="group" aria-label={`Item ${i + 1} columns`} style={{ ...full, ...pairs, fontSize: '0.6rem', padding: '3px 0' }}>
              {top}
              {inOrder}
              {location}
              <span />
              {foot}
            </div>
          );
        })()}
        {plan ? <div style={full}>{under(i)}</div> : under(i)}
        {/* The row's end, under whatever came with it. */}
        {plan && <div aria-hidden style={{ ...full, borderBottom: '1px solid color-mix(in srgb, var(--dark-green) 70%, transparent)' }} />}
      </div>
    );
  };
  return (
    <div ref={measure} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {/* The box, and its own × in the theme (the browser's is blue in every theme): Esc clears it too. */}
      <span style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
        <input type="search" className="gear-find" aria-label="Find in your gear" placeholder="Find on your sheet: a name, a type, 2d6, AMMO…" value={find}
          onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setFind(''); }} style={{ ...input, flex: 1 }} />
        {find !== '' && (
          <button type="button" className="utility-btn" aria-label="Clear FIND" title="Clear" onClick={() => setFind('')} style={{ fontSize: '0.7rem', padding: '0 6px', lineHeight: 1.2 }}>×</button>
        )}
      </span>
      {finding && found === 0 && (
        <span role="status" aria-label="What FIND found" style={small}>Nothing on this sheet matches &ldquo;{find.trim()}&rdquo;.</span>
      )}
      {/* A thing made by hand, of any type (G2): it opens under ✎ in its type's band, opened if closed. */}
      {!readOnly && (
        <div role="group" aria-label="Add by hand" style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
          {tables.map(({ type }) => (
            <button key={type.id} type="button" className="utility-btn" style={{ fontSize: '0.55rem', padding: '1px 8px' }} aria-label={`Add a ${type.one} by hand`}
              onClick={() => { write([...items, newLineOf(type)]); setOpen(items.length); setFocusAt('name'); openBand(bandOfType(type)); }}>+ {type.one.toUpperCase()}</button>
          ))}
        </div>
      )}
      {!(finding && found === 0) && shown.map((b) => {
        // While FIND has words, every band open to show what it matched; as left once cleared.
        const closed = !finding && shut.has(b.band);
        // Something landed in it while closed (G3): a short pulse, then bright until opened (opening clears it).
        const fresh = news.has(b.band);
        return (
          <section key={b.band} aria-label={`${b.label} band`} style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
            {/* Not disabled while FIND shows what it found: a disabled button is drawn faint, and the counts must read. */}
            <button type="button" aria-expanded={!closed} onClick={() => { if (!finding) toggle(b.band); }} aria-disabled={finding || undefined}
              title={finding ? 'Showing what FIND matched: clear it to open or close bands' : fresh ? 'Something new landed here: open to see' : closed ? 'Open' : 'Close'}
              className={fresh ? 'gear-band-news' : undefined}
              // Lit in the theme's own color, a tint behind it: cyan is grey in some themes, and would read dimmer.
              style={{ background: fresh ? 'color-mix(in srgb, var(--green) 20%, transparent)' : 'none', border: 0, borderBottom: '1px solid var(--dark-green)', color: 'var(--green)', fontFamily: 'monospace', fontSize: '0.6rem', letterSpacing: '1px', textAlign: 'left', padding: '2px 0', cursor: finding ? 'default' : 'pointer' }}>
              {closed ? '▸' : '▾'} {b.label} · {b.count}
            </button>
            {/* SPELLS' head (2026-12-09): how many wait in the book, and its button. */}
            {!closed && b.band === 'spells' && (b.inBook || onOpenBook) ? (
              <span style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                {b.inBook ? <span role="note" aria-label="In the book" style={small}>{b.inBook} MORE IN THE BOOK</span> : null}
                {onOpenBook && <button type="button" className="utility-btn" onClick={onOpenBook} title="Every spell in the book, to prepare" style={{ fontSize: '0.6rem', padding: '1px 8px' }}>SPELLBOOK ▸</button>}
              </span>
            ) : null}
            {!closed && (b.count === 0
              // While finding, a band with no match says so by its · 0 alone; SPELLS with all in the book says that instead.
              ? (finding || b.inBook ? null : <span style={small}>Nothing here.</span>)
              : <>
                {b.groups.map(({ type, rows }) => {
                  // Its lines a table (8e2a): heads once, what the width can't hold folded under each row.
                  const plan = tablePlan(type, width);
                  return (
                    <section key={type.id} aria-label={`${type.label} gear`} style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}>
                      <span style={heading}>{type.label.toUpperCase()} · {rows.length}</span>
                      <div style={{ display: 'grid', gridTemplateColumns: gridTemplate(plan), columnGap: '10px', alignItems: 'center', minWidth: 0 }}>
                        <span style={headCell}>{type.one.toUpperCase()}</span>
                        {plan.heads.map((h) => <span key={h.key} style={headCell}>{h.label}</span>)}
                        {rows.map((row) => lineView(row, type, false, plan))}
                      </div>
                    </section>
                  );
                })}
                {b.loose.map(({ type, row }) => lineView(row, type, true))}
              </>)}
          </section>
        );
      })}
    </div>
  );
}
