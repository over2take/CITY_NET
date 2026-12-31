import { Euler, Quaternion, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { pointToSegmentDist } from '../../utils/overpassHelpers';
import { generateCity, generateCityChunked, seededRng, type GenerateCityOptions } from '../index';
import type { Block, CampusLayout, Obstacle, OpenCourt, RawBuilding, RoadSegment } from '../types';
import { generateWater, type WaterType } from '../waterGen';
import { pointInPolygon, pointInWater } from '../water';
import { alleyPavement, pavedPassage } from '../v2/blocks/alleys';
import { bestCampuses, type Campus } from '../v2/blocks/plazas';
import { apart, cornersOf, footprintOf, standingOn } from '../v2/crossings/clearance';
import { neighborhoodLots } from '../v2/neighborhoods/lots';
import { planNeighborhoods, type NeighborhoodAmount } from '../v2/neighborhoods/plan';
import { gridsApart, heading, sidesOf, turn } from '../v2/neighborhoods/shapes';
import { neighborhoodStreets } from '../v2/neighborhoods/streets';
import { joinBuilt, turnBlock, turnBuilt, turnObstacle, turnPart, turnPolygon, turnRoad, turnSpan, type Built } from '../v2/neighborhoods/turned';

/** Buildings, alleys and parking in a city whose streets lean: built straight by the usual stages, then turned with their streets. */

const box = (w: number, d: number) => ({ min: { x: -w / 2, z: -d / 2 }, max: { x: w / 2, z: d / 2 } });
const cornersOn = (p: Obstacle) => {
  const a = Number(p.rotation) || 0, x = Math.cos(a) * p.width / 2, z = -Math.sin(a) * p.width / 2;
  return cornersOf({ x1: p.x - x, z1: p.z - z, x2: p.x + x, z2: p.z + z, width: p.depth });
};
const part = (more: Partial<RawBuilding>): RawBuilding => ({ x: 0, y: 0, z: 0, width: 4, depth: 2, height: 6, name: 'URBAN', color: '', shape: 'box', ...more });

describe('turning things and back', () => {
  it('turns a part with a tilt of its own the way the map draws it', () => {
    // The map turns a part around x, then y, then z, as three.js does.
    const ways = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
    const drawn = (p: RawBuilding) => new Quaternion().setFromEuler(new Euler(p.rotation_x ?? 0, p.rotation ?? 0, p.rotation_z ?? 0));
    for (const [x, y, z] of [[0, .4, 0], [.5, 0, 0], [0, 0, .7], [.3, -1.2, .9], [-1.1, 2.5, -.4], [Math.PI / 2, 0, 0], [0, 0, Math.PI / 2], [Math.PI / 2, .6, .2]]) for (const angle of [.35, -.7, Math.PI / 4]) {
      const own = part({ x: 30, z: -12, rotation_x: x, rotation: y, rotation_z: z }), turned = turnPart(own, angle);
      const whole = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), angle).multiply(drawn(own));
      for (const way of ways) expect(way.clone().applyQuaternion(drawn(turned)).distanceTo(way.clone().applyQuaternion(whole))).toBeLessThan(1e-6);
      expect(turned).toMatchObject(turn({ x: 30, z: -12 }, angle));
      expect(turned).toMatchObject({ y: 0, width: 4, depth: 2, height: 6 });
    }
    // A quarter turn either way, where two of the three turns do the same.
    for (const k of [1, -1]) for (const [x, z] of [[0, .5], [.6, 0], [0, -1.3]]) {
      const own = part({ rotation_x: x, rotation: k * (Math.PI / 2 - .3) - (x ? k * .3 : 0), rotation_z: z }), angle = .3 * k;
      const whole = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), angle).multiply(drawn(own));
      for (const way of ways) expect(way.clone().applyQuaternion(drawn(turnPart(own, angle))).distanceTo(way.clone().applyQuaternion(whole))).toBeLessThan(1e-6);
    }
  });

  it('gives exactly straight streets back and changes nothing for an angle of 0', () => {
    const road = { x1: -50, z1: 20, x2: 90, z2: 20, width: 5 }, up = { x1: 33, z1: -70, x2: 33, z2: 81, width: 4 };
    for (const angle of [.21, -.63, .785]) {
      const there = turnRoad(turnRoad(road, angle), -angle), beside = turnRoad(turnRoad(up, angle), -angle);
      expect(there.z1).toBe(there.z2);
      expect(beside.x1).toBe(beside.x2);
      expect(there.x2).toBeCloseTo(90, 9);
      expect(there.width).toBe(5);
    }
    const water = { points: [{ x: 1, z: 2 }, { x: 5, z: 2 }, { x: 3, z: 9 }] }, span = { points: [{ x: 0, y: 3, z: 0 }, { x: 10, y: 4, z: 0 }], width: 5 } as Parameters<typeof turnSpan>[0];
    const own = part({ rotation: .2 }), thing = { x: 1, z: 1, width: 4, depth: 2 }, lot: Block = { x: 1, z: 1, w: 4, d: 2 };
    expect([turnRoad(road, 0), turnPolygon(water, 0), turnSpan(span, 0), turnPart(own, 0), turnObstacle(thing, 0), turnBlock(lot, 0)]).toEqual([road, water, span, own, thing, lot]);
    expect(turnPolygon(water, .3).points[2]).toEqual(turn(water.points[2], .3));
    expect(turnSpan(span, .3).points[1]).toEqual({ y: 4, ...turn({ x: 10, z: 0 }, .3) });
    expect(turnBlock({ ...lot, rotation: .1 }, .3).rotation).toBeCloseTo(.4, 9);
  });

  it('counts something on the map as all the straight ground it covers once turned', () => {
    const o = turnObstacle({ x: 40, z: 10, width: 30, depth: 10, rotation: .2 }, Math.PI / 2 - .2);
    expect(o).toMatchObject(turn({ x: 40, z: 10 }, Math.PI / 2 - .2));
    expect([o.width, o.depth]).toEqual([expect.closeTo(10, 6), expect.closeTo(30, 6)]);
    expect(turnObstacle({ x: 0, z: 0, width: 10, depth: 10 }, Math.PI / 4).width).toBeCloseTo(10 * Math.SQRT2, 6);
  });

  it('names what each piece of ground built apart and puts all of it together', () => {
    const site: Block = { x: 10, z: 0, w: 20, d: 20 }, passage: Block = { x: 10, z: 0, w: 4, d: 20 };
    const lane = { ...passage, value: .5, lots: [{ ...site, plotId: 'gen_0' }] };
    const built = (): Built => ({
      blocks: [site], buildings: [part({ x: 10, temp_block_id: 'gen_0' }), part({ x: 12 })], plazas: [site], openCourts: [{ site, passage } as OpenCourt], campusLayouts: [{ site, passage } as CampusLayout],
      reservedSites: [site], alleys: [lane], lanes: [passage], parks: [site], pondPolys: [{ points: [{ x: 10, z: 0 }] }], strips: [part({ x: 10, temp_block_id: 'gen_bay_0' })],
      parkingAreas: { garages: 1, street: 2, alley: 3 }, service: { lanes: [lane], counts: { bins: 2 }, sites: [{ x: 10, z: 0 }] } as unknown as Built['service'],
    });
    const first = built();
    expect(turnBuilt(first, 0, 0)).toBe(first);
    expect(joinBuilt([first])).toBe(first);
    const second = turnBuilt(built(), .5, 2), at = turn(site, .5);
    expect(second.buildings.map(b => b.temp_block_id)).toEqual(['gen_0-2', undefined]);
    expect(second.strips[0]).toMatchObject({ temp_block_id: 'gen_bay_0-2', rotation: .5, ...at });
    for (const b of [second.blocks[0], second.plazas[0], second.openCourts[0].site, second.openCourts[0].passage, second.campusLayouts[0].site, second.campusLayouts[0].passage, second.reservedSites[0],
      second.alleys[0], second.alleys[0].lots[0], second.lanes[0], second.parks[0], second.service!.lanes[0]]) expect(b).toMatchObject({ rotation: .5, ...at });
    expect(second.alleys[0].lots[0].plotId).toBe('gen_0-2');
    expect(second.pondPolys[0].points[0]).toEqual(at);
    expect(second.service!.sites[0]).toMatchObject(at);

    const all = joinBuilt([first, second]);
    expect(all.buildings).toHaveLength(4);
    expect(all.parkingAreas).toEqual({ garages: 2, street: 4, alley: 6 });
    expect(all.service!.counts).toEqual({ bins: 4 });
    expect(all.service!.sites).toHaveLength(2);
    for (const key of ['blocks', 'plazas', 'openCourts', 'campusLayouts', 'reservedSites', 'alleys', 'lanes', 'parks', 'pondPolys', 'strips'] as const) expect(all[key]).toHaveLength(2);
    expect(joinBuilt([{ ...first, service: undefined, parkingAreas: undefined }, { ...second, service: undefined, parkingAreas: undefined }])).toMatchObject({ service: undefined, parkingAreas: undefined });
  });

  it('paves an alley and a passage the way their ground is turned', () => {
    const lane = { x: 0, z: 0, w: 60, d: 6, value: .5, lots: [] };
    expect(alleyPavement(lane, 0).rotation).toBeCloseTo(0, 9);
    expect(alleyPavement({ ...lane, rotation: .4 }, 0)).toMatchObject({ rotation: .4, width: 60 });
    expect(pavedPassage({ ...lane, rotation: .4, slope: .1 }, 0, 'court_walk').rotation).toBeCloseTo(.4 - Math.atan(.1), 9);
  });

  it('keeps the campuses on the most valuable lots of the whole city', () => {
    const campus = (anchor: number) => ({ anchor }) as Campus, [a, b, c] = [campus(0), campus(1), campus(0)];
    const worth = (...values: number[]) => values.map(value => ({ zone: 0, value }));
    const best = bestCampuses([{ campuses: [a, b], districts: worth(.3, .9) }, { campuses: [c], districts: worth(.6) }], 2);
    expect([a, b, c].map(one => best.has(one))).toEqual([false, true, true]);
  });
});

