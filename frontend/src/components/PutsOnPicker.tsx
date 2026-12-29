import React from 'react';
import type { Definition } from '../sheets/systemsApi';
import type { PutsOn } from '../sheets/choices';
import { conditionsOf } from '../sheets/conditions';

const why: React.CSSProperties = { fontSize: 11, lineHeight: 1.45, opacity: 0.85 };

/**
 * PUTS ON in a feature's editor (2026-12-28; approved mockup docs/mockups/features-and-dice.html, part 3): one of the game's conditions, on
 * themselves or on who they pick from the dice tray.
 */
export function PutsOnPicker({ definition, puts, id, input, onChange }: { definition: Definition; puts?: PutsOn; id: string; input: React.CSSProperties; onChange: (puts: PutsOn | null) => void }) {
  const offered = conditionsOf(definition);
  const picked = puts?.who === 'picked';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
      <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <select id={id} aria-label="Puts on" value={puts?.condition ?? ''} style={input}
          onChange={(e) => onChange(e.target.value ? { condition: e.target.value, ...(picked ? { who: 'picked' as const } : {}) } : null)}>
          <option value="">NOTHING</option>
          {puts && !offered.some((c) => c.id === puts.condition) && <option value={puts.condition}>GONE FROM CONDITIONS: PICK ANOTHER</option>}
          {offered.map((c) => <option key={c.id} value={c.id}>{c.name.toUpperCase()}</option>)}
        </select>
        {puts && (
          <select aria-label="On whom" value={picked ? 'picked' : 'self'} style={input}
            onChange={(e) => onChange({ condition: puts.condition, ...(e.target.value === 'picked' ? { who: 'picked' as const } : {}) })}>
            <option value="self">THEMSELVES</option>
            <option value="picked">WHO THEY PICK</option>
          </select>
        )}
      </span>
      {puts && <span style={why}>{picked ? 'Using it spends what it costs, then PUT ON in the dice tray says on whom.' : 'Using it spends what it costs and puts the condition on.'} It ends as it says on CONDITIONS, or when it is taken off.</span>}
    </div>
  );
}
