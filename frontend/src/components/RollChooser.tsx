import React, { useState } from 'react';
import type { SheetField, RollPick } from '../sheets/types';
import { costOf, pickedWords, sentOf, startsWith, type Picked, type Reason } from '../sheets/rollChanges';
import type { LuckNow, LuckShown } from '../sheets/luckPoints';
import { LuckPoints } from './LuckPoints';
import { ToggleSwitch } from './ToggleSwitch';

// The chooser by a custom system's sheet (6b2b; approved mockup docs/mockups/builder-rolls.html,
// 2026-10-19: "a roll with changes asks first; one without rolls straight away"). Opened by a die
// button whose field has more than one roll, or a roll with changes: which roll, the changes picked
// (one that costs something says what, and what the sheet has: a cost the sheet can't pay is off,
// 6b3a), then ROLL or CANCEL. It remembers nothing between rolls; how a roll rolls, and paying for
// it, are the server's.
//
// HOW IT ROLLS (the user, 2026-11-17): the changes that keep the highest or lowest die (Advantage, Disadvantage) are
// one choice, STRAIGHT ROLL first and picked, as two together only cancel out; the others (+1 Forward, Push) stay
// switches that add to it. ROLL and CANCEL sit centered, ROLL saying only that.
//
// What a condition on them picks (2026-12-29; sheets/rollChanges.ts) starts picked, with why under it.

interface Props {
  field: SheetField;
  /** The sheet as it is, for what a cost would take or add. */
  data: Record<string, unknown>;
  /** What a roll a feature gives may be rolled for, where that is one of several (2026-12-28): asked here. */
  of?: { id: string; label: string }[];
  /** What the conditions on them pick for a roll, by its id. */
  reasonsFor?: (rollId: string) => Reason[];
  /** A weapon's HIT (2026-12-29): the points it may spend, here with it, the same ones set aside on the sheet. */
  luck?: { rule: LuckShown; now: LuckNow; armed: number; onArm: (n: number) => void };
  /** The roll picked, and what it is for where that was asked. */
  onRoll: (pick: RollPick, of?: string) => void;
  onCancel: () => void;
}

