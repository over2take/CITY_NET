// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { seededRng } from '../../cityGen/rng';
import { pointInPolygon } from '../../cityGen/water';
import { smoothWater, waterShapes, type WaterShape } from '../waterShapes';

type Point = { x: number; z: number };
const box = (x: number, z: number, w: number, d: number): Point[] => [{ x, z }, { x: x + w, z }, { x: x + w, z: z + d }, { x, z: z + d }];
const filled = (shapes: WaterShape[], x: number, z: number) => shapes.some(({ points, holes }) =>
  pointInPolygon({ points }, x, z) && !holes.some(hole => pointInPolygon({ points: hole }, x, z)));

describe('what a drawn water body fills in', () => {
  it('is the line itself when it does not cross itself', () => {
    const points = box(0, 0, 60, 40);
    expect(waterShapes(points)).toEqual([{ points, holes: [] }]);
    expect(waterShapes(points)[0].points).toBe(points);
  });

  it('is both halves of a line that crosses itself', () => {
    const shapes = waterShapes([{ x: -60, z: -30 }, { x: 60, z: 30 }, { x: 60, z: -30 }, { x: -60, z: 30 }]);
    expect(shapes).toHaveLength(2);
    for (const x of [-40, 40]) expect(filled(shapes, x, 0)).toBe(true);
    expect(filled(shapes, 0, 20)).toBe(false);
  });

  it('leaves the land inside a line that comes back beside itself', () => {
    // Around a square, then back the other way inside it, drawn in one go.
    const shapes = waterShapes([...box(0, 0, 100, 100), { x: 0, z: -1 }, { x: 20, z: 20 }, { x: 20, z: 80 }, { x: 80, z: 80 }, { x: 80, z: 20 }, { x: 21, z: 19 }]);
    expect(filled(shapes, 50, 50)).toBe(false);
    for (const [x, z] of [[10, 50], [90, 50], [50, 90]]) expect(filled(shapes, x, z)).toBe(true);
  });

  it('gives a hole only to the part it is in', () => {
    // A ring that closes over its own start, and on from its corner around a second pool beside it.
    const pool: Point[] = [{ x: 100, z: 100 }, { x: 160, z: 100 }, { x: 160, z: 160 }, { x: 100, z: 160 }];
    const ring: Point[] = [{ x: 100, z: 100 }, { x: 0, z: 100 }, { x: 0, z: 0 }, { x: 10, z: 0 }, { x: 30, z: 20 }, { x: 20, z: 20 }, { x: 20, z: 80 }, { x: 80, z: 80 }, { x: 80, z: 21 }, { x: 25, z: 21 }, { x: 5, z: -1 }, { x: 100, z: -1 }];
    const shapes = waterShapes([...pool, ...ring]);
    expect(shapes.map(s => s.holes.length).sort()).toEqual([0, 1]);
    expect(filled(shapes, 50, 50)).toBe(false);
    for (const [x, z] of [[10, 50], [130, 130]]) expect(filled(shapes, x, z)).toBe(true);
  });
});

describe('SMOOTH in DRAW_WATER', () => {
  const size = (points: Point[]) => Math.abs(points.reduce((sum, p, i) => sum + p.x * points[(i + 1) % points.length].z - points[(i + 1) % points.length].x * p.z, 0)) / 2;
  /** A round lake, a point every few units, each up to `shake` in or out. */
  const lake = (r: number, count: number, shake: number) => {
    const rng = seededRng(7);
    return Array.from({ length: count }, (_, i): Point => {
      const out = r + shake * (2 * rng() - 1), t = i / count * 2 * Math.PI;
      return { x: out * Math.cos(t), z: out * Math.sin(t) };
    });
  };
  const off = (points: Point[], r: number) => Math.sqrt(points.reduce((sum, p) => sum + (Math.hypot(p.x, p.z) - r) ** 2, 0) / points.length);

  it.each([[4, .3], [15, 1], [60, 3], [110, 6]])('takes the shakes out of a lake with a radius of %i, and keeps its size', (r, shake) => {
    const drawn = lake(r, 90, shake), calm = smoothWater(drawn);
    expect(off(calm, r)).toBeLessThan(off(drawn, r) / 2);
    expect(size(calm) / (Math.PI * r * r)).toBeGreaterThan(.97);
    expect(size(calm) / (Math.PI * r * r)).toBeLessThan(1.03);
  });

  it('does the same wherever the hand was slow', () => {
    // One half has a point every 3.4, the other one every .3.
    const fast = lake(60, 110, 0), slow = [...fast.slice(0, 55), ...lake(60, 1100, 0).slice(550)];
    expect(off(smoothWater(slow), 60)).toBeLessThan(.5);
  });

  it('keeps a narrow creek open from end to end', () => {
    const bank = (z: number, back: boolean) => Array.from({ length: 80 }, (_, i): Point => ({ x: (back ? 79 - i : i) * 5, z: z + Math.sin(i * 2) }));
    const creek = smoothWater([...bank(0, false), ...bank(14, true)]);
    for (let x = 10; x < 386; x += 5) expect(pointInPolygon({ points: creek }, x, 7), String(x)).toBe(true);
    // Only its square ends are rounded.
    expect(size(creek)).toBeGreaterThan(.9 * 395 * 14);
  });

  it('leaves a line that goes around nothing as it is', () => {
    const none = [{ x: 5, z: 5 }, { x: 5, z: 5 }, { x: 5, z: 5 }], line = [{ x: 0, z: 0 }, { x: 40, z: 0 }];
    expect(smoothWater(none)).toBe(none);
    expect(smoothWater(line)).toBe(line);
  });
});
