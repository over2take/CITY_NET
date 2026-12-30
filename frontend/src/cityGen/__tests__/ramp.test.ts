import { describe, expect, it } from 'vitest';
import { elevationAt, pointToSegmentDist, sampleOverpassPath, type OverpassPoint, type OverpassRow } from '../../utils/overpassHelpers';
import { overpassLegs } from '../../utils/overpassLook';
import { isRamp, rampJoins } from '../../utils/ramps';
import { raisedJunctions } from '../../utils/raisedJunctions';
import { generateCity } from '../index';
import { metropolisFacing, metropolisRaised, metropolisWithSites } from '../metropolis';
import { seededRng } from '../rng';
import type { GenerateCityContext, GenerateCityOptions, GenerateCityResult, Obstacle, RawBuilding, RoadSegment } from '../types';
import { submergedSpans, type Polygon } from '../water';
import type { SiteGroup } from '../v2/blocks/plazas';
import { bridgeAccess } from '../v2/crossings/bridge';
import { apart, cornersOf, footprintOf, standingOn } from '../v2/crossings/clearance';
import { descent, makeWay, planRamp, rampEdge, type RaisedRoad, type Ramp } from '../v2/crossings/ramp';

/** The ramps of a highway: where one fits, what gives way to it, and that each stands in a whole city. */

const road = (x1: number, z1: number, x2: number, z2: number, width = 5) => ({ x1, z1, x2, z2, width });
const near = (r: RoadSegment) => ({ ...Object.fromEntries((['x1', 'z1', 'x2', 'z2'] as const).map(k => [k, expect.closeTo(r[k], 1)])), width: r.width });
const LONG = 1.5 * 9.2 / .18;
const highway: RaisedRoad = { strip: road(-300, 0, 300, 0, 14.8), height: 9, land: [0, 600], level: [83, 517] }, avenue = road(20, -300, 20, 300, 7);
const profile = { width: 4.4, out: 16.5, foot: [8, 20] as [number, number], maxGrade: .18, headroom: 5, sidewalk: 1.5 };
type Around = Parameters<typeof planRamp>[5];
const plan = (side: 1 | -1, way: 1 | -1, around: Partial<Around> = {}, more: Partial<RaisedRoad> = {}, street = avenue, changed = {}) =>
  planRamp({ ...highway, ...more }, street, side, way, { ...profile, ...changed }, { streets: [], buildings: [], water: [], outside: [], ...around });
const box = (x: number, z: number, w = 4, d = 4): Polygon => ({ points: [{ x: x - w / 2, z: z - d / 2 }, { x: x + w / 2, z: z - d / 2 }, { x: x + w / 2, z: z + d / 2 }, { x: x - w / 2, z: z + d / 2 }] });

