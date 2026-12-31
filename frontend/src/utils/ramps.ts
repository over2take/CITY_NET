import { courseOf, type Course } from './deckCourse';
import type { Station } from './deckParts';
import { parseOverpassPoints, raisedPath, RAMP_TAPER, straightEnds, wholeDecks, type OverpassPoint, type OverpassRow } from './overpassHelpers';

// The ramps of City Gen 2.0. A ramp is a row of its own among the raised roads: one lane, one way. The generator's go straight down to their street, and
// those of a road drawn by hand run from one raised road to another, with heights of their own (drawnRamps.ts). It isn't saved which roads a ramp
// leaves. That is seen from where its ends are, so a ramp has nothing to keep in step with, and taking one away leaves the road whole.

type Point = { x: number; z: number };
type Row = Pick<OverpassRow, 'points' | 'width' | 'height'>;

/** Whether a raised road is a ramp. */
export const isRamp = ({ points }: { points: string | OverpassPoint[] }) => parseOverpassPoints(points)[0]?.look?.lanes === 1;

/** Where a ramp leaves the road beside it. */
export interface RampJoin<T = OverpassRow> {
  ramp: T;
  /** The road, a highway as one from end to end. */
  road: T;
  /** The road's edge from where the ramp starts to widen to where it has all of its width and parts from it. */
  tip: Point;
  inner: Point;
  /** The other corner of the ramp there. */
  outer: Point;
  /** One step along the road, from the tip toward the ramp. */
  along: Point;
  /** Traffic leaves the road there. It comes onto it if not. */
  off: boolean;
  /** Which end of the ramp it is: 0 is its first point. */
  end: 0 | 1;
  /** The road's edge and the ramp's outer side from the tip on, which follow the road around a bend and up a slope. As far apart at the tip as at the ramp
   * where that shares its lane with the next one. */
  edge: Station[];
  rim: Station[];
}

/** Whether a ramp has heights of its own: one drawn by hand, whose ends lie flush beside the roads they meet. */
const isFlush = (points: OverpassPoint[]) => points.length > 1 && points[0].y !== undefined;
/** How far from flush an end may be, how far ahead of a road's end around a bend, and how many pieces a ramp widens in. */
const NEAR = .2, ACROSS = .8, PIECES = 12;

interface Place { road: OverpassRow; course: Course; path: Station[]; p: Station; /** From the road along the ramp, one step long. */ way: Point; end: 0 | 1 }

/** The ends of the ramps with heights of their own, each with every road there is, and what `find` makes of the two. */
function atEnds<R>(rows: OverpassRow[], find: (ramp: OverpassRow, place: Place) => R | null): R[] {
  const ramps = rows.filter(row => isRamp(row) && isFlush(parseOverpassPoints(row.points)));
  if (!ramps.length) return [];
  const roads = wholeDecks(rows.filter(row => !isRamp(row))).flatMap(road => { const path = raisedPath(road); return path.length > 1 ? [{ road, path, course: courseOf(path) }] : []; });
  return ramps.flatMap(ramp => {
    const path = raisedPath(ramp), { length, way } = courseOf(path);
    return ([0, 1] as const).flatMap(end => {
      const p = path[end ? path.length - 1 : 0], w = way(end ? length : 0), sign = end ? -1 : 1;
      for (const road of roads) {
        const found = find(ramp, { ...road, p, way: { x: w.x * sign, z: w.z * sign }, end });
        if (found) return [found];
      }
      return [];
    });
  });
}

/** Where the ramps with heights of their own lie beside a road. Two that face each other on one side of it, nearer than both would need to come to a point,
 * as the loops of a cloverleaf do, have a lane between them instead, as wide as they are, and meet in the middle of it. */
