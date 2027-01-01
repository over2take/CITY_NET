import { expect, it, vi } from 'vitest';
import { buildOverpassGeometry, type OverpassPoint } from '../../utils/overpassHelpers';
import { besideFlyover, besideRamps, flyoverGround, joinFlyover, planFlyover, type Flyover } from '../v2/crossings/flyover';
import { distance, ends, overlaps, streetGraph } from '../v2/roads/network';
import { hitsStructure } from '../v2/crossings/clearance';
import { generateCity, generateCityChunked } from '../index';
import { metropolisFlyover } from '../metropolis';
import { seededRng } from '../rng';
import { pointInPolygon, pointInWater } from '../water';
import type { GenerateCityContext, GenerateCityOptions, GenerateCityResult, Obstacle, RoadSegment } from '../types';

// Where a highway fits there is one instead. These cities are about the short overpass (highway.test.ts has the choice between them).
vi.mock('../v2/crossings/highway', () => ({ planHighway: () => undefined }));

const road = (x1: number, z1: number, x2: number, z2: number, width = 5): RoadSegment => ({ x1, z1, x2, z2, width });

it.each([[50, 30, 6], [100, 80, 9]])('guards both ramps for half span %i', (halfSpan, ramp, height) => {
  const profile = { halfSpan, ramp, height, minimumHeight: 6, pillarSpacing: 12, tail: 4 };
  const route = { x1: -130, z1: 10, x2: 160, z2: 10, width: 8 };
  const avenue = { x1: 10, z1: -50, x2: 10, z2: 60, width: 6 };
  const roads = [route, avenue];
  const result = planFlyover(roads, route, avenue, profile)!;
  expect(result.deck).toEqual({
    points: [{ x: 10 - halfSpan, z: 10 }, { x: 10 + halfSpan, z: 10 }],
    width: 8, height, pillar_spacing: 12, ramp_length: ramp, ramp_length_start: ramp, ramp_length_end: ramp,
  });
  expect(result).toMatchObject({ route, halfSpan, center: { x: 10, z: 10 } });
  expect(planFlyover(roads, route, avenue, { ...profile, height: 5 })).toBeUndefined();
  expect(planFlyover(roads, route, avenue, { ...profile, ramp: halfSpan })).toBeUndefined();
  for (const sign of [-1, 1]) {
    const x = 10 + sign * 14;
    const edge = { ...avenue, x1: x, x2: x };
    expect(planFlyover([...roads, edge], route, avenue, profile)).toBeUndefined();
    const cut = { ...avenue, x1: 10 + sign * 35, x2: 10 + sign * 35 };
    expect(planFlyover([...roads, cut], route, avenue, profile)).toBeUndefined();
    const short = sign < 0 ? { ...route, x1: 10 - halfSpan } : { ...route, x2: 10 + halfSpan };
    expect(planFlyover([short, avenue], short, avenue, profile)).toBeUndefined();
    // Plain street stays between a ramp and the next street: its half, the ramp's and the tail.
    const next = (apart: number) => ({ ...avenue, x1: 10 + sign * (halfSpan + apart), x2: 10 + sign * (halfSpan + apart) });
    expect(planFlyover([...roads, next(10.9)], route, avenue, profile)).toBeUndefined();
    expect(planFlyover([...roads, next(11.1)], route, avenue, profile)).toBeDefined();
  }
});

it('leads up to a ramp from the last junction, or from just before it', () => {
  const profile = { halfSpan: 50, ramp: 30, height: 6, minimumHeight: 6, pillarSpacing: 12, tail: 4 };
  const route = road(-150, 0, 100, 0, 9), avenue = road(0, -200, 0, 200, 7);
  const links = (...more: RoadSegment[]) => {
    const [up, down] = planFlyover([route, avenue, ...more], route, avenue, profile)!.links;
    return [up.x1, up.x2, down.x1, down.x2];
  };
  // To the end of the street on the right. On the left that is too far, so the rest stays an ordinary street.
  expect(links()).toEqual([-66, -50, 50, 100]);
  // The nearest of two, and none of those under the bridge or beside it.
  expect(links(road(-90, -20, -90, 20), road(-80, 0, -80, 20), road(75, -20, 75, 0), road(20, 30, 90, 30))).toEqual([-80, -50, 50, 75]);
  // An end that stops a hair short of the street it meets goes on to it.
  expect(links(road(100.3, -20, 100.3, 20))[3]).toBeCloseTo(100.3, 9);
  expect(links(road(101, -20, 101, 20))[3]).toBe(100);
});

