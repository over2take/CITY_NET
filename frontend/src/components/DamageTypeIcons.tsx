import React from 'react';
import type { DamageTypeShown } from '../sheets/gearItems';
import { typesIn } from '../sheets/damageRows';
import { IconLook } from './IconLook';

/**
 * A line's TYPE (the user, 2026-12-18: "a type header with the icon and a tip when hovered over the icon says the type"): each
 * damage type its DAMAGE says, once, as its icon, its name when hovered; a type with no icon, its name. None, a dash.
 */
export function DamageTypeIcons({ values, types, of }: { values: string[]; types: DamageTypeShown[]; of: string }) {
  const found = values.flatMap((v) => typesIn(v, types)).filter((t, i, all) => all.findIndex((x) => x.name === t.name) === i);
  if (!found.length) return <span aria-label={`${of}: no damage type`} style={{ fontSize: '0.55rem', opacity: 0.4 }}>—</span>;
  return (
    <span role="group" aria-label={`${of} damage type`} style={{ display: 'inline-flex', gap: '5px', alignItems: 'center', flexWrap: 'wrap' }}>
      {found.map(({ name, type }) => (
        <span key={name} role="img" aria-label={name} title={name} style={{ display: 'inline-flex', alignItems: 'center', cursor: 'help', fontSize: '0.55rem', letterSpacing: '1px' }}>
          {type && (type.icon || type.drawn) ? <IconLook icon={type.icon} drawn={type.drawn} size={14} /> : name}
        </span>
      ))}
    </span>
  );
}
