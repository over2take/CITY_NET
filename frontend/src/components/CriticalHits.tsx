import React, { useState } from 'react';
import type { Definition, systemsApi } from '../sheets/systemsApi';
import { criticalOf, criticalConditions, withCritical, criticalWords, IS_WORDS, DOES_WORDS, START, MOST_TEXT, type Critical, type CriticalDoes } from '../sheets/criticals';
import { useFormulaBox } from '../hooks/useFormulaBox';
import { HINTS } from '../sheets/builderHelp';
import { FieldName } from './HelpHint';
import { OnlyWith } from './OnlyWith';
import { ToggleSwitch } from './ToggleSwitch';
import { DiceCriticals } from './DiceCriticals';
import { hasSpells } from '../sheets/learnsSpells';

// CRITICAL HITS, under IN THIS GAME on the DAMAGE TYPES page (approved mockup docs/mockups/hits-and-defense.html, section 1, all A,
// 2026-12-28): what makes a hit critical (NONE to start, a FACE of the die, or BEATEN BY how much), what it does to the damage, and
// whether the die's highest and lowest faces decide a hit by themselves. Since features-and-dice, part 8 (2026-12-28), how many more of the
// damage's first die it adds; and ONLY WITH a house rule (2026-12-29) for criticals at all, those dice, and a hit critical for its target's
// condition. Last, one the damage's own dice make (DiceCriticals.tsx). What it reads and writes is sheets/criticals.ts.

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
  const more = useFormulaBox({
    definition, api, kind: 'formula', value: c.more, onChange: (text) => put({ more: text }), id: 'critical-more', label: 'How many more of its first die',
    placeholder: 'none', maxLength: MOST_TEXT, inputStyle: { ...input, width: '100%' },
  });
  const by = criticalConditions(definition);
  const waits = (label: string, hint: string, value: string, say: (rule: string) => Partial<Critical>) => (
    <OnlyWith definition={definition} value={value || undefined} label={label} hint={hint} style={small} beside selectStyle={{ ...input, justifySelf: 'start' }} onChange={(rule) => put(say(rule ?? ''))} />
  );
  return (
    <section aria-label="Critical hits" style={{ borderTop: '1px solid var(--dark-green)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span style={small}>CRITICAL HITS</span>
      <div style={{ display: 'grid', gridTemplateColumns: '130px minmax(0, 1fr)', gap: '8px 12px', alignItems: 'center' }}>
        <FieldName beside hint={HINTS['damage.criticalIs']} style={small}>A CRITICAL IS</FieldName>
        <Choices name="A critical is" options={IS_WORDS} value={c.is} onPick={(is) => {
          const kept = { ...held, ...(c.is ? { does: c.does } : {}), ...(c.at ? { at: c.at } : {}), ...(c.by ? { by: c.by } : {}), ...(c.is ? { more: c.more, moreMelee: c.moreMelee, moreNotSpells: c.moreNotSpells, with: c.with, moreWith: c.moreWith, conditionsWith: c.conditionsWith } : {}) };
          setHeld(kept);
          put({ ...kept, is });
        }} />
        {c.is && <>
          {waits('ONLY WITH', HINTS['damage.criticalWith'], c.with, (rule) => ({ with: rule }))}
          <FieldName beside htmlFor="critical-number" hint={HINTS[beaten ? 'damage.criticalBy' : 'damage.criticalAt']} style={small}>{beaten ? 'BY AT LEAST' : 'THIS OR HIGHER'}</FieldName>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, maxWidth: 420 }}>{box.field}{box.help}</div>
          <FieldName beside htmlFor="critical-does" hint={HINTS['damage.criticalDoes']} style={small}>IT DOES</FieldName>
          <select id="critical-does" value={c.does} style={{ ...input, justifySelf: 'start' }} onChange={(e) => put({ does: e.target.value as CriticalDoes })}>
            {(Object.keys(DOES_WORDS) as CriticalDoes[]).map((d) => <option key={d} value={d}>{DOES_WORDS[d]}</option>)}
          </select>
          <FieldName beside htmlFor="critical-more" hint={HINTS['damage.criticalMore']} style={small}>AND ADDS</FieldName>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, maxWidth: 420 }}>{more.field}{more.help}
            <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <span style={{ ...why, fontSize: 11 }}>more of its first die</span>
              {c.more.trim() && <Choices name="More dice for" options={[[true, 'MELEE'], [false, 'ANY']]} value={c.moreMelee} onPick={(moreMelee) => put({ moreMelee })} />}
              {c.more.trim() && (hasSpells(definition) || c.moreNotSpells) && <ToggleSwitch label="NOT SPELLS" on={c.moreNotSpells} onChange={(moreNotSpells) => put({ moreNotSpells })} />}
            </span>
          </div>
          {c.more.trim() && waits('THOSE ONLY WITH', HINTS['damage.criticalMoreWith'], c.moreWith, (rule) => ({ moreWith: rule }))}
          <FieldName beside hint={HINTS['damage.criticalConditions']} style={small}>BY A CONDITION</FieldName>
          <span style={why}>{by.length ? by.map((x) => `${x.name.toUpperCase()} (${x.critical === 'melee' ? 'MELEE' : 'ANY'})`).join(', ') : 'None yet: set A HIT ON THEM on a condition, on CONDITIONS.'}</span>
          {(by.length > 0 || c.conditionsWith) && waits('THAT ONLY WITH', HINTS['damage.criticalConditionsWith'], c.conditionsWith, (rule) => ({ conditionsWith: rule }))}
        </>}
        <FieldName beside hint={HINTS['damage.criticalHighest']} style={small}>HIGHEST FACE</FieldName>
        <Choices name="Highest face" options={[[false, 'COUNTS AS ROLLED'], [true, 'ALWAYS HITS']]} value={c.highest} onPick={(highest) => put({ highest })} />
        <FieldName beside hint={HINTS['damage.criticalLowest']} style={small}>LOWEST FACE</FieldName>
        <Choices name="Lowest face" options={[[false, 'COUNTS AS ROLLED'], [true, 'ALWAYS MISSES']]} value={c.lowest} onPick={(lowest) => put({ lowest })} />
      </div>
      <p role="status" aria-label="Critical hits in words" style={why}>{criticalWords(definition)}</p>
      <DiceCriticals definition={definition} edit={edit} api={api} />
    </section>
  );
}
