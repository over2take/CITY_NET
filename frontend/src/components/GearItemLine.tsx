import React, { useState } from 'react';
import type { ItemShown, ItemAction, GearRow, SlotCounter, InstallCounter } from '../sheets/gearItems';
import { slotCountAsked } from '../sheets/gearItems';
import type { CastAction, PayWay } from '../sheets/casting';
import { useCasting } from '../hooks/useCasting';
import { CastButton, PayWith, UseMaterials } from './CastControls';
import type { UseBox } from '../sheets/materials';

// A system's item on its gear line, and the slot counters over the gear (7e3b; approved mockup docs/mockups/items.html).
// Only draws: what each line says and asks is sheets/gearItems.ts gearRow, and the server decides (itemAction).

const small: React.CSSProperties = { fontSize: '0.55rem', letterSpacing: '1px' };
const tag = (color: string): React.CSSProperties => ({ ...small, border: `1px solid ${color}`, color, padding: '1px 4px', lineHeight: 1.3 });
const button = (on?: true, hot?: true): React.CSSProperties => ({
  fontSize: '0.55rem', padding: '1px 6px', whiteSpace: 'nowrap',
  ...(on ? { background: 'color-mix(in srgb, var(--green) 25%, transparent)' } : {}),
  ...(hot ? { borderColor: 'var(--warning)', color: 'var(--warning)' } : {}),
});

/** One item's line under its gear row: the NEEDS tag, WEAR and ATTUNE, what it is doing; a spell's CAST (9d3c). Its features' uses are on ACTIONS (2026-12-17). */
export function GearItemLine({ item, row, onItem, pay, onCast, use }: {
  item: ItemShown;
  row: GearRow;
  onItem?: (action: ItemAction) => void;
  /** A spell's ways to pay (sheets/casting.ts waysToPay), given only for one ready to CAST: free for a cantrip. */
  pay?: { free: boolean; ways: PayWay[] } | null;
  /** Casts it (the castFromPool socket). */
  onCast?: (action: CastAction) => void;
  /**
   * USE beside CAST (9d6d3b; approved mockup material-components, answers 6A and 7A): ticked, a cast takes what the spell USES
   * off the gear; kept by spell. None carried, it can't be ticked, a tick kept, dimmed and saying what is carried.
   */
  use?: UseBox | null;
}) {
  const casting = useCasting(item.id, pay, onCast);
  return (
    <div data-testid={`gear-item-${item.id}`} style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: '2px', padding: '0 0 4px 8px', borderLeft: '1px solid var(--cyan)' }}>
      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ ...small, color: 'var(--cyan)' }} title={item.description}>{item.label.toUpperCase()}</span>
        {row.tag && <span style={{ ...tag('var(--cyan)'), ...(row.high ? { opacity: 0.6 } : {}) }}>{row.tag}</span>}
        {row.buttons.map((b) => (
          <button key={b.label} type="button" className="utility-btn" aria-label={`${b.label} ${item.label}`} aria-pressed={b.on ? true : undefined}
            disabled={!b.action || !onItem} title={b.title} onClick={() => { if (b.action) onItem?.(b.action); }} style={button(b.on, b.hot)}>
            {b.label}
          </button>
        ))}
        <CastButton item={item} casting={casting} />
        <UseMaterials item={item} casting={casting} use={use} onItem={onItem} />
        {row.say && <span role="note" aria-label={`${item.label}: what it is doing`} style={{ ...small, color: row.say.warn ? 'var(--warning)' : 'var(--green)', opacity: row.say.warn ? 1 : 0.75 }}>{row.say.text}</span>}
      </div>
      <PayWith item={item} casting={casting} high={!!row.high} />
    </div>
  );
}

/** The GM's box for one character's count of a slot: blank or the system's number puts it back. Keyed by the count, so a
 *  new one from the server starts it again. */
function OwnCount({ counter, onItem }: { counter: SlotCounter; onItem: (action: ItemAction) => void }) {
  const [typed, setTyped] = useState(String(counter.count));
  const send = () => {
    const asked = slotCountAsked(counter, typed);
    if (asked) onItem(asked); else setTyped(String(counter.count));
  };
  return (
    <input aria-label={`${counter.label}: how many this character has`} type="number" min={0} max={20} value={typed}
      title={`The system gives ${counter.standard}. Blank puts it back.`}
      onChange={(e) => setTyped(e.target.value)} onBlur={send} onKeyDown={(e) => { if (e.key === 'Enter') send(); }}
      style={{ width: '38px', background: 'color-mix(in srgb, var(--black) 50%, transparent)', border: '1px solid var(--green)', color: 'var(--green)', fontFamily: 'inherit', fontSize: '0.6rem', padding: '0 2px' }} />
  );
}

/** The slots over the gear: ATTUNED 2 OF 3, amber when full; the GM may set this character's own count. And the installs' costs (7e4c). */
export function GearSlots({ counters, installs = [], gm, onItem }: { counters: SlotCounter[]; installs?: InstallCounter[]; gm: boolean; onItem?: (action: ItemAction) => void }) {
  if (!counters.length && !installs.length) return null;
  return (
    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
      {counters.map((c) => (
        <span key={c.id} role="group" aria-label={`${c.label} slots`} style={{ ...tag(c.full ? 'var(--warning)' : 'var(--green)'), display: 'inline-flex', gap: '4px', alignItems: 'center' }}>
          {c.label} {c.used} OF {gm && onItem ? <OwnCount key={c.count} counter={c} onItem={onItem} /> : c.count}
          {c.own && <span style={{ opacity: 0.7 }}>· THEIR OWN (SYSTEM {c.standard})</span>}
        </span>
      ))}
      {/* Each install's cost against its limit (7e4c): CYBERWARE · STRAIN 2.75 OF 3, amber at it. */}
      {installs.map((c) => (
        <span key={c.id} role="group" aria-label={`${c.label} installs`} style={{ ...tag(c.full ? 'var(--warning)' : 'var(--green)'), display: 'inline-flex', gap: '4px', alignItems: 'center' }}>{c.text}</span>
      ))}
    </div>
  );
}
