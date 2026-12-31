import { courseOf } from './deckCourse';
import { bend, cents, gap, OVER, tightest, type Spot } from './drawnRamps';
import { comesDown, parseOverpassPoints, pointToSegmentDist, raisedPath, rowElevation, type OverpassPoint, type OverpassRow } from './overpassHelpers';
import { crossings } from './raisedJunctions';
import { isRamp, rampSplits } from './ramps';
import { mouthsOf, type Street } from './streetSides';

// A highway goes on from the end of another (2026-12-30). The two are saved as one, so cars, lamps, walls and ramps know nothing of where they met.
// An end up in the air is open, and so is one that comes down where there is no street: that end is lifted to go on.

export interface OpenEnd {
  row: OverpassRow;
  end: 0 | 1;
  at: Spot;
  /** How high the end is now, and the way on from it. */
  y: number;
  way: Spot;
}

/** A line that ends this near to an open end goes on from it. */
export const SNAP = 12;

/** Every end that a highway drawn by hand can go on from. */
export function openEnds(overpasses: OverpassRow[], roads: Street[]): OpenEnd[] {
  const highways = overpasses.flatMap(row => {
    const first = parseOverpassPoints(row.points)[0], path = first?.highway && !isRamp(row) ? raisedPath(row) : [];
    // The gates and towers of a bridge stand on a road that is straight from end to end.
    return path.length > 1 && (row.style ?? first.look?.style ?? 'plain') === 'plain' ? [{ row, path }] : [];
  });
  if (!highways.length) return [];
  const splits = rampSplits(overpasses), mouths = mouthsOf(highways.map(h => h.row), roads);
  return highways.flatMap(({ row, path }) => {
    const down = comesDown(row), course = courseOf(path);
    return ([0, 1] as const).flatMap((end): OpenEnd[] => {
      const p = path[end ? path.length - 1 : 0], w = course.way(end ? course.length : 0), sign = end ? 1 : -1;
      if (splits.some(s => s.road.id === row.id && s.roadEnd === end)) return [];
      if (mouths.some(m => m.id === row.id && m.end === end)) return [];
      if (down[end] && roads.some(r => pointToSegmentDist(p.x, p.z, r.x1, r.z1, r.x2, r.z2) < (r.width ?? 4) / 2 + 1)) return [];
      return [{ row, end, at: { x: p.x, z: p.z }, y: p.y, way: { x: w.x * sign, z: w.z * sign } }];
    });
  });
}

/** A line that starts at an open end the way that one goes, and bends from there into where the hand went. Null where that would be too tight. */
export function ledFrom(line: Spot[], { at, way }: Pick<OpenEnd, 'at' | 'way'>, radius: number): Spot[] | null {
  const places = [0];
  line.slice(1).forEach((p, i) => places.push(places[i] + gap(line[i], p)));
  const length = places[places.length - 1];
  for (let far = Math.min(length, 2 * radius); ; far = Math.min(length, far + 4)) {
    const i = Math.max(1, places.findIndex(s => s >= far - 1e-6)), t = (far - places[i - 1]) / (places[i] - places[i - 1] || 1), a = line[i - 1], b = line[i];
    const q = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, long = gap(a, b) || 1, made = bend(at, way, q, { x: (b.x - a.x) / long, z: (b.z - a.z) / long });
    if (gap(at, q) > 4 && tightest(made.map(p => ({ ...p, y: 0 }))) >= radius) return [...made, ...line.slice(i).filter(p => gap(p, q) > .5)];
    if (far >= length) return null;
  }
}

/** The points of a highway as they are once an end of it is lifted. With `y` each says how high it is. */
function lifted({ row, end }: OpenEnd, y: boolean): OverpassPoint[] {
  const points = parseOverpassPoints(row.points), ramps = [row.ramp_length_start ?? row.ramp_length, row.ramp_length_end ?? row.ramp_length];
  if (!y) return points.map(({ x, z }) => ({ x, z }));
  const up = { height: row.height, ramp_length: row.ramp_length, ramp_length_start: end === 0 ? 0 : ramps[0], ramp_length_end: end === 1 ? 0 : ramps[1] }, cum = [0];
  // One with heights of its own has the slope of this end in them: it is never under where it would be without.
  const at = rowElevation(points, up), least = rowElevation(points.map(({ x, z, eased }) => ({ x, z, eased })), up);
  points.slice(1).forEach((p, i) => cum.push(cum[i] + gap(points[i], p)));
  return points.map(({ x, z }, i) => ({ x, z, y: cents(Math.max(at(cum[i]), least(cum[i]))) }));
}

