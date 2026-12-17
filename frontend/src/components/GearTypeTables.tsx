import React, { useState } from 'react';
import { CARRY_STATES, type InventoryItem } from '../sheets/inventory';
import type { ItemsShown } from '../sheets/gearItems';
import { gearTables, gearBands, foundIn, uniqueCells, uniqueTitle, valueText, newLineOf, shownCells, type Cell, type CountAnswer, type CountKind, type TableRow, type TypeShown } from '../sheets/gearTypes';
import { useGearBands } from '../hooks/useGearBands';
import { GearCell, GearCountSays } from './GearCell';
import { GearStepper } from './GearStepper';
import { useGearCounts } from '../hooks/useGearCounts';
import type { GearDiceRead } from '../sheets/gearDice';
import { GearCard } from './GearCard';
import { textsToRead } from '../sheets/gearWorked';
import { useGearReads } from '../hooks/useGearReads';
import { useElementWidth } from '../hooks/useElementWidth';
import { tablePlan, gridTemplate, type TablePlan } from '../sheets/gearTable';
import { materialsOfLine, materialWords } from '../sheets/materials';
import { gearColumns, pressed } from '../sheets/actionsTab';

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
// the columns it has as words, where it is carried (its ROLL, FIRE and RELOAD on ACTIONS since 2026-12-17, EQUIP here to put it there); a click on it opens the card, every column a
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
  /** Whether a line is equipped (2026-12-16), so on ACTIONS: one that isn't, with something to act with, gets EQUIP. Unsaid, none does. */
  equipped?: (index: number) => boolean;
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

/** A head of a type's table (8e2a): small, once, over its column. */
const headCell: React.CSSProperties = { fontSize: '0.5rem', letterSpacing: '1px', opacity: 0.75, borderBottom: '1px solid var(--dark-green)', paddingBottom: '2px', whiteSpace: 'nowrap', alignSelf: 'end', textAlign: 'left' };

const input: React.CSSProperties = {
  background: 'color-mix(in srgb, var(--black) 50%, transparent)', border: '1px solid var(--green)', color: 'var(--green)',
  fontFamily: 'inherit', fontSize: '0.7rem', padding: '1px 4px', width: '100%', boxSizing: 'border-box', minWidth: 0,
};
const heading: React.CSSProperties = { fontSize: '0.55rem', opacity: 0.85, letterSpacing: '1px' };
const small: React.CSSProperties = { fontSize: '0.55rem', letterSpacing: '1px', opacity: 0.65 };
const smallButton: React.CSSProperties = { fontSize: '0.5rem', padding: '0 5px', letterSpacing: '1px', flexShrink: 0 };

export function GearTypeTables({ items, itemsShown, readOnly, columnsLocked = false, write, locked, equipped, on, under, onRoll, onReadDice, onReadLines, readVersion, onCount, inBook, onOpenBook }: Props) {
  // The one line open under ✎, by its place in the inventory.
  const [open, setOpen] = useState<number | null>(null);
  // The box the open card starts at: a column's id from FILL IN, 'name' for a line made by hand, else none.
  const [focusAt, setFocusAt] = useState<string | null>(null);
  // A COUNT's button and RELOAD, what was asked and said of one (hooks/useGearCounts.ts).
  const counts = useGearCounts(onCount);
  // − on a line of 1 (9d6d3c; approved mockup material-components, answer 9A): asking, on the line, before it is taken off.
  const [lastAsked, setLastAsked] = useState<number | null>(null);
  const tables = gearTables(itemsShown, items);
  // How wide the GEAR tab is drawn (8e2a): what each type's row holds.
  const [measure, width] = useElementWidth();
  // What each DAMAGE and DICE comes to on this character (8e1), every line's at once.
  const reads = useGearReads(
    textsToRead(tables.filter((t) => t.type.cast === 'pools').flatMap((t) => t.rows.flatMap((r) => shownCells(r.columns).map((c) => ({ kind: c.column.kind, text: valueText(c.value) }))))),
    onRoll ? onReadLines : undefined, readVersion);
  const patch = (i: number, next: InventoryItem) => write(items.map((it, n) => (n === i ? next : it)));
  const remove = (i: number) => {
    write(items.filter((_, n) => n !== i));
    setOpen((o) => (o === null || o === i ? null : o > i ? o - 1 : o));
    // Lines after it move up: what was asked or said of one is no longer where it was.
    counts.clear();
    setLastAsked(null);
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
    // A thing's dice, counts and save are on ACTIONS with their buttons (2026-12-17); its card has them all.
    const listed = new Set(gearColumns(type).columns.map((c) => c.id));
    const cells = shownCells(lc).filter((c) => listed.has(c.column.id));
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
    const cellView = (cell: Cell, withWord: boolean) => (
      <GearCell key={cell.column.id} cell={cell} line={line} index={i} items={items} label={`Item ${i + 1} ${cell.column.label}`} withWord={withWord} reads={reads} damageTypes={itemsShown.damage_types}
        heals={lc.item?.heals}
        onRoll={onRoll} counts={onCount ? counts : undefined} />
    );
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
    const stepper = !readOnly && !spell && !locked(i) && (
      <GearStepper name={lineName} qty={line.qty} asking={lastAsked === i} onAsk={(on) => setLastAsked(on ? i : null)} onQty={(qty) => patch(i, { ...line, qty })} onRemove={() => remove(i)} />
    );
    // EQUIP (2026-12-16, the user's pick): in hand, so on ACTIONS with its buttons.
    const equip = !readOnly && !spell && equipped && !equipped(i) && lc.cells.some((c) => pressed(c, line)) && (
      <button type="button" className="utility-btn" aria-label={`EQUIP ${lineName}`} title="In hand: its buttons are then on the ACTIONS tab"
        onClick={() => { patch(i, { ...line, carry: 'readied' }); if (stashed) openBand(bandOfType(type)); }} style={{ ...smallButton, padding: '1px 6px' }}>EQUIP</button>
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
          <span style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>{carrySelect}{equip}{pencil}{stepper}{fillIn}{stashedView}</span>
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
            {equip}
            {stepper}
          </div>
        )}
        <GearCountSays index={i} label={`Item ${i + 1}`} counts={counts} style={full} />
        {/* The card: NAME and HOW MANY, every column as a box, its item's value faint until typed over, "none" where it has
            none; LOCATION; DONE and REMOVE. Under its row, across the table (8e2a); in the tab's width two columns, its DAMAGE
            boxes on the right, under the same DAMAGE word the table has (8e2b; mockup gear-table, answer 7 A). */}
        {editing && (
          <GearCard line={line} index={i} columns={lc} itemsShown={itemsShown} readOnly={readOnly} columnsLocked={columnsLocked} lockedTitle={lockedTitle} wide={!!plan?.wide} focusAt={focusAt} style={full}
            onLine={(next) => patch(i, next)} onRemove={() => remove(i)} onClose={() => setOpen(null)} onReadDice={onReadDice} />
        )}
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
                  const plan = tablePlan(gearColumns(type), width);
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
