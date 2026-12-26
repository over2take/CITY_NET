import { pointToSegmentDist } from '../../../utils/overpassHelpers';
import type { Obstacle } from '../../types';
import { pointInPolygon } from '../../water';
import { apart, footprintOf, standingOn } from '../crossings/clearance';

export type Point = { x: number; z: number };

/** A side may bend this little, in radians, and still be one. */
const STRAIGHT = .05;

export const inside = (points: Point[], p: Point) => pointInPolygon({ points }, p.x, p.z);
export const edgesOf = (ring: Point[]) => ring.map((a, i) => [a, ring[(i + 1) % ring.length]]);
/** From a place to the nearest edge. */
export function gap(ring: Point[], p: Point) {
  let least = Infinity;
  for (let i = 0, a = ring[ring.length - 1]; i < ring.length; a = ring[i++]) least = Math.min(least, pointToSegmentDist(p.x, p.z, a.x, a.z, ring[i].x, ring[i].z));
  return least;
}
/** Below zero around a block: its streets are on the outside. */
export const areaOf = (ring: Point[]) => edgesOf(ring).reduce((sum, [a, b]) => sum + a.x * b.z - b.x * a.z, 0) / 2;

/** The place in a block farthest from its edge, and how far that is. */
export function heart(ring: Point[]) {
  const xs = ring.map(p => p.x), zs = ring.map(p => p.z), x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0, d = Math.max(...zs) - z0, steps = 24;
  let best = { x: 0, z: 0, room: 0 };
  if (Math.min(w, d) <= 0) return best;
  for (let i = 1; i < steps; i++) for (let j = 1; j < steps; j++) {
    const p = { x: x0 + w * i / steps, z: z0 + d * j / steps };
    if (!inside(ring, p)) continue;
    const room = gap(ring, p);
    if (room > best.room) best = { ...p, room };
  }
  return best;
}

/** The straight sides of a block, longest first. The short pieces a corner is rounded with are none. */
export function sidesOf(ring: Point[]) {
  const edges = edgesOf(ring).filter(([a, b]) => Math.hypot(b.x - a.x, b.z - a.z) > .01).map(([a, b]) => ({ a, b, way: Math.atan2(b.z - a.z, b.x - a.x) }));
  const bend = (p: number, q: number) => Math.abs(Math.atan2(Math.sin(p - q), Math.cos(p - q)));
  // From a corner on, so no side is counted as two.
  const first = Math.max(0, edges.findIndex((e, i) => bend(e.way, edges[(i + edges.length - 1) % edges.length].way) > STRAIGHT)), sides: typeof edges = [];
  for (let i = 0; i < edges.length; i++) {
    const e = edges[(first + i) % edges.length], last = sides[sides.length - 1];
    if (last && bend(last.way, e.way) <= STRAIGHT) last.b = e.b; else sides.push({ ...e });
  }
  return sides.map(({ a, b }) => {
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    return { a, long, way: { x: (b.x - a.x) / long, z: (b.z - a.z) / long } };
  }).sort((p, q) => q.long - p.long);
}

/** Places as seen from one, looking along a direction. */
export function frame(o: Point, way: Point) {
  const turn = Math.atan2(-way.z, way.x), at = (u: number, v: number) => ({ x: o.x + way.x * u - way.z * v, z: o.z + way.z * u + way.x * v });
  return { turn, at, box: (u: number, v: number, width: number, depth: number): Obstacle => ({ ...at(u, v), width, depth, rotation: turn }) };
}

/** How far places are from something that stands there, whichever way it is turned. */
export function toObstacle(o: Obstacle) {
  const turn = o.rotation ?? 0, c = Math.cos(turn), s = Math.sin(turn);
  return (x: number, z: number) => {
    const dx = x - o.x, dz = z - o.z, u = Math.max(0, Math.abs(dx * c - dz * s) - o.width / 2), v = Math.max(0, Math.abs(dx * s + dz * c) - o.depth / 2);
    return Math.sqrt(u * u + v * v);
  };
}

/** What is open in a block that may have something on it: how much, its roomiest place, and what still fits. */
export function openGround(ring: Point[], obstacles: Obstacle[], step = 2) {
  const xs = ring.map(p => p.x), zs = ring.map(p => p.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const near = obstacles.filter(o => { const r = Math.hypot(o.width, o.depth) / 2 + 3; return o.x > x0 - r && o.x < x1 + r && o.z > z0 - r && o.z < z1 + r; });
  const places: (Point & { room: number })[] = [], prints = near.map(standingOn), far = near.map(toObstacle);
  const curbs = edgesOf(ring).filter(([a, b]) => a.x !== b.x || a.z !== b.z).map(([a, b]) => footprintOf({ x1: a.x, z1: a.z, x2: b.x, z2: b.z, width: 0 }, 0));
  for (let x = x0 + step / 2; x < x1; x += step) for (let z = z0 + step / 2; z < z1; z += step) {
    if (!inside(ring, { x, z })) continue;
    let room = Infinity;
    for (let i = 0; i < far.length && room > 0; i++) room = Math.min(room, far[i](x, z));
    if (room > 0) room = Math.min(room, gap(ring, { x, z }));
    if (room > 0) places.push({ x, z, room });
  }
  places.sort((a, b) => b.room - a.room);
  return {
    places, area: places.length * step * step, room: places[0]?.room ?? 0,
    /** Clear of the edge by a margin and of all else by a little, with no street running into it or through it. */
    fits: (o: Obstacle, margin: number, clear = 1) => {
      const { at } = frame(o, { x: Math.cos(o.rotation ?? 0), z: -Math.sin(o.rotation ?? 0) }), print = standingOn({ ...o, width: o.width + 2 * clear, depth: o.depth + 2 * clear }), own = standingOn(o), from = toObstacle(o);
      return [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([i, j]) => {
        const p = at(i * o.width / 2, j * o.depth / 2);
        return inside(ring, p) && gap(ring, p) >= margin;
      }) && ring.every(p => from(p.x, p.z) >= margin) && curbs.every(c => apart(own, c)) && prints.every(n => apart(print, n));
    },
  };
}

/** The generator's own holo tree. */
const TREE = { color: '#00ff66', trunk: .4 };
/** Its trunk and its crown, standing at a height. */
export function holoTree(y: number, size: number, rng: () => number) {
  const tall = (2 + rng() * 2.5) * size, wide = (1.5 + rng()) * size, crown = (2 + rng() * 1.5) * size, shape = rng() > .5 ? 'pyramid' : 'box';
  return [
    { y, width: TREE.trunk, depth: TREE.trunk, height: tall, shape: 'cylinder', color: TREE.color },
    { y: y + tall, width: wide, depth: wide, height: crown, shape, color: TREE.color, name: 'HOLOTREE_CANOPY' },
  ];
}
