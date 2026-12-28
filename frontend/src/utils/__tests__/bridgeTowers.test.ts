// @vitest-environment node
import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { bridgeFrame, LEAST } from '../../cityGen/v2/crossings/styles';
import { THEMES } from '../../theme/themes';
import { bridgeTowers } from '../bridgeTowers';
import { sampleOverpassPath, type BridgeLook } from '../overpassHelpers';

const WIDTH = 6;
/** A bridge along x, and what stands on it. */
const build = (style: BridgeLook['style'], length = 60, more: Partial<BridgeLook> = {}, spots = [8, 24, 40, 52], width = WIDTH) => {
  const look: BridgeLook = { style, sky: 50, banks: [3, length - 3], walk: true, ...more };
  const path = sampleOverpassPath([{ x: 0, z: 0, eased: true }, { x: length, z: 0 }], { height: 3, rampLength: length * .4 });
  const deckAt = (x: number) => { const f = Math.max(0, Math.min(1, x / length)) * (path.length - 1), i = Math.min(path.length - 2, Math.floor(f)); return path[i].y + (path[i + 1].y - path[i].y) * (f - i); };
  const pillars = spots.map(x => ({ x, z: 0, height: deckAt(x) }));
  const { solid, lines } = bridgeTowers({ path, width, pillars, look }, THEMES.classic);
  const read = (g: typeof solid) => { const at = g.getAttribute('position'); return Array.from({ length: at.count }, (_, i) => ({ x: at.getX(i), y: at.getY(i), z: at.getZ(i) })); };
  const frame = bridgeFrame(look, length, width, 1.5), all = read(lines);
  // Lines that come down to the side of the deck from a tower. The rest are edges.
  const wires = all.flatMap((p, i) => {
    if (i % 2) return [];
    const [low, high] = [p, all[i + 1]].sort((q, r) => q.y - r.y);
    return Math.abs(Math.abs(low.z) - frame.outer) < .01 && Math.abs(low.y - deckAt(low.x) - .15) < .01 && high.y > low.y + 3 ? [low, high] : [];
  });
  return { look, frame, deckAt, width, solid: read(solid), lines: all, wires };
};

type P = { x: number; y: number; z: number };
/** Places all along the edges of triangles (3) or lines (2). A beam over the road has its corners beside it. */
const alongEdges = (points: P[], size: 2 | 3) => points.flatMap((p, i) => {
  const q = i % size < size - 1 ? points[i + 1] : size === 3 ? points[i - 2] : p, n = Math.ceil(Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) * 2);
  return Array.from({ length: n + 1 }, (_, k) => { const t = k / (n || 1); return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t }; });
});
/** What of it is in the way of traffic and tokens. */
const inTheRoad = ({ solid, lines, deckAt, width }: ReturnType<typeof build>, edge = 0) => [...alongEdges(solid, 3), ...alongEdges(lines, 2)]
  .filter(p => Math.abs(p.z) < width / 2 - edge && p.y > deckAt(p.x) + .1 && p.y < deckAt(p.x) + 3);

describe.each(['gates', 'cable', 'needle', 'arches', 'suspension'] as const)('%s', style => {
  it('is as tall as planned, standing on the ground and no wider than its place', () => {
    const { look, solid, lines, frame, deckAt } = build(style, 60, {}, []), [from, to] = look.banks;
    const all = [...solid, ...lines];
    expect(all.every(p => [p.x, p.y, p.z].every(Number.isFinite))).toBe(true);
    const top = Math.max(...all.map(p => p.y - deckAt(p.x)));
    expect(top).toBeGreaterThan(frame.tall - .1);
    expect(top).toBeLessThan(frame.tall + 1);
    expect(Math.min(...all.map(p => p.y))).toBeGreaterThan(-.5);
    expect(Math.min(...solid.map(p => p.y))).toBeLessThan(.3);
    expect(Math.max(...all.map(p => Math.abs(p.z)))).toBeLessThanOrEqual(frame.reach + .001);
    // What is near the ground is where the planner looked for room: at the feet, or close beside the deck between the banks.
    const low = solid.filter(p => p.y < 1.5);
    expect(low.filter(p => !frame.feet.some(s => Math.abs(p.x - s) <= frame.depth + .01) && !(p.x > from - .5 && p.x < to + .5 && Math.abs(p.z) < frame.side + .01))).toEqual([]);
  });

  it.each([[4, true], [9, false]])('leaves the road open to traffic and tokens, %s wide', (_, walk) => {
    expect(inTheRoad(build(style, 60, { walk }, []))).toEqual([]);
  });

  it('is the same from both ends', () => {
    const { solid } = build(style, 60, {}, []);
    const key = (p: { x: number; y: number; z: number }) => [p.x, p.y, p.z].map(v => Math.round(v * 100) + 0).join();
    const seen = new Set(solid.map(key));
    const near = (p: { x: number; y: number; z: number }) => [-1, 0, 1].some(a => [-1, 0, 1].some(b => [-1, 0, 1].some(c =>
      seen.has([Math.round(p.x * 100) + a, Math.round(p.y * 100) + b, Math.round(p.z * 100) + c].map(v => v + 0).join()))));
    expect(solid.filter(p => !near({ x: 60 - p.x, y: p.y, z: p.z }) || !near({ x: p.x, y: p.y, z: -p.z }))).toEqual([]);
  });

  it('carries the deck, so pillars stand only outside its banks', () => {
    const pillars = (banks: [number, number]) => build(style, 60, { banks }).solid.length - build(style, 60, { banks }, []).solid.length;
    expect(pillars([3, 57])).toBe(0);
    expect(pillars([10, 57])).toBe(pillars([3, 50]));
    expect(pillars([10, 50])).toBe(2 * pillars([10, 57]));
    expect(pillars([10, 57])).toBeGreaterThan(0);
  });
});

