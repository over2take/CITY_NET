import React, { useState } from 'react';
import { canRaise, pointsLeft, pointsWithRoom, raisedTo, withRaised, type Unlocked } from '../sheets/levelUpFlow';
import type { IncreaseShown } from '../sheets/choicesShown';
import type { LevelUpIncreases } from '../sheets/xpMeter';

const small: React.CSSProperties = { fontSize: '0.55rem', letterSpacing: '1px' };
const btn: React.CSSProperties = {
  background: 'none', border: '1px solid var(--green)', color: 'var(--green)', cursor: 'pointer',
  fontFamily: 'inherit', fontSize: '0.6rem', letterSpacing: '1px', padding: '1px 7px', whiteSpace: 'nowrap',
};
const statBox: React.CSSProperties = { border: '1px solid var(--dark-green)', padding: '3px 6px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px', minWidth: 60 };

/**
 * An INCREASE's points to spend: − and + on each stat, what is left, and SPEND, for the server to do (a levelAction, spendIncrease). In
 * WHAT EACH LEVEL GAINED (7d7b2, LevelRecord), and in NEW_CHARACTER.EXE under the pick that gives them (2026-12-29; approved mockup
 * docs/mockups/spells-attacks-rerolls.html, part 6).
 */
export function IncreaseSpend({ feature, label, from = '', increase, data, ask, counted = false }: {
  feature: string; label: string; from?: string; increase: IncreaseShown; data: Record<string, unknown>; ask: (action: Record<string, unknown>) => void;
  /** Says how many are on a stat so far, 1 OF 2 POINTS SPENT, by the name of what gives them. */
  counted?: boolean;
}) {
  const [spreads, setSpreads] = useState<LevelUpIncreases>({});
  const u: Unlocked = { id: feature, label, from, increase };
  const spread = spreads[feature] ?? {};
  const left = pointsLeft(data, u, spread);
  const room = pointsWithRoom(data, u);
  // A stat not set yet, as where the pick comes before the stats: what the points add to it, not a total of nothing.
  const shown = (s: IncreaseShown['stats'][number], on: number) => (!s.ranks?.length && (data[s.id] ?? '') === '' ? `+${on}` : raisedTo(data, s, on));
  const raise = (stat: string, by: 1 | -1) => setSpreads(withRaised(spreads, feature, stat, by));
  return (
    <span role="group" aria-label={`${label}: points to spend`} style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center', minWidth: 0 }}>
      {counted && <span style={{ ...small, flexBasis: '100%', textAlign: 'left', color: 'var(--warning)' }}>{label.toUpperCase()} · {room - left} OF {room} {room === 1 ? 'POINT' : 'POINTS'} SPENT</span>}
      {increase.stats.map((s) => {
        const on = spread[s.id] ?? 0;
        return (
          <span key={s.id} style={statBox}>
            <span style={{ ...small, opacity: 0.8 }}>{s.label.toUpperCase()}</span>
            <b aria-label={`${s.label} with the points`} style={{ fontSize: '0.8rem', color: on ? 'var(--cyan)' : 'var(--green)' }}>{shown(s, on)}</b>
            <span style={{ display: 'flex', gap: '3px' }}>
              <button type="button" style={btn} aria-label={`Less ${s.label}`} disabled={!on} onClick={() => raise(s.id, -1)}>−</button>
              <button type="button" style={btn} aria-label={`More ${s.label}`} disabled={!canRaise(data, u, spread, s.id)} onClick={() => raise(s.id, 1)}>+</button>
            </span>
          </span>
        );
      })}
      <span style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
        <span style={{ ...small, color: left ? 'var(--cyan)' : 'var(--green)' }}>
          {left} {left === 1 ? 'POINT' : 'POINTS'} LEFT{increase.points > 1 ? ` · AT MOST ${increase.most} ON ONE` : ''}{increase.cap !== undefined ? ` · STOPS AT ${increase.cap}` : ''}
        </span>
        <span><button type="button" style={btn} disabled={left !== 0} onClick={() => ask({ kind: 'spendIncrease', feature, spread })}>SPEND</button></span>
      </span>
    </span>
  );
}