describe('one ramp', () => {
  it('leaves the edge of its road and comes down beside the street, at the same place from both sides', () => {
    const ramp = plan(1, 1)!, [top, foot] = ramp.deck.points as OverpassPoint[];
    // Its foot is as near as its low end and the sidewalk let it be, and the slope is as long as the highway's own.
    expect(ramp.link).toEqual(near(road(20, 16.5, 28, 15.85, 4.4)));
    expect([foot.x, foot.z]).toEqual([ramp.link.x2, ramp.link.z2]);
    expect(Math.hypot(top.x - foot.x, top.z - foot.z)).toBeCloseTo(LONG);
    expect(ramp.deck).toMatchObject({ width: 4.4, height: 9, ramp_length_start: 0, ramp_length_end: expect.closeTo(LONG), points: [{ eased: true, look: { style: 'plain', walk: false, lanes: 1 } }, {}] });
    // A street fits under it 42 up from the foot, and all of its ground goes on 30 past where it parts from its road.
    expect(ramp.low).toMatchObject({ x1: foot.x, z1: foot.z, width: 4.4 });
    expect(Math.hypot(ramp.low.x2 - foot.x, ramp.low.z2 - foot.z)).toBeCloseTo(42);
    expect(Math.hypot(ramp.ground.x2 - top.x, ramp.ground.z2 - top.z)).toBeCloseTo(30);
    expect([ramp.ground.x1, ramp.ground.z1]).toEqual([20, 16.5]);
    expect([plan(1, -1), plan(-1, 1), plan(-1, -1)].map(r => [r!.link.x1, r!.link.z1])).toEqual([[20, 16.5], [20, -16.5], [20, -16.5]].map(p => p.map(n => expect.closeTo(n))));
  });

  it('has cars come down before the street and go up after it', () => {
    const rows = [{ id: 1, points: [{ x: -300, z: 0 }, { x: 300, z: 0 }], width: 14.8, height: 9, ramp_length: 0, ramp_length_start: 0, ramp_length_end: 0, pillar_spacing: 20 },
      ...([[1, -1], [1, 1], [-1, -1], [-1, 1]] as const).map(([side, way], i) => ({ id: i + 2, ...plan(side, way)!.deck }))] as OverpassRow[];
    // East on its south side and west on its north side.
    expect(rampJoins(rows).map(j => [j.along.x < 0 ? 'east of it' : 'west of it', j.off])).toEqual([['west of it', true], ['east of it', false], ['west of it', false], ['east of it', true]]);
    for (const { inner } of rampJoins(rows)) expect(Math.abs(inner.z)).toBeCloseTo(7.4);
  });

  it('fits a road and a street at any slant', () => {
    const strip = road(-300, 60, 300, -60, 14.8), street = road(-10, -300, 30, 300, 4), length = Math.hypot(600, 120);
    for (const side of [1, -1] as const) for (const way of [1, -1] as const) {
      const ramp = plan(side, way, {}, { strip, land: [0, length], level: [83, length - 83] }, street)!;
      expect(pointToSegmentDist(ramp.link.x1, ramp.link.z1, street.x1, street.z1, street.x2, street.z2)).toBeLessThan(.001);
      expect(pointToSegmentDist(ramp.link.x1, ramp.link.z1, strip.x1, strip.z1, strip.x2, strip.z2)).toBeCloseTo(16.5);
      expect(apart(footprintOf(ramp.low, 0), footprintOf(street, 1.5))).toBe(true);
      expect(rampJoins([{ id: 1, points: [{ x: -300, z: 60 }, { x: 300, z: -60 }], width: 14.8, height: 9, ramp_length: 0, pillar_spacing: 20 }, { id: 2, ...ramp.deck }] as OverpassRow[])).toHaveLength(1);
    }
  });

  it('leaves its road where that is level and over land, all the way to where it starts to widen', () => {
    // From the street at 320 it is at 435 where it starts, with half of its own width.
    const fits = (more: Partial<RaisedRoad>, way: 1 | -1 = 1) => !!plan(1, way, {}, more);
    expect([fits({ level: [83, 437.5] }), fits({ level: [83, 436] })]).toEqual([true, false]);
    expect([fits({ level: [202.5, 517] }, -1), fits({ level: [204, 517] }, -1)]).toEqual([true, false]);
    expect([fits({ land: [0, 437.5] }), fits({ land: [0, 436] })]).toEqual([true, false]);
    // A street on another stretch of land has none on this one.
    expect([fits({ land: [319, 600] }), fits({ land: [321, 600] })]).toEqual([true, false]);
    expect(plan(1, 1, {}, {}, road(20, 5, 20, 300, 7))).toBeUndefined();
  });

  it('meets its street where some of that is left on both sides', () => {
    const until = (z: number) => !!plan(1, 1, {}, {}, road(20, -300, 20, z, 7));
    expect([until(20.3), until(20.1)]).toEqual([true, false]);
    expect([!!plan(-1, 1, {}, {}, road(20, -20.3, 20, 300, 7)), !!plan(-1, 1, {}, {}, road(20, -20.1, 20, 300, 7))]).toEqual([true, false]);
  });

  it('has its foot farther out where that keeps its low end clear, up to a limit', () => {
    const foot = (around: Partial<Around>) => { const r = plan(1, 1, around); return r && Math.hypot(r.link.x2 - 20, r.link.z2 - 16.5); };
    expect(foot({})).toBeCloseTo(8);
    // A wider street, with its sidewalk.
    const wide = plan(1, 1, {}, {}, { ...avenue, width: 21 })!;
    expect(Math.hypot(wide.link.x2 - 20, wide.link.z2 - 16.5)).toBeCloseTo(12.5);
    expect(plan(1, 1, {}, {}, { ...avenue, width: 38 })).toBeUndefined();
    // Another street close by, water, or a building anywhere under it.
    expect(foot({ streets: [road(60, 0, 60, 300)] })).toBeUndefined();
    expect(foot({ streets: [road(78, 0, 78, 300)] })).toBeCloseTo(8);
    expect(foot({ streets: [road(74, 0, 74, 300)] })).toBeUndefined();
    expect(foot({ water: [box(60, 13)] })).toBeUndefined();
    expect(foot({ water: [box(100, 10)] })).toBeCloseTo(8);
    // Its middle runs at 13 there, and it is half of 4.4 wide with 1.5 to spare.
    for (const z of [17.5, 9]) expect(foot({ water: [box(60, z)] }), 'water at ' + z).toBeUndefined();
    for (const z of [19.5, 7]) expect(foot({ water: [box(60, z)] }), 'water at ' + z).toBeCloseTo(8);
    expect(foot({ outside: [box(100, 10)] })).toBeUndefined();
    const stands = (x: number, z: number): Obstacle => ({ x, z, width: 4, depth: 4 });
    expect(foot({ buildings: [stands(100, 11)] })).toBeUndefined();
    expect(foot({ buildings: [stands(130, 9)] })).toBeUndefined();
    expect(foot({ buildings: [stands(100, 20)] })).toBeCloseTo(8);
  });
});

