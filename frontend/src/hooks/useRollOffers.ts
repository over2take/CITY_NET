import { useCallback, useState } from 'react';
import type { SendSocketRef } from './useSendTo';

/** Takes an offer on one's last roll (sockets takeRollOffer): `busy` while it is asked, `error` why it wasn't, by the offer it was asked of. */
export function useRollOffers(socketRef: SendSocketRef) {
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<{ id: number; error: string } | null>(null);
  const take = useCallback((id: number, feature: string) => {
    const socket = socketRef.current;
    if (!socket) return;
    setBusy(true);
    setRefused(null);
    socket.emit('takeRollOffer', { id, feature }, (answer: { ok: boolean; error?: string } | undefined) => {
      setBusy(false);
      if (!answer?.ok) setRefused({ id, error: answer?.error ?? 'No answer from the server' });
    });
  }, [socketRef]);
  return { busy, refused, take };
}
