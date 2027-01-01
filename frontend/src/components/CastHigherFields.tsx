import React from 'react';
import type { Definition } from '../sheets/systemsApi';
import type { Item } from '../sheets/items';
import { HIGHER_LIMITS, withEvery, withTargets, withTemp } from '../sheets/castHigher';

// What an item says beside its columns, on ITEMS (2026-12-29; approved mockup docs/mockups/spells-attacks-rerolls.html, parts 2 and 3):
// what its HEALING gives, how many levels above its own its dice PER LEVEL ABOVE come at, and a spell's TARGETS.

interface Props { definition: Definition; edit: (next: Definition) => void; item: Item }
const small: React.CSSProperties = { fontSize: 10, letterSpacing: 2, opacity: 0.75 };
const row: React.CSSProperties = { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' };
const btn: React.CSSProperties = { fontFamily: 'monospace', fontSize: 11, letterSpacing: 1, padding: '4px 9px' };

/** GIVES, under who a HEALING heals. */
export function TempPicker({ definition, edit, item }: Props) {
  return (
    <span role="group" aria-label={`${item.label || item.id} gives`} style={row}>
      <span style={small}>GIVES</span>
      {([['HEALTH', false], ['TEMPORARY HEALTH', true]] as const).map(([label, temp]) => (
        <button key={label} type="button" className={`utility-btn${temp === !!item.temp ? ' active' : ''}`} aria-pressed={temp === !!item.temp} style={btn} onClick={() => edit(withTemp(definition, item.id, temp))}>{label}</button>
      ))}
    </span>
  );
}

/** EVERY n LEVELS, under its dice PER LEVEL ABOVE. */
export function EveryLevels({ definition, edit, item, input }: Props & { input: React.CSSProperties }) {
  return (
    <span style={row}>
      <span style={small}>EVERY</span>
      <input type="number" min={1} max={HIGHER_LIMITS.every} step={1} aria-label={`${item.label || item.id}: every how many levels above`} value={item.higher_every ?? 1} style={{ ...input, width: 56 }}
        onChange={(e) => edit(withEvery(definition, item.id, Number(e.target.value)))} />
      <span style={small}>{(item.higher_every ?? 1) === 1 ? 'LEVEL' : 'LEVELS'}</span>
    </span>
  );
}

/** A spell's TARGETS, and how many more for each level above. */
export function TargetsField({ definition, edit, item, input, id }: Props & { input: React.CSSProperties; id: string }) {
  const { count, more } = item.targets ?? {};
  return (
    <span style={row}>
      <input id={id} type="number" min={1} max={HIGHER_LIMITS.targets} step={1} placeholder="unsaid" value={count ?? ''} style={{ ...input, width: 72 }}
        onChange={(e) => edit(withTargets(definition, item.id, e.target.value, String(more ?? '')))} />
      <span style={small}>AND</span>
      <input type="number" min={0} max={HIGHER_LIMITS.targets} step={1} placeholder="0" aria-label={`${item.label || item.id}: more targets for each level above`} disabled={count === undefined} value={more ?? ''} style={{ ...input, width: 56 }}
        onChange={(e) => edit(withTargets(definition, item.id, String(count ?? ''), e.target.value))} />
      <span style={small}>MORE FOR EACH LEVEL ABOVE</span>
    </span>
  );
}
