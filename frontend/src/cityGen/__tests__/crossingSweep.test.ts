// @vitest-environment node
import { Euler, Matrix3, Matrix4, Vector3 } from 'three';
import { OBB } from 'three/examples/jsm/math/OBB.js';
import { describe, expect, it, vi } from 'vitest';
import { approachTraffic } from './bridgeApproach';
import { buildOverpassGeometry, pointToSegmentDist, sampleOverpassPath } from '../../utils/overpassHelpers';
import { streetSurfaces } from '../../utils/junctions';
import { generateCity } from '../index';
import * as legacy from '../bridges';
import { fitBridges, planBridges } from '../v2/crossings/bridge';
import * as preset from '../metropolis';
import { seededRng, seedFrom } from '../rng';
import type { GenerateCityResult, Obstacle } from '../types';

// Check the rendered boxes independently of the planner's projected bounds.
function inspect({ overpasses, roads, waterBodies }: GenerateCityResult) {
  const spans = overpasses.map((span, index) => {
    const { tiles, pillars } = buildOverpassGeometry(span.points, {
      height: span.height, width: span.width, rampLength: span.ramp_length,
      rampLengthStart: span.ramp_length_start, rampLengthEnd: span.ramp_length_end,
      pillarSpacing: span.pillar_spacing,
    }, roads, { otherOverpasses: overpasses.filter((_, i) => i !== index) });
    const route = approachTraffic(span.points, roads);
    expect(route.used).toHaveLength(waterBodies.length ? 4 : 2);
    if (waterBodies.length) {
      // Independently project the entire deck and all final street strips
      // into plan view, excluding only the two flush approach links.
      const strip = (x: number, z: number, u: number, v: number, width: number) => new OBB(
        new Vector3((x + u) / 2, 0, (z + v) / 2),
        new Vector3(Math.hypot(u - x, v - z) / 2, 1, width / 2),
        new Matrix3().setFromMatrix4(new Matrix4().makeRotationY(Math.atan2(z - v, u - x))),
      );
      const [a, b] = span.points;
      const deck = strip(a.x, a.z, b.x, b.z, span.width);
      deck.halfSize.x -= 1e-5; // permit contact at the curb
      for (const r of roads) {
        if (r === route.used[0] || r === route.used[2]) continue;
        expect(deck.intersectsOBB(strip(r.x1, r.z1, r.x2, r.z2, (r.width ?? 4) + 3))).toBe(false);
      }
    }
    const path = sampleOverpassPath(span.points, { height: span.height, rampLength: span.ramp_length });
    expect(path).toHaveLength(tiles.length + 1);
    expect(path[0].y + 0.25).toBeCloseTo(0.05);
    expect(path[path.length - 1].y + 0.25).toBeCloseTo(0.05);
    expect(tiles.every((t, i) => Math.abs(Math.tan(t.pitch)) <= 0.18 &&
      Math.abs(t.y - (path[i].y + path[i + 1].y) / 2) < 1e-6)).toBe(true);
    for (const p of pillars) {
      expect(roads.some(r => pointToSegmentDist(p.x, p.z, r.x1, r.z1, r.x2, r.z2)
        < (r.width ?? 4) / 2 + 1.8)).toBe(false);
    }
    const boxes = tiles.map(t => new OBB(
      new Vector3(t.x, t.y, t.z), new Vector3(t.length, 0.5, span.width).multiplyScalar(0.5),
      new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromEuler(new Euler(0, t.yaw, t.pitch, 'YZX'))),
    ));
    return { boxes, pillars };
  });
  for (const a of spans) for (const b of spans) {
    if (a === b) continue;
    for (const box of a.boxes) {
      // Test both the deck and the space swept up to the traffic ceiling.
      const traffic = box.clone();
      traffic.center.y += 0.5;
      expect(b.boxes.some(other => box.intersectsOBB(other) || traffic.intersectsOBB(other))).toBe(false);
      for (const p of b.pillars) {
        const center = new Vector3(p.x, Math.min(p.height, box.center.y), p.z);
        expect(box.clampPoint(center, new Vector3()).distanceTo(center)).toBeGreaterThan(0.8);
      }
    }
  }
}

