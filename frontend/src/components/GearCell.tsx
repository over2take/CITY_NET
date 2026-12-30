import React from 'react';
import type { DamageTypeShown } from '../sheets/gearItems';
import type { InventoryItem } from '../sheets/inventory';
import { rollsFrom, countOf, cellWords, diceRead, valueText, type Cell } from '../sheets/gearTypes';
import { cellShown } from '../sheets/gearWorked';
import type { GearDiceRead } from '../sheets/gearDice';
import { reserveOf, reserveWords } from '../sheets/gearTable';
import { healsOf } from '../sheets/healTo';
import type { GearCounts } from '../hooks/useGearCounts';
import { HelpHint } from './HelpHint';
import { IconLook } from './IconLook';
import { diceOnly } from '../sheets/damageRows';

// One column of a line of gear as it is played (8a3b to 8e2a, out of GearTypeTables 2026-12-16 so GEAR and ACTIONS have the one
// button): its words, or what its dice come to as a button with the sum behind a "?", a COUNT with its FIRE and RELOAD.

const small: React.CSSProperties = { fontSize: '0.55rem', letterSpacing: '1px', opacity: 0.65 };
const smallButton: React.CSSProperties = { fontSize: '0.5rem', padding: '0 5px', letterSpacing: '1px', flexShrink: 0 };

/**
 * A worked-out number as its button (8e1; mockup gear-table): a solid box, the theme's color, a lone d20's bonus larger;
 * the item's faint as its words were, a line's own bright.
 */
const workedButton = (bonus: boolean, items: boolean): React.CSSProperties => ({
  background: 'none', border: '1px solid var(--green)', color: 'var(--green)', fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap',
  fontSize: bonus ? '0.85rem' : '0.72rem', fontWeight: 'bold', padding: '0 6px', lineHeight: 1.5, opacity: items ? 0.85 : 1,
  display: 'inline-flex', alignItems: 'center',
});

