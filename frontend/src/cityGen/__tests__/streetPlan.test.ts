import { continuousWidths, pivotEnds, pruneExtraArms, streetGraph } from '../v2/roads/network';
import { streetSurfaces } from '../../utils/junctions';
import { describe, expect, it } from 'vitest';
import { approachTraffic, pointToSegmentDist } from '../../utils/overpassHelpers';
import { metropolisTurns } from '../metropolis';
import { retryJunctions, trimWaterTails } from '../v2/roads/retry';
import { stitchStreets } from '../v2/roads/stitching';
import { generateCity } from '../index';
import { finishLocalEnds, fitBankJunctions, fitSurfaceTurns } from '../v2/roads/junctions';
import { LAYOUTS, type LayoutFn } from '../layouts';
import { seededRng, stageRng } from '../rng';
import { planStreets, type StreetPlanInput } from '../streetPlan';

const bounds = { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } };
const input = (layout: LayoutFn): StreetPlanInput => ({
  bounds, layout, existingRoads: [], water: [], excludeRoads: false,
});

describe('street planning', () => {
  it.each(['METROPOLIS', 'GRID'] as const)('reuses the same stage for %s', name => {
    const layout = LAYOUTS[name];
    const plan = planStreets(input(layout), 42);
    expect(plan.blocks).toEqual(layout(bounds, false, stageRng(42, 'layout')).blocks);
    expect(plan.roads.length).toBeGreaterThan(0);
    expect(planStreets(input(layout), 42)).toEqual(plan);
    expect(planStreets({ ...input(layout), excludeRoads: true }, 42))
      .toEqual({ blocks: plan.blocks, roads: [], overpasses: [], roundabouts: [] });
  });

  it('keeps the original draw sequence when called with a running generator', () => {
    const rng = seededRng(731);
    const reference = seededRng(731);
    const expected = LAYOUTS.METROPOLIS(bounds, false, reference);
    expect(planStreets(input(LAYOUTS.METROPOLIS), rng).blocks).toEqual(expected.blocks);
    expect(rng()).toBe(reference());
  });

  it('keeps the ring decks only when infrastructure is enabled', () => {
    const ring = input(LAYOUTS.RING);
    expect(planStreets(ring, 42).overpasses.length).toBeGreaterThan(0);
    expect(planStreets({ ...ring, excludeRoads: true }, 42).overpasses).toEqual([]);
  });

  it('isolates optional junctions from extra layout draws and keeps the original sites', () => {
    const preset = { ...input(LAYOUTS.GRID), roundabouts: 'normal' as const };
    const extra: LayoutFn = (area, exclude, rng, water, boundary) => {
      const result = LAYOUTS.GRID(area, exclude, rng, water, boundary);
      for (let i = 0; i < 17; i++) rng();
      return result;
    };
    const plan = planStreets(preset, 0);
    expect(plan.roundabouts.length).toBeGreaterThan(0);
    expect(planStreets({ ...preset, layout: extra }, 0)).toEqual(plan);
    expect(planStreets(input(LAYOUTS.GRID), 0).blocks).toEqual(plan.blocks);
    expect(stageRng(0, 'bridges')()).not.toBe(stageRng(0, 'layout')());
    expect(stageRng(0, 'layout')()).not.toBe(stageRng(1, 'layout')());
  });
});

describe('waterfront junctions', () => {
  const bank = [{ x1: -32, z1: 40, x2: 40, z2: -32, width: 6 }];
  const row = { x1: -60, z1: 0, x2: 8, z2: 0, width: 4 };
  const avenue = { x1: 0, z1: -60, x2: 0, z2: 8, width: 7 };
  const profile = { sidewalk: 1.5, maxLocalWidth: 5, minSpacing: 16 };

  it('ends the narrower street at the avenue on either side of a bend', () => {
    const bend = [{ x1: 4, z1: 5, x2: 12, z2: -5, width: 6 }, { x1: -4, z1: 11, x2: 4, z2: 5, width: 6 }];
    for (const shore of [bank, bend]) {
      expect(fitBankJunctions([row, avenue], shore, profile)).toEqual([{ ...row, x2: 0 }, avenue]);
      const reverse = { ...row, x1: 8, x2: -60 };
      expect(fitBankJunctions([avenue, reverse], shore, profile)).toEqual([avenue, { ...reverse, x1: 0 }]);
    }
  });

  it('protects bridge mouths, short links and intervening side streets', () => {
    const roads = [row, avenue];
    expect(fitBankJunctions(roads, bank, profile, [{ x: 8, z: 0 }])).toEqual(roads);
    expect(fitBankJunctions([avenue, row], bank, profile, [{ x: 8, z: 0 }, { x: 0, z: 8 }])).toEqual([avenue, row]);
    expect(fitBankJunctions(roads, bank, { ...profile, maxLocalWidth: 3 })).toEqual(roads);
    expect(fitBankJunctions(roads, bank, { ...profile, minSpacing: 3 })).toEqual(roads);
    const short = [{ ...row, x1: -8 }, avenue];
    expect(fitBankJunctions(short, bank, profile)).toEqual(short);
    const side = [...roads, { x1: 4, x2: 4, z1: -50, z2: 0, width: 3 }];
    expect(fitBankJunctions(side, bank, profile)).toEqual(side);
  });
});

