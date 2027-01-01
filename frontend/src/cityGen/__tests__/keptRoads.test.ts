// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { drawnOverpass } from '../../utils/drawnOverpass';
import { parseOverpassPoints, raisedPath, type OverpassRow } from '../../utils/overpassHelpers';
import { generateCity } from '../index';
import { seededRng } from '../rng';
import type { GenerateCityOptions, OverpassSpec, RoadSegment } from '../types';
import { apart, footprintOf, standingOn } from '../v2/crossings/clearance';
import { groundUnder } from '../v2/crossings/curvedHighway';
import { bridgesThatLead, keptHighways, keptRoads, streetsAround } from '../v2/crossings/keptRoads';

/** A new city around the raised roads that are on its ground already. */

type Place = [number, number];
const line = (...places: Place[]) => places.flatMap(([x, z], i) => {
  if (!i) return [{ x, z }];
  const [a, b] = places[i - 1], n = Math.ceil(Math.hypot(x - a, z - b) / 6);
  return Array.from({ length: n }, (_, k) => ({ x: a + (x - a) * (k + 1) / n, z: b + (z - b) * (k + 1) / n }));
});
const drawn = (id: number, places: Place[], more: object = {}): OverpassRow =>
  ({ ...drawnOverpass(line(...places), { height: 9, width: 14, ramp: 60, kind: 'HIGHWAY', ...more }, { roads: [], overpasses: [] })!, id });
const legacy = (id: number, places: Place[]): OverpassRow =>
  ({ id, points: JSON.stringify(line(...places)), height: 8, width: 6, ramp_length: 30, pillar_spacing: 12 });
const box = (w: number, d: number) => ({ min: { x: -w / 2, z: -d / 2 }, max: { x: w / 2, z: d / 2 } });
const within = (w: number, d: number) => (p: { x: number; z: number }) => Math.abs(p.x) <= w / 2 && Math.abs(p.z) <= d / 2;
const road = (x1: number, z1: number, x2: number, z2: number, width = 6): RoadSegment => ({ x1, z1, x2, z2, width });
const long = (r: RoadSegment) => Math.hypot(r.x2 - r.x1, r.z2 - r.z1);

const city = (overpasses: OverpassRow[] | undefined, more: Partial<GenerateCityOptions> = {}, seed = 1, w = 500, d = 420) =>
  generateCity(box(w, d), { layout: 'METROPOLIS', sectionType: 'SLUMS', overpassDensity: 'normal', overpasses: true, ramps: ['DIAMOND', 'TWO LOOPS', 'CLOVERLEAF', 'NEAR SIDE', 'TRUMPET'], includeReport: true, ...more },
    { roads: [], locations: [], overpasses }, seededRng(seed));
const across = drawn(1, [[-400, -30], [0, 40], [400, -20]]), inside = drawn(1, [[-130, -60], [0, 10], [130, 30]]);