export function GearCell({ typeIcons = true, cell, line, index, items, label, withWord, reads, damageTypes = [], heals, temp = false, onRoll, counts, reloadTag, known = [] }: {
  cell: Cell;
  line: InventoryItem;
  /** The line's place in the inventory, as the server is told it. */
  index: number;
  items: InventoryItem[];
  /** What its buttons are called, for a screen reader: "Item 1 DAMAGE", "Cutlass DAMAGE". */
  label: string;
  /** Named (WORD) where no head says it. */
  withWord: boolean;
  /** What each DAMAGE and DICE comes to on this character (8e1), by its text. */
  reads: Map<string, GearDiceRead>;
  damageTypes?: DamageTypeShown[];
  /** False where a TYPE column says a DAMAGE's types (2026-12-18): the dice alone here. */
  typeIcons?: boolean;
  /** Who a HEALING heals, as its item says. */
  heals?: 'one' | 'each' | 'split';
  /** Its HEALING gives temporary health (2026-12-29). */
  temp?: boolean;
  onRoll?: (index: number, column: string) => void;
  /** A COUNT's button and RELOAD; none where the server isn't asked. */
  counts?: GearCounts;
  /** What RELOAD TAKES of a turn, on ACTIONS. */
  reloadTag?: React.ReactNode;
  /** The game's items, for a renamed line that RELOAD finds by which it is (2026-12-17). */
  known?: { id: string; label: string }[];
}) {
  const { column } = cell;
  const rolls = rollsFrom(column.kind) && onRoll;
  // A COUNT (8a4b; decision 6 of the gear mockup): "AMMO 4 / 6", its button and RELOAD beside it, like ROLL.
  const left = column.kind === 'count' && counts ? countOf(line, cell) : null;
  const word = column.label.toUpperCase();
  const button = (column.button || 'USE').toUpperCase();
  const reload = column.reload ?? [];
  const typeLook = (name: string | null) => (name ? damageTypes.find((t) => t.name.trim().toUpperCase() === name) : undefined);
  // Worked out on this character (8e1): the sum done as the button, the formula behind its "?"; as typed where it
  // has no plain sum or won't roll; as before until the server has read it.
  const read = rolls ? reads.get(diceRead(cell)) : null;
  const shown = rolls ? cellShown(diceRead(cell), read) : null;
  // A HIT that is a skill's own roll (2026-12-29): whose.
  const skill = read && read.ok && !read.blank ? read.skill : undefined;
  return (
    <span role="note" aria-label={`${label}: ${cellWords(cell, line)}`} style={{ display: 'inline-flex', gap: '4px', alignItems: 'center', flexWrap: 'wrap', textAlign: 'left',
      // Words wrap in their column (RANGE, NOTES); a number and its buttons keep together.
      ...(column.kind === 'text' ? { overflowWrap: 'anywhere' } : { whiteSpace: 'nowrap' }) }}>
      {withWord && <b style={{ ...small, fontWeight: 'normal' }}>{word}</b>}
      {shown?.kind === 'roll' ? (
        <button type="button" className="utility-btn" aria-label={`Roll ${label}`} title={`Roll ${valueText(cell.value)}`}
          onClick={() => onRoll!(index, column.id)} style={workedButton(shown.parts.length === 1 && /^[+−]\d+$/.test(shown.parts[0].text), cell.own === undefined)}>
          {shown.parts.map((p, k) => {
            const look = typeLook(p.type);
            return (
              <React.Fragment key={k}>
                {k > 0 && <span style={{ opacity: 0.7, margin: '0 4px' }}>+</span>}
                <span data-testid="worked">{p.text}</span>
                {typeIcons && look && <span aria-hidden title={look.name.toUpperCase()} style={{ display: 'inline-flex', marginLeft: '2px' }}><IconLook icon={look.icon} drawn={look.drawn} size={11} /></span>}
              </React.Fragment>
            );
          })}
        </button>
      ) : (
        <span title={cell.own === undefined ? 'As the item has it' : 'This line\'s own'} style={{ opacity: cell.own === undefined ? 0.7 : 1 }}>{!typeIcons && column.kind === 'damage' ? diceOnly(cellWords(cell, line)) : cellWords(cell, line)}</span>
      )}
      {rolls && shown?.kind !== 'roll' && shown?.kind !== 'wont' && (
        <button type="button" className="utility-btn" aria-label={`Roll ${label}`} title={`Roll ${valueText(cell.value)}`}
          onClick={() => onRoll(index, column.id)} style={smallButton}>ROLL</button>
      )}
      {skill && <span style={{ ...small, border: '1px solid currentColor', padding: '0 4px', lineHeight: 1.5, opacity: 0.75 }}>{skill.label.toUpperCase()}{skill.with ? ` WITH ${skill.with.toUpperCase()}` : ''}</span>}
      {/* A caster with no casting class rolls 1d20 alone, for the GM to judge (9d6e3a; mockup class-spell-hit, answer 5A). */}
      {cell.classless && <span style={{ ...small, color: 'var(--warning)' }}>NO CASTING CLASS</span>}
      {shown && shown.kind !== 'reading' && <HelpHint text={cell.why ? `${cell.why}: ${shown.hint}` : shown.hint} />}
      {/* Who it heals (2026-12-15; mockup healing-spells), as the item says; a line made by hand's, one. */}
      {column.kind === 'heal' && rolls && <span style={{ ...small, border: '1px solid currentColor', padding: '0 4px', lineHeight: 1.5, opacity: 0.75 }}>{healsOf(heals).said}{temp ? ' · TEMPORARY HEALTH' : ''}</span>}
      {left && (
        <button type="button" className="utility-btn" aria-label={`${button} ${label}`} disabled={counts!.busy || left.now <= 0}
          title={left.now <= 0 ? `No ${word} left` : `Use one of the ${word}`}
          onClick={() => counts!.count(index, column.id, word, 'spend')} style={smallButton}>{button}</button>
      )}
      {left && reload.length > 0 && (
        <button type="button" className="utility-btn" aria-label={`Reload ${label}`} disabled={counts!.busy || left.now >= left.most}
          title={left.now >= left.most ? `The ${word} is full` : `From ${reload.join(' or ')} you carry`}
          onClick={() => counts!.count(index, column.id, word, 'reload')} style={smallButton}>RELOAD</button>
      )}
      {left && reload.length > 0 && reloadTag}
      {/* What it reloads from, carried (8e2a; the user: "a weapon may only hold 20 but the player could have 800"). */}
      {left && reload.length > 0 && (
        <span role="note" aria-label={`${label} carried`} style={{ ...small, opacity: 0.85 }}>· {reserveWords(reserveOf(items, reload, index, (name) => known.find((k) => k.label.trim().toLowerCase() === name.trim().toLowerCase())?.id))}</span>
      )}
    </span>
  );
}

/** Under the line that asked: RELOAD with more than one kind carried (Pistol Rounds, AP Rounds), which; or what the server said no with. */
export function GearCountSays({ index, label, counts, style }: { index: number; label: string; counts: GearCounts; style?: React.CSSProperties }) {
  const { asked, said, busy } = counts;
  return (
    <>
      {asked && asked.index === index && (
        <div role="group" aria-label={`${label} reload ${asked.label} from`} style={{ ...style, display: 'flex', flexWrap: 'wrap', gap: '4px 6px', alignItems: 'center', fontSize: '0.6rem' }}>
          <span style={small}>RELOAD {asked.label} FROM</span>
          {asked.from.map((s) => (
            <button key={s.line} type="button" className="utility-btn" disabled={busy} onClick={() => counts.count(index, asked.column, asked.label, 'reload', s.line)}
              style={{ fontSize: '0.55rem', padding: '1px 6px' }}>{s.name} ×{s.qty}</button>
          ))}
          <button type="button" onClick={counts.cancel}
            style={{ background: 'none', border: 0, color: 'var(--green)', fontFamily: 'inherit', fontSize: '0.55rem', letterSpacing: '1px', cursor: 'pointer', opacity: 0.75 }}>CANCEL</button>
        </div>
      )}
      {said && said.index === index && (
        <span role="status" style={{ ...style, fontSize: '0.6rem', color: 'var(--warning)' }}>{said.text}</span>
      )}
    </>
  );
}
