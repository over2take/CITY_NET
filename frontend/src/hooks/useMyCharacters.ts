import { useCallback, useEffect, useRef, useState } from 'react';
import { askCharacter } from '../sheets/characterFile';
import type { MyCharacters } from '../sheets/myCharacters';

/** Several changes close together, a fight's say, ask once. */
const SETTLE_MS = 300;
/** What can change a card, or why another can't be played: a sheet, a token, the table's setting, the game, a fight. */
const CHANGES = ['sheetUpdated', 'dataUpdated', 'settingsUpdated', 'gameSystemChanged', 'initiative:started', 'initiative:ended', 'initiative:state'];

/** The caller's own characters for MY_CHARACTERS.EXE (2026-12-22), asked for as it opens and after anything that could change them. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the app's socket is untyped throughout
export const useMyCharacters = (socket: any) => {
  const [mine, setMine] = useState<MyCharacters | null>(null);
  const [error, setError] = useState<string | null>(null);
  const asked = useRef(0);
  const load = useCallback(() => {
    const turn = ++asked.current;
    return askCharacter<MyCharacters>(socket, 'listCharacters', {}).then((told) => {
      if (turn !== asked.current) return;
      if (told.ok) setMine(told);
      setError(told.ok ? null : told.error);
    });
  }, [socket]);
  useEffect(() => {
    void load();
    if (!socket) return undefined;
    let timer: number | undefined;
    const soon = () => { window.clearTimeout(timer); timer = window.setTimeout(() => { void load(); }, SETTLE_MS); };
    CHANGES.forEach((event) => socket.on(event, soon));
    return () => { asked.current += 1; window.clearTimeout(timer); CHANGES.forEach((event) => socket.off(event, soon)); };
  }, [load, socket]);
  return { mine, error, load };
};
