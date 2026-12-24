import { continuousWidths, distance, gap, pruneExtraArms, segment, withoutStreets } from '../roads/network';
import { retryJunctions, type JunctionFit } from '../roads/retry';
import { stitchStreets, streetClearance } from '../roads/stitching';
import { dropTwins } from '../roads/twins';
import { calmShores, clearBanks, endAt, joinShores, landWithin, outsideOf, waterfront, waterWithin } from '../roads/waterfront';
import { fitShore } from '../roads/shoreline';
import { dryStreets, joinEnds, mergeHooks } from '../roads/deadEnds';
import { planRoundabouts } from '../roads/roundabouts';
import { footprintOnRoad } from '../../collision';
import { overlaps, finishLocalEnds, fitLandingSpurs, fitLandingStreets, fitBankJunctions, fitSurfaceTurns, meetBank } from '../roads/junctions';
import { bridgeAccess, fitBridges, planBridges } from '../crossings/bridge';
import type { OverpassDensity } from '../../types';
import type { Polygon } from '../../water';
import { clearCrossings } from '../crossings/clearance';
import { planLooks } from '../crossings/looks';
import { planFlyover, surfaceTails } from '../crossings/flyover';
import { planCorridor, planLocalStreets } from '../roads/corridor';
import { normalizeBounds } from '../../bsp';
import type { LayoutFn } from '../../layouts';
import type { SiteGroup } from '../blocks/plazas';
import { clearSidewalks } from '../blocks/clearSidewalks';
import { perimeterLots } from '../../lots';
import { LOCAL_STREET_WIDTH, type Bounds, type Block, type GenerateCityContext, type GenerateCityOptions, type OverpassSpec, type RawBuilding, type Rng, type RoadSegment } from '../../types';
import { clipSegmentToBoundary, clipSegmentToLand, pointInPolygon } from '../../water';

export const BOULEVARD_WIDTH = 9;
const AVENUE_WIDTH = 7;
// Keep 20 units of surface road on either side. Compact corridors
// lower the deck instead of steepening the peak grade past 18%.
function approachRun(start: number, end: number, crossing: number) {
  const available = Math.min(crossing - start, end - crossing);
  return available >= 101 ? Math.min(120, available) : 0;
}

export function metropolisJunctions(sidewalk: number, water: Polygon[], existing: GenerateCityContext,
  density?: OverpassDensity, boundary?: Polygon, closed = water) {
  const banks = closed.flatMap(({ points }) => points.map((p, i) => segment(p, points[(i + 1) % points.length], 0)));
  return (streets: RoadSegment[], bank: RoadSegment[]) => {
    if (!bank.length) return streets;
    const roads = meetBank(streets, bank, p => Math.min(...banks.map(r => gap(p, r))));
    const bridges = metropolisWaterBridges([...roads, ...bank], water, sidewalk, existing, density, boundary);
    const mouths = bridges.flatMap(({ links: [a, b] }) => [{ x: a.x1, z: a.z1 }, { x: b.x2, z: b.z2 }]);
    return fitBankJunctions(roads, bank, { sidewalk, maxLocalWidth: 5, minSpacing: 16 }, mouths);
  };
}

