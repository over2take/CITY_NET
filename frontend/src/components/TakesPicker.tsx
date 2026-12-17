import React from 'react';
import type { Definition } from '../sheets/systemsApi';
import { kindName, kindsOffered, takesFrom, takesParts, takesWords, LIMITS, NONE, type Takes } from '../sheets/actionKinds';

// What using something TAKES of a turn (approved mockup docs/mockups/actions-tab.html, section 2): one of the game's kinds of action, and
// how many of it. On an item type, an item, a spell and a feature alike, beside its TAKES name; only where the game's KINDS OF ACTION
// are on, which whoever draws it asks (sheets/actionKinds.ts kindsOffered).

const input: React.CSSProperties = {
  background: 'var(--black)', color: 'var(--green)', border: '1px solid var(--green)', fontFamily: 'monospace', fontSize: 12, padding: '4px 6px', minWidth: 0, boxSizing: 'border-box',
};
const why: React.CSSProperties = { fontSize: 11, lineHeight: 1.45, opacity: 0.85 };

export function TakesPicker({ definition, takes, type, id, name, label, onChange }: {
  definition: Definition;
  takes: Takes | undefined;
  /** An item's type: what it takes unless it says its own. */
  type?: { takes?: Takes };
  /** Its name's, where that is a label beside it; else `label` is said alone, and the words after NONE left out. */
  id?: string;
  name: string;
  label?: string;
  onChange: (takes: Takes | undefined) => void;
}) {
  const { kind, count } = takesParts(takes);
  const types = type ? takesWords(definition, type.takes) : '';
  return (
    <span style={{ display: 'flex', gap: 8, flexWrap: label ? 'nowrap' : 'wrap', alignItems: 'center' }}>
      <select id={id} aria-label={label} value={kind} style={input} onChange={(e) => onChange(takesFrom(e.target.value, count))}>
        <option value="">{types ? `AS ITS TYPE: ${types.toUpperCase()}` : 'NONE'}</option>
        {/* Its own NONE: only where the type takes something, or it says so already. */}
        {(types || kind === NONE) && <option value={NONE}>{types ? 'NONE' : 'NONE, WHATEVER ITS TYPE SAYS'}</option>}
        {kindsOffered(definition).map((k) => <option key={k.id} value={k.id}>{kindName(k)}</option>)}
      </select>
      {kind && kind !== NONE && <>
        <span aria-hidden="true">×</span>
        <select aria-label={`${name}: how many it takes`} value={count} style={input} onChange={(e) => onChange(takesFrom(kind, Number(e.target.value)))}>
          {Array.from({ length: LIMITS.takes }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
        </select>
      </>}
      {!types && !kind && !label && <span style={why}>Takes nothing of a turn: no tag, nothing counted</span>}
    </span>
  );
}
