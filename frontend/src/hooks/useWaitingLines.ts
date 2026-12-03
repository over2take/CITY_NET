import { useCallback, useEffect, useState } from 'react';
import { linesByRoll, type LineDone, type WaitingLine } from '../sheets/waitingLines';

/** What the hook needs of a socket: to ask with an answer, and to hear. Held by a ref, read when asking. */
type LinesSocket = {
  emit: (event: string, payload: unknown, ack?: (answer: never) => void) => void;
  on: (event: string, fn: (...args: unknown[]) => void) => void;
  off: (event: string, fn: (...args: unknown[]) => void) => void;
} | null | undefined;

/**
 * The tray's waiting lines (8w1; sockets waitingOnLines and waitingHitAct): which of `rollIds` this person may APPLY or DISMISS
 * the hit under, asked again whenever a token's waiting hits change; `act` does it, and what was done is kept by roll to say
 * under the line. `error` the last refusal's words, by roll.
 */
export function useWaitingLines(socketRef: { current: LinesSocket }, rollIds: number[]) {
  const [waiting, setWaiting] = useState<Map<number, WaitingLine>>(new Map());
  const [done, setDone] = useState<Record<number, LineDone>>({});
  const [error, setError] = useState<Record<number, string>>({});
  const key = rollIds.join(',');
  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || !key) { setWaiting(new Map()); return undefined; }
    let live = true;
    const ask = () => socket.emit('waitingOnLines', { rollIds: key.split(',').map(Number) }, (answer: never) => { if (live) setWaiting(linesByRoll(answer)); });
    ask();
    socket.on('waitingHitsChanged', ask);
    return () => { live = false; socket.off('waitingHitsChanged', ask); };
  }, [socketRef, key]);
  const act = useCallback((line: WaitingLine, what: LineDone) => {
    const socket = socketRef.current;
    if (!socket) return;
    socket.emit('waitingHitAct', { act: what, locationId: line.locationId, hitId: line.hitId }, (answer: never) => {
      const a = answer as { ok?: boolean; error?: string } | null;
      // Done: the line says so in place of its buttons (and any refusal beside them).
      if (a && a.ok) setDone((d) => ({ ...d, [line.rollId]: what }));
      else setError((e) => ({ ...e, [line.rollId]: a && typeof a.error === 'string' ? a.error : 'No answer from the server' }));
    });
  }, [socketRef]);
  return { waiting, done, error, act };
}
