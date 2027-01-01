import { continuousWidths, distance, gap, pruneExtraArms, segment, withoutStreets } from '../roads/network';
import { retryJunctions, type JunctionFit } from '../roads/retry';
import { stitchStreets, streetClearance } from '../roads/stitching';
import { dropTwins } from '../roads/twins';
import { calmShores, clearBanks, endAt, joinShores, landWithin, outsideOf, waterfront, waterWithin } from '../roads/waterfront';
import { fitShore } from '../roads/shoreline';
import { dryStreets, joinEnds, mergeHooks } from '../roads/deadEnds';
import { planRoundabouts } from '../roads/roundabouts';
import { dividingWater, planNeighborhoods, type NeighborhoodAmount } from '../neighborhoods/plan';
import { neighborhoodLots } from '../neighborhoods/lots';
import { neighborhoodStreets } from '../neighborhoods/streets';
import { footprintOnRoad } from '../../collision';
import { overlaps, finishLocalEnds, fitLandingSpurs, fitLandingStreets, fitBankJunctions, fitSurfaceTurns, meetBank, meetBends } from '../roads/junctions';
import { bridgeAccess, fitBridges, planBridges } from '../crossings/bridge';
import type { OverpassDensity } from '../../types';
import type { Polygon } from '../../water';
import { clearCrossings, clipsStreet } from '../crossings/clearance';
import { planLooks } from '../crossings/looks';
import { besideFlyover, flyoverGround, joinFlyover, planFlyover, type Flyover } from '../crossings/flyover';
import { planHighway, underHighway, type Highway } from '../crossings/highway';
import { groundUnder, planCurvedHighway, type CurvedHighway } from '../crossings/curvedHighway';
import { planInterchanges, type Interchanges } from '../crossings/interchanges';
import { makeWay, planRamp, rampEdge, type Ramp } from '../crossings/ramp';
import { rampMarkets } from '../sites/rampMarket';
import { planCorridor, planCrossStreets, planLocalStreets, planLowStreets } from '../roads/corridor';
import { normalizeBounds } from '../../bsp';
import type { LayoutFn } from '../../layouts';
import type { SiteGroup, StreetsAround } from '../blocks/plazas';
import { clearSidewalks } from '../blocks/clearSidewalks';
import { perimeterLots } from '../../lots';
import { seedFrom } from '../../rng';
import type { BridgeLook, OverpassPoint, OverpassRow } from '../../../utils/overpassHelpers';
import type { Shape } from '../../../utils/rampShapes';
import { siteLots } from '../blocks/emptySites';
import { outlineRoads } from '../roads/outline';
import { plazas } from '../sites/plaza';
import { waterside } from '../sites/waterside';
import { bridgesThatLead, keptHighways, keptRoads, streetsAround, type KeptRoads } from '../crossings/keptRoads';
import { loopYards } from '../sites/loopYards';
import { openSpots } from '../sites/openSpots';
import { LOCAL_STREET_WIDTH, type Bounds, type Block, type GenerateCityContext, type GenerateCityOptions, type OverpassSpec, type RawBuilding, type Rng, type RoadSegment } from '../../types';
import { clipSegmentToBoundary, clipSegmentToLand, pointInPolygon, segmentCrossing, submergedSpans } from '../../water';

export const BOULEVARD_WIDTH = 9;
const AVENUE_WIDTH = 7;
/** Four lanes, and wide enough for its legs to stand at the edges of the boulevard's sidewalks. */
const HIGHWAY_WIDTH = 14.8;
/** From the edge of a raised road to the blocks beside it. */
const BESIDE = 1.6;
/** From the middle of a highway to the blocks beside it, clear of the road above the street. */
const HIGHWAY_SETBACK = HIGHWAY_WIDTH / 2 + BESIDE;
/** One lane, and where it meets the avenue: far enough from the boulevard for a crossing of its own. */
const RAMP_WIDTH = 4.4, RAMP_OUT = 16.5;

