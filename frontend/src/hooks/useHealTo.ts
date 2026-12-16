import { useCallback, useEffect, useState } from 'react';
import type { HealPerson } from '../sheets/healTo';
import type { SendTarget } from '../sheets/sendTo';
import type { SendSocketRef } from './useSendTo';

/** The server's answer to a HEAL: who it healed, or why not. */
export type HealAnswer = { ok: true; healed: string[] } | { ok: false; error: string };

/**
 * HEAL ▾'s picker (2026-12-15; sockets healPreview and healRoll). While `open`, who of the listed tokens it may heal and their health
 * now, asked again when it healed someone (`healed` changes); null until answered. `heal` sends it.
 */
export function useHealTo(socketRef: SendSocketRef, rollId: number, targets: SendTarget[], open: boolean, healed: string) {
  const [people, setPeople] = useState<HealPerson[] | null>(null);
  const ids = targets.map((t) => t.id).join(',');
  useEffect(() => {
    const socket = socketRef.current;
    if (!open || !socket) return undefined;
    let live = true;
    socket.emit('healPreview', { rollId, ids: ids ? ids.split(',').map(Number) : [] }, (answer: { ok: boolean; targets?: HealPerson[] }) => {
      if (live) setPeople(answer?.targets ?? []);
    });
    return () => { live = false; };
  }, [open, socketRef, rollId, ids, healed]);
  const heal = useCallback((to: { locationId: number; amount?: number }[]) => new Promise<HealAnswer>((resolve) => {
    const socket = socketRef.current;
    if (!socket) { resolve({ ok: false, error: 'Not connected' }); return; }
    socket.emit('healRoll', { rollId, targets: to }, (answer: HealAnswer) => resolve(answer ?? { ok: false, error: 'No answer from the server' }));
  }), [socketRef, rollId]);
  return { people, heal };
}