export function metropolisTurns(roads: RoadSegment[], sidewalk: number, water: Polygon[],
  existing: GenerateCityContext, bridges: ReturnType<typeof metropolisWaterBridges>, bounds: Bounds,
  elevated?: RoadSegment, fit?: JunctionFit, lots: Block[] = [], firm: Polygon[] = []) {
  const { mouths, links, reserved } = bridgeAccess(bridges);
  const { minX, maxX, minZ, maxZ } = normalizeBounds(bounds);
  const nearby = (lo: number, hi: number, min: number, max: number) => lo <= max + 10 && hi >= min - 10;
  const obstacles = existing.locations.filter(p =>
    nearby(p.x - p.width / 2, p.x + p.width / 2, minX, maxX) &&
    nearby(p.z - p.depth / 2, p.z + p.depth / 2, minZ, maxZ));
  const fixed = existing.roads.filter(r =>
    nearby(Math.min(r.x1, r.x2), Math.max(r.x1, r.x2), minX, maxX) &&
    nearby(Math.min(r.z1, r.z2), Math.max(r.z1, r.z2), minZ, maxZ));
  const blocked = (part: RoadSegment) => obstacles.some(p =>
    footprintOnRoad([part], p.x, p.z, p.width + 2 * sidewalk, p.depth + 2 * sidewalk)) ||
    fixed.some(r => overlaps(part, r, sidewalk));
  const inside = within(bounds);
  const profile = { history: 25, sidewalk, bankWidth: 6, maxLocalWidth: 5, minSpacing: 16, maxGap: 26, inside, reserved, blocked };
  // An elevated route reserves its whole corridor, including both ramps.
  // Only independent surface junctions are eligible for stitching.
  const rules = elevated ? { ...profile, reserved: [elevated] } : profile;
  // Value districts against the original frontage. Reserve the joined roads
  // for buildings before trimming local pavement within that space.
  function plan(districtRoads: RoadSegment[]) {
    const stitched = stitchStreets(districtRoads, rules, water, mouths);
    if (!fit) return { districtRoads, streets: stitched, pavement: stitched };
    const streets = retryJunctions(stitched, rules, water, links, fit,
      part => !lots.some(p => footprintOnRoad([part], p.x, p.z, 0, 0)));
    const feet = links.map(r => ({ x: r.x2, z: r.z2 }));
    const centers = (parts: RoadSegment[]) => fit([...parts, ...links], feet).patches.map(p => p.center);
    const dry = clearBanks(dryStreets(streets, water), firm, sidewalk);
    let required = centers(dry);
    const fits = (parts: RoadSegment[], bends: { x: number; z: number }[] = []) => {
      const next = centers(parts);
      if (!required.every(p => bends.some(bend => distance(p, bend) < .001) || next.some(q => distance(p, q) < .001))) return false;
      required = next;
      return true;
    };
    const clean = pruneExtraArms(dry, links, rules, fits);
    const pavement = continuousWidths(clean, rules.reserved, mouths, rules.maxLocalWidth, fits);
    const ends = { ...rules, water, reach: 90, offBanks: (part: RoadSegment) => clearBanks([part], firm, sidewalk)[0] === part,
      clear: streetClearance({ ...rules, blocked: undefined }, water).clear,
      met: (p: { x: number; z: number }) => fixed.some(r => gap(p, r) < (r.width ?? 4) / 2) };
    const joined = joinEnds(pavement, links, ends);
    const tidy = dropTwins(joined.roads, links, { ...rules, scrap: 200 });
    const merged = mergeHooks(tidy.roads, links, ends);
    return { districtRoads, pavement: merged.roads,
      streets: withoutStreets([...streets, ...joined.added, ...tidy.added, ...merged.added], [...joined.gone, ...tidy.gone, ...merged.gone]) };
  }
  if (elevated) return plan(roads);
  const connected = finishLocalEnds(roads, profile, water, mouths, streetClearance(profile, water).clear);
  const spurs = fitLandingSpurs(connected, links, profile, water);
  const fitted = fitSurfaceTurns(spurs, [], profile, water, mouths);
  const landed = fitLandingStreets(fitted, links, profile.bankWidth, profile, water);
  return plan(landed);
}

/** Roundabouts where the wide streets meet, on the final streets and clear of everything else. */
export function metropolisRoundabouts(roads: RoadSegment[], density: GenerateCityOptions['roundabouts'], sidewalk: number,
  water: Polygon[], existing: GenerateCityContext, bridges: ReturnType<typeof metropolisWaterBridges>, bounds: Bounds,
  elevated?: RoadSegment, boundary?: Polygon) {
  const { minX, maxX, minZ, maxZ } = normalizeBounds(bounds);
  const taken = [...existing.roads, ...bridgeAccess(bridges).reserved, ...elevated ? [elevated] : []];
  const edges = [...water, ...boundary ? [boundary] : []].flatMap(({ points }) =>
    points.map((p, i) => segment(p, points[(i + 1) % points.length], 0)));
  return planRoundabouts(roads, {
    share: { off: 0, sparse: .25, normal: .6 }[density ?? 'off'],
    minRoad: 5, maxWidth: AVENUE_WIDTH, scale: 2.6, minRadius: 12, maxRadius: 22, spacing: 4, sidewalk, room: 8, elevated,
    clear: ({ x, z }, reach) => x - reach >= minX && x + reach <= maxX && z - reach >= minZ && z + reach <= maxZ
      && edges.every(e => gap({ x, z }, e) > reach)
      && taken.every(r => gap({ x, z }, r) > reach + (r.width ?? 4) / 2 + 2 * sidewalk)
      && !existing.locations.some(o => Math.hypot(o.x - x, o.z - z) < reach + Math.hypot(Number(o.width) || 0, Number(o.depth) || 0) / 2),
  });
}

