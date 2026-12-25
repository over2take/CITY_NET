import { expect, it } from 'vitest';
import { overpassLegs } from '../../utils/overpassLook';
import { pointToSegmentDist, type OverpassPoint } from '../../utils/overpassHelpers';
import { generateCity } from '../index';
import { metropolisRaised, metropolisWithSites } from '../metropolis';
import { seededRng } from '../rng';
import type { Block, GenerateCityContext, GenerateCityOptions, GenerateCityResult, Obstacle, RoadSegment } from '../types';
import { pointInPolygon, submergedSpans, type Polygon } from '../water';
import type { SiteGroup } from '../v2/blocks/plazas';
import { apart, footprintOf, standingOn } from '../v2/crossings/clearance';
import { planHighway } from '../v2/crossings/highway';
import { overlaps } from '../v2/roads/network';

const road = (x1: number, z1: number, x2: number, z2: number, width = 5): RoadSegment => ({ x1, z1, x2, z2, width });
const empty: GenerateCityContext = { roads: [], locations: [] };
const area = (w: number, d: number) => ({ min: { x: -w / 2, z: -d / 2 }, max: { x: w / 2, z: d / 2 } });
const boulevard = road(-300, 0, 300, 0, 9), avenue = road(20, -300, 20, 300, 7);
const plan = (more: Partial<Parameters<typeof planHighway>[2]> = {}, existing = {}, route = boulevard, crossing: RoadSegment | undefined = avenue) => planHighway(route, crossing,
  { width: 14.8, height: 9, reach: 150, maxSpan: 50, atEdge: p => Math.abs(p.x) === 300, water: [], bank: 2, island: 24, turn: 40, room: 60, clear: () => true, ...more }, { ...empty, ...existing });
const pool = (from: number, to: number, slant = 0) => ({ points: [{ x: from - slant, z: -50 }, { x: to - slant, z: -50 }, { x: to + slant, z: 50 }, { x: from + slant, z: 50 }] });

it('runs above the street from one end to the other, level all the way', () => {
  expect(plan()).toEqual({
    center: { x: 20, z: 0 }, strip: road(-300, 0, 300, 0, 14.8),
    decks: [{ points: [{ x: -300, z: 0 }, { x: 300, z: 0 }], width: 14.8, height: 9, pillar_spacing: 20, ramp_length: 0, ramp_length_start: 0, ramp_length_end: 0 }],
  });
  // Room on both sides of the avenue, and both ends at the edge of the city.
  expect([plan({ reach: 280 }), plan({ reach: 281 })].map(Boolean)).toEqual([true, false]);
  for (const route of [road(-300, 0, 200, 0, 9), road(-200, 0, 300, 0, 9), road(-300, 0, 10, 0, 9)]) expect(plan({ reach: 0 }, {}, route)).toBeUndefined();

  // Nothing under it or right beside it, by how it is turned.
  const box = (x: number, z: number, width = 4, depth = 4, rotation = 0): Obstacle => ({ x, z, width, depth, rotation });
  const over = (o: Obstacle) => !!plan({}, { locations: [o] });
  expect([over(box(100, 10.3)), over(box(100, 10.5)), over(box(100, -10.3)), over(box(100, -10.5))]).toEqual([false, true, false, true]);
  expect([over(box(100, 12, 30)), over(box(100, 12, 30, 4, Math.PI / 2))]).toEqual([true, false]);
  expect([over(box(301, 0)), over(box(303, 0)), over(box(-303, 0))]).toEqual([false, true, true]);

  // Older streets may pass under it, but not where its legs would have to stand.
  const under = (...roads: RoadSegment[]) => !!plan({}, { roads });
  expect([under(road(100, -50, 100, 50, 9)), under(road(100, 9, 125, 9)), under(road(100, 9, 160, 9))]).toEqual([true, true, false]);
  expect(!!plan({ maxSpan: 90 }, { roads: [road(100, 9, 160, 9)] })).toBe(true);
});