describe('a city around a drawn highway', () => {
  it.each([[undefined, 1], ['normal', 2]] as const)('builds nothing under it, runs its streets below, and gives it ramps, with NEIGHBORHOODS %s', (neighborhoods, seed) => {
    const made = city([across], { neighborhoods }, seed), ground = groundUnder(raisedPath(across), 14).map(r => footprintOf(r, 0));
    expect(made.buildings.length).toBeGreaterThan(300);
    expect(made.buildings.filter(b => ground.some(g => !apart(standingOn(b), g)))).toEqual([]);
    // It is high all the way across the city, so streets go on below it.
    const under = made.roads.filter(r => long(r) > 20 && ground.some(g => !apart(footprintOf(r, 0), g)));
    expect(under.length).toBeGreaterThan(2);
    // It is on the map already, and the city has no other. Its ramps are new.
    const firsts = made.overpasses.map(o => o.points[0]);
    expect(firsts.length).toBeGreaterThan(1);
    expect(firsts.every(p => p.shape)).toBe(true);
    const [here, ...rows] = made.report!;
    expect(here).toEqual({ label: 'Overpasses that were here', sites: [{ x: expect.any(Number), z: expect.any(Number) }] });
    expect(rows.map(r => r.label)).not.toContain('Highway');
    expect(rows.some(r => r.label === 'Diamond ramps' || r.label === 'Two loops')).toBe(true);
  });

  it('gets a DIAMOND where that is all that is ticked, and with no shape ticked is the same city with OVERPASSES off', () => {
    expect(new Set(city([across], { ramps: ['DIAMOND'] }).overpasses.map(o => o.points[0].shape?.name))).toEqual(new Set(['DIAMOND']));
    // It plans no highway of its own in either, and keeps no room for one.
    const [on, off] = [true, false].map(overpasses => city([across], { ramps: [], overpasses }));
    expect(on.buildings).toEqual(off.buildings);
    expect(on.roads).toEqual(off.roads);
  });

  it('leaves ramps that are on it already where they are, and puts its own elsewhere', () => {
    const shapeOf = (o: { points: string | OverpassSpec['points'] }) => parseOverpassPoints(o.points)[0].shape!;
    const ramps = city([across]).overpasses, first = shapeOf(ramps[0]), old = ramps.filter(o => shapeOf(o).x === first.x && shapeOf(o).z === first.z);
    const made = city([across, ...old.map((o, i) => ({ ...o, id: 10 + i }) as unknown as OverpassRow)]);
    const again = made.overpasses.map(shapeOf);
    expect(again.every(p => Math.hypot(p.x - first.x, p.z - first.z) > 60)).toBe(true);
    expect(made.report![0].sites).toHaveLength(1);
    const ground = old.flatMap(o => groundUnder(raisedPath(o as unknown as OverpassRow), o.width)).map(r => footprintOf(r, 0));
    expect(made.buildings.filter(b => !b.temp_block_id?.startsWith('gen_loop_') && ground.some(g => !apart(standingOn(b), g)))).toEqual([]);
  });

  it.each([[undefined, 2], ['normal', 1]] as const)('keeps its streets out of where it comes down, and leads it on to them, with NEIGHBORHOODS %s', (neighborhoods, seed) => {
    const made = city([inside], { neighborhoods, ramps: [] }, seed), path = raisedPath(inside), feet = [path[0], path[path.length - 1]];
    const at = (r: RoadSegment, p: { x: number; z: number }) => Math.min(Math.hypot(r.x1 - p.x, r.z1 - p.z), Math.hypot(r.x2 - p.x, r.z2 - p.z)) < .05;
    const links = feet.map(p => made.roads.find(r => at(r, p)));
    expect(links.every(Boolean)).toBe(true);
    const low = path.slice(1).flatMap((p, i) => p.y < 4.9 && path[i].y < 4.9 ? groundUnder([path[i], p], 14) : []).map(r => footprintOf(r, 0));
    expect(low.length).toBeGreaterThan(4);
    expect(made.roads.filter(r => long(r) > .5 && !links.includes(r) && low.some(g => !apart(footprintOf(r, 0), g)))).toEqual([]);
    expect(made.overpasses).toEqual([]);
  });

  it('is the same city as ever without one, or with one next to it that only reaches the edge', () => {
    const before = city(undefined);
    for (const rows of [[], [drawn(1, [[-700, 0], [-240, 0]])], [drawn(1, [[400, -300], [400, 300]])]]) expect(city(rows)).toEqual(before);
    expect(before.report![0].label).toBe('Highway');
  });

  it('keeps clear of it without ROADS too, and makes none', () => {
    // Nor a way on to a street that was there before.
    const made = generateCity(box(500, 420), { layout: 'METROPOLIS', sectionType: 'SLUMS', overpassDensity: 'normal', overpasses: true, excludeRoads: true },
      { roads: [road(170, -200, 170, 200)], locations: [], overpasses: [inside] }, seededRng(1)), ground = groundUnder(raisedPath(inside), 14).map(r => footprintOf(r, 0));
    expect(made.roads).toEqual([]);
    expect(made.overpasses).toEqual([]);
    expect(made.buildings.length).toBeGreaterThan(300);
    expect(made.buildings.filter(b => ground.some(g => !apart(standingOn(b), g)))).toEqual([]);
  });
});

describe('the raised roads that count', () => {
  it('are those with some length in the city, older ones too, each with its ground and its ends', () => {
    const own = keptRoads([legacy(1, [[-60, 0], [60, 0]]), across, drawn(3, [[300, 0], [500, 0]])], within(400, 400), 5)!;
    expect(own.decks.map(d => (d as unknown as OverpassRow).id)).toEqual([1, 1]);
    expect(keptHighways(own)).toHaveLength(1);
    expect(own.centers).toHaveLength(2);
    // Only the older one comes down here, and what is lower than a street needs is near its ends.
    expect(own.feet.map(f => [Math.round(f.at.x), Math.round(f.way.x), f.width])).toEqual([[-60, -1, 6], [60, 1, 6]]);
    expect(own.low.length).toBeGreaterThan(4);
    expect(own.low.every(p => Math.abs(p.x) > 35)).toBe(true);
    expect(keptRoads([legacy(1, [[-60, 0], [60, 0]])], within(400, 400), 5, false)!.feet).toEqual([]);
    expect(keptRoads([], within(400, 400), 5)).toBeUndefined();
    expect(keptRoads([drawn(1, [[185, 0], [500, 0]])], within(400, 400), 5)).toBeUndefined();
  });

  it('have no way on to the street from an end that stays up', () => {
    const up = { ...legacy(1, [[-60, 0], [60, 0]]), ramp_length_end: 0 };
    expect(keptRoads([up], within(400, 400), 5)!.feet.map(f => Math.round(f.at.x))).toEqual([-60]);
  });

  it('have no middle of their own when they are ramps', () => {
    const ramp = city([across], {}, 1).overpasses[0], own = keptRoads([across, { ...ramp, id: 9 } as unknown as OverpassRow], within(500, 420), 5)!;
    expect(own.decks).toHaveLength(2);
    expect(own.centers).toHaveLength(1);
  });
});

