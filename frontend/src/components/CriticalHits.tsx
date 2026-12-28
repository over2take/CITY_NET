import React, { useState } from 'react';
import type { Definition, systemsApi } from '../sheets/systemsApi';
import { criticalOf, withCritical, criticalWords, IS_WORDS, DOES_WORDS, START, MOST_TEXT, type Critical, type CriticalDoes } from '../sheets/criticals';
import { useFormulaBox } from '../hooks/useFormulaBox';
import { HINTS } from '../sheets/builderHelp';
import { FieldName } from './HelpHint';

// CRITICAL HITS, under IN THIS GAME on the DAMAGE TYPES page (approved mockup docs/mockups/hits-and-defense.html, section 1, all A,
// 2026-12-28): what makes a hit critical (NONE to start, a FACE of the die, or BEATEN BY how much), what it does to the damage, and
// whether the die's highest and lowest faces decide a hit by themselves. What it reads and writes is sheets/criticals.ts.

interface Props { definition: Definition; edit: (next: Definition) => void; api?: ReturnType<typeof systemsApi> }

const small: React.CSSProperties = { fontSize: 10, letterSpacing: 2, opacity: 0.75 };
const why: React.CSSProperties = { fontSize: 11, lineHeight: 1.45, opacity: 0.85, margin: 0 };
const input: React.CSSProperties = {
  background: 'var(--black)', color: 'var(--green)', border: '1px solid var(--green)', fontFamily: 'monospace', fontSize: 12, padding: '4px 6px', minWidth: 0, boxSizing: 'border-box',
};
const choice = (on: boolean): React.CSSProperties => ({
  fontFamily: 'monospace', fontSize: 11, letterSpacing: 1, padding: '4px 9px', borderStyle: 'solid', background: on ? 'var(--green)' : 'none', color: on ? 'var(--black)' : 'var(--green)',
});

/** A row of choices, one on. */
function Choices<T>({ name, options, value, onPick }: { name: string; options: readonly (readonly [T, string])[]; value: T; onPick: (v: T) => void }) {
  return (
    <span role="group" aria-label={name} style={{ display: 'inline-flex', flexWrap: 'wrap' }}>
      {options.map(([v, label]) => <button key={label} type="button" className="utility-btn" aria-pressed={v === value} style={choice(v === value)} onClick={() => onPick(v)}>{label}</button>)}
    </span>
  );
}

export function CriticalHits({ definition, edit, api }: Props) {
  const c = criticalOf(definition);
  // What the way not picked had typed, given back when it is picked again.
  const [held, setHeld] = useState<Partial<Critical>>({});
  const put = (patch: Partial<Critical>) => edit(withCritical(definition, patch));
  const beaten = c.is === 'beaten';
  const box = useFormulaBox({
    definition, api, kind: 'formula', value: beaten ? c.by : c.at, onChange: (text) => put(beaten ? { by: text } : { at: text }), id: 'critical-number',
    label: beaten ? 'Critical when beaten by at least' : 'Critical on this face or higher', placeholder: beaten ? START.by : START.at, maxLength: MOST_TEXT, inputStyle: { ...input, width: '100%' },
  });
  return (
    <section aria-label="Critical hits" style={{ borderTop: '1px solid var(--dark-green)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span style={small}>CRITICAL HITS</span>
      <div style={{ display: 'grid', gridTemplateColumns: '130px minmax(0, 1fr)', gap: '8px 12px', alignItems: 'center' }}>
        <FieldName beside hint={HINTS['damage.criticalIs']} style={small}>A CRITICAL IS</FieldName>
        <Choices name="A critical is" options={IS_WORDS} value={c.is} onPick={(is) => {
          const kept = { ...held, ...(c.is ? { does: c.does } : {}), ...(c.at ? { at: c.at } : {}), ...(c.by ? { by: c.by } : {}) };
          setHeld(kept);
          put({ ...kept, is });
        }} />
        {c.is && <>
          <FieldName beside htmlFor="critical-number" hint={HINTS[beaten ? 'damage.criticalBy' : 'damage.criticalAt']} style={small}>{beaten ? 'BY AT LEAST' : 'THIS OR HIGHER'}</FieldName>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, maxWidth: 420 }}>{box.field}{box.help}</div>
          <FieldName beside htmlFor="critical-does" hint={HINTS['damage.criticalDoes']} style={small}>IT DOES</FieldName>
          <select id="critical-does" value={c.does} style={{ ...input, justifySelf: 'start' }} onChange={(e) => put({ does: e.target.value as CriticalDoes })}>
            {(Object.keys(DOES_WORDS) as CriticalDoes[]).map((d) => <option key={d} value={d}>{DOES_WORDS[d]}</option>)}
          </select>
        </>}
        <FieldName beside hint={HINTS['damage.criticalHighest']} style={small}>HIGHEST FACE</FieldName>
        <Choices name="Highest face" options={[[false, 'COUNTS AS ROLLED'], [true, 'ALWAYS HITS']]} value={c.highest} onPick={(highest) => put({ highest })} />
        <FieldName beside hint={HINTS['damage.criticalLowest']} style={small}>LOWEST FACE</FieldName>
        <Choices name="Lowest face" options={[[false, 'COUNTS AS ROLLED'], [true, 'ALWAYS MISSES']]} value={c.lowest} onPick={(lowest) => put({ lowest })} />
      </div>
      <p role="status" aria-label="Critical hits in words" style={why}>{criticalWords(definition)}</p>
    </section>
  );
}