it('goes over water on a bridge of its own, from bank to bank', () => {
  const cuts = (...water: ReturnType<typeof pool>[]) => plan({ water })?.decks.map(({ points: [a, b] }) => [a.x, b.x].map(x => +x.toFixed(1)));
  expect(cuts(pool(-200, -100))).toEqual([[-300, -202], [-202, -98], [-98, 300]]);
  // Each goes on as high and as wide where the last one ends, on the same line.
  const { decks } = plan({ water: [pool(-200, -100)] })!;
  expect(decks[1]).toMatchObject({ width: 14.8, height: 9, ramp_length: 0 });
  expect(decks[1].points).toEqual([decks[0].points[1], decks[2].points[0]]);
  expect(decks[2].points[1]).toEqual({ x: 300, z: 0 });
  // Along a slanted bank, by the side that is over the water the longest: 7.4 out, at 45 degrees.
  expect(cuts(pool(-200, -100, 50))).toEqual([[-300, -209.4], [-209.4, -90.6], [-90.6, 300]]);
  // An island as long as it takes to stand on, and one that isn't.
  expect(cuts(pool(-200, -100), pool(-72, 0))).toEqual([[-300, -202], [-202, -98], [-98, -74], [-74, 2], [2, 300]]);
  expect(cuts(pool(-73, 0), pool(-200, -100))).toEqual([[-300, -202], [-202, 2], [2, 300]]);
  // It starts and ends on land.
  expect([cuts(pool(-274, -200)), cuts(pool(-275, -200)), cuts(pool(200, 274)), cuts(pool(200, 275)), cuts(pool(200, 320))].map(Boolean)).toEqual([true, false, true, false, false]);
});

it('keeps clear of a bank it does not cross', () => {
  const seen: RoadSegment[] = [], water = [pool(-150, -50)];
  plan({ water, clear: strip => { seen.push(strip); return true; } });
  // 40 from each bank it crosses, and all the way to the edge of the city. Over the water it needs no room for a street.
  expect(seen).toEqual([road(-300, 0, -192, 0, 60), road(-112, 0, -88, 0, 18.8), road(-8, 0, 300, 0, 60)].map(r => ({ ...r, x1: expect.closeTo(r.x1), x2: expect.closeTo(r.x2) })));
  for (const at of [0, 1, 2]) {
    let n = 0;
    expect(plan({ water, clear: () => n++ !== at })).toBeUndefined();
  }
  // One that is all banks has no such stretch.
  expect(plan({ water: [pool(-150, -80)], clear: strip => strip.width === 60 })).toBeDefined();
});

it('has its middle halfway along where no wide street crosses it', () => {
  expect(planHighway(boulevard, undefined, { width: 14.8, height: 9, reach: 300, maxSpan: 50, atEdge: () => true, water: [], bank: 2, island: 24, turn: 40, room: 60, clear: () => true }, empty)?.center).toEqual({ x: 0, z: 0 });
});