describe('the lots in neighborhoods', () => {
  const sidewalk = 1.5;
  function lay(seed: number, kind: WaterType = 'NONE', amount: NeighborhoodAmount = 'normal', existing: Obstacle[] = [], above = 0) {
    const bounds = box(640, 520), water = generateWater(kind, bounds, seededRng(seed));
    const plan = planNeighborhoods({ bounds, water, river: kind === 'RIVER' ? water[0] : undefined, amount, seed, widths: { main: 9, between: 7, edge: 5 } });
    const { roads: local, cells } = neighborhoodStreets({ bounds, ...plan, seed, widths: { row: 5, column: 4 }, blocks: { central: { w: 82, d: 88 }, outer: { w: 61, d: 64 } } });
    const wide = plan.neighborhoods.flatMap(({ sides, bank }) => sidesOf(bank?.sides ?? sides).flatMap(({ from, to }): RoadSegment[] => from.width ? [{ x1: from.x, z1: from.z, x2: to.x, z2: to.z, width: from.width }] : []));
    const roads = [...local, ...wide], reserved = above ? wide.map(r => ({ ...r, width: above })) : undefined, frames = neighborhoodLots({ neighborhoods: plan.neighborhoods, cells, roads, sidewalk, existing, water, seed, reserved });
    const lots = frames.flatMap(({ angle, blocks }) => blocks.map(b => ({ b, angle, print: standingOn({ ...turn(b, angle), width: b.w, depth: b.d, rotation: angle }) })));
    return { ...plan, cells, roads, wide, water, frames, lots };
  }
  const cases = [['NONE', 11], ['NONE', 988], ['RIVER', 11], ['RIVER', 1965], ['COAST', 988], ['LAKE', 11]] as const;

  it.each(cases)('never touch each other, a sidewalk or water: %s %i', (kind, seed) => {
    const { lots, roads, water } = lay(seed, kind);
    expect(lots.length).toBeGreaterThan(250);
    const streets = roads.filter(r => Math.hypot(r.x2 - r.x1, r.z2 - r.z1) > .01).map(r => footprintOf(r, sidewalk - .01));
    for (const [i, { b, angle, print }] of lots.entries()) {
      const own = standingOn({ ...turn(b, angle), width: b.w - .01, depth: b.d - .01, rotation: angle });
      expect(streets.every(s => apart(own, s))).toBe(true);
      expect(cornersOn({ ...turn(b, angle), width: b.w, depth: b.d, rotation: angle }).some(p => pointInWater(water, p.x, p.z))).toBe(false);
      for (const o of lots.slice(i + 1)) if (Math.hypot(o.print.x - print.x, o.print.z - print.z) < 90) expect(apart(own, o.print)).toBe(true);
    }
  });

  it('stand the way the streets around them run, one list for each way', () => {
    const { frames, neighborhoods, lots, wide } = lay(11);
    expect(frames[0].angle).toBe(0);
    expect(new Set(frames.map(f => f.angle.toFixed(5))).size).toBe(frames.length);
    const ways = wide.map(r => heading({ x: r.x1, z: r.z1 }, { x: r.x2, z: r.z2 }));
    for (const { b, angle } of lots) {
      const p = turn(b, angle), home = neighborhoods.find(({ sides }) => pointInPolygon({ points: sides }, p.x, p.z))!;
      expect(Math.min(gridsApart(angle, home.angle), ...ways.map(w => gridsApart(w, angle)))).toBeLessThan(1e-6);
    }
  });

  it('use every whole block inland, with the group it makes', () => {
    for (const seed of [11, 988, 1965, 2942]) {
      const { frames, cells } = lay(seed), whole = cells.filter(c => c.whole).length, groups = frames.flatMap(f => f.groups.map(g => ({ ...g, f })));
      expect(groups.length).toBeGreaterThan(whole * .9);
      for (const { site, first, end, f } of groups) {
        expect(end).toBeGreaterThan(first);
        for (const b of f.blocks.slice(first, end)) {
          expect(Math.abs(b.x - site.x) + b.w / 2).toBeLessThanOrEqual(site.w / 2 + 1e-6);
          expect(Math.abs(b.z - site.z) + b.d / 2).toBeLessThanOrEqual(site.d / 2 + 1e-6);
        }
      }
      // The large ones stay in one piece, for one building or a campus.
      const large = cells.filter(c => c.whole && c.large).length;
      expect(groups.filter(g => g.end - g.first === 1 && g.f.blocks[g.first].w === g.site.w && g.f.blocks[g.first].d === g.site.d).length).toBeGreaterThanOrEqual(large);
    }
  });

  it('stand back from what is raised above a wide street, in rows as near to it as there is room for', () => {
    const above = 26, { lots, wide } = lay(988, 'NONE', 'normal', [], above), ground = wide.map(r => footprintOf({ ...r, width: above - .02 }, 0)), beside = wide.map(r => footprintOf({ ...r, width: above + 8 }, 0));
    for (const { print } of lots) expect(ground.some(g => !apart(print, g))).toBe(false);
    expect(lots.filter(({ print }) => beside.some(g => !apart(print, g))).length).toBeGreaterThan(80);
    expect(lots.length).toBeGreaterThan(200);
  });

  it('line both sides of a wide street and leave none far from a street', () => {
    const { lots, wide, roads } = lay(988);
    let lined = 0, all = 0;
    for (const r of wide) {
      const long = Math.hypot(r.x2 - r.x1, r.z2 - r.z1), way = { x: (r.x2 - r.x1) / long, z: (r.z2 - r.z1) / long };
      for (let at = 20; at < long - 20; at += 5) for (const side of [-1, 1]) {
        const out = r.width! / 2 + sidewalk + 6, p = { x: r.x1 + way.x * at - way.z * side * out, z: r.z1 + way.z * at + way.x * side * out };
        if (Math.abs(p.x) > 300 || Math.abs(p.z) > 240) continue;
        all++;
        if (lots.some(({ print }) => !apart(print, standingOn({ ...p, width: 1, depth: 1 })))) lined++;
      }
    }
    expect(all).toBeGreaterThan(200);
    expect(lined / all).toBeGreaterThan(.6);
    // Those in front stand right at the sidewalk, along a street up and down as well as along one across.
    const front = (upright: boolean) => wide.filter(r => (Math.abs(r.x2 - r.x1) < Math.abs(r.z2 - r.z1)) === upright)
      .reduce((sum, r) => sum + lots.filter(({ print }) => !apart(print, footprintOf(r, sidewalk + .7))).length / Math.hypot(r.x2 - r.x1, r.z2 - r.z1), 0);
    expect(front(true)).toBeGreaterThan(.6);
    expect(front(false)).toBeGreaterThan(.6);
    for (const { b, angle } of lots) {
      const p = turn(b, angle);
      expect(Math.min(...roads.map(r => pointToSegmentDist(p.x, p.z, r.x1, r.z1, r.x2, r.z2)))).toBeLessThan(45);
    }
  });

  it('go around what is on the map already, whichever way that is turned, and come out the same twice', () => {
    const things = Array.from({ length: 25 }, (_, i): Obstacle => ({ x: -260 + (i % 5) * 130, z: -200 + Math.floor(i / 5) * 100, width: 24, depth: 14, rotation: i * .3 }));
    const { lots } = lay(11, 'NONE', 'normal', things);
    expect(lots.length).toBeGreaterThan(400);
    for (const { print } of lots) expect(things.every(t => apart(print, standingOn(t)))).toBe(true);
    // Something without a size is nothing to go around.
    expect(lay(11, 'NONE', 'normal', [{ x: 0, z: 0 } as Obstacle]).frames).toEqual(lay(11).frames);
  });
});

