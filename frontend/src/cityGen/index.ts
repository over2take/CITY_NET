import { SIDEWALK_WIDTH, streetSurfaces } from '../utils/junctions';
import { garageNeighbors } from './v2/parking/garageNeighbors';
import { overlapsReservation, reserveGarages } from './v2/parking/garageReservations';
import { resolveDetails, type ParkingPreset } from './v2/details/detailSettings';
import { placementReport } from './v2/details/placementReport';
import { planAlleyDetails } from './v2/blocks/alleyDetails';
import { buildingModels } from './v2/buildings/modelSelection';
import { libraryModels } from './buildingSelection';
import { placeCampusLayouts, type CampusLayout } from './v2/sites/campusLayouts';
import { courtModels } from './v2/sites/openCourts';
import type { OpenCourt } from './types';
import { placeArchitecture, type ArchitectureSite } from './v2/buildings/architecturePlacement';
import { campusInfill } from './v2/sites/campusInfill';
import { courtDetails } from './v2/sites/courts';
import { standaloneGarage } from './v2/parking/garageCatalog';
import { planParking } from './v2/parking/parkingPlanner';
import { laneBounds, streetModels } from './v2/blocks/streetRows';
import { addAlleys } from './v2/blocks/alleys';
import { civicPool } from './v2/buildings/civic';
import { industrialPool } from './v2/buildings/industrial';
import { commercialPool } from './v2/buildings/commercial';
import { residentialPool } from './v2/buildings/residential';
import { corporatePool } from './v2/buildings/towerSelection';
import { ORIGINAL_CORPORATE_COUNT } from './corporatePool';
import { alignFrontages } from './v2/blocks/alignFrontages';
import { envelope, polygonEdges } from './frontage';
import { BOULEVARD_WIDTH, highwayDecks, joinRaised, metropolisBridges, metropolisFacing, metropolisFlyover, metropolisFronts, metropolisJunctions, metropolisLandings, metropolisLooks, metropolisMarkets, metropolisNeighborhoods, metropolisPlazas, metropolisRaised, metropolisRim, metropolisRoundabouts, metropolisShore, metropolisTurns, metropolisWalks, metropolisWater, metropolisWaterBridges, metropolisWaterside, metropolisOpenSpots, metropolisWithSites, raisedGround, type Raised } from './metropolis';
import { planCampuses, type SiteGroup } from './v2/blocks/plazas';
import { layRoundabouts } from './v2/roads/roundabouts';
import { besideRamps } from './v2/crossings/flyover';
import { planDistricts } from './v2/blocks/districts';
import { emptySites, fillsPlot, siteRng } from './v2/blocks/emptySites';
import { planStreets } from './streetPlan';
import { generateThemedBuildingsForPlot } from '../components/Buildings';
import { LAYOUTS } from './layouts';
import { generateWater } from './waterGen';
import { normalizeBounds } from './bsp';
import { SpatialGrid, createIsBlocked, footprintOnRoad, clampBuildingsUnderDecks } from './collision';
import {
  createSectorLayout,
  normalizedDistance,
  heightScaleFor,
  lotCoverageFor,
  parkProbability,
  assignZoneType,
  ZONE, zonePrefixFor,
  clampPlotAspect,
} from './zoning';
import { generatePark } from './parks';
import { shouldPlaceLandmark, generateLandmark } from './landmarks';
import { generateMonument } from './monuments';
import { pointInPolygon, parseWaterBodies, pointInWater, footprintInWater } from './water';
import type { Polygon } from './water';
import { RING_WIDTH, type Roundabout } from './roundabouts';
import type {
  Block,
  Bounds,
  GenerateCityContext,
  GenerateCityOptions,
  GenerateCityResult,
  RawBuilding,
  Rng,
} from './types';

export * from './types';
export * from './streetPlan';
export { splitCity, normalizeBounds, maxSplitDepthFor, roadWidthForDepth } from './bsp';
export { SpatialGrid, createIsBlocked, footprintOnRoad, clampBuildingsUnderDecks, DECK_CLEARANCE, MIN_UNDER_DECK_HEIGHT } from './collision';
export * from './zoning';
export { generatePark } from './parks';
export { shouldPlaceLandmark, generateLandmark } from './landmarks';
export * from './monuments';
export * from './water';
export * from './layouts';
export * from './rng';
export * from './region';
export * from './waterGen';
export {
  findBridges, MAX_BRIDGE_SPAN, BRIDGE_RAMP_LENGTH,
  BRIDGE_HEIGHTS, MIN_RAMP_RUN, MAX_RAMP_RUN,
} from './bridges';
export { generateShorelineRoads, snapRoadEndsToShoreline, SHORE_OFFSET } from './shoreline';
export * from './roundabouts';