it('comes down no steeper than it may, and says from where a street fits under it', () => {
  const { ramp, climb } = descent(9, .18, 5), up = (s: number) => elevationAt(s, 2 * ramp, 9, ramp, false, false, ramp, ramp, true);
  expect([ramp, climb]).toEqual([expect.closeTo(LONG), 42]);
  expect([up(41.5) < 5, up(42) >= 5]).toEqual([true, true]);
  const steepest = Math.max(...Array.from({ length: 700 }, (_, i) => (up((i + 1) / 10) - up(i / 10)) * 10));
  expect(steepest).toBeGreaterThan(.179);
  expect(steepest).toBeLessThan(.1801);
});

describe('the streets beside one with ramps', () => {
  /** A ramp whose low end reaches from the one place to the other. */
  const ramp = (from: number, to: number) => ({ low: road(from, 0, to, 0, 4.4) }) as Ramp;
  const way = (streets: number[], at: number, ramps: Ramp[], room: [number, number] = [0, 1000]) => { const made = makeWay(streets, at, ramps, room, 24, 3.5); return [made.streets, made.ramps.length]; };

  it('move to where it is high enough to pass under, and no others', () => {
    expect(way([0, 100, 160, 300, 400], 1, [ramp(108, 170)])).toEqual([[0, 100, 173.5, 300, 400], 1]);
    expect(way([0, 100, 240, 300, 400], 2, [ramp(232, 90)])).toEqual([[0, 86.5, 240, 300, 400], 1]);
    // Those already far enough stay.
    expect(way([0, 100, 174, 300], 1, [ramp(108, 170)])).toEqual([[0, 100, 174, 300], 1]);
    expect(way([0, 100, 160, 300], 1, [])).toEqual([[0, 100, 160, 300], 0]);
    // The farther of two.
    expect(way([0, 100, 160, 300], 1, [ramp(108, 170), ramp(108, 175)])).toEqual([[0, 100, 178.5, 300], 2]);
  });

  it('stay where there is no room to move, and then there is no ramp', () => {
    expect(way([0, 100, 160, 197.5], 1, [ramp(108, 170)])).toEqual([[0, 100, 173.5, 197.5], 1]);
    expect(way([0, 100, 160, 197.4], 1, [ramp(108, 170)])).toEqual([[0, 100, 160, 197.4], 0]);
    expect(way([0, 100, 160, 300], 1, [ramp(108, 170)], [0, 173.4])).toEqual([[0, 100, 160, 300], 0]);
    expect(way([0, 90, 160, 300], 2, [ramp(152, 90)], [87, 300])).toEqual([[0, 90, 160, 300], 0]);
    // The edges of the city, and the avenue.
    expect(way([0, 100, 160], 1, [ramp(108, 170)])).toEqual([[0, 100, 160], 0]);
    expect(way([0, 100, 160], 1, [ramp(92, 10), ramp(108, 150)])).toEqual([[0, 100, 160], 2]);
    expect(way([20, 100, 260], 1, [ramp(92, 10), ramp(108, 150)])).toEqual([[20, 100, 260], 1]);
  });
});

