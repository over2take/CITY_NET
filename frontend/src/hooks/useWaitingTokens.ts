import { useEffect, useState } from 'react';
import { tokenIdsOf } from '../sheets/waitingLines';

/** What the hook needs of a socket: to ask with an answer, and to hear. */
type TokensSocket = {
  emit: (event: string, payload: unknown, ack?: (answer: unknown) => void) => void;
  on: (event: string, fn: () => void) => void;
  off: (event: string, fn: () => void) => void;
} | null | undefined;

const NONE: Set<number> = new Set();

/**
 * The tokens the map's ! goes on (8w2; sockets waitingTokens): those a hit waits on that this person may APPLY, a player's
 * character on every copy of their token. Asked again when a token's waiting hits change, when the map does (a copy made on
 * a battle map), and once the server knows who this is: asked before that, as after a reload, it answers with none. None for a built-in system or a spectator (`enabled` false).
 */
export function useWaitingTokens(socket: TokensSocket, enabled: boolean): Set<number> {
  const [ids, setIds] = useState<Set<number>>(NONE);
  useEffect(() => {
    if (!socket || !enabled) return undefined;
    let live = true;
    const ask = () => socket.emit('waitingTokens', {}, (answer: unknown) => { if (live) setIds(tokenIdsOf(answer)); });
    ask();
    socket.on('waitingHitsChanged', ask);
    socket.on('dataUpdated', ask);
    socket.on('identified', ask);
    return () => {
      live = false;
      socket.off('waitingHitsChanged', ask);
      socket.off('dataUpdated', ask);
      socket.off('identified', ask);
    };
  }, [socket, enabled]);
  return socket && enabled ? ids : NONE;
}
