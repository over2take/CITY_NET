import React, { useState } from 'react';

// Some of a game's things named one by one (approved mockup docs/mockups/features-and-dice.html, 2026-12-28): each a chip with its ×, and
// + SPELL or + OPTION, which finds one by its name. Used for the spells a feature gives, and the options ONLY keeps of a list.

/** The first few FIND leaves, and how many more there are. */
export interface Found { shown: { id: string; label: string }[]; more: number }

const chip: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 5, border: '1px solid var(--dark-green)', padding: '1px 3px 1px 7px', fontSize: 11, minWidth: 0, overflowWrap: 'anywhere' };
const btn: React.CSSProperties = { fontFamily: 'monospace', fontSize: 11, padding: '3px 9px' };

export function NamedPicks({ one, label, named, most, found, onName, onDrop, input }: {
  /** What each is called, in small letters: spell, option. */ one: string; label: string; named: { id: string; label: string }[]; most: number;
  found: (find: string) => Found; onName: (id: string) => void; onDrop: (id: string) => void; input: React.CSSProperties;
}) {
  const [find, setFind] = useState<string | null>(null);
  const full = named.length >= most;
  const { shown, more } = found(find ?? '');
  const a = /^[aeiou]/.test(one) ? 'an' : 'a';
  return (
    <span role="group" aria-label={label} style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
      <span style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
        {named.map((s) => (
          <span key={s.id} style={chip}>{s.label.toUpperCase()}
            <button type="button" className="utility-btn" aria-label={`Take off ${s.label}`} style={{ ...btn, padding: '0 5px', color: 'var(--danger)', borderColor: 'var(--danger)' }} onClick={() => onDrop(s.id)}>×</button>
          </span>
        ))}
        <button type="button" className="utility-btn" style={btn} aria-expanded={find !== null} disabled={full} title={full ? `At most ${most}` : undefined} onClick={() => setFind(find === null ? '' : null)}>+ {one.toUpperCase()}</button>
      </span>
      {find !== null && !full && (
        <span role="group" aria-label={`Add ${a} ${one}`} style={{ display: 'flex', flexDirection: 'column', gap: 5, border: '1px solid var(--cyan)', padding: '6px 8px' }}>
          <input type="search" aria-label={`Find ${a} ${one}`} placeholder={`find ${a} ${one}`} value={find} autoFocus style={{ ...input, width: '100%' }} onChange={(e) => setFind(e.target.value)} />
          <span style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {shown.map((s) => <button key={s.id} type="button" className="utility-btn" style={btn} onClick={() => onName(s.id)}>{s.label.toUpperCase()}</button>)}
          </span>
          {(more > 0 || !shown.length) && <span style={{ fontSize: 11, opacity: 0.8 }}>{shown.length ? `${more} more: type some of its name.` : `No other ${one} matches.`}</span>}
        </span>
      )}
    </span>
  );
}
