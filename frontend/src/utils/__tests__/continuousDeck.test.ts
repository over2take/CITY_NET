import type { BufferGeometry } from 'three';
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { Color } from 'three';
import { THEMES } from '../../theme/themes';
import { continuousDeck, deckLine, deckSeams } from '../continuousDeck';
import { sampleOverpassPath, type OverpassRow } from '../overpassHelpers';
import type { RampJoin } from '../ramps';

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
    // Rails, posts and curb lines are as dim as the edges of the street's sidewalks.
    const lit = points.filter(p => Math.abs(p[3] - .55) < .001);
    expect(lit.length).toBeGreaterThan(4 * path.length);
    for (const p of lit) expect(p.slice(0, 3)).toEqual(paint(theme.primary).map(n => expect.closeTo(n, 3)));
    expect(points.filter(p => p[3] > .701)).toEqual([]);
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

  const lit = (g: ReturnType<typeof deckLine>, hex: string, alpha: number) => {
    const { r, g: green, b } = new Color(hex), color = g.getAttribute('color');
    return pointsOf(g).filter((_, i) => [r, green, b, alpha].every((n, k) => Math.abs(color.getComponent(i, k) - n) < .001));
  };

  it('has dashes instead of its edge where it is open for a ramp', () => {
    const { primary, highlight } = THEMES.classic, build = (open?: { from: number; to: number; side: number }[]) => continuousDeck(path, 6, false, THEMES.classic, undefined, 2, { open });
    const edge = (g: ReturnType<typeof deckLine>, side: number) => lit(g, primary, .55).filter(p => Math.abs(p.side * side - 2.87) < .04 && Math.abs(p.up - .265) < .001).map(p => p.s);
    const open = build([{ from: 21, to: 31, side: 1 }]), inside = (s: number) => s > 21.01 && s < 30.99;
    expect(edge(open, 1).filter(inside)).toEqual([]);
    for (const end of [0, 21, 31, 60]) expect(edge(open, 1).some(s => Math.abs(s - end) < .01)).toBe(true);
    expect(edge(open, -1)).toEqual(edge(build(), -1));
    expect(edge(open, -1).some(inside)).toBe(true);
    // 1.5 long and as far apart, along the edge. The last one stops where the wall is again.
    const dashes = lit(open, highlight, .75);
    expect([...new Set(dashes.map(p => p.s.toFixed(1)))].sort()).toEqual(['21.0', '22.5', '24.0', '25.5', '27.0', '28.5', '30.0', '31.0']);
    expect([...new Set(dashes.map(p => p.side.toFixed(2)))].sort()).toEqual(['2.93', '3.07']);
    expect(lit(build(), highlight, .75)).toEqual([]);
  });

  it('is a ramp with one lane: arrows the way its cars go, down it or up', () => {
    const join = (off: boolean, end = 0) => ({ off, end, edge: [{ x: -8, y: 9, z: -44 }, { x: 10, y: 9, z: -20 }], rim: [{ x: -8, y: 9, z: -44 }, { x: 10, y: 9, z: -20 }] }) as RampJoin<OverpassRow>;
    /** The points of the arrows, each with how far it is ahead of the two corners behind it. */
    const arrows = (off?: boolean, end?: 0 | 1) => {
      const all = lit(continuousDeck(path, 4.4, false, THEMES.classic, undefined, 1, off === undefined ? {} : { joins: [join(off, end)] }), THEMES.classic.highlight, .75);
      const on = all.filter(p => Math.abs(p.side) < .01), back = all.filter(p => Math.abs(Math.abs(p.side) - .75) < .01);
      return on.map((p, i) => [+p.s.toFixed(1), +(p.s - back[2 * i].s).toFixed(1)]);
    };
    expect(arrows(true)).toEqual([[10.9, 1.6], [28.9, 1.6], [46.9, 1.6]]);
    expect(arrows(false)).toEqual([[7.1, -1.6], [25.1, -1.6], [43.1, -1.6]]);
    // One that has lost its road goes down.
    expect(arrows()).toEqual(arrows(true));
    // Where its other end is beside a road, the other way around.
    expect([arrows(false, 1), arrows(true, 1)]).toEqual([arrows(true), arrows(false)]);
  });

  it('widens beside the road it leaves, with its edge along the outside', () => {
    // From 30 before it, on both sides of it in turn.
    const flat = Array.from({ length: 5 }, (_, i) => ({ x: 10 + 9 * i, y: 9, z: -20 + 12 * i })), at = (s: number, side: number) => ({ x: 10 + .6 * s - .8 * side, z: -20 + .8 * s + .6 * side });
    for (const side of [1, -1]) {
      const up = (p: { x: number; z: number }) => ({ ...p, y: 9 }), tip = up(at(-30, -2.2 * side)), join = { off: side > 0, end: 0, edge: [tip, up(at(0, -2.2 * side))], rim: [tip, up(at(0, 2.2 * side))] } as RampJoin<OverpassRow>;
      const g = continuousDeck(flat, 4.4, false, THEMES.classic, undefined, 1, { joins: [join] }), all = g.getAttribute('position'), before = Array.from({ length: all.count }, (_, i) => i)
        .map(i => ({ s: (all.getX(i) - 10) * .6 + (all.getZ(i) + 20) * .8, side: (all.getZ(i) + 20) * .6 - (all.getX(i) - 10) * .8, up: all.getY(i) - 9 })).filter(p => p.s < -.1);
      const paint = g.getAttribute('color'), { r, g: green, b } = new Color(THEMES.classic.primary), isEdge = (i: number) => [r, green, b].every((n, k) => Math.abs(paint.getComponent(i, k) - n) < .001);
      expect(before.some(p => Math.abs(p.s + 30) < .01 && Math.abs(p.side + 2.2 * side) < .01 && Math.abs(p.up - .25) < .001)).toBe(true);
      // Nothing of it reaches over the road it leaves.
      expect(Math.min(...before.map(p => p.side * side))).toBeGreaterThan(-2.45);
      const edges = Array.from({ length: all.count }, (_, i) => i).filter(isEdge).map(i => ({ s: (all.getX(i) - 10) * .6 + (all.getZ(i) + 20) * .8, up: all.getY(i) - 9 }));
      expect(edges.some(p => Math.abs(p.s + 30) < .3 && Math.abs(p.up - .265) < .001)).toBe(true);
      // The lit line is on the road, just inside that edge.
      const outside = before.filter(p => p.s < -20 && Math.abs(p.up - .265) < .001).map(p => (p.side * side - 2.2 - p.s * 4.4 / 30) / Math.hypot(1, 4.4 / 30));
      expect([Math.min(...outside), Math.max(...outside)]).toEqual([-.16, -.1].map(n => expect.closeTo(n, 2)));
      // Paved, 30 long and as wide as the ramp at the end of it.
      const paved = Array.from({ length: g.getIndex()!.count / 3 }, (_, i) => [0, 1, 2].map(k => g.getIndex()!.getX(3 * i + k)).map(n => ({ x: all.getX(n), z: all.getZ(n), up: all.getY(n) - 9 })))
        .filter(t => t.every(p => Math.abs(p.up - .25) < .001 && (p.x - 10) * .6 + (p.z + 20) * .8 < .01));
      expect(paved.reduce((sum, [a, b, c]) => sum + Math.abs((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)) / 2, 0)).toBeCloseTo(66, 1);
    }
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
  // At full strength, unlike those of any other.
  expect(new Set(marked.filter((_, i) => changed[i]).map(c => c.split(',')[3]))).toEqual(new Set(['1']));
  // Every place that changed is one the theme's edge color was on.
  const edge = new Set(plain.filter((_, i) => changed[i]));
  expect(edge.size).toBe(1);
  expect(plain.filter(c => edge.has(c))).toHaveLength(changed.filter(Boolean).length);
  // The road is the first two of every station.
  expect(changed.slice(0, 2 * path.length).some(Boolean)).toBe(false);
});