it('takes the raised part out of the streets, and gives the links back to them', () => {
  const route = road(-150, 0, 150, 0, 9), avenue = road(0, -200, 0, 200, 7), cross = road(-80, -50, -80, 50), roads = [avenue, route, cross];
  const flyover = planFlyover(roads, route, avenue, { halfSpan: 50, ramp: 30, height: 6, minimumHeight: 6, pillarSpacing: 12, tail: 4 }) as Flyover;
  const beside = besideFlyover(roads, flyover);
  expect(beside).toEqual([avenue, road(-150, 0, -80, 0, 9), road(66, 0, 150, 0, 9), cross]);
  expect(flyoverGround(flyover)).toEqual([road(-80, 0, -50, 0, 9), road(-50, 0, 50, 0, 9), road(50, 0, 66, 0, 9)]);
  // One piece again on each side.
  expect(joinFlyover(beside, flyover)).toEqual([avenue, road(-150, 0, -50, 0, 9), road(50, 0, 150, 0, 9), cross]);
  // Its street bends away there, is gone, or is another: the link stays a piece of its own.
  for (const changed of [road(-150, 40, -80, 0, 9), road(-150, 0, -79, 0, 9), road(-150, 0, -80, 0, 5)]) {
    expect(joinFlyover([changed], flyover)).toEqual([changed, ...flyover.links]);
  }
  // Nothing is left of a street that ends at its last junction.
  const short = road(-80, 0, 60, 0, 9), whole = planFlyover([short, avenue, cross], short, avenue, { halfSpan: 50, ramp: 30, height: 6, minimumHeight: 6, pillarSpacing: 12, tail: 4 })!;
  expect(besideFlyover([short, avenue], whole)).toEqual([avenue]);
});

it('knows which blocks look out on its ramps', () => {
  const route = road(-150, 0, 150, 0, 9), avenue = road(0, -200, 0, 200, 7);
  const flyover = planFlyover([route, avenue], route, avenue, { halfSpan: 50, ramp: 30, height: 6, minimumHeight: 6, pillarSpacing: 12, tail: 4 })!;
  const beside = (x: number, from: number) => besideRamps(flyover, { x, z: from + 25, w: 50, d: 50 });
  // The strip for the ramps is 18 wide at the crossing, and the links are 16 long.
  expect([beside(30, 18), beside(30, 30), beside(-30, -68), beside(-30, -80)]).toEqual([true, false, true, false]);
  expect([beside(105, 10), beside(130, 10)]).toEqual([true, false]);
});

const bounds = { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } };
const options = { layout: 'METROPOLIS', sectionType: 'MIXED', overpasses: true } as const;
const empty = { roads: [], locations: [] };

it('raises the boulevard if it can and else the avenue, and stands lower where there is less room', () => {
  const plan = (left: number, top: number, from = bounds, more: RoadSegment[] = []) => {
    const found = metropolisFlyover([road(left, 0, 300, 0, 9), road(0, top, 0, 300, 7), ...more], empty, from);
    return found && [found.route.width, found.halfSpan, found.deck.ramp_length, +found.deck.height.toFixed(2)];
  };
  expect(plan(-300, -300)).toEqual([9, 100, 80, 9]);
  expect(plan(-100, -300)).toEqual([9, 80, 60, 7]);
  // Its ramps are never steeper than the shortest that still clears the traffic.
  expect(plan(-82, -300)).toEqual([9, 62, 52, 6.04]);
  expect(plan(-81.9, -300)).toEqual([7, 100, 80, 9]);
  expect(plan(-81.9, -81.9)).toBeUndefined();
  // Shorter for a street in the way, down to the very shortest.
  expect(plan(-300, -300, bounds, [road(-105, -50, -105, 50)])).toEqual([9, 84, 64, 7.48]);
  expect(plan(-300, -300, bounds, [road(-81.2, -50, -81.2, 50)])).toEqual([9, 62, 52, 6.04]);
  expect(plan(-300, -300, bounds, [road(-81, -50, -81, 50)])).toEqual([7, 100, 80, 9]);
  // A city this narrow has no room beside it.
  const size = (w: number, d: number) => ({ min: { x: 0, z: 0 }, max: { x: w, z: d } });
  expect(plan(-300, -300, size(300, 239))![0]).toBe(7);
  expect(plan(-300, -300, size(239, 239))).toBeUndefined();
});