it('has its outer edge that far from its road, all along', () => {
  // From 16.5 down to 9.6, beside a road that rises 1 in 10.
  const level = rampEdge(road(0, 16.5, 100, 9.6, 4.4), () => 0), below = rampEdge(road(0, -16.5, -100, -9.6, 4.4), () => 0), slanted = rampEdge(road(0, 16.5, 100, 19.6, 4.4), x => x / 10);
  expect([level(0), level(100)]).toEqual([18.7, 11.8].map(n => expect.closeTo(n, 1)));
  expect([below(0), below(-100)]).toEqual([18.7, 11.8].map(n => expect.closeTo(n, 1)));
  expect([slanted(0), slanted(100)]).toEqual([18.7, 11.8].map(n => expect.closeTo(n, 1)));
});

it('has its street end as any other that comes down, its foot on the far side of it', () => {
  const ramp = plan(1, 1)!, access = bridgeAccess([], [ramp]);
  expect(access.links).toEqual([ramp.link]);
  expect(access.mouths).toEqual([{ x: ramp.link.x1, z: ramp.link.z1 }]);
  expect(access.reserved).toEqual([ramp.link, ramp.low]);
});

/** The market under a ramp stands clear of it (rampMarket.test.ts). */
const isStall = (p: RawBuilding) => !!p.temp_block_id?.startsWith('gen_stall_');
const empty: GenerateCityContext = { roads: [], locations: [] };
const area = (w: number, d: number) => ({ min: { x: -w / 2, z: -d / 2 }, max: { x: w / 2, z: d / 2 } });

