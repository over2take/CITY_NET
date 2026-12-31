import { pointToSegmentDist } from '../../../utils/overpassHelpers';
import { cutRoad } from '../../../utils/rampShapes';
import type { RoadSegment } from '../../types';
import { segmentCrossing } from '../../water';

type Point = { x: number; z: number };
const endsOf = (r: RoadSegment): [Point, Point] => [{ x: r.x1, z: r.z1 }, { x: r.x2, z: r.z2 }];
const gap = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z);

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
const alone = (p: Point, road: RoadSegment, streets: readonly RoadSegment[]) => !streets.some(o => o !== road && pointToSegmentDist(p.x, p.z, o.x1, o.z1, o.x2, o.z2) < 1);

/** Streets without the stubs that a change left: one that no longer meets another at its end goes back to the last one it does meet, and goes if there is none.
 * An end that was on its own `before` too stays, and so does a street that is `firm`. */
export function trimTails(streets: readonly RoadSegment[], before: readonly RoadSegment[], firm: (road: RoadSegment) => boolean = () => false): RoadSegment[] {
  const dead = before.flatMap(road => endsOf(road).filter(p => alone(p, road, before)));
  let left = [...streets];
  // One that goes can leave the next one without its corner.
  for (let changed = true; changed;) {
    changed = false;
    for (const road of left) {
      if (firm(road)) continue;
      const [a, b] = endsOf(road), [first, last] = [a, b].map(p => alone(p, road, left) && !dead.some(q => gap(p, q) < .02));
      if (!first && !last) continue;
      const long = gap(a, b), met = meetings(road, left), from = first ? Math.min(long, ...met) : 0, to = last ? Math.max(0, ...met) : long;
      // All but met there: nothing to take off, and it would be looked at forever.
      if (from === 0 && to === long && long >= .5) continue;
      changed = true;
      const at = (s: number, end: Point) => s === 0 || s === long ? end : { x: a.x + (b.x - a.x) * s / long, z: a.z + (b.z - a.z) * s / long }, p = at(from, a), q = at(to, b);
      left = left.flatMap(r => r !== road ? [r] : to - from < .5 ? [] : [{ ...road, x1: p.x, z1: p.z, x2: q.x, z2: q.z }]);
      break;
    }
  }
  return left;
}

/** The streets without what lies in the way of something low, which these points are all over. Those to `keep` stay as they are. */
export function cutStreets(streets: readonly RoadSegment[], low: Point[], keep?: (road: RoadSegment) => boolean): RoadSegment[] {
  const left = streets.flatMap(road => keep?.(road) ? [road] : cutRoad(road, low));
  return left.length === streets.length && left.every((r, i) => r === streets[i]) ? left : trimTails(left, streets);
}
