import { landingStreets } from './junctions';
import { laneCenter } from './overpassLook';
import { chainRoadPolylines, type RoadSegment, type StreetChain } from './roadHelpers';

/** Whole streets for the cars to follow, so they don't fade at every piece. A
 * City Gen 2.0 road is paved at its own width piece by piece, so its cars go by
 * the width under them. An older street is paved at one width from end to end. */
export function trafficStreets(roads: RoadSegment[], allRoads: RoadSegment[], landings: { x: number; z: number }[]) {
  const atLanding = landingStreets(allRoads, landings);
  return chainRoadPolylines(roads, .5, r => !!r.joined || !!atLanding?.(r));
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
