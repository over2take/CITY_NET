import type { Block, Obstacle, RoadSegment } from './types';
import { footprintInWater, footprintOutsidePolygon, type WaterPolygon } from './water';
import { rowElevation } from '../utils/overpassHelpers';

/** Cell size of the uniform grid used to bucket obstacles. */
const GRID_CELL = 20;

/** Extra clearance kept between a building and the edge of a road. */
const ROAD_MARGIN = 1.2;

/**
 * An obstacle spanning more than this many cells on either axis is held in a
 * separate always-checked list rather than written into every cell it covers,
 * so one pathological footprint can't balloon the grid.
 */
const MAX_SPAN_CELLS = 16;

/**
 * Uniform spatial hash over the XZ plane.
 *
 * Collision checks only look at the 3x3 cell neighbourhood around a point,
 * which keeps placement O(1) per candidate instead of scanning every existing
 * structure in the city.
 *
 * An obstacle is registered in every cell its footprint covers, not just the
 * one holding its centre — otherwise a structure wider than a cell would only
 * be detected near its middle and buildings would spawn inside its edges.
 */
export class SpatialGrid {
  /** Bucketed obstacles, keyed by "cellX,cellZ". Exposed for interop with
   *  the building generators, which append their own roots as they place. */
  readonly cells: Record<string, Obstacle[]> = {};

  /** Footprints too large to bucket sanely; tested on every query. */
  readonly oversized: Obstacle[] = [];

  constructor(obstacles: Obstacle[] = []) {
    obstacles.forEach((o) => this.add(o));
  }

  /** Grid key for a world position. Arrow property so it can be passed bare. */
  key = (x: number, z: number): string =>
    `${Math.floor(x / GRID_CELL)},${Math.floor(z / GRID_CELL)}`;

  add = (o: Obstacle): void => {
    // Malformed rows (missing width/depth) collapse to a point, which keeps
    // them in a single cell exactly as they were before footprint spanning.
    const halfW = (Number(o.width) || 0) / 2;
    const halfD = (Number(o.depth) || 0) / 2;
    const minCX = Math.floor((o.x - halfW) / GRID_CELL);
    const maxCX = Math.floor((o.x + halfW) / GRID_CELL);
    const minCZ = Math.floor((o.z - halfD) / GRID_CELL);
    const maxCZ = Math.floor((o.z + halfD) / GRID_CELL);

    if (maxCX - minCX > MAX_SPAN_CELLS || maxCZ - minCZ > MAX_SPAN_CELLS) {
      this.oversized.push(o);
      return;
    }

    for (let cx = minCX; cx <= maxCX; cx++) {
      for (let cz = minCZ; cz <= maxCZ; cz++) {
        const k = `${cx},${cz}`;
        if (!this.cells[k]) this.cells[k] = [];
        this.cells[k].push(o);
      }
    }
  };

  /** Whole-block checks can extend beyond the usual nine cells. Visit all
   * intersecting buckets and ignore the structures being refitted. */
  overlapsBlock({ x, z, w, d }: Block, ignore: ReadonlySet<Obstacle>): boolean {
    const hit = (p: Obstacle) => !ignore.has(p) && intersects(p, x, z, w, d, 0);
    if (this.oversized.some(hit)) return true;
    const lastX = Math.floor((x + w / 2) / GRID_CELL);
    const lastZ = Math.floor((z + d / 2) / GRID_CELL);
    for (let i = Math.floor((x - w / 2) / GRID_CELL); i <= lastX; i++) {
      for (let j = Math.floor((z - d / 2) / GRID_CELL); j <= lastZ; j++) {
        if (this.cells[i + ',' + j]?.some(hit)) return true;
      }
    }
    return false;
  }

  /** Keys of the cell containing (x, z) plus its eight neighbours. */
  neighborKeys(x: number, z: number): string[] {
    const keys = [this.key(x, z)];
    const cx = Math.floor(x / GRID_CELL);
    const cz = Math.floor(z / GRID_CELL);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (dx === 0 && dz === 0) continue;
        keys.push(`${cx + dx},${cz + dz}`);
      }
    }
    return keys;
  }
}

export type IsBlocked = (
  x: number,
  z: number,
  w: number,
  d: number,
  buffer?: number
) => boolean;

