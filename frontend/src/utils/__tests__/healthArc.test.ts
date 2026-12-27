import { describe, it, expect } from 'vitest';
import { healthArc } from '../healthArc';
import { DISC } from '../photoDisc';

// A token's health on the map: round a photo token it follows the ring (the user, 2026-12-27); a rhombus has it as it was.

describe('healthArc', () => {
  it.each([DISC.city, DISC.battle])('round a photo token of %s: on its own middle, outside the ring, one arc outside the other, all in the square', (disc) => {
    for (const battle of [false, true]) {
      const { side, right, health, temp } = healthArc(battle, disc);
      expect(right).toBe(0);
      const edges = [disc, ...health, ...temp, side / 2];
      expect(edges).toEqual([...edges].sort((a, b) => a - b));
      expect(new Set(edges).size).toBe(6);
      // It hugs it: no more than a tenth of the ring between them.
      expect(health[0] - disc).toBeLessThan(disc * 0.1);
    }
  });
  it('a rhombus: beside it in the city, round it on a battle map', () => {
    expect(healthArc(false)).toEqual({ side: 5, right: 2.2, health: [1.75, 2.25], temp: [1.25, 1.6] });
    expect(healthArc(true)).toEqual({ side: 25, right: 0, health: [8, 10], temp: [6.25, 7.5] });
  });
});
