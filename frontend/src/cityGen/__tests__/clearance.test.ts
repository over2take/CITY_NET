import { expect, it } from 'vitest';
import { generateCity } from '../index';
import { metropolisBridges } from '../metropolis';
import { seededRng } from '../rng';
import type { OverpassSpec } from '../types';
import { clearCrossings } from '../v2/crossings/clearance';

function deck(height: number, z = 0, width = 4): OverpassSpec {
  return {
    points: [{ x: -50, z }, { x: 50, z }], height, width,
    ramp_length: 10, ramp_length_start: 10, ramp_length_end: 10, pillar_spacing: 300,
  };
}

it('checks parallel edges even when centerlines never cross', () => {
  const a = deck(6);
  expect(clearCrossings([a, deck(6, 5, 8)], [], 0.5)).toEqual([a]);
  expect(clearCrossings([a, deck(6, 6.1, 8)], [], 0.5)).toHaveLength(2);
});

it('reserves configurable traffic space above the deck surface', () => {
  const spans = [deck(6), { ...deck(6.9), points: [{ x: 0, z: -50 }, { x: 0, z: 50 }] }];
  expect(clearCrossings(spans, [], 0.3)).toHaveLength(2);
  expect(metropolisBridges(spans, [])).toEqual([spans[0]]);
});

it('checks supports against a lower ramp even when its peak is higher', () => {
  const ramp = { ...deck(9), points: [{ x: 0, z: -10 }, { x: 0, z: 90 }], ramp_length_start: 40 };
  const upper = deck(6);
  expect(metropolisBridges([ramp, upper], [])).toHaveLength(2);
  upper.pillar_spacing = 100;
  expect(metropolisBridges([ramp, upper], [])).toEqual([ramp]);
  expect(metropolisBridges([upper, ramp], [])).toEqual([upper]);
});

it('drops only the conflicting boulevard on the seed 731 river', () => {
  const rng = seededRng(731);
  const { overpasses } = generateCity(
    { min: { x: -280, z: -230 }, max: { x: 280, z: 230 } },
    { sectionType: 'MIXED', layout: 'METROPOLIS', water: 'RIVER', overpassDensity: 'heavy' },
    { locations: [], roads: [], waterBodies: [] }, rng);
  expect(overpasses.map(o => o.width)).toEqual([7, 4, 4, 4, 4, 4, 4]);
  // Original second span. Its rising approach intersects the first near (22.1, 14).
  const boulevard = {
    ...deck(9, 0, 9), ramp_length: 120, ramp_length_start: 120, ramp_length_end: 120,
    pillar_spacing: 12, points: [
      { x: -41.685, z: -1.686 }, { x: 76.381, z: 19.770 },
      { x: 154.414, z: 45.954 }, { x: 273.007, z: 64.276 },
    ],
  };
  expect(clearCrossings([overpasses[0], boulevard], [], 0)).toEqual([overpasses[0]]);
  expect(metropolisBridges([boulevard, overpasses[3], overpasses[4]], [])).toHaveLength(3);
});

it('checks near-parallel shoulders even when the centerlines diverge', () => {
  const a = deck(6);
  const angled = { ...deck(6), points: [{ x: -50, z: 3.5 }, { x: 50, z: 5.5 }] };
  expect(metropolisBridges([a, angled], [])).toEqual([a]);
  const clear = { ...angled, points: angled.points.map(p => ({ ...p, z: p.z + 1 })) };
  expect(metropolisBridges([a, clear], [])).toEqual([a, clear]);
});

it('rejects a diagonal approach through a deck but keeps a clear flyover', () => {
  const a = deck(6);
  const diagonal = {
    ...deck(12), points: [{ x: -30, z: -40 }, { x: 30, z: 40 }], ramp_length_start: 100,
  };
  expect(metropolisBridges([a, diagonal], [])).toEqual([a]);
  const high = { ...diagonal, ramp_length_start: 25 };
  expect(metropolisBridges([a, high], [])).toEqual([a, high]);
});
