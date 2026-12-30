import { parseOverpassPoints, RAMP_TAPER, straightEnds, wholeDecks, type OverpassPoint, type OverpassRow } from './overpassHelpers';

// The ramps of City Gen 2.0. A ramp is a row of its own among the raised roads: one lane, one way, straight down to its street. It isn't saved which road
// it leaves. That is seen from where its high end is, so a ramp has nothing to keep in step with, and taking one away leaves the road whole.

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
  /** Traffic comes down it. It goes up if not. */
  off: boolean;
}

/** Every ramp that has its road, with the place where it leaves it. */
export function rampJoins<T extends Row>(rows: T[]): RampJoin<T>[] {
  const ramps = rows.filter(isRamp);
  if (!ramps.length) return [];
  const roads = wholeDecks(rows.filter(row => !isRamp(row))).flatMap(road => {
    const ends = straightEnds(parseOverpassPoints(road.points));
    return ends ? [{ road, ends }] : [];
  });
  return ramps.flatMap(ramp => {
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
      return [{ ramp, road, inner, outer: corner(side), along, off, tip: { x: inner.x - along.x * RAMP_TAPER, z: inner.z - along.z * RAMP_TAPER } }];
    }
    return [];
  });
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

/** Where the sides of a straight raised road are open. A piece of a highway has its own part of each. */
export function openings(row: Row, joins: RampJoin<Row>[]): Opening[] {
  const ends = straightEnds(parseOverpassPoints(row.points));
  if (!ends) return [];
  const [a, b] = ends, length = Math.hypot(b.x - a.x, b.z - a.z), x = (b.x - a.x) / length, z = (b.z - a.z) / length;
  return joins.flatMap(({ road, tip, inner }) => {
    const [from, to] = [tip, inner].map(p => (p.x - a.x) * x + (p.z - a.z) * z).sort((p, q) => p - q).map(s => Math.max(0, Math.min(length, s)));
    const beside = (inner.z - a.z) * x - (inner.x - a.x) * z;
    return row.height === road.height && Math.abs(Math.abs(beside) - row.width / 2) < .05 && to > from ? [{ from, to, side: Math.sign(beside) }] : [];
  });
}

/** What is left of one side between its openings, from one end of the road to the other. */
export const closedParts = (length: number, open: Opening[], side: number): [number, number][] => {
  const cuts = open.filter(o => o.side === side).sort((a, b) => a.from - b.from).flatMap(({ from, to }) => [from, to]);
  return [0, ...cuts, length].reduce<[number, number][]>((parts, s, i, all) => (i % 2 && s > all[i - 1] ? [...parts, [all[i - 1], s]] : parts), []);
};
/** The places along a stretch, with both of its ends. */
export const placesIn = (places: number[], [from, to]: [number, number]) => [from, ...places.filter(s => s > from + .01 && s < to - .01), to];