for (const water of ['NONE', 'RIVER', 'LAKE', 'COAST'] as const) {
  for (const overpassDensity of ['off', 'sparse', 'normal', 'heavy'] as const) {
    it(`checks METROPOLIS ${water} ${overpassDensity} against unfiltered generation`, () => {
      for (const [seed, x, z] of [[2026, 200, 180], [731, 280, 230], [42, 350, 300]]) {
        const run = () => {
          const rng = seededRng(seed);
          const city = generateCity({ min: { x: -x, z: -z }, max: { x, z } },
            { sectionType: 'MIXED', layout: 'METROPOLIS', water, overpassDensity },
            { roads: [], locations: [], waterBodies: [] }, rng);
          return { city, next: rng() };
        };
        const spy = vi.spyOn(preset, 'metropolisBridges').mockImplementationOnce(spans => spans);
        let before;
        try { before = run(); } finally { spy.mockRestore(); }
        const after = run();
        expect(after.next).toBe(before.next);
        expect(after.city.roads).toEqual(before.city.roads);
        const serialized = JSON.stringify(after);
        expect(JSON.stringify(run()) === serialized).toBe(true);
        expect(JSON.stringify(before) === serialized).toBe(true);
        if (water === 'RIVER' && overpassDensity !== 'off') expect(after.city.overpasses.length).toBeGreaterThan(0);
        inspect(after.city);
      }
    }, 30000);
  }
}

const river = [{ points: [{ x: 7, z: -80 }, { x: 53, z: -80 }, { x: 53, z: 80 }, { x: 7, z: 80 }] }];
const street = (x: number, width: number) => ({ x1: x, x2: x, z1: -80, z2: 80, width });
const banks = [street(0, 6), street(60, 8),
  { x1: -120, x2: 0, z1: 0, z2: 0, width: 7 }, { x1: 60, x2: 180, z1: 0, z2: 0, width: 7 }];
const profile = { sidewalk: 1.5, maxSpan: 100, bankReach: 18, spacing: 40, maxGrade: 0.18, rise: 3, pillarSpacing: 16 };

it.each([1, 1.5])('starts at the river-facing edge of a %i sidewalk on both banks', sidewalk => {
  const [{ deck, links }] = planBridges(banks, river, { ...profile, sidewalk });
  expect(deck.points.map(p => p.x)).toEqual([3 + sidewalk, 56 - sidewalk]);
  const traffic = approachTraffic(deck.points, [...banks, ...links]);
  expect(traffic.start.map(p => p.x)).toEqual([-120, 0]);
  expect(traffic.end.map(p => p.x)).toEqual([60, 180]);
  expect(approachTraffic(deck.points.map(({ x, z }) => ({ x, z })), banks).used).toEqual([]);
});

it('never carries a low bridge over a closer road or through an occupied crossing', () => {
  expect(planBridges([...banks, street(5, 3)], river, profile)).toEqual([]);
  // The deck and its sidewalks stay on the map, at both ends.
  const room = profile.sidewalk + planBridges(banks, river, profile)[0].deck.width / 2, seen: number[] = [];
  expect(planBridges(banks, river, { ...profile, inside: (_, margin) => { seen.push(margin); return true; } })).toHaveLength(1);
  expect(seen).toEqual([room, room]);
  for (const hangs of [(x: number) => x < 30, (x: number) => x > 30]) {
    expect(planBridges(banks, river, { ...profile, inside: p => !hangs(p.x) })).toEqual([]);
  }
  expect(planBridges(banks.slice(1), river, profile)).toEqual([]);
  expect(planBridges(banks, river, { ...profile, maxSpan: 59 })).toEqual([]);
  expect(planBridges(banks, river, profile, undefined, { roads: [street(30, 4)], locations: [] })).toEqual([]);
});