export function metropolisJunctions(sidewalk: number, water: Polygon[], existing: GenerateCityContext,
  density?: OverpassDensity, boundary?: Polygon, closed = water, leaning = false) {
  const banks = closed.flatMap(({ points }) => points.map((p, i) => segment(p, points[(i + 1) % points.length], 0)));
  return (streets: RoadSegment[], bank: RoadSegment[]) => {
    if (!bank.length) return streets;
    const roads = meetBank(streets, bank, p => Math.min(...banks.map(r => gap(p, r))));
    const bridges = metropolisWaterBridges([...roads, ...bank], water, sidewalk, existing, density, boundary);
    const mouths = bridges.flatMap(({ links: [a, b] }) => [{ x: a.x1, z: a.z1 }, { x: b.x2, z: b.z2 }]);
    const fitted = fitBankJunctions(roads, bank, { sidewalk, maxLocalWidth: 5, minSpacing: 16 }, mouths);
    return leaning ? meetBends(fitted, bank, 3) : fitted;
  };
}

export function metropolisTurns(roads: RoadSegment[], sidewalk: number, water: Polygon[],
  existing: GenerateCityContext, bridges: ReturnType<typeof metropolisWaterBridges>, bounds: Bounds,
  { flyover, highway, ramps = [] }: Raised = {}, fit?: JunctionFit, lots: Block[] = [], firm: Polygon[] = [], leaning = false) {
  // A street over a street stands on the ground like a bridge between two banks: its links and
  // its deck stay clear, and the streets lead up to it. So do the two ends of a highway, and its ramps.
  const raised = flyover ?? highway;
  const { mouths, links, reserved } = bridgeAccess([...bridges, ...raised ? [raised] : []], ramps);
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
  const rules = { history: 25, sidewalk, bankWidth: 6, maxLocalWidth: 5, minSpacing: 16, maxGap: 26, inside, reserved, blocked, still, leaning };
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
  const leads = raised ? [...raised.links, ...ramps.map(r => r.link)] : [];
  const placed = raised ? [...flyover ? besideFlyover(roads, flyover) : underHighway(roads, highway!, BOULEVARD_WIDTH).roads, ...leads] : roads;
  const connected = finishLocalEnds(placed, rules, water, mouths, streetClearance(rules, water).clear);
  const spurs = fitLandingSpurs(connected, links, rules, water);
  const fitted = leaning ? spurs : fitSurfaceTurns(spurs, [], rules, water, mouths);
  const landed = fitLandingStreets(fitted, links, rules.bankWidth, rules, water);
  return plan(raised ? landed.filter(r => !leads.includes(r)) : landed);
}

/** The ground a raised road takes from the streets. Under a highway that is only where it comes down. */
export const raisedGround = (roads: RoadSegment[], { flyover, highway, ramps = [] }: Raised): RoadSegment[] =>
  flyover ? flyoverGround(flyover) : highway ? [...underHighway(roads, highway, BOULEVARD_WIDTH).gone, ...highway.links, ...ramps.map(r => r.link)] : [];

/** The finished streets with the pieces that lead up to it. */
export const joinRaised = (roads: RoadSegment[], { flyover, highway, curved, kept, ramps = [] }: Raised): RoadSegment[] =>
  flyover ? joinFlyover(roads, flyover) : [...roads, ...(highway ?? curved ?? kept)?.links ?? [], ...ramps.map(r => r.link)];

/** All of a highway: its own pieces, then its ramps. */
export const highwayDecks = ({ highway, curved, kept, ramps = [], sets }: Raised): OverpassSpec[] =>
  [...(highway ?? kept)?.decks ?? [], ...curved ? [curved.deck] : [], ...ramps.map(r => r.deck), ...sets?.decks ?? []];
/** The ground under a highway and its ramps. */
const highwayGround = ({ highway, curved, kept, ramps = [], sets }: Raised): RoadSegment[] =>
  [...highway ? [highway.strip] : curved?.ground ?? [], ...kept?.ground ?? [], ...kept?.links ?? [], ...ramps.map(r => r.ground), ...sets?.ground ?? []];
/** The ground lots stand back from that the blocks weren't laid out for: below a highway that follows the streets, below shaped ramps and inside their loops. */
export const raisedReserve = ({ curved, kept, sets }: Raised): RoadSegment[] =>
  [...curved?.ground ?? [], ...kept?.ground ?? [], ...kept?.links ?? [], ...sets?.ground ?? []].map(r => ({ ...r, width: (r.width ?? 4) + 2 * BESIDE }));