describe('towers', () => {
  it('that are arches rise from one bank to the other, one on each side of the road', () => {
    const { solid, deckAt, frame, wires } = build('arches', 60, { banks: [10, 50] }, []);
    const up = (from: number, to: number) => Math.max(...solid.filter(p => p.x > from && p.x < to).map(p => p.y - deckAt(p.x)));
    expect(up(28, 32)).toBeGreaterThan(frame.tall - .3);
    expect(up(28, 32)).toBeGreaterThan(up(18, 22) + 1);
    expect(up(18, 22)).toBeGreaterThan(up(9, 12) + 1);
    // Beside the sidewalk all the way, and nothing past the banks.
    expect(Math.min(...solid.map(p => Math.abs(p.z)))).toBeGreaterThan(frame.outer - .5);
    expect(solid.filter(p => p.x < 9 || p.x > 51)).toEqual([]);
    expect(wires.length).toBeGreaterThan(0);
  });

  it('that are a suspension bridge stand a fifth of the way in, with a cable that hangs between them', () => {
    const { solid, deckAt, frame } = build('suspension', 80, { banks: [5, 75] }, []);
    expect(frame.feet).toEqual([19, 61]);
    const cable = (at: number) => Math.max(...solid.filter(p => Math.abs(p.x - at) < 2.2).map(p => p.y - deckAt(p.x)));
    expect([cable(19), cable(61)].map(y => Math.abs(y - frame.tall) < .6)).toEqual([true, true]);
    expect(cable(40)).toBeLessThan(2.4);
    // Down again at the banks.
    expect(cable(6)).toBeLessThan(2.4);
    expect(cable(30)).toBeGreaterThan(cable(40));
    expect(cable(30)).toBeLessThan(frame.tall);
  });

  it('are as high as they are asked to be, and never too low for traffic', () => {
    for (const style of ['gates', 'cable', 'needle', 'arches', 'suspension'] as const) {
      expect(build(style, 60, { tall: 31 }).frame.tall).toBe(31);
      expect(build(style, 60, { tall: 1 }).frame.tall).toBe(LEAST[style]);
      expect(inTheRoad(build(style, 60, { tall: LEAST[style] }, []))).toEqual([]);
      // On the widest road, and without a sidewalk between, legs lean in over its very edge, and no farther. So do the thin cables.
      for (const walk of [true, false]) expect(inTheRoad({ ...build(style, 90, { tall: LEAST[style], walk }, [], 10), lines: [] }, 1)).toEqual([]);
    }
  });

  it('hang the deck on cables, more of them on a longer reach', () => {
    // Two ends each, on both sides of the road and of the tower.
    expect(build('cable').wires).toHaveLength(2 * 2 * 2 * 5);
    expect(build('cable', 88).wires).toHaveLength(2 * 2 * 2 * 7);
    expect(build('needle').wires).toHaveLength(2 * 2 * 2 * 4);
    // Every cable stays on the bridge.
    for (const style of ['cable', 'needle'] as const) for (const length of [30, 88, 140]) {
      expect(build(style, length).wires.filter(p => p.x < 1 || p.x > length - 1)).toEqual([]);
    }
  });

  it('that are gates hold a beam on each side, as high as they are and on posts beside the walk', () => {
    const { solid, deckAt, frame } = build('gates', 60, {}, []);
    const between = solid.filter(p => p.x > 8 && p.x < 52).map(p => ({ side: Math.abs(p.z), up: p.y - deckAt(p.x) }));
    expect(Math.max(...between.map(p => p.up))).toBeCloseTo(frame.tall - .75, 0);
    expect(Math.min(...between.filter(p => p.side > frame.outer + .8).map(p => p.up))).toBeGreaterThan(frame.tall - 2);
    expect(Math.min(...between.map(p => p.side))).toBeGreaterThan(frame.outer);
    expect(Math.max(...between.map(p => p.side))).toBeLessThanOrEqual(frame.side);
  });

  it('come in pairs on a long cable bridge', () => {
    const tops = (length: number) => {
      const { solid, frame, deckAt } = build('cable', length, {}, []);
      return new Set(solid.filter(p => p.y > deckAt(frame.feet[0]) + frame.tall - .1).map(p => Math.round(p.x / 10))).size;
    };
    expect([tops(80), tops(160)]).toEqual([1, 2]);
  });
});

