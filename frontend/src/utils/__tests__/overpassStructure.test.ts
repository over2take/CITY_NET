// @vitest-environment node
import { Color, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { THEMES } from '../../theme/themes';
import { savedOverpasses, type BridgeLook, type OverpassRow } from '../overpassHelpers';
import { overpassStructure } from '../overpassStructure';
import type { RampJoin } from '../ramps';

const theme = THEMES.classic;
/** 180 long on the x axis, its middle at 0: up 9 on ramps of 70. */
const { path } = savedOverpasses([{ id: 1, points: [{ x: -90, z: 0, eased: true, look: { style: 'plain', sky: 0, banks: [0, 180], walk: true, lanes: 4 } }, { x: 90, z: 0 }],
  height: 9, width: 9, ramp_length: 70, ramp_length_start: 70, ramp_length_end: 70, pillar_spacing: 16 }], [])[0];
const top = (x: number) => { const f = (x + 90) / 180 * (path.length - 1), i = Math.min(path.length - 2, Math.floor(f)); return path[i].y + (path[i + 1].y - path[i].y) * (f - i) + .25; };
const plain = (walk: boolean): BridgeLook => ({ style: 'plain', sky: 0, banks: [0, 180], walk, lanes: 4 });
const build = (more: Partial<Parameters<typeof overpassStructure>[0]> = {}, mark?: string) =>
  overpassStructure({ path, width: 9, look: plain(true), legs: { side: 0, at: [] }, lamps: [], ...more }, theme, mark);
const spots = (g: BufferGeometry) => {
  const at = g.getAttribute('position'), color = g.getAttribute('color');
  return Array.from({ length: at.count }, (_, i) => ({ x: at.getX(i), y: at.getY(i), z: at.getZ(i), up: at.getY(i) - top(at.getX(i)), color: new Color(color.getX(i), color.getY(i), color.getZ(i)).getHexString() }));
};
/** A color on the ground of the map, as see-through as the edges of the sidewalks. */
const faint = (hex: string) => [1, 3, 5].map(i => [theme.background, hex].map(h => parseInt(h.slice(i, i + 2), 16))).map(([low, high]) => Math.round(low + (high - low) * .55).toString(16).padStart(2, '0')).join('');
const light = faint(theme.highlight);
/** How see-through the lines are, of those that pass. */
const seen = (g: BufferGeometry, pass: (p: { x: number; y: number; z: number }) => boolean = () => true) => {
  const at = g.getAttribute('position'), color = g.getAttribute('color');
  return [...new Set(Array.from({ length: at.count }, (_, i) => i).filter(i => pass({ x: at.getX(i), y: at.getY(i), z: at.getZ(i) })).map(i => +color.getW(i).toFixed(2)))].sort();
};
const span = (list: number[]) => [Math.min(...list), Math.max(...list)].map(n => expect.closeTo(n, 2));
/** What stands on the road from here to there. */
const along = (all: ReturnType<typeof spots>, from: number, to: number) => all.filter(p => p.x >= from && p.x <= to && p.up > -.01);

describe('what stands on and under an overpass', () => {
  it('has a wall along each side and a lower one down the middle', () => {
    const level = along(spots(build().solid), -20, 20);
    const outside = level.filter(p => Math.abs(p.z) > 5 && p.color !== light), middle = level.filter(p => Math.abs(p.z) < 1);
    // Upright and square, so each face goes all the way up.
    for (const z of [-6, -5.68, 5.68, 6]) expect(span(outside.filter(p => Math.abs(p.z - z) < .01).map(p => p.up))).toEqual([0, 1.05]);
    expect([...new Set(outside.map(p => p.z.toFixed(2)))].sort()).toEqual(['-5.68', '-6.00', '5.68', '6.00']);
    expect([...new Set(middle.map(p => p.z.toFixed(2)))].sort()).toEqual(['-0.20', '0.20']);
    expect(span(middle.map(p => p.up))).toEqual([0, .85]);
    // Nothing on the lanes.
    expect(level.filter(p => Math.abs(p.z) > .21 && Math.abs(p.z) < 5.6)).toEqual([]);
  });

  it('has no wall where a ramp leaves it, and an end to it on both sides of that', () => {
    const all = spots(build({ open: [{ from: 77, to: 107, side: 1 }] }).solid).filter(p => p.up > -.01 && p.up < 1.2), wall = (side: number) => all.filter(p => p.z * side > 5.6).map(p => p.x);
    expect(wall(1).filter(x => x > -12.99 && x < 16.99)).toEqual([]);
    for (const end of [-13, 17]) expect(wall(1).some(x => Math.abs(x - end) < .01)).toBe(true);
    expect(wall(-1).some(x => x > -12.99 && x < 16.99)).toBe(true);
    // The one in the middle goes on.
    expect(all.some(p => Math.abs(p.z) < .3 && p.x > -12 && p.x < 16)).toBe(true);
  });

  it('is a ramp with one lane: one leg at each place, nothing down its middle, and a wall on along its outside to where it starts to widen', () => {
    const high = Array.from({ length: 26 }, (_, i) => ({ x: i * 3, y: 9, z: 0 })), look = { ...plain(false), lanes: 1 };
    for (const side of [1, -1]) {
      const tip = { x: -30, y: 9, z: -2.2 * side }, joins = [{ off: side > 0, end: 0, edge: [tip, { x: 0, y: 9, z: -2.2 * side }], rim: [tip, { x: 0, y: 9, z: 2.2 * side }] } as RampJoin<OverpassRow>];
      const { solid, lines } = overpassStructure({ path: high, width: 4.4, look, legs: { side: 0, at: [40] }, lamps: [], joined: [true, true], joins }, theme), all = spots(solid);
      expect(seen(lines)).toEqual([.55]);
      const feet = all.filter(p => p.y === 0);
      expect([...new Set(feet.map(p => p.z.toFixed(2)))].sort()).toEqual(['-0.65', '0.65']);
      // One, where wider roads have a pair.
      const pair = spots(overpassStructure({ path: high, width: 4.4, look, legs: { side: 2, at: [40] }, lamps: [], joined: [true, true], joins }, theme).solid).filter(p => p.y === 0);
      expect(feet).toHaveLength(pair.length / 2);
      expect(all.filter(p => p.x > 0 && p.y > 9.26 && Math.abs(p.z) < 1.8)).toEqual([]);
      const before = all.filter(p => p.x < -.4), off = (p: { x: number; z: number }) => (p.z * side - 2.2 - p.x * 4.4 / 30) / Math.hypot(1, 4.4 / 30);
      expect(span(before.map(p => p.y))).toEqual([9.25, 10.3]);
      // Along the line between those two places, on the road's side of it, and its light on the other.
      expect(span(before.filter(p => p.color !== light).map(off))).toEqual([-.32, 0]);
      expect(span(before.filter(p => p.color === light).map(off))).toEqual([0, .05]);
      expect(Math.min(...before.map(p => p.x))).toBeCloseTo(-30, 0);
    }
  });

  it('has a lit line along the outside of each wall', () => {
    const lit = along(spots(build().solid), -20, 20).filter(p => p.color === light);
    expect([...new Set(lit.map(p => p.z.toFixed(2)))].sort()).toEqual(['-6.00', '-6.05', '6.00', '6.05']);
    expect(span(lit.map(p => p.up))).toEqual([.3, .46]);
  });

  it('has its walls grow out of the road, with nothing on the street at either end', () => {
    const all = spots(build().solid), on = all.filter(p => p.up > .02);
    for (const p of all.filter(q => top(q.x) < .35)) expect(p.up).toBeLessThan(.02);
    // From nothing at all, and no edge of one is drawn on the road before that.
    const { solid, lines } = build(), outer = [spots(solid), spots(lines)].map(g => g.filter(p => p.z > 5.99 && p.up > -.2 && p.up < 1.2).map(p => p.x));
    for (const x of outer) expect(top(Math.min(...x))).toBeLessThan(.35);
    expect(Math.min(...outer[1])).toBeGreaterThan(-89);
    // They start in the first few steps up, on both ends.
    const [from, to] = [Math.min(...on.map(p => p.x)), Math.max(...on.map(p => p.x))];
    expect([from, to]).toEqual([expect.closeTo(-to, 1), expect.closeTo(-from, 1)]);
    expect(top(from)).toBeGreaterThan(.35);
    expect(top(from)).toBeLessThan(1);
    expect(Math.max(...on.filter(p => top(p.x) < 1).map(p => p.up))).toBeLessThan(.55);
  });

  it('stands on solid ground at its low ends only', () => {
    const under = spots(build().solid).filter(p => p.y < .04 || p.up < -.3), out = under.map(p => Math.abs(p.x));
    expect(span(under.map(p => p.x))).toEqual([-90, 90]);
    // As far as the road is about 3 up, and from the ground to just under the road.
    expect(top(Math.min(...out))).toBeGreaterThan(2.5);
    expect(top(Math.min(...out))).toBeLessThan(3.6);
    expect(Math.min(...under.map(p => p.y))).toBe(0);
    for (const p of under.filter(q => q.y > 0)) expect(p.up).toBeCloseTo(-.51, 1);
    expect(span(under.map(p => p.z))).toEqual([-5.85, 5.85]);
  });

  it('has two legs under it at each place, and a beam that carries the road from side to side', () => {
    const at = 90 - 6, legs = spots(build({ legs: { side: 3.24, at: [at] } }).solid).filter(p => Math.abs(p.x + 6) < 1 && p.up < -.3);
    const feet = legs.filter(p => p.y === 0);
    expect([...new Set(feet.map(p => p.z.toFixed(2)))].sort()).toEqual(['-2.59', '-3.89', '2.59', '3.89']);
    expect(span(feet.map(p => p.x))).toEqual([-6.65, -5.35]);
    const head = legs.filter(p => p.up > -.6);
    expect(span(head.map(p => p.z))).toEqual([-5.75, 5.75]);
    expect(Math.max(...legs.map(p => p.up))).toBeCloseTo(-.5, 1);
    expect(spots(build().solid).filter(p => Math.abs(p.x + 6) < 1 && p.up < -.3)).toEqual([]);
  });

  it('stands wider on the legs of a road above a street, and is closed at an end up in the air', () => {
    const high = Array.from({ length: 61 }, (_, i) => ({ x: i * 3 - 90, y: 9, z: 0 }));
    const all = spots(overpassStructure({ path: high, width: 14.8, look: plain(false), legs: { side: 6.65, at: [90] }, lamps: [] }, theme).solid);
    expect([...new Set(all.filter(p => p.y === 0).map(p => p.z.toFixed(2)))].sort()).toEqual(['-6.00', '-7.30', '6.00', '7.30']);
    // Its beam reaches over both, and no farther than the road.
    expect(span(all.filter(p => p.y > 7 && p.y < 8.76 && Math.abs(p.x) < 1).map(p => p.z))).toEqual([-7.4, 7.4]);
    // As thick as the road and as wide, at both ends, and nothing down to the street.
    for (const end of [-90, 90]) {
      const face = all.filter(p => Math.abs(p.x - end) < .001 && p.y < 9.249);
      expect(span(face.map(p => p.z))).toEqual([-7.4, 7.4]);
      expect(span(face.map(p => p.y))).toEqual([8.76, 9.24]);
    }
    // A road that comes down to the street has no such face.
    expect(spots(build().solid).filter(p => Math.abs(p.x) > 89.9 && p.y > .3)).toEqual([]);
  });

  it('goes on into the next one without a face between them', () => {
    const high = Array.from({ length: 61 }, (_, i) => ({ x: i * 3 - 90, y: 9, z: 0 }));
    const faces = (joined?: boolean[]) => {
      const all = spots(overpassStructure({ path: high, width: 14.8, look: plain(false), legs: { side: 6.65, at: [] }, lamps: [], joined }, theme).solid);
      return [-90, 90].map(end => all.some(p => Math.abs(p.x - end) < .001 && p.y < 9));
    };
    expect([faces(), faces([true, false]), faces([false, true]), faces([true, true])]).toEqual([[true, true], [false, true], [true, false], [false, false]]);
  });

  it('has gates or towers over water, and no legs or lamps in their way', () => {
    const high = Array.from({ length: 61 }, (_, i) => ({ x: i * 3 - 90, y: 9, z: 0 }));
    const show = (style: BridgeLook['style']) => {
      const look: BridgeLook = { style, sky: 0, banks: [40, 140], walk: false, lanes: 4 };
      return spots(overpassStructure({ path: high, width: 14.8, look, legs: { side: 6.65, at: [20, 39, 41, 90, 139, 141] }, lamps: [38, 45, 90] }, theme).solid);
    };
    /** Where legs and lamps stand, from the start of the bridge. */
    const legs = (all: ReturnType<typeof spots>) => [20, 39, 41, 90, 139, 141].filter(s => all.some(p => p.y === 0 && Math.abs(p.x + 90 - s) < .66 && Math.abs(Math.abs(p.z) - 6) < .01));
    const lamps = (all: ReturnType<typeof spots>) => [38, 45, 90].filter(s => all.some(p => Math.abs(p.x + 90 - s) < .12 && Math.abs(p.z) < .12 && Math.abs(p.y - 15.65) < .1));
    const [none, gates] = [show('plain'), show('gates')];
    expect([legs(none), lamps(none)]).toEqual([[20, 39, 41, 90, 139, 141], [38, 45, 90]]);
    expect([legs(gates), lamps(gates)]).toEqual([[20, 39, 141], [45, 90]]);
    // The gates themselves stand beside the road, at both banks.
    const towers = gates.filter(p => p.y > 11 && Math.abs(p.z) > 7.5).map(p => p.x);
    expect(Math.min(...towers)).toBeCloseTo(-50, -1);
    expect(Math.max(...towers)).toBeCloseTo(50, -1);
    expect(none.filter(p => p.y > 11 && Math.abs(p.z) > 7.5)).toEqual([]);
  });

  it('has lamps on the wall in its middle, with a light over the lanes on each side', () => {
    const s = 90 + 13, lamp = spots(build({ lamps: [s] }).solid).filter(p => p.up > 1.1);
    expect(span(lamp.map(p => p.x))).toEqual([12.25, 13.75]);
    expect(Math.max(...lamp.map(p => p.up))).toBeCloseTo(6.48, 1);
    // Its post stands on the wall.
    const post = spots(build({ lamps: [s] }).solid).filter(p => Math.abs(p.z) < .12 && Math.abs(p.x - 13) < .12);
    expect(span(post.map(p => p.up))).toEqual([.85, 6.4]);
    const lit = lamp.filter(p => p.color === light);
    expect([...new Set(lit.map(p => p.z.toFixed(1)))].sort()).toEqual(['-2.2', '-2.5', '2.2', '2.5']);
    expect(spots(build().solid).filter(p => p.up > 1.1)).toEqual([]);
  });

  it('has its walls along the road itself without a sidewalk', () => {
    const { solid } = build({ look: plain(false) });
    expect(span(along(spots(solid), -20, 20).map(p => p.z))).toEqual([-4.55, 4.55]);
  });

  it('is lit in the color of its mark but for the lights', () => {
    const colors = (g: BufferGeometry) => [...new Set(spots(g).map(p => p.color))].sort(), marked = build({ lamps: [90] }, '#8800ff');
    expect(colors(marked.lines)).toEqual(['8800ff']);
    expect(colors(build().lines)).toEqual([new Color(theme.primary).getHexString()]);
    expect(colors(marked.solid)).toContain(light);
  });

  it('is as dim as the streets, legs and lamps too, but for a mark and the towers on it', () => {
    const all = { legs: { side: 6.65, at: [60, 120] }, lamps: [70, 110], open: [{ from: 77, to: 107, side: 1 }] };
    expect(seen(build(all).lines)).toEqual([.55]);
    expect(seen(build(all, '#8800ff').lines)).toEqual([1]);
    // Over water, with a needle that is far higher than any of it.
    const { lines, solid } = build({ ...all, look: { ...plain(false), style: 'needle', sky: 50 } });
    expect(seen(lines)).toEqual([.55, 1]);
    expect(seen(lines, p => Math.abs(p.x) > 60)).toEqual([.55]);
    expect([light, new Color(theme.highlight).getHexString()].every(c => spots(solid).some(p => p.color === c))).toBe(true);
  });
});

it('stands around a bend: walls at the edges, legs square to the road, a lamp over both sides of it', () => {
  const bent = Array.from({ length: 41 }, (_, i) => { const t = i / 40 * Math.PI / 2; return { x: 70 * Math.cos(t), y: 9, z: 70 * Math.sin(t) }; });
  const far = (more: object, pass: (y: number) => boolean) => {
    const at = overpassStructure({ path: bent, width: 9, look: plain(false), legs: { side: 0, at: [] }, lamps: [], joined: [true, true], ...more }, theme).solid.getAttribute('position');
    const all = Array.from({ length: at.count }, (_, i) => i).filter(i => pass(at.getY(i))).map(i => Math.hypot(at.getX(i), at.getZ(i)) - 70);
    return [Math.min(...all), Math.max(...all)];
  };
  expect(far({}, () => true)).toEqual([expect.closeTo(-4.55, 1), expect.closeTo(4.55, 1)]);
  const legs = far({ legs: { side: 3, at: [55] } }, y => y < 1);
  expect(legs).toEqual([expect.closeTo(-3.65, 1), expect.closeTo(3.65, 1)]);
  const [inside, outside] = far({ lamps: [55] }, y => y > 15);
  expect([inside, outside]).toEqual([expect.closeTo(-2.5, 1), expect.closeTo(2.5, 1)]);
});

it('has no wall down its middle where another road joins it, and walls around the corners of one that stops there', () => {
  const path = Array.from({ length: 41 }, (_, i) => ({ x: i * 3, y: 8, z: 0 })), base = { path, width: 9, look: plain(false), legs: { side: 0, at: [] }, lamps: [], joined: [true, true] };
  const spots = (more: object) => { const at = overpassStructure({ ...base, ...more }, theme).solid.getAttribute('position'); return Array.from({ length: at.count }, (_, i) => ({ x: at.getX(i), z: at.getZ(i) })); };
  const inside = (more: object, z: number) => spots(more).filter(p => p.x > 50.1 && p.x < 69.9 && Math.abs(p.z - z) < .5).length;
  const open = [{ from: 50, to: 70, side: 0 }, { from: 50, to: 70, side: 1, mouth: true }];
  expect([0, 4.5, -4.5].map(z => inside({}, z) > 0)).toEqual([true, true, true]);
  expect([0, 4.5, -4.5].map(z => inside({ open }, z) > 0)).toEqual([false, false, true]);
  const corner = { line: [{ x: 50, z: 4.5 }, { x: 54, z: 5.5 }, { x: 55, z: 9 }], inward: -1 as const };
  const mouth = { y: 8, rows: [], edges: [corner], shape: [], walls: true };
  expect(spots({ mouths: [mouth] }).filter(p => p.z > 5).length).toBeGreaterThan(0);
  expect(spots({ mouths: [{ ...mouth, walls: false }] }).filter(p => p.z > 5)).toEqual([]);
});
