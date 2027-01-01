import React from 'react';
import { HEALS, type Heals } from '../sheets/healTo';

// Who a HEALING heals (2026-12-15; approved mockup docs/mockups/healing-spells.html): ONE, EACH IN FULL or SPLIT, on the builder's item and
// (2026-12-17) on a line's own card alike.

export function HealsPicker({ name, heals, onPick, label, disabled = false, style }: {
  /** Whose it is, for the group's name. */
  name: string;
  heals: Heals;
  onPick: (heals: Heals) => void;
  /** Said before them, where nothing beside them does. */
  label?: React.ReactNode;
  disabled?: boolean;
  style?: React.CSSProperties;
}) {
  return (
    <span role="group" aria-label={`${name} heals`} style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
      {label}
      {HEALS.map((h) => (
        <button key={h.id} type="button" className={`utility-btn${h.id === heals ? ' active' : ''}`} aria-pressed={h.id === heals} title={h.why} disabled={disabled}
          style={style} onClick={() => onPick(h.id)}>{h.label}</button>
      ))}
    </span>
  );
}
