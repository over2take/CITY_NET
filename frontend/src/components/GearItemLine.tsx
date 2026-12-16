import React, { useState } from 'react';
import type { ItemShown, ItemAction, GearRow, SlotCounter, InstallCounter } from '../sheets/gearItems';
import { slotCountAsked } from '../sheets/gearItems';
import { spentAfterClick, type ChoicesAction } from '../sheets/choicesShown';
import { levelWord, spellOfItem, NOTHING_PAYS, TOO_HIGH, type CastAction, type PayWay } from '../sheets/casting';
import type { UseBox } from '../sheets/materials';
import { FeatureHeal } from './FeatureHeal';
import type { Worked } from '../sheets/choicesShown';

// A system's item on its gear line, and the slot counters over the gear (7e3b; approved mockup docs/mockups/items.html).
// Only draws: what each line says and asks is sheets/gearItems.ts gearRow, and the server decides (itemAction).

const small: React.CSSProperties = { fontSize: '0.55rem', letterSpacing: '1px' };
const tag = (color: string): React.CSSProperties => ({ ...small, border: `1px solid ${color}`, color, padding: '1px 4px', lineHeight: 1.3 });
const button = (on?: true, hot?: true): React.CSSProperties => ({
  fontSize: '0.55rem', padding: '1px 6px', whiteSpace: 'nowrap',
  ...(on ? { background: 'color-mix(in srgb, var(--green) 25%, transparent)' } : {}),
  ...(hot ? { borderColor: 'var(--warning)', color: 'var(--warning)' } : {}),
});

/** One item's line under its gear row: the NEEDS tag, WEAR and ATTUNE, what it is doing, and its features' uses; a spell's CAST (9d3c). */
export function GearItemLine({ item, row, uses, worked, canUse, onItem, onChoices, pay, onCast, use }: {
  item: ItemShown;
  row: GearRow;
  uses: { feature: ItemShown['features'][number]; max: number; spent: number }[];
  /** What the last save worked out, for an item's feature that heals (2026-12-15). */
  worked?: Worked;
  /** Whether the viewer may tick the uses. */
  canUse: boolean;
  onItem?: (action: ItemAction) => void;
  onChoices?: (action: ChoicesAction) => void;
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
  // PAY WITH, open under the line once CAST is pressed for a spell a pool pays for.
  const [paying, setPaying] = useState(false);
  const casts = !!pay && !!onCast;
  const cast = () => {
    if (pay!.free) onCast!({ item: item.id });
    else setPaying((o) => !o);
  };
  const paid = (way: PayWay) => { setPaying(false); onCast!(way.action); };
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
        {casts && (
          <button type="button" className="utility-btn" aria-label={`CAST ${item.label}`} aria-expanded={pay!.free ? undefined : paying}
            title={pay!.free ? 'A cantrip: nothing spent' : 'Pick what pays for it'} onClick={cast} style={button()}>CAST</button>
        )}
        {casts && use && (
          <label title={use.enough ? 'Ticked, a cast takes these off your gear; kept for the next' : 'None carried to take: the cast goes on without them'}
            style={{ ...small, display: 'inline-flex', gap: '4px', alignItems: 'center', color: 'var(--warning)', opacity: use.enough ? 1 : 0.5, cursor: use.enough && onItem ? 'pointer' : 'default' }}>
            <input type="checkbox" aria-label={`USE ${use.words} when casting ${item.label}`} checked={use.on} disabled={!use.enough || !onItem}
              onChange={(e) => onItem?.({ kind: 'useMaterials', item: item.id, on: e.target.checked })} style={{ margin: 0, accentColor: 'var(--warning)' }} />
            USE {use.words}
          </label>
        )}
        {row.say && <span role="note" aria-label={`${item.label}: what it is doing`} style={{ ...small, color: row.say.warn ? 'var(--warning)' : 'var(--green)', opacity: row.say.warn ? 1 : 0.75 }}>{row.say.text}</span>}
      </div>
      {casts && paying && (
        <div role="group" aria-label={`Pay for ${item.label}`} style={{ display: 'flex', gap: '4px', alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ ...small, color: 'var(--cyan)' }}>CAST {item.label.toUpperCase()} ({levelWord(spellOfItem(item).level)}) · PAY WITH</span>
          {pay!.ways.map((w) => (
            <button key={w.label} type="button" className="utility-btn" onClick={() => paid(w)} style={button()}>{w.label}</button>
          ))}
          {!pay!.ways.length && <span role="note" style={{ ...small, color: 'var(--warning)' }}>{row.high ? TOO_HIGH : NOTHING_PAYS}</span>}
          <button type="button" className="utility-btn" onClick={() => setPaying(false)} style={{ ...button(), borderStyle: 'dashed' }}>NOT NOW</button>
        </div>
      )}
      {uses.map(({ feature: f, max, spent }) => (
        <span key={f.id} role="group" aria-label={`${f.label} uses`} style={{ display: 'inline-flex', gap: '3px', alignItems: 'center', fontSize: '0.62rem' }}>
          <span>{f.label}</span>
          {Array.from({ length: max }, (_, i) => {
            const left = i >= spent;
            return (
              <button key={i} type="button" aria-label={`${f.label} use ${i + 1}`} aria-pressed={!left} disabled={!canUse}
                title={left ? 'Left: click to spend' : 'Spent: click to take back'}
                onClick={() => onChoices?.({ kind: 'use', feature: f.id, spent: spentAfterClick(i, spent) })}
                style={{ width: 11, height: 11, padding: 0, border: '1px solid var(--cyan)', background: left ? 'var(--cyan)' : 'none', cursor: canUse ? 'pointer' : 'default' }} />
            );
          })}
          <span style={small}>{max - spent} OF {max}{f.uses?.refill ? ` · ${f.uses.refill.toUpperCase()}` : ''}</span>
        </span>
      ))}
      {/* An item's feature that heals (2026-12-15), while the item counts. */}
      {worked && onChoices && item.features.filter((f) => f.healing && worked.heals[f.id]).map((f) => (
        <span key={`heal-${f.id}`} style={{ display: 'inline-flex', gap: '5px', alignItems: 'center', fontSize: '0.62rem' }}>
          {!f.uses && <span>{f.label}</span>}
          <FeatureHeal f={f} worked={worked} can={canUse} ask={onChoices} />
        </span>
      ))}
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
