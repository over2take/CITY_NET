// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { pointInPolygon } from '../../cityGen/water';
import { waterShapes, type WaterShape } from '../waterShapes';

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