it.each([42, 731, 2026])('connects both boulevard ends and keeps pillars off the avenue for %i', seed => {
  const { roads, overpasses } = generateCity(bounds, options, empty, seededRng(seed));
  expect(overpasses).toHaveLength(1);
  const [deck] = overpasses;
  const tails = roads.filter(r => r.width === 9);
  expect(tails).toHaveLength(2);
  const [{ look, ...start }, end] = deck.points as OverpassPoint[];
  expect([start, end]).toEqual([{ eased: true, x: tails[0].x2, z: tails[0].z2 }, { x: tails[1].x1, z: tails[1].z1 }]);
  // An overpass on dry land has a smooth deck and sidewalks, and no towers.
  expect(look).toMatchObject({ style: 'plain', walk: true, lanes: 4 });
  const avenue = roads.find(r => r.width === 7)!;
  const geometry = buildOverpassGeometry(deck.points, {
    height: deck.height, width: deck.width, rampLength: deck.ramp_length, pillarSpacing: deck.pillar_spacing,
  }, roads);
  expect(geometry.pillars.length).toBeGreaterThan(0);
  expect(geometry.pillars.every(p => Math.abs(p.x - avenue.x1) > 4)).toBe(true);
  const above = geometry.tiles.filter(t => Math.abs(t.x - avenue.x1) < 8);
  expect(above.length).toBeGreaterThan(0);
  expect(above.every(t => t.y >= 8.9)).toBe(true);
});

it('judges a building beside the route by how it is turned', () => {
  const route = { x1: -200, z1: 0, x2: 200, z2: 0, width: 7 }, crossing = { x1: 0, z1: -200, x2: 0, z2: 200, width: 7 };
  const profile = { halfSpan: 50, ramp: 30, height: 6, minimumHeight: 6, pillarSpacing: 12, tail: 0 };
  const over = (o: Obstacle) => !!planFlyover([route, crossing], route, crossing, profile, { roads: [], locations: [o] });
  const slab = { x: 30, z: 12, width: 30, depth: 4 }, upright = { x: 30, z: 12, width: 4, depth: 30 };
  expect([over(slab), over({ ...slab, rotation: Math.PI / 2 })]).toEqual([true, false]);
  expect([over(upright), over({ ...upright, rotation: Math.PI / 2 })]).toEqual([false, true]);
});

it('keeps short and occupied routes at ground level, and has none unless asked, however many bridges there are', () => {
  const short = { ...bounds, max: { x: -150, z: -80 } };
  expect(generateCity(short, options, empty, seededRng(42)).overpasses).toEqual([]);
  const occupied = { ...empty, locations: [{ x: 0, z: 30, width: 100, depth: 100 }] };
  expect(generateCity(bounds, options, occupied, seededRng(42)).overpasses).toEqual([]);
  for (const more of [{ overpasses: false }, { overpasses: undefined }, { excludeRoads: true }, { layout: 'GRID' as const }]) {
    expect(generateCity(bounds, { ...options, overpassDensity: 'heavy', ...more }, empty, seededRng(42)).overpasses).toEqual([]);
  }
});

it('keeps no room for ramps in a city without roads', () => {
  const lots = (overpasses: boolean) => generateCity(bounds, { ...options, overpasses, excludeRoads: true }, empty, seededRng(42)).blocks;
  expect(lots(true)).toEqual(lots(false));
});

