import { expect, it } from 'vitest';
import { metropolisLayout } from '../metropolis';
import { seededRng } from '../rng';

const bounds = { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } };
const city = (seed: number) => metropolisLayout(bounds, false, seededRng(seed));

it('repeats a seed, including backwards drags, and varies the streets between seeds', () => {
  const reverse = { min: bounds.max, max: bounds.min };
  expect(metropolisLayout(reverse, false, seededRng(42))).toEqual(city(42));
  expect(city(42).roads).not.toEqual(city(731).roads);
});

it('joins side streets to the main avenue and keeps lots clear of the diagonal', () => {
  for (const seed of [42, 731, 2026]) {
    const { roads, blocks } = city(seed);
    const diagonal = roads.filter(r => r.x1 !== r.x2 && r.z1 !== r.z2);
    expect(diagonal).toHaveLength(1);
    const [b] = diagonal;
    expect([b.x1, b.x2, b.width]).toEqual([-350, 350, 9]);
    const avenue = roads.find(r => r.width === 7)!;
    expect([avenue.z1, avenue.z2]).toEqual([-300, 300]);
    const cross = roads.filter(r => r.width === 5);
    expect(cross.some(r => r.x1 === avenue.x1)).toBe(true);
    expect(cross.some(r => r.x2 === avenue.x1)).toBe(true);
    expect(blocks.some(p => p.lot)).toBe(true);
    expect(blocks.some(p => !p.lot && p.x > avenue.x1)).toBe(true);
    const slope = (b.z2 - b.z1) / (b.x2 - b.x1);
    const clearance = blocks.map(p => Math.abs(p.z - b.z1 - slope * (p.x - b.x1))
      - p.d / 2 - Math.abs(slope) * p.w / 2);
    expect(Math.min(...clearance)).toBeGreaterThan(4.5 * Math.hypot(1, slope));
  }
});

it('cuts the boulevard at both banks of a river', () => {
  const points = [{ x: -10, z: -400 }, { x: 10, z: -400 }, { x: 10, z: 400 }, { x: -10, z: 400 }];
  const { roads } = metropolisLayout(bounds, false, seededRng(42), [{ points }]);
  const spans = roads.filter(r => r.width === 9);
  expect(spans).toHaveLength(2);
  expect(spans[0].x2).toBeCloseTo(-10);
  expect(spans[1].x1).toBeCloseTo(10);
});
