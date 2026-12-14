import { expect, it } from 'vitest';
import { metropolisLayout } from '../../cityGen/metropolis';
import { seededRng } from '../../cityGen/rng';
import { applyRoundabouts } from '../../cityGen/roundabouts';
import { buildRoadRibbonGeometry } from '../roadHelpers';
import { planJunctions, streetSurfaces } from '../junctions';

const main = { x1: -50, z1: 0, x2: 50, z2: 0, width: 8 };
const side = { x1: 0, z1: -50, x2: 0, z2: 50, width: 4 };

it('cuts both long streets and rounds the corners without overlapping ribbons', () => {
  const { chains, patches } = streetSurfaces([main, side]);
  expect(patches).toHaveLength(1);
  expect(chains).toHaveLength(4);
  const [{ points }] = patches;
  expect(points).toHaveLength(28);
  for (const { points: ends, width } of chains) {
    const mouth = ends.find(p => Math.hypot(p.x, p.z) === 6)!;
    expect(points.filter(p => Math.hypot(p.x - mouth.x, p.z - mouth.z) === width / 2)).toHaveLength(2);
  }
  const geometry = buildRoadRibbonGeometry(chains, 1, 3, patches);
  expect(geometry.index!.count).toBe(24 + 28 * 3);
  expect(geometry.attributes.position.count).toBe(16 + 29);
  expect(buildRoadRibbonGeometry(chains, .08).index!.count).toBe(24);
});

it('keeps the far curb straight on a T including roads split at the junction', () => {
  const stem = { ...side, z1: 0 };
  const t = planJunctions([main, stem]);
  expect(t.patches).toHaveLength(1);
  expect(t.segments).toHaveLength(3);
  expect(Math.min(...t.patches[0].points.map(p => p.z))).toBe(-4);
  expect(planJunctions([{ ...main, x2: 0 }, { ...main, x1: 0 }, stem]).patches).toEqual(t.patches);
});

it('leaves bends, acute angles, close crossings and short clipped approaches alone', () => {
  for (const roads of [
    [main, { ...side, z2: 5 }],
    [main, { ...side, x2: 300 }],
    [main, side, { ...side, x1: 10, x2: 10 }],
    [{ ...main, x2: 0 }, { ...side, z1: 0 }],
    applyRoundabouts([main, side], [{ x: 0, z: 0, radius: 16 }]),
  ]) expect(streetSurfaces(roads).patches).toEqual([]);
});

it('rejects a narrow wedge even if the other three turns have room', () => {
  const arms = [0, 50, 150, 250].map(degrees => {
    const angle = degrees * Math.PI / 180;
    return { x1: 0, z1: 0, x2: 60 * Math.cos(angle), z2: 60 * Math.sin(angle), width: 4 };
  });
  expect(streetSurfaces(arms).patches).toHaveLength(0);
});

it.each([42, 731, 2026])('fits generated junctions without moving roads for seed %i', seed => {
  const { roads } = metropolisLayout({ min: { x: -350, z: -300 }, max: { x: 350, z: 300 } }, false, seededRng(seed));
  const copy = structuredClone(roads);
  const { patches } = streetSurfaces(roads);
  expect(roads).toEqual(copy);
  expect(patches.length).toBeGreaterThan(25);
  for (const { center, points } of patches) {
    for (const [i, p] of points.entries()) {
      const q = points[(i + 1) % points.length];
      expect((p.x - center.x) * (q.z - center.z) - (p.z - center.z) * (q.x - center.x)).toBeGreaterThan(0);
    }
  }
});