describe('the ramps of a layout', () => {
  const streets = [road(-300, 0, 300, 0, 9), road(20, -300, 20, 300, 7)];
  const raised = (roads = streets, placed?: Ramp[]) => metropolisRaised(roads, 1.5, empty, area(600, 600), undefined, placed);

  it('are four at the avenue, and more at any other street that is asked for', () => {
    const { ramps, rampsAt } = raised();
    expect(ramps!.map(r => [Math.sign(r.ground.x2 - 20), Math.sign(r.link.z1)])).toEqual([[-1, -1], [-1, 1], [1, -1], [1, 1]]);
    expect([rampsAt!(road(-60, -300, -60, 300, 4)).length, rampsAt!(road(-150, -300, -150, 300, 4)).length, rampsAt!(road(-150, 40, -150, 300, 4)).length]).toEqual([4, 2, 0]);
  });

  it('stay once the streets are final if they still end at one, clear of the others', () => {
    const { ramps } = raised(), left = (...more: RoadSegment[]) => raised([...streets, ...more], ramps).ramps!.length;
    expect(left()).toBe(4);
    // Those that aren't placed again don't come back.
    expect(raised(streets, []).ramps).toEqual([]);
    // One that runs under a low end, or meets the avenue right beside a place where two of them do.
    expect([left(road(50, 5, 50, 300)), left(road(90, 5, 90, 300))]).toEqual([3, 4]);
    expect([left(road(20, 24, 200, 24)), left(road(20, 25, 200, 25))]).toEqual([2, 4]);
    // The avenue has moved away.
    expect(raised([streets[0], road(20, -300, 20, 0, 7), road(23, 0, 23, 300, 7)], ramps).ramps!.map(r => Math.sign(r.link.z1))).toEqual([-1, -1]);
  });

  // Straight from the layout, before anything else is moved. A river beside the avenue has them at ordinary streets.
  it.each([['dry', []], ['by a river', [box(-40, 0, 60, 900)]]] as [string, Polygon[]][])('pass over the streets of theirs, as those moved for them or they were left out: %s', (_, water) => {
    let some = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const bounds = area(380 + 12 * seed, 500), city = { water, outside: [], waterfront: [] }, got: { plan?: ReturnType<typeof metropolisRaised> } = {}, rng = seededRng(seed);
      const { roads } = metropolisWithSites([], wide => got.plan = metropolisRaised(wide, 1.5, empty, bounds, city), 1.5)(bounds, false, rng, water);
      const { ramps } = got.plan!;
      if (!ramps?.length) continue;
      some++;
      expect(metropolisRaised(roads, 1.5, empty, bounds, city, ramps).ramps, 'seed ' + seed).toEqual(ramps);
    }
    expect(some).toBeGreaterThan(20);
  });

  it('have the blocks beside them stand back for them, and face the edge of that', () => {
    const groups: SiteGroup[] = [], bounds = area(700, 600), got: { plan?: ReturnType<typeof metropolisRaised> } = {};
    metropolisWithSites(groups, wide => got.plan = metropolisRaised(wide, 1.5, empty, bounds), 1.5)(bounds, false, () => .5);
    const { ramps } = got.plan!;
    expect(ramps).toHaveLength(4);
    for (const { ground } of ramps!) for (const { site: s } of groups) expect(apart(footprintOf(ground, 1.55), standingOn({ x: s.x, z: s.z, width: s.w, depth: s.d }))).toBe(true);
    // Only those beside a ramp. Each such street ends at the sides of its own block, 9 out from the front of it.
    const own = groups.filter(g => g.facing);
    expect(own).toHaveLength(10);
    for (const { site, facing } of own) {
      expect([facing!.x1, facing!.x2]).toEqual([site.x - site.w / 2, site.x + site.w / 2].map((x, i) => expect.closeTo(x + (i ? 1 : -1), 5)));
      expect(Math.abs(site.z - facing!.z1) - site.d / 2).toBeCloseTo(9);
    }
    // Those face that street and not the one behind it. The others are 9 from the middle of a street that counts as 13 wide.
    const earlier = [road(-900, 0, -400, 0, 9)], around = metropolisFacing(earlier, streets, got.plan!), rest = groups.find(g => !g.facing)!;
    expect(around(own[0])).toEqual([...earlier, streets[1], own[0].facing]);
    expect(around(rest)).toEqual([...earlier, { ...streets[0], width: 13 }, streets[1]]);
    expect(metropolisFacing(earlier, streets, {})(rest)).toEqual([...earlier, ...streets]);
  });
});

/** Every ramp of a city: its road and its street, and that nothing is in its way. */
function rampsStand(city: GenerateCityResult, name: string) {
  const rows = city.overpasses.map((o, id) => ({ ...o, id })) as unknown as OverpassRow[], ramps = rows.filter(isRamp), joins = rampJoins(rows);
  // Only roads that someone draws join up there, so every city is drawn as before.
  expect(raisedJunctions(rows)).toEqual([]);
  expect(joins.map(j => j.ramp.id), name + ': its road').toEqual(ramps.map(r => r.id));
  for (const { ramp, road: from, inner, outer, tip } of joins) {
    expect(from.width, name).toBe(14.8);
    const [top, foot] = ramp.points as OverpassPoint[], long = Math.hypot(foot.x - top.x, foot.z - top.z), at = (s: number) => ({ x: foot.x + (top.x - foot.x) * s / long, z: foot.z + (top.z - foot.z) * s / long });
    const links = city.roads.filter(r => r.width === 4.4 && Math.min(Math.hypot(r.x1 - foot.x, r.z1 - foot.z), Math.hypot(r.x2 - foot.x, r.z2 - foot.z)) < .001);
    expect(links, name + ': its foot').toHaveLength(1);
    const [link] = links, mouth = Math.hypot(link.x1 - foot.x, link.z1 - foot.z) < .001 ? { x: link.x2, z: link.z2 } : { x: link.x1, z: link.z1 };
    const others = city.roads.filter(r => r.width !== 4.4 && r.width !== 14.8), from2 = (p: { x: number; z: number }, r: RoadSegment) => pointToSegmentDist(p.x, p.z, r.x1, r.z1, r.x2, r.z2);
    const own = others.filter(r => from2(mouth, r) < .05);
    expect(own.length, name + ': its street').toBeGreaterThan(0);
    // Nothing of another street where it is too low for that, and no water.
    const y = (s: number) => elevationAt(s, 2 * LONG, 9, LONG, false, false, LONG, LONG, true), half = 2.2;
    for (let s = 0; y(s) < 4.9; s++) for (const r of others.filter(q => !own.includes(q))) expect(from2(at(s), r), name + ': a street under its low end').toBeGreaterThan(r.width! / 2 + half - .1);
    const low = at(42);
    expect(submergedSpans(city.waterBodies, { x1: mouth.x, z1: mouth.z, x2: low.x, z2: low.z, width: 4.4 }), name + ': water').toEqual([]);
    // No building under it, or where it widens.
    const grounds = [footprintOf(road(mouth.x, mouth.z, top.x, top.z, 4.4), 0), { ...footprintOf(road((tip.x + inner.x) / 2, (tip.z + inner.z) / 2, (tip.x + outer.x) / 2, (tip.z + outer.z) / 2, .1), 0) }];
    for (const ground of grounds) expect(city.buildings.filter(p => !isStall(p) && !apart(ground, standingOn(p))).map(p => p.name), name + ': under it').toEqual([]);
    // One leg at each place, never far apart.
    const legs = overpassLegs(sampleOverpassPath(ramp.points as OverpassPoint[], { height: 9, rampLength: 0, rampLengthStart: 0, rampLengthEnd: LONG }), 4.4, city.roads, rows.filter(r => r !== ramp), 1), stood = [0, ...legs.at, long - 38];
    expect(legs.side, name).toBe(0);
    expect(Math.max(...stood.slice(1).map((s, i) => s - stood[i])), name + ': legs').toBeLessThan(35);
  }
  // Two that meet a street at one place are across from each other there.
  return joins;
}

