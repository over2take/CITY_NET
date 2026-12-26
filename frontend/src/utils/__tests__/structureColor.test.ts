import { describe, expect, it } from 'vitest';
import { generateThemedBuildingsForPlot } from '../../components/Buildings';
import { structureColor } from '../structureColor';

const THEME = '#ff77cc', DISTRICT = '#8800ff';

/** Every style of the first building maker, at a few sizes: how many of its parts have a color, and what each is drawn in. */
function drawn(district: string | null) {
  const colors = new Set<string>(); let colored = 0;
  for (const [zone, styles] of [[.9, 11], [.5, 10], [.1, 1], [-.1, 10], [1.5, 13], [2, 5]]) for (let style = 0; style < styles; style++) for (let size = 0; size < 6; size++) {
    const parts: { color: string }[] = []; let n = style * 97 + size * 31 + 7;
    generateThemedBuildingsForPlot(0, 0, 14 + size * 5, 14 + size * 4, zone, () => false, () => '', {}, parts, [], undefined, size % 2 ? 40 : undefined, style, () => (n = n * 16807 % 2147483647) / 2147483647);
    for (const p of parts) { if (p.color && p.color !== '#00ff00') colored++; colors.add(structureColor(p.color, district, THEME)); }
  }
  return { colored, colors: [...colors].sort() };
}

describe('the color a structure is drawn in', () => {
  it('is its theme\'s for every style of the first buildings, their trees too', () => {
    const { colored, colors } = drawn(null);
    expect(colored).toBeGreaterThan(100);
    expect(colors).toEqual([THEME]);
  });

  it('is its district\'s where it is in one, details too', () => {
    expect(drawn(DISTRICT).colors).toEqual([DISTRICT]);
  });

  it('is the theme\'s for a tree, in a park or planted by hand', () => {
    expect(structureColor('#00ff66', null, THEME)).toBe(THEME);
    expect(structureColor('#00ff66', DISTRICT, THEME)).toBe(DISTRICT);
  });

  it('is its own where it has one, however it is written, and the theme\'s where it has none', () => {
    expect(structureColor('#12ab34', DISTRICT, THEME)).toBe('#12ab34');
    expect(structureColor('#CC3333', null, THEME)).toBe(THEME);
    for (const none of ['', null, undefined, '#00ff00']) expect(structureColor(none, null, THEME)).toBe(THEME);
  });
});