export function RollChooser({ field, data, of = [], reasonsFor, luck, onRoll, onCancel }: Props) {
  const rolls = field.customRolls ?? [];
  const [rollId, setRollId] = useState(rolls[0]?.id ?? '');
  const [forId, setForId] = useState(of[0]?.id);
  /** What is picked, for the roll it was picked on; until then, what the conditions pick. */
  const [mine, setMine] = useState<Picked | null>(null);
  const roll = rolls.find((r) => r.id === rollId) ?? rolls[0];
  if (!roll) return null;
  const pickRoll = (id: string) => { setRollId(id); setMine(null); };
  const reasons = reasonsFor?.(roll.id) ?? [];
  const picked = mine ?? startsWith(roll.changes, reasons, data);
  const { how, others: changes } = picked;
  const setHow = (id: string) => setMine({ ...picked, how: id });
  const setChanges = (others: string[]) => setMine({ ...picked, others });
  const words = reasons.length ? pickedWords(roll.changes, reasons, picked, 'Yours to change.') : '';
  const keeps = roll.changes.filter((c) => c.keep);
  const others = roll.changes.filter((c) => !c.keep);
  const pill = (on: boolean, off = false): React.CSSProperties => ({
    background: on ? 'var(--green)' : 'none', color: on ? 'var(--black)' : off ? 'var(--danger)' : 'var(--green)', border: `1px solid ${off ? 'var(--danger)' : 'var(--green)'}`,
    fontFamily: 'inherit', fontSize: '0.62rem', letterSpacing: 1, padding: '2px 8px', cursor: off ? 'not-allowed' : 'pointer', opacity: off ? 0.6 : 1,
  });
  return (
    <div role="dialog" aria-label={`Roll ${field.label}`}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onCancel(); } }}
      style={{ position: 'sticky', top: 0, zIndex: 2, border: '1px solid var(--warning)', background: 'var(--black)', padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.7rem', boxShadow: '0 4px 14px rgba(0, 0, 0, 0.6)' }}>
      <div style={{ color: 'var(--warning)', letterSpacing: 1, fontSize: '0.62rem' }}>ROLL · {field.label.toUpperCase()}</div>
      {of.length > 0 && (
        <label style={{ display: 'flex', gap: 6, justifyContent: 'center', alignItems: 'center' }}>
          FOR
          <select value={forId} onChange={(e) => setForId(e.target.value)} style={{ background: 'var(--black)', color: 'var(--green)', border: '1px solid var(--green)', fontFamily: 'inherit', fontSize: '0.65rem', padding: '2px 4px' }}>
            {of.map((x) => <option key={x.id} value={x.id}>{x.label.toUpperCase()}</option>)}
          </select>
        </label>
      )}
      {rolls.length > 1 && (
        <div role="radiogroup" aria-label="Which roll" style={{ display: 'flex', flexWrap: 'wrap', gap: 5, justifyContent: 'center' }}>
          {rolls.map((r) => (
            <button key={r.id} type="button" role="radio" aria-checked={r.id === roll.id} onClick={() => pickRoll(r.id)}
              style={{ background: r.id === roll.id ? 'var(--green)' : 'none', color: r.id === roll.id ? 'var(--black)' : 'var(--green)', border: '1px solid var(--green)', fontFamily: 'inherit', fontSize: '0.62rem', letterSpacing: 1, padding: '2px 8px', cursor: 'pointer' }}>
              {r.label.toUpperCase()}
            </button>
          ))}
        </div>
      )}
      {keeps.length > 0 && (
        <div role="radiogroup" aria-label="How it rolls" style={{ display: 'flex', flexWrap: 'wrap', gap: 5, justifyContent: 'center' }}>
          <button type="button" role="radio" aria-checked={how === ''} onClick={() => setHow('')} style={pill(how === '')}>STRAIGHT ROLL</button>
          {keeps.map((c) => {
            const cost = c.cost ? costOf(c.cost, data) : null;
            const off = !!cost && !cost.can;
            return (
              <button key={c.id} type="button" role="radio" aria-checked={how === c.id} disabled={off} onClick={() => setHow(c.id)} style={pill(how === c.id, off)}
                title={off ? (c.cost!.adds ? 'That would take it past its highest' : 'There is not enough to pay it') : undefined}>
                {c.label.toUpperCase()}{cost ? ` · ${cost.words}` : ''}
              </button>
            );
          })}
        </div>
      )}
      {others.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {others.map((c) => {
            const on = changes.includes(c.id);
            const cost = c.cost ? costOf(c.cost, data) : null;
            const off = !!cost && !cost.can;
            return (
              <ToggleSwitch key={c.id} on={on} disabled={off} color={off ? 'var(--danger)' : 'var(--cyan)'}
                title={off ? (c.cost!.adds ? 'That would take it past its highest' : 'There is not enough to pay it') : undefined}
                onChange={(next) => setChanges(next ? [...changes, c.id] : changes.filter((x) => x !== c.id))}
                label={`${c.label.toUpperCase()}${cost ? ` · ${cost.words}` : ''}`}
                style={{ fontFamily: 'inherit', fontSize: '0.62rem', opacity: off ? 0.6 : 1 }} />
            );
          })}
        </div>
      )}
      {words && <span role="note" aria-label="Why" style={{ textAlign: 'center', fontSize: '0.62rem', color: 'var(--warning)' }}>{words}</span>}
      {luck && <div style={{ display: 'flex', justifyContent: 'center' }}><LuckPoints {...luck} /></div>}
      <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
        <button type="button" autoFocus onClick={() => onRoll({ rollId: roll.id, changes: sentOf(picked) }, forId)}
          style={{ background: 'var(--warning)', color: 'var(--black)', border: 0, fontFamily: 'inherit', fontWeight: 'bold', fontSize: '0.65rem', letterSpacing: 1, padding: '3px 12px', cursor: 'pointer' }}>
          ROLL
        </button>
        <button type="button" onClick={onCancel}
          style={{ background: 'none', color: 'var(--green)', border: '1px dashed var(--green)', fontFamily: 'inherit', fontSize: '0.62rem', letterSpacing: 1, padding: '3px 10px', cursor: 'pointer' }}>
          CANCEL
        </button>
      </div>
    </div>
  );
}