it('goes above the boulevard of a city with room for it, and else one street goes over the other', () => {
  const kind = (w: number, water: Parameters<typeof metropolisRaised>[3] = undefined, d = 600) => {
    const raised = metropolisRaised([road(-w / 2, 0, w / 2, 0, 9), road(0, -d / 2, 0, d / 2, 7), road(-w / 2, 60, w / 2, 60)], empty, area(w, d), water);
    return raised.highway ? 'highway' : raised.flyover ? 'overpass' : 'none';
  };
  expect([kind(600), kind(300), kind(299), kind(100, undefined, 200)]).toEqual(['highway', 'highway', 'overpass', 'none']);
  // Along a bank the boulevard moves aside for the street by the water.
  const lake = (z: number) => ({ outside: [], water: [{ points: [{ x: -200, z }, { x: -100, z }, { x: -100, z: z + 50 }, { x: -200, z: z + 50 }] }] });
  expect([kind(600, lake(29)), kind(600, lake(31)), kind(600, lake(-79)), kind(600, lake(-81))]).toEqual(['overpass', 'highway', 'overpass', 'highway']);
  // The boulevard stops at water, and the highway goes on over it.
  const river = { outside: [], water: [pool(-150, -60)] }, parts = [road(35, 0, 300, 0, 9), road(-300, 0, -165, 0, 9)];
  const over = metropolisRaised([...parts, road(120, -300, 120, 300, 7)], empty, area(600, 600), river).highway;
  expect(over?.decks.map(({ points: [a, b] }) => [a.x, b.x])).toEqual([[-300, -152], [-152, -58], [-58, 300]]);
  expect(over?.strip).toEqual(road(-300, 0, 300, 0, 14.8));
  expect(over?.center).toEqual({ x: 120, z: 0 });
  // Not across what an area drawn by hand leaves out.
  const notch = { outside: [[{ x: -150, z: -50 }, { x: -60, z: -50 }, { x: -60, z: 50 }, { x: -150, z: 50 }]], water: [] };
  expect(metropolisRaised([...parts, road(120, -300, 120, 300, 7)], empty, area(600, 600), notch).highway).toBeUndefined();
  // An area drawn by hand has its edge inside those bounds.
  const drawn = (x: number) => ({ water: [], outside: [[{ x: -400, z: -400 }, { x, z: -400 }, { x, z: 400 }, { x: -400, z: 400 }], [{ x: 400, z: -400 }, { x: -x, z: -400 }, { x: -x, z: 400 }, { x: 400, z: 400 }]] });
  const inside = (x: number) => !!metropolisRaised([road(-200, 0, 200, 0, 9), road(0, -200, 0, 200, 7)], empty, area(600, 600), drawn(x)).highway;
  expect([inside(-207), inside(-211), inside(-193)]).toEqual([true, false, true]);
});

it('has the blocks stand back from it all along', () => {
  const near = (highway: boolean) => {
    const groups: SiteGroup[] = [], bounds = area(700, 600);
    metropolisWithSites(groups, highway ? roads => metropolisRaised(roads, empty, bounds) : undefined)(bounds, false, () => .5);
    // The boulevard is at 42. The nearest block on each side, in each part of the city.
    return [-300, -90, 30, 200, 330].map(x => [true, false].map(north => +Math.min(...groups.map(({ site: s }) =>
      Math.abs(s.x - x) <= s.w / 2 && (s.z < 42) === north ? Math.abs(s.z - 42) - s.d / 2 : Infinity)).toFixed(2)));
  };
  expect(near(false)).toEqual(Array(5).fill([6, 6]));
  expect(near(true)).toEqual(Array(5).fill([9, 9]));
});

const options = { layout: 'METROPOLIS', sectionType: 'MIXED', overpasses: true } as const;
const pointInAny = (bodies: Polygon[], p: { x: number; z: number }) => bodies.some(b => pointInPolygon(b, p.x, p.z));
const piecesOf = (city: GenerateCityResult) => city.overpasses.filter(o => o.ramp_length === 0);
/** All of it, from one end to the other. */
const highwayOf = (city: GenerateCityResult) => {
  const pieces = piecesOf(city);
  return pieces.length ? { ...pieces[0], points: [pieces[0].points[0], pieces[pieces.length - 1].points[1]] } : undefined;
};