it.each([
  ['RIVER', 731, 28.010, 124.059, 5, 7],
  ['LAKE', 42, -39.269, -97.030, 5, 1],
  ['COAST', 731, 178.809, -108.592, 4, 0],
] as const)('joins the local approach at the retained street on %s', (water, seed, x, z, width, bridges) => {
  const city = generateCity({ min: { x: -280, z: -230 }, max: { x: 280, z: 230 } },
    { layout: 'METROPOLIS', sectionType: 'MIXED', overpassDensity: 'heavy', water },
    { roads: [], locations: [] }, seededRng(seed));
  const local = city.roads.find(r => r.width === width &&
    Math.min(Math.hypot(x - r.x1, z - r.z1), Math.hypot(x - r.x2, z - r.z2)) < 0.001);
  expect(local).toBeDefined();
  expect(city.roads.some(r => r !== local &&
    pointToSegmentDist(x, z, r.x1, r.z1, r.x2, r.z2) < 0.001)).toBe(true);
  if (water === 'LAKE') {
    expect(streetSurfaces(city.roads).patches.some(p => Math.hypot(x - p.center.x, z - p.center.z) < .001)).toBe(true);
  }
  expect(city.overpasses).toHaveLength(bridges);
});

describe('local surface turns', () => {
  const host = { x1: -40, z1: 0, x2: 40, z2: 0, width: 6 };
  const local = { x1: 0, z1: 0, x2: 80, z2: 80, width: 4 };
  const profile = { sidewalk: 1.5, minSpacing: 16, maxLocalWidth: 5 };
  const reverse = (r: typeof host) => ({ x1: r.x2, z1: r.z2, x2: r.x1, z2: r.z1, width: r.width });

  it.each([14, 16])('keeps a connected, reversible inland T at spacing %s', minSpacing => {
    const fit = (r: typeof host) => fitSurfaceTurns([host, r], [], { ...profile, minSpacing }, [], []);
    const roads = fit(local);
    expect(roads).toHaveLength(4);
    expect(roads[0]).toEqual(host);
    expect(roads[1].x2).toBeCloseTo(0);
    expect(roads[2].x1).toBe(roads[1].x2);
    expect(roads[2].z1).toBe(roads[1].z2);
    expect(roads[3]).toMatchObject({ x1: roads[2].x2, z1: roads[2].z2, x2: 80, z2: 80 });
    expect(fit(reverse(local)).slice(1)).toEqual(roads.slice(1).reverse().map(reverse));
    expect(streetSurfaces(roads).patches[0].sidewalks).toHaveLength(3);
  });

  it('protects landings, water, side streets and short bends', () => {
    const fit = (bank = [host], water: { points: { x: number; z: number }[] }[] = [], protectedEnds: { x: number; z: number }[] = []) =>
      fitSurfaceTurns([local], bank, profile, water, protectedEnds);
    expect(fit([host], [], [{ x: 0, z: 0 }])).toEqual([local]);
    expect(fit([host], [{ points: [{ x: -2, z: 6 }, { x: 2, z: 6 }, { x: 0, z: 10 }] }])).toEqual([local]);
    expect(fit([host, { ...host, z1: 8, z2: 8 }])).toEqual([local]);
    expect(fit([{ ...host, x1: -8, x2: 8 }])).toEqual([local]);
  });
});

it.each([['COAST', 140, -50.65], ['RIVER', 226.44, -66.48]] as const)(
  'opens the diagonal %s mouth for pavement and sidewalks', (water, x, z) => {
    const city = generateCity({ min: { x: -280, z: -230 }, max: { x: 280, z: 230 } },
      { layout: 'METROPOLIS', sectionType: 'MIXED', overpassDensity: 'heavy', water },
      { roads: [], locations: [] }, seededRng(731));
    const patch = streetSurfaces(city.roads).patches.find(({ center }) => Math.hypot(center.x - x, center.z - z) < .02);
    expect(patch?.sidewalks).toHaveLength(3);
  });

describe('free local street ends', () => {
  const stem = { x1: 0, z1: -60, x2: 0, z2: 0, width: 4 };
  const profile = { sidewalk: 1.5, minSpacing: 16, maxLocalWidth: 5 };
  const fixed = [{ x: 0, z: -60 }];

  it('prefers a direct connection to the first street in either direction', () => {
    const host = { x1: -40, z1: 12, x2: 40, z2: 12, width: 6 };
    for (const road of [stem, { ...stem, z1: 0, z2: -60 }]) {
      const roads = finishLocalEnds([road, host], profile, [], fixed);
      expect(roads).toHaveLength(2);
      expect(roads[1]).toBe(host);
      expect(streetSurfaces(roads).patches[0].center.z).toBeCloseTo(12);
    }
  });

  it('closes a return loop only on clear land inside the map', () => {
    const roads = finishLocalEnds([stem], profile, [], fixed);
    expect(roads).toHaveLength(8);
    expect(streetSurfaces(roads).patches[0].sidewalks).toHaveLength(3);
    roads.slice(1).forEach((r, i) => {
      const next = roads[1 + (i + 1) % 7];
      expect([r.x2, r.z2]).toEqual([next.x1, next.z1]);
    });
    const water = [{ points: [{ x: -8, z: 28 }, { x: 8, z: 28 }, { x: 0, z: 40 }] }];
    expect(finishLocalEnds([stem], profile, water, fixed)).toEqual([stem]);
    expect(finishLocalEnds([stem], { ...profile, inside: () => false }, [], fixed)).toEqual([stem]);
    expect(finishLocalEnds([stem], { ...profile, reserved: [stem] }, [], fixed)).toEqual([stem]);
  });
});

