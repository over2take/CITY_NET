import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeptFolder, NpcRow } from '../utils/npcLibrary';

/** One of the library's lists as the server has it; null when it couldn't be read. */
const read = async <T,>(token: string, what: 'npcs' | 'npc-folders'): Promise<T[] | null> => {
  try {
    const res = await fetch(`/api/sheets/${what}`, { headers: { Authorization: `Bearer ${token}` } });
    return res.ok ? await res.json() : null;
  } catch { return null; }
};

/**
 * NPC_LIBRARY.EXE's NPCs and folders (2026-12-22), asked for as it opens, each time `again` changes and as one's picture does: null until they come.
 * `load` asks once more, and `send` is a call to the server as the GM.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the app's socket is untyped throughout
export const useNpcs = (token: string, again?: number, socket?: any) => {
  const [npcs, setNpcs] = useState<NpcRow[] | null>(null);
  const [kept, setKept] = useState<KeptFolder[]>([]);
  const [failed, setFailed] = useState(false);
  const asked = useRef(0);
  const send = useCallback((url: string, method: string, body?: object) => fetch(url, {
    method, headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}),
  }), [token]);
  /** Asked twice at once, only the later answer counts; unread, what was there stays. */
  const load = useCallback(() => {
    const mine = ++asked.current;
    return Promise.all([read<NpcRow>(token, 'npcs'), read<KeptFolder>(token, 'npc-folders')]).then(([list, its]) => {
      if (mine !== asked.current) return;
      if (its) setKept(its);
      if (list) setNpcs(list);
      setFailed(!list);
    });
  }, [token]);
  useEffect(() => { void load(); }, [load, again]);
  useEffect(() => {
    if (!socket) return undefined;
    const changed = () => { void load(); };
    socket.on('npcPictureChanged', changed);
    return () => { socket.off('npcPictureChanged', changed); };
  }, [load, socket]);
  return { npcs, kept, failed, load, send };
};
