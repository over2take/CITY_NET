import { describe, it, expect } from 'vitest';
import { flightMs, flown, scaleToSee } from '../attackSight';

/** A shot that can be seen from across the city (2026-12-22). */
describe('a shot', () => {
  it('as quick as ever close by, longer over a long way, never past its limit', () => {
    expect([0, 40, 100, 400, 700, 5000].map(flightMs)).toEqual([500, 500, 500, 850, 1200, 1200]);
  });

  it('leaves the attacker, lands on the target, and is slowest there', () => {
    expect([flown(0), flown(1)]).toEqual([0, 1]);
    expect(flown(0.5)).toBe(0.75);
  });

  it('its own size close up, and no smaller on screen from far away', () => {
    expect(scaleToSee(0.6, 50, 0.008)).toBe(1);
    expect(scaleToSee(0.6, 750, 0.008)).toBeCloseTo(10);
  });
});