describe('METROPOLIS street connections after consolidation', () => {
  it.each([false, true])('opens a straight T despite a short overshoot, reversed %s', reverse => {
    const avenue = { x1: 0, z1: -60, x2: 1, z2: 60, width: 7 };
    const row = { x1: reverse ? 1 : -60, z1: 0, x2: reverse ? -60 : 1, z2: 0, width: 5 };
    const profile = { sidewalk: 1.5, minSpacing: 16, maxLocalWidth: 5 };
    const roads = finishLocalEnds([avenue, row], profile, [], [{ x: -60, z: 0 }]);
    expect(roads[0]).toBe(avenue);
    expect(streetSurfaces(roads).patches[0].sidewalks).toHaveLength(3);
  });

  it('opens the straight streets, both bridge approaches and the eastern bank exit on RIVER 731', () => {
    const city = generateCity({ min: { x: -280, z: -230 }, max: { x: 280, z: 230 } },
      { layout: 'METROPOLIS', sectionType: 'MIXED', overpassDensity: 'heavy', water: 'RIVER', excludeRoads: false },
      { roads: [], locations: [{ x: 800, z: 800, width: 10, depth: 10 }] }, seededRng(731));
    const { patches, chains } = streetSurfaces(city.roads, city.overpasses.flatMap(o => o.points));
    const mouths = patches.map(({ center, sidewalks }) =>
      [Math.round(center.x), Math.round(center.z), sidewalks.length]);
    expect(mouths).toEqual(expect.arrayContaining([
      [26, -173, 3], [26, -155, 3],
      [-221, -43, 3], [-221, -21, 4], [77, 20, 3], [25, 10, 4], [28, 104, 4], [28, 124, 3],
      [118, -1, 4], [125, 63, 4],
      [180, -37, 4], [187, 22, 4], [187, 51, 3], [-153, 79, 4], [-153, 99, 3],
    ]));
    // Both former right-edge Ts now turn inland without carrying a
    // surface road across the river mouth.
    const east = city.roads.filter(r => r.x1 === 280 && r.x2 === 280);
    expect(east.some(r => r.z1 < -60 && r.z2 > -60)).toBe(false);
    for (const z of [-94, -26]) {
      const corner = chains.find(c => c.points.some(p => Math.round(p.x) === 280 && Math.round(p.z) === z));
      expect(corner?.points.some(p => p.x < 279)).toBe(true);
    }
    // The west exit was a three-way with one arm ending in the river.
    // It should now be a single right-angle bend at the same junction.
    const bank = city.roads.find(r => r.x2 === -280 && Math.round(r.z2) === 11 && r.width === 6);
    expect(bank).toBeDefined();
    expect(bank!.z1).toBeCloseTo(bank!.z2, 5);
    const turn = city.roads.find(r => r.x1 === -280 && r.x2 === -280 && Math.round(r.z1) === 11)!;
    expect(turn.z1).toBeCloseTo(bank!.z2, 5);
    expect(turn.width).toBe(bank!.width);
    expect(city.roads.find(r => r.x1 === -280 && r.x2 === -280 && r.z2 === 230)).toMatchObject({
      z1: turn.z2, width: 4,
    });
    expect(city.roads.find(r => r.z1 === 230 && r.z2 === 230 && r.x1 === -280)?.width).toBe(4);
    const ribbon = chains.find(c => c.points.some(p => Math.hypot(p.x - turn.x1, p.z - turn.z1) < .001))!;
    const corner = ribbon.points.findIndex(p => Math.hypot(p.x - turn.x1, p.z - turn.z1) < .001);
    expect(corner).toBeGreaterThan(0);
    expect(corner).toBeLessThan(ribbon.points.length - 1);
    expect([-1, 0, 1].map(i => ribbon.widths?.[corner + i] ?? ribbon.width)).toEqual([6, 6, 6]);
    expect(city.overpasses).toHaveLength(7);
    for (const span of city.overpasses) {
      const route = approachTraffic(span.points, city.roads);
      expect(route.start).toHaveLength(2);
      expect(route.end).toHaveLength(2);
    }
  });
});