/** Roundabouts where the wide streets meet, on the final streets and clear of everything else. */
export function metropolisRoundabouts(roads: RoadSegment[], density: GenerateCityOptions['roundabouts'], sidewalk: number,
  water: Polygon[], existing: GenerateCityContext, bridges: ReturnType<typeof metropolisWaterBridges>, bounds: Bounds,
  raised: Raised = {}, boundary?: Polygon) {
  const { flyover } = raised;
  const { minX, maxX, minZ, maxZ } = normalizeBounds(bounds);
  const taken = [...existing.roads, ...bridgeAccess([...bridges, ...flyover ? [flyover] : []]).reserved, ...highwayGround(raised)];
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
export function metropolisShore({ generated, outside }: CityWater, roads: RoadSegment[], sidewalk: number, bounds: Bounds, landings: RoadSegment[] = []) {
  const puddle = 400, inside = within(bounds), shore = fitShore(generated, roads, { sidewalk, bank: 1, give: 1, radius: 12, puddle, edge: onEdge(bounds), landings });
  // A river or a lake ends at the line of an area drawn by hand. The sea runs on, as it does past the edge of the map.
  const sea = ({ points }: Polygon) => points.some(p => !inside(p, -1));
  return [...shore.filter(sea), ...endAt(outside, shore.filter(body => !sea(body)), puddle)];
}

/** The city's streets, with those of an earlier city nearby, and the outline of all their sidewalks as the map draws them. */
export function metropolisWalks(roads: RoadSegment[], existing: RoadSegment[], sidewalk: number, bounds: Bounds) {
  const { minX, maxX, minZ, maxZ } = normalizeBounds(bounds), near = 20;
  const streets = [...roads, ...existing.filter(r =>
    Math.max(r.x1, r.x2) > minX - near && Math.min(r.x1, r.x2) < maxX + near &&
    Math.max(r.z1, r.z2) > minZ - near && Math.min(r.z1, r.z2) < maxZ + near)];
  return { streets, sidewalk, walks: outlineRoads(streets, { sidewalk }).walks };
}
type Walks = ReturnType<typeof metropolisWalks>;

/** The buildings stand clear of those sidewalks. */
export const metropolisFronts = (parts: RawBuilding[], { streets, sidewalk, walks }: Walks) => clearSidewalks(parts, streets, sidewalk, walks);

/** The city's own water makes room for its streets once they are final. Water that was there stays as it is. */
const bankGives = (existing?: GenerateCityContext) => existing && !existing.waterBodies?.length ? 1.5 : 0;

type Bridges = ReturnType<typeof metropolisLandings>;
const bridgeDimensions = { maxGrade: 0.18, rise: 3, pillarSpacing: 16 };

export function metropolisLandings(routes: ReturnType<typeof planBridges>, roads: RoadSegment[],
  water: Polygon[], sidewalk: number, existing?: GenerateCityContext) {
  return fitBridges(routes, roads, water, { ...bridgeDimensions, give: bankGives(existing), sidewalk });
}

/** The streets' own bridges. None below a highway: where that crosses the water it is the bridge there, and the boulevard ends at the banks. */
export function metropolisWaterBridges(roads: RoadSegment[], water: Polygon[],
  sidewalk: number, existing: GenerateCityContext, density: OverpassDensity = 'normal', boundary?: Polygon, bounds?: Bounds, raised: Raised = {}) {
  const spacing = { off: 0, sparse: 150, normal: 85, heavy: 38 }[density];
  return spacing ? planBridges(roads, water, {
    ...bridgeDimensions, sidewalk, maxSpan: 160, minSpan: 20, minSaving: 15, shortest: 12.5, give: bankGives(existing), bankReach: 18, spacing, inside: bounds && within(bounds),
  }, boundary, raised.highway ? { ...existing, roads: [...existing.roads, ...highwayGround(raised)] } : existing) : [];
}

// Traffic sits 0.08 above the surface with a 0.11 half-height.
// Reserve half a unit for the vehicle and its tilt on approaches.
export function metropolisBridges(spans: OverpassSpec[], roads: RoadSegment[], raised: Raised = {}) {
  const decks = highwayDecks(raised);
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

/** What the two wide streets carry, if anything: a highway above one with its ramps, or one of them over the other. */
export interface Raised {
  highway?: Highway; ramps?: Ramp[]; flyover?: Flyover;
  /** Instead of that one, where streets lean: a highway that follows them. */
  curved?: CurvedHighway;
  /** Instead of its straight ramps, those in shapes. */
  sets?: Interchanges;
  /** Instead of all of them: the raised roads that were on the map before. */
  kept?: KeptRoads;
  /** The ramps between the highway and a street that passes under it, one for each way on both of its sides. Each stands by itself, so where one
   * doesn't fit the others stay. */
  rampsAt?: (street: RoadSegment) => Ramp[];
}

/** In a city with room for it a highway above the boulevard, from edge to edge and with room for ramps on both sides of the avenue.
 * In any other the short overpass, where that fits. Once the city is laid out its ramps are `placed`, and those that still fit among the streets stay. */
export function metropolisRaised(roads: RoadSegment[], sidewalk: number, existing: GenerateCityContext, bounds: Bounds, city?: Pick<CityWater, 'water' | 'outside' | 'waterfront'>, placed?: Ramp[]): Raised {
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
    if (!highway) continue;
    const { strip, land, level, decks: [{ height }] } = highway, ways = [-1, 1] as const;
    const profile = { width: RAMP_WIDTH, out: RAMP_OUT, foot: [8, 20] as [number, number], maxGrade: .18, headroom: 5, sidewalk };
    const surroundings = { streets: [...city?.waterfront ?? [], ...existing.roads], buildings: existing.locations, water: city?.water ?? [], outside: around };
    const rampsAt = (street: RoadSegment) => land.flatMap(stretch => ways.flatMap(way => ways.flatMap(side =>
      planRamp({ strip: { ...strip, width: HIGHWAY_WIDTH }, height, land: stretch, level }, street, side, way, profile, surroundings) ?? [])));
    const stays = ({ link: { x1: x, z1: z }, low, ground }: Ramp) => {
      const parts = ((ground.x2 - strip.x1) * (strip.x2 - strip.x1) + (ground.z2 - strip.z1) * (strip.z2 - strip.z1)) / Math.hypot(strip.x2 - strip.x1, strip.z2 - strip.z1);
      const streets = roads.filter(r => r.width !== BOULEVARD_WIDTH), own = streets.filter(r => gap({ x, z }, r) < .01);
      // Another street that meets its street almost where it does itself would run into it.
      const beside = (r: RoadSegment) => [Math.hypot(r.x1 - x, r.z1 - z), Math.hypot(r.x2 - x, r.z2 - z)].some(d => d < ((r.width ?? 4) + RAMP_WIDTH) / 2 + 2 * sidewalk);
      return own.length > 0 && !streets.some(beside) && parts > level[0] && parts < level[1] && !clipsStreet(low, streets.filter(r => !own.includes(r)), sidewalk);
    };
    return { highway, rampsAt, ramps: placed ? placed.filter(stays) : wide(AVENUE_WIDTH).flatMap(rampsAt) };
  }
  return { flyover: metropolisFlyover(roads, existing, bounds) };
}

/** With shapes for its ramps a highway has no straight ones, so the streets are laid out without. */
export const metropolisShaped = (raised: Raised): Raised => raised.highway ? { ...raised, ramps: [], rampsAt: () => [] } : raised;

/** A highway for a city in neighborhoods, along its wide streets from one edge to another, on the final streets. */
export function metropolisCurvedHighway(streets: RoadSegment[], bridges: Bridges, sidewalk: number, existing: GenerateCityContext, bounds: Bounds,
  city: Pick<CityWater, 'water' | 'outside'>, boundary?: Polygon): (CurvedHighway & { surface: RoadSegment[]; bridges: Bridges }) | undefined {
  const { width, depth } = normalizeBounds(bounds), inside = within(bounds);
  const rim = city.outside.flatMap(points => points.map((p, i) => segment(p, points[(i + 1) % points.length], 0)));
  const byRim = (p: { x: number; z: number }) => rim.some(r => gap(p, r) < 10);
  // The street along the edge of a drawn area is as wide as the least of those it follows, but no way across.
  const ways = streets.filter(r => !(byRim({ x: r.x1, z: r.z1 }) && byRim({ x: r.x2, z: r.z2 }) && byRim({ x: (r.x1 + r.x2) / 2, z: (r.z1 + r.z2) / 2 })));
  const lines = bridges.flatMap(({ deck: { points: [a, b], width }, links }) => [segment(a, b, width), ...links]);
  const found = planCurvedHighway(streets, ways, lines, { width: HIGHWAY_WIDTH, height: 9, ramp: 60, radius: 70, least: 6, span: .75 * Math.min(width, depth),
    atEdge: p => !inside(p, 14) || byRim(p), headroom: 5, foot: [6, 40], sidewalk }, { existing, water: city.water, boundary });
  // It is the bridge itself where it goes over the water, instead of the one the street below had.
  const below = (p: { x: number; z: number }) => found!.ground.some(r => gap(p, r) < HIGHWAY_WIDTH / 2);
  return found && { ...found, surface: found.streets, bridges: bridges.filter(({ deck: { points: [a, b] } }) => !below(a) || !below(b)) };
}

/** The raised roads that are in the area of a city before it is made. */
export function metropolisKept(rows: OverpassRow[], bounds: Bounds, boundary?: Polygon, streets = true) {
  const inside = within(bounds);
  return keptRoads(rows, p => inside(p, 0) && (!boundary || pointInPolygon(boundary, p.x, p.z)), 5, streets);
}

export const hasHighway = ({ kept }: Raised) => !!kept && keptHighways(kept).length > 0;

/** The final streets around those, and the bridges that are clear of them. */
export function metropolisAround(kept: KeptRoads, streets: RoadSegment[], bridges: Bridges, sidewalk: number, existing: GenerateCityContext, water: Polygon[], boundary?: Polygon) {
  const made = streetsAround(kept, streets, { existing, water, boundary, sidewalk }), raised: Raised = { kept: made.kept };
  const over = metropolisBridges(bridges.map(b => b.deck), joinRaised(made.streets, raised), raised);
  const left = bridgesThatLead(bridges.filter(b => over.includes(b.deck)), made.streets, existing.roads);
  return { raised, surface: left.streets, bridges: left.bridges };
}

/** The ramps of a highway in the shapes that are ticked, on the final streets. */
export function metropolisInterchanges(shapes: readonly Shape[], raised: Raised, streets: RoadSegment[], bridges: Bridges,
  sidewalk: number, existing: GenerateCityContext, bounds: Bounds, water: Polygon[], boundary?: Polygon): Interchanges {
  const { highway, curved, kept } = raised, inside = within(bounds), lanes = 4;
  // They leave it anywhere but on a bridge of its own.
  const decks = highway ? highway.decks.map((deck, i): OverpassSpec => {
    const [a, b] = deck.points, look: BridgeLook = { style: i % 2 ? 'cable' : 'plain', sky: 0, banks: [0, distance(a, b)], walk: false, lanes };
    return { ...deck, points: [{ ...a, look } as OverpassPoint, b] };
  }) : curved ? [curved.deck] : kept ? keptHighways(kept) : [];
  // The main stream isn't touched, so where the highway starts stands in for the seed.
  const [a, b] = decks[0].points;
  return planInterchanges({ shapes, seed: seedFrom([a.x, a.z, b.x, b.z, streets.length].join('/')), streets, firm: [...existing.roads, ...bridges.flatMap(b => b.links), ...joinRaised([], raised)],
    highway: decks, bridges: [...bridges.map(b => b.deck), ...kept?.decks.filter(d => !decks.includes(d)) ?? []], locations: existing.locations, water, apart: 40, inside: p => inside(p, sidewalk) && (!boundary || pointInPolygon(boundary, p.x, p.z)) });
}

/** The markets between a highway and its ramps, clear of the corner at the street. Their awnings reach to the sidewalk at most. */
export function metropolisMarkets({ highway, ramps = [] }: Raised, sidewalk: number, around: Parameters<typeof rampMarkets>[3]) {
  return highway ? rampMarkets(ramps, highway.strip, { from: 26, to: 56, pitch: 5, rows: [9.8, 9.6, 9.4, 9.2], share: .85, least: 3, sidewalk, headroom: 4 }, around) : [];
}

/** From the middle of a block to its edge, for a plaza. */
const PLAZA_ROOM = 14;
const underDecks = (spans: OverpassSpec[]) => spans.flatMap(({ points, width }) => groundUnder(points, width));

/** Docks, corner buildings and overlooks on the blocks by the water that are bare or have a wide open part. */
export function metropolisWaterside({ walks }: Walks, bounds: Bounds, spans: OverpassSpec[], around: Omit<Parameters<typeof waterside>[2], 'within' | 'decks'>) {
  const inside = within(bounds);
  return waterside(walks, { near: 22, small: 600, room: 12, plaza: PLAZA_ROOM, dock: { area: 1000, across: 34, bend: 9, bridge: 40 } }, { ...around, decks: underDecks(spans), within: p => inside(p, 0) });
}

/** A square on each block of the city that nothing stands on, where there is room for one. */
export function metropolisPlazas({ walks }: Walks, bounds: Bounds, spans: OverpassSpec[], around: Omit<Parameters<typeof plazas>[2], 'within' | 'decks'>) {
  const inside = within(bounds);
  return plazas(walks, { room: PLAZA_ROOM, margin: 2 }, { ...around, decks: underDecks(spans), within: p => inside(p, 0) });
}

/** Something for the open spots of a finished city, for a share of them. */
export function metropolisOpenSpots({ walks }: Walks, bounds: Bounds, spans: OverpassSpec[], share: number, around: Omit<Parameters<typeof openSpots>[2], 'within' | 'decks'>) {
  const inside = within(bounds);
  return openSpots(walks, share, { ...around, decks: underDecks(spans), within: p => inside(p, 0) });
}

/** Trees, a works yard or a storage yard inside each loop of the ramps. */
export function metropolisYards({ sets }: Raised, sidewalk: number, spans: OverpassSpec[], around: Omit<Parameters<typeof loopYards>[2], 'sidewalk' | 'decks'>) {
  if (!sets?.loops.length) return [];
  // The main stream isn't touched, so where the ramps are stands in for the seed.
  return loopYards(sets.loops, seedFrom(sets.placed.flatMap(({ at }) => [at.x.toFixed(2), at.z.toFixed(2)]).join('/')), { ...around, sidewalk, decks: underDecks(spans) });
}

/** The boulevard under a highway as buildings face it, which stand 2.5 back from the edge of a street. */
const FACING_WIDTH = 2 * (HIGHWAY_SETBACK - 2.5);

/** How far the blocks beside a highway stand back from its middle at each place along it, on one side: farther beside a ramp. */
const highwaySetback = (ramps: Ramp[], road: (x: number) => number, side: number) => {
  const beside = ramps.filter(({ ground }) => Math.sign(ground.z1 - road(ground.x1)) === side).map(({ ground }) => ({ way: ground.x2 - ground.x1, from: ground.x1, edge: rampEdge(ground, road) }));
  return (x: number) => Math.max(HIGHWAY_SETBACK, ...beside.filter(({ way, from }) => (x - from) * way >= 0).map(({ edge }) => edge(x) + BESIDE));
};

/** The streets as each block faces them, with those that were there before. Under a highway the boulevard counts as so wide that a front is at the edge of
 * the blocks there. One beside a ramp stands back farther, and has a piece of its own (`facing`) instead of it. */
export function metropolisFacing(existing: RoadSegment[], roads: RoadSegment[], { highway }: Raised): StreetsAround {
  const all = [...existing, ...highway ? roads.map(r => r.width === BOULEVARD_WIDTH ? { ...r, width: FACING_WIDTH } : r) : roads];
  const others = [...existing, ...roads.filter(r => r.width !== BOULEVARD_WIDTH)];
  return ({ facing }) => facing ? [...others, facing] : all;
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
export const metropolisWithSites = (groups?: SiteGroup[], raise?: (wide: RoadSegment[]) => Raised, sidewalk = 0): LayoutFn => (bounds, excludeRoads, rng, water = [], boundary) => {
  const { minX, maxX, minZ, maxZ, width, depth, centerX } = normalizeBounds(bounds);
  const roads: RoadSegment[] = [];
  const blocks: Block[] = [];
  const cut: Block[] = [];
  if (!width || !depth) return { roads, blocks };

  const onLand = (street: RoadSegment) => clipSegmentToLand(street, water).flatMap(dry => clipSegmentToBoundary(dry, boundary));
  function road(x1: number, z1: number, x2: number, z2: number, width: number) {
    if (!excludeRoads) roads.push(...onLand({ x1, z1, x2, z2, width }));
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
  // stand back all along, clear of the road above the street and farther still from a ramp.
  const plan = raise?.(roads.slice()) ?? {}, { highway, rampsAt, flyover: raised } = plan;
  const ramps = [...plan.ramps ?? []];
  const high = raised?.route.width === BOULEVARD_WIDTH;
  const beside = (start: number, end: number, crossing: number, setback: number, over: boolean) => ({ start, end, crossing, setback,
    approach: raised && over ? { run: Math.min(raised.halfSpan + 20, crossing - start, end - crossing), extraWidth: 12 } : undefined });
  const corridor = beside(minX, maxX, avenue, 6, high), side = beside(minZ, maxZ, boulevard(avenue), 0, !high);
  const setback = planCorridor(corridor), sideSetback = planCorridor(side);

  for (const east of [false, true]) {
    const left = east ? avenue : minX;
    const right = east ? maxX : avenue;
    let xs = streets(left, right, east ? 89 : 61, rng);
    // The first street in from the west edge passes under a highway that comes down there, far enough in for that. In the
    // east the blocks are always long enough. An area drawn by hand has its edge anywhere, so there a street too close to it stops
    // on both sides instead.
    if (highway && rampsAt) {
      const margin = sidewalk + LOCAL_STREET_WIDTH / 2 + .01, room: [number, number] = [highway.low[0].x2 + margin, highway.low[1].x1 - margin];
      if (!boundary) xs[1] = Math.max(xs[1], room[0]);
      const withRamps = (at: number, found: Ramp[]) => makeWay(xs, at, found, room, 24, margin);
      // Those of the avenue first. The streets beside it pass under them. One without room for that goes once the streets are final.
      xs = withRamps(east ? 0 : xs.length - 1, ramps.filter(ramp => ramp.low.x2 > avenue === east)).streets;
      // A stretch of highway on land that has none yet gets them at one of the other streets: the one with room for the most, and of those the nearest to its water.
      const { strip, land } = highway, long = Math.hypot(strip.x2 - strip.x1, strip.z2 - strip.z1), place = (x: number) => (x - strip.x1) / (strip.x2 - strip.x1) * long;
      for (const [from, to] of land) {
        const here = (x: number) => place(x) >= from && place(x) <= to;
        if (ramps.some(ramp => here(ramp.link.x1))) continue;
        const banks = [...from > 0 ? [from] : [], ...to < long ? [to] : []];
        const best = xs.flatMap((x, at) => {
          if (x === left || x === right || x < room[0] || x > room[1] || !here(x)) return [];
          const found = onLand({ x1: x, z1: minZ, x2: x, z2: maxZ, width: LOCAL_STREET_WIDTH }).flatMap(rampsAt).filter(({ ground }) => Math.min(ground.x1, ground.x2) >= left && Math.max(ground.x1, ground.x2) <= right);
          const choice = withRamps(at, found);
          return choice.ramps.length ? [{ ...choice, away: Math.min(...(banks.length ? banks : [(from + to) / 2]).map(s => Math.abs(place(x) - s))) }] : [];
        }).sort((a, b) => b.ramps.length - a.ramps.length || a.away - b.away)[0];
        if (!best) continue;
        xs = best.streets;
        ramps.push(...best.ramps);
      }
      plan.ramps = ramps;
    }
    for (const x of xs) {
      if (x !== avenue) road(x, minZ, x, maxZ, LOCAL_STREET_WIDTH);
    }
    for (const north of [true, false]) {
      const edge = north ? minZ : maxZ;
      const sign = north ? 1 : -1, standBack = highway && highwaySetback(ramps, boulevard, -sign);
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
        const clearance = (x: number, inset: number) => Math.abs(boulevard(x) - edge) - (standBack ? standBack(x + inset) : setback(x));
        const frontageLimit = Math.min(clearance(x0, 5), clearance(x1, -5));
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
          // Level where the highway is, and otherwise along the ramp. It ends short of the blocks across the side streets.
          const last = j === cuts.length - 1, ends = [x0 + 4, x1 - 4], back = standBack && last ? ends.map(standBack) : [];
          const [a, b] = ends.map((x, i) => (rise ? boulevard(x) - sign * back[i] : site.z + sign * site.d / 2) + sign * HIGHWAY_SETBACK);
          // The middle of a large site is past the drawn edge. What is inside is built in lots.
          if (large && blocks.length === first) cut.push(site);
          if (blocks.length > first) groups?.push({
            site, first, end: blocks.length, frontage: rise !== 0 && last ? sign : undefined,
            ...(Math.max(...back) > HIGHWAY_SETBACK ? { facing: { x1: ends[0], z1: a, x2: ends[1], z2: b, width: FACING_WIDTH } } : {}),
          });
        }
      }
    }
  }
  // After all others, so those draw the same numbers with these or without.
  for (const site of cut) {
    const first = blocks.length;
    blocks.push(...siteLots(site).filter(lot => pointInPolygon(boundary!, lot.x, lot.z)));
    if (blocks.length > first) groups?.push({ site, first, end: blocks.length });
  }
  const isLocal = (r: RoadSegment) => r.x1 === r.x2 && r.width === LOCAL_STREET_WIDTH
    && r.x1 > minX && r.x1 < maxX;
  const isRow = (r: RoadSegment) => r.z1 === r.z2 && r.width !== BOULEVARD_WIDTH && r.z1 > minZ && r.z1 < maxZ;
  return { roads: highway ? planLowStreets(roads, highway.low, sidewalk, isLocal) : high ? planLocalStreets(roads, corridor, boulevard, isLocal) : raised ? planCrossStreets(roads, side, avenue, isRow) : roads, blocks };
};

export const metropolisLayout = metropolisWithSites();

export { roomFor as metropolisRoom } from '../neighborhoods/plan';
/** What its lots are cut from, once the streets are final. */
export type HoodPlan = Pick<Parameters<typeof neighborhoodLots>[0], 'neighborhoods' | 'cells' | 'seed'> & { roads: RoadSegment[] };

/** A city in neighborhoods, each with streets that run its own way and a wide street wherever two meet. The main street
 * goes where it gets its bridge. Without roads there is still room for them. */
export const metropolisNeighborhoods = (amount: NeighborhoodAmount, sidewalk: number, existing: GenerateCityContext,
  city: CityWater, density?: OverpassDensity, planned?: (plan: HoodPlan) => void): LayoutFn => (bounds, excludeRoads, rng, closed = [], boundary) => {
  const seed = Math.floor(rng() * 2 ** 32), { water, waterfront: bank = [] } = city;
  const dry = (streets: RoadSegment[]) => streets.flatMap(r => clipSegmentToLand(r, closed)).flatMap(r => clipSegmentToBoundary(r, boundary));
  const junctions = metropolisJunctions(sidewalk, water, existing, density, boundary, closed, true);
  const bridged = (main: RoadSegment) => {
    const streets = [...junctions(dry([main]), bank), ...bank];
    const routes = metropolisWaterBridges(streets, water, sidewalk, existing, density, boundary, bounds);
    return metropolisLandings(routes, streets, water, sidewalk, existing).some(({ deck }) => deck.width === BOULEVARD_WIDTH);
  };
  const { neighborhoods, streets: wide, landings } = planNeighborhoods({ bounds, water, river: dividingWater(bounds, water), bridged, amount, seed,
    widths: { main: BOULEVARD_WIDTH, between: AVENUE_WIDTH, edge: 5 } });
  const { roads: local, cells } = neighborhoodStreets({ bounds, neighborhoods, landings, seed, widths: { row: 5, column: LOCAL_STREET_WIDTH },
    blocks: { central: { w: 82, d: 88 }, outer: { w: 61, d: 64 } } });
  const roads = dry([...wide, ...local]);
  planned?.({ neighborhoods, cells, seed, roads });
  return { roads: excludeRoads ? [] : roads, blocks: [] };
};

/** Where buildings stand in them, for each way they stand. */
export const metropolisLots = ({ neighborhoods, cells, seed }: HoodPlan, around: Omit<Parameters<typeof neighborhoodLots>[0], 'neighborhoods' | 'cells' | 'seed'>) =>
  neighborhoodLots({ neighborhoods, cells, seed, ...around });
