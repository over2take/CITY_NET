import { pointToSegmentDist } from '../../../utils/overpassHelpers';
import { footprintOnRoad } from '../../collision';
import type { Block, Obstacle, OverpassSpec, RoadSegment } from '../../types';
import { segmentCrossing } from '../../water';
import { hitsStructure } from './clearance';

interface FlyoverProfile {
  halfSpan: number;
  ramp: number;
  height: number;
  minimumHeight: number;
  pillarSpacing: number;
  /** Plain street kept between a ramp and the next street. */
  tail: number;
}

/** A raised stretch of a street. Like a bridge it has a flat link at each end, from the last
 * junction before it, and the first points up to it and the second away. */
export interface Flyover {
  route: RoadSegment;
  /** Where it crosses the other street, and how far it goes from there on both sides. */
  center: { x: number; z: number };
  halfSpan: number;
  deck: OverpassSpec;
  links: [RoadSegment, RoadSegment];
}

// The closest pair on two disjoint segments includes at least one endpoint.
// Round end caps also protect the pavement where a ramp touches down.
export function overlaps(a: RoadSegment, b: RoadSegment) {
  if (!a.width || !b.width || segmentCrossing(a, b)) return true;
  const distance = (x: number, z: number, r: RoadSegment) =>
    pointToSegmentDist(x, z, r.x1, r.z1, r.x2, r.z2);
  return Math.min(distance(a.x1, a.z1, b), distance(a.x2, a.z2, b),
    distance(b.x1, b.z1, a), distance(b.x2, b.z2, a)) <= (a.width + b.width) / 2;
}

const long = (r: RoadSegment) => Math.hypot(r.x2 - r.x1, r.z2 - r.z1) > .001;

/** The ground it takes, link to link. */
export const flyoverGround = ({ deck: { points: [a, b], width }, links: [up, down] }: Flyover): RoadSegment[] =>
  [up, { x1: a.x, z1: a.z, x2: b.x, z2: b.z, width }, down];

/** Whether a block looks out on it. The strip kept clear for the ramps is up to 18 wide on each side. */
export const besideRamps = (flyover: Flyover, { x, z, w, d }: Block) =>
  footprintOnRoad(flyoverGround(flyover).map(r => ({ ...r, width: 40 })), x, z, w, d);

/** The streets as they are without it. Its own stops at the last junction on each side. */
export const besideFlyover = (roads: readonly RoadSegment[], { route, links: [up, down] }: Flyover): RoadSegment[] =>
  roads.flatMap(r => r === route ? [{ ...route, x2: up.x1, z2: up.z1 }, { ...route, x1: down.x2, z1: down.z2 }].filter(long) : [r]);

/** The finished streets with its links, each one piece with the street it carries on from. */
export function joinFlyover(roads: readonly RoadSegment[], { links }: Flyover): RoadSegment[] {
  const result = [...roads];
  for (const [link, first] of [[links[0], true], [links[1], false]] as const) {
    const at = first ? { x: link.x1, z: link.z1 } : { x: link.x2, z: link.z2 };
    const x = link.x2 - link.x1, z = link.z2 - link.z1;
    const i = result.findIndex(r => r.width === link.width && long(r) &&
      Math.hypot((first ? r.x2 : r.x1) - at.x, (first ? r.z2 : r.z1) - at.z) < .001 &&
      x * (r.x2 - r.x1) + z * (r.z2 - r.z1) > .999999 * Math.hypot(x, z) * Math.hypot(r.x2 - r.x1, r.z2 - r.z1));
    if (i < 0) { if (long(link)) result.push(link); continue; }
    result[i] = first ? { ...result[i], x2: link.x2, z2: link.z2 } : { ...result[i], x1: link.x1, z1: link.z1 };
  }
  return result;
}

/** Raise the middle of a straight road only when all crossing pavement
 * fits under the level deck. */
export function planFlyover(
  roads: readonly RoadSegment[], route: RoadSegment, crossing: RoadSegment,
  { halfSpan, ramp, height, minimumHeight, pillarSpacing, tail }: FlyoverProfile,
  existing?: { roads: RoadSegment[]; locations: Obstacle[] },
): Flyover | undefined {
  const center = segmentCrossing(route, crossing);
  const { width, x1, z1, x2, z2 } = route;
  if (!center || !width || ramp <= 0 || ramp >= halfSpan || height < minimumHeight) return;
  const length = Math.hypot(x2 - x1, z2 - z1);
  const approach = Math.hypot(center.x - x1, center.z - z1);
  if (Math.min(approach, length - approach) <= halfSpan) return;

  const at = (s: number) => ({
    x: center.x + (x2 - x1) * s / length,
    z: center.z + (z2 - z1) * s / length,
  });
  const piece = (from: number, to: number) => {
    const a = at(from), b = at(to);
    return { x1: a.x, z1: a.z, x2: b.x, z2: b.z, width };
  };
  const others = roads.filter(r => r !== route);
  for (const sign of [-1, 1]) {
    const slope = piece(sign * (halfSpan + tail), sign * (halfSpan - ramp));
    if (others.some(r => overlaps(slope, r))) return;
  }
  // Existing map objects must stay clear of the complete deck, including supports.
  const span = piece(-halfSpan, halfSpan);
  if (existing?.roads.some(r => overlaps(span, { ...r, width: r.width ?? width }))) return;
  if (existing?.locations.some(o => hitsStructure(span, o))) return;

  // How far the street runs flat from a ramp to its last junction. From a long way off it
  // stays a street like any other, and only its last piece belongs to the ramp. An end just short
  // of the street it meets goes on to it.
  const whole = piece(-approach - .5, length - approach + .5);
  const met = others.flatMap(r => {
    const hit = segmentCrossing(whole, r);
    return hit ? [((hit.x - center.x) * (x2 - x1) + (hit.z - center.z) * (z2 - z1)) / length] : [];
  });
  const flat = (end: number, side: number[]) => {
    const ahead = side.filter(s => s > halfSpan), run = (ahead.length ? Math.min(...ahead) : end) - halfSpan;
    return halfSpan + (run > 56 ? 16 : run);
  };
  const before = -flat(approach, met.map(s => -s)), after = flat(length - approach, met);
  return {
    route, center, halfSpan,
    deck: {
      points: [at(-halfSpan), at(halfSpan)], width, height, pillar_spacing: pillarSpacing,
      ramp_length: ramp, ramp_length_start: ramp, ramp_length_end: ramp,
    },
    links: [{ ...route, ...piece(before, -halfSpan) }, { ...route, ...piece(halfSpan, after) }],
  };
}