describe('V2 surface stitching', () => {
  const profile = { sidewalk: 1.5, minSpacing: 16, maxLocalWidth: 5, bankWidth: 6, maxGap: 26 };
  const main = { x1: 0, z1: -65, x2: 0, z2: 65, width: 7 };
  const west = { x1: -65, z1: -4, x2: 0, z2: -4, width: 5 };
  const east = { x1: 0, z1: 4, x2: 65, z2: 4, width: 5 };

  it.each([12, 16])('shares a junction for opposite streets at spacing %s', minSpacing => {
    const input = [west, main, east];
    const config = { ...profile, minSpacing };
    const roads = stitchStreets(input, config, [], []);
    expect(roads).toContain(main);
    const { patches } = streetSurfaces(roads);
    expect(patches).toHaveLength(1);
    expect(patches[0].center.x).toBeCloseTo(0);
    expect(patches[0].center.z).toBeCloseTo(0);
    expect(patches[0].sidewalks).toHaveLength(4);
    expect(stitchStreets([east, main, west], config, [], [])).toEqual(expect.arrayContaining(roads));
    expect(stitchStreets(input, { ...config, reserved: [main] }, [], [])).toEqual(input);
    expect(stitchStreets(input, config, [], [{ x: 0, z: 4 }])).toEqual(input);
    const access = { ...main, x1: -18, x2: -18 };
    expect(stitchStreets([...input, access], config, [], [])).toEqual([...input, access]);
  });

  it('limits a sideways connection by distance, water, occupied lots and elevated routes', () => {
    const bank = { x1: -44, z1: -16, x2: -20, z2: 0, width: 6 };
    const input = [bank, main];
    const roads = stitchStreets(input, profile, [], []);
    expect(roads).toHaveLength(3);
    expect(streetSurfaces(roads).patches[0].sidewalks).toHaveLength(3);
    expect(stitchStreets(input, { ...profile, maxGap: 19 }, [], [])).toEqual(input);
    const water = [{ points: [{ x: -16, z: -25 }, { x: -5, z: 0 }, { x: -16, z: 25 }] }];
    expect(stitchStreets(input, profile, water, [])).toEqual(input);
    const reserved = [{ ...main, x1: -9, x2: -9 }];
    expect(stitchStreets(input, { ...profile, reserved }, [], [])).toEqual(input);
    const bounds = { min: { x: -90, z: -90 }, max: { x: 90, z: 90 } };
    const occupied = { roads: [], locations: [{ x: -10, z: 0, width: 5, depth: 24 }] };
    const withLot = metropolisTurns([...input, { ...west, z1: 41, z2: 41 }, { ...east, z1: 49, z2: 49 }],
      1.5, [], occupied, [], bounds).streets;
    expect(withLot.some(r => r.x1 === -20 && r.x2 === 0)).toBe(false);
    expect(streetSurfaces(withLot).patches.some(p => p.sidewalks.length === 4)).toBe(true);
  });

  it('ends a parallel bank at a continuing street without stranding a side road', () => {
    const bank = { x1: -40, z1: 0, x2: 18, z2: 0, width: 6 };
    const branch = { x1: 0, z1: 0, x2: 55, z2: 12, width: 5 };
    const inlet = { ...main, x1: 9, x2: 9 };
    const fitted = stitchStreets([bank, branch], profile, [], []);
    expect(fitted).toEqual([{ ...bank, x2: 0 }, branch]);
    const busy = [bank, branch, inlet];
    expect(stitchStreets(busy, profile, [], [])).toContainEqual(bank);
  });

  it('fits a T near a shallow bank bend only when the bend is free', () => {
    const bank = [{ x1: -24, z1: 0, x2: 0, z2: 0, width: 6 },
      { x1: 0, z1: 0, x2: 24, z2: 1, width: 6 }];
    const local = { x1: -3, z1: 0, x2: -3, z2: 85, width: 4 };
    const input = [local, ...bank];
    const roads = stitchStreets(input, profile, [], []);
    expect(streetSurfaces(roads).patches).toHaveLength(1);
    expect(stitchStreets(input, profile, [], [{ x: 0, z: 0 }])).toEqual(input);
    expect(stitchStreets(input, { ...profile, blocked: () => true }, [], [])).toEqual(input);
  });

  it('keeps narrower streets separate when a shared chain would change their width', () => {
    const roads = stitchStreets([main, west, { ...east, width: 3 }], profile, [], []);
    const { patches } = streetSurfaces(roads);
    expect(patches.map(p => p.sidewalks.length)).toEqual([3, 3]);
    expect(roads.filter(r => r.width === 3)).toHaveLength(2);
    expect(roads.filter(r => r.width === 5)).toHaveLength(2);
  });

  it('keeps flyover traffic paths independent while joining surface streets away from the ramps', () => {
    const city = generateCity({ min: { x: -280, z: -230 }, max: { x: 280, z: 230 } },
      { layout: 'METROPOLIS', sectionType: 'MIXED', overpassDensity: 'heavy', water: 'NONE', excludeRoads: false },
      { roads: [], locations: [] }, seededRng(731));
    expect(city.overpasses).toHaveLength(1);
    const { points } = city.overpasses[0];
    expect(approachTraffic(points, city.roads).used).toHaveLength(2);
    const { patches } = streetSurfaces(city.roads, points);
    expect(patches.filter(p => Math.abs(p.center.x - 9) < 1 && p.center.z > 80 && p.center.z < 170)
      .map(p => p.sidewalks.length).sort()).toEqual([3, 3, 4]);
  });

  it.each([[0, 0], [158.75, -452.25]])('connects interior ends in the river review at offset %s, %s', (x, z) => {
    const city = generateCity({ min: { x: x - 280, z: z - 230 }, max: { x: x + 280, z: z + 230 } },
      { layout: 'METROPOLIS', sectionType: 'MIXED', overpassDensity: 'heavy', water: 'RIVER', excludeRoads: false },
      { roads: [], locations: [] }, seededRng(731));
    const links = city.overpasses.flatMap(span => span.points);
    const loose = city.roads.flatMap(r => [[r.x1, r.z1], [r.x2, r.z2]].filter(([u, v]) =>
      Math.abs(u - x) < 279.99 && Math.abs(v - z) < 229.99 &&
      !links.some(p => Math.hypot(u - p.x, v - p.z) < .001) &&
      !city.roads.some(s => r !== s && pointToSegmentDist(u, v, s.x1, s.z1, s.x2, s.z2) < .001)));
    expect(loose).toEqual([]);
  });
});

