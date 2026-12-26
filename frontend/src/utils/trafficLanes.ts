import { landingStreets } from './junctions';
import { laneCenter } from './overpassLook';
import { parseOverpassPoints, RAMP_TAPER } from './overpassHelpers';
import type { RampJoin } from './ramps';
import { chainRoadPolylines, type RoadSegment, type StreetChain } from './roadHelpers';

/** Whole streets for the cars to follow, so they don't fade at every piece. A
 * City Gen 2.0 road is paved at its own width piece by piece, so its cars go by
 * the width under them. An older street is paved at one width from end to end. */
export function trafficStreets(roads: RoadSegment[], allRoads: RoadSegment[], landings: { x: number; z: number }[]) {
  const atLanding = landingStreets(allRoads, landings);
  return chainRoadPolylines(roads, .5, r => !!r.joined || !!atLanding?.(r));
}

/** The way of the cars on a ramp: 1 down it and -1 up, and the outer lane of its road next to where it leaves, from where they come or where they go. */
export function rampTraffic({ road, tip, along, off }: RampJoin) {
  const lanes = parseOverpassPoints(road.points)[0]?.look?.lanes ?? 2, inward = (road.width / 2 - laneCenter(road.width, lanes, 2)) * (off ? -1 : 1);
  const lane = (back: number) => ({ x: tip.x - along.x * back - along.z * inward, z: tip.z - along.z * back + along.x * inward });
  return { way: off ? 1 : -1, lane: [lane(RAMP_TAPER), lane(0)] };
}

/** The marked lanes of an overpass, and how much of its walls stands at each point of the way over it. */
export interface MarkedLanes { lanes: number; walls: number[] }

/** How far a car keeps from the center line. `along` runs from 0 to 1 between
 * two points of the street, and the three lanes are 0, 1 and 2. On an overpass it
 * moves over into the middle of a marked lane as the walls come up. */
export function laneOffset({ width, widths, marked }: Pick<StreetChain, 'width' | 'widths'> & { marked?: MarkedLanes }, piece: number, along: number, lane: number) {
  const between = (list: number[]) => list[piece] + (list[piece + 1] - list[piece]) * along;
  const here = widths ? between(widths) : width, free = (.15 + lane * .12) * here;
  return marked ? free + (laneCenter(here, marked.lanes, lane) - free) * between(marked.walls) : free;
}
