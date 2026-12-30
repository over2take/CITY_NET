import React from 'react';
import type { Definition } from '../sheets/systemsApi';
import type { Roll } from '../sheets/rolls';
import { afterNotes, afterWords, LIMITS, movables, whenChoices, whenKey, whenOf, withAfterRoll, type AfterRoll } from '../sheets/afterRoll';
import { btn, field, why } from './statsRulesStyles';

// Step 6 of a roll on ROLLS: AFTER THE ROLL · WHAT IT MOVES (2026-12-29; approved mockup docs/mockups/rolls-that-change-things.html, part 4). A
// row for each number it moves: on what, up or down, how much, and which. What it reads and writes is sheets/afterRoll.ts.

const row: React.CSSProperties = { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' };

export function AfterRollStep({ definition, edit, roll }: { definition: Definition; edit: (next: Definition) => void; roll: Roll }) {
  const rows = roll.after ?? [];
  const all = movables(definition);
  const whens = whenChoices(roll);
  const set = (i: number, patch: Partial<AfterRoll>) => edit(withAfterRoll(definition, roll.id, { set: i, patch }));
  return (
    <>
      {rows.map((m, i) => (
        <div key={i} role="group" aria-label={`Moves ${i + 1}`} style={row}>
          <select aria-label={`Moves ${i + 1}: when`} value={whenKey(m)} style={{ ...field, flex: '1 1 110px', minWidth: 0 }} onChange={(e) => set(i, whenOf(e.target.value))}>
            {!whens.some((w) => w.key === whenKey(m)) && <option value={whenKey(m)}>{`ON ${(m.band ?? m.when).toUpperCase()} (GONE)`}</option>}
            {whens.map((w) => <option key={w.key} value={w.key}>{w.label}</option>)}
          </select>
          <select aria-label={`Moves ${i + 1}: which way`} value={m.way} style={field} onChange={(e) => set(i, { way: e.target.value as AfterRoll['way'] })}>
            <option value="adds">ADDS</option><option value="takes">TAKES</option>
          </select>
          <input type="text" aria-label={`Moves ${i + 1}: how much, a number or dice`} maxLength={LIMITS.amount} value={m.amount} style={{ ...field, width: 64 }} onChange={(e) => set(i, { amount: e.target.value })} />
          <select aria-label={`Moves ${i + 1}: what`} value={m.to} style={{ ...field, flex: '1 1 90px', minWidth: 0 }} onChange={(e) => set(i, { to: e.target.value })}>
            {!all.some((x) => x.id === m.to) && <option value={m.to}>{`${m.to.toUpperCase()} (GONE)`}</option>}
            {all.map((x) => <option key={x.id} value={x.id}>{`${m.way === 'takes' ? 'FROM' : 'TO'} ${x.label}`}</option>)}
          </select>
          <button type="button" className="utility-btn" style={{ ...btn, padding: '1px 7px' }} aria-label={`Remove moves ${i + 1}`} onClick={() => edit(withAfterRoll(definition, roll.id, { remove: i }))}>×</button>
        </div>
      ))}
      <div style={row}>
        <button type="button" className="utility-btn" style={btn} disabled={!all.length || rows.length >= LIMITS.rows} onClick={() => edit(withAfterRoll(definition, roll.id, { add: true }))}>+ MOVE A NUMBER</button>
        {!all.length && <span style={{ opacity: 0.6, fontSize: 11 }}>NOTHING TO MOVE YET: ADD A STAT ON STATS, OR STRESS, SANITY AND THE LIKE IN THE RULE LIBRARY</span>}
      </div>
      <p role="status" aria-label="What it moves in words" style={{ ...why, fontSize: 11 }}>{afterWords(definition, roll)}</p>
      {afterNotes(definition, roll).map((n) => <p key={n} style={{ ...why, fontSize: 11, color: 'var(--warning)' }}>{n}</p>)}
    </>
  );
}
