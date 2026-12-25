import { overpassLegs } from '../../../utils/overpassLook';
import type { Obstacle, OverpassSpec, RoadSegment } from '../../types';
import { segmentCrossing, submergedSpans, type Polygon } from '../../water';
import { apart, footprintOf, standingOn } from './clearance';

type Point = { x: number; z: number };

interface HighwayProfile {
  width: number;
  height: number;
  /** Room along it on each side of the street it passes over, for the ramps there. */
  reach: number;
  /** The farthest it may go from one pair of legs to the next. */
  maxSpan: number;
  /** Whether a place is at the edge of the city. */
  atEdge: (p: Point) => boolean;
  water: Polygon[];
  /** How far onto the land its bridges reach on both banks. */
  bank: number;
  /** A shorter piece of land between two waters is part of the bridge. */
  island: number;
  /** This far from where it crosses a bank it keeps clear of any, on land with this much room for it and the street below. */
  turn: number;
  room: number;
  /** Whether there is no bank in a strip of ground. */
  clear: (strip: RoadSegment) => boolean;
}

/** A road of its own high above a street, from one edge of the city to the other. The street stays open under it. */
export interface Highway {
  /** Where it passes over the other wide street, or halfway along it if that one ends at the water. */
  center: Point;
  /** From one end to the other: on land, and over each water a bridge that is one of its own. */
  decks: OverpassSpec[];
  /** The ground under it, as a street that wide. */
  strip: RoadSegment;
}

/** Where a road is over water, from the first bank to the last across its whole width, in order. */
function overWater({ x1, z1, x2, z2 }: RoadSegment, { width, water, bank, island }: HighwayProfile) {
  const length = Math.hypot(x2 - x1, z2 - z1), x = (z1 - z2) / length, z = (x2 - x1) / length;
  const wet = [-width / 2, 0, width / 2].flatMap(side =>
    submergedSpans(water, { x1: x1 + x * side, z1: z1 + z * side, x2: x2 + x * side, z2: z2 + z * side, width }))
    .map(({ t0, t1 }) => ({ from: t0 * length - bank, to: t1 * length + bank })).sort((a, b) => a.from - b.from);
  return wet.reduce<typeof wet>((all, next) => {
    const last = all[all.length - 1];
    if (last && next.from - last.to < island) last.to = Math.max(last.to, next.to);
    else all.push({ ...next });
    return all;
  }, []);
}

/** A highway above a straight street from edge to edge, with nothing in its way. The street may stop at water, and the highway goes on over it. */
export function planHighway(
  route: RoadSegment, crossing: RoadSegment | undefined,
  profile: HighwayProfile, existing: { roads: RoadSegment[]; locations: Obstacle[] },
): Highway | undefined {
  const { width, height, reach, maxSpan, atEdge, bank, island, turn, room, clear } = profile;
  const { x1, z1, x2, z2 } = route, length = Math.hypot(x2 - x1, z2 - z1), ends = [{ x: x1, z: z1 }, { x: x2, z: z2 }];
  const at = (s: number) => s === length ? ends[1] : { x: x1 + (x2 - x1) * s / length, z: z1 + (z2 - z1) * s / length };
  const center = crossing ? segmentCrossing(route, crossing) : at(length / 2);
  if (!center || !ends.every(p => atEdge(p) && Math.hypot(p.x - center.x, p.z - center.z) >= reach)) return;
  // What stands past its ends, in the city next to this one, is no hindrance.
  const strip = { ...route, width }, ground = footprintOf(strip, 1);
  if (existing.locations.some(o => !apart(ground, standingOn(o)))) return;

  const wet = overWater(route, profile), cuts = [0, ...wet.flatMap(({ from, to }) => [from, to]), length];
  const decks: OverpassSpec[] = [];
  for (let i = 1; i < cuts.length; i++) {
    const from = cuts[i - 1], to = cuts[i], a = at(from), b = at(to);
    // It starts and ends on land.
    if (to - from < island) return;
    const start = from + (i > 1 ? turn : 0), end = to - (i < cuts.length - 1 ? turn : 0);
    if (end > start && !clear({ x1: at(start).x, z1: at(start).z, x2: at(end).x, z2: at(end).z, width: i % 2 ? room : width + 2 * bank })) return;
    // Streets that are already there may pass under it, if its legs still find room between them.
    const legs = overpassLegs([{ ...a, y: height }, { ...b, y: height }], width, [route, ...existing.roads], []).at;
    if ([...legs, to - from].some((s, k) => s - (legs[k - 1] ?? 0) > maxSpan)) return;
    decks.push({ points: [a, b], width, height, pillar_spacing: 20, ramp_length: 0, ramp_length_start: 0, ramp_length_end: 0 });
  }
  return { center, strip, decks };
}
