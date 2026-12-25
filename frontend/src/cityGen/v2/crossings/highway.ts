import { overpassLegs } from '../../../utils/overpassLook';
import type { Obstacle, OverpassSpec, RoadSegment } from '../../types';
import { segmentCrossing } from '../../water';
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
}

/** A road of its own high above a street, from one edge of the city to the other. The street stays open under it. */
export interface Highway {
  /** Where it passes over the other wide street. */
  center: Point;
  deck: OverpassSpec;
  /** The ground under it, as a street that wide. */
  strip: RoadSegment;
}

/** A highway above a straight street that runs from edge to edge, with nothing in its way. */
export function planHighway(
  route: RoadSegment, crossing: RoadSegment, { width, height, reach, maxSpan, atEdge }: HighwayProfile,
  existing: { roads: RoadSegment[]; locations: Obstacle[] },
): Highway | undefined {
  const center = segmentCrossing(route, crossing), ends = [{ x: route.x1, z: route.z1 }, { x: route.x2, z: route.z2 }];
  if (!center || !ends.every(p => atEdge(p) && Math.hypot(p.x - center.x, p.z - center.z) >= reach)) return;
  // What stands past its ends, in the city next to this one, is no hindrance.
  const strip = { ...route, width }, ground = footprintOf(strip, 1);
  if (existing.locations.some(o => !apart(ground, standingOn(o)))) return;
  // Streets that are already there may pass under it, if its legs still find room between them.
  const legs = overpassLegs(ends.map(p => ({ ...p, y: height })), width, [route, ...existing.roads], []).at;
  if ([...legs, Math.hypot(route.x2 - route.x1, route.z2 - route.z1)].some((s, i) => s - (legs[i - 1] ?? 0) > maxSpan)) return;
  return { center, strip, deck: { points: ends, width, height, pillar_spacing: 20, ramp_length: 0, ramp_length_start: 0, ramp_length_end: 0 } };
}