/** Padded AABB intersection between a candidate footprint and an obstacle. */
function intersects(
  o: Obstacle,
  x: number,
  z: number,
  w: number,
  d: number,
  buffer: number
): boolean {
  const xOverlap = Math.abs(o.x - x) < (o.width + w) / 2 + buffer;
  const zOverlap = Math.abs(o.z - z) < (o.depth + d) / 2 + buffer;
  return xOverlap && zOverlap;
}

/** True when the footprint overlaps an existing obstacle, with padding. */
function overlapsObstacle(
  grid: SpatialGrid,
  x: number,
  z: number,
  w: number,
  d: number,
  buffer: number
): boolean {
  if (grid.oversized.some((o) => intersects(o, x, z, w, d, buffer))) return true;

  for (const key of grid.neighborKeys(x, z)) {
    const cell = grid.cells[key];
    if (!cell) continue;
    const hit = cell.some((o) => intersects(o, x, z, w, d, buffer));
    if (hit) return true;
  }
  return false;
}

/**
 * Segment against axis-aligned box, by the slab method.
 *
 * Comparing a road's nearest point to a building's centre is not the same
 * test: a road can clip a corner while its closest approach to the centre
 * still reads as clear, which is how buildings ended up sitting on pavement.
 * Clipping the segment against the box answers the question directly.
 */
function segmentHitsBox(
  x1: number, z1: number, x2: number, z2: number,
  minX: number, minZ: number, maxX: number, maxZ: number
): boolean {
  const dx = x2 - x1;
  const dz = z2 - z1;
  let t0 = 0;
  let t1 = 1;

  const edges: [number, number][] = [
    [-dx, x1 - minX],
    [dx, maxX - x1],
    [-dz, z1 - minZ],
    [dz, maxZ - z1],
  ];

  for (const [p, q] of edges) {
    if (Math.abs(p) < 1e-12) {
      if (q < 0) return false; // parallel to this slab and outside it
      continue;
    }
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
  }
  return true;
}

/**
 * True when the footprint sits on or too near any road.
 *
 * Exported so a finished plot can be re-checked: the themed generators place
 * most of a structure relative to a cleared root without testing each piece,
 * so wings and annexes can still end up over pavement.
 */
export function footprintOnRoad(
  roads: RoadSegment[],
  x: number,
  z: number,
  w: number,
  d: number
): boolean {
  for (const r of roads) {
    // Grow the footprint by the road's half-width plus clearance, so the road
    // can be treated as a bare centreline.
    const pad = (r.width ?? 0) / 2 + ROAD_MARGIN;
    const halfW = w / 2 + pad;
    const halfD = d / 2 + pad;
    // Most roads are nowhere near, which their ends alone say.
    if (Math.max(r.x1, r.x2) < x - halfW || Math.min(r.x1, r.x2) > x + halfW
      || Math.max(r.z1, r.z2) < z - halfD || Math.min(r.z1, r.z2) > z + halfD) continue;
    if (segmentHitsBox(
      r.x1, r.z1, r.x2, r.z2,
      x - halfW, z - halfD, x + halfW, z + halfD
    )) {
      return true;
    }
  }
  return false;
}

/**
 * Build the placement test used throughout generation: a footprint is blocked
 * when it collides with an existing structure, lands on a road, or sits in
 * water.
 *
 * Road checks are skipped entirely when roads aren't part of this generation.
 * Passing no water polygons skips that check at zero cost.
 */
export function createIsBlocked(
  grid: SpatialGrid,
  roads: RoadSegment[],
  checkRoads: boolean,
  water: WaterPolygon[] = [],
  boundary?: WaterPolygon
): IsBlocked {
  return (x, z, w, d, buffer = 2) => {
    if (overlapsObstacle(grid, x, z, w, d, buffer)) return true;
    if (checkRoads && footprintOnRoad(roads, x, z, w, d)) return true;
    if (water.length > 0 && footprintInWater(water, x, z, w, d)) return true;
    // A drawn boundary is water with the sign flipped: reject what falls outside it.
    // This is what lets a block straddling the edge build only on its inside.
    if (boundary && footprintOutsidePolygon(boundary, x, z, w, d)) return true;
    return false;
  };
}

/** Clearance kept between the top of a building and the underside of a deck. */
export const DECK_CLEARANCE = 3;

