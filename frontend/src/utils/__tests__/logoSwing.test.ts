import { describe, it, expect } from 'vitest';
import { logoSwing, SWING, SWING_SECONDS } from '../logoSwing';

describe('the sign-in screen\'s logo', () => {
  it('starts facing you, turns to one side, then to the other, and is back where it began', () => {
    expect(logoSwing(0)).toBe(0);
    expect(logoSwing(SWING_SECONDS / 4)).toBeCloseTo(SWING);
    expect(logoSwing(SWING_SECONDS / 2)).toBeCloseTo(0);
    expect(logoSwing((SWING_SECONDS * 3) / 4)).toBeCloseTo(-SWING);
    expect(logoSwing(SWING_SECONDS)).toBeCloseTo(0);
  });

  it('never turns far enough to hide its front, however long it is left open', () => {
    for (let t = 0; t < 3600; t += 0.7) expect(Math.abs(logoSwing(t))).toBeLessThanOrEqual(Math.PI / 4);
  });
});
