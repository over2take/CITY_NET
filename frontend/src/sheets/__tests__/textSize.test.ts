import { describe, it, expect } from 'vitest';
import { SIZES, SIZE_IDS, NORMAL_SIZE, zoomOf, drawnAt, keptOnScreen } from '../textSize';

// Each person's TEXT SIZE (approved mockup docs/mockups/user-fonts.html, 2026-12-18).

describe('the sizes', () => {
  it('five, from a list; the server keeps the same ids (account_settings.test.js); 100% as today', () => {
    expect(SIZE_IDS).toEqual(['0.9', '1', '1.1', '1.25', '1.5']);
    expect(SIZES.map((s) => s.label)).toEqual(['90%', '100%', '110%', '125%', '150%']);
    expect(zoomOf(NORMAL_SIZE)).toBe(1);
  });

  it('how much bigger each draws; 1 for none or one unknown', () => {
    expect([zoomOf('0.9'), zoomOf('1.25'), zoomOf('1.5'), zoomOf('3'), zoomOf(null), zoomOf(undefined)]).toEqual([0.9, 1.25, 1.5, 1, 1, 1]);
  });
});

describe('a grown window', () => {
  it('drawn at its place divided, as its left and top grow with it', () => {
    expect(drawnAt({ x: 150, y: 75 }, 1.5)).toEqual({ left: 100, top: 50 });
    expect(drawnAt({ x: 150, y: 75 }, 1)).toEqual({ left: 150, top: 75 });
  });

  it('kept on the screen by its grown size; taller than the screen, its top pinned', () => {
    const screen = { w: 1280, h: 900 };
    // 528 wide grown to 792: no further right than 1280 - 792.
    expect(keptOnScreen({ x: 600, y: 100 }, { w: 528, h: 400 }, 1.5, screen)).toEqual({ x: 488, y: 100 });
    expect(keptOnScreen({ x: 600, y: 100 }, { w: 528, h: 400 }, 1, screen)).toEqual({ x: 600, y: 100 });
    expect(keptOnScreen({ x: -20, y: 300 }, { w: 300, h: 700 }, 1.5, screen)).toEqual({ x: 0, y: 0 });
  });

  it('beside the sidebar; over it only as far as one too wide must', () => {
    const screen = { w: 1000, h: 900, left: 371 };
    expect(keptOnScreen({ x: 10, y: 0 }, { w: 300, h: 200 }, 1, screen).x).toBe(371);
    expect(keptOnScreen({ x: 10, y: 0 }, { w: 500, h: 200 }, 1.5, screen).x).toBe(250);
    expect(keptOnScreen({ x: 10, y: 0 }, { w: 1200, h: 200 }, 1, screen).x).toBe(0);
  });
});