/** Below this there is no room to build under a deck at all. */
export const MIN_UNDER_DECK_HEIGHT = 2.5;

interface DeckLike {
  points: import('../utils/overpassHelpers').OverpassPoint[];
  width: number;
  height: number;
  ramp_length: number;
  ramp_length_start?: number;
  ramp_length_end?: number;
}

/** Distance along a polyline to the point nearest (px,pz). */
function arcLengthToNearest(points: { x: number; z: number }[], px: number, pz: number) {
  let best = Infinity;
  let bestS = 0;
  const lengths: number[] = [];

  for (let i = 0; i < points.length - 1; i++) {
    const len = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].z - points[i].z);
    lengths.push(len);
  }

  let run = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lenSq = dx * dx + dz * dz;
    const t = lenSq < 1e-9 ? 0 : Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / lenSq));
    const cx = a.x + dx * t;
    const cz = a.z + dz * t;
    const dist = Math.hypot(px - cx, pz - cz);
    if (dist < best) {
      best = dist;
      bestS = run + lengths[i] * t;
    }
    run += lengths[i];
  }

  return { distance: best, s: bestS };
}

/**
 * Keep buildings from being run through by an elevated deck.
 *
 * Placement deliberately ignores overpasses, so the ground under a beltway stays
 * buildable — that is what stops an arterial sterilising every block it crosses. The
 * cost is that nothing stops a tower rising through the deck. Rather than blocking the
 * ground again, anything beneath a deck is scaled down to fit under it, which is what
 * actually happens around an elevated freeway.
 *
 * Scaling is applied **per plot, not per part**. A plot is often several stacked
 * pieces sharing a `temp_block_id`, and `y` is the bottom of a mesh — so a part
 * resting on another has its `y` set to that one's height. Capping parts individually
 * shrank the base while leaving a short upper storey exactly where the old roofline
 * was, hanging in the air. The whole plot scales by one factor instead, taken from its
 * tallest point, which keeps it assembled.
 *
 * Where the deck is too low to build under at all — near its ramps, where it meets the
 * ground — the plot is dropped instead of being squashed to nothing.
 */
export function clampBuildingsUnderDecks<T extends { x: number; z: number; y: number; width: number; depth: number; height: number; temp_block_id?: string }>(
  buildings: T[],
  decks: DeckLike[]
): T[] {
  if (decks.length === 0) return buildings;

  // The box around each deck: most buildings are nowhere near one, which this alone says.
  const boxes = decks.map(({ points }) => {
    const xs = points.map(p => p.x), zs = points.map(p => p.z);
    return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  });

  /** Lowest deck overhead for a footprint, or Infinity when it is in the open. */
  const capFor = (b: T): number => {
    let cap = Infinity;
    for (const [i, deck] of decks.entries()) {
      if (deck.points.length < 2) continue;
      const reach = deck.width / 2 + Math.max(b.width, b.depth) / 2, box = boxes[i];
      if (b.x < box.x0 - reach || b.x > box.x1 + reach || b.z < box.z0 - reach || b.z > box.z1 + reach) continue;
      const { distance, s } = arcLengthToNearest(deck.points, b.x, b.z);
      if (distance > reach) continue;

      cap = Math.min(cap, rowElevation(deck.points, deck)(s) - DECK_CLEARANCE);
    }
    return cap;
  };

  // Parts of one plot must scale together, so they are handled as a unit. Anything
  // without a plot id stands alone.
  const groups = new Map<string, T[]>();
  buildings.forEach((b, i) => {
    const key = b.temp_block_id ?? `__solo_${i}`;
    const group = groups.get(key);
    if (group) group.push(b);
    else groups.set(key, [b]);
  });

  const out: T[] = [];
  for (const group of groups.values()) {
    let cap = Infinity;
    for (const b of group) cap = Math.min(cap, capFor(b));

    if (cap === Infinity) { out.push(...group); continue; }
    if (cap < MIN_UNDER_DECK_HEIGHT) continue;

    const tallest = Math.max(...group.map((b) => b.y + b.height));
    if (tallest <= cap) { out.push(...group); continue; }

    const k = cap / tallest;
    for (const b of group) out.push({ ...b, height: b.height * k, y: b.y * k });
  }

  return out;
}