it('uses local clearance with the full world lists supplied by the admin panel', async () => {
  const far = { x1: 900, x2: 900, z1: -500, z2: 500, width: 6 };
  const context = {
    roads: [far],
    locations: [{ x: 220, z: 200, width: 25, depth: 30 }],
    waterBodies: [{ points: [{ x: 800, z: 0 }, { x: 850, z: 0 }, { x: 850, z: 60 }] }],
  };
  const run = (world: typeof context) => generateCityChunked(bounds, options, world, seededRng(731),
    { pause: async () => {} });
  const baseline = generateCity(bounds, options, empty, seededRng(731));
  const city = await run(context);
  expect(city.overpasses).toEqual(baseline.overpasses);
  expect(city.roads).toEqual(baseline.roads);
  const [a, b] = baseline.overpasses[0].points;
  const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2;
  const wide = async (world: Partial<typeof context>) => (await run({ ...context, ...world })).overpasses.map(o => [o.width, o.ramp_length]);
  // Where the boulevard is taken, the avenue goes over it instead, and where the middle is, nothing does.
  expect(await wide({ roads: [{ ...far, x1: x + 55, x2: x + 55 }] })).toEqual([[7, 80]]);
  expect(await wide({ locations: [{ x: x + 50, z: z + 25, width: 50, depth: 80 }] })).toEqual([[7, 80]]);
  expect(await wide({ locations: [{ x, z, width: 50, depth: 50 }] })).toEqual([]);
});

it('fits a shorter urban flyover without steepening the grade', () => {
  const compact = { min: { x: -118, z: -175 }, max: { x: 118, z: 175 } };
  const { overpasses } = generateCity(compact, options, empty, seededRng(731));
  expect(overpasses).toHaveLength(1);
  const [span] = overpasses;
  expect(span.ramp_length).toBeLessThan(80);
  expect(span.height).toBeGreaterThanOrEqual(6);
  expect((span.height + 0.2) * 1.5 / span.ramp_length).toBeLessThanOrEqual(0.180001);
});

const area = (w: number, d: number) => ({ min: { x: -w / 2, z: -d / 2 }, max: { x: w / 2, z: d / 2 } });
/** An overpass stands over dry land, and a bridge over water. */
const raisedIn = ({ overpasses, waterBodies }: GenerateCityResult) => overpasses.filter(({ points: [a, b] }) =>
  !pointInWater(waterBodies, (a.x + b.x) / 2, (a.z + b.z) / 2));

/** Whether its ground is its own, dry, and joined to its own street at both ends. */
function stands(city: GenerateCityResult, name: string) {
  const [deck] = raisedIn(city), [a, b] = deck.points, size = Math.hypot(b.x - a.x, b.z - a.z), width = deck.width;
  const at = (s: number, off = 0) => ({ x: a.x + ((b.x - a.x) * s - (b.z - a.z) * off) / size, z: a.z + ((b.z - a.z) * s + (b.x - a.x) * off) / size });
  for (let s = 0; s <= size; s += 4) for (const side of [-1, 1]) {
    const p = at(s, side * (width / 2 + 1.5));
    expect(pointInWater(city.waterBodies, p.x, p.z), name + ': over water at ' + s).toBe(false);
  }
  const feet = [a, b].map(foot => city.roads.filter(r => ends(r).some(p => distance(p, foot) < .001)));
  expect(feet.map(f => f.map(r => r.width)), name + ': its street').toEqual([[width], [width]]);
  const others = city.roads.filter(r => !feet.flat().includes(r));
  for (const [from, to] of [[0, deck.ramp_length], [size - deck.ramp_length, size]]) {
    const p = at(from), q = at(to), ramp = road(p.x, p.z, q.x, q.z, width);
    expect(others.filter(r => overlaps(ramp, r, .75)), name + ': a street under a ramp').toEqual([]);
  }
  // Only the feet of raised roads are open ends. A scrap of street too short to see is none.
  const tips = city.overpasses.flatMap(o => o.points);
  const scraps = city.roads.map(ends).filter(([p, q]) => distance(p, q) < .5).flat();
  const open = [...new Set(streetGraph(city.roads).edges.flatMap(e => [e.a, e.b]))]
    .filter(p => p.arms.length === 1 && ![...tips, ...scraps].some(t => distance(t, p) < 1));
  expect(open.map(({ x, z }) => [x, z]), name + ': loose ends').toEqual([]);
  const span = road(a.x, a.z, b.x, b.z, width);
  expect(city.buildings.filter(p => !p.parent_name && p.y + p.height / 2 > deck.height + 1 && hitsStructure(span, p)), name + ': a building through it').toEqual([]);
}