/** Its ground is its own, but for the open street along the middle and those that cross it. */
function stands(city: GenerateCityResult, name: string) {
  const deck = highwayOf(city)!, [a, b] = deck.points, strip = { ...road(a.x, a.z, b.x, b.z), width: deck.width };
  const ground = footprintOf(strip, 0), length = Math.hypot(b.x - a.x, b.z - a.z);
  expect(city.buildings.filter(p => !apart(ground, standingOn(p))).map(p => p.name), name + ': under it').toEqual([]);
  // Its pieces go on into each other, and every other one is a bridge.
  const pieces = piecesOf(city), lengths = pieces.map(({ points: [p, q] }) => Math.hypot(q.x - p.x, q.z - p.z));
  pieces.slice(1).forEach(({ points: [p] }, i) => expect(p, name).toMatchObject({ x: pieces[i].points[1].x, z: pieces[i].points[1].z }));
  expect(pieces.length % 2, name).toBe(1);
  // The boulevard is all there, in the middle of it, but for where that crosses water.
  const side = (x: number, z: number) => Math.abs((x - a.x) * (b.z - a.z) - (z - a.z) * (b.x - a.x)) / length;
  const below = city.roads.filter(r => r.width === 9);
  expect(Math.max(...below.flatMap(r => [side(r.x1, r.z1), side(r.x2, r.z2)])), name + ': the street below').toBeLessThan(.01);
  const dry = lengths.filter((_, i) => i % 2 === 0).reduce((sum, n) => sum + n, 0), street = below.reduce((sum, r) => sum + Math.hypot(r.x2 - r.x1, r.z2 - r.z1), 0);
  if (pieces.length === 1) expect(street, name + ': the street below').toBeCloseTo(length, 0);
  else {
    expect(street, name + ': the street below').toBeLessThan(dry + 1);
    expect(street, name + ': the street below').toBeGreaterThan(dry - 20 * (pieces.length - 1));
  }
  // Its legs stand at the edges of that street's sidewalks, and no stretch is without for long.
  pieces.forEach(({ points: [p, q] }, k) => {
    const legs = overpassLegs([{ ...p, y: 9 }, { ...q, y: 9 }], deck.width, city.roads, []);
    // A street along the bank may run a little beside its middle, and they stand clear of that one too.
    if (pieces.length === 1) expect(legs.side, name).toBeCloseTo(6.65, 2);
    else if (k % 2 === 0) expect(legs.side - 6.65, name).toBeGreaterThan(-.01);
    expect(legs.side, name).toBeLessThan(7.4);
    expect(Math.max(...[...legs.at, lengths[k]].map((s, i) => s - (legs.at[i - 1] ?? 0))), name + ': legs').toBeLessThan(50);
  });
  return deck;
}

it.each([['NONE', 5137, 700, 700], ['NONE', 4, 640, 560], ['NONE', 731, 480, 460], ['COAST', 2816700282, 503.48, 361.97], ['LAKE', 1004576064, 392.63, 652.69]] as const)(
  'stands in a %s city, seed %i', (water, seed, w, d) => {
    const run = (more: Partial<GenerateCityOptions> = {}) => {
      const rng = seededRng(seed);
      return { city: generateCity(area(w, d), { ...options, water, parkingGarages: true, streetLots: true, campusLayouts: true, openCourts: true, ...more }, empty, rng), next: rng() };
    };
    const { city, next } = run(), deck = stands(city, water + ' ' + seed);
    expect(deck).toMatchObject({ width: 14.8, height: 9, ramp_length_start: 0, ramp_length_end: 0 });
    // From one edge to the other. Four lanes, and nowhere for a sidewalk to go.
    expect(deck.points.map(p => Math.abs(p.x))).toEqual([w / 2, w / 2]);
    const [first]: OverpassPoint[] = deck.points;
    expect(first.eased).toBeUndefined();
    expect(first.look).toMatchObject({ style: 'plain', walk: false, lanes: 4 });
    expect(run()).toEqual({ city, next });
  }, 20000);

it.each([['RIVER', 3014551171, 642.39, 671.23, 3], ['RIVER', 50271532, 449.74, 888.92, 3], ['RIVER', 664191052, 559.66, 682.99, 3], ['LAKE', 3134562008, 543.75, 494.86, 3]] as const)(
  'crosses the water of a %s city, seed %i', (water, seed, w, d, pieces) => {
    const run = () => {
      const rng = seededRng(seed);
      return { city: generateCity(area(w, d), { ...options, water, campusLayouts: true, openCourts: true, overpassDensity: 'normal' }, empty, rng), next: rng() };
    };
    const { city, next } = run(), name = water + ' ' + seed, decks = piecesOf(city), bodies = city.waterBodies;
    stands(city, name);
    expect(run()).toEqual({ city, next });
    expect(decks).toHaveLength(pieces);
    decks.forEach(({ points: [a, b], width }, i) => {
      const wet = submergedSpans(bodies, { x1: a.x, z1: a.z, x2: b.x, z2: b.z, width }), [start]: OverpassPoint[] = [a];
      // Only the bridges are over water, with their ends on land.
      expect(wet.length > 0, name).toBe(i % 2 === 1);
      expect(start.look, name).toMatchObject({ walk: false, lanes: 4 });
      if (i % 2) expect(pointInAny(bodies, a) || pointInAny(bodies, b), name).toBe(false);
      else expect(start.look?.style, name).toBe('plain');
    });
    // No street and no other bridge under it there: they stop at the banks, or cross somewhere else.
    const under = footprintOf({ ...road(decks[1].points[0].x, decks[1].points[0].z, decks[1].points[1].x, decks[1].points[1].z), width: 14.8 }, 0);
    expect(city.overpasses.filter(o => o.ramp_length > 0 && !apart(under, footprintOf({ ...road(o.points[0].x, o.points[0].z, o.points[1].x, o.points[1].z), width: o.width }, 0))), name).toEqual([]);
    expect(city.roads.filter(r => submergedSpans(bodies, r).length), name).toEqual([]);
  }, 20000);

