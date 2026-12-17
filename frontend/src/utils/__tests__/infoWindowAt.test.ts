import { describe, it, expect } from 'vitest';
import { infoWindowAt, INFO_WIDTH } from '../infoWindowAt';
import { TERMINAL_WIDTH } from '../../components/TerminalWindow';

/**
 * Where ID.EXE and SITE.EXE open before anyone moves them (2026-12-17): never over the sidebar's panel (376 wide), where a MELEE is
 * answered with a d20, nor over the dashboard's EDIT (its edge 423 from the right).
 */
describe('infoWindowAt', () => {
  it('as wide as the windows really are', () => expect(INFO_WIDTH).toBe(TERMINAL_WIDTH));

  it('the dashboard closed: the middle, or beside the sidebar where the middle would cover it', () => {
    expect(infoWindowAt({ width: 1920, height: 1080 }, false)).toEqual({ x: 630, y: 340 });
    expect(infoWindowAt({ width: 1280, height: 900 }, false)).toEqual({ x: 384, y: 250 });
  });

  it('open with room between: left of it, at the height it always had', () => {
    expect(infoWindowAt({ width: 1920, height: 1080 }, true)).toEqual({ x: 630, y: 340 });
    const at = infoWindowAt({ width: 1600, height: 900 }, true);
    expect(at).toEqual({ x: 470, y: 250 });
    expect(infoWindowAt({ width: 1500, height: 900 }, true).x + INFO_WIDTH).toBeLessThan(1500 - 423);
  });

  it('open with too little: beside the sidebar still, and low, under its EDIT', () => {
    expect(infoWindowAt({ width: 1280, height: 900 }, true)).toEqual({ x: 384, y: 422 });
    // Over its edge but none of its buttons: no need to go low.
    expect(infoWindowAt({ width: 1440, height: 900 }, true)).toEqual({ x: 384, y: 250 });
  });

  it('a small screen: never off its edge', () => {
    expect(infoWindowAt({ width: 1000, height: 700 }, false)).toEqual({ x: 340, y: 150 });
    expect(infoWindowAt({ width: 600, height: 300 }, true)).toEqual({ x: 0, y: 0 });
  });
});