const options = { layout: 'METROPOLIS', sectionType: 'MIXED', overpasses: true, overpassDensity: 'normal', parkingGarages: true, streetLots: true, campusLayouts: true, openCourts: true, alleysEnabled: true, roundabouts: 'normal' } as const;

// Straight and at a slant, on the avenue. Beside water at ordinary streets, on each side of it that has the room.
it.each([['NONE', 2962560684, 790.92, 525.49, [4]], ['NONE', 2534707746, 828.37, 678.25, [4]], ['COAST', 2816700282, 503.48, 361.97, [4]],
  ['RIVER', 3014551171, 642.39, 671.23, [2, 2]], ['LAKE', 1946599871, 760, 640, [2, 2]]] as const)('stand in a %s city, seed %i', (water, seed, w, d, counts) => {
  const run = (more: Partial<GenerateCityOptions> = {}) => { const rng = seededRng(seed); return { city: generateCity(area(w, d), { ...options, water, ...more }, empty, rng), next: rng() }; };
  const { city, next } = run(), joins = rampsStand(city, water + ' ' + seed);
  const pieces = city.overpasses.filter(o => o.ramp_length === 0).filter((_, i) => i % 2 === 0);
  expect(pieces.map(({ points: [a, b] }) => joins.filter(({ inner }) => inner.x > a.x && inner.x < b.x).length)).toEqual(counts);
  // On every stretch as many down as up.
  expect(joins.filter(j => j.off)).toHaveLength(joins.length / 2);
  expect(run()).toEqual({ city, next });
  expect(run({ overpasses: false }).city.overpasses.filter(o => isRamp(o))).toEqual([]);
}, 20000);

it('stand in an area drawn by hand', () => {
  const points = [{ x: -260, z: -280 }, { x: 290, z: -240 }, { x: 240, z: 270 }, { x: -300, z: 230 }];
  const city = generateCity(area(600, 600), { ...options, boundary: { points } }, empty, seededRng(12));
  expect(rampsStand(city, 'drawn').length).toBeGreaterThan(1);
});

it('has their streets come up to them as corners, with a place for every corner of a low end', () => {
  const [{ low }] = [plan(1, 1)!], corners = cornersOf(low);
  expect(corners).toHaveLength(4);
  for (const p of corners) expect(pointToSegmentDist(p.x, p.z, low.x1, low.z1, low.x2, low.z2)).toBeCloseTo(2.2);
});
