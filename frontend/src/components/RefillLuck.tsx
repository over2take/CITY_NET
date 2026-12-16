import React, { useState } from 'react';
import { customTemplate, useCustomTemplate } from '../sheets/customTemplates';

// REFILL LUCK on the GAME tab (8c6; approved mockup docs/mockups/rule-library.html, section 4, answer 7): the GM puts every player's
// character back to their most, any time, beside the rests that refill it when called. Only where the running game has luck.
// And REFILL POOLS (9d3e; approved mockup docs/mockups/spells-in-shops.html, section 3), every casting pool full again without a rest,
// only where a class, feat or item gives one. The server does each (sockets 'refillLuck', 'refillPools') and says how many had
// spent some.

/** The live connection, read when REFILL is pressed (a ref's, never read while drawing). */
type SocketOf = () => { emit: (event: string, ...args: unknown[]) => unknown } | null | undefined;

/** One thing every player's character gets back at once: what it is, its button, and how many had spent some. */
function RefillEveryone({ name, what, event, back, socketOf }: { name: string; what: string; event: string; back: string; socketOf: SocketOf }) {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const refill = () => {
    const socket = socketOf();
    if (busy) return;
    if (!socket) { setSaid({ ok: false, text: 'NOT CONNECTED' }); return; }
    setBusy(true);
    setSaid(null);
    socket.emit(event, (a: { ok: boolean; refilled?: number; error?: string } | undefined) => {
      setBusy(false);
      if (!a?.ok) setSaid({ ok: false, text: (a?.error ?? 'Not done').toUpperCase() });
      else setSaid({ ok: true, text: a.refilled ? `${a.refilled} ${a.refilled === 1 ? 'CHARACTER' : 'CHARACTERS'} BACK TO ${back.toUpperCase()}` : 'EVERYONE HAS ALL OF IT' });
    });
  };
  return (
    <section aria-label={`Refill ${name}`} style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', border: '1px solid var(--dark-green)', padding: '6px 8px' }}>
      <span style={{ fontSize: '0.65rem', opacity: 0.7, letterSpacing: '1px' }}>{what} · each character&apos;s back to {back}</span>
      <button type="button" className="utility-btn" disabled={busy} onClick={refill} style={{ fontSize: '0.65rem' }}>REFILL {name}</button>
      {said && <span role={said.ok ? 'status' : 'alert'} style={{ fontSize: '0.6rem', letterSpacing: '1px', color: said.ok ? 'var(--cyan)' : 'var(--danger)' }}>{said.text}</span>}
    </section>
  );
}

export function RefillLuck({ system, socketOf }: { system: string | null | undefined; socketOf: SocketOf }) {
  useCustomTemplate(system);
  const luck = system ? customTemplate(system)?.luck : undefined;
  return luck ? <RefillEveryone name={luck.name} what={luck.name} event="refillLuck" back="their most" socketOf={socketOf} /> : null;
}

export function RefillPools({ system, socketOf }: { system: string | null | undefined; socketOf: SocketOf }) {
  useCustomTemplate(system);
  return system && customTemplate(system)?.casting ? <RefillEveryone name="POOLS" what="CASTING POOLS" event="refillPools" back="full" socketOf={socketOf} /> : null;
}
