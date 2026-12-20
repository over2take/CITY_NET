// @vitest-environment node
import { Euler, Matrix3, Matrix4, Vector3 } from 'three';
import { OBB } from 'three/examples/jsm/math/OBB.js';
import { expect, it, vi } from 'vitest';
import { buildOverpassGeometry, pointToSegmentDist } from '../../utils/overpassHelpers';
import { generateCity } from '../index';
import * as preset from '../metropolis';
import { seededRng } from '../rng';
import type { GenerateCityResult } from '../types';

// Check the rendered boxes independently of the planner's projected bounds.
function inspect({ overpasses, roads }: GenerateCityResult) {
  const spans = overpasses.map((span, index) => {
    const { tiles, pillars } = buildOverpassGeometry(span.points, {
      height: span.height, width: span.width, rampLength: span.ramp_length,
      rampLengthStart: span.ramp_length_start, rampLengthEnd: span.ramp_length_end,
      pillarSpacing: span.pillar_spacing,
    }, roads, { otherOverpasses: overpasses.filter((_, i) => i !== index) });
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
        // Both smaller river fixtures have exactly one overlapping approach.
        const removed = water === 'RIVER' && overpassDensity !== 'off' && seed !== 42 ? 1 : 0;
        expect(after.city.overpasses).toHaveLength(before.city.overpasses.length - removed);
        const serialized = JSON.stringify(after);
        expect(JSON.stringify(run()) === serialized).toBe(true);
        if (!removed) {
          expect(JSON.stringify(before) === serialized).toBe(true);
        }
        inspect(after.city);
      }
    }, 30000);
  }
}
