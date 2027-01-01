import { expect, it } from 'vitest';
import { metropolisBridges } from '../metropolis';
import type { OverpassSpec } from '../types';
import { footprintOnRoad } from '../collision';
import { clearCrossings, hitsStructure } from '../v2/crossings/clearance';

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

it('leaves what is standing already, and has the rest give way to it', () => {
  const [a, b] = [deck(6), deck(6, 3)], beside = deck(6, 30);
  // Two that would be in each other's way, as the pieces of one highway are where they meet.
  expect(clearCrossings([deck(6, 5), beside], [], .5, [a, b])).toEqual([a, b, beside]);
  expect(clearCrossings([], [], .5, [a, b])).toEqual([a, b]);
  const highway = { center: { x: 0, z: 0 }, decks: [a, b], strip: { x1: -50, z1: 0, x2: 50, z2: 0, width: 4 } };
  expect(metropolisBridges([deck(6, 5), beside], [], { highway })).toEqual([a, b, beside]);
  expect(metropolisBridges([], [], { highway: { ...highway, decks: [a] } })).toEqual([a]);
  expect(metropolisBridges([beside], [])).toEqual([beside]);
});

it('sees a building the way it is turned on the map', () => {
  const road = { x1: -30, z1: 0, x2: 30, z2: 0, width: 7 };
  const slab = { x: 0, z: 12, width: 30, depth: 4 };
  expect(hitsStructure(road, slab)).toBe(false);
  expect(hitsStructure(road, { ...slab, rotation: Math.PI / 2 })).toBe(true);
  const upright = { x: 0, z: 12, width: 4, depth: 30 };
  expect(hitsStructure(road, upright)).toBe(true);
  expect(hitsStructure(road, { ...upright, rotation: Math.PI / 2 })).toBe(false);
});

it('turns a building the same way the map draws it', () => {
  // A turn of +45 degrees carries the slab's left end toward +z, as three.js does about the y axis.
  const slab = { x: 20, z: 5, width: 30, depth: 2 };
  const left = { x1: 4, z1: 15.6, x2: 9, z2: 15.6, width: 2 };
  expect(hitsStructure(left, { ...slab, rotation: Math.PI / 4 })).toBe(true);
  expect(hitsStructure(left, { ...slab, rotation: -Math.PI / 4 })).toBe(false);
  // Straight on from its other end, past the corner.
  const past = { x1: 33, z1: -9, x2: 36, z2: -9, width: 2 };
  expect(hitsStructure(past, { ...slab, rotation: Math.PI / 4 })).toBe(false);
  expect(hitsStructure(past, { ...slab, width: 40, rotation: Math.PI / 4 })).toBe(true);
});

it('answers as before for a building that is not turned', () => {
  for (let i = 0; i < 400; i++) {
    const o = { x: (i * 7) % 41 - 20, z: (i * 11) % 37 - 18, width: 4 + i % 13, depth: 3 + i % 9 };
    const road = { x1: -15, z1: (i % 21) - 10, x2: 15, z2: ((i * 5) % 21) - 10, width: 2 + i % 6 };
    const before = footprintOnRoad([road], o.x, o.z, o.width, o.depth);
    expect(hitsStructure(road, o)).toBe(before);
    expect(hitsStructure(road, { ...o, rotation: 0 })).toBe(before);
  }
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

it('still rejects the original seed 731 inland ramp conflict', () => {
  const avenue = { ...deck(6, 0, 7), ramp_length: 120, ramp_length_start: 120, ramp_length_end: 120,
    pillar_spacing: 12, points: [
      { x: 25.505, z: -76.899 }, { x: 25.094, z: 43.100 },
      { x: 28.384, z: 104.063 }, { x: 26.142, z: 224.042 },
    ] };
  // Original second span. Its rising approach intersects the first near (22.1, 14).
  const boulevard = {
    ...deck(9, 0, 9), ramp_length: 120, ramp_length_start: 120, ramp_length_end: 120,
    pillar_spacing: 12, points: [
      { x: -41.685, z: -1.686 }, { x: 76.381, z: 19.770 },
      { x: 154.414, z: 45.954 }, { x: 273.007, z: 64.276 },
    ],
  };
  expect(clearCrossings([avenue, boulevard], [], 0)).toEqual([avenue]);
  expect(metropolisBridges([boulevard, avenue], [])).toEqual([boulevard]);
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
