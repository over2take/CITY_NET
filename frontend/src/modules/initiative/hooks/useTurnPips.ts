import { useState, useEffect, useReducer } from 'react';
import type { AskSocket } from './useTurnAsks';

/** One kind of action, as the tracker colors it. */
export interface PipKind { id: string; label: string; color: string }
/** One kind's pips on a row: how many they have a turn, and how many are used. */
export interface RowPip { kind: string; max: number; spent: number; /** A condition stops it (2026-12-17): crossed out. */ stopped?: boolean }
/** What the server says of a scene (backend sockets/turnPips.js): the game's kinds, and each combatant's pips it lets this viewer see. */
export interface TurnPips { sceneKey: string | null; kinds: PipKind[]; rows: Record<string, RowPip[]> }

const NONE: TurnPips = { sceneKey: null, kinds: [], rows: {} };

/**
 * THIS TURN's pips for INITIATIVE.EXE (2026-12-17): every combatant's for the GM, the characters' for a player, as the server decides. Asked
 * again whenever the fight moves, a sheet changes or the socket comes back; nothing without a scene.
 */
export function useTurnPips(socketRef: { readonly current: unknown }, sceneKey: string | null | undefined): TurnPips {
  const [pips, setPips] = useState<TurnPips>(NONE);
  const [socketReadyCount, forceReady] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    if (!sceneKey) return;
    const s = socketRef.current as AskSocket | null;
    if (!s) {
      const interval = setInterval(() => { if (socketRef.current) { clearInterval(interval); forceReady(); } }, 200);
      return () => clearInterval(interval);
    }
    // Many changes at once (a NEXT touching every sheet) ask once.
    let timer: ReturnType<typeof setTimeout> | null = null;
    const ask = () => { if (timer) clearTimeout(timer); timer = setTimeout(() => s.emit('requestTurnPips', { sceneKey }), 120); };
    const onPips = (answer: unknown) => {
      const a = answer as Partial<TurnPips> | null;
      if (!a || a.sceneKey !== sceneKey) return;
      setPips({ sceneKey, kinds: Array.isArray(a.kinds) ? a.kinds : [], rows: a.rows && typeof a.rows === 'object' ? a.rows : {} });
    };
    s.on('turnPips', onPips);
    for (const e of ['initiative:state', 'sheetUpdated', 'connect']) s.on(e, ask);
    s.emit('requestTurnPips', { sceneKey });
    return () => {
      if (timer) clearTimeout(timer);
      s.off('turnPips', onPips);
      for (const e of ['initiative:state', 'sheetUpdated', 'connect']) s.off(e, ask);
    };
  }, [socketRef, sceneKey, socketReadyCount]);

  // Another scene's, or none asked for: nothing.
  return sceneKey && pips.sceneKey === sceneKey ? pips : NONE;
}
