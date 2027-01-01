import React from 'react';
import type { ItemAction, ItemShown } from '../sheets/gearItems';
import { levelWord, spellOfItem, NOTHING_PAYS, TOO_HIGH } from '../sheets/casting';
import { targetsSaid } from '../sheets/castHigher';
import type { UseBox } from '../sheets/materials';
import type { Casting } from '../hooks/useCasting';

// CAST, USE and PAY WITH on a spell's line (9d3c, 9d6d3b; out of GearItemLine 2026-12-17 so GEAR and ACTIONS cast alike). What they ask
// is hooks/useCasting.ts; null, nothing is drawn.

const small: React.CSSProperties = { fontSize: '0.55rem', letterSpacing: '1px' };
const button: React.CSSProperties = { fontSize: '0.55rem', padding: '1px 6px', whiteSpace: 'nowrap' };

/** CAST on a spell's line. */
export function CastButton({ item, casting }: { item: ItemShown; casting: Casting | null }) {
  if (!casting) return null;
  // A slot and one of a feature's uses (2026-12-29): how many of those are left, and with none it can't be cast.
  const also = item.also;
  return (
    <button type="button" className="utility-btn" disabled={also?.left === 0} aria-label={`CAST ${item.label}`} aria-expanded={casting.free ? undefined : casting.paying}
      title={[casting.free ? 'A cantrip: nothing spent' : also ? (also.left === 0 ? `No ${also.name} left` : `A slot, and one use of ${also.name}`) : 'Pick what pays for it', targetsSaid(item.targets).toLowerCase()].filter(Boolean).join(' · ')} onClick={casting.press} style={button}>CAST{also ? ` · ${also.left} LEFT` : ''}{item.targets ? ` · ${targetsSaid(item.targets)}` : ''}</button>
  );
}

/** CAST FREE, beside CAST (2026-12-29; approved mockup docs/mockups/spells-attacks-rerolls.html, part 4): one for each feature that casts it with no slot. */
export function CastFree({ item, casting }: { item: ItemShown; casting: Casting | null }) {
  if (!casting || !item.free?.length) return null;
  return <>{item.free.map((w) => (
    <button key={w.feature} type="button" className="utility-btn" aria-label={`CAST ${item.label} FREE with ${w.name}`} disabled={w.left === 0} onClick={() => casting.freely(w.feature)} style={button}
      title={w.left === 0 ? `No ${w.name} left` : `${w.name}: no slot spent${w.left === null ? '' : ', one of its uses'}`}>CAST FREE{w.left === null ? '' : ` · ${w.left} LEFT`}</button>
  ))}</>;
}

/**
 * USE, beside CAST on GEAR and on its MATERIALS line on ACTIONS (9d6d3b; approved mockup material-components, answers 6A and 7A): ticked, a cast takes what the spell USES off
 * the gear; kept by spell. None carried, it can't be ticked, a tick kept, dimmed and saying what is carried.
 */
export function UseMaterials({ item, casting, use, onItem }: { item: ItemShown; casting: Casting | null; use?: UseBox | null; onItem?: (action: ItemAction) => void }) {
  if (!casting || !use) return null;
  return (
    <label title={use.enough ? 'Ticked, a cast takes these off your gear; kept for the next' : 'None carried to take: the cast goes on without them'}
      style={{ ...small, display: 'inline-flex', gap: '4px', alignItems: 'center', color: 'var(--warning)', opacity: use.enough ? 1 : 0.5, cursor: use.enough && onItem ? 'pointer' : 'default' }}>
      <input type="checkbox" aria-label={`USE ${use.words} when casting ${item.label}`} checked={use.on} disabled={!use.enough || !onItem}
        onChange={(e) => onItem?.({ kind: 'useMaterials', item: item.id, on: e.target.checked })} style={{ margin: 0, accentColor: 'var(--warning)' }} />
      USE {use.words}
    </label>
  );
}

/** PAY WITH, open under the line once CAST is pressed for a spell a pool pays for; `high`, no pool of theirs could. */
export function PayWith({ item, casting, high }: { item: ItemShown; casting: Casting | null; high: boolean }) {
  if (!casting?.paying) return null;
  return (
    <div role="group" aria-label={`Pay for ${item.label}`} style={{ display: 'flex', gap: '4px', alignItems: 'center', flexWrap: 'wrap' }}>
      <span style={{ ...small, color: 'var(--cyan)' }}>CAST {item.label.toUpperCase()} ({levelWord(spellOfItem(item).level)}) · PAY WITH</span>
      {casting.ways.map((w) => (
        <button key={w.label} type="button" className="utility-btn" onClick={() => casting.payWith(w)} style={button}>{w.label}</button>
      ))}
      {!casting.ways.length && <span role="note" style={{ ...small, color: 'var(--warning)' }}>{high ? TOO_HIGH : NOTHING_PAYS}</span>}
      <button type="button" className="utility-btn" onClick={casting.close} style={{ ...button, borderStyle: 'dashed' }}>NOT NOW</button>
    </div>
  );
}
