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