/** Which of two highways keeps its place on the map, with all that is said about it: the one that has something, or else the first. Null if both have. */
function keeper(rows: OverpassRow[]): OverpassRow | null {
  const told = rows.filter(row => {
    const { name, description, npcs, photo_url, isFavorite, isDanger, battle_maps } = row as OverpassRow & Record<string, unknown>;
    return [name, description, npcs, photo_url, isFavorite, isDanger, battle_maps].some(Boolean);
  });
  return told.length > 1 ? null : told[0] ?? rows.find(row => row.id > 0) ?? rows[0];
}

type Part = Pick<OverpassRow, 'height' | 'width' | 'ramp_length' | 'ramp_length_start' | 'ramp_length_end' | 'pillar_spacing'> & { points: OverpassPoint[] };

/** One highway of a new part, as high and as wide as those it goes on from at its start and at its end. It has the id of the one it is now. */
export function asOne(part: Part, ends: [OpenEnd | null, OpenEnd | null]): { row: Part & { id: number }; problem: string | null } {
  const there = ends.filter(e => !!e), rows = there.map(e => e.row), keeps = keeper(rows), row = keeps ?? rows[0], [a, b] = ends;
  const y = [part, ...rows].some(r => parseOverpassPoints(r.points).some(p => p.y !== undefined));
  const cum = [0], bare = part.points.map(({ x, z, y: high }) => ({ x, z, ...(high === undefined ? {} : { y: high }) }));
  part.points.slice(1).forEach((p, i) => cum.push(cum[i] + gap(part.points[i], p)));
  const at = rowElevation(part.points, part), middle = bare.map((p, i): OverpassPoint => (y ? { x: p.x, z: p.z, y: cents(at(cum[i])) } : { x: p.x, z: p.z }));
  const before = a ? (a.end ? lifted(a, y) : lifted(a, y).reverse()) : [], after = b ? (b.end ? lifted(b, y).reverse() : lifted(b, y)) : [];
  const far = (e: OpenEnd | null, own: number | null | undefined) => (e ? (e.end ? e.row.ramp_length_start : e.row.ramp_length_end) ?? e.row.ramp_length : own ?? part.ramp_length);
  let points = [...before, ...middle.slice(a ? 1 : 0, b ? -1 : undefined), ...after], slopes = [far(a, part.ramp_length_start), far(b, part.ramp_length_end)];
  // The way it ran before.
  if (row === a?.row ? !a.end : row === b?.row && b.end === 1) { points = points.reverse(); slopes = slopes.reverse(); }
  const length = points.slice(1).reduce((sum, p, i) => sum + gap(points[i], p), 0), look = parseOverpassPoints(row.points)[0].look!;
  points[0] = { ...points[0], eased: true, highway: true, look: { ...look, banks: [0, cents(length)] } };
  const path = raisedPath({ ...part, id: 0 }), course = courseOf(path);
  const over = there.some(e => {
    const old = lifted(e, true).map(({ x, z, y: high = 0 }) => ({ x, z, y: high })), was = courseOf(old);
    return crossings(course, path, was, old).some(({ a: s, b: t, at: p }) => gap(p, e.at) > 1 && Math.abs(course.on(s).y - was.on(t).y) < OVER);
  });
  return {
    row: { ...part, points, ramp_length_start: slopes[0], ramp_length_end: slopes[1], id: row.id },
    problem: over ? 'IT CROSSES THE HIGHWAY IT GOES ON FROM. GO AROUND THAT.' : keeps ? null : 'BOTH OF THESE HIGHWAYS HAVE A NAME, NOTES OR MAPS OF THEIR OWN, AND ONE HIGHWAY CAN KEEP ONLY ONE OF THEM. CLEAR THOSE OF ONE FIRST.',
  };
}
