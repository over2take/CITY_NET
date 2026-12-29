import React from 'react';
import type { Definition } from '../sheets/systemsApi';
import { featuresWithUses, givesSlots, type Feature, type Spends } from '../sheets/choices';
import { levelWord } from '../sheets/casting';
import { HINTS } from '../sheets/builderHelp';
import { FieldName } from './HelpHint';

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
 * feature's, so many of them, or a casting pool's slot of a level or higher.
 */
export function SpendsPicker({ definition, feature, input, onChange }: { definition: Definition; feature: Feature; input: React.CSSProperties; onChange: (spends: Spends | null) => void }) {
  const others = featuresWithUses(definition, feature.id);
  const slots = givesSlots(definition);
  const s = feature.spends;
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
          <input type="number" min={1} max={MOST} aria-label="How many it spends" value={s.count ?? 1} style={{ ...input, width: 60 }}
            onChange={(e) => { const n = Math.min(MOST, Math.max(1, Math.trunc(Number(e.target.value)) || 1)); onChange(n === 1 ? { feature: s.feature } : { feature: s.feature, count: n }); }} />
        </span>
      )}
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