it('judges a leftover building by how it is turned', () => {
  const over = (o: Obstacle) => planBridges(banks, river, profile, undefined, { roads: [], locations: [o] }).length;
  const slab = { x: 30, z: 12, width: 30, depth: 4 }, upright = { x: 30, z: 12, width: 4, depth: 30 };
  expect([over(slab), over({ ...slab, rotation: Math.PI / 2 })]).toEqual([1, 0]);
  expect([over(upright), over({ ...upright, rotation: Math.PI / 2 })]).toEqual([0, 1]);
});

it('keeps every bridge off the buildings an earlier city left behind', () => {
  // This lake city used to run a bridge straight through a turned building.
  const area = { min: { x: -455.52, z: -270.455 }, max: { x: 455.52, z: 270.455 } };
  const options = { layout: 'METROPOLIS', sectionType: 'MIXED', overpassDensity: 'heavy' } as const;
  const fresh = { locations: [], roads: [], waterBodies: [] };
  const seed = 3024088419;
  const standing = generateCity(area, { ...options, water: 'NONE', overpassDensity: 'off' }, fresh, seededRng(seed + 1))
    .buildings.filter((_, i) => i % 4 === 0);
  const bridges = (locations: Obstacle[]) =>
    generateCity(area, { ...options, water: 'LAKE' }, { ...fresh, locations }, seededRng(seed)).overpasses;
  const box = (x: number, z: number, along: number, across: number, turn: number) => new OBB(new Vector3(x, 0, z),
    new Vector3(along / 2, 1, across / 2), new Matrix3().setFromMatrix4(new Matrix4().makeRotationY(turn)));
  const through = (spans: ReturnType<typeof bridges>) => spans.filter(({ points: [a, b], width }) => {
    const deck = box((a.x + b.x) / 2, (a.z + b.z) / 2, Math.hypot(b.x - a.x, b.z - a.z), width, Math.atan2(a.z - b.z, b.x - a.x));
    return standing.some(o => deck.intersectsOBB(box(o.x, o.z, o.width, o.depth, o.rotation ?? 0)));
  });
  // On empty ground its bridge stands where one of those buildings is.
  expect(through(bridges([]))).toHaveLength(1);
  expect(through(bridges(standing))).toEqual([]);
});

it('bypasses legacy siting and fits the seed 731 landings on dry banks', () => {
  const spy = vi.spyOn(legacy, 'findBridges');
  try {
    const bounds = { min: { x: -280, z: -230 }, max: { x: 280, z: 230 } };
    const options = { sectionType: 'MIXED', water: 'RIVER', overpassDensity: 'heavy' } as const;
    const empty = { roads: [], locations: [] };
    const city = generateCity(bounds, { ...options, layout: 'METROPOLIS' }, empty, seededRng(731));
    expect(spy).not.toHaveBeenCalled();
    expect(city.overpasses.map(s => s.width)).toEqual([7, 4, 4, 4, 4]);
    // The avenue runs straight over it, from curb to curb.
    const avenue = city.overpasses[0];
    expect(avenue.points[0].x).toBeCloseTo(avenue.points[1].x, 6);
    expect(avenue.points[0].z).toBeCloseTo(46.472, 2);
    expect(avenue.points[1].z).toBeCloseTo(100.449, 2);
    const { patches } = streetSurfaces(city.roads, avenue.points);
    expect(patches.some(({ center }) => Math.hypot(center.x - 26.03, center.z - 105.9) < 0.01)).toBe(true);
    generateCity(bounds, { ...options, layout: 'GRID' }, empty, seededRng(731));
    expect(spy).toHaveBeenCalledOnce();
  } finally { spy.mockRestore(); }
});

