// @vitest-environment node
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { deckEdges, deckFill } from '../deckOutline';
import { DECK_THICKNESS, buildOverpassGeometry, type OverpassPoint } from '../overpassHelpers';

const WIDTH = 8, HEIGHT = 6;
const built = (points: OverpassPoint[]) => ({
  ...buildOverpassGeometry(points, { height: HEIGHT, width: WIDTH, rampLength: 12, pillarSpacing: 12 }, []), width: WIDTH,
});
const read = (g: BufferGeometry) => {
  const at = g.getAttribute('position');
  return Array.from({ length: at.count }, (_, i) => ({ x: at.getX(i), y: at.getY(i), z: at.getZ(i) }));
};
/** At a slant, 50 long: along it, and to its side. */
const slant = built([{ x: 0, z: 0 }, { x: 30, z: 40 }]);
const place = ({ x, y, z }: { x: number; y: number; z: number }) => ({ along: x * .6 + z * .8, side: z * .6 - x * .8, y });

describe('the edges of a bridge drawn as tiles', () => {
  it('run along both sides of the road, on top of it, and close at each end', () => {
    const points = read(deckEdges(slant)).map(place);
    expect(points.every(p => Math.abs(Math.abs(p.side) - WIDTH / 2) < .01)).toBe(true);
    expect(Math.max(...points.map(p => p.y))).toBeCloseTo(HEIGHT + DECK_THICKNESS / 2, 1);
    // Up and down with the ramps: on the ground at both ends.
    const ends = points.filter(p => p.along < .5 || p.along > 49.5);
    expect(ends.length).toBeGreaterThan(3);
    expect(ends.every(p => p.y < 1.5)).toBe(true);
    // Two lines a tile, and one across each end.
    expect(points).toHaveLength(slant.tiles.length * 4 + 4);
    const across = points.flatMap((p, i) => (i % 2 ? [] : [[p, points[i + 1]]])).filter(([a, b]) => Math.abs(a.side - b.side) > WIDTH - .01);
    expect(across.map(([a]) => Math.abs(Math.round(a.along)))).toEqual([0, 50]);
  });

  it('meet from one tile to the next', () => {
    const points = read(deckEdges(slant)).map(place);
    // The near side of each tile, from its start to its end.
    const near = slant.tiles.map((_, i) => points.slice(i * 4, i * 4 + 2));
    for (let i = 1; i < near.length; i++) expect(Math.hypot(near[i][0].along - near[i - 1][1].along, near[i][0].y - near[i - 1][1].y)).toBeLessThan(.2);
  });

  it('are none without a road', () => {
    expect(read(deckEdges({ tiles: [], pillars: [], width: 8 }))).toEqual([]);
  });
});

describe('the glow of a picked one', () => {
  it('covers the whole road and every pillar down to the ground, and hardly more', () => {
    const points = read(deckFill(slant)).map(place);
    const sides = points.map(p => p.side), along = points.map(p => p.along);
    expect([Math.min(...sides), Math.max(...sides)]).toEqual([expect.closeTo(-WIDTH / 2, 1), expect.closeTo(WIDTH / 2, 1)]);
    expect([Math.min(...along), Math.max(...along)]).toEqual([expect.closeTo(0, 0), expect.closeTo(50, 0)]);
    expect(Math.max(...points.map(p => p.y))).toBeCloseTo(HEIGHT + DECK_THICKNESS / 2, 1);
    expect(slant.pillars.length).toBeGreaterThan(1);
    for (const pillar of slant.pillars) {
      const { along: at } = place({ ...pillar, y: 0 });
      const own = points.filter(p => Math.hypot(p.along - at, p.side) < .9);
      expect(Math.min(...own.map(p => p.y))).toBeCloseTo(0, 5);
      expect(own.filter(p => Math.abs(p.y - pillar.height) < .01).length).toBeGreaterThan(8);
    }
  });
});
