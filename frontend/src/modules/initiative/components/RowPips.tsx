import React from 'react';
import type { PipKind, RowPip } from '../hooks/useTurnPips';

/**
 * A combatant's THIS TURN on their tracker row (approved mockup docs/mockups/actions-tab.html, Q10 and Q11 A): a small square for each
 * action they have, in its kind's color with its first letter, hollow once used. Only read here: the sheet ticks them.
 */
export function RowPips({ name, kinds, pips }: { name: string; kinds: PipKind[]; pips: RowPip[] }) {
  const shown = pips.map((p) => ({ ...p, of: kinds.find((k) => k.id === p.kind) })).filter((p) => p.of && p.max > 0);
  if (!shown.length) return null;
  const said = shown.map((p) => (p.stopped ? `${p.of!.label.toUpperCase()} stopped` : `${p.of!.label.toUpperCase()} ${p.max - p.spent} of ${p.max}`)).join(', ');
  return (
    <span role="img" aria-label={`${name} this turn: ${said} left`} title={`This turn: ${said} left`} style={{ display: 'inline-flex', gap: '2px', flexWrap: 'wrap', flexShrink: 0, maxWidth: 90 }}>
      {shown.flatMap((p) => Array.from({ length: p.max }, (_, i) => {
        const left = i >= p.spent && !p.stopped;
        const color = p.of!.color;
        return (
          <span key={`${p.kind}-${i}`} aria-hidden style={{ width: 10, height: 10, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box',
            fontSize: '0.42rem', fontWeight: 'bold', lineHeight: 1, border: `1px solid ${color}`,
            // A stopped kind crossed out (2026-12-17).
            background: p.stopped ? 'linear-gradient(to top right, transparent 44%, var(--danger) 44%, var(--danger) 56%, transparent 56%)' : left ? color : 'none', color: left ? 'var(--black)' : color, opacity: left ? 1 : 0.7 }}>
            {(p.of!.label.trim()[0] ?? '?').toUpperCase()}
          </span>
        );
      }))}
    </span>
  );
}