describe('a deck around a bend', () => {
  /** A quarter of a circle of radius 60, level. */
  const bent = Array.from({ length: 33 }, (_, i) => { const t = i / 32 * Math.PI / 2; return { x: 60 * Math.cos(t), y: 8, z: 60 * Math.sin(t) }; });
  const out = (g: BufferGeometry) => { const at = g.getAttribute('position'); return Array.from({ length: at.count }, (_, i) => Math.hypot(at.getX(i), at.getZ(i)) - 60); };
  it('is as wide as its road all the way, with its dashes between its lanes', () => {
    const all = out(continuousDeck(bent, 9, false, THEMES.classic, undefined, 4));
    expect([Math.min(...all), Math.max(...all)]).toEqual([expect.closeTo(-4.5, 1), expect.closeTo(4.5, 1)]);
    // Two lines, each in the middle of its side of the wall.
    for (const side of [-1, 1]) expect(all.filter(n => Math.abs(n - side * 2.35) < .12).length).toBeGreaterThan(20);
  });
  it('has its middle line and the seams of its sidewalks around the same bend', () => {
    expect(Math.max(...out(deckLine(bent, 9)).map(Math.abs))).toBeCloseTo(.36, 1);
    const seams = out(deckSeams(bent, 9)).map(n => Math.abs(n).toFixed(1));
    expect([...new Set(seams)].sort()).toEqual(['4.5', '6.0']);
  });
});

