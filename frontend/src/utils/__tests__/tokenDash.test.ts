import { describe, it, expect } from 'vitest';
import { DASH, dashOffset, dashShare, startDash } from '../tokenDash';

/** A melee attacker's dash (2026-12-22): drawn up to the target and back to where it stood, its place never changed. */
const WHOLE = DASH.out + DASH.strike + DASH.back;

describe('a dash', () => {
  it('goes there, stays for the strike, and comes all the way back', () => {
    expect([dashShare(-5), dashShare(0), dashShare(DASH.out), dashShare(DASH.out + DASH.strike - 1)]).toEqual([0, 0, 1, 1]);
    expect(dashShare(DASH.out / 2)).toBeGreaterThan(0.5);
    const back = [0, 0.25, 0.5, 0.75, 0.99].map((t) => dashShare(DASH.out + DASH.strike + t * DASH.back)!);
    expect(back).toEqual([...back].sort((a, b) => b - a));
    expect(back[4]).toBeLessThan(0.01);
    expect(dashShare(WHOLE)).toBeNull();
  });

  it('stops short of the target, further on a battle map, and is over once back', () => {
    const from = { x: 0, z: 0 };
    startDash(1, { x: 30, z: 40 }, false, 1000);
    startDash(2, { x: 30, z: 40 }, true, 1000);
    const far = (id: number) => { const o = dashOffset(id, from, 1000 + DASH.out)!; return Math.hypot(o.x, o.z); };
    expect(far(1)).toBeCloseTo(45);
    expect(far(2)).toBeCloseTo(41);
    // Toward it, not only as far.
    expect(dashOffset(1, from, 1000 + DASH.out)).toEqual({ x: expect.closeTo(27), z: expect.closeTo(36) });
    expect(from).toEqual({ x: 0, z: 0 });
    expect(dashOffset(1, from, 1000 + WHOLE)).toBeNull();
    // Gone, not only past: an earlier moment finds none.
    expect(dashOffset(1, from, 1000)).toBeNull();
    expect(dashOffset(3, from, 1000)).toBeNull();
  });

  it('stays for as long as its animation lasts', () => {
    expect([dashShare(DASH.out + 800, 900), dashShare(DASH.out + 900 + DASH.back, 900)]).toEqual([1, null]);
    startDash(6, { x: 50, z: 0 }, false, 0, 900);
    expect(dashOffset(6, { x: 0, z: 0 }, DASH.out + 800)).toEqual({ x: 45, z: 0 });
  });

  it('beside the target already, it stays put', () => {
    startDash(4, { x: 3, z: 0 }, false, 0);
    expect(dashOffset(4, { x: 0, z: 0 }, DASH.out)).toEqual({ x: 0, z: 0 });
    startDash(5, { x: 0, z: 0 }, false, 0);
    expect(dashOffset(5, { x: 0, z: 0 }, DASH.out)).toEqual({ x: 0, z: 0 });
  });
});