/** Whether a point is at least `margin` in from the edge of the map. */
function within(bounds: Bounds) {
  const { minX, maxX, minZ, maxZ } = normalizeBounds(bounds);
  return ({ x, z }: { x: number; z: number }, margin: number) =>
    x >= minX + margin && x <= maxX - margin && z >= minZ + margin && z <= maxZ - margin;
}
const onEdge = (bounds: Bounds) => {
  const inside = within(bounds);
  return (p: { x: number; z: number }) => !inside(p, .01);
};

export interface CityWater {
  /** All of it, as the city is planned around it. */
  water: Polygon[];
  /** An area drawn by hand, on a calmer line of its own. None when it's too small for a street along its edge. */
  area?: Polygon;
  /** All that lies outside that area. */
  outside: Polygon['points'][];
  /** Where no street can go: the water, and all that lies outside that area. */
  closed: Polygon[];
  /** The part of that which can't give way to a street: all but the city's own water. */
  firm: Polygon[];
  /** The part that comes with the city. */
  generated: Polygon[];
  waterfront?: RoadSegment[];
}

/** The water a city is planned around, on calmer lines than its own, and the roads along it.
 * An area drawn by hand gets one along its edge the same way. */
export function metropolisWater(existing: Polygon[], generated: Polygon[], bounds: Bounds, boundary?: Polygon): CityWater {
  const { minX, maxX, minZ, maxZ } = normalizeBounds(bounds);
  // Water on the map stays as it is, so the road along it can't stray as far.
  const rules = { neck: 12, island: 1600 }, old = calmShores(existing, { ...rules, slack: 5 });
  const fresh = calmShores(generated, { ...rules, slack: 7, edge: onEdge(bounds) });
  const around = (by: number) => [{ x: minX - by, z: minZ - by }, { x: maxX + by, z: minZ - by }, { x: maxX + by, z: maxZ + by }, { x: minX - by, z: maxZ + by }];
  const outside = boundary ? outsideOf(boundary, around(100), { ...rules, slack: 5 }) : [];
  const shores = joinShores([...old, ...fresh, ...outside], rules.island), closed = waterWithin(shores);
  return { area: outside.length ? landWithin(outside) : undefined, outside, water: outside.length ? waterWithin(joinShores([...old, ...fresh], rules.island)) : closed, closed,
    firm: waterWithin(outside.length ? joinShores([...old, ...outside], rules.island) : old), generated: waterWithin(fresh),
    waterfront: waterfront(shores, { radius: 20, give: 1.5, step: 6, offset: 7, width: 6, least: 600 })
      .flatMap(road => clipSegmentToBoundary(road, { points: around(0) })).flatMap(road => clipSegmentToLand(road, closed)) };
}

/** The strip between the edge of an area drawn by hand and the street along it. No lot fits there. */
export const metropolisRim = ({ outside }: CityWater): RoadSegment[] =>
  outside.flatMap(points => points.map((p, i) => segment(p, points[(i + 1) % points.length], 12)));

/** Generated water only. What a GM drew stays as it was drawn. */
export function metropolisShore({ generated, outside }: CityWater, roads: RoadSegment[], sidewalk: number, bounds: Bounds) {
  const puddle = 400, inside = within(bounds), shore = fitShore(generated, roads, { sidewalk, bank: 1, give: 1, radius: 12, puddle, edge: onEdge(bounds) });
  // A river or a lake ends at the line of an area drawn by hand. The sea runs on, as it does past the edge of the map.
  const sea = ({ points }: Polygon) => points.some(p => !inside(p, -1));
  return [...shore.filter(sea), ...endAt(outside, shore.filter(body => !sea(body)), puddle)];
}

