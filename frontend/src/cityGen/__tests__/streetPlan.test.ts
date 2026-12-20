import { streetSurfaces } from '../../utils/junctions';
import { describe, expect, it } from 'vitest';
import { approachTraffic, pointToSegmentDist } from '../../utils/overpassHelpers';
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
  ['RIVER', 731, 28.384, 104.063, 5, 7],
  ['LAKE', 42, -39.574, -81.033, 5, 1],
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
    const { patches } = streetSurfaces(city.roads, city.overpasses.flatMap(o => o.points));
    const mouths = patches.map(({ center, sidewalks }) =>
      [Math.round(center.x), Math.round(center.z), sidewalks.length]);
    expect(mouths).toEqual(expect.arrayContaining([
      [26, -173, 3], [26, -155, 3], [280, -26, 3],
      [180, -37, 4], [187, 22, 4], [187, 51, 3], [-153, 79, 4], [-153, 99, 3],
    ]));
    expect(city.overpasses).toHaveLength(7);
    for (const span of city.overpasses) {
      const route = approachTraffic(span.points, city.roads);
      expect(route.start).toHaveLength(2);
      expect(route.end).toHaveLength(2);
    }
  });
});
