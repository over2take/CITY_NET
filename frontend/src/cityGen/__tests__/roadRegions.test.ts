// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { seededRng } from '../rng';
import { combine, smooth, type Loop, type Shape } from '../v2/roads/regions';

const box = (x: number, z: number, w: number, d: number, more: Partial<Shape> = {}): Shape =>
  ({ points: [{ x, z }, { x: x + w, z }, { x: x + w, z: z + d }, { x, z: z + d }], ...more });
const area = ({ points }: Loop) => points.reduce((sum, p, i) => {
  const q = points[(i + 1) % points.length];
  return sum + (p.x * q.z - q.x * p.z) / 2;
}, 0);
const areas = (shapes: Shape[]) => combine(shapes).map(area).map(a => +a.toFixed(3)).sort((a, b) => a - b);
/** Even crossings to the right of the point mean it is outside. */
const within = (loops: { points: { x: number; z: number }[] }[], x: number, z: number) => loops.reduce((n, { points }) =>
  n + points.filter((p, i) => {
    const q = points[(i + 1) % points.length];
    return p.z > z !== q.z > z && x < p.x + (z - p.z) / (q.z - p.z) * (q.x - p.x);
  }).length, 0) % 2 === 1;

describe('combining flat shapes', () => {
  it('joins shapes that overlap, share a side or repeat', () => {
    expect(areas([box(0, 0, 2, 2), box(1, 1, 2, 2)])).toEqual([7]);
    expect(areas([box(0, 0, 2, 2), box(2, 0, 2, 2)])).toEqual([8]);
    expect(areas([box(0, 0, 2, 2), box(0, 0, 2, 2)])).toEqual([4]);
    expect(areas([box(0, 0, 6, 2), box(2, 0, 2, 2)])).toEqual([12]);
  });

  it('keeps shapes apart when they are clear of each other or meet at a point', () => {
    expect(areas([box(0, 0, 2, 2), box(5, 0, 1, 1)])).toEqual([1, 4]);
    expect(areas([box(0, 0, 2, 2), box(2, 2, 1, 1)])).toEqual([1, 4]);
  });

  it('turns the edge of a hole the other way around', () => {
    expect(areas([box(0, 0, 10, 2), box(0, 8, 10, 2), box(0, 0, 2, 10), box(8, 0, 2, 10)])).toEqual([-36, 100]);
  });

  it('takes a cut out of everything it covers', () => {
    expect(areas([box(0, 0, 10, 10), box(4, 4, 2, 2, { cut: true })])).toEqual([-4, 100]);
    expect(areas([box(0, 0, 10, 4), box(0, 0, 10, 4), box(4, -1, 2, 6, { cut: true })])).toEqual([16, 16]);
    expect(areas([box(0, 0, 2, 2), box(-1, -1, 4, 4, { cut: true })])).toEqual([]);
  });

  it('carries the open mark on what is left of an edge', () => {
    const [loop] = combine([box(0, 0, 4, 2, { open: [false, true, false, false] }), box(3, 0, 3, 1)]);
    const marked = loop.points.flatMap((p, i) => loop.open[i] ? [[p, loop.points[(i + 1) % loop.points.length]]] : []);
    expect(marked).toEqual([[{ x: 4, z: 1 }, { x: 4, z: 2 }]]);
    const shared = combine([box(0, 0, 4, 2, { open: [false, true, false, false] }), box(2, 0, 2, 2)]);
    expect(shared[0].open).not.toContain(true);
  });

  it('agrees with every shape at every angle, with near misses among them', () => {
    const rng = seededRng(90417);
    for (let round = 0; round < 25; round++) {
      const shapes = Array.from({ length: 30 }, (_, i): Shape => {
        const x = rng() * 40, z = rng() * 40, long = 2 + rng() * 14, half = .5 + rng() * 3;
        // One in three lies almost along the last, a fraction of the grid away.
        const angle = i % 3 ? rng() * 2 * Math.PI : 1.234 + i * 1e-5;
        const c = Math.cos(angle), s = Math.sin(angle);
        return { cut: i % 5 === 4, points: [[-long, -half], [long, -half], [long, half], [-long, half]]
          .map(([u, v]) => ({ x: x + u * c - v * s, z: z + u * s + v * c })) };
      });
      const loops = combine(shapes);
      for (let k = 0; k < 400; k++) {
        const x = rng() * 60 - 10, z = rng() * 60 - 10;
        const near = shapes.some(({ points }) => points.some((p, i) => {
          const q = points[(i + 1) % points.length], l = Math.hypot(q.x - p.x, q.z - p.z);
          return Math.abs((q.x - p.x) * (z - p.z) - (q.z - p.z) * (x - p.x)) / l < .01;
        }));
        if (near) continue;
        const inside = shapes.some(s => !s.cut && within([s], x, z)) && !shapes.some(s => s.cut && within([s], x, z));
        expect(within(loops, x, z), `round ${round} at ${x}, ${z}`).toBe(inside);
      }
      // Each loop is closed and never doubles back along itself.
      for (const { points } of loops) {
        expect(points.length).toBeGreaterThan(2);
        const steps = points.map((p, i) => [p, points[(i + 1) % points.length]].map(q => q.x + ',' + q.z).join(' '));
        expect(new Set(steps).size).toBe(steps.length);
      }
    }
  });
});

describe('smoothing', () => {
  const loop = (...points: [number, number][]): Loop => ({ points: points.map(([x, z]) => ({ x, z })), open: points.map(() => false) });

  it('drops points that hardly bend the path and keeps real corners', () => {
    expect(smooth(loop([0, 0], [2, .01], [4, 0], [4, 4], [4.01, 4], [0, 4]), .02)?.points).toHaveLength(4);
    expect(smooth(loop([0, 0], [2, .05], [4, 0], [4, 4], [0, 4]), .02)?.points).toHaveLength(5);
  });

  it('drops a spike that goes out and straight back', () => {
    expect(smooth(loop([0, 0], [4, 0], [4, 2], [1, 2], [4, 2.001], [4, 4], [0, 4]), .02)?.points).toHaveLength(4);
  });

  it('keeps the ends of an open edge and drops a loop with no width', () => {
    const straight = loop([0, 0], [1, 0], [3, 0], [4, 0], [4, 4], [0, 4]);
    straight.open[1] = true;
    const kept = smooth(straight, .02)!;
    expect(kept.points).toHaveLength(6);
    expect(kept.open).toEqual([false, true, false, false, false, false]);
    expect(smooth(loop([0, 0], [5, 0], [5, .01], [0, .01]), .02)).toBeUndefined();
  });
});
