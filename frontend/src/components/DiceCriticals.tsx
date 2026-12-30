import React from 'react';
import type { Definition, systemsApi } from '../sheets/systemsApi';
import { diceCriticalOf, diceCriticalWords, withDiceCritical, LIMITS, START } from '../sheets/diceCriticals';
import { useFormulaBox } from '../hooks/useFormulaBox';
import { HINTS } from '../sheets/builderHelp';
import { FieldName } from './HelpHint';
import { OnlyWith } from './OnlyWith';

// FROM THE DAMAGE DICE, the last part of CRITICAL HITS on DAMAGE TYPES (2026-12-29; approved mockup docs/mockups/rolls-that-change-things.html,
// part 3): a critical found in the damage's own dice, beside the one made on the HIT. Its settings show once it is on. What it reads and writes is
// sheets/diceCriticals.ts.

const small: React.CSSProperties = { fontSize: 10, letterSpacing: 2, opacity: 0.75 };
const why: React.CSSProperties = { fontSize: 11, lineHeight: 1.45, opacity: 0.85, margin: 0 };
const input: React.CSSProperties = {
  background: 'var(--black)', color: 'var(--green)', border: '1px solid var(--green)', fontFamily: 'monospace', fontSize: 12, padding: '4px 6px', minWidth: 0, boxSizing: 'border-box',
};
const choice = (on: boolean): React.CSSProperties => ({
  fontFamily: 'monospace', fontSize: 11, letterSpacing: 1, padding: '4px 9px', borderStyle: 'solid', background: on ? 'var(--green)' : 'none', color: on ? 'var(--black)' : 'var(--green)',
});
const line: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, minWidth: 0 };

/** Two choices, one on. */
function Two({ name, value, off, on, onPick }: { name: string; value: boolean; off: string; on: string; onPick: (v: boolean) => void }) {
  return (
    <span role="group" aria-label={name} style={{ display: 'inline-flex', flexWrap: 'wrap' }}>
      {([[false, off], [true, on]] as const).map(([v, label]) => <button key={label} type="button" className="utility-btn" aria-pressed={v === value} style={choice(v === value)} onClick={() => onPick(v)}>{label}</button>)}
    </span>
  );
}

export function DiceCriticals({ definition, edit, api }: { definition: Definition; edit: (next: Definition) => void; api?: ReturnType<typeof systemsApi> }) {
  const c = diceCriticalOf(definition);
  const put = (patch: Parameters<typeof withDiceCritical>[1]) => edit(withDiceCritical(definition, patch));
  const adds = useFormulaBox({
    definition, api, kind: 'amount', value: c.adds, onChange: (text) => put({ adds: text }), id: 'dice-critical-adds', label: 'How much damage it adds',
    placeholder: 'none', maxLength: LIMITS.adds, inputStyle: { ...input, width: '100%' },
  });
  const number = (label: string, value: number, most: number, set: (n: number) => void) => (
    <input type="number" aria-label={label} min={1} max={most} step={1} value={value} style={{ ...input, width: 60 }} onChange={(e) => { if (e.target.value.trim()) set(Number(e.target.value)); }} />
  );
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: '130px minmax(0, 1fr)', gap: '8px 12px', alignItems: 'center' }}>
        <FieldName beside hint={HINTS['damage.diceCritical']} style={small}>FROM THE DAMAGE DICE</FieldName>
        <Two name="From the damage dice" value={c.on} off="OFF" on="ON" onPick={(on) => put({ on })} />
        {c.on && <>
          <FieldName beside hint={HINTS['damage.diceCriticalWhen']} style={small}>WHEN</FieldName>
          <span style={line}>
            {number('How many dice', c.many, LIMITS.many, (many) => put({ many }))}
            <span style={why}>OR MORE DICE SHOW</span>
            <select aria-label="Which face" value={c.face === null ? 'top' : 'number'} style={input} onChange={(e) => put({ face: e.target.value === 'top' ? null : START.face })}>
              <option value="top">THEIR HIGHEST FACE</option><option value="number">THIS NUMBER OR MORE</option>
            </select>
            {c.face !== null && number('This number or more', c.face, LIMITS.face, (face) => put({ face }))}
          </span>
          <FieldName beside htmlFor="dice-critical-adds" hint={HINTS['damage.diceCriticalAdds']} style={small}>IT ADDS</FieldName>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, maxWidth: 420 }}>{adds.field}{adds.help}<span style={why}>damage: a number, dice or a formula. Blank, none.</span></div>
          <FieldName beside hint={HINTS['damage.diceCriticalArmor']} style={small}>ARMOR</FieldName>
          <Two name="Armor" value={c.stops} off="DOESN'T STOP IT" on="STOPS IT TOO" onPick={(stops) => put({ stops })} />
          <FieldName beside htmlFor="dice-critical-says" hint={HINTS['damage.diceCriticalSays']} style={small}>IT SAYS</FieldName>
          <input id="dice-critical-says" type="text" maxLength={LIMITS.says} value={c.says} placeholder="nothing more" style={{ ...input, width: '100%', maxWidth: 420 }} onChange={(e) => put({ says: e.target.value })} />
          <OnlyWith definition={definition} value={c.with || undefined} hint={HINTS['damage.diceCriticalWith']} style={small} beside selectStyle={{ ...input, justifySelf: 'start' }} onChange={(rule) => put({ with: rule ?? '' })} />
        </>}
      </div>
      <p role="status" aria-label="A critical from the damage dice in words" style={why}>{diceCriticalWords(definition)}</p>
    </>
  );
}
