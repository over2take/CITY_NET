// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { Color } from 'three';
import { THEMES } from '../../theme/themes';
import { continuousDeck, deckLine, deckSeams } from '../continuousDeck';
import { sampleOverpassPath } from '../overpassHelpers';

const PARAMS = { height: 3, rampLength: 24 };
/** A deck at a slant, 60 long. */
const path = sampleOverpassPath([{ x: 10, z: -20, eased: true }, { x: 46, z: 28 }], PARAMS);
const along = { x: .6, z: .8 };
/** Along the deck, across it, and above the middle of its thickness there. */
const place = (x: number, y: number, z: number) => {
  const s = (x - 10) * along.x + (z + 20) * along.z, f = Math.max(0, Math.min(1, s / 60)) * (path.length - 1), i = Math.min(path.length - 2, Math.floor(f));
  return { s, side: (z + 20) * along.x - (x - 10) * along.z, up: y - (path[i].y + (path[i + 1].y - path[i].y) * (f - i)), y };
};
const pointsOf = (g: ReturnType<typeof deckLine>) => {
  const at = g.getAttribute('position');
  return Array.from({ length: at.count }, (_, i) => place(at.getX(i), at.getY(i), at.getZ(i)));
};

describe('a smooth deck', () => {
  it('has the road under the traffic at every station, with no step between them', () => {
    const deck = continuousDeck(path, 6, true, THEMES.classic), points = pointsOf(deck);
    path.forEach((_, i) => {
      const [left, right] = points.slice(2 * i, 2 * i + 2);
      expect([left.s, right.s]).toEqual([60 * i / (path.length - 1), 60 * i / (path.length - 1)].map(n => expect.closeTo(n, 3)));
      expect([left.side, right.side, left.up, right.up]).toEqual([-3, 3, .25, .25].map(n => expect.closeTo(n, 3)));
      // Each piece shares its corners with the last.
      if (i) expect(deck.getIndex()!.getX((i - 1) * 6)).toBe(2 * i - 2);
    });
    // Level with the streets, whose pavement lies at .05.
    expect([points[0].y, points[2 * path.length - 1].y]).toEqual([.05, .05].map(n => expect.closeTo(n)));
  });

  it('is as wide as its street, with the sidewalk or without', () => {
    for (const [walks, half] of [[true, 4.5], [false, 3]] as const) {
      const sides = pointsOf(continuousDeck(path, 6, walks, THEMES.classic)).map(p => p.side);
      expect([Math.min(...sides), Math.max(...sides)]).toEqual([-half, half].map(n => expect.closeTo(n, 1)));
    }
  });

  it('brings its sidewalk down to the street\'s at both ends', () => {
    const walk = pointsOf(continuousDeck(path, 6, true, THEMES.classic)).filter(p => Math.abs(Math.abs(p.side) - 4.5) < .01);
    for (const end of [0, 60]) {
      const there = walk.filter(p => Math.abs(p.s - end) < .01).map(p => p.y);
      // The streets' sidewalks lie at .03, just under their pavement.
      expect(there.filter(y => Math.abs(y - .03) < .001)).not.toEqual([]);
      // Nothing stands up at the end of the street, not the rail either.
      expect(Math.max(...there)).toBeLessThan(.051);
    }
  });

  it.each(Object.values(THEMES))('is painted in the colors of the streets in $id', theme => {
    const color = continuousDeck(path, 6, true, theme).getAttribute('color');
    expect(color.itemSize).toBe(4);
    const paint = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255].map(v => { const c = v / 255; return c < .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }); };
    // As see-through as the pavement, which the map draws at .7 and the sidewalk at .28.
    expect([0, 1, 2, 3].map(k => color.getComponent(0, k))).toEqual([...paint(theme.border), .7].map(n => expect.closeTo(n, 3)));
    const points = Array.from({ length: color.count }, (_, i) => [0, 1, 2, 3].map(k => color.getComponent(i, k)));
    expect(points.filter(p => Math.abs(p[3] - .28) < .001).length).toBeGreaterThan(4 * path.length);
    // Rails, posts and curb lines are lit as the edges of the buildings are.
    const lit = points.filter(p => p[3] === 1);
    expect(lit.length).toBeGreaterThan(4 * path.length);
    for (const p of lit) expect(p.slice(0, 3)).toEqual(paint(theme.primary).map(n => expect.closeTo(n, 3)));
  });
});