/** The buildings stand clear of the sidewalks the map draws, also those of an earlier city's streets nearby. */
export function metropolisFronts(parts: RawBuilding[], roads: RoadSegment[], existing: RoadSegment[], sidewalk: number, bounds: Bounds) {
  const { minX, maxX, minZ, maxZ } = normalizeBounds(bounds), near = 20;
  return clearSidewalks(parts, [...roads, ...existing.filter(r =>
    Math.max(r.x1, r.x2) > minX - near && Math.min(r.x1, r.x2) < maxX + near &&
    Math.max(r.z1, r.z2) > minZ - near && Math.min(r.z1, r.z2) < maxZ + near)], sidewalk);
}

const bridgeDimensions = { maxGrade: 0.18, rise: 3, pillarSpacing: 16 };

export function metropolisLandings(routes: ReturnType<typeof planBridges>, roads: RoadSegment[],
  water: Polygon[], sidewalk: number) {
  return fitBridges(routes, roads, water, { ...bridgeDimensions, sidewalk });
}

export function metropolisWaterBridges(roads: RoadSegment[], water: Polygon[],
  sidewalk: number, existing: GenerateCityContext, density: OverpassDensity = 'normal', boundary?: Polygon, bounds?: Bounds) {
  const spacing = { off: 0, sparse: 150, normal: 85, heavy: 38 }[density];
  return spacing ? planBridges(roads, water, {
    ...bridgeDimensions, sidewalk, maxSpan: 160, minSpan: 20, minSaving: 15, bankReach: 18, spacing, inside: bounds && within(bounds),
  }, boundary, existing) : [];
}

// Traffic sits 0.08 above the surface with a 0.11 half-height.
// Reserve half a unit for the vehicle and its tilt on approaches.
export function metropolisBridges(spans: OverpassSpec[], roads: RoadSegment[]) {
  return spans.length < 2 ? spans : clearCrossings(spans, roads, 0.5);
}

/** A needle tower on the longest bridge, neon gates on short ones and a cable tower on the rest. */
export function metropolisLooks(spans: OverpassSpec[], around: Parameters<typeof planLooks>[1], sidewalk: number) {
  return planLooks(spans, around, { sidewalk, gatesUnder: 50, near: 45, give: 12 });
}

export function metropolisFlyover(roads: RoadSegment[], existing: GenerateCityContext) {
  const route = roads.find(r => r.width === BOULEVARD_WIDTH);
  const avenue = roads.find(r => r.width === AVENUE_WIDTH);
  if (!route || !avenue || avenue.z2 - avenue.z1 < 240) return;
  const crossing = avenue.x1;
  const run = approachRun(route.x1, route.x2, crossing);
  if (!run) return;
  const ramp = run - 40;
  const result = planFlyover(roads, route, avenue, {
    halfSpan: run - 20, ramp, height: Math.min(9, ramp * 0.12 - 0.2), minimumHeight: 6, pillarSpacing: 16,
  }, existing);
  if (result) {
    const start = { ...result.deck.points[0], eased: true };
    result.deck.points[0] = start;
    return { deck: result.deck, route, pave: (streets: RoadSegment[]) => surfaceTails(streets, route, result.deck.points) };
  }
}

// Keep the outer streets fixed. Jitter interior streets by less than a fifth
// of the spacing so adjacent streets never trade places.
function streets(start: number, end: number, spacing: number, rng: Rng) {
  const count = Math.max(1, Math.round((end - start) / spacing));
  const step = (end - start) / count;
  const cuts = [start];
  for (let i = 1; i < count; i++) cuts.push(start + step * (i + (rng() - .5) * .34));
  return [...cuts, end];
}

/** Two street grids meet at a straight or diagonal boulevard. The east side reserves
 * longer blocks for large sites while smaller blocks use street-facing lots. */
