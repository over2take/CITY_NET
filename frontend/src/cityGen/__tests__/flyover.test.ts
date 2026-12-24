import { expect, it } from 'vitest';
import { buildOverpassGeometry, type OverpassPoint } from '../../utils/overpassHelpers';
import { planFlyover } from '../v2/crossings/flyover';
import { generateCity, generateCityChunked } from '../index';
import { seededRng } from '../rng';
import type { Obstacle } from '../types';

it.each([[50, 30, 6], [100, 80, 9]])('guards both ramps for half span %i', (halfSpan, ramp, height) => {
  const profile = { halfSpan, ramp, height, minimumHeight: 6, pillarSpacing: 12 };
  const route = { x1: -130, z1: 10, x2: 160, z2: 10, width: 8 };
  const avenue = { x1: 10, z1: -50, x2: 10, z2: 60, width: 6 };
  const roads = [route, avenue];
  const result = planFlyover(roads, route, avenue, profile)!;
  expect(result.deck).toEqual({
    points: [{ x: 10 - halfSpan, z: 10 }, { x: 10 + halfSpan, z: 10 }],
    width: 8, height, pillar_spacing: 12, ramp_length: ramp, ramp_length_start: ramp, ramp_length_end: ramp,
  });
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
  }
});

const bounds = { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } };
const options = { layout: 'METROPOLIS', sectionType: 'MIXED', overpassDensity: 'heavy' } as const;
const empty = { roads: [], locations: [] };

it.each([42, 731, 2026])('connects both boulevard ends and keeps pillars off the avenue for %i', seed => {
  const { roads, overpasses } = generateCity(bounds, options, empty, seededRng(seed));
  expect(overpasses).toHaveLength(1);
  const [deck] = overpasses;
  const tails = roads.filter(r => r.width === 9);
  expect(tails).toHaveLength(2);
  const [{ look, ...start }, end] = deck.points as OverpassPoint[];
  expect([start, end]).toEqual([{ eased: true, x: tails[0].x2, z: tails[0].z2 }, { x: tails[1].x1, z: tails[1].z1 }]);
  // An overpass on dry land has a smooth deck and sidewalks, and no towers.
  expect(look).toMatchObject({ style: 'plain', walk: true });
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
  const profile = { halfSpan: 50, ramp: 30, height: 6, minimumHeight: 6, pillarSpacing: 12 };
  const over = (o: Obstacle) => !!planFlyover([route, crossing], route, crossing, profile, { roads: [], locations: [o] });
  const slab = { x: 30, z: 12, width: 30, depth: 4 }, upright = { x: 30, z: 12, width: 4, depth: 30 };
  expect([over(slab), over({ ...slab, rotation: Math.PI / 2 })]).toEqual([true, false]);
  expect([over(upright), over({ ...upright, rotation: Math.PI / 2 })]).toEqual([false, true]);
});

it('keeps short and occupied routes at ground level and respects density', () => {
  const short = { ...bounds, max: { x: -150, z: 300 } };
  expect(generateCity(short, options, empty, seededRng(42)).overpasses).toEqual([]);
  const occupied = { ...empty, locations: [{ x: 0, z: 30, width: 100, depth: 100 }] };
  expect(generateCity(bounds, options, occupied, seededRng(42)).overpasses).toEqual([]);
  for (const overpassDensity of ['off', 'normal'] as const) {
    expect(generateCity(bounds, { ...options, overpassDensity }, empty, seededRng(42)).overpasses).toEqual([]);
  }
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
  const road = { ...far, x1: x + 55, x2: x + 55 };
  expect((await run({ ...context, roads: [road] })).overpasses).toEqual([]);
  const building = { x: x + 50, z: z + 25, width: 50, depth: 80 };
  expect((await run({ ...context, locations: [building] })).overpasses).toEqual([]);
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
