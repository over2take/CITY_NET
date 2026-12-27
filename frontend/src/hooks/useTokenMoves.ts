import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import type { Location } from '../types';
import { onTokenPathSent, tokensMoved, type Moved, type TokenPath } from '../utils/tokenMoves';

/** How long after its last move a token's place is written down: once it stands still, as the whole map is worked out again from the list. */
const STILL = 1000;

/**
 * Keeps the list of what is on the map right as tokens move, so ◎ in QUICK_ACCESS goes to where one is now. `onPath` for a path the server
 * sends; those sent from here are heard by themselves. `settle` writes them down at once.
 */
export function useTokenMoves(locations: Location[], setLocations: Dispatch<SetStateAction<Location[]>>) {
  const rows = useRef(locations);
  useEffect(() => { rows.current = locations; });
  const moved = useRef(new Map<number, Moved>());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const settle = useCallback(() => {
    clearTimeout(timer.current);
    const all = moved.current;
    moved.current = new Map();
    if (all.size) setLocations((list) => tokensMoved(list, all));
  }, [setLocations]);
  const onPath = useCallback(({ id, waypoints }: TokenPath) => {
    const to = Array.isArray(waypoints) ? waypoints.at(-1) : undefined;
    const row = rows.current.find((r) => r.id === id);
    if (!to || !row) return;
    moved.current.set(id, { x: to.x, z: to.z, map: row.battle_map_id ?? null, floor: row.floor_index ?? null });
    clearTimeout(timer.current);
    timer.current = setTimeout(settle, STILL);
  }, [settle]);

  useEffect(() => {
    const end = onTokenPathSent(onPath);
    return () => { end(); clearTimeout(timer.current); };
  }, [onPath]);
  return { onPath, settle };
}