it.each([1, 1.5])('refits a rotated bank before raising the deck with a %i sidewalk', sidewalk => {
  const dimensions = { ...profile, sidewalk };
  const routes = planBridges(banks, river, dimensions);
  const roads = [{ ...banks[0], x1: -16, x2: 16 }, ...banks.slice(1)];
  const [{ deck, links }] = fitBridges(routes, roads, river, dimensions);
  expect(deck.points[0].x).toBeCloseTo((3 + sidewalk) * Math.hypot(1, .2) + .2 * 3.5);
  expect(links[0].x2).toBe(deck.points[0].x);
  expect(deck.ramp_length).toBeCloseTo(.4 * (deck.points[1].x - deck.points[0].x));
  expect(routes[0].deck.points[0].x).toBe(3 + sidewalk);
  const offset = [{ ...banks[0], x1: .006, x2: .006 }, ...banks.slice(1)];
  expect(fitBridges(routes, offset, river, dimensions)[0].deck.points[0].x).toBeCloseTo(3 + sidewalk + .006, 5);
  const grazing = { x1: 6, z1: 3.4, x2: 6, z2: 20, width: 3 };
  expect(fitBridges(routes, [...roads, grazing], river, dimensions)).toEqual([]);
  expect(fitBridges(routes, roads.slice(1), river, dimensions)).toEqual([]);
});

it('runs a blank seed through the same crossing rules and replays its displayed value', () => {
  const random = vi.spyOn(Math, 'random').mockReturnValueOnce(10 / 2 ** 32);
  let seed;
  try { seed = seedFrom('  '); } finally { random.mockRestore(); }
  expect(seed).toBe(10);
  const run = (value: number) => generateCity({ min: { x: -280, z: -230 }, max: { x: 280, z: 230 } },
    { sectionType: 'MIXED', layout: 'METROPOLIS', water: 'RIVER', overpassDensity: 'heavy' },
    { roads: [], locations: [] }, seededRng(value));
  const city = run(seed);
  expect(JSON.stringify(city) === JSON.stringify(run(seedFrom(String(seed))))).toBe(true);
  inspect(city);
  const { patches } = streetSurfaces(city.roads, city.overpasses.flatMap(o => o.points));
  for (const [x, z] of [[-220.5, -21.8], [103.6, 101.3]]) {
    expect(patches.some(p => p.sidewalks.length === 4 && Math.hypot(p.center.x - x, p.center.z - z) < 1)).toBe(true);
  }
});

describe('a token on the map', () => {
  const city = (locations: Obstacle[], neighborhoods?: 'normal', size = 1) => generateCity({ min: { x: -100 * size, z: -90 * size }, max: { x: 100 * size, z: 90 * size } }, { sectionType: 'MIXED', layout: 'METROPOLIS', water: 'RIVER', overpassDensity: 'normal', neighborhoods },
    { roads: [], locations, waterBodies: [] }, seededRng(731));
  const plain = city([]), [{ points: [a, b] }] = plain.overpasses, at = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, width: 3.75, depth: 3.75 };
  it('takes no bridge and no street from a new city, a player\'s or an NPC\'s', () => {
    for (const shape of ['rhombus', 'enemy_rhombus', 'friendly_rhombus']) {
      const { overpasses, roads } = city([{ ...at, shape }]);
      expect(overpasses).toEqual(plain.overpasses);
      expect(roads).toEqual(plain.roads);
    }
  });
  it('takes nothing from a city in neighborhoods either', () => {
    const hoods = city([], 'normal', 3), { points: [p, q] } = hoods.overpasses[0];
    const { overpasses, roads } = city([{ ...at, x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, shape: 'rhombus' }], 'normal', 3);
    expect(hoods.roads).not.toEqual(city([], undefined, 3).roads);
    expect(overpasses).toEqual(hoods.overpasses);
    expect(roads).toEqual(hoods.roads);
  });
  it('is not a building, and one already there is still in the way of a bridge', () => {
    expect(city([{ ...at, shape: 'box' }]).overpasses).not.toEqual(plain.overpasses);
  });
});