function flushJoins(rows: OverpassRow[]): RampJoin[] {
  const beside = atEnds(rows, (ramp, place) => {
    const { road, course, p, way, end } = place, { s, side } = course.seen(p.x, p.z), run = course.way(s), cos = way.x * run.x + way.z * run.z;
    if (Math.abs(Math.abs(side) - (road.width + ramp.width) / 2) > NEAR || Math.abs(cos) < .95 || Math.abs(course.on(s).y - p.y) > NEAR) return null;
    return { ramp, road, course, end, s, run, hand: Math.sign(side), sign: Math.sign(cos) };
  });
  return beside.flatMap(({ ramp, road, course, end, s, run, hand, sign }) => {
    const facing = beside.filter(o => o.road === road && o.hand === hand && o.sign === -sign && (s - o.s) * sign > 0 && (s - o.s) * sign < 2 * RAMP_TAPER).sort((a, b) => Math.abs(a.s - s) - Math.abs(b.s - s))[0];
    const from = facing ? (s + facing.s) / 2 : s - sign * RAMP_TAPER;
    if (Math.min(from, s) < 0 || Math.max(from, s) > course.length) return [];
    const line = (out: (t: number) => number) => Array.from({ length: PIECES + 1 }, (_, i): Station => {
      const at = from + (s - from) * i / PIECES;
      return { ...course.at(at, hand * (road.width / 2 + out(i / PIECES))), y: course.on(at).y };
    });
    const edge = line(() => 0), rim = line(t => ramp.width * (facing ? 1 : t));
    return [{ ramp, road, end, edge, rim, tip: edge[0], inner: edge[PIECES], outer: rim[PIECES], along: { x: run.x * sign, z: run.z * sign }, off: hand * sign > 0 }];
  });
}

/** Where a raised road ends up in the air in ramps, side by side. */
export interface RampSplit { ramp: OverpassRow; end: 0 | 1; road: OverpassRow; roadEnd: 0 | 1 }
export const rampSplits = (rows: OverpassRow[]) => atEnds(rows, (ramp, { road, path, p, way, end }): RampSplit | null => {
  for (const roadEnd of [0, 1] as const) {
    const e = path[roadEnd ? path.length - 1 : 0], x = p.x - e.x, z = p.z - e.z;
    if (Math.abs(Math.hypot(x, z) - ramp.width / 2) < NEAR && Math.abs(x * way.x + z * way.z) < ACROSS && Math.abs(e.y - p.y) < NEAR) return { ramp, end, road, roadEnd };
  }
  return null;
});

/** The ends of raised roads that go on as a ramp or from one, by the id of the road or ramp. */
export function heldEnds(rows: OverpassRow[], joins: RampJoin[]) {
  const held = new Map<number, [boolean, boolean]>(), hold = ({ id }: OverpassRow, end: 0 | 1) => { const ends = held.get(id) ?? [false, false]; ends[end] = true; held.set(id, ends); };
  for (const { ramp, end } of joins) hold(ramp, end);
  for (const { ramp, end, road, roadEnd } of rampSplits(rows)) { hold(ramp, end); hold(road, roadEnd); }
  return held;
}

/** Every ramp that has its road, with the place where it leaves it. */
export function rampJoins<T extends Row>(rows: T[]): RampJoin<T>[] {
  const all = rows.filter(isRamp), ramps = all.filter(({ points }) => !isFlush(parseOverpassPoints(points)));
  const flush = all.length > ramps.length ? flushJoins(rows as unknown as OverpassRow[]) as unknown as RampJoin<T>[] : [];
  if (!ramps.length) return flush;
  const roads = wholeDecks(rows.filter(row => !isRamp(row))).flatMap(road => {
    const ends = straightEnds(parseOverpassPoints(road.points));
    return ends ? [{ road, ends }] : [];
  });
  return [...flush, ...ramps.flatMap(ramp => {
    const [top, foot] = parseOverpassPoints(ramp.points), long = Math.hypot(foot.x - top.x, foot.z - top.z), half = ramp.width / 2;
    // To the right of the way down.
    const right = { x: (top.z - foot.z) / long, z: (foot.x - top.x) / long };
    for (const { road, ends: [a, b] } of roads) {
      const length = Math.hypot(b.x - a.x, b.z - a.z), way = (b.x - a.x) * (foot.x - top.x) + (b.z - a.z) * (foot.z - top.z) < 0 ? -1 : 1;
      const along = { x: way * (b.x - a.x) / length, z: way * (b.z - a.z) / length };
      // How far to the right of the road the ramp's high end is. Traffic keeps right, so on that side it comes down.
      const beside = (p: Point) => (p.z - a.z) * along.x - (p.x - a.x) * along.z, off = beside(top) > 0, side = off ? 1 : -1;
      const corner = (s: number) => ({ x: top.x + s * right.x * half, z: top.z + s * right.z * half }), inner = corner(-side);
      const s = way * ((inner.x - a.x) * along.x + (inner.z - a.z) * along.z);
      if (Math.abs(road.height - ramp.height) > .01 || Math.abs(Math.abs(beside(inner)) - road.width / 2) > .05 || s < 0 || s > length) continue;
      const outer = corner(side), tip = { x: inner.x - along.x * RAMP_TAPER, z: inner.z - along.z * RAMP_TAPER }, y = ramp.height;
      return [{ ramp, road, inner, outer, along, off, tip, end: 0 as const, edge: [{ ...tip, y }, { ...inner, y }], rim: [{ ...tip, y }, { ...outer, y }] }];
    }
    return [];
  })];
}

