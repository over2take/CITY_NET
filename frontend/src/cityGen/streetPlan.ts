import { consolidateRoads } from '../utils/roadHelpers';
import { findBridges } from './bridges';
import type { LayoutFn } from './layouts';
import { stageRng } from './rng';
import { applyRoundabouts, siteRoundabouts, type Roundabout } from './roundabouts';
import { generateShorelineRoads, snapRoadEndsToShoreline } from './shoreline';
import type { Bounds, GenerateCityOptions, GenerateCityResult, Rng, RoadSegment } from './types';
import { clipSegmentToBoundary, type Polygon } from './water';

const ROAD_CONSOLIDATION_RADIUS = 3;

export interface StreetPlanInput extends Pick<GenerateCityOptions,
  'boundary' | 'excludeRoads' | 'overpassDensity' | 'roundabouts'> {
  bounds: Bounds;
  layout: LayoutFn;
  /** A preset can plan its own crossings once junctions are final. */
  deferBridges?: boolean;
  /** A preset can join its streets to the roads along the water its own way. */
  fitJunctions?: (roads: RoadSegment[], bank: RoadSegment[]) => RoadSegment[];
  existingRoads: RoadSegment[];
  water: Polygon[];
  /** The roads along the water, from a preset that lays its own. */
  waterfront?: RoadSegment[];
}

export interface StreetPlan extends Pick<GenerateCityResult, 'blocks' | 'roads' | 'overpasses'> {
  roundabouts: Roundabout[];
}

/**
 * Plan streets independently of buildings and rendering. New presets can pass a
 * master seed for independent streams. Existing cities pass their running RNG
 * so the next plot receives exactly the same draw as before.
 */
export function planStreets({
  bounds, layout, deferBridges, fitJunctions, existingRoads, water, waterfront, boundary, excludeRoads,
  overpassDensity = 'normal', roundabouts: roundaboutDensity = 'off',
}: StreetPlanInput, random: number | Rng): StreetPlan {
  const stream = (name: string) => typeof random === 'number' ? stageRng(random, name) : random;

  // The split clips its own seams to land, so the grid stops at the shore
  // instead of being laid across the water and cut back afterwards.
  const { blocks, roads: newRoads, overpasses: layoutOverpasses = [] } =
    layout(bounds, excludeRoads, stream('layout'), water, boundary);

  // A road around each water body turns what would be dead ends at the shore
  // into junctions, so the network routes around a lake.
  const shoreRoads = excludeRoads
    ? []
    : (waterfront ?? generateShorelineRoads(water, bounds)).flatMap((seg) =>
        clipSegmentToBoundary(seg, boundary));

  // Approaches stop at the water, which leaves them overshooting the waterfront
  // road that sits back from it. Snapping their ends onto it removes the
  // overshoot and gives the two roads a shared point to be joined at.
  const approaches = fitJunctions?.(newRoads, shoreRoads) ?? snapRoadEndsToShoreline(newRoads, shoreRoads);
  const finalRoads = excludeRoads
    ? []
    : consolidateRoads([...approaches, ...shoreRoads], existingRoads, ROAD_CONSOLIDATION_RADIUS);

  // Pick crossings worth bridging from the road ends left at the water's edge.
  // Draws no randomness on a dry map, so those generate exactly as before.
  // A layout may raise its own arterials — RING elevates its beltways so they do not
  // sterilise the ground beneath. Those join whatever bridges the water needs.
  const overpasses = excludeRoads
    ? []
    : [...layoutOverpasses, ...(deferBridges ? [] : findBridges(finalRoads, water, overpassDensity, stream('bridges')))];

  // Roundabouts come after consolidation, which snaps nearby endpoints together — a
  // ring is many short segments with close endpoints, and running it first would snap
  // the circle into a blob. After bridge siting too, so the shore stubs bridges are
  // paired from are the ones the layout actually left at the water.
  const roundabouts = excludeRoads
    ? []
    : siteRoundabouts(finalRoads, roundaboutDensity, stream('roundabouts'), water, boundary);
  const roadsWithRoundabouts = applyRoundabouts(finalRoads, roundabouts, boundary);

  return { blocks, roads: roadsWithRoundabouts, overpasses, roundabouts };
}
