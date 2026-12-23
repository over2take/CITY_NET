import type { PoolLine } from '../sheets/casting';
import { poolAsked } from '../sheets/casting';
import { spentAfterClick, type ChoicesAction } from '../sheets/choicesShown';

// The CASTING band over ACTIONS' spells (9d3c, over the gear until 2026-12-17; approved mockup docs/mockups/spells-at-the-table.html): each casting pool the
// character has, its slots as pips by level or its points, and the rest that brings it back. Only draws: what each line
// says is sheets/casting.ts poolLines, and CAST spends them (the spell's line, GearItemLine). The pips are buttons
// (2026-12-09: "should the spell slots be bigger? shouldn't I be able to click it to reset it if used on accident?"), the size
// of a feature's uses: a click spends up to one, or puts one spent back; a pool of points has − and +.
//
// Kept in view (9d6d3d; approved mockup material-components, answer 10A): it stays at the top of the GEAR tab as the gear scrolls
// under it (the tab's body scrolls as one since 2026-12-12, and took the slots away), with SPELLBOOK ▸ in its head, moved up from
// the SPELLS band (the user: the book shows what is prepared, so only the button).

const small = { fontSize: '0.55rem', letterSpacing: '1px' } as const;
const step = { fontSize: '0.6rem', padding: '0 6px', lineHeight: 1.3 } as const;

export function CastingBand({ lines, onPool, onOpenBook, top = 0 }: {
  lines: PoolLine[];
  /** Sets a pool's spent count (the pool action); none, the pips only show. */
  onPool?: (action: ChoicesAction) => void;
  /** Opens SPELLBOOK.EXE (9d6d3d), its button in the band's head. */
  onOpenBook?: () => void;
  /** How far from the top it is kept: under ACTIONS' SHOW row (2026-12-17). */
  top?: number;
}) {
  if (!lines.length) return null;
  return (
    <div role="group" aria-label="Casting" style={{ display: 'flex', flexDirection: 'column', gap: '4px', padding: '4px 6px', border: '1px solid var(--cyan)',
      // Solid: the panel's own color over the theme's black, so the gear scrolling under it never shows through.
      position: 'sticky', top, zIndex: 2, background: 'linear-gradient(var(--panel-bg), var(--panel-bg)), var(--black)' }}>
      <span style={{ display: 'flex', gap: '8px', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <span style={{ ...small, color: 'var(--cyan)' }}>CASTING</span>
        {onOpenBook && <button type="button" className="utility-btn" onClick={onOpenBook} title="Every spell in the book, to prepare" style={{ fontSize: '0.6rem', padding: '1px 8px' }}>SPELLBOOK ▸</button>}
      </span>
      {lines.map((l) => (
        <div key={l.feature} role="group" aria-label={`${l.name} pool`} style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', fontSize: '0.65rem' }}>
          <span style={{ minWidth: '9em' }}>{l.name}</span>
          {l.parts.map((p) => {
            const name = `${l.name}${p.label ? ` ${p.label}` : ''}`;
            return (
              <span key={p.label || 'all'} role="group" aria-label={`${name}: ${p.left} of ${p.max} left`} style={{ display: 'inline-flex', gap: '4px', alignItems: 'center' }}>
                {p.label && <span>{p.label}</span>}
                {p.pips ? Array.from({ length: p.max }, (_, i) => {
                  const spent = i < p.spent;
                  return (
                    <button key={i} type="button" aria-label={`${name} slot ${i + 1}`} aria-pressed={spent} disabled={!onPool}
                      title={spent ? 'Spent: click to put it back' : 'Left: click to spend'}
                      onClick={() => onPool?.(poolAsked(l, p, spentAfterClick(i, p.spent)))}
                      style={{ width: 13, height: 13, padding: 0, border: '1px solid var(--cyan)', background: spent ? 'none' : 'var(--cyan)', cursor: onPool ? 'pointer' : 'default' }} />
                  );
                }) : (
                  <>
                    {onPool && <button type="button" className="utility-btn" aria-label={`Spend one ${name}`} disabled={p.left <= 0} onClick={() => onPool(poolAsked(l, p, p.spent + 1))} style={step}>−</button>}
                    <span>{p.left} OF {p.max}</span>
                    {onPool && <button type="button" className="utility-btn" aria-label={`Put one ${name} back`} disabled={p.spent <= 0} onClick={() => onPool(poolAsked(l, p, p.spent - 1))} style={step}>+</button>}
                  </>
                )}
              </span>
            );
          })}
          {!l.parts.length && <span style={{ ...small, opacity: 0.7 }}>NONE AT THIS LEVEL</span>}
          {/* What its class's spells roll to hit and their saves are against (9d6e3b; mockup class-spell-hit, answer 4A). */}
          {l.says && <span title={l.says.title} style={{ ...small, color: 'var(--cyan)' }}>{l.says.text}</span>}
          {l.refill && <span style={{ ...small, opacity: 0.7 }}>· {l.refill}</span>}
        </div>
      ))}
    </div>
  );
}
