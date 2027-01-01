import { useCallback, useEffect, useState } from 'react';
import type { SignArt } from '../generated/signArt';

interface Ears { on: (event: string, heard: () => void) => unknown; off: (event: string, heard: () => void) => unknown }

/** The GM's own pictures on the city's signs, for everyone. Undefined until the server has said which there are, so none of the app's shows first. */
export function useSignArt(socket: Ears | null | undefined, token?: string | null) {
  const [art, setArt] = useState<SignArt[]>();
  const load = useCallback(() => fetch('/api/sign-art', token ? { headers: { Authorization: `Bearer ${token}` } } : undefined)
    .then(res => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
    .then(rows => setArt(Array.isArray(rows) ? rows : []), () => setArt(had => had ?? [])), [token]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!socket) return;
    const heard = () => { void load(); };
    // Also after the connection was lost for a while: a change in the meantime wasn't heard.
    socket.on('signArtChanged', heard);
    socket.on('connect', heard);
    return () => { socket.off('signArtChanged', heard); socket.off('connect', heard); };
  }, [socket, load]);
  return art;
}
