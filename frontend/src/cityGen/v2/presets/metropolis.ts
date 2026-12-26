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
import { besideFlyover, flyoverGround, joinFlyover, planFlyover, type Flyover } from '../crossings/flyover';
import { planHighway, underHighway, type Highway } from '../crossings/highway';
import { planCorridor, planCrossStreets, planLocalStreets, planLowStreets } from '../roads/corridor';
import { normalizeBounds } from '../../bsp';
import type { LayoutFn } from '../../layouts';
import type { SiteGroup } from '../blocks/plazas';
import { clearSidewalks } from '../blocks/clearSidewalks';
import { perimeterLots } from '../../lots';
import { LOCAL_STREET_WIDTH, type Bounds, type Block, type GenerateCityContext, type GenerateCityOptions, type OverpassSpec, type RawBuilding, type Rng, type RoadSegment } from '../../types';
import { clipSegmentToBoundary, clipSegmentToLand, pointInPolygon, segmentCrossing, submergedSpans } from '../../water';

export const BOULEVARD_WIDTH = 9;
const AVENUE_WIDTH = 7;
/** Four lanes, and wide enough for its legs to stand at the edges of the boulevard's sidewalks. */
const HIGHWAY_WIDTH = 14.8;
/** From the middle of a highway to the blocks beside it, clear of the road above the street. */
const HIGHWAY_SETBACK = HIGHWAY_WIDTH / 2 + 1.6;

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
  { flyover, highway }: Raised = {}, fit?: JunctionFit, lots: Block[] = [], firm: Polygon[] = []) {
  // A street over a street stands on the ground like a bridge between two banks: its links and
  // its deck stay clear, and the streets lead up to it. So do the two ends of a highway.
  const raised = flyover ?? highway;
  const { mouths, links, reserved } = bridgeAccess([...bridges, ...raised ? [raised] : []]);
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
  // The boulevard stays right below its highway, and the streets it meets do the fitting.
  const still = (r: RoadSegment) => !!highway && r.width === BOULEVARD_WIDTH;
  const rules = { history: 25, sidewalk, bankWidth: 6, maxLocalWidth: 5, minSpacing: 16, maxGap: 26, inside, reserved, blocked, still };
  // Value districts against the original frontage. Reserve the joined roads
  // for buildings before trimming local pavement within that space.
  function plan(districtRoads: RoadSegment[]) {
    const stitched = stitchStreets(districtRoads, rules, water, mouths);
    if (!fit) return { districtRoads, streets: stitched, pavement: stitched };
    const streets = retryJunctions(stitched, rules, water, links, fit,
      part => !lots.some(p => footprintOnRoad([part], p.x, p.z, 0, 0)));
    const feet = links.map(r => ({ x: r.x2, z: r.z2 }));
    const centers = (parts: RoadSegment[]) => fit([...parts, ...links], feet).patches.map(p => p.center);
    const dry = streets.flatMap(r => still(r) ? r : clearBanks(dryStreets([r], water), firm, sidewalk));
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
  // Its links are in place while the streets along the water move for a bridge, so none moves away from one.
  const placed = raised ? [...flyover ? besideFlyover(roads, flyover) : underHighway(roads, highway!, BOULEVARD_WIDTH).roads, ...raised.links] : roads;
  const connected = finishLocalEnds(placed, rules, water, mouths, streetClearance(rules, water).clear);
  const spurs = fitLandingSpurs(connected, links, rules, water);
  const fitted = fitSurfaceTurns(spurs, [], rules, water, mouths);
  const landed = fitLandingStreets(fitted, links, rules.bankWidth, rules, water);
  return plan(raised ? landed.filter(r => !raised.links.includes(r)) : landed);
}

/** The ground a raised road takes from the streets. Under a highway that is only where it comes down. */
export const raisedGround = (roads: RoadSegment[], { flyover, highway }: Raised): RoadSegment[] =>
  flyover ? flyoverGround(flyover) : highway ? [...underHighway(roads, highway, BOULEVARD_WIDTH).gone, ...highway.links] : [];

/** The finished streets with the pieces that lead up to it. */
export const joinRaised = (roads: RoadSegment[], { flyover, highway }: Raised): RoadSegment[] =>
  flyover ? joinFlyover(roads, flyover) : highway ? [...roads, ...highway.links] : roads;

/** Roundabouts where the wide streets meet, on the final streets and clear of everything else. */
export function metropolisRoundabouts(roads: RoadSegment[], density: GenerateCityOptions['roundabouts'], sidewalk: number,
  water: Polygon[], existing: GenerateCityContext, bridges: ReturnType<typeof metropolisWaterBridges>, bounds: Bounds,
  { flyover, highway }: Raised = {}, boundary?: Polygon) {
  const { minX, maxX, minZ, maxZ } = normalizeBounds(bounds);
  const taken = [...existing.roads, ...bridgeAccess([...bridges, ...flyover ? [flyover] : []]).reserved, ...highway ? [highway.strip] : []];
  const edges = [...water, ...boundary ? [boundary] : []].flatMap(({ points }) =>
    points.map((p, i) => segment(p, points[(i + 1) % points.length], 0)));
  return planRoundabouts(roads, {
    share: { off: 0, sparse: .25, normal: .6 }[density ?? 'off'],
    minRoad: 5, maxWidth: AVENUE_WIDTH, scale: 2.6, minRadius: 12, maxRadius: 22, spacing: 4, sidewalk, room: 8,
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

/** The streets' own bridges. None below a highway: where that crosses the water it is the bridge there, and the boulevard ends at the banks. */
export function metropolisWaterBridges(roads: RoadSegment[], water: Polygon[],
  sidewalk: number, existing: GenerateCityContext, density: OverpassDensity = 'normal', boundary?: Polygon, bounds?: Bounds, { highway }: Raised = {}) {
  const spacing = { off: 0, sparse: 150, normal: 85, heavy: 38 }[density];
  return spacing ? planBridges(roads, water, {
    ...bridgeDimensions, sidewalk, maxSpan: 160, minSpan: 20, minSaving: 15, bankReach: 18, spacing, inside: bounds && within(bounds),
  }, boundary, highway ? { ...existing, roads: [...existing.roads, highway.strip] } : existing) : [];
}

// Traffic sits 0.08 above the surface with a 0.11 half-height.
// Reserve half a unit for the vehicle and its tilt on approaches.
export function metropolisBridges(spans: OverpassSpec[], roads: RoadSegment[], { highway }: Raised = {}) {
  const decks = highway?.decks ?? [];
  return decks.length + spans.length < 2 ? [...decks, ...spans] : clearCrossings(spans, roads, 0.5, decks);
}

/** A needle tower on the highway's bridge or else the longest, neon gates on short ones and a cable tower on the rest. An overpass and a highway have four lanes. Only a
 * highway goes over more water than any other bridge can, and there it stands on its legs. */
export function metropolisLooks(spans: OverpassSpec[], around: Parameters<typeof planLooks>[1], sidewalk: number) {
  return planLooks(spans, around, { sidewalk, gatesUnder: 50, plainFrom: 170, near: 45, give: 12, lanes: 4 });
}

/** Where the two wide streets cross, one goes over the other. The boulevard if it can, or else the avenue.
 * Plain street stays between its ramps and the next streets, and a shorter one stands lower instead of
 * steepening the peak grade past 18%. */
export function metropolisFlyover(roads: RoadSegment[], existing: GenerateCityContext, bounds: Bounds): Flyover | undefined {
  const { width, depth } = normalizeBounds(bounds);
  const wide = (w: number) => roads.filter(r => r.width === w);
  const pairs = wide(BOULEVARD_WIDTH).flatMap(b => wide(AVENUE_WIDTH).map(a => [b, a] as const));
  for (const [route, under] of [...depth >= 240 ? pairs : [], ...width >= 240 ? pairs.map(([b, a]) => [a, b] as const) : []]) {
    const p = segmentCrossing(route, under), [from, to, at] = route.width === BOULEVARD_WIDTH ? [route.x1, route.x2, p?.x] : [route.z1, route.z2, p?.z];
    if (at === undefined) continue;
    // From the longest there is room for down to the shortest that still clears the traffic.
    for (let halfSpan = Math.min(100, at - from - 20, to - at - 20); halfSpan >= 62; halfSpan = halfSpan > 62 ? Math.max(62, halfSpan - 4) : 0) {
      const ramp = Math.max(52, halfSpan - 20);
      const found = planFlyover(roads, route, under, { halfSpan, ramp, height: Math.min(9, ramp * .12 - .2), minimumHeight: 6, pillarSpacing: 16, tail: 12 }, existing);
      if (!found) continue;
      const [foot, end] = found.deck.points, start = { ...foot, eased: true };
      return { ...found, deck: { ...found.deck, points: [start, end] } };
    }
  }
}

/** What the two wide streets carry, if anything: a highway above one, or one of them over the other. */
export interface Raised { highway?: Highway; flyover?: Flyover }

/** In a city with room for it a highway above the boulevard, from edge to edge and with room for ramps on both sides of the avenue.
 * In any other the short overpass, where that fits. */
export function metropolisRaised(roads: RoadSegment[], sidewalk: number, existing: GenerateCityContext, bounds: Bounds, city?: Pick<CityWater, 'water' | 'outside' | 'waterfront'>): Raised {
  const inside = within(bounds), wide = (w: number) => roads.filter(r => r.width === w);
  const outline = (points: Polygon['points']) => points.map((p, i) => segment(p, points[(i + 1) % points.length], 0));
  const rim = (city?.outside ?? []).flatMap(outline), shores = (city?.water ?? []).flatMap(({ points }) => outline(points));
  // The street along the edge of a drawn area runs 7 in from it, and the boulevard ends there.
  const atEdge = (p: { x: number; z: number }) => !inside(p, 4) || rim.some(r => gap(p, r) < 10);
  // Close to water the boulevard gives way to the street along the bank, and would no longer run under it.
  const clear = (strip: RoadSegment) => !shores.some(shore => overlaps(strip, shore, 0));
  // It stops at water and goes on across. The highway doesn't stop, but it can't leave an area drawn by hand.
  const around = waterWithin(city?.outside ?? []);
  const routes = wide(BOULEVARD_WIDTH).sort((a, b) => a.x1 - b.x1).reduce<RoadSegment[]>((runs, next) => {
    const last = runs[runs.length - 1];
    if (last && !submergedSpans(around, { x1: last.x2, z1: last.z2, x2: next.x1, z2: next.z1, width: 0 }).length) Object.assign(last, { x2: next.x2, z2: next.z2 });
    else runs.push({ ...next });
    return runs;
  }, []);
  for (const route of routes) {
    const highway = planHighway(route, wide(AVENUE_WIDTH).find(avenue => segmentCrossing(route, avenue)), { width: HIGHWAY_WIDTH, height: 9, reach: 150, maxSpan: 50, atEdge,
      water: city?.water ?? [], bank: 2, island: 24, turn: 40, room: 60, clear,
      maxGrade: .18, headroom: 5, foot: [6, 40], rim: city?.waterfront ?? [], sidewalk }, existing);
    if (highway) return { highway };
  }
  return { flyover: metropolisFlyover(roads, existing, bounds) };
}

/** The streets as the blocks face them. Under a highway the boulevard counts as so wide that a front,
 * which stands 2.5 back from its street, is at the edge of the blocks there. */
export const metropolisFacing = (roads: RoadSegment[], { highway }: Raised) => highway
  ? roads.map(r => r.width === BOULEVARD_WIDTH ? { ...r, width: 2 * (HIGHWAY_SETBACK - 2.5) } : r) : roads;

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
export const metropolisWithSites = (groups?: SiteGroup[], raise?: (wide: RoadSegment[]) => Raised, sidewalk = 0): LayoutFn => (bounds, excludeRoads, rng, water = [], boundary) => {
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

  // One wide street may go over the other. Keep an approach clear on each side of the crossing, as
  // long as its ramps, and leave the surface network connected around it. Beside a highway the blocks
  // stand back all along, clear of the road above the street.
  const { highway, flyover: raised } = raise?.(roads.slice()) ?? {};
  const high = raised?.route.width === BOULEVARD_WIDTH;
  const beside = (start: number, end: number, crossing: number, setback: number, over: boolean) => ({ start, end, crossing, setback,
    approach: raised && over ? { run: Math.min(raised.halfSpan + 20, crossing - start, end - crossing), extraWidth: 12 } : undefined });
  const corridor = beside(minX, maxX, avenue, highway ? HIGHWAY_SETBACK : 6, high), side = beside(minZ, maxZ, boulevard(avenue), 0, !high);
  const setback = planCorridor(corridor), sideSetback = planCorridor(side);

  for (const east of [false, true]) {
    const left = east ? avenue : minX;
    const right = east ? maxX : avenue;
    const xs = streets(left, right, east ? 89 : 61, rng);
    // The first street in from the west edge passes under a highway that comes down there, far enough in for that. In the
    // east the blocks are always long enough. An area drawn by hand has its edge anywhere, so there a street too close to it stops
    // on both sides instead.
    if (highway && !boundary) xs[1] = Math.max(xs[1], highway.low[0].x2 + sidewalk + LOCAL_STREET_WIDTH / 2 + .01);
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
          // The setback is widest at the place nearest the crossing.
          const near = edge + sign * Math.max(start, Math.min(sign * (side.crossing - edge), end));
          const inset = x0 === avenue || x1 === avenue ? sideSetback(near) : 0;
          const w = x1 - x0 - 10 - inset;
          if (w < 10 || end - start < 10) continue;
          const site = { x: (x0 + x1) / 2 + (x0 === avenue ? inset : -inset) / 2, z: edge + sign * (start + end) / 2, w, d: end - start };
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
  const isRow = (r: RoadSegment) => r.z1 === r.z2 && r.width !== BOULEVARD_WIDTH && r.z1 > minZ && r.z1 < maxZ;
  return { roads: highway ? planLowStreets(roads, highway.low, sidewalk, isLocal) : high ? planLocalStreets(roads, corridor, boulevard, isLocal) : raised ? planCrossStreets(roads, side, avenue, isRow) : roads, blocks };
};

export const metropolisLayout = metropolisWithSites();
