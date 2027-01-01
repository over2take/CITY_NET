import React from 'react';
import type { ChoicesAction, FeatureShown, Worked } from '../sheets/choicesShown';
import type { PoolWorked } from '../sheets/casting';
import { costOn } from '../sheets/featureCost';
import { useFeaturePay, type FeaturePay } from '../hooks/useFeaturePay';

const small: React.CSSProperties = { fontSize: '0.6rem', padding: '1px 8px' };

/** The slots that could pay for a feature, to pick one of. */
export function PaySlots({ of, pay }: { of: string; pay: FeaturePay }) {
  if (!pay.picking) return null;
  return (
    <span role="group" aria-label={`Pay for ${of}`} style={{ display: 'inline-flex', gap: '4px', alignItems: 'center', flexWrap: 'wrap' }}>
      <span style={{ fontSize: '0.55rem', letterSpacing: '1px', color: 'var(--cyan)' }}>PAY WITH</span>
      {pay.ways.map((w) => <button key={w.label} type="button" className="utility-btn" onClick={() => pay.payWith(w.pays)} style={small}>{w.label}</button>)}
      <button type="button" className="utility-btn" onClick={pay.close} style={{ ...small, borderStyle: 'dashed' }}>NOT NOW</button>
    </span>
  );
}

/** How many uses it spends, where they pick (2026-12-29; approved mockup docs/mockups/spells-attacks-rerolls.html, part 7): − 3 FOCUS +, beside its button. */
export function PayCount({ of, pay, can }: { of: string; pay: FeaturePay; can: boolean }) {
  const p = pay.pick;
  if (!p) return null;
  return (
    <span role="group" aria-label={`How many ${p.label} for ${of}`} style={{ display: 'inline-flex', gap: '4px', alignItems: 'center' }}>
      <button type="button" className="utility-btn" aria-label={`Fewer ${p.label}`} disabled={!can || p.n <= p.least} onClick={() => p.by(-1)} style={small}>−</button>
      <span style={{ fontSize: '0.6rem', color: 'var(--cyan)', whiteSpace: 'nowrap' }}>{p.n} {p.label}</span>
      <button type="button" className="utility-btn" aria-label={`More ${p.label}`} disabled={!can || p.n >= p.most} onClick={() => p.by(1)} style={small}>+</button>
    </span>
  );
}

/**
 * USE on a feature that spends another's uses or a slot, or PUTS a condition ON (then with uses of its own too) (2026-12-28; approved mockup docs/mockups/features-and-dice.html, parts 2 and 3), on ACTIONS and
 * on its card: grayed out, saying why, with too few left. One that heals has HEAL instead (FeatureHeal.tsx), paying the same.
 */
export function FeatureUse({ f, worked, pools, can, ask }: { f: FeatureShown; worked: Worked; pools: PoolWorked[]; can: boolean; ask: (action: ChoicesAction) => void }) {
  const cost = costOn(f, worked, pools);
  const pay = useFeaturePay(cost, (paid) => ask({ kind: 'useFeature', feature: f.id, ...paid }));
  if ((!cost && !f.putsOn) || f.healing) return null;
  const use = worked.uses[f.id];
  const short = cost?.short ?? (use && use.spent >= use.max ? 'None left' : null);
  const does = [cost ? `Spends ${cost.words}` : use ? 'Spends one use' : null, f.putsOn ? `puts ${f.putsOn.name.toUpperCase()} on${f.putsOn.picked ? ' who you pick, from the dice tray' : ''}` : null].filter(Boolean).join(', ');
  return (
    <span style={{ display: 'inline-flex', gap: '5px', alignItems: 'center', flexWrap: 'wrap' }}>
      <PayCount of={f.label} pay={pay} can={can} />
      <button type="button" className="utility-btn" aria-label={`Use ${f.label}`} disabled={!can || !!short} title={short ?? does.charAt(0).toUpperCase() + does.slice(1)} onClick={pay.press} style={small}>USE</button>
      <PaySlots of={f.label} pay={pay} />
    </span>
  );
}
