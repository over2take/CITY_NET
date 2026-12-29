import { useEffect, useState } from 'react';
import type { Aim } from '../sheets/rollChanges';

/** What the hook needs of the socket. */
interface AimsSocket { on: (event: string, fn: (aims: Aim[]) => void) => unknown; off: (event: string, fn: (aims: Aim[]) => void) => unknown; emit: (event: string) => unknown }

/**
 * The attacks this person has waiting, with what each target's conditions pick on them (2026-12-29; backend tokens/attackAs.js aims): asked
 * for as a sheet opens, then told each time one is started, answered or called off. sheets/rollChanges.ts aimOf finds a sheet's own.
 */
export function useAttackAims(socket: AimsSocket | null | undefined): Aim[] {
  const [aims, setAims] = useState<Aim[]>([]);
  useEffect(() => {
    if (!socket) return;
    const told = (list: Aim[]) => setAims(Array.isArray(list) ? list : []);
    socket.on('attackAims', told);
    socket.emit('attackAimsAsk');
    return () => { socket.off('attackAims', told); };
  }, [socket]);
  return aims;
}