describe('local junction retries', () => {
  const profile = { sidewalk: 1.5, minSpacing: 16, maxLocalWidth: 5, bankWidth: 6, maxGap: 26,
    inside: ({ x, z }: { x: number; z: number }) => x > -90 && x <= 1 && Math.abs(z) < 70 };
  const host = { x1: 0, z1: -75, x2: 0, z2: 75, width: 6 };
  const stem = { x1: -90, z1: 0, x2: -15, z2: 0, width: 4 };
  const input = [host, stem];

  it.each([12, 16])('closes a dry gap, preserving the untouched ends at spacing %s', minSpacing => {
    const old = structuredClone(input);
    const fitted = retryJunctions(input, { ...profile, minSpacing }, [], [], streetSurfaces);
    expect(input).toEqual(old);
    expect(fitted).toContain(host);
    expect(fitted).toContainEqual(stem);
    expect(streetSurfaces(fitted).patches.map(p => p.center)).toEqual([{ x: 0, z: 0 }]);
    expect(retryJunctions(fitted, profile, [], [], streetSurfaces)).toEqual(fitted);
  });

  it('rejects a distant road, a reserved ramp, a lot or a shoreline in the sidewalk', () => {
    const strip = [{ points: [{ x: -10, z: 3 }, { x: -8, z: 3 }, { x: -8, z: 45 }, { x: -10, z: 45 }] }];
    const ramp = { ...host, x1: -8, x2: -8 };
    const far = [host, { ...stem, x2: -27, width: 6 }];
    expect(retryJunctions(far, profile, [], [], streetSurfaces)).toEqual(far);
    expect(retryJunctions(input, { ...profile, reserved: [ramp] }, [], [], streetSurfaces)).toEqual(input);
    expect(retryJunctions(input, { ...profile, blocked: () => true }, [], [], streetSurfaces)).toEqual(input);
    const detour = retryJunctions(input, profile, strip, [], streetSurfaces);
    expect(streetSurfaces(detour).patches.map(p => p.center)).toEqual([{ x: 0, z: -16 }]);
    const opposite = { points: strip[0].points.map(p => ({ x: p.x, z: -p.z })) };
    expect(retryJunctions(input, profile, [...strip, opposite], [], streetSurfaces)).toEqual(input);
  });

  it('trims an overrun within the host sidewalk and leaves a through street intact', () => {
    const rules = { ...profile, inside: ({ x, z }: { x: number; z: number }) => Math.abs(x) < 90 && Math.abs(z) < 70 };
    const short = { ...stem, x2: 3 };
    const fitted = retryJunctions([host, short], rules, [], [], streetSurfaces);
    expect(fitted).toContain(host);
    expect(Math.max(...fitted.map(r => r.x2))).toBeCloseTo(0, 6);
    expect(streetSurfaces(fitted).patches).toHaveLength(1);
    const through = [host, { ...stem, x2: 90 }];
    expect(retryJunctions(through, rules, [], [], streetSurfaces)).toEqual(through);
  });

  it('removes a buried duplicate with no destination, preserving the bank', () => {
    const stub = { x1: 0, z1: -12, x2: -0.4, z2: 4, width: 5 };
    // A perimeter exit is exempt from general dead-end pruning. A
    // completely buried duplicate still has no independent surface.
    const locked = { ...profile, inside: () => false };
    expect(retryJunctions([host, stub], locked, [], [], streetSurfaces)).toEqual([host]);
    const spur = { ...stem, z1: 4, x2: -0.4, z2: 4 };
    expect(retryJunctions([host, stub, spur], locked, [], [], streetSurfaces)).toContain(stub);
  });

  it('moves a crowded crossing inland without touching the fixed bridge, unrelated roads or traffic lead', () => {
    const bank = { x1: -120, z1: 0, x2: 120, z2: 0, width: 6 };
    const approach = { ...host, z2: 0, width: 4 };
    const link = { ...approach, z1: 0, z2: 4.5 };
    const near = { ...bank, z1: -8.6, z2: -8.6, width: 5 };
    const far = { ...near, z1: -50, z2: -50 };
    const roads = [bank, approach, near, far];
    const rules = { ...profile, inside: ({ x, z }: { x: number; z: number }) => Math.abs(x) < 120 && z > -75, reserved: [link] };
    const fitted = retryJunctions(roads, rules, [], [link], streetSurfaces);
    expect(fitted).toEqual(expect.arrayContaining([bank, approach, far]));
    expect(fitted).not.toContain(near);
    const { patches } = streetSurfaces([...fitted, link], [{ x: 0, z: 4.5 }]);
    expect(patches.map(p => Math.round(p.center.z)).sort((a, b) => a - b)).toEqual([-50, -16, 0]);
    const blocked = retryJunctions(roads, { ...rules, blocked: () => true }, [], [link], streetSurfaces);
    expect(blocked).toEqual(roads);
  });

  it('fits a compact return only if all of it stays clear', () => {
    const street = { ...stem, x2: -20 };
    const loop = retryJunctions([street], profile, [], [], streetSurfaces);
    expect(loop).toHaveLength(8);
    expect(streetSurfaces(loop).patches).toHaveLength(1);
    const lot = { ...profile, blocked: (r: { x1: number; x2: number }) => r.x1 > -8 || r.x2 > -8 };
    expect(retryJunctions([street], lot, [], [], streetSurfaces)).toEqual([street]);
  });

  it.each([false, true])('carries the bank width to the next junction if clear, reversed %s', reverse => {
    const bank = { x1: -60, z1: 0, x2: 0, z2: 0, width: 6 };
    const narrow = { ...host, z1: reverse ? 75 : 0, z2: reverse ? 0 : 75, width: 4 };
    const cross = { ...bank, z1: 40, z2: 40, width: 5 };
    const roads = [bank, narrow, cross];
    const rules = { ...profile, inside: () => false };
    const result = retryJunctions(roads, rules, [], [], streetSurfaces);
    expect(result.filter(r => r !== bank && r !== cross).map(r => r.width)).toEqual(reverse ? [4, 6] : [6, 4]);
    const blocked = { ...rules, blocked: (r: { width?: number }) => r.width === 6 };
    expect(retryJunctions(roads, blocked, [], [], streetSurfaces)).toEqual(roads);
    const strip = [{ points: [{ x: 4, z: 15 }, { x: 6, z: 15 }, { x: 6, z: 25 }, { x: 4, z: 25 }] }];
    expect(retryJunctions(roads, rules, strip, [], streetSurfaces)).toEqual(roads);
  });

  it('prunes only the free stub back to the nearest contact, protecting occupied frontage', () => {
    const back = { ...host, x1: -40, x2: -40 };
    const road = { ...stem, x2: 14 };
    const roads = [host, back, road];
    const inside = ({ x, z }: { x: number; z: number }) => x > -90 && x < 15 && Math.abs(z) < 70;
    const rules = { ...profile, inside };
    const fitted = retryJunctions(roads, rules, [], [], streetSurfaces);
    expect(fitted).toEqual([host, back, { ...road, x2: 0 }]);
    expect(streetSurfaces(fitted).patches).toHaveLength(2);
    const blocked = (r: { x1: number; x2: number }) => Math.max(r.x1, r.x2) > 10;
    expect(retryJunctions(roads, { ...rules, blocked }, [], [], streetSurfaces)).toEqual(roads);
  });

  it('connects the bank to nearby avenue pavement while preserving the adjacent bridge junction', () => {
    const city = generateCity({ min: { x: -280, z: -230 }, max: { x: 280, z: 230 } },
      { layout: 'METROPOLIS', sectionType: 'MIXED', overpassDensity: 'heavy', water: 'RIVER' },
      { roads: [], locations: [] }, seededRng(11));
    const { patches } = streetSurfaces(city.roads, city.overpasses.flatMap(o => o.points));
    const near = (x: number, z: number) => patches.some(p => Math.hypot(p.center.x - x, p.center.z - z) < 2);
    expect(near(-256, 36)).toBe(true);
    expect(near(-212, -22)).toBe(true);
    expect(near(-212, -2)).toBe(true);
  });

  it('joins a clipped bank to the perimeter on a small map', () => {
    const city = generateCity({ min: { x: -170, z: -140 }, max: { x: 170, z: 140 } },
      { layout: 'METROPOLIS', sectionType: 'MIXED', overpassDensity: 'heavy', water: 'RIVER' },
      { roads: [], locations: [] }, seededRng(10));
    const bend = city.roads.find(r => r.width === 6 && r.x2 === -170 && r.z2 > 19 && r.z2 < 23);
    // The opposite bank already meets the edge. Its unused tail toward
    // the water should stop exactly at that corner.
    const upper = city.roads.find(r => r.x1 === -170 && r.x2 === -170 && Math.round(r.z2) === -32);
    expect(upper?.z2).toBeCloseTo(-31.95, 1);
    expect(city.roads.some(r => r.width === 6 && r.x1 === -170 && Math.abs(r.z1 - upper!.z2) < .001)).toBe(true);
    expect(bend).toBeDefined();
    expect(city.roads.some(r => r.width === bend!.width && r.x1 === bend!.x2 && r.z1 === bend!.z2)).toBe(true);
  });
});

