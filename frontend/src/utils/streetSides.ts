import { courseOf } from './deckCourse';
import { SIDEWALK_WIDTH } from './junctions';
import { comesDown, pointToSegmentDist, raisedPath, type OverpassRow } from './overpassHelpers';
import { isRamp } from './ramps';

// A raised road that comes down beside a street meets it as one more street of that junction (2026-12-30): it stops where the sidewalk begins,
// and a short street as wide as it is leads from there to the middle of the other, so the curb opens around its corners and the cars turn.
// That short street isn't saved: it is there for as long as the two are, and for those built before as well.

interface Spot { x: number; z: number }
export interface Street { x1: number; z1: number; x2: number; z2: number; width?: number; joined?: number | boolean | null }

/** Less square to the street than this, the sine of the angle, it lies along it more than it comes to it. */
const SQUARE = .5;
const gap = (a: Spot, b: Spot) => Math.hypot(b.x - a.x, b.z - a.z);
/** From the middle of a street to the outer side of its sidewalk. */
const halfOf = (r: Street) => (r.width ?? 4) / 2 + SIDEWALK_WIDTH;
const distTo = (p: Spot, r: Street) => pointToSegmentDist(p.x, p.z, r.x1, r.z1, r.x2, r.z2);
const angle = (way: Spot, r: Street) => Math.abs(way.x * (r.z2 - r.z1) - way.z * (r.x2 - r.x1)) / (Math.hypot(r.x2 - r.x1, r.z2 - r.z1) || 1);

/** Where a line from `p` along `way` crosses the middle of a street, by how far that is. Null where it doesn't, or runs along it. */
function crossing(p: Spot, way: Spot, r: Street): number | null {
  const dx = r.x2 - r.x1, dz = r.z2 - r.z1, det = way.x * dz - way.z * dx;
  if (angle(way, r) < SQUARE) return null;
  const s = ((r.x1 - p.x) * dz - (r.z1 - p.z) * dx) / det, t = ((r.x1 - p.x) * way.z - (r.z1 - p.z) * way.x) / det;
  // A hand's line to the very end of it can go a little past that.
  const slack = 1 / Math.hypot(dx, dz);
  return t > -slack && t < 1 + slack ? s : null;
}

/** The place on a street nearest to one that is all but on it. */
function onto(p: Spot, r: Street): Spot {
  const dx = r.x2 - r.x1, dz = r.z2 - r.z1, t = Math.max(0, Math.min(1, ((p.x - r.x1) * dx + (p.z - r.z1) * dz) / (dx * dx + dz * dz)));
  return { x: r.x1 + dx * t, z: r.z1 + dz * t };
}

/** The ends of streets with nothing after them. The pieces of a street around a bend, and where streets cross, are none. */
export const deadEnds = (roads: Street[]): Spot[] => {
  const at = new Map<string, Spot[]>();
  for (const r of roads) for (const p of [{ x: r.x1, z: r.z1 }, { x: r.x2, z: r.z2 }]) {
    const key = `${Math.round(p.x * 5)},${Math.round(p.z * 5)}`;
    at.set(key, [...at.get(key) ?? [], p]);
  }
  return [...at.values()].filter(here => here.length === 1).map(([p]) => p);
};

/** A line whose end is `reach` or less from the sidewalk of a street, or lies on that street, ending in the middle of it. Null where it comes to none. */
export function toStreet(line: Spot[], roads: Street[], reach: number): Spot[] | null {
  const last = line[line.length - 1], from = [...line].reverse().find(p => gap(p, last) >= 8) ?? line[0], long = gap(from, last);
  if (long < 1e-3) return null;
  const way = { x: (last.x - from.x) / long, z: (last.z - from.z) / long };
  const best = roads.filter(r => distTo(last, r) < halfOf(r) + reach).reduce<number | null>((near, r) => {
    const s = crossing(last, way, r);
    return s !== null && s > -long && (near === null || Math.abs(s) < Math.abs(near)) ? s : near;
  }, null);
  if (best === null) return null;
  const end = { x: last.x + way.x * best, z: last.z + way.z * best };
  return [...line.filter(p => (p.x - end.x) * way.x + (p.z - end.z) * way.z < -.5 || gap(p, last) >= 8), end];
}

/** Whether a road as wide as this is off the streets it comes to, sidewalks and all, where it runs this way at `p`. */
export const isOff = (p: Spot, way: Spot, width: number, roads: Street[]) => roads.every(r => angle(way, r) < SQUARE
  || [-width / 2, width / 2].every(side => distTo({ x: p.x - way.z * side, z: p.z + way.x * side }, r) >= halfOf(r)));

export interface Mouth extends Street { width: number; id: number; end: 0 | 1 }

/** The short streets between the raised roads that come down beside a street and the middle of that one, each from the raised road to the street. */
export function mouthsOf(overpasses: OverpassRow[], roads: Street[]): Mouth[] {
  return overpasses.flatMap((row): Mouth[] => {
    const down = comesDown(row);
    if (isRamp(row) || !down.some(Boolean)) return [];
    // None for an old one, which has no such path.
    const path = raisedPath(row), course = path.length > 1 ? courseOf(path) : null, width = row.width || 4;
    return !course ? [] : ([0, 1] as const).flatMap((end): Mouth[] => {
      if (!down[end]) return [];
      const p = path[end ? path.length - 1 : 0], along = course.way(end ? course.length : 0), way = end ? along : { x: -along.x, z: -along.z };
      // It goes on as a street already.
      if (roads.some(r => Math.min(gap(p, { x: r.x1, z: r.z1 }), gap(p, { x: r.x2, z: r.z2 })) < 1)) return [];
      const near = roads.reduce<{ s: number; r: Street } | null>((best, r) => {
        const s = crossing(p, way, r);
        if (s === null || s < (r.width ?? 4) / 2 || (best && best.s <= s)) return best;
        const sine = angle(way, r), room = (halfOf(r) + width / 2 * Math.sqrt(1 - Math.min(1, sine) ** 2)) / sine;
        return s < room + 1.5 ? { s, r } : best;
      }, null);
      if (!near) return [];
      const to = onto({ x: p.x + way.x * near.s, z: p.z + way.z * near.s }, near.r);
      return [{ x1: p.x, z1: p.z, x2: to.x, z2: to.z, width, id: row.id, end }];
    });
  });
}