describe('a deck where another road joins it', () => {
  const path = Array.from({ length: 41 }, (_, i) => ({ x: i * 3, y: 8, z: 0 })), open = [{ from: 50, to: 70, side: 0 }, { from: 50, to: 70, side: 1, mouth: true }];
  const spots = (g: BufferGeometry, up: number) => { const at = g.getAttribute('position'); return Array.from({ length: at.count }, (_, i) => i).filter(i => Math.abs(at.getY(i) - 8 - up) < .001).map(i => ({ x: at.getX(i), z: at.getZ(i) })); };
  const inside = (g: BufferGeometry, up: number, z: number) => spots(g, up).filter(p => p.x > 50.1 && p.x < 69.9 && Math.abs(p.z - z) < .4).length > 0;
  it('has no lines through the junction, nor along the edge it is open on', () => {
    const lines = (more?: object) => { const deck = continuousDeck(path, 9, false, THEMES.classic, undefined, 4, more); return [2.35, -2.35, 4.4, -4.4].map(z => inside(deck, .265, z)); };
    expect(lines()).toEqual([true, true, true, true]);
    expect(lines({ open })).toEqual([false, false, false, true]);
    const middle = (more?: typeof open) => inside(deckLine(path, 9, 4, more), .265 + .85, 0);
    expect([middle(), middle(open)]).toEqual([true, false]);
  });
  it('has rails around it only where they stand, on a narrow one', () => {
    const rail = (more?: object) => { const deck = continuousDeck(path, 3, false, THEMES.classic, undefined, 0, more); return [1.5, -1.5].map(z => inside(deck, .93, z)); };
    expect(rail()).toEqual([true, true]);
    expect(rail({ open })).toEqual([false, true]);
  });
  it('is paved all over the mouth it stops at, with rails around its corners if it has no walls', () => {
    const rows = [0, 1, 2].map(i => [0, 1, 2].map(k => ({ x: 121 + i, z: k - 1 }))), line = [{ x: 121, z: 1 }, { x: 122, z: 1 }, { x: 123, z: 1 }];
    const added = (walls: boolean, up: number) => spots(continuousDeck(path, 9, false, THEMES.classic, undefined, 4, { mouths: [{ y: 8, rows, edges: [{ line, inward: -1 }], shape: [], walls }] }), up).filter(p => p.x > 120.5);
    // Two triangles in each of four squares, and the top of its side.
    expect(added(true, .25)).toHaveLength(24 + 3);
    expect([added(true, .93).length > 0, added(false, .93).length > 0]).toEqual([false, true]);
  });
});