/** Margin trimmed off every block so buildings don't butt against the road. */
const PLOT_PADDING = 10;

/** Plots smaller than this after padding are left empty. */
const MIN_PLOT_SIZE = 8;

/** Fraction of a roundabout's inner disc actually built on, leaving a verge. */
const ISLAND_COVERAGE = 0.8;

/** Islands smaller than this are left as bare pavement; nothing reads at that size. */
const MIN_ISLAND_SPAN = 4;

/** A monument needs room to look deliberate; below this the island gets trees. */
const MIN_MONUMENT_SPAN = 12;

/** How often an island large enough for one gets a monument rather than trees. */
const ISLAND_MONUMENT_CHANCE = 0.45;

/** Injectable collaborators, overridden in tests. */
export interface GenerateCityDeps {
  parkingPreset?: ParkingPreset;
  fillPlot: typeof generateThemedBuildingsForPlot;
}

const DEFAULT_DEPS: GenerateCityDeps = {
  fillPlot: generateThemedBuildingsForPlot,
};

/**
 * Generate a city district into the selected area.
 *
 * Pipeline: split the area into blocks and roads, seed a collision grid
 * from what already exists, then walk each block and fill it with a park, a
 * landmark, or ordinary themed buildings depending on its zone.
 *
 * Pure — the caller is responsible for persisting the result and for grouping
 * children (`parent_name` set) under their roots once ids exist.
 */
export function generateCity(
  bounds: Bounds,
  options: GenerateCityOptions,
  context: GenerateCityContext,
  rng: Rng = Math.random,
  deps: GenerateCityDeps = DEFAULT_DEPS,
): GenerateCityResult {
  const step = citySteps(bounds, options, context, rng, deps, Infinity).next();
  if (!step.done) throw new Error('Unexpected pause in synchronous city generation');
  return step.value;
}

function yieldToBrowser(): Promise<void> {
  const scheduler = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  return scheduler?.yield?.() ?? new Promise(resolve => setTimeout(resolve, 0));
}

/** Pause only between complete plots. One iterator owns the grid, pools and RNG throughout. */
export async function generateCityChunked(
  bounds: Bounds,
  options: GenerateCityOptions,
  context: GenerateCityContext,
  rng: Rng,
  { chunkSize = 256, budgetMs = 12, pause = yieldToBrowser, minBlocks }: {
    chunkSize?: number;
    budgetMs?: number;
    pause?: () => Promise<void>;
    minBlocks?: number;
  } = {},
): Promise<GenerateCityResult> {
  const steps = citySteps(bounds, options, context, rng, DEFAULT_DEPS, minBlocks);
  let deadline = performance.now() + budgetMs;
  let count = 0;
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
    if (++count >= chunkSize || performance.now() >= deadline) {
      await pause();
      count = 0;
      deadline = performance.now() + budgetMs;
    }
  }
}

