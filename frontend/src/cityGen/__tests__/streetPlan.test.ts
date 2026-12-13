import { describe, expect, it } from 'vitest';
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