it('leaves what stands beside it as tall as it is', () => {
  const { buildings, overpasses: [{ points: [a, b], width, height }] } = generateCity(area(700, 700), options, empty, seededRng(5137));
  // What is under a deck is cut down below it, going by its longest side, so a wide building next to this one would be too.
  const wide = buildings.filter(p => !p.parent_name && pointToSegmentDist(p.x, p.z, a.x, a.z, b.x, b.z) < (width + Math.max(p.width, p.depth)) / 2);
  expect(Math.max(...wide.map(p => p.y + p.height))).toBeGreaterThan(height);
});

// Straight across, and at a slant. The blocks beside it are farther from the street than any other.
it.each([[55, [2, 2, 2]], [42, [2, 0, 4]], [27, [0, 1, 1]]] as const)('has campuses, courts and rows of buildings facing it, seed %i', (seed, beside) => {
  const city = generateCity(area(700, 700), { ...options, campusLayouts: true, openCourts: true, alleysEnabled: true }, empty, seededRng(seed));
  const [a, b] = stands(city, 'seed ' + seed).points, grade = (b.z - a.z) / (b.x - a.x), off = (x: number, z: number) => Math.abs(a.z + (x - a.x) * grade - z);
  const near = (sites: { site: Block }[] = []) => sites.filter(({ site: q }) => Math.min(...[-1, 1].map(s => off(q.x + s * q.w / 2, q.z) - q.d / 2)) < 11).length;
  const facing = city.buildings.filter(p => /^gen_(row|open|campus)_/.test(p.temp_block_id ?? ''));
  const rows = new Set(facing.filter(p => p.temp_block_id!.startsWith('gen_row_') && off(p.x, p.z) < 40).map(p => p.temp_block_id!.split('_')[2]));
  expect([near(city.campusLayouts), near(city.openCourts), rows.size]).toEqual(beside);
  // Their fronts stand at the edge of the blocks, 9 from its middle and 1.6 from the road above.
  const turn = Math.hypot(1, grade), closest = Math.min(...facing.map(standingOn).map(({ x, z, axes }) =>
    off(x, z) / turn - axes.reduce((sum, p) => sum + p.radius * Math.abs(p.z - p.x * grade) / turn, 0)));
  expect(closest).toBeGreaterThan(8.99);
  expect(closest).toBeLessThan(10);
});

it('is there only with OVERPASSES on, in a city with streets', () => {
  const run = (more: Partial<GenerateCityOptions>) => generateCity(area(700, 600), { ...options, ...more }, empty, seededRng(42));
  expect(highwayOf(run({}))).toBeDefined();
  for (const more of [{ overpasses: false }, { overpasses: undefined }, { excludeRoads: true }]) expect(run(more).overpasses).toEqual([]);
  // Too narrow for its ramps. The one overpass has its own.
  const { overpasses } = generateCity(area(236, 350), options, empty, seededRng(731));
  expect(overpasses.map(o => o.ramp_length > 0)).toEqual([true]);
});

