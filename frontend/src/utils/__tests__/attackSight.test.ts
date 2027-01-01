import { describe, it, expect } from 'vitest';
import { stretchOver } from '../attackSight';

describe('an attack across the city (2026-12-22)', () => {
  it('as quick as ever close by, longer over a long way, never past its limit', () => {
    expect([0, 40, 100, 400, 700, 5000].map(stretchOver)).toEqual([1, 1, 1, 1.7, 2.4, 2.4]);
  });
});
