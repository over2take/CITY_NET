import React, { useState } from 'react';
import type { Definition } from '../sheets/systemsApi';
import { namedOn, spellsToName, withNamed, LEARN_LIMITS, type LearnsSpells } from '../sheets/learnsSpells';

// The spells a feature names (approved mockup docs/mockups/features-and-dice.html, part 4, 2026-12-28), for THESE SPELLS and MORE TO PICK FROM:
// each with its ×, and + SPELL, which finds one of the game's by its name. What it reads and writes is sheets/learnsSpells.ts.

const chip: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 5, border: '1px solid var(--dark-green)', padding: '1px 3px 1px 7px', fontSize: 11, minWidth: 0, overflowWrap: 'anywhere' };
const btn: React.CSSProperties = { fontFamily: 'monospace', fontSize: 11, padding: '3px 9px' };

export function NamedSpells({ definition, learns, onChange, input }: { definition: Definition; learns: LearnsSpells; onChange: (learns: LearnsSpells) => void; input: React.CSSProperties }) {
  const [find, setFind] = useState<string | null>(null);
  const named = namedOn(definition, learns);
  const full = named.length >= LEARN_LIMITS.named;
  const { shown, more } = spellsToName(definition, learns, find ?? '');
  return (
    <span role="group" aria-label="Spells" style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
      <span style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
        {named.map((s) => (
          <span key={s.id} style={chip}>{s.label.toUpperCase()}
            <button type="button" className="utility-btn" aria-label={`Take off ${s.label}`} style={{ ...btn, padding: '0 5px', color: 'var(--danger)', borderColor: 'var(--danger)' }} onClick={() => onChange(withNamed(learns, s.id, false))}>×</button>
          </span>
        ))}
        <button type="button" className="utility-btn" style={btn} aria-expanded={find !== null} disabled={full} title={full ? `At most ${LEARN_LIMITS.named}` : undefined} onClick={() => setFind(find === null ? '' : null)}>+ SPELL</button>
      </span>
      {find !== null && !full && (
        <span role="group" aria-label="Add a spell" style={{ display: 'flex', flexDirection: 'column', gap: 5, border: '1px solid var(--cyan)', padding: '6px 8px' }}>
          <input type="search" aria-label="Find a spell" placeholder="find a spell" value={find} autoFocus style={{ ...input, width: '100%' }} onChange={(e) => setFind(e.target.value)} />
          <span style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {shown.map((s) => <button key={s.id} type="button" className="utility-btn" style={btn} onClick={() => onChange(withNamed(learns, s.id, true))}>{s.label.toUpperCase()}</button>)}
          </span>
          {(more > 0 || !shown.length) && <span style={{ fontSize: 11, opacity: 0.8 }}>{shown.length ? `${more} more: type some of its name.` : 'No other spell matches.'}</span>}
        </span>
      )}
    </span>
  );
}
