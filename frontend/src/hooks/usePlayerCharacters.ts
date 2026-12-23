import { useCallback, useEffect, useRef, useState } from 'react';
import type { PlayerCharacter } from '../utils/playerCharacters';

const read = async (token: string): Promise<PlayerCharacter[] | null> => {
  try {
    const res = await fetch('/api/sheets/characters', { headers: { Authorization: `Bearer ${token}` } });
    const list = res.ok ? await res.json() : null;
    return Array.isArray(list) ? list : null;
  } catch { return null; }
};

/** Several changes close together, a fight's say, ask once. */
const SETTLE_MS = 300;

/**
 * Every player's characters for NPC_LIBRARY.EXE (2026-12-22): asked for as it opens and after anyone's sheet or token changes, null
 * until they come; `load` asks once more. Unread, what was there stays. Never asked for a player given editing (`gm` false).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the app's socket is untyped throughout
export const usePlayerCharacters = (token: string, socket: any, gm: boolean) => {
  const [characters, setCharacters] = useState<PlayerCharacter[] | null>(null);
  const asked = useRef(0);
  const load = useCallback(async () => {
    if (!gm) return;
    const mine = ++asked.current;
    const list = await read(token);
    if (list && mine === asked.current) setCharacters(list);
  }, [token, gm]);
  useEffect(() => {
    void load();
    if (!socket) return undefined;
    let timer: number | undefined;
    const soon = () => { window.clearTimeout(timer); timer = window.setTimeout(() => { void load(); }, SETTLE_MS); };
    socket.on('sheetUpdated', soon);
    socket.on('dataUpdated', soon);
    return () => { window.clearTimeout(timer); socket.off('sheetUpdated', soon); socket.off('dataUpdated', soon); };
  }, [load, socket]);
  return { characters, load };
};