it('stands inside an area drawn by hand', () => {
  const points = [{ x: -260, z: -280 }, { x: 290, z: -240 }, { x: 240, z: 270 }, { x: -300, z: 230 }];
  const city = generateCity(area(600, 600), { ...options, boundary: { points } }, empty, seededRng(12)), [a, b] = stands(city, 'drawn').points;
  // It reaches the street along the edge on both sides.
  for (const [p, [q, r]] of [[a, [points[3], points[0]]], [b, [points[1], points[2]]]] as const) {
    const off = Math.abs((p.x - q.x) * (r.z - q.z) - (p.z - q.z) * (r.x - q.x)) / Math.hypot(r.x - q.x, r.z - q.z);
    expect(off).toBeLessThan(9);
  }
  // With a river in it as well, which it crosses, one arm of it or two.
  for (const [seed, pieces] of [[15, 3], [31, 5]]) {
    const wet = generateCity(area(600, 600), { ...options, water: 'RIVER', boundary: { points } }, empty, seededRng(seed));
    stands(wet, 'drawn ' + seed);
    expect(piecesOf(wet)).toHaveLength(pieces);
  }
});

// At a slanted edge each of these once pulled the end of the street below aside, for a better corner there.
it.each([
  ['the end aimed at the street along the edge', 1024324814, 896, 760, [445, 0, 414, 114, 339, 209, 233, 273, 115, 301, 0, 295, -100, 262, -179, 209, -236, 146, -272, 75,
    -289, 0, -284, -78, -255, -157, -198, -231, -112, -291, 0, -328, 127, -330, 252, -294, 357, -220, 425, -117]],
  ['the end moved to the next corner', 254834255, 738, 742, [-333, -323, 347, -319, 365, 330, -328, 319]],
  ['the end cut off at the edge', 852808105, 564, 594, [248, 0, 209, 50, 170, 86, 141, 118, 121, 160, 97, 212, 57, 264, 0, 293, -62, 286, -112, 245, -141, 186, -153, 129, -162, 82, -182, 44,
    -213, 0, -240, -58, -246, -125, -220, -185, -166, -220, -103, -225, -46, -210, 0, -193, 41, -187, 88, -192, 147, -194, 208, -174, 253, -128, 267, -64]],
] as const)('keeps the street below in its place in a drawn area: %s', (name, seed, w, d, flat) => {
  const points = Array.from({ length: flat.length / 2 }, (_, i) => ({ x: flat[2 * i], z: flat[2 * i + 1] }));
  stands(generateCity(area(w, d), { ...options, boundary: { points } }, empty, seededRng(seed)), name);
});

it('is built beside an earlier city, and gives way to what is left in its own area', () => {
  const west = generateCity(area(600, 500), options, empty, seededRng(9)), shift = 600;
  const moved = { roads: west.roads.map(r => ({ ...r, x1: r.x1 - shift, x2: r.x2 - shift })), locations: west.buildings.filter(p => !p.parent_name).map(p => ({ ...p, x: p.x - shift })) };
  const city = generateCity(area(600, 500), options, moved, seededRng(8)), { points: [a, b] } = stands(city, 'beside');
  expect([a.x, b.x]).toEqual([-300, 300]);
  const kept = { x: -200, z: a.z + (b.z - a.z) / 6 + 4, width: 6, depth: 6 };
  const again = generateCity(area(600, 500), options, { roads: [], locations: [kept] }, seededRng(8));
  expect(highwayOf(again)).toBeUndefined();
  expect(again.overpasses).toHaveLength(1);
});

it('leaves the crossing streets where they pass under it', () => {
  const { roads, overpasses: [{ points: [a, b] }] } = generateCity(area(700, 600), options, empty, seededRng(42));
  const line = road(a.x, a.z, b.x, b.z, 9), meets = roads.filter(r => r.width !== 9 && overlaps(line, r, 0));
  // Every local street of both halves reaches the boulevard, and the avenue does.
  expect(new Set(meets.map(r => Math.round(r.x1))).size).toBeGreaterThan(8);
  expect(meets.some(r => r.width === 7)).toBe(true);
});