describe('the way on from where one comes down', () => {
  const kept = keptRoads([legacy(1, [[-60, 0], [60, 0]])], within(600, 600), 5)!;
  const around = (streets: RoadSegment[], more: object = {}) => streetsAround(kept, streets, { existing: { roads: [], locations: [] }, water: [], sidewalk: 2, ...more }).kept.links;
  const east = road(120, -200, 120, 200);

  it('is straight ahead to the first street', () => {
    expect(around([east, road(150, -200, 150, 200)])).toEqual([{ x1: expect.closeTo(60), z1: expect.closeTo(0), x2: expect.closeTo(120), z2: expect.closeTo(0), width: 6 }]);
    expect(around([road(190, -200, 190, 200)])).toEqual([]);
  });

  it('turns where straight on doesn\'t work, as little as it can', () => {
    const [link] = around([east], { existing: { roads: [], locations: [{ x: 95, z: 6, width: 10, depth: 10 }] } });
    expect(Math.round(Math.atan2(link.z2 - link.z1, link.x2 - link.x1) * 180 / Math.PI)).toBe(-15);
    // A street that runs nearly the same way is met at more of an angle.
    const [other] = around([road(50, 12, 200, -4)]);
    expect(Math.abs(Math.atan2(other.z2 - other.z1, other.x2 - other.x1) * 180 / Math.PI)).toBeGreaterThan(14);
  });

  it('stays out of water, off the ground outside the area, and away from where another comes down', () => {
    const lake = { points: [[80, -300], [100, -300], [100, 300], [80, 300]].map(([x, z]) => ({ x, z })) };
    expect(around([east], { water: [lake] })).toEqual([]);
    expect(around([east], { boundary: { points: [[-100, -300], [100, -300], [100, 300], [-100, 300]].map(([x, z]) => ({ x, z })) } })).toEqual([]);
    const two = keptRoads([legacy(1, [[-60, 0], [60, 0]]), legacy(2, [[90, -200], [90, -60]]), legacy(3, [[90, 5], [90, 180]])], within(600, 600), 5)!;
    const [link] = streetsAround({ ...two, feet: two.feet.filter(f => f.at.x > 59 && f.at.x < 61) }, [east], { existing: { roads: [], locations: [] }, water: [], sidewalk: 2 }).kept.links;
    expect(link.z2).toBeLessThan(-5);
  });

  it('is the street it was drawn from, where that is still there', () => {
    const own = road(60, 0, 160, 0);
    expect(streetsAround(kept, [east], { existing: { roads: [own], locations: [] }, water: [], sidewalk: 2 }).kept.links).toEqual([]);
  });
});

describe('a bridge whose street is gone', () => {
  const bridge = (x: number) => ({ deck: { points: [{ x, z: -20 }, { x, z: 20 }], width: 6 } as unknown as OverpassSpec });
  const north = road(-100, -24, 100, -24), south = road(-100, 60, 100, 60), way = road(50, 20, 50, 60), stub = road(0, 20, 0, 30);

  it('goes, with what is left of the way to it, and one that leads on stays', () => {
    const made = bridgesThatLead([bridge(0), bridge(50)], [north, south, way, stub], []);
    expect(made.bridges).toEqual([bridge(50)]);
    expect(made.streets).toEqual([north, south, way]);
  });

  it('stays with streets that were on the map before, and nothing changes where all lead on', () => {
    const streets = [north, stub], made = bridgesThatLead([bridge(0)], streets, [road(0, 30, 90, 30)]);
    expect(made.bridges).toHaveLength(1);
    expect(made.streets).toBe(streets);
  });

  it('takes the short way to its other end as well', () => {
    const landing = road(0, -20, 0, -40), far = road(-100, -40, 100, -40);
    expect(bridgesThatLead([bridge(0)], [far, landing, stub], []).streets).toEqual([far]);
  });
});

it('has the drawn road as it was saved, whatever its points are saved as', () => {
  const [one, two] = [across, { ...across, points: JSON.stringify(across.points) }].map(row => city([row], {}, 1));
  expect(two).toEqual(one);
  expect(parseOverpassPoints(across.points)[0].highway).toBe(true);
});
