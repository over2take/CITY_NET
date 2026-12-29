import React, { useState } from 'react';
import type { ChoicesAction, FeatureShown, Worked } from '../sheets/choicesShown';
import type { PoolWorked } from '../sheets/casting';
import { costOn } from '../sheets/featureCost';
import { useFeaturePay } from '../hooks/useFeaturePay';
import { PayCount, PaySlots } from './FeatureUse';
import { featureHeals } from '../sheets/healTo';

const small: React.CSSProperties = { fontSize: '0.55rem', letterSpacing: '1px', opacity: 0.75, border: '1px solid currentColor', padding: '0 4px', lineHeight: 1.5 };
const btn: React.CSSProperties = { background: 'none', border: '1px solid var(--cyan)', color: 'var(--cyan)', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.6rem', letterSpacing: '1px', padding: '1px 7px' };

/**
 * HEAL on a feature that heals (2026-12-15; approved mockup docs/mockups/healing-spells.html, answer 5A), beside its uses, on a class's
 * feature and an item's: its dice as they roll on this character, one use spent; or, where its uses are the healing (Lay on Hands), how
 * many of them, asked here. One that spends another's uses, or a slot, pays that (2026-12-28), and
 * one that PUTS a condition ON does it with the same press. Who it heals is picked from the dice tray.
 */
export function FeatureHeal({ f, worked, pools = [], can, ask }: { f: FeatureShown; worked: Worked; pools?: PoolWorked[]; can: boolean; ask: (action: ChoicesAction) => void }) {
  const [points, setPoints] = useState<string | null>(null);
  const heals = worked.heals[f.id];
  const cost = costOn(f, worked, pools);
  const pay = useFeaturePay(cost, (paid) => ask({ kind: 'heal', feature: f.id, ...paid }));
  if (!f.healing || !heals) return null;
  const use = worked.uses[f.id];
  const left = use ? use.max - use.spent : null;
  const off = !can || left === 0 || !!cost?.short;
  const n = Number(points);
  const ok = Number.isInteger(n) && n >= 1 && n <= (left ?? 0);
  const send = () => { ask({ kind: 'heal', feature: f.id, points: n }); setPoints(null); };
  return (
    <span role="group" aria-label={`${f.label} healing`} style={{ display: 'inline-flex', gap: '5px', alignItems: 'center', flexWrap: 'wrap' }}>
      <PayCount of={f.label} pay={pay} can={can} />
      {points === null || off ? (
        <button type="button" aria-label={`Heal with ${f.label}`} disabled={off} style={{ ...btn, ...(off ? { opacity: 0.4, cursor: 'default' } : {}) }}
          title={left === 0 ? 'None left' : cost?.short ? cost.short : f.healing.how === 'self' ? (heals.points ? 'Say how much, for themselves' : 'Roll it, for themselves') : heals.points ? 'Say how much, then pick who from the dice tray' : 'Roll it, then pick who from the dice tray'}
          onClick={() => (heals.points ? setPoints('') : pay.press())}>HEAL{heals.text ? ` ${heals.text}` : ''}</button>
      ) : (
        <>
          <input type="text" inputMode="numeric" autoFocus aria-label={`How much of ${f.label}`} value={points} onChange={(e) => setPoints(e.target.value.replace(/\D/g, '').slice(0, 5))}
            onKeyDown={(e) => { if (e.key === 'Enter' && ok) send(); if (e.key === 'Escape') { e.stopPropagation(); setPoints(null); } }}
            style={{ width: '40px', background: 'var(--black)', color: 'var(--green)', border: '1px solid var(--green)', fontFamily: 'inherit', fontSize: '0.65rem', padding: '1px 4px' }} />
          <span style={{ fontSize: '0.6rem' }}>OF {left}</span>
          <button type="button" disabled={!ok} style={{ ...btn, ...(ok ? {} : { opacity: 0.4, cursor: 'default' }) }} onClick={send}>HEAL</button>
          <button type="button" style={{ ...btn, borderStyle: 'dashed' }} onClick={() => setPoints(null)}>NOT NOW</button>
        </>
      )}
      <PaySlots of={f.label} pay={pay} />
      {f.healing.temp && <span style={small}>TEMPORARY HEALTH</span>}
      <span style={small}>{f.healing.temp ? featureHeals(f.healing.how).label : featureHeals(f.healing.how).said}</span>
    </span>
  );
}
