import type { Location } from '../types';
import { isTokenShape } from '../components/tokenActions';
import type { Spot } from './decks';

// A token moved along a path: told to everyone else, who see it go that way, and to this browser's own list of what is on the map. The server
// sends no new list for a move, or it would cut the glide short, so until 2026-12-27 a moved token was still at its old place in it.

export interface Place { x: number; y?: number; z: number }

/** Where a token is on this screen now, or undefined (tokens slide toward their server position, so this is where the mesh is). */
export const drawnAt = (id: number | null | undefined): Place | undefined =>
  (typeof id === 'number' ? (window as unknown as { activeRhombuses?: Record<number, Place> }).activeRhombuses?.[id] : undefined);

export interface TokenPath { id: number; waypoints: Spot[] }

const listeners = new Set<(path: TokenPath) => void>();

export const sendTokenPath = (socket: { emit: (event: string, data: TokenPath) => unknown } | null | undefined, id: number, waypoints: Spot[]) => {
  socket?.emit('moveRhombusPath', { id, waypoints });
  listeners.forEach((l) => l({ id, waypoints }));
};

/** The paths sent from here. Returns the end of it. */
export const onTokenPathSent = (fn: (path: TokenPath) => void) => {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
};

/** Where a token was last told to be, and on which map that was. */
export interface Moved extends Spot { map: number | null; floor: number | null }

/** The list with those tokens at their new places; the same list if none of them is still on that map. */
export const tokensMoved = (rows: Location[], moved: ReadonlyMap<number, Moved>): Location[] => {
  let changed = false;
  const next = rows.map((row) => {
    const to = moved.get(row.id);
    if (!to || !isTokenShape(row.shape) || (row.battle_map_id ?? null) !== to.map || (row.floor_index ?? null) !== to.floor || (row.x === to.x && row.z === to.z)) return row;
    changed = true;
    return { ...row, x: to.x, z: to.z };
  });
  return changed ? next : rows;
};