describe('the deck of an overpass', () => {
  const high = (g: ReturnType<typeof deckLine>) => Math.max(...pointsOf(g).map(p => p.up));

  it('has no rails, as walls stand along it, and is the same road otherwise', () => {
    const [bridge, over] = [0, 4].map(lanes => continuousDeck(path, 6, true, THEMES.classic, undefined, lanes));
    expect(high(bridge)).toBeCloseTo(.93, 1);
    // The curb is the highest part left.
    expect(high(over)).toBeCloseTo(.52, 1);
    expect(pointsOf(over).slice(0, 2 * path.length)).toEqual(pointsOf(bridge).slice(0, 2 * path.length));
  });

  it('has dashes between its lanes, every other stretch, where its walls stand', () => {
    const { r, g, b } = new Color(THEMES.classic.highlight), dashes = (lanes: number) => {
      const deck = continuousDeck(path, 6, true, THEMES.classic, undefined, lanes), color = deck.getAttribute('color');
      return pointsOf(deck).filter((_, i) => [r, g, b, .75].every((n, k) => Math.abs(color.getComponent(i, k) - n) < .001));
    };
    expect(dashes(0)).toEqual([]);
    expect(dashes(2)).toEqual([]);
    const four = dashes(4), step = 60 / (path.length - 1), starts = [...new Set(four.map(p => Math.round(p.s / step)))].sort((a, b) => a - b);
    // Four corners to a dash, one on each side of the road.
    expect([...new Set(four.map(p => Math.abs(p.side).toFixed(2)))].sort()).toEqual(['1.53', '1.67']);
    for (const p of four) expect(p.up).toBeCloseTo(.265);
    expect(four.length / 8).toBe(starts.length / 2);
    for (let i = 0; i < starts.length; i += 2) expect([starts[i] % 2, starts[i + 1] - starts[i]]).toEqual([1, 1]);
    expect(Math.min(...four.map(p => p.y))).toBeGreaterThan(1.6);
    expect(new Set(dashes(8).map(p => Math.abs(p.side).toFixed(1))).size).toBe(6);
  });

  it('carries the line down its middle up onto the wall there', () => {
    const line = pointsOf(deckLine(path, 6, 4)), ends = line.filter(p => p.s < .01 || p.s > 59.99), middle = line.filter(p => p.y > 3);
    for (const p of ends) expect([Math.abs(p.side), p.up]).toEqual([.24, .265].map(n => expect.closeTo(n, 3)));
    expect(middle.length).toBeGreaterThan(0);
    // On top of it, and no wider than it is.
    for (const p of middle) expect([Math.abs(p.side), p.up]).toEqual([.144, 1.115].map(n => expect.closeTo(n, 2)));
  });
});

describe('the lines on it', () => {
  it('has one down the middle, as wide as the streets\' own', () => {
    const points = pointsOf(deckLine(path, 6));
    expect(points).toHaveLength(2 * path.length);
    for (const p of points) expect([Math.abs(p.side), p.up]).toEqual([.24, .265].map(n => expect.closeTo(n, 3)));
  });

  it('has a seam across both sidewalks at each station but the ends, and a line along every edge', () => {
    const points = pointsOf(deckSeams(path, 6)), pairs = points.flatMap((p, i) => i % 2 ? [[points[i - 1], p]] : []);
    const across = pairs.filter(([a, b]) => Math.abs(a.s - b.s) < .001), edges = pairs.filter(([a, b]) => Math.abs(a.s - b.s) > .001);
    expect(across).toHaveLength(2 * (path.length - 2));
    for (const pair of across) expect(pair.map(p => Math.abs(p.side)).sort()).toEqual([3, 4.5].map(n => expect.closeTo(n, 3)));
    expect(edges).toHaveLength(4 * (path.length - 1));
    // Above the sidewalk everywhere, so it isn't hidden in it.
    for (const p of points) expect(p.up).toBeGreaterThan(p.s < .01 || p.s > 59.99 ? .23 : .32);
  });
});

it('has only its edges in the color of a marked bridge, and the road stays the street it is', () => {
  const theme = THEMES.ocean, colors = (mark?: string) => { const c = continuousDeck(path, 6, true, theme, mark).getAttribute('color'); return Array.from({ length: c.count }, (_, i) => [c.getX(i), c.getY(i), c.getZ(i), c.getW(i)].join()); };
  const [plain, marked] = [colors(), colors('#8800ff')], changed = plain.map((c, i) => c !== marked[i]);
  expect(changed.some(Boolean)).toBe(true);
  // Every place that changed is one the theme's edge color was on.
  const edge = new Set(plain.filter((_, i) => changed[i]));
  expect(edge.size).toBe(1);
  expect(plain.filter(c => edge.has(c))).toHaveLength(changed.filter(Boolean).length);
  // The road is the first two of every station.
  expect(changed.slice(0, 2 * path.length).some(Boolean)).toBe(false);
});
