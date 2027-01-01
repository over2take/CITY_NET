import { FARTHEST } from './cameraMoves';

// RENDER DISTANCE (the user, 2026-11-30 and 2026-12-26): how far each person's own city map is drawn. In SYSTEM_INFO, and kept in this
// browser only, not on the account as TEXT SIZE is: what suits a desktop may be too much for the same person's laptop. Pure.

export const RENDER_DISTANCES = [{ id: 'near', label: 'NEAR' }, { id: 'far', label: 'FAR' }, { id: 'none', label: 'NO LIMIT' }] as const;
export type RenderDistance = typeof RENDER_DISTANCES[number]['id'];
export const DISTANCE_IDS: readonly RenderDistance[] = RENDER_DISTANCES.map((d) => d.id);
/** The whole city from any height. It costs a graphics card nothing more: measured 2026-12-26 on a city 1200 across. */
export const START_DISTANCE: RenderDistance = 'none';

export interface Reach {
  /** Nothing is drawn beyond this. */
  see: number;
  /** From here to `see` the map fades into the background, or its far edge would be cut straight through the buildings. None without a limit. */
  fade?: number;
  /** How far the camera can zoom out. Well short of `see`, or the map would be gone. */
  zoomOut: number;
  /** Where the ground's lines have faded out, measured along the ground from under the camera. */
  grid: number;
}

const REACH: Record<RenderDistance, Reach> = {
  near: { see: 700, fade: 450, zoomOut: 400, grid: 700 },
  far: { see: 2000, fade: 1300, zoomOut: 1200, grid: 2000 },
  none: { see: 20000, zoomOut: FARTHEST, grid: 4000 },
};
export const reachOf = (id: RenderDistance): Reach => REACH[id];

/** The room everything on the map takes, from the ground up. */
export interface MapRoom { x0: number; x1: number; z0: number; z1: number; top: number }
/** The tallest towers a bridge can have (backend/bridges/details.js), and room for what is over the roofs: names, marks and what flies. */
const TOWERS = 120, OVER = 40;
export function roomOf(buildings: { x: number; y?: number; z: number; width?: number; height?: number; depth?: number }[], decks: { points: { x: number; z: number }[]; height: number }[]): MapRoom {
  const room: MapRoom = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, top: 0 };
  const add = (x: number, z: number, reach: number, top: number) => {
    if (![x, z, reach, top].every(Number.isFinite)) return;
    room.x0 = Math.min(room.x0, x - reach); room.x1 = Math.max(room.x1, x + reach);
    room.z0 = Math.min(room.z0, z - reach); room.z1 = Math.max(room.z1, z + reach);
    room.top = Math.max(room.top, top);
  };
  for (const b of buildings) add(b.x, b.z, OVER + (Number(b.width) || 0) + (Number(b.depth) || 0), OVER + (Number(b.y) || 0) + (Number(b.height) || 0));
  for (const { points, height } of decks) for (const p of points) add(p.x, p.z, OVER + TOWERS, OVER + TOWERS + (Number(height) || 0));
  return room;
}

/** The nearest anything is drawn, close up. */
export const CLOSE = .1;
/** The nearest anything is drawn from here, turning around a place this far off. A graphics card tells near from far in steps that grow with the
 * distance and shrink with this. At `CLOSE` they are over half a unit from 1000 away, and a sign flickers into the wall it hangs on. */
export function nearFrom({ x, y, z }: { x: number; y: number; z: number }, away: number, { x0, x1, z0, z1, top }: MapRoom): number {
  const clear = Math.min(y, Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y - top, 0), Math.max(z0 - z, 0, z - z1)));
  // Half of what is clear: what is off to the side is nearer to the camera's plane than to the camera. Among the towers only a little.
  return Math.max(CLOSE, Math.min(2, away / 100), clear / 2);
}