it.each([
  // One in line with the bridge of the same street, over a river's own banks.
  ['RIVER', 5, 642.39, 671.23, 9, 4], ['RIVER', 20, 642.39, 671.23, 7, 2], ['RIVER', 1, 900, 600, 9, 4],
  // A boulevard that meets the bank at half a right angle.
  ['RIVER', 379556725, 862.2, 630.14, 9, 5], ['RIVER', 2334698885, 455.25, 602.29, 7, 3],
  ['COAST', 731, 700, 600, 9, 0], ['COAST', 1485079647, 447.23, 539.76, 7, 0], ['LAKE', 2943873294, 426.57, 827.24, 9, 0],
] as const)('stands in a %s city of its own, seed %i', (water, seed, w, d, width, bridges) => {
  const city = generateCity(area(w, d), { ...options, water }, empty, seededRng(seed)), raised = raisedIn(city);
  expect(raised.map(o => o.width)).toEqual([width]);
  expect(city.overpasses).toHaveLength(bridges + 1);
  stands(city, water + ' ' + seed);
}, 20000);

/** A clover drawn by hand. */
const clover = (seed: number, w: number, d: number) => ({ points: Array.from({ length: 40 }, (_, k) => {
  const t = k / 40 * 2 * Math.PI, r = .8 + .2 * Math.sin(3 * t + seed % 7);
  return { x: w / 2 * r * Math.cos(t), z: d / 2 * r * Math.sin(t) };
}) });

it.each([
  ['COAST', 1605580708, 462.37, 846.93], ['COAST', 3816052642, 427.41, 745.36], ['NONE', 731, 600, 600],
] as const)('stands inside an area drawn by hand, on %s, seed %i', (water, seed, w, d) => {
  const boundary = clover(seed, w, d), city = generateCity(area(w, d), { ...options, water, boundary }, empty, seededRng(seed));
  const [deck] = raisedIn(city);
  expect(deck.points.every(p => pointInPolygon(boundary, p.x, p.z))).toBe(true);
  stands(city, 'drawn ' + seed);
}, 20000);

// The most valuable blocks are at the crossing, and beside the ramps they have no street on one side.
it.each([[1, 3], [2, 2], [4, 1], [9, 1], [10, 2]])('leaves room for campuses farther from the ramps, seed %i', (seed, count) => {
  const { campusLayouts = [], overpasses } = generateCity(area(700, 650), { ...options, campusLayouts: true }, empty, seededRng(seed));
  expect(overpasses).toHaveLength(1);
  expect(campusLayouts).toHaveLength(count);
}, 20000);

it('stands clear of what an earlier city left behind', () => {
  const size = area(609.67, 482.23), earlier = generateCity(size, { layout: 'METROPOLIS', sectionType: 'MIXED' }, empty, seededRng(3636616943));
  const locations = earlier.buildings.filter(p => !p.parent_name).filter((_, i) => i % 97 === 0);
  const city = generateCity(size, { ...options, water: 'RIVER' }, { roads: [], locations }, seededRng(3636616942));
  stands(city, 'left over');
  const [{ points: [a, b], width }] = raisedIn(city);
  expect(locations.length).toBeGreaterThan(3);
  expect(locations.filter(o => hitsStructure(road(a.x, a.z, b.x, b.z, width), o))).toEqual([]);
}, 20000);

it('leaves a city it has no room in as it was, down to the next random number', () => {
  const run = (context: GenerateCityContext, extra: Partial<GenerateCityOptions>) => {
    const rng = seededRng(3014551171);
    return JSON.stringify([generateCity(area(642.39, 671.23), { ...options, water: 'RIVER', ...extra }, context, rng), rng()]);
  };
  expect(run(empty, {}) === run(empty, { overpasses: false })).toBe(true);
}, 20000);
