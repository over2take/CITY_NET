import React, { useState } from 'react';

// Which of an NPC's tokens (2026-12-15): one NPC sheet may be behind several, five goblins of one kind, and a rest or recovery dice heal
// the ones the GM means. Asked over the sheet when the server says there is more than one (backend sheets/npcHealth.js askOf), each with
// its health, as two may have one name. A rest takes any number of them, recovery dice one.

/** A token as the server asks about it. */
export interface TokenAsked { id: number; name: string; current: number; max: number }

const small: React.CSSProperties = { fontSize: '0.6rem', letterSpacing: '1px', opacity: 0.8 };
const btn: React.CSSProperties = {
  background: 'none', border: '1px solid var(--green)', color: 'var(--green)', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.65rem', letterSpacing: '1px', padding: '2px 9px',
};
const go: React.CSSProperties = { ...btn, borderColor: 'var(--cyan)', color: 'var(--cyan)' };
const said = (t: TokenAsked) => `${t.name.toUpperCase()} · ${t.current} OF ${t.max}`;

export function WhichTokens({ what, tokens, several, onPick, onCancel }: {
  /** What is asked of them: "SHORT REST", "HIT DICE". */
  what: string;
  tokens: TokenAsked[];
  /** Any number of them (a rest), or one. */
  several: boolean;
  onPick: (ids: number[]) => void;
  onCancel: () => void;
}) {
  const [on, setOn] = useState<number[]>([]);
  return (
    <div role="group" aria-label={`${what}: which of them?`} style={{ border: '1px solid var(--cyan)', padding: '6px 8px', margin: '0 0 8px', display: 'flex', flexDirection: 'column', gap: '6px', textAlign: 'left' }}>
      <span style={{ fontSize: '0.7rem', color: 'var(--cyan)', letterSpacing: '1px' }}>{what} · THIS SHEET IS ON {tokens.length} TOKENS: WHICH {several ? 'OF THEM REST' : 'ONE HEALS'}?</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px 12px', alignItems: 'center' }}>
        {tokens.map((t) => (several ? (
          <label key={t.id} style={{ display: 'inline-flex', gap: '5px', alignItems: 'center', fontSize: '0.65rem' }}>
            <input type="checkbox" checked={on.includes(t.id)} style={{ accentColor: 'var(--green)' }}
              onChange={(e) => setOn(e.target.checked ? [...on, t.id] : on.filter((id) => id !== t.id))} /> {said(t)}
          </label>
        ) : <button key={t.id} type="button" style={btn} onClick={() => onPick([t.id])}>{said(t)}</button>))}
      </div>
      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
        {several && <button type="button" style={go} disabled={!on.length} onClick={() => onPick(on)}>REST {on.length || ''}</button>}
        {several && <button type="button" style={btn} onClick={() => onPick(tokens.map((t) => t.id))}>ALL OF THEM</button>}
        <button type="button" style={btn} onClick={onCancel}>NOT NOW</button>
        {several && <span style={small}>Slots and uses are the sheet&apos;s, so come back once for them all.</span>}
      </div>
    </div>
  );
}
