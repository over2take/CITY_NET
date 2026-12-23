import React from 'react';
import { startAnimation, typeAnimation, typeAttacks, WAYS, type Way } from '../sheets/attackWays';
import { ANIMATIONS, animationName, STARTS, type AnimationId } from '../sheets/attackPlays';
import { damageList } from '../sheets/damageTypes';
import { typesIn } from '../sheets/damageRows';
import type { ItemType } from '../sheets/itemTypes';
import type { Item } from '../sheets/items';
import type { Definition } from '../sheets/systemsApi';
import { AttackPreview } from './AttackPreview';

// ATTACKS on the builder's ITEMS page (approved mockup docs/mockups/weapon-animations.html, section 3, 2026-12-22): MELEE or RANGED, two
// buttons on an item type, and on an item a list that is AS ITS TYPE until picked. Only for a type that can attack, which whoever
// draws it asks (sheets/attackWays.ts canAttack). ANIMATION under it: any of the twelve, whichever way it attacks, with its PREVIEW in the
// weapon's color.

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

/** The first damage type a type's things say, or one item says, by id: the preview's color. An item with no DAMAGE of its own has none, as at the table. */
const damageOf = (definition: Definition, type: ItemType, item?: Item): string | null => {
  const types = damageList(definition).filter((t) => t.on);
  for (const c of type.columns.filter((x) => x.kind === 'damage')) {
    if (!item) return c.usual ?? null;
    const said = typesIn(String(item.values?.[c.id] ?? ''), types)[0];
    if (said) return said.type?.id ?? null;
  }
  return null;
};

/** ANIMATION and its PREVIEW: a type's, starting as its way does, or, given an item, that item's over its type's. */
export function AnimationPicker({ definition, type, item, name, id, style, onChange }: {
  definition: Definition; type: ItemType; item?: Item; name: string; id: string; style?: React.CSSProperties; onChange: (animation: AnimationId | undefined) => void;
}) {
  const way = item?.attacks ?? typeAttacks(type);
  const start = item ? startAnimation(type, item.attacks) : STARTS[way];
  const now = item ? item.animation ?? start : typeAnimation(type);
  return (
    <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 6, minWidth: 0 }}>
      <select id={id} value={item ? item.animation ?? '' : now} style={style}
        onChange={(e) => onChange(e.target.value === '' || (!item && e.target.value === start) ? undefined : e.target.value as AnimationId)}>
        {item && <option value="">{`${way === typeAttacks(type) ? 'AS ITS TYPE' : `AS ${way.toUpperCase()} STARTS`}: ${animationName(start)}`}</option>}
        {ANIMATIONS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select>
      <AttackPreview animation={now} way={way} damageType={damageOf(definition, type, item)} of={name} />
    </span>
  );
}
