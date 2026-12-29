import React, { useState } from 'react';
import type { ItemShown } from '../sheets/gearItems';
import { levelWord } from '../sheets/casting';
import { learnRows, learnLevels, learnShown, learnedLine, notYetWords, type LearnWorked } from '../sheets/learning';
import type { ChoicesAction } from '../sheets/choicesShown';
import { ReadWords } from './ReadWords';

// The spell picker under a feature that teaches spells (9d4b1; approved mockup docs/mockups/learning-spells.html, all A): on
// the sheet's CHOICES and in the creator's class step. Only draws: what each row is and says is sheets/learning.ts's, and the
// server decides (learn / unlearn through choicesAction).

const small: React.CSSProperties = { fontSize: '0.55rem', letterSpacing: '1px' };
const btn = (on?: boolean): React.CSSProperties => ({ fontSize: '0.55rem', padding: '1px 6px', whiteSpace: 'nowrap', ...(on ? { background: 'color-mix(in srgb, var(--green) 25%, transparent)' } : {}) });

export function LearnSpells({ label, learn, items, can, takeBack, ask }: {
  /** The feature's name. */
  label: string;
  learn: LearnWorked;
  /** The game's items, for each spell's name and words (the render copy's). */
  items: ItemShown[];
  /** The viewer may learn (the player or the GM, the sheet not read-only). */
  can: boolean;
  /** The viewer may take a spell back: the GM, or a player while making their character. */
  takeBack: boolean;
  ask: (action: ChoicesAction) => void;
}) {
  const [find, setFind] = useState('');
  const [level, setLevel] = useState<number | null>(null);
  const rows = learnRows(learn, items);
  const levels = learnLevels(rows);
  const shown = learnShown(rows, find, levels.includes(level ?? -1) ? level : null);
  const full = learn.left <= 0;
  // Afterwards, nothing left to learn and nothing to take back: what it taught, in a line (the mockup's question 4A).
  // A whole list (9d4b3) has nothing to pick or take back.
  const picking = can && !learn.all && (!full || takeBack);

  return (
    <div role="group" aria-label={`${label}: learn spells`} style={{ display: 'flex', flexDirection: 'column', gap: '4px', borderLeft: '1px solid var(--cyan)', padding: '2px 0 2px 8px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
        <span role="status" aria-label={`${label}: learned`} style={{ ...small, color: full ? 'var(--green)' : 'var(--cyan)' }}>{learnedLine(learn, items)}</span>
        {picking && rows.length > 0 && (
          <input type="search" aria-label={`Find a spell for ${label}`} placeholder="find a spell" value={find} onChange={(e) => setFind(e.target.value)}
            style={{ background: 'color-mix(in srgb, var(--black) 50%, transparent)', border: '1px solid var(--green)', color: 'var(--green)', fontFamily: 'inherit', fontSize: '0.6rem', padding: '0 4px', width: '12em', maxWidth: '100%' }} />
        )}
      </div>
      {picking && levels.length > 0 && (
        <div role="group" aria-label={`${label}: level`} style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
          {[null, ...levels].map((l) => (
            <button key={String(l)} type="button" className="utility-btn" aria-pressed={level === l || (l === null && !levels.includes(level ?? -1))}
              onClick={() => setLevel(l)} style={btn(level === l || (l === null && !levels.includes(level ?? -1)))}>{l === null ? 'ANY' : levelWord(l)}</button>
          ))}
        </div>
      )}
      {picking && (shown.length ? shown.map((r) => (
        <div key={r.id} data-testid={`learn-${learn.feature}-${r.id}`} style={{ display: 'flex', justifyContent: 'space-between', gap: '6px', alignItems: 'center', flexWrap: 'wrap', padding: '2px 0', borderBottom: '1px solid var(--dark-green)', ...(r.state === 'later' ? { opacity: 0.5 } : {}) }}>
          <span style={{ fontSize: '0.62rem' }}>{r.label.toUpperCase()} <span style={{ ...small, opacity: 0.7 }}><ReadWords text={r.words} /></span></span>
          {r.state === 'learned' && (
            <button type="button" className="utility-btn" aria-label={`Take back ${r.label}`} disabled={!takeBack} title={takeBack ? (learn.known ? 'Take it back: it stays in the book' : 'Take it back: out of the book') : 'Only your GM takes a spell back once your character is made'}
              onClick={() => ask({ kind: 'unlearn', feature: learn.feature, item: r.id })} style={btn(true)}>{learn.known ? 'PICKED' : 'LEARNED'}{takeBack ? ' ×' : ''}</button>
          )}
          {r.state === 'offer' && (
            <button type="button" className="utility-btn" aria-label={`${learn.known ? 'Pick' : 'Learn'} ${r.label}`} disabled={full} title={full ? `Every one ${learn.known ? 'picked' : 'learned'}: take one back first` : undefined}
              onClick={() => ask({ kind: 'learn', feature: learn.feature, item: r.id })} style={btn()}>{learn.known ? 'PICK' : 'LEARN'}</button>
          )}
          {r.state === 'later' && <span style={{ ...small, opacity: 0.8 }}>{notYetWords(label, learn)}</span>}
        </div>
      )) : <span style={{ ...small, opacity: 0.7 }}>{rows.length ? 'Nothing matches.' : learn.known ? 'Nothing in the book to pick yet.' : 'Nothing to learn here yet.'}</span>)}
    </div>
  );
}
