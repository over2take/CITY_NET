import { expect, it } from 'vitest';
import { ribbon } from '../ribbon';

it('is a band as wide as asked along a path, just above it', () => {
  const made = ribbon([{ x: 0, y: 8, z: 0 }, { x: 10, y: 8, z: 0 }, { x: 20, y: 8, z: 0 }], 4), at = (i: number) => Array.from({ length: made.length / 3 }, (_, k) => made[k * 3 + i]);
  expect(made).toHaveLength(2 * 2 * 3 * 3);
  expect([Math.min(...at(0)), Math.max(...at(0)), Math.min(...at(2)), Math.max(...at(2)), new Set(at(1))]).toEqual([0, 20, -2, 2, new Set([8.4])]);
  expect(ribbon([{ x: 0, y: 0, z: 0 }], 4)).toEqual([]);
});
