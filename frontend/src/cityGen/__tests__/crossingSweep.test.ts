// @vitest-environment node
import { Euler, Matrix3, Matrix4, Vector3 } from 'three';
import { OBB } from 'three/examples/jsm/math/OBB.js';
import { expect, it, vi } from 'vitest';
import { approachTraffic, buildOverpassGeometry, pointToSegmentDist, sampleOverpassPath } from '../../utils/overpassHelpers';
import { streetSurfaces } from '../../utils/junctions';
import { generateCity } from '../index';
import * as legacy from '../bridges';
import { planBridges } from '../v2/crossings/bridge';
import * as preset from '../metropolis';
import { seededRng } from '../rng';
import type { GenerateCityResult } from '../types';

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
  expect(planBridges(banks.slice(1), river, profile)).toEqual([]);
  expect(planBridges(banks, river, { ...profile, maxSpan: 59 })).toEqual([]);
  expect(planBridges(banks, river, profile, undefined, { roads: [street(30, 4)], locations: [] })).toEqual([]);
});

it('bypasses legacy siting and fits the seed 731 landings on dry banks', () => {
  const spy = vi.spyOn(legacy, 'findBridges');
  try {
    const bounds = { min: { x: -280, z: -230 }, max: { x: 280, z: 230 } };
    const options = { sectionType: 'MIXED', water: 'RIVER', overpassDensity: 'heavy' } as const;
    const empty = { roads: [], locations: [] };
    const city = generateCity(bounds, { ...options, layout: 'METROPOLIS' }, empty, seededRng(731));
    expect(spy).not.toHaveBeenCalled();
    expect(city.overpasses.map(s => s.width)).toEqual([7, 4, 4, 4, 4, 4, 4]);
    // The avenue now ends at the waterfront sidewalk rather than the road center.
    const avenue = city.overpasses[0];
    expect(avenue.points[0].z).toBeCloseTo(47.893, 2);
    expect(avenue.points[1].z).toBeCloseTo(98.336, 2);
    const { patches } = streetSurfaces(city.roads, avenue.points);
    expect(patches.some(({ center }) => Math.hypot(center.x - 25.094, center.z - 43.1) < 0.01)).toBe(true);
    generateCity(bounds, { ...options, layout: 'GRID' }, empty, seededRng(731));
    expect(spy).toHaveBeenCalledOnce();
  } finally { spy.mockRestore(); }
});
