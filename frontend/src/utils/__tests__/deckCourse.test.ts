import { describe, expect, it } from 'vitest';
import { courseOf } from '../deckCourse';

/** A quarter of a circle of radius 50 around the middle, from the right to the near side, climbing 1 for each step. */
const bend = Array.from({ length: 31 }, (_, i) => { const t = i / 30 * Math.PI / 2; return { x: 50 * Math.cos(t), y: i, z: 50 * Math.sin(t) }; });
const near = (n: number, digits = 1) => expect.closeTo(n, digits);

describe('the way a raised road runs', () => {
  it('is one line on a straight one, on past both ends', () => {
    const { length, places, at, on, way, seen } = courseOf([{ x: 0, y: 0, z: 10 }, { x: 0, y: 2, z: 40 }, { x: 0, y: 6, z: 70 }]);
    expect([length, places, way(12)]).toEqual([60, [0, 30, 60], { x: 0, z: 1 }]);
    // To its right is the lower x, as it goes toward the viewer.
    expect(at(15, 4)).toEqual({ x: -4, z: 25 });
    expect([at(-5, 0).z, at(65, 0).z]).toEqual([5, 75]);
    expect([on(45).y, on(-9).y, on(99).y]).toEqual([4, 0, 6]);
    expect(seen(-4, 25)).toEqual({ s: 15, side: 4 });
  });

  it('is straight to the last digit where a path strays by less than can be seen', () => {
    const { ways, at } = courseOf([{ x: 0, y: 0, z: 0 }, { x: 30, y: 2, z: .004 }, { x: 60, y: 6, z: 0 }]);
    expect(ways).toEqual([{ x: 1, z: 0 }, { x: 1, z: 0 }, { x: 1, z: 0 }]);
    expect(at(30, 2)).toEqual({ x: 30, z: 2 });
  });

  it('goes around a bend: as far along as the road is long, and its sides stay as far out as they are', () => {
    const { length, at, on, way } = courseOf(bend);
    expect(length).toEqual(near(50 * Math.PI / 2));
    for (const s of [0, 11.3, 40, length]) {
      const [out, inside, w] = [at(s, -4), at(s, 4), way(s)];
      expect([Math.hypot(out.x, out.z), Math.hypot(inside.x, inside.z)]).toEqual([near(54), near(46)]);
      expect(Math.hypot(w.x, w.z)).toEqual(near(1, 6));
    }
    expect(on(length / 2)).toEqual({ x: near(50 * Math.SQRT1_2), y: near(15), z: near(50 * Math.SQRT1_2) });
    // Past its end it goes straight on.
    expect(at(length + 10, 0)).toEqual({ x: near(-10, 0), z: near(50, 0) });
  });

  it('finds where along a bend a place on the map is', () => {
    const { length, at, seen } = courseOf(bend);
    for (const [s, side] of [[5, 3], [33, -6], [70, 0], [length + 8, 2], [-6, -1]]) {
      const p = at(s, side);
      expect(seen(p.x, p.z)).toEqual({ s: near(s, 0), side: near(side) });
    }
  });

  it('is a bend where a road comes back to where it began, or over itself', () => {
    const ring = Array.from({ length: 41 }, (_, i) => ({ x: 20 * Math.cos(i * Math.PI / 20), y: 8, z: 20 * Math.sin(i * Math.PI / 20) }));
    expect(courseOf(ring).length).toEqual(near(40 * Math.PI, 0));
    // There and back on one line.
    expect(courseOf([{ x: 0, y: 0, z: 0 }, { x: 20, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }]).length).toBe(30);
  });
});
