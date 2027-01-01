import React from 'react';
import type { Definition, systemsApi } from '../sheets/systemsApi';
import { featuresWithUses, givesSlots, type Feature, type Spends } from '../sheets/choices';
import { levelWord } from '../sheets/casting';
import { HINTS } from '../sheets/builderHelp';
import { FieldName } from './HelpHint';
import { useFormulaBox } from '../hooks/useFormulaBox';

const small: React.CSSProperties = { fontSize: 10, letterSpacing: 2, opacity: 0.75 };
const row: React.CSSProperties = { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' };
const why: React.CSSProperties = { fontSize: 11, lineHeight: 1.45, opacity: 0.85 };
const choice = (on: boolean, off: boolean): React.CSSProperties => ({
  background: on ? 'var(--green)' : 'none', color: on ? 'var(--black)' : 'var(--green)', border: '1px solid var(--dark-green)', fontFamily: 'monospace', fontSize: 11, padding: '2px 8px',
  cursor: off ? 'default' : 'pointer', opacity: off ? 0.45 : 1,
});
/** The most of another's uses at once, and the highest slot asked for (backend featureCost.js LIMITS). */
const MOST = 99;
const LEVELS = Array.from({ length: 10 }, (_, i) => i + 1);

/**
 * SPENDS, under a feature's USES (2026-12-28; approved mockup docs/mockups/features-and-dice.html, part 2): its own, as always, another
 * feature's, so many of them or as many as they pick (2026-12-29; approved mockup docs/mockups/spells-attacks-rerolls.html, part 7), or a casting pool's slot of a level or higher.
 */
export function SpendsPicker({ definition, api, feature, input, onChange }: { definition: Definition; api?: Pick<ReturnType<typeof systemsApi>, 'previewFormulas'>; feature: Feature; input: React.CSSProperties; onChange: (spends: Spends | null) => void }) {
  const others = featuresWithUses(definition, feature.id);
  const slots = givesSlots(definition);
  const s = feature.spends;
  const upto = useFormulaBox({ definition, api, kind: 'uses', value: s && 'feature' in s ? s.upto ?? '' : '', onChange: (text) => { if (s && 'feature' in s) onChange({ ...s, upto: text }); },
    label: 'The most it spends', placeholder: '@level', inputStyle: input });
  const now = !s ? 'own' : 'slot' in s ? 'slot' : 'other';
  const ways: [string, string, boolean, () => void][] = [
    ['own', 'ITS OWN USES', true, () => onChange(null)],
    ['other', 'ANOTHER\'S USES', others.length > 0, () => onChange({ feature: others[0].id })],
    ['slot', 'A SPELL SLOT', slots, () => onChange({ slot: 1 })],
  ];
  return (
    <>
      <span role="group" aria-label="Spends" style={row}>
        <FieldName hint={HINTS['choices.spends']} style={small}>SPENDS</FieldName>
        {ways.map(([id, label, can, go]) => (
          <button key={id} type="button" aria-pressed={now === id} disabled={!can && now !== id} style={choice(now === id, !can && now !== id)} onClick={() => { if (now !== id) go(); }}>{label}</button>
        ))}
      </span>
      {!s && !others.length && !slots && <span style={why}>Nothing else to spend yet: give another feature USES, or a CASTING POOL of slots.</span>}
      {s && 'feature' in s && (
        <span style={row}>
          <span style={small}>WHOSE</span>
          <select aria-label="Whose uses" value={s.feature} style={input} onChange={(e) => onChange({ ...s, feature: e.target.value })}>
            {!others.some((o) => o.id === s.feature) && <option value={s.feature}>GONE, OR WITHOUT USES: PICK ANOTHER</option>}
            {others.map((o) => <option key={o.id} value={o.id}>{o.label.toUpperCase()} ({o.of.toUpperCase()})</option>)}
          </select>
          <span style={small}>HOW MANY</span>
          <span role="group" aria-label="Set, or they pick" style={{ display: 'inline-flex' }}>
            <button type="button" aria-pressed={s.upto === undefined} style={choice(s.upto === undefined, false)} onClick={() => { const { upto, ...set } = s; void upto; onChange(set); }}>SET</button>
            <button type="button" aria-pressed={s.upto !== undefined} style={choice(s.upto !== undefined, false)} onClick={() => { if (s.upto === undefined) onChange({ ...s, upto: '@level' }); }}>THEY PICK</button>
          </span>
          {s.upto !== undefined && <span style={small}>FROM</span>}
          <input type="number" min={1} max={MOST} aria-label="How many it spends" value={s.count ?? 1} style={{ ...input, width: 60 }}
            onChange={(e) => { const n = Math.min(MOST, Math.max(1, Math.trunc(Number(e.target.value)) || 1)); const { count, ...rest } = s; void count; onChange(n === 1 ? rest : { ...rest, count: n }); }} />
          {s.upto !== undefined && <><span style={small}>TO</span><span style={{ width: 150 }}>{upto.field}</span></>}
        </span>
      )}
      {s && 'feature' in s && s.upto !== undefined && <>{upto.help}<span style={why}>They say how many when they press it, never past what is left. Its HEALING and the rolls it gives read @spent, how many.</span></>}
      {s && 'slot' in s && (
        <span style={row}>
          <span style={small}>OF</span>
          <select aria-label="The least slot it takes" value={s.slot} style={input} onChange={(e) => onChange({ slot: Number(e.target.value) })}>
            {LEVELS.map((n) => <option key={n} value={n}>{levelWord(n)} LEVEL</option>)}
          </select>
          <span style={small}>OR HIGHER</span>
          <span style={why}>The player picks which, as casting does.</span>
        </span>
      )}
    </>
  );
}
