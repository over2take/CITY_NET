import React from 'react';
import type { ItemShown } from '../sheets/gearItems';
import { learnRows, notYetWords, type LearnWorked } from '../sheets/learning';
import { canToggle, confirmWords, swappedIn, tickState, tickedOf, withToggled, type SpellsTicked } from '../sheets/levelUpSpells';

// LEVEL_UP.EXE's SPELLS step (9d4b2b; approved mockup docs/mockups/learning-spells.html, section 4): a card for each feature that
// teaches spells with something to decide at the new level, its whole list ticked with each spell's words, untick old and
// tick new, then confirm. Only draws: what each box may do and what the card says is sheets/levelUpSpells.ts's.

const small: React.CSSProperties = { fontSize: '0.6rem', letterSpacing: '1px' };
const box = (on: boolean): React.CSSProperties => ({
  fontSize: '0.6rem', padding: '1px 8px', whiteSpace: 'nowrap', background: on ? 'color-mix(in srgb, var(--green) 25%, transparent)' : 'none',
});

export function LevelUpSpells({ learns, labelOf, items, kept, gm, confirmed, onTicked, onConfirmed }: {
  /** The features the step shows (levelUpSpells.ts spellSteps). */
  learns: LearnWorked[];
  /** A feature's name, by id. */
  labelOf: (feature: string) => string;
  items: ItemShown[];
  /** The ticked lists as kept with the place. */
  kept: SpellsTicked | undefined;
  gm: boolean;
  /** The features confirmed in this window. */
  confirmed: Set<string>;
  onTicked: (feature: string, ticked: string[]) => void;
  onConfirmed: (feature: string, on: boolean) => void;
}) {
  const nameOf = (id: string) => items.find((i) => i.id === id)?.label ?? id;
  return (
    <>
      {learns.map((learn) => {
        const label = labelOf(learn.feature);
        const ticked = tickedOf(learn, kept);
        const state = tickState(learn, ticked, nameOf);
        const done = confirmed.has(learn.feature);
        const swapped = swappedIn(learns, kept, learn);
        // Its rows: what it taught, what it offers at the new level, the next level faint.
        const rows = learnRows({ ...learn, learned: [...new Set([...learn.learned, ...ticked])] }, items);
        return (
          <div key={learn.feature} role="group" aria-label={`${label}: spells`} style={{ border: '1px solid var(--dark-green)', padding: '6px 8px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontSize: '0.75rem' }}>{label.toUpperCase()} <span style={{ ...small, opacity: 0.7 }}>· {learn.count} SPELLS{learn.fresh ? ' · NEW WITH THIS LEVEL' : learn.change === 'none' ? ` · KEPT AS ${learn.known ? 'PICKED' : 'LEARNED'}` : swapped ? ` · ${swapped.out} OF ${swapped.of} SWAPPED` : typeof learn.change === 'number' ? ` · MAY CHANGE UP TO ${learn.change}` : ' · MAY CHANGE ANY'}</span></span>
            <span role="status" aria-label={`${label}: known`} style={{ ...small, color: state.full ? 'var(--green)' : 'var(--cyan)' }}>{state.line}</span>
            {rows.map((r) => {
              const on = ticked.includes(r.id);
              const later = r.state === 'later';
              const may = later ? { ok: false } : canToggle(learn, ticked, r.id, gm, swapped);
              const was = learn.learned.includes(r.id);
              return (
                <div key={r.id} data-testid={`level-spell-${learn.feature}-${r.id}`} style={{ display: 'flex', justifyContent: 'space-between', gap: '6px', alignItems: 'center', flexWrap: 'wrap', borderBottom: '1px solid var(--dark-green)', padding: '2px 0', ...(later ? { opacity: 0.5 } : {}) }}>
                  <span style={{ fontSize: '0.65rem' }}>{r.label.toUpperCase()} <span style={{ ...small, opacity: 0.7 }}>{r.words}{was && !on ? ' · GIVEN UP' : ''}{!was && on ? ' · NEW' : ''}</span></span>
                  {later ? <span style={{ ...small, opacity: 0.8 }}>{notYetWords(label, learn)}</span> : (
                    <button type="button" className="utility-btn" role="checkbox" aria-checked={on} aria-label={`${r.label}: known`} disabled={done || !may.ok}
                      title={done ? 'Confirmed: UNDO to change' : may.why} onClick={() => onTicked(learn.feature, withToggled(ticked, r.id))} style={box(on)}>
                      {on ? `☑ ${learn.known ? 'PICKED' : 'KNOWN'}` : `☐ ${learn.known ? 'PICK' : 'LEARN'}`}
                    </button>
                  )}
                </div>
              );
            })}
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
              {done ? (
                <>
                  <span role="note" style={{ ...small, color: 'var(--green)' }}>✓ CONFIRMED · {state.changed ? 'CHANGED AT FINISH' : 'KEPT AS THEY ARE'}</span>
                  <button type="button" className="utility-btn" onClick={() => onConfirmed(learn.feature, false)} style={box(false)}>UNDO</button>
                </>
              ) : (
                <button type="button" className="utility-btn" disabled={!state.full} title={state.full ? undefined : `${learn.count} known first`}
                  onClick={() => onConfirmed(learn.feature, true)} style={box(false)}>{confirmWords(state)}</button>
              )}
            </div>
          </div>
        );
      })}
    </>
  );
}