it.each(Object.values(THEMES))('has the shades of the buildings in $id, and lit strips', theme => {
  const look: BridgeLook = { style: 'needle', sky: 50, banks: [3, 57], walk: true };
  const path = sampleOverpassPath([{ x: 0, z: 0, eased: true }, { x: 60, z: 0 }], { height: 3, rampLength: 24 });
  const { solid, lines } = bridgeTowers({ path, width: WIDTH, pillars: [], look }, theme);
  const shades = (g: typeof solid) => {
    const c = g.getAttribute('color');
    return [...new Set(Array.from({ length: c.count }, (_, i) => new Color(c.getX(i), c.getY(i), c.getZ(i)).getHexString()))];
  };
  // A building is the ground color tinted with its edge color.
  const edge = new Color(theme.primary), face = new Color(theme.background).multiply(edge);
  expect(shades(solid).sort()).toEqual([face, new Color(theme.highlight)].map(c => c.getHexString()).sort());
  expect(shades(lines)).toEqual([edge.getHexString()]);
});

it('has towers as lit as the buildings, and cables and pillars as dim as the streets', () => {
  const path = sampleOverpassPath([{ x: 0, z: 0, eased: true }, { x: 90, z: 0 }], { height: 3, rampLength: 36 });
  /** The lines that pass and how see-through they are: those of a tower, its cables and the pillars at both ends. */
  const seen = (style: BridgeLook['style'], pass: (p: number[], q: number[]) => boolean, mark?: string) => {
    const { lines } = bridgeTowers({ path, width: WIDTH, pillars: [{ x: 4, z: 0, height: 1 }], look: { style, sky: 50, banks: [12, 78], walk: true } }, THEMES.classic, mark);
    const at = lines.getAttribute('position'), color = lines.getAttribute('color'), point = (i: number) => [at.getX(i), at.getY(i), at.getZ(i)];
    return [...new Set(Array.from({ length: at.count / 2 }, (_, i) => 2 * i).filter(i => pass(point(i), point(i + 1))).flatMap(i => [i, i + 1]).map(i => +color.getW(i).toFixed(2)))];
  };
  // Cables run far along the bridge as they come down.
  const cable = (p: number[], q: number[]) => Math.abs(p[0] - q[0]) > 5 && Math.abs(p[1] - q[1]) > 3, pillar = (p: number[]) => p[0] < 6;
  expect([seen('needle', cable), seen('needle', pillar), seen('needle', (p, q) => !cable(p, q) && !pillar(p))]).toEqual([[.55], [.55], [1]]);
  expect(seen('needle', () => true, '#8800ff')).toEqual([1]);
});

it('draws only pillars on a plain bridge, from the ground to the deck', () => {
  const { solid, lines, deckAt } = build('plain', 60, { banks: [0, 60] });
  expect(build('plain', 60, {}, []).solid).toEqual([]);
  for (const x of [8, 24, 40, 52]) {
    const one = solid.filter(p => Math.abs(p.x - x) < 2);
    expect(Math.min(...one.map(p => p.y))).toBe(0);
    expect(Math.max(...one.map(p => p.y))).toBeCloseTo(deckAt(x) - .06);
    expect(Math.max(...one.map(p => Math.abs(p.z)))).toBeLessThan(WIDTH / 2);
  }
  expect(lines.length).toBeGreaterThan(0);
});

it('takes the color of a marked bridge on its faces and lines, and keeps the lit strips', () => {
  const theme = THEMES.ocean, look: BridgeLook = { style: 'gates', sky: 50, banks: [3, 57], walk: true };
  const path = sampleOverpassPath([{ x: 0, z: 0, eased: true }, { x: 60, z: 0 }], { height: 3, rampLength: 24 });
  const { solid, lines } = bridgeTowers({ path, width: WIDTH, pillars: [], look }, theme, '#8800ff');
  const shades = (g: typeof solid) => { const c = g.getAttribute('color'); return new Set(Array.from({ length: c.count }, (_, i) => new Color(c.getX(i), c.getY(i), c.getZ(i)).getHexString())); };
  const mark = new Color('#8800ff');
  expect(shades(lines)).toEqual(new Set([mark.getHexString()]));
  expect(shades(solid)).toEqual(new Set([new Color(theme.background).multiply(mark), new Color(theme.highlight)].map(c => c.getHexString())));
});
