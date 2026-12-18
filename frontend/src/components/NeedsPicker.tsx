import React, { useState } from 'react';
import type { Need } from '../sheets/itemTypes';
import { LIMITS } from '../sheets/lineMore';

// ITEMS NEEDED as it is picked (9d6d2a; approved mockup docs/mockups/material-components.html): each item a chip with how many, USED and ×;
// under them a box that finds more as it is typed into. The builder's item page's, and (2026-12-17) a line's own card's.

const input: React.CSSProperties = { background: 'var(--black)', color: 'var(--green)', border: '1px solid var(--green)', fontFamily: 'monospace', fontSize: 12, padding: '4px 6px', minWidth: 0, boxSizing: 'border-box' };
const why: React.CSSProperties = { fontSize: 11, lineHeight: 1.45, opacity: 0.85, margin: 0 };
const chip: React.CSSProperties = { letterSpacing: 1, border: '1px solid currentColor', color: 'var(--cyan)', whiteSpace: 'nowrap', fontSize: 11, display: 'inline-flex', gap: 6, alignItems: 'center', padding: '1px 6px' };
const bare: React.CSSProperties = { background: 'none', border: 0, color: 'inherit', cursor: 'pointer', padding: 0, fontFamily: 'monospace', fontSize: 12 };

export function NeedsPicker({ name, id, needs, onChange, labelOf, find, onFind, found, empty, blocked = false, make, onOpen, readOnly = false, style }: {
  /** Whose it is, for its boxes' names. */
  name: string;
  id?: string;
  needs: Need[];
  onChange: (needs: Need[]) => void;
  labelOf: (itemId: string) => string;
  /** What is typed to find more, and the items it finds. */
  find: string;
  onFind: (typed: string) => void;
  found: { id: string; label: string }[];
  /** Said in the box in place of "type to find". */
  empty?: string | null;
  /** Nothing to find, nor to make. */
  blocked?: boolean;
  /** + MAKE IT, the builder's alone: the name typed, no item's yet. */
  make?: { name: string; onMake: () => void };
  /** ✎ on a chip, the builder's alone. */
  onOpen?: (itemId: string) => void;
  readOnly?: boolean;
  /** Its find box's, to match the others beside it. */
  style?: React.CSSProperties;
}) {
  const [open, setOpen] = useState(false);
  const full = needs.length >= LIMITS.needs;
  const add = (itemId: string) => { onChange([...needs, { item: itemId, count: 1 }]); onFind(''); };
  return (
    <>
      <span role="group" aria-label={`${name} needs`} style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        {needs.map((n, k) => {
          const label = labelOf(n.item);
          return (
            <span key={n.item} style={chip}>
              {label} ×
              <input type="number" min={1} max={LIMITS.needed} step={1} value={n.count} readOnly={readOnly} aria-label={`How many ${label}`}
                style={{ ...input, width: 44, padding: '0 3px', fontSize: 11, color: 'var(--cyan)', borderColor: 'var(--cyan)' }}
                onChange={(e) => { const v = Math.trunc(Number(e.target.value)); if (Number.isFinite(v) && v >= 1 && v <= LIMITS.needed) onChange(needs.map((x, j) => (j === k ? { ...x, count: v } : x))); }} />
              <button type="button" aria-pressed={!!n.used} disabled={readOnly} aria-label={`${label}: used by each use`} title="On: using it takes them. Off: they are kept."
                style={{ ...bare, fontSize: 9, letterSpacing: 1, border: '1px solid currentColor', padding: '0 3px', color: n.used ? 'var(--warning)' : 'var(--green)', opacity: n.used ? 1 : 0.6 }}
                onClick={() => onChange(needs.map((x, j) => (j !== k ? x : x.used ? { item: x.item, count: x.count } : { ...x, used: true })))}>USED</button>
              {onOpen && <button type="button" aria-label={`Open ${label} here`} title="Open it here, under the spell" style={bare} onClick={() => onOpen(n.item)}>✎</button>}
              {!readOnly && <button type="button" aria-label={`${name} no longer needs ${label}`} style={bare} onClick={() => onChange(needs.filter((_, j) => j !== k))}>×</button>}
            </span>
          );
        })}
        {!needs.length && <span style={why}>NOTHING NEEDED</span>}
      </span>
      {!readOnly && <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
        <input id={id} type="text" value={find} disabled={full || blocked} autoComplete="off" aria-label={`${name}: add an item it needs`}
          placeholder={full ? `AT MOST ${LIMITS.needs}` : empty ?? '+ AN ITEM: type to find'}
          style={{ ...input, width: 240, maxWidth: '100%', ...style }}
          onChange={(e) => { onFind(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && found.length) { e.preventDefault(); add(found[0].id); }
            if (e.key === 'Escape' && (find || open)) { e.preventDefault(); onFind(''); setOpen(false); }
          }} />
        {/* In the page's flow, not over it (the mockup's overlap, 2026-12-12): what follows moves down. */}
        {open && !full && (found.length > 0 || make) && (
          <span role="group" aria-label={`Items ${name} could need`} style={{ display: 'flex', flexDirection: 'column', border: '1px solid var(--cyan)', minWidth: 'min(240px, 100%)' }}>
            {found.map((k) => (
              <button key={k.id} type="button" style={{ ...bare, fontSize: 11, color: 'var(--cyan)', textAlign: 'left', padding: '3px 8px' }}
                // Before the box loses focus, so the pick isn't lost with the list.
                onMouseDown={(e) => { e.preventDefault(); add(k.id); }}>{k.label}</button>
            ))}
            {make && (
              <button type="button" aria-label={`Make ${make.name} and need it`} style={{ ...bare, fontSize: 11, color: 'var(--warning)', textAlign: 'left', padding: '3px 8px', borderTop: found.length ? '1px solid var(--dark-green)' : 0 }}
                onMouseDown={(e) => { e.preventDefault(); make.onMake(); }}>+ MAKE IT: {make.name.toUpperCase()}</button>
            )}
          </span>
        )}
        {open && !full && find.trim() && !found.length && !make && <span style={why}>No item is called that.</span>}
      </span>}
    </>
  );
}
