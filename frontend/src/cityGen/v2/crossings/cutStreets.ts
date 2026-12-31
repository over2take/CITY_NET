import { cutRoad } from '../../../utils/rampShapes';
import type { RoadSegment } from '../../types';
import { segmentCrossing } from '../../water';

type Point = { x: number; z: number };
const endsOf = (r: RoadSegment): [Point, Point] => [{ x: r.x1, z: r.z1 }, { x: r.x2, z: r.z2 }];
const gap = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z);

/** What is left of a street past the last one it meets, up to this long, goes with the part that was cut. */
const TAIL = 45;

/** How far along a street others meet it or cross it. */
function meetings(road: RoadSegment, others: readonly RoadSegment[]) {
  const [a, b] = endsOf(road), long = gap(a, b), w = { x: (b.x - a.x) / long, z: (b.z - a.z) / long };
  return others.flatMap(o => {
    if (o === road) return [];
    const hit = segmentCrossing(road, o), on = [...endsOf(o), ...hit ? [hit] : []];
    return on.map(p => ({ s: (p.x - a.x) * w.x + (p.z - a.z) * w.z, side: Math.abs((p.z - a.z) * w.x - (p.x - a.x) * w.z) }))
      .filter(({ s, side }) => side < 1 && s > -1 && s < long + 1).map(({ s }) => Math.max(0, Math.min(long, s)));
  });
}

/** Streets that end where a cut left them, back to the last street they meet. `was` are the ends there were before. One that meets none any more goes.
 * A `whole` one goes back all the way, however far that is. */
export function trimTails(streets: RoadSegment[], cut: ReadonlySet<RoadSegment>, was: readonly Point[], whole: (road: RoadSegment) => boolean = () => false): RoadSegment[] {
  return streets.flatMap(road => {
    if (!cut.has(road)) return [road];
    const [a, b] = endsOf(road), long = gap(a, b), loose = [a, b].map(p => !was.some(q => gap(p, q) < .02));
    const met = meetings(road, streets), limit = whole(road) ? Infinity : TAIL, first = met.length ? Math.min(...met) : long, last = met.length ? Math.max(...met) : 0;
    const from = loose[0] && first <= limit ? first : 0, to = loose[1] && long - last <= limit ? last : long;
    if (to - from < .5) return [];
    if (from === 0 && to === long) return [road];
    const at = (s: number, end: Point) => s === 0 || s === long ? end : { x: a.x + (b.x - a.x) * s / long, z: a.z + (b.z - a.z) * s / long }, p = at(from, a), q = at(to, b);
    return [{ ...road, x1: p.x, z1: p.z, x2: q.x, z2: q.z }];
  });
}

/** The streets without what lies in the way of something low, which these points are all over. Those to `keep` stay as they are. */
export function cutStreets(streets: readonly RoadSegment[], low: Point[], { whole, keep }: { whole?: (road: RoadSegment) => boolean; keep?: (road: RoadSegment) => boolean } = {}): RoadSegment[] {
  const pieces = new Set<RoadSegment>(), gone: RoadSegment[] = [];
  const left = streets.flatMap(road => {
    const parts = keep?.(road) ? [road] : cutRoad(road, low);
    if (parts.length === 1 && parts[0] === road) return parts;
    gone.push(road);
    for (const part of parts) pieces.add(part);
    return parts;
  });
  return gone.length ? trimTails(left, pieces, gone.flatMap(endsOf), whole) : left;
}
