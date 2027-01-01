import React, { useState } from 'react';
import { LIMITS, atWords, levelsAt, parseLevels, type LevelsAt } from '../sheets/improvements';
import { WholeBox } from './WholeBox';

// An improvement's levels (8L2a; approved mockup docs/mockups/feature-at-levels.html, 2026-12-02): LISTED (4, 8, 12, 16, 19)
// or EVERY n LEVELS FROM m, and on a class NONE, with a strip of the levels from 1 to the highest showing where it comes, and
// the words. ONE FOR ALL's on LEVELS (ImprovementsSection) and each class's on CHOICES (ChoicesPage) are this.

const small: React.CSSProperties = { fontSize: 10, letterSpacing: 2, opacity: 0.75 };
const why: React.CSSProperties = { fontSize: 11, lineHeight: 1.45, opacity: 0.85, margin: 0 };
const row: React.CSSProperties = { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' };
const segGroup: React.CSSProperties = { display: 'inline-flex', flexWrap: 'wrap', border: '1px solid var(--green)' };
const seg = (on: boolean): React.CSSProperties => ({
  background: on ? 'var(--green)' : 'none', color: on ? 'var(--black)' : 'var(--green)', border: 0, fontFamily: 'monospace', fontSize: 11, padding: '3px 10px', cursor: 'pointer',
});
const input: React.CSSProperties = {
  background: 'var(--black)', color: 'var(--green)', border: '1px solid var(--dark-green)', fontFamily: 'monospace', fontSize: 12, padding: '3px 6px', minWidth: 0, boxSizing: 'border-box',
};
/** A level it comes at: filled, so it reads without its color. */
const cell = (hit: boolean): React.CSSProperties => ({
  fontFamily: 'monospace', fontSize: 10, textAlign: 'center', padding: '1px 0', border: `1px solid ${hit ? 'var(--warning)' : 'var(--dark-green)'}`,
  background: hit ? 'var(--warning)' : 'none', color: hit ? 'var(--black)' : 'var(--green)', opacity: hit ? 1 : 0.55,
});

/** LISTED as typed: written once it is left, so 12 doesn't pass through 1, and shown as it now reads. */
function ListedBox({ value, label, onChange }: { value: number[]; label: string; onChange: (next: number[]) => void }) {
  const [text, setText] = useState(value.join(', '));
  const commit = () => { const next = parseLevels(text); setText(next.join(', ')); if (next.length) onChange(next); else setText(value.join(', ')); };
  return (
    <input type="text" aria-label={label} value={text} placeholder="4, 8, 12, 16, 19" style={{ ...input, width: '16em', maxWidth: '100%' }}
      onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); }} />
  );
}

export function LevelsAtField({ name, value, top, whose = '', none = false, onChange }: {
  /** What it is, for the boxes' names: "Ability Score Improvement". */
  name: string;
  value: LevelsAt | null;
  /** The highest level, where the strip and EVERY stop. */
  top: number;
  /** Whose levels, for the words: "Fighter ". */
  whose?: string;
  /** NONE offered, as a class may not place it. */
  none?: boolean;
  onChange: (next: LevelsAt | null) => void;
}) {
  const every = !!value && !Array.isArray(value);
  const levels = levelsAt(value, top);
  const whole = (n: number) => Math.min(LIMITS.level, Math.max(1, n));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
      <span style={row}>
        <span role="group" aria-label={`${name}: its levels`} style={segGroup}>
          {none && <button type="button" aria-pressed={!value} style={seg(!value)} onClick={() => onChange(null)}>NONE</button>}
          <button type="button" aria-pressed={!!value && !every} style={seg(!!value && !every)}
            onClick={() => onChange(Array.isArray(value) ? value : levels.length ? levels : [4])}>LISTED</button>
          <button type="button" aria-pressed={every} style={seg(every)} onClick={() => onChange(every ? value : { every: 4, from: levels[0] ?? 4 })}>EVERY</button>
        </span>
        {value && !every && <ListedBox key={levels.join(',')} value={levels} label={`${name}: levels`} onChange={onChange} />}
        {value && every && <>
          <WholeBox value={(value as { every: number }).every} label={`${name}: every so many levels`} width={48}
            onChange={(n) => onChange({ ...(value as { every: number; from: number }), every: whole(n) })} />
          <span style={small}>LEVELS FROM</span>
          <WholeBox value={(value as { from: number }).from} label={`${name}: from level`} width={48}
            onChange={(n) => onChange({ ...(value as { every: number; from: number }), from: whole(n) })} />
        </>}
      </span>
      {value && <>
        <span aria-label={`${name}: where it comes`} style={{ display: 'grid', gridTemplateColumns: 'repeat(10, minmax(0, 1fr))', gap: 2, maxWidth: 360 }}>
          {Array.from({ length: top }, (_, i) => <span key={i} style={cell(levels.includes(i + 1))}>{i + 1}</span>)}
        </span>
        <p role="status" style={{ ...why, color: 'var(--cyan)', opacity: 1 }}>{atWords(value, top, whose)}</p>
      </>}
    </div>
  );
}