describe('overlapping surface roads', () => {
  const rules = { sidewalk: 1.5, minSpacing: 16, maxLocalWidth: 5, bankWidth: 6, maxGap: 26,
    inside: () => false };
  const row = { x1: -115, z1: 0, x2: 115, z2: 0, width: 5 };
  const cross = (x: number, z2 = 80) => ({ x1: x, z1: -80, x2: x, z2, width: 4 });
  const bank = [[-110, 20], [-60, 20], [-35, 2], [-15, 2], [15, 2], [35, 2], [60, 20], [110, 20]];
  const shore = bank.slice(1).map(([x2, z2], i) => ({
    x1: bank[i][0], z1: bank[i][1], x2, z2, width: 6,
  }));
  const input = [row, cross(-80), cross(80), cross(0, 2), ...shore];

  it.each([0, .45, 1.57, 2.8])('merges a long parallel run without stranding its middle branch at %s radians', angle => {
    const rotate = (x: number, z: number) => ({
      x: 733.25 + Math.cos(angle) * x - Math.sin(angle) * z,
      z: -510.125 + Math.sin(angle) * x + Math.cos(angle) * z,
    });
    const roads = input.map(({ x1, z1, x2, z2, width }) => {
      const a = rotate(x1, z1), b = rotate(x2, z2);
      return { x1: b.x, z1: b.z, x2: a.x, z2: a.z, width };
    }).reverse();
    const result = retryJunctions(roads, rules, [], [], streetSurfaces);
    const remaining = result.filter(r => r.width === row.width);
    expect(remaining).toHaveLength(2);
    for (const r of remaining) expect(Math.hypot(r.x1 - r.x2, r.z1 - r.z2)).toBeCloseTo(35);
    const { patches } = streetSurfaces(result);
    for (const p of [rotate(-80, 0), rotate(80, 0), rotate(0, 2)]) {
      expect(patches.some(q => q.sidewalks.length === 3 &&
        Math.hypot(p.x - q.center.x, p.z - q.center.z) < .001)).toBe(true);
    }
  });

  it('retains a route if the bank is broken, a side street depends on it, or the crossing is reserved', () => {
    const reserved = [cross(-25)];
    const blocked = () => true;
    expect(retryJunctions(input, { ...rules, reserved }, [], [], streetSurfaces)).toContain(row);
    expect(retryJunctions(input, { ...rules, blocked }, [], [], streetSurfaces)).toContain(row);
    expect(retryJunctions(input.filter(r => r !== shore[3]), rules, [], [], streetSurfaces)).toContain(row);
    expect(retryJunctions([...input, cross(23, 0)], rules, [], [], streetSurfaces)).toContain(row);
  });

  it('keeps a terminal bank connected when its last point rests on the duplicate', () => {
    const end = { x1: 0, z1: 2, x2: 20, z2: 0, width: 6 };
    const duplicate = { ...row, x1: -20, z1: 2, x2: 20 };
    const lead = { ...end, x1: -40, z1: 2, x2: 0, z2: 2 };
    expect(retryJunctions([lead, end, duplicate], rules, [], [], streetSurfaces)).toContain(duplicate);
  });

  it('opens an oblique short end by moving its tip while keeping the elbow', () => {
    const main = cross(0);
    const bank = { x1: -42, z1: 29, x2: -12, z2: 5, width: 6 };
    const last = { x1: -12, z1: 5, x2: 0, z2: 0, width: 6 };
    const roads = [bank, last, main];
    const settings = { ...rules, inside: ({ x, z }: { x: number; z: number }) => x >= -15 && Math.abs(z) < 12 };
    expect(streetSurfaces(roads).patches).toHaveLength(0);
    const result = retryJunctions(roads, settings, [], [], streetSurfaces);
    expect(result).toContain(bank);
    expect(result).toContain(main);
    expect(result).toContainEqual({ ...last, z2: 5 });
    expect(streetSurfaces(result).patches.map(p => p.center)).toEqual([{ x: 0, z: 5 }]);
    const blocked = { ...settings, blocked: () => true };
    expect(retryJunctions(roads, blocked, [], [], streetSurfaces)).toEqual(roads);
  });

  it('drops an inland duplicate on a surface avenue but never on a flyover', () => {
    const avenue = { ...row, width: 9 };
    const redundant = { ...row, x1: -73, x2: 73 };
    const roads = [avenue, redundant];
    expect(retryJunctions(roads, rules, [], [], streetSurfaces)).toEqual([avenue]);
    expect(retryJunctions(roads, { ...rules, reserved: [avenue] }, [], [], streetSurfaces)).toEqual(roads);
  });

  it('backs a shallow bank approach up to a dry perpendicular T without crossing a lot', () => {
    const avenue = { ...row, width: 9 };
    const bend = { x1: -25, z1: 30, x2: 0, z2: 11, width: 6 };
    const tip = { ...bend, x1: 0, z1: 11, x2: 25, z2: 5 };
    const roads = [avenue, bend, tip];
    const profile = { ...rules, inside: (p: { x: number; z: number }) => p.x > -25 && p.x < 80 };
    const result = retryJunctions(roads, profile, [], [], streetSurfaces);
    expect(result).toContain(avenue);
    expect(result.some(r => r.width === 6 && Math.abs(r.x1 - r.x2) < .001 && Math.abs(r.z2) < .001)).toBe(true);
    expect(streetSurfaces(result).patches).toHaveLength(1);
    expect(retryJunctions(roads, { ...profile, blocked: () => true }, [], [], streetSurfaces)).toEqual(roads);
  });
});

