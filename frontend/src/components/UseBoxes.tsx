import { spentAfterClick } from '../sheets/choicesShown';

/** A feature's uses as boxes to tick (7a3b1), on CHOICES and ACTIONS alike: a click spends up to one, or takes one back; how many are left, and the rest that brings them back, or some of them. */
export function UseBoxes({ label, use, refill, back, also, can, onSpent }: {
  label: string; use: { max: number; spent: number }; refill: string | null; back?: string; also?: { rest: string; back?: string }; can: boolean; onSpent: (spent: number) => void;
}) {
  return (
    <span role="group" aria-label={`${label} uses`} style={{ display: 'inline-flex', gap: '3px', alignItems: 'center' }}>
      {Array.from({ length: use.max }, (_, i) => {
        const left = i >= use.spent;
        return (
          <button key={i} type="button" aria-label={`${label} use ${i + 1}`} aria-pressed={!left} disabled={!can}
            title={left ? 'Left: click to spend' : 'Spent: click to take back'}
            onClick={() => onSpent(spentAfterClick(i, use.spent))}
            style={{ width: 11, height: 11, padding: 0, border: '1px solid var(--cyan)', background: left ? 'var(--cyan)' : 'none', cursor: can ? 'pointer' : 'default' }} />
        );
      })}
      <span style={{ fontSize: '0.6rem', opacity: 0.65, letterSpacing: '1px' }}>{use.max - use.spent} OF {use.max}{refill ? ` · ${refill.toUpperCase()}${back ? `, ${back} BACK` : ''}` : ''}{also ? ` · ${also.rest.toUpperCase()}${also.back ? `, ${also.back} BACK` : ''}` : ''}</span>
    </span>
  );
}