export const metropolisWithSites = (groups?: SiteGroup[], reserveApproaches = false): LayoutFn => (bounds, excludeRoads, rng, water = [], boundary) => {
  const { minX, maxX, minZ, maxZ, width, depth, centerX } = normalizeBounds(bounds);
  const roads: RoadSegment[] = [];
  const blocks: Block[] = [];
  if (!width || !depth) return { roads, blocks };

  function road(x1: number, z1: number, x2: number, z2: number, width: number) {
    if (excludeRoads) return;
    for (const dry of clipSegmentToLand({ x1, z1, x2, z2, width }, water)) {
      roads.push(...clipSegmentToBoundary(dry, boundary));
    }
  }

  // Reuse the direction roll so diagonal cities keep their original seed sequence.
  const roll = rng();
  const direction = roll < .25 ? -1 : roll < .75 ? 0 : 1;
  const rise = Math.min(width * .22, depth * .24) * direction;
  const mid = minZ + depth * (.52 + rng() * .1);
  const boulevard = (x: number) => mid + rise * ((x - centerX) / width);
  road(minX, boulevard(minX), maxX, boulevard(maxX), BOULEVARD_WIDTH);
  const avenue = minX + width * (.43 + rng() * .14);
  road(avenue, minZ, avenue, maxZ, AVENUE_WIDTH);

  // The seeded boulevard is the through route. Protect one approach on each
  // side of the avenue only where both fit on uninterrupted land. Keep the
  // surface network connected until a grade-separated deck can replace it.
  const reserve = reserveApproaches && !excludeRoads && !boundary && !water.length && depth >= 240;
  const corridor = {
    start: minX, end: maxX, crossing: avenue, setback: 6,
    approach: reserve ? { run: approachRun(minX, maxX, avenue), extraWidth: 12 } : undefined,
  };
  const setback = planCorridor(corridor);

  for (const east of [false, true]) {
    const left = east ? avenue : minX;
    const right = east ? maxX : avenue;
    const xs = streets(left, right, east ? 89 : 61, rng);
    for (const x of xs) {
      if (x !== avenue) road(x, minZ, x, maxZ, LOCAL_STREET_WIDTH);
    }
    for (const north of [true, false]) {
      const edge = north ? minZ : maxZ;
      const sign = north ? 1 : -1;
      const run = Math.min(Math.abs(boulevard(left) - edge), Math.abs(boulevard(right) - edge));
      const rows = streets(0, run, east && north ? 98 : 64, rng).slice(0, -1);
      for (const offset of rows) road(left, edge + sign * offset, right, edge + sign * offset, 5);
      for (let i = 1; i < xs.length; i++) {
        const x0 = xs[i - 1], x1 = xs[i];
        // The buildings are axis aligned. Stop at the nearer corner of
        // the diagonal and leave room to turn frontage buildings after placement.
        const limit = Math.min(Math.abs(boulevard(x0) - edge), Math.abs(boulevard(x1) - edge));
        const cuts = [...rows];
        if (limit - cuts[cuts.length - 1] > 115) {
          const extra = (limit + cuts[cuts.length - 1]) / 2;
          cuts.push(extra);
          road(x0, edge + sign * extra, x1, edge + sign * extra, 3);
        }
        // Across each half of the route, the setback is the larger of
        // two linear distances. Checking both ends protects the whole site.
        const clearance = (x: number) => Math.abs(boulevard(x) - edge) - setback(x);
        const frontageLimit = Math.min(clearance(x0), clearance(x1));
        cuts.push(limit);
        for (let j = 1; j < cuts.length; j++) {
          const start = cuts[j - 1] + 4;
          const end = Math.min(frontageLimit, cuts[j] - 4);
          const w = x1 - x0 - 10;
          if (w < 10 || end - start < 10) continue;
          const site = { x: (x0 + x1) / 2, z: edge + sign * (start + end) / 2, w, d: end - start };
          const large = east && north && j % 2 === 1;
          const first = blocks.length;
          for (const plot of large ? [site] : perimeterLots(site, rng)) {
            if (!boundary || pointInPolygon(boundary, plot.x, plot.z)) blocks.push(plot);
          }
          if (blocks.length > first) groups?.push({
            site, first, end: blocks.length, frontage: rise !== 0 && j === cuts.length - 1 ? sign : undefined,
          });
        }
      }
    }
  }
  const isLocal = (r: RoadSegment) => r.x1 === r.x2 && r.width === LOCAL_STREET_WIDTH
    && r.x1 > minX && r.x1 < maxX;
  return { roads: reserve ? planLocalStreets(roads, corridor, boulevard, isLocal) : roads, blocks };
};

export const metropolisLayout = metropolisWithSites();
