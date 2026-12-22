import React from 'react';
import { typeAttacks, WAYS, type Way } from '../sheets/attackWays';
import type { ItemType } from '../sheets/itemTypes';

// ATTACKS on the builder's ITEMS page (approved mockup docs/mockups/weapon-animations.html, section 3, 2026-12-22): MELEE or RANGED, two
// buttons on an item type, and on an item a list that is AS ITS TYPE until picked. Only for a type that can attack, which whoever
// draws it asks (sheets/attackWays.ts canAttack).

const seg = (on: boolean): React.CSSProperties => ({
  background: on ? 'var(--green)' : 'none', color: on ? 'var(--black)' : 'var(--green)', border: 0, fontFamily: 'monospace', fontSize: 11, padding: '4px 9px', cursor: 'pointer',
});

export function TypeAttacks({ type, name, onChange }: { type: ItemType; name: string; onChange: (way: Way) => void }) {
  const now = typeAttacks(type);
  return (
    <span role="group" aria-label={`How ${name} attack`} style={{ display: 'inline-flex', border: '1px solid var(--green)', justifySelf: 'start', alignSelf: 'center' }}>
      {WAYS.map((w) => <button key={w} type="button" style={seg(now === w)} aria-pressed={now === w} onClick={() => onChange(w)}>{w.toUpperCase()}</button>)}
    </span>
  );
}

export function ItemAttacks({ type, attacks, id, style, onChange }: { type: ItemType; attacks: Way | undefined; id: string; style?: React.CSSProperties; onChange: (way: Way | undefined) => void }) {
  return (
    <select id={id} value={attacks ?? ''} style={{ ...style, justifySelf: 'start' }} onChange={(e) => onChange((e.target.value || undefined) as Way | undefined)}>
      <option value="">{`AS ITS TYPE: ${typeAttacks(type).toUpperCase()}`}</option>
      {WAYS.map((w) => <option key={w} value={w}>{w.toUpperCase()}</option>)}
    </select>
  );
}