function* citySteps(
  bounds: Bounds,
  options: GenerateCityOptions,
  context: GenerateCityContext,
  rng: Rng,
  deps: GenerateCityDeps,
  minBlocks: number | undefined,
): Generator<void, GenerateCityResult> {
  const { sectionType, excludeRoads, layout = 'BSP', water: waterType = 'NONE', parkPonds = false } = options;
  // Fewer than three points cannot enclose an area. Treating a degenerate boundary as
  // absent falls back to the plain bounds, rather than generating nothing at all and
  // looking like a broken button.
  const drawn =
    options.boundary && options.boundary.points.length >= 3 ? options.boundary : undefined;
  const { width, depth, centerX, centerZ } = normalizeBounds(bounds);
  const maxRadius = Math.max(1, Math.max(width, depth) / 2);
  // Water is generated *before* the split, because the split is already water-aware:
  // the grid then stops at the banks of its own accord and bridges get sited. Doing it
  // afterwards would mean cutting finished roads.
  const generatedWater = generateWater(waterType, bounds, rng);
  const localWater = parseWaterBodies(context.waterBodies ?? []);
  const cityWater = layout === 'METROPOLIS' ? metropolisWater(localWater, generatedWater, bounds, drawn) : undefined;
  const boundary = cityWater?.area ?? drawn;
  const water = cityWater?.water ?? [...localWater, ...generatedWater];
  const closed = cityWater?.closed ?? water;

  // Sector angles are drawn before anything else so the district layout is
  // stable regardless of how many blocks the split produces.
  const sectors = createSectorLayout(rng);

  const mixedCity = layout === 'METROPOLIS' && sectionType === 'MIXED';
  const active = resolveDetails(options, deps.parkingPreset);
  const groups: SiteGroup[] = [];
  // An area too small for a street along its edge only has the others cut off there.
  const joined = layout === 'METROPOLIS' && (!drawn || !!cityWater?.area);
  const leaning = joined && !!options.neighborhoods && !!cityWater;
  const raises = joined && !leaning && !!options.overpasses;
  /** What the blocks stand back for. */
  let planned: Raised = {};
  const streetLayout = leaning ? metropolisNeighborhoods(options.neighborhoods!, SIDEWALK_WIDTH, context, cityWater, options.overpassDensity) : active.enabled || raises
    ? metropolisWithSites(active.enabled ? groups : undefined, raises
      ? wide => planned = metropolisRaised([...wide, ...cityWater?.waterfront ?? []], SIDEWALK_WIDTH, context, bounds, cityWater) : undefined, SIDEWALK_WIDTH)
    : LAYOUTS[layout];
  const { blocks, roads: originalStreets, overpasses: plannedSpans, roundabouts: overlaid } = planStreets({
    fitJunctions: layout === 'METROPOLIS'
      ? metropolisJunctions(SIDEWALK_WIDTH, water, context, options.overpassDensity, boundary, closed, leaning) : undefined,
    bounds, deferBridges: layout === 'METROPOLIS', layout: streetLayout ?? LAYOUTS.BSP, existingRoads: context.roads,
    water: closed, waterfront: cityWater?.waterfront, boundary, excludeRoads, overpassDensity: options.overpassDensity,
    // METROPOLIS plans its own, once its streets are final.
    roundabouts: layout === 'METROPOLIS' ? 'off' : options.roundabouts,
  }, rng);

  // Retain the continuous road footprint for district access and placement.
  // Only the emitted pavement is split at the two ramp feet.
  // Once more, on the streets as they are now: in a drawn area the boulevard ends at the street along the edge.
  const raised = planned.highway ? metropolisRaised(originalStreets, SIDEWALK_WIDTH, context, bounds, cityWater, planned.ramps) : raises ? { flyover: metropolisFlyover(originalStreets, context, bounds) } : {};
  const { highway, flyover }: Raised = raised;
  const ground = raisedGround(originalStreets, raised);
  const routes = layout === 'METROPOLIS' && !excludeRoads
    ? metropolisWaterBridges(originalStreets, water, SIDEWALK_WIDTH, context, options.overpassDensity, boundary, bounds, raised)
    : [];
  const connections = joined
    ? metropolisTurns(originalStreets, SIDEWALK_WIDTH, closed, context, routes, bounds, raised, streetSurfaces, blocks, cityWater?.firm, leaning) : undefined;
  const plannedStreets = connections ? [...connections.streets, ...ground] : originalStreets;
  const bridges = routes.length ? metropolisLandings(routes, plannedStreets, water, SIDEWALK_WIDTH, context) : [];
  const surface = connections?.pavement ?? plannedStreets;
  const rings = layout === 'METROPOLIS'
    ? metropolisRoundabouts(surface, options.roundabouts, SIDEWALK_WIDTH, water, context, bridges, bounds, raised, boundary) : [];
  const roundabouts: Roundabout[] = rings.length ? rings : overlaid;
  // Nothing but its own monument or trees belongs on an island.
  const roadsWithRoundabouts = layRoundabouts(plannedStreets, rings, true);
  const reservedSpans = [...flyover ? [flyover.deck] : [], ...plannedSpans, ...bridges.map(b => b.deck)];
  const grid = new SpatialGrid(context.locations);
  // Test against the roads that will actually exist. Consolidation snaps
  // endpoints onto existing roads and onto each other, so the pre-consolidation
  // seams are not where the pavement ends up — checking those instead lets
  // buildings land on roads that moved underneath them.
  const roadsToCheck = [...context.roads, ...roadsWithRoundabouts];
  // Value lots against the original frontages. Local cuts must not reroll the district.
  const districtRoads = connections ? [...context.roads, ...connections.districtRoads, ...ground] : roadsToCheck;
  const districts = mixedCity
    ? planDistricts({ bounds, blocks, roads: excludeRoads ? [] : districtRoads, water, sectors })
    : undefined;
  // Keep plot proposals in the original seed order. tagPlot validates each
  // complete proposal against the actual turns before accepting it.
  const proposalRoads = roadsWithRoundabouts === originalStreets ? roadsToCheck : [...context.roads, ...layRoundabouts(originalStreets, rings, true)];
  const isBlocked = createIsBlocked(grid, [...proposalRoads, ...cityWater ? metropolisRim(cityWater) : []], !excludeRoads, water, boundary);

  let buildings: RawBuilding[] = [];
  const architectureSites = new Map<string, ArchitectureSite>();
  // Ponds are collected separately from `water`: that array is what the split, the
  // shoreline roads and bridge siting were built from, and all of those have already
  // run by the time a park exists. Adding to it here would be a lie about what shaped
  // the city. They join the generated water only in the result, to be persisted.
  const pondPolys: Polygon[] = [];

  // A low bridge ramp can remove a tower in the final clearance pass.
  // Test against the same longest dimension used by the deck clearance pass.
  const decks = groups.length ? reservedSpans.flatMap(({ points, width }) =>
    points.slice(1).map((p, i) => ({
      x1: points[i].x, z1: points[i].z, x2: p.x, z2: p.z, width,
    }))) : [];
  // A campus layout needs a street on all four sides, and a block beside an overpass has lost one to its ramps.
  const open = flyover && active.campuses.length ? groups.filter(({ site }) => !besideRamps(flyover, site)) : groups;
  const campuses = districts && groups.length ? planCampuses({
    groups: open, districts, roads: roadsWithRoundabouts,
    isBlocked: (x, z, w, d, margin) => isBlocked(x, z, w, d, margin) ||
      footprintOnRoad(decks, x, z, Math.max(w, d), Math.max(w, d)),
    obstructed: createIsBlocked(grid, [], false, water, boundary), limit: 4,
  }) : [];
  const reserved = new Set<number>();
  const towers = new Map<number, Block>();
  const plazas = campuses.map(({ group, anchor, tower, plaza }) => {
    for (let i = group.first; i < group.end; i++) if (i !== anchor) reserved.add(i);
    towers.set(anchor, tower);
    grid.add({ x: plaza.x, z: plaza.z, width: plaza.w, depth: plaza.d });
    return plaza;
  });

  const streets = excludeRoads ? [] : roadsToCheck;
  const garagePlans = districts && active.garages ? reserveGarages({
    area: width * depth, groups, districts, streets, decks, water, boundary,
    existing: context.locations, reserved: campuses.map(c => c.group.site),
  }, active) : [];
  const garageSpace = garagePlans.map(p => p.reservation);
  const protectedSites = [...plazas, ...garageSpace];
  const selectCivic = mixedCity ? civicPool() : undefined;
  const selectIndustry = mixedCity ? industrialPool(streets, water) : undefined;
  const selectUrban = mixedCity ? commercialPool(streets, residentialPool(streets)) : undefined;
  const selectTower = mixedCity ? corporatePool() : undefined;
  const cityRng = rng;
  const fillPlot = (original: Block, index: number, rng: Rng = cityRng) => {
    if (reserved.has(index)) return;
    const tower = towers.get(index);
    const block = tower ?? original;
    const plotId = `gen_${index}`;
    const startIndex = buildings.length;

    // A lot arrives with its footprint already decided by the layout; a block gets the
    // road margin trimmed off it here. See `Block.lot`.
    let bw = tower || block.lot ? block.w : block.w - PLOT_PADDING;
    let bd = tower || block.lot ? block.d : block.d - PLOT_PADDING;
    if (bw < MIN_PLOT_SIZE || bd < MIN_PLOT_SIZE) return;

    // A plot centred in water is open water — skip it outright. Plots that
    // merely touch a shoreline still build, on their dry side: isBlocked
    // rejects the individual footprints that would sit in the water.
    if (water.length > 0 && pointInWater(water, block.x, block.z)) return;

    /**
     * Stamp the plot id and a fallback name onto everything just emitted,
     * unless the plot turned out to be badly sited.
     *
     * The themed generators place most of a structure relative to a cleared
     * root without re-testing each piece, so a root sited legally can still
     * throw a wing, a rooftop tank or a landmark buttress out over water or
     * across a road. Every piece is therefore re-checked once the plot is
     * finished, and the whole plot is rolled back if any of them landed badly
     * — an empty lot reads as deliberate, half a building does not.
     *
     * Returns whether the plot was kept, so a caller that produced something other
     * than buildings — a park pond — can discard that too when the plot is rolled back.
     */
    const tagPlot = (fallbackName: string): boolean => {
      // Draw each proposal in its usual seed order, even on reserved lots.
      // Reject it here before committing the group or any park pond.
      if (overlapsReservation(original, garageSpace)) {
        buildings.length = startIndex;
        return false;
      }
      for (let i = startIndex; i < buildings.length; i++) {
        const b = buildings[i];
        const wet = water.length > 0 && footprintInWater(water, b.x, b.z, b.width, b.depth);
        const paved = !excludeRoads && footprintOnRoad(roadsToCheck, b.x, b.z, b.width, b.depth);
        const inPlaza = plazas.some(p => Math.abs(p.x - b.x) * 2 < p.w + b.width &&
          Math.abs(p.z - b.z) * 2 < p.d + b.depth);
        if (wet || paved || inPlaza || overlapsReservation(b, garageSpace)) {
          buildings.length = startIndex;
          return false;
        }
      }
      for (let i = startIndex; i < buildings.length; i++) {
        buildings[i].temp_block_id = plotId;
        if (!buildings[i].name) buildings[i].name = fallbackName;
      }
      return true;
    };

    const normDist = normalizedDistance(block.x, block.z, centerX, centerZ, maxRadius);

    // Parks claim the plot outright — no buildings share it.
    if (!tower && rng() < parkProbability(normDist)) {
      const ponds = generatePark(block, bw, bd, buildings, isBlocked, rng, parkPonds);
      if (tagPlot('PARK')) pondPolys.push(...ponds);
      return;
    }

    const district = districts?.[index];
    const zoneTypeVal = district?.zone ?? assignZoneType(
      block.x, block.z, centerX, centerZ, normDist, sectionType, sectors, rng
    );
    const zonePrefix = zonePrefixFor(zoneTypeVal);
    // A lot skips both: its narrow frontage is deliberate, and squaring it up or
    // setting it back would pull a terrace apart into detached sheds. Both rules are
    // about fitting one structure sensibly onto a whole city block.
    if (!tower && !block.lot) {
      ({ bw, bd } = clampPlotAspect(bw, bd, zoneTypeVal));
      // Setback: corporate plots leave forecourts, slums and markets build to the lot
      // line. Applied after the aspect clamp so it shrinks the plot actually used.
      const coverage = lotCoverageFor(zoneTypeVal);
      bw *= coverage;
      bd *= coverage;
    }

    if (!tower && shouldPlaceLandmark(block, bw, bd, zoneTypeVal, isBlocked, rng)) {
      generateLandmark(block, bw, bd, buildings, grid, rng, selectCivic);
      tagPlot(zonePrefix);
      return;
    }

    const beforeFill = buildings.length;
    // The two undefineds are overrideH and styleOverride, which only the editor
    // preview uses. rng is what makes a seed reproduce the buildings and not merely
    // the street layout.
    deps.fillPlot(
      block.x, block.z, bw, bd, zoneTypeVal,
      isBlocked, grid.key, grid.cells, buildings, context.locations, plotId,
      undefined, undefined, rng,
      district && selectTower ? selectTower({ value: district.value, campus: !!tower }) : undefined,
      district && selectUrban ? selectUrban(district.value) : undefined,
      selectIndustry
    );
    // Zone already steps down with distance, but only in bands — the skyline came out
    // as flat plateaus with hard seams. Scaling within the zone softens those into a
    // continuous taper. Landmarks are left alone; a hero building is sized on purpose.
    //
    // `y` scales with `height`. A plot is often several stacked parts, and a part
    // sitting on another has its `y` set to that one's height — scaling heights alone
    // left every upper storey hanging in the air above a shortened base.
    const heightScale = heightScaleFor(district ? 1 - district.value : normDist);
    for (let i = beforeFill; i < buildings.length; i++) {
      buildings[i].height *= heightScale;
      buildings[i].y *= heightScale;
    }
    if (tagPlot(zonePrefix) && district && groups.length && buildings.length > beforeFill) {
      architectureSites.set(plotId, {
        x: block.x, z: block.z, w: bw, d: bd, zone: district.zone,
        campus: !!tower, value: district.value, heightScale,
      });
    }
  };
  // Water collision checks made yielding worthwhile sooner in the seeded benchmarks.
  // Small plans use the original loop, without per-plot timers or iterator steps.
  if (blocks.length < (minBlocks ?? (water.length ? 1536 : 2048))) {
    blocks.forEach((block, index) => fillPlot(block, index));
  } else {
    for (let index = 0; index < blocks.length; index++) {
      fillPlot(blocks[index], index);
      yield;
    }
  }

  // Dress each island. An empty disc reads as a hole in the road network rather than a
  // roundabout, so every one gets something: a monument where there is room for one,
  // trees otherwise. Done after the blocks so the islands are laid over a finished city
  // — they sit where roads were cut away, which no block ever claimed.
  const onIsland = rings.length ? createIsBlocked(grid, layRoundabouts(plannedStreets, rings), true, water, boundary) : isBlocked;
  roundabouts.forEach((r, i) => {
    const span = Math.max(0, (r.radius - (r.width ?? RING_WIDTH)) * 2 * ISLAND_COVERAGE);
    if (span < MIN_ISLAND_SPAN) return;
    const island: Block = { x: r.x, z: r.z, w: span, d: span };
    const plotId = `gen_circus_${i}`;
    const startIndex = buildings.length;

    // Drawn unconditionally so the sequence does not depend on how large the island is.
    const wantsMonument = rng() < ISLAND_MONUMENT_CHANCE;
    const monument = wantsMonument && span >= MIN_MONUMENT_SPAN;
    if (monument) {
      // Not generateLandmark: those are 150-to-220-unit hero buildings sized to anchor
      // a skyline, and one on a traffic island is a tower growing out of a roundabout.
      // A monument is sized against the island instead.
      generateMonument(island, span, buildings, rng, selectCivic);
    } else {
      generatePark(island, span, span, buildings, onIsland, rng, false);
    }

    // Named as what they are, from the vocabulary that already exists. A new name would
    // have to be added to ZONE_TYPE_NAMES in two files — the frontend and the backend
    // keep separate copies — and anything missing from that set is treated as authored
    // by the GM: rendered in the "has data" purple, and *kept by a region purge*, so
    // every regenerate would leave its old islands behind and stack new ones on them.
    for (let k = startIndex; k < buildings.length; k++) {
      buildings[k].temp_block_id = plotId;
      if (!buildings[k].name) buildings[k].name = monument ? 'LANDMARK' : 'PARK';
    }
  });

  // What was meant to stand whole and doesn't is built up in lots, last, so nothing around it changes. A small building
  // that came instead stays, with the lots around it. A campus's tower has its plaza.
  const plots = new Map<string | undefined, RawBuilding[]>();
  for (const b of buildings) {
    const parts = plots.get(b.temp_block_id);
    if (parts) parts.push(b); else plots.set(b.temp_block_id, [b]);
  }
  const stands = (i: number) => { const parts = plots.get('gen_' + i) ?? []; return towers.has(i) ? parts.length > 0 : fillsPlot(parts, blocks[i]); };
  const empty = emptySites(groups, blocks, stands, reserved)
    .filter(({ group }) => !garageSpace.some(g => overlapsReservation(group.site, [g])));
  if (empty.length) {
    const left = new Set(empty.map(e => e.group));
    for (let i = campuses.length - 1; i >= 0; i--) if (left.has(campuses[i].group)) {
      campuses.splice(i, 1);
      plazas.splice(i, 1);
    }
    for (const { group, from, lots } of empty) {
      const first = blocks.length, own = siteRng(group.site, 'fill');
      for (const lot of lots) {
        if (boundary && !pointInPolygon(boundary, lot.x, lot.z)) continue;
        if (districts) districts.push(districts[from]);
        blocks.push(lot);
        fillPlot(lot, blocks.length - 1, own);
      }
      groups.splice(groups.indexOf(group), 1);
      groups.push({ ...group, first, end: blocks.length });
    }
  }

  if (architectureSites.size) buildings = placeArchitecture({
    sites: architectureSites, buildings, existing: context.locations, streets, decks,
    plazas: protectedSites, water: [...water, ...pondPolys], boundary,
  });

  if (groups.length) alignFrontages({
    groups, blocks, buildings, towers, streets: highway ? [highway.strip] : roadsWithRoundabouts.filter(r => r.width === BOULEVARD_WIDTH),
    roads: roadsToCheck, decks, plazas: protectedSites, existing: context.locations, water: [...water, ...pondPolys], boundary,
  });

  const customModels = groups.length || options.includeReport ? libraryModels(context.library ?? [], options.modelRoles ?? {}) : [];
  const openCourts: OpenCourt[] = [];
  const choices = active.courts;
  const fronts = metropolisFacing(context.roads, roadsWithRoundabouts, raised);
  const alleys = (active.alleys || choices.length) && groups.length && districts ? addAlleys({
    rowModels: streetModels(customModels),
    alleysEnabled: active.alleys,
    courts: choices.length ? { choices, placed: openCourts, models: courtModels(customModels) } : undefined,
    urbanPlots: new Set([...architectureSites].filter(([, site]) => site.zone === ZONE.URBAN && !site.campus).map(([id]) => id)),
    groups, blocks, buildings, values: districts.map(d => d.value), roads: fronts, decks,
    existing: context.locations, water: [...water, ...pondPolys], boundary, plazas: protectedSites,
  }) : [];

  const reservedSites = openCourts.flatMap(court => [court.site, court.passage]);
  const campusLayouts: CampusLayout[] = [];
  const classic = [...campuses];
  if (active.campuses.length && campuses.length) {
    const result = placeCampusLayouts({
      models: [...buildingModels(deps.fillPlot, ORIGINAL_CORPORATE_COUNT), ...customModels],
      campuses, choices: active.campuses, buildings, existing: context.locations, roads: excludeRoads ? () => [] : fronts, decks,
      water: [...water, ...pondPolys], boundary, level: active.courtDetail,
    });
    buildings = result.buildings;
    for (const layout of result.placed) {
      const i = classic.findIndex(c => c.anchor === layout.anchor);
      classic.splice(i, 1);
      plazas.splice(i, 1);
      campusLayouts.push(layout);
      reservedSites.push(layout.site, layout.passage);
    }
  }
  // Keep approach reservations stable during seeded placement. Only surviving
  // crossings can lower buildings or be emitted to the map.
  const overpasses = layout === 'METROPOLIS'
    ? metropolisBridges(reservedSpans, roadsWithRoundabouts, raised) : reservedSpans;
  // Placement ignores overpasses so the ground beneath stays buildable; nothing there
  // stops a tower rising through a deck, so anything under one is capped just below it.
  // Applies to water bridges too, which pierce buildings for the same reason.
  // Not to a highway: nothing is under one, and the towers beside it stay as tall as they are.
  const placed = clampBuildingsUnderDecks(buildings, overpasses.filter(o => !highwayDecks(raised).includes(o)));
  // Alley sites already exclude decks. Append only after deck grouping so
  // the optional details cannot change the order or height of any building.
  let strips: RawBuilding[] = [];
  let parkingAreas: GenerateCityResult['parkingAreas'];
  if (active.parking) {
    const parks = new Set(placed.filter(p => p.name === 'PARK').map(p => p.temp_block_id));
    const parkSites = blocks.filter((_, i) => parks.has('gen_' + i));
    if (garagePlans.length) {
      const neighbors = garageNeighbors(garagePlans, streetModels(customModels), {
        streets, decks, existing: context.locations, buildings: placed,
        reserved: [...plazas, ...reservedSites, ...parkSites, ...alleys.map(laneBounds)],
        water: [...water, ...pondPolys], boundary,
      });
      placed.push(...neighbors.parts);
      reservedSites.push(...neighbors.approaches);
    }
    const plan = planParking({
      alleys, preplanned: garagePlans,
      sites: groups.map(g => g.site), streets, decks, existing: context.locations, buildings: placed,
      reserved: [...plazas, ...reservedSites, ...parkSites],
      water: [...water, ...pondPolys], boundary,
    }, active);
    strips = plan.strips;
    parkingAreas = plan.counts;
    plan.garages.forEach((garage, i) => {
      reservedSites.push(garage.reservation);
      placed.push(...standaloneGarage(garage, i));
    });
    for (const detail of strips) placed.push(detail);
    for (const detail of plan.lots) placed.push(detail);
  }
  const level = active.courtDetail;
  const limit = active.infill;
  if ((level > 0 || limit > 0) && classic.length) {
    const occupied = new SpatialGrid(context.locations.map(envelope));
    for (const p of placed) occupied.add(envelope(p));
    const wet = [...water, ...pondPolys];
    const obstacles = [...decks, ...polygonEdges(wet, boundary)];
    const blocked = createIsBlocked(occupied, [...streets, ...obstacles], true, wet, boundary);
    const ids = new Set(placed.map(p => p.temp_block_id));
    for (const { anchor, tower, plaza } of classic) {
      if (!ids.has('gen_' + anchor)) continue;
      const side = Math.sign(plaza.x - tower.x);
      const details = courtDetails(plaza, side, 'gen_court_' + anchor, level, blocked);
      for (const p of details) {
        occupied.add(envelope(p));
        placed.push(p);
      }
    }
    if (limit > 0) {
      const reserve = (b: Block) => occupied.add({ x: b.x, z: b.z, width: b.w, depth: b.d });
      for (const b of [...plazas, ...reservedSites, ...alleys.map(laneBounds)]) reserve(b);
      const clearOfStructures = createIsBlocked(occupied, obstacles, true, wet, boundary);
      for (const { group, anchor } of classic) {
        if (!ids.has('gen_' + anchor)) continue;
        placed.push(...campusInfill({
          site: group.site, id: 'gen_annex_' + anchor, limit, streets, blocked: clearOfStructures, reserve,
        }));
      }
    }
  }
  const service = alleys.length && active.alleyDetails ? planAlleyDetails({
    lanes: alleys, buildings: placed, existing: context.locations,
    reserved: [...plazas, ...reservedSites], streets: [...streets, ...decks],
    water: [...water, ...pondPolys], boundary,
  }, active.alleyDetails) : undefined;
  if (service) for (const part of service.parts) placed.push(part);
  const pavement = layRoundabouts(surface, rings);
  const landings = bridges.filter(b => overpasses.includes(b.deck)).flatMap(b => b.links);
  const grounded = joinRaised(pavement, raised), paved = [...grounded, ...landings];
  // The shore gives way to the final streets. Everything was placed clear of the original.
  const shores = cityWater ? metropolisShore(cityWater, grounded, SIDEWALK_WIDTH, bounds, landings) : generatedWater;
  const walks = layout === 'METROPOLIS' && !excludeRoads && paved.length ? metropolisWalks(paved, context.roads, SIDEWALK_WIDTH, bounds) : undefined;
  const standing = walks ? metropolisFronts(placed, walks) : placed;
  const spans = layout === 'METROPOLIS' ? metropolisLooks(overpasses, {
    streets: [...context.roads, ...paved], buildings: [...context.locations, ...standing], water: [...localWater, ...shores],
  }, SIDEWALK_WIDTH) : overpasses;
  // Last of all, in what is left between a highway and its ramps, so they change nothing else.
  const markets = metropolisMarkets(raised, SIDEWALK_WIDTH, {
    streets: [...context.roads, ...paved], decks: spans, buildings: [...context.locations, ...standing],
    reserved: [...plazas, ...reservedSites, ...alleys.map(laneBounds)], water: [...localWater, ...shores, ...pondPolys], boundary,
  });
  // On the blocks by the water and those still empty, when all else is where it stays.
  const around = {
    buildings: [...context.locations, ...standing, ...markets.flat()] as RawBuilding[],
    reserved: [...plazas, ...reservedSites, ...alleys.map(laneBounds)], water: [...localWater, ...shores, ...pondPolys],
  };
  const banks = mixedCity && walks ? metropolisWaterside(walks, bounds, spans, around).flatMap(s => s.parts) : [];
  const squares = mixedCity && walks ? metropolisPlazas(walks, bounds, spans, { ...around, buildings: [...around.buildings, ...banks], boundary }) : [];
  const parkLots = new Set(standing.filter(b => b.name === 'PARK').map(b => b.temp_block_id));
  const fills = mixedCity && walks ? metropolisOpenSpots(walks, bounds, spans, active.openSpots, {
    ...around, buildings: [...around.buildings, ...banks, ...squares.flat()], parks: blocks.filter((_, i) => parkLots.has('gen_' + i)),
  }) : [];
  const result: GenerateCityResult = {
    blocks,
    ...(service ? { alleyCounts: service.counts } : {}),
    ...(campusLayouts.length ? { campusLayouts } : {}),
    ...(openCourts.length ? { openCourts } : {}),
    ...(parkingAreas ? { parkingAreas } : {}),
    ...(alleys.length ? { alleys: service?.lanes ?? alleys } : {}),
    ...(plazas.length ? { plazas } : {}),
    // The saved mark that tells the map which roads are 2.0's.
    roads: layout === 'METROPOLIS' ? paved.map(r => ({ ...r, joined: 1 })) : paved,
    buildings: markets.length || banks.length || squares.length || fills.length ? [...standing, ...markets.flat(), ...banks, ...squares.flat(), ...fills.flatMap(f => f.parts)] : standing,
    overpasses: spans,
    waterBodies: [...shores, ...pondPolys],
  };
  if (options.includeReport && active.enabled) {
    result.report = placementReport(result, active, strips, service?.sites,
      customModels.filter(model => active.usesRole(model.role)).length,
      Object.values(options.modelRoles ?? {}).some(active.usesRole),
      raises ? raised : undefined, markets);
  }
  return result;
}