/** A stretch of one side of a raised road that is open, as a ramp leaves it there. Of its two sides 1 is on the right. */
export interface Opening {
  from: number;
  to: number;
  /** 0 is its middle, where another road joins it. */
  side: number;
  /** Another road joins it there, with no line across. */
  mouth?: boolean;
}

/** Where a flush ramp still touches the road beside it, along its first stretch: there is one wall between the two, and it is the road's. */
const BESIDE = 26, TOUCH = .45;
function besideRoads(ramp: OverpassRow, joins: RampJoin[]): Opening[] {
  const { length, at, on } = courseOf(raisedPath(ramp));
  return joins.flatMap(({ road, end }) => {
    const other = courseOf(raisedPath(road));
    return [-1, 1].flatMap((side): Opening[] => {
      const touches = (s: number) => { const p = at(s, side * ramp.width / 2), q = other.seen(p.x, p.z); return Math.abs(q.side) < road.width / 2 + TOUCH && Math.abs(other.on(q.s).y - on(s).y) < 1.2; };
      let far = 0;
      while (far < Math.min(BESIDE, length / 2) && touches(end ? length - far : far)) far += .5;
      return far ? [{ from: end ? length - far : 0, to: end ? length : far, side, mouth: true }] : [];
    });
  });
}

/** Where the sides of a raised road are open. A piece of a highway has its own part of each. */
export function openings(row: Row, joins: RampJoin<Row>[]): Opening[] {
  const points = parseOverpassPoints(row.points), all = joins as unknown as RampJoin[], flush = all.filter(j => isFlush(parseOverpassPoints(j.ramp.points)));
  if (flush.length && isRamp(row)) return besideRoads(row as OverpassRow, flush.filter(j => j.ramp === row));
  const course = flush.length && raisedPath(row as OverpassRow).length > 1 ? courseOf(raisedPath(row as OverpassRow)) : null;
  const open = course ? flush.flatMap(({ road, tip, inner }): Opening[] => {
    const [p, q] = [tip, inner].map(({ x, z }) => course.seen(x, z)), [from, to] = [p.s, q.s].sort((m, n) => m - n).map(s => Math.max(0, Math.min(course.length, s)));
    return row.height === road.height && [p, q].every(({ side }) => Math.abs(Math.abs(side) - row.width / 2) < NEAR) && to > from ? [{ from, to, side: Math.sign(q.side) }] : [];
  }) : [];
  const ends = straightEnds(points), straight = joins.filter((_, i) => !flush.includes(all[i]));
  if (!ends || !straight.length) return open;
  const [a, b] = ends, length = Math.hypot(b.x - a.x, b.z - a.z), x = (b.x - a.x) / length, z = (b.z - a.z) / length;
  return [...open, ...straight.flatMap(({ road, tip, inner }) => {
    const [from, to] = [tip, inner].map(p => (p.x - a.x) * x + (p.z - a.z) * z).sort((p, q) => p - q).map(s => Math.max(0, Math.min(length, s)));
    const beside = (inner.z - a.z) * x - (inner.x - a.x) * z;
    return row.height === road.height && Math.abs(Math.abs(beside) - row.width / 2) < .05 && to > from ? [{ from, to, side: Math.sign(beside) }] : [];
  })];
}

/** What is left of one side between its openings, from one end of the road to the other. */
export const closedParts = (length: number, open: Opening[], side: number): [number, number][] => {
  const cuts = open.filter(o => o.side === side).sort((a, b) => a.from - b.from).flatMap(({ from, to }) => [from, to]);
  return [0, ...cuts, length].reduce<[number, number][]>((parts, s, i, all) => (i % 2 && s > all[i - 1] ? [...parts, [all[i - 1], s]] : parts), []);
};
/** The places along a stretch, with both of its ends. */
export const placesIn = (places: number[], [from, to]: [number, number]) => [from, ...places.filter(s => s > from + .01 && s < to - .01), to];
