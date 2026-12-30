import React, { useState } from 'react';
import { useTokenResistances } from '../hooks/useTokenResistances';
import { revealing, withRevealed } from '../sheets/resistanceChips';
import { REVEAL_ARMOR } from '../sheets/armorTakes';
import { ArmorLines } from './ArmorLines';

// A token's armor on its HEALTH, under its health (approved mockup docs/mockups/armor.html, 2026-12-29), as the server lets the one looking
// see it: a player's own character's and another player's always, an NPC's once the GM presses REVEAL here. `revealOnly` where the
// sheet's strip already draws it: only the GM's REVEAL then, on an NPC.

interface Props { locationId: number; authToken?: string; socket?: Parameters<typeof useTokenResistances>[0]; conditionsKey?: string; revealOnly?: boolean }

export function TokenArmor({ locationId, authToken, socket, conditionsKey = '', revealOnly = false }: Props) {
  const { view, reload } = useTokenResistances(socket, locationId, authToken, conditionsKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!view?.armor) return null;
  const gm = revealing(view);
  if (revealOnly && !gm) return null;
  const seen = (view.revealed ?? []).includes(REVEAL_ARMOR);
  const reveal = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/locations/${locationId}/revealed`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json', ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}) },
        body: JSON.stringify({ revealed: withRevealed(view, REVEAL_ARMOR, !seen) }),
      });
      if (!res.ok) setError((await res.json().catch(() => null))?.error ?? 'NOT CHANGED');
    } catch {
      setError('NOT CHANGED: NO CONNECTION');
    } finally {
      setBusy(false);
      reload();
    }
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      {!revealOnly && <ArmorLines armor={view.armor} />}
      {gm && (
        <div role="group" aria-label="Whether players see its armor" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', fontSize: '0.6rem', letterSpacing: '1px' }}>
          <span style={{ opacity: 0.85 }}>{seen ? 'PLAYERS SEE ITS ARMOR' : 'PLAYERS DON\'T SEE ITS ARMOR'}</span>
          <button type="button" className="utility-btn" disabled={busy} aria-label={seen ? 'Hide its armor from players' : 'Reveal its armor to players'}
            title={seen ? 'The dice log stops telling players what its armor stops' : 'Players then see it here, and what it stops in the dice log'}
            style={{ fontSize: '0.6rem', padding: '2px 8px' }} onClick={() => { void reveal(); }}>{seen ? 'HIDE AGAIN' : 'REVEAL ARMOR'}</button>
        </div>
      )}
      {error && <span role="alert" style={{ color: 'var(--danger)', fontSize: '0.7rem' }}>{error}</span>}
    </div>
  );
}
