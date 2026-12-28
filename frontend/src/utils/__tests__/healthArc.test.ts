import { describe, it, expect } from 'vitest';
import { healthArc } from '../healthArc';
import { DISC } from '../photoDisc';
import { reachOf } from '../aboveToken';

// A token's health on the map goes round it, as close to a rhombus as to a photo (the user, 2026-12-27).

const SIDES = { width: 3.75, height: 3.75, depth: 3.75 };
describe.each([[false, DISC.city], [true, DISC.battle]])('healthArc, battle map %s', (battle, disc) => {
  const reaches = [disc, ...(['player', 'enemy', 'friendly'] as const).map((k) => reachOf(k, SIDES, battle, false))];
  it('outside the token\'s edge, one arc outside the other, all in the square', () => {
    for (const reach of reaches) {
      const { side, health, temp } = healthArc(battle, reach);
      const edges = [reach, ...health, ...temp, side / 2];
      expect(edges).toEqual([...edges].sort((a, b) => a - b));
      expect(new Set(edges).size).toBe(6);
    }
  });
  it('as far from every token and as wide on it, and close', () => {
    const from = (reach: number) => { const { health, temp } = healthArc(battle, reach); return [...health, ...temp].map((r) => (r - reach).toFixed(6)); };
    for (const reach of reaches) expect(from(reach)).toEqual(from(disc));
    expect(healthArc(battle, disc).health[0] / disc).toBeLessThan(1.1);
  });
});
