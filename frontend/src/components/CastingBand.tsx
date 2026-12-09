import type { PoolLine } from '../sheets/casting';
import { pips } from '../sheets/casting';

// The CASTING band over the gear (9d3c; approved mockup docs/mockups/spells-at-the-table.html): each casting pool the
// character has, its slots as pips by level or its points, and the rest that brings it back. Only draws: what each line
// says is sheets/casting.ts poolLines, and CAST spends them (the spell's line, GearItemLine).

const small = { fontSize: '0.55rem', letterSpacing: '1px' } as const;

export function CastingBand({ lines }: { lines: PoolLine[] }) {
  if (!lines.length) return null;
  return (
    <div role="group" aria-label="Casting" style={{ display: 'flex', flexDirection: 'column', gap: '3px', padding: '3px 6px', border: '1px solid var(--cyan)' }}>
      <span style={{ ...small, color: 'var(--cyan)' }}>CASTING</span>
      {lines.map((l) => (
        <div key={l.feature} role="group" aria-label={`${l.name} pool`} style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', fontSize: '0.62rem' }}>
          <span style={{ minWidth: '9em' }}>{l.name}</span>
          {l.parts.map((p) => (
            <span key={p.label || 'all'} aria-label={`${l.name}${p.label ? ` ${p.label}` : ''}: ${p.left} of ${p.max} left`} style={{ display: 'inline-flex', gap: '3px', alignItems: 'center' }}>
              {p.label && <span>{p.label}</span>}
              {p.pips ? <span aria-hidden="true" style={{ color: 'var(--cyan)', letterSpacing: '1px' }}>{pips(p.left, p.max)}</span> : <span>{p.left} OF {p.max}</span>}
            </span>
          ))}
          {!l.parts.length && <span style={{ ...small, opacity: 0.7 }}>NONE AT THIS LEVEL</span>}
          {l.refill && <span style={{ ...small, opacity: 0.7 }}>· {l.refill}</span>}
        </div>
      ))}
    </div>
  );
}