describe('a city built in neighborhoods', () => {
  const full: GenerateCityOptions = {
    layout: 'METROPOLIS', sectionType: 'MIXED', excludeRoads: false, neighborhoods: 'normal', parkingEnabled: true, alleysEnabled: true, openCourts: true, campusLayouts: true, courtDetail: 3, campusInfill: 2,
    garageDensity: 100, surfaceParkingDensity: 60, openSpots: 'most', roundabouts: 'sparse', includeReport: true, alleyDetails: { density: 60, markings: true, utility: true, bins: true, loading: true, vehicles: true },
  };
  const city = (seed: number, more: Partial<GenerateCityOptions> = {}, locations: Obstacle[] = []) =>
    generateCity(box(640, 520), { ...full, ...more }, { locations, roads: [], waterBodies: [] }, seededRng(seed));
  const standing = (all: RawBuilding[]) => all.filter(b => b.y < 2 && b.height > .5 && b.width * b.depth > 2);

  it.each([['NONE', 'normal', 11], ['NONE', 'few', 1965], ['RIVER', 'normal', 988], ['RIVER', 'many', 11], ['COAST', 'normal', 1965], ['LAKE', 'normal', 988]] as const)(
    'keeps every building off the streets, out of the water and out of the next one: %s %s %i', (water, neighborhoods, seed) => {
      const made = city(seed, { water, neighborhoods }), all = standing(made.buildings);
      expect(all.length).toBeGreaterThan(400);
      for (const b of all) for (const p of [b, ...cornersOn(b)]) {
        expect(made.roads.some(r => pointToSegmentDist(p.x, p.z, r.x1, r.z1, r.x2, r.z2) < r.width! / 2 - .05)).toBe(false);
        // Docks stand in it on purpose.
        if (!b.temp_block_id?.includes('waterside')) expect(pointInWater(made.waterBodies, p.x, p.z)).toBe(false);
      }
      const prints = all.map(b => ({ b, print: standingOn({ ...b, width: b.width - .1, depth: b.depth - .1 }), reach: Math.hypot(b.width, b.depth) / 2 }));
      const into = prints.flatMap((a, i) => prints.slice(i + 1).filter(o => a.b.temp_block_id !== o.b.temp_block_id && Math.hypot(a.b.x - o.b.x, a.b.z - o.b.z) < a.reach + o.reach && !apart(a.print, o.print)));
      expect(into).toEqual([]);
    });

  it('has buildings, alleys, garages and parking that stand as their streets run', () => {
    const made = [11, 988, 1965].map(seed => city(seed));
    const turned = (list: { rotation?: number }[]) => new Set(list.map(b => gridsApart(b.rotation ?? 0, 0).toFixed(3))).size;
    for (const c of made) {
      expect(turned(c.buildings)).toBeGreaterThan(4);
      expect(c.alleys!.length).toBeGreaterThan(3);
      expect(c.parkingAreas!.garages).toBeGreaterThan(1);
      const ways = c.roads.map(r => heading({ x: r.x1, z: r.z1 }, { x: r.x2, z: r.z2 }));
      for (const lane of c.alleys!) {
        const own = (lane.rotation ?? 0) - Math.atan(lane.slope ?? 0);
        expect(Math.min(...ways.map(w => gridsApart(w, own)))).toBeLessThan(.01);
        // Nothing stands in one but what belongs there.
        const mid = standingOn({ x: lane.x, z: lane.z, width: lane.w > lane.d ? lane.w - 4 : 2, depth: lane.w > lane.d ? 2 : lane.d - 4, rotation: own });
        expect(standing(c.buildings).filter(b => b.height > 4 && !apart(mid, standingOn(b)))).toEqual([]);
      }
      expect(c.campusLayouts?.length ?? 0).toBeLessThanOrEqual(4);
      expect(c.report).toBeTruthy();
    }
    expect(turned(made.flatMap(c => c.alleys!))).toBeGreaterThan(3);
    expect(turned(made.flatMap(c => c.buildings.filter(b => b.temp_block_id?.startsWith('gen_garage_'))))).toBeGreaterThan(2);
  });

  it('gives every plot a name of its own, so its parts find each other on the map', () => {
    const made = city(988, { water: 'RIVER' }), roots = new Map<string, RawBuilding[]>();
    for (const b of made.buildings) if (!b.parent_name && b.temp_block_id) roots.set(b.temp_block_id, [...roots.get(b.temp_block_id) ?? [], b]);
    expect(roots.size).toBeGreaterThan(300);
    for (const list of roots.values()) for (const b of list) expect(Math.hypot(b.x - list[0].x, b.z - list[0].z)).toBeLessThan(110);
    for (const child of made.buildings.filter(b => b.parent_name === 'ROOT')) expect(roots.has(child.temp_block_id!)).toBe(true);
  });

  it('works without roads and on a single kind of district, and goes around what is there', () => {
    const bare = city(11, { excludeRoads: true });
    expect(bare.roads).toEqual([]);
    // There is still room for them.
    const streets = city(11).roads, on = standing(bare.buildings).filter(b => streets.some(r => pointToSegmentDist(b.x, b.z, r.x1, r.z1, r.x2, r.z2) < r.width! / 2));
    expect(on.length).toBeLessThan(standing(bare.buildings).length * .03);
    expect(standing(bare.buildings).length).toBeGreaterThan(400);
    expect(new Set(bare.buildings.map(b => (b.rotation ?? 0).toFixed(3))).size).toBeGreaterThan(8);
    expect(standing(city(11, { sectionType: 'CORPO' }).buildings).length).toBeGreaterThan(300);
    const things = Array.from({ length: 12 }, (_, i): Obstacle => ({ x: -240 + (i % 4) * 160, z: -160 + Math.floor(i / 4) * 160, width: 24, depth: 14, rotation: i * .3 }));
    const around = standing(city(11, {}, things).buildings);
    expect(around.filter(b => things.some(t => !apart(standingOn(t), standingOn(b))))).toEqual([]);
  });

  it('has four campuses at most, however many ways its streets run', () => {
    const big = generateCity(box(900, 900), { ...full, neighborhoods: 'few', openSpots: 'off', includeReport: false }, { locations: [], roads: [] }, seededRng(1965));
    expect(big.plazas!.length).toBeGreaterThan(1);
    expect(big.plazas!.length).toBeLessThanOrEqual(4);
  });

  it('is as high in its middle when that is not the middle of the map', () => {
    const at = { x: 900, z: -500 }, bounds = { min: { x: at.x - 320, z: at.z - 260 }, max: { x: at.x + 320, z: at.z + 260 } };
    const made = generateCity(bounds, { ...full, sectionType: 'URBAN' }, { locations: [], roads: [] }, seededRng(988)), all = standing(made.buildings).filter(b => b.height > 4);
    const mean = (list: RawBuilding[]) => list.reduce((sum, b) => sum + b.height, 0) / list.length, far = (b: RawBuilding) => Math.hypot(b.x - at.x, b.z - at.z);
    expect(mean(all.filter(b => far(b) < 110)) / mean(all.filter(b => far(b) > 260))).toBeGreaterThan(1.38);
  });

  it('uses the models a GM saved, turned like the rest', () => {
    const library = [{ id: 19, name: 'Home', x: 0, z: 0, y: 0, width: 20, depth: 20, height: 25, shape: 'box', parts: [] }] as unknown as Parameters<typeof generateCity>[2]['library'];
    const made = generateCity(box(640, 520), { ...full, modelRoles: { 19: 'residential' } }, { locations: [], roads: [], library }, seededRng(988));
    const own = made.buildings.filter(b => b.design === 'custom-19');
    expect(own.length).toBeGreaterThan(1);
    expect(own.some(b => gridsApart(b.rotation ?? 0, 0) > .01)).toBe(true);
  });

  it('is made as without them where there is no room for two', () => {
    const make = (area: ReturnType<typeof box>, more: Partial<GenerateCityOptions>) => JSON.stringify(generateCity(area, { ...full, water: 'RIVER', overpasses: true, ...more }, { locations: [], roads: [] }, seededRng(988)));
    const small = box(200, 180), room = box(300, 300);
    expect(make(small, {})).toBe(make(small, { neighborhoods: undefined }));
    expect(make(room, {})).not.toBe(make(room, { neighborhoods: undefined }));
    // By what is drawn, not by what is around it.
    const boundary = { points: [{ x: -145, z: -145 }, { x: 145, z: -145 }, { x: -145, z: 100 }] };
    expect(make(room, { boundary })).toBe(make(room, { boundary, neighborhoods: undefined }));
    // Its corners the other way around are the same area.
    const { min, max } = room;
    expect(make({ min: max, max: min }, {})).not.toBe(make({ min: max, max: min }, { neighborhoods: undefined }));
  });

  it('has a bridge over its river in the smallest there is', () => {
    for (const [side, neighborhoods] of [[230, 'many'], [280, 'normal']] as const) for (const seed of [11, 988, 1965, 2942, 3919, 4896]) {
      const made = generateCity(box(side, side), { ...full, neighborhoods, water: 'RIVER', openSpots: 'off' }, { locations: [], roads: [] }, seededRng(seed));
      expect(made.overpasses.length).toBeGreaterThan(0);
      expect(made.roads.some(r => Math.abs(r.x1 - r.x2) > 1 && Math.abs(r.z1 - r.z2) > 1)).toBe(true);
    }
  });

  it('comes out the same in one go and with pauses for the browser', async () => {
    const settings = { ...full, water: 'RIVER' as const }, pause = vi.fn(async () => {}), rng = seededRng(988), other = seededRng(988);
    const one = generateCity(box(640, 520), settings, { locations: [], roads: [], waterBodies: [] }, rng);
    const two = await generateCityChunked(box(640, 520), settings, { locations: [], roads: [], waterBodies: [] }, other, { minBlocks: 0, chunkSize: 40, budgetMs: Infinity, pause });
    expect(pause.mock.calls.length).toBeGreaterThan(5);
    expect(JSON.stringify(two)).toBe(JSON.stringify(one));
    expect(other()).toBe(rng());
  });
});