describe('surface segment network', () => {
  const profile = { sidewalk: 1.5, history: 25, maxLocalWidth: 5, bankWidth: 6, minSpacing: 16, maxGap: 26 };
  const road = (x1: number, z1: number, x2: number, z2: number, width = 4) => ({ x1, z1, x2, z2, width });

  it('orders transverse cuts, T ends and collinear contacts without cutting a reserved crossing', () => {
    const main = road(0, 0, 100, 0);
    const deck = road(50, -30, 50, 30);
    const graph = streetGraph([road(80, -20, 80, 0), main, deck, road(15, -5, 25, 5), road(100, 0, 111, 0)], [deck]);
    expect(graph.runs.get(main)?.map(e => [e.b.x, e.b.arms.length])).toEqual([[20, 4], [80, 3], [100, 2]]);
    expect(graph.runs.has(deck)).toBe(false);
    expect(main).toEqual(road(0, 0, 100, 0));
  });

  it('counts 25 actual segments back from the tip in mixed direction, ignoring unrelated IDs', () => {
    const chain = Array.from({ length: 26 }, (_, i) => i % 2 ? road(i + 1, 0, i, 0) : road(i, 0, i + 1, 0));
    const nearby = road(1, 2, 25, 2);
    const graph = streetGraph([chain[0], nearby, ...chain.slice(1).reverse()]);
    const recent = graph.recent(chain[0], { x: 0, z: 0 }, 25);
    expect(recent(chain[24], { x: 24.5, z: 0 })).toBe(true);
    expect(recent(chain[25], { x: 25.5, z: 0 })).toBe(false);
    expect(recent(nearby, { x: 2, z: 2 })).toBe(false);
    expect(graph.recent(chain[25], { x: 26, z: 0 }, 25)(chain[1], { x: 1.5, z: 0 })).toBe(true);
  });

  it('stops at the first host, including when a pond only touches the edge of the approach', () => {
    const streets = [road(0, -60, 0, 0), road(-50, 24, 50, 24, 7), road(-50, 7, 50, 7, 7)];
    const fixed = [{ x: 0, z: -60 }];
    expect(finishLocalEnds(streets, profile, [], fixed)[0].z2).toBeCloseTo(7);
    const pond = [{ points: [{ x: 1, z: 4 }, { x: 4, z: 4 }, { x: 2, z: 9 }] }];
    expect(finishLocalEnds(streets, profile, pond, fixed)).toEqual(streets);
    expect(finishLocalEnds(streets, { ...profile, blocked: () => true }, [], fixed)).toEqual(streets);
  });

  it('pivots only a loose terminal and requires both space and an open T', () => {
    const streets = [road(0, -70, 0, -22), road(0, -22, 5, -9), road(-60, 0, 60, 0)];
    const tryJoin = (space: boolean, opens: boolean) => pivotEnds(streets, [],
      { ...profile, reserved: [], inside: () => true }, () => space, () => opens);
    expect(tryJoin(true, true)).toEqual([streets[0], road(0, -22, 0, 0), streets[2]]);
    expect(tryJoin(false, true)).toBe(streets);
    expect(tryJoin(true, false)).toBe(streets);
  });

  it('cuts a long perimeter tail lying on the water boundary back to its first dry turn', () => {
    const coast = [{ points: [{ x: -100, z: 0 }, { x: -10, z: 0 }, { x: -10, z: -40 }, { x: -100, z: -40 }] }];
    const streets = [road(-70, 0, 60, 0, 5), road(0, -60, 0, 0, 6)];
    const rules = { ...profile, inside: () => false };
    for (const reverse of [true, false]) {
      const main = reverse ? road(60, 0, -70, 0, 5) : streets[0];
      const parts = trimWaterTails([main, streets[1]], rules, coast, [], () => true);
      expect(parts[0]).toEqual(reverse ? road(60, 0, 0, 0, 5) : road(0, 0, 60, 0, 5));
      expect(parts[1]).toEqual(streets[1]);
    }
  });

  it('sees partial pavement over water between two dry banks and protects a separated crossing', () => {
    const water = [{ points: [{ x: -10, z: 1 }, { x: 10, z: 1 }, { x: 10, z: 24 }, { x: -10, z: 24 }] }];
    const main = road(-90, 0, 90, 0);
    const streets = [main, road(-20, -50, -20, 0), road(20, -50, 20, 0)];
    expect(trimWaterTails(streets, profile, water, [], () => true))
      .toEqual([road(-90, 0, -20, 0), road(20, 0, 90, 0), ...streets.slice(1)]);
    expect(trimWaterTails(streets, { ...profile, reserved: [main] }, water, [], () => true)).toBe(streets);
    expect(trimWaterTails(streets, profile, water, [{ x: 0, z: 0 }], () => true)).toBe(streets);
  });

  it.each([[340, 280, 9], [320, 720, 1], [320, 720, 2026]])(
    'keeps the river mouth open across a %i by %i boundary (seed %i)', (w, h, seed) => {
      const city = generateCity({ min: { x: -w / 2, z: -h / 2 }, max: { x: w / 2, z: h / 2 } },
        { layout: 'METROPOLIS', sectionType: 'MIXED', water: 'RIVER', overpassDensity: 'heavy', excludeRoads: false },
        { locations: [], roads: [] }, seededRng(seed));
      const points = city.waterBodies[0].points;
      const bank = points.filter(p => w > h ? p.x === w / 2 : p.z === h / 2);
      expect(bank).toHaveLength(2);
      const x = (bank[0].x + bank[1].x) / 2, z = (bank[0].z + bank[1].z) / 2;
      expect(city.roads.some(r => pointToSegmentDist(x, z, r.x1, r.z1, r.x2, r.z2) < .001)).toBe(false);
    });

  it('removes the duplicate fifth arm at a bridge but keeps the lead and every unique feeder', () => {
    const link = road(0, 0, 0, -6);
    const deck = road(0, -6, 0, -35);
    const lead = road(0, 0, 0, 60);
    const bank = [road(-40, 0, 0, 0, 6), road(0, 0, 20, 4, 6), road(20, 4, 40, 0, 6), road(40, 0, 70, 0, 6)];
    const extra = road(40, 0, 0, 0, 5);
    const rules = { ...profile, reserved: [link, deck] };
    const clean = (parts: typeof bank, accept = true) =>
      pruneExtraArms(parts, [link], rules, () => accept);
    expect(clean([...bank, lead, extra])).toEqual([...bank, lead]);
    const feeder = road(20, 0, 20, -30);
    const withFeeder = [...bank, lead, extra, feeder];
    expect(clean(withFeeder)).toEqual(withFeeder);
    const unchanged = [...bank, lead, extra];
    expect(clean(unchanged, false)).toBe(unchanged);
  });

  it('cuts a false fourth arm at the T and leaves real through streets alone', () => {
    const main = road(-40, 0, 40, 0);
    const rules = { ...profile, reserved: [] };
    const overshoot = road(0, -50, 0, 5);
    const cross = road(0, -50, 0, 50);
    const stray = road(90, 0, 95, 0);
    expect(pruneExtraArms([main, overshoot, stray], [], rules, () => true))
      .toEqual([main, road(0, -50, 0, 0)]);
    expect(pruneExtraArms([main, cross], [], rules, () => true)).toEqual([main, cross]);
  });

  it('isolates a rejected corner without dropping other valid repairs', () => {
    const first = [road(0, 0, 20, 0), road(20, 0, 20, 20, 5)];
    const second = [road(50, 0, 70, 0), road(70, 0, 70, 20, 5)];
    const result = continuousWidths([...first, ...second], [], [], 5, parts => parts[1].width === 5);
    expect(result.map(r => r.width)).toEqual([4, 5, 4, 4]);
  });

  it('keeps one section through a bend up to the first T and respects lot and landing reservations', () => {
    const side = road(0, 0, 0, 90, 5), cross = road(0, 40, 60, 40), main = road(-60, 0, 0, 0);
    const streets = [main, side, cross];
    expect(continuousWidths(streets, [], [], 5)).toEqual([main, road(0, 0, 0, 40), road(0, 40, 0, 90, 5), cross]);
    expect(continuousWidths(streets, [], [{ x: 0, z: 0 }], 5)).toBe(streets);
    expect(continuousWidths(streets, [side], [], 5)).toBe(streets);
  });
});
