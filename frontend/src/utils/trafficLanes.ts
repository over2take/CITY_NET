import { landingStreets } from './junctions';
import { chainRoadPolylines, type RoadSegment, type StreetChain } from './roadHelpers';

/** Whole streets for the cars to follow, so they don't fade at every piece. A
 * City Gen 2.0 road is paved at its own width piece by piece, so its cars go by
 * the width under them. An older street is paved at one width from end to end. */
export function trafficStreets(roads: RoadSegment[], allRoads: RoadSegment[], landings: { x: number; z: number }[]) {
  const atLanding = landingStreets(allRoads, landings);
  return chainRoadPolylines(roads, .5, r => !!r.joined || !!atLanding?.(r));
}

/** How far a car keeps from the center line. `along` runs from 0 to 1 between
 * two points of the street, and the three lanes are 0, 1 and 2. */
export function laneOffset({ width, widths }: Pick<StreetChain, 'width' | 'widths'>, piece: number, along: number, lane: number) {
  const here = widths ? widths[piece] + (widths[piece + 1] - widths[piece]) * along : width;
  return (.15 + lane * .12) * here;
}
