// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { joinStreets } from '../../utils/joinedStreets';
import { generateCity, type GenerateCityOptions } from '../index';
import { metropolisFronts, metropolisWalks } from '../metropolis';
import { seededRng } from '../rng';
import type { RawBuilding, RoadSegment } from '../types';
import { clearSidewalks } from '../v2/blocks/clearSidewalks';

/** Its sidewalk ends at z = 4.5. */
const street: RoadSegment = { x1: -60, z1: 0, x2: 60, z2: 0, width: 6 };
const part = (over: Partial<RawBuilding>): RawBuilding => ({
  name: '', x: 0, y: 0, z: 9.2, width: 12, depth: 10, height: 20, color: '#fff', shape: 'box', temp_block_id: 'gen_1', ...over,
});
const sides = (b: RawBuilding) => [b.x - b.width / 2, b.x + b.width / 2, b.z - b.depth / 2, b.z + b.depth / 2];
const close = (found: number[], wanted: number[], digits = 5) => {
  expect(found).toHaveLength(wanted.length);
  found.forEach((n, i) => expect(n).toBeCloseTo(wanted[i], digits));
};

describe('clearSidewalks', () => {
  it('pulls the wall back to the edge of the sidewalk and leaves the rest', () => {
    const before = part({}), kept = { ...before };
    const [after] = clearSidewalks([before], [street], 1.5);
    close(sides(after), [-6, 6, 4.5, 14.2]);
    expect(after).toMatchObject({ y: 0, height: 20, color: '#fff', shape: 'box', temp_block_id: 'gen_1' });
    expect(before).toEqual(kept);
    // On the other side of the street it is the other wall.
    close(sides(clearSidewalks([part({ z: -9.2 })], [street], 1.5)[0]), [-6, 6, -14.2, -4.5]);
    // And a narrower sidewalk is no reason to move.
    expect(clearSidewalks([before], [street], 1.2)[0]).toBe(before);
  });

  it('keeps a roof, a ledge and a tower where they belong on the building', () => {
    const base = part({ height: 8 }), roof = part({ y: 8, height: 1, width: 12.4, depth: 10.4 });
    const tower = part({ y: 9, height: 12, width: 6, depth: 5 });
    const [b, r, t] = clearSidewalks([base, roof, tower], [street], 1.5);
    expect(sides(r)[2]).toBeCloseTo(4.5, 5);
    expect(sides(r)[3]).toBeCloseTo(14.4, 5);
    const pressed = (14.4 - 4.5) / 10.4;
    for (const [now, was] of [[b, base], [r, roof], [t, tower]]) {
      expect(now.depth).toBeCloseTo(was.depth * pressed, 5);
      expect(now.width).toBe(was.width);
      // The same place on the building, seen from its far side.
      expect(14.4 - now.z).toBeCloseTo((14.4 - was.z) * pressed, 5);
    }
  });

  it('follows a building that is turned, with parts turned a quarter and parts turned another way', () => {
    const turn = Math.PI / 5, c = Math.cos(turn), s = Math.sin(turn);
    // The same street and lot, all turned about the middle.
    const at = (x: number, z: number) => ({ x: x * c + z * s, z: -x * s + z * c });
    const [a, b] = [at(-60, 0), at(60, 0)];
    const road = { x1: a.x, z1: a.z, x2: b.x, z2: b.z, width: 6 };
    const wall = part({ ...at(0, 9.2), rotation: turn });
    const quarter = part({ ...at(0, 9.2), y: 20, width: 10, depth: 12, rotation: turn + Math.PI / 2 });
    const mast = part({ ...at(1, 7), y: 40, width: 1, depth: 2, rotation: 0.1 });
    for (const alone of [wall, quarter]) {
      const [p] = clearSidewalks([alone], [road], 1.5);
      close([p.x * s + p.z * c, p.x * c - p.z * s, p.width * p.depth], [9.35, 0, 12 * 9.7], 1);
    }
    const [w, q, m] = clearSidewalks([wall, quarter, mast], [road], 1.5);
    const back = (p: RawBuilding) => p.x * s + p.z * c;
    // A slanted curb is drawn to about a thousandth.
    close([w.width, w.depth, q.width, q.depth, m.width, m.depth], [12, 9.7, 9.7, 12, 1, 2], 2);
    close([back(w), back(q), 14.2 - back(m)], [9.35, 9.35, (14.2 - 7) * .97], 2);
    close([w.x * c - w.z * s, m.x * c - m.z * s], [0, 1]);
  });

  it('presses everything that hangs together, however many parts there are between', () => {
    // A long hall drawn turned a quarter, with a shed at the far end of its back, and a yard behind that shed alone.
    const turn = Math.PI / 2, back = 21.5, pressed = (back - 4.5) / (back - 4.2);
    const hall = part({ x: 0, z: 9.2, width: 10, depth: 40, rotation: turn });
    const shed = part({ x: 17, z: 15.2, width: 4, depth: 4 }), yard = part({ x: 17, z: 19, width: 3, depth: 5 });
    const [h, s, y] = clearSidewalks([hall, shed, yard], [street], 1.5);
    close([h.width, s.depth, y.depth], [10 * pressed, 4 * pressed, 5 * pressed]);
    close([h.depth, s.width, y.width], [40, 4, 3]);
    close([h, s, y].map(p => back - p.z), [hall, shed, yard].map(p => (back - p.z) * pressed));
    // The same along a street that runs the other way.
    const over = (b: RawBuilding) => ({ ...b, x: b.z, z: b.x, width: b.depth, depth: b.width });
    const other = clearSidewalks([hall, shed, yard].map(over), [{ x1: 0, z1: -60, x2: 0, z2: 60, width: 6 }], 1.5);
    close(other.flatMap(b => [b.x, b.z, b.width, b.depth]), [h, s, y].map(over).flatMap(b => [b.x, b.z, b.width, b.depth]));
  });

  it('leaves a building that a slanted sidewalk only passes by', () => {
    const slope: RoadSegment = { x1: -60, z1: -60, x2: 60, z2: 60, width: 6 };
    // The edge of the sidewalk is 4.5 from the middle of the street, the corner of the building 4.7.
    const at = 4.7 / Math.SQRT2, beside = part({ x: -at - 6, z: at + 5 });
    expect(clearSidewalks([beside], [slope], 1.5)).toEqual([beside]);
    const over = part({ x: -at - 6 + .5, z: at + 5 });
    expect(clearSidewalks([over], [slope], 1.5)).not.toEqual([over]);
  });

  it('clears both streets of a corner and the rounded curb between them', () => {
    const cross: RoadSegment = { x1: 0, z1: -60, x2: 0, z2: 60, width: 6 };
    const [corner] = clearSidewalks([part({ x: 10.2, z: 9.2 })], [street, cross], 1.5);
    const [left, right, near, far] = sides(corner);
    expect(left).toBeGreaterThan(4.499);
    expect(near).toBeGreaterThan(4.499);
    close([right, far], [16.2, 14.2]);
    const { walks } = joinStreets([street, cross]);
    expect(walks.flatMap(l => l.points).filter(p => p.x > left + .02 && p.x < right && p.z > near + .02 && p.z < far)).toEqual([]);
  });

  it('touches nothing but the building at the street', () => {
    const wall = part({}), behind = part({ z: 25 }), beside = part({ x: 20, z: 9.6 }), other = part({ temp_block_id: 'gen_2', x: -20, z: 30 });
    const paving = part({ y: 0, height: .2, x: 40, temp_block_id: 'gen_3' });
    const after = clearSidewalks([wall, behind, beside, other, paving], [street], 1.5);
    expect(after.slice(1)).toEqual([behind, beside, other, paving]);
    expect(after[0]).not.toEqual(wall);
    const clear = [behind, other, paving];
    expect(clearSidewalks(clear, [street], 1.5)).toBe(clear);
    expect(clearSidewalks([wall], [], 1.5)).toEqual([wall]);
  });

  it('leaves a building whole when it stands far into the street', () => {
    const across = part({ z: 7 });
    expect(clearSidewalks([across], [street], 1.5)).toEqual([across]);
  });

  it('minds the streets of an earlier city beside the new one', () => {
    const area = { min: { x: -30, z: 0 }, max: { x: 30, z: 40 } }, far = { ...street, z1: 30, z2: 30 };
    close(sides(metropolisFronts([part({})], metropolisWalks([far], [street], 1.5, area))[0]), [-6, 6, 4.5, 14.2]);
  });
});

const city = (over: Partial<GenerateCityOptions>, seed: number, x: number, z: number) =>
  generateCity({ min: { x: -x, z: -z }, max: { x, z } }, { sectionType: 'MIXED', ...over }, { locations: [], roads: [], waterBodies: [] }, seededRng(seed));
/** How many walls the drawn sidewalk runs through, looked for every tenth of a unit along its edge. */
function onSidewalk({ roads, buildings }: ReturnType<typeof city>) {
  const edges = joinStreets(roads).walks.flatMap(({ points }) => points.map((p, i) => [p, points[(i + 1) % points.length]]));
  return buildings.filter(b => {
    const c = Math.cos(b.rotation ?? 0), s = Math.sin(b.rotation ?? 0), r = Math.hypot(b.width, b.depth) / 2;
    return b.height >= .5 && edges.some(([p, q]) => {
      // Only the edges near the building: trying them all ran out of time on CI.
      if (Math.max(p.x, q.x) < b.x - r || Math.min(p.x, q.x) > b.x + r || Math.max(p.z, q.z) < b.z - r || Math.min(p.z, q.z) > b.z + r) return false;
      const n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / .1);
      return Array.from({ length: n }, (_, k) => ({ x: p.x + (q.x - p.x) * k / n - b.x, z: p.z + (q.z - p.z) * k / n - b.z })).some(({ x, z }) =>
        Math.abs(x * c - z * s) < b.width / 2 - .02 && Math.abs(x * s + z * c) < b.depth / 2 - .02);
    });
  }).length;
}

it.each([['RIVER', false, 3014551171], ['NONE', true, 731]] as const)(
  'builds a %s city with nothing on its sidewalks, with an overpass: %s', (water, overpasses, seed) => {
    const made = city({ layout: 'METROPOLIS', water, overpasses }, seed, 240, 230);
    expect(made.buildings.length).toBeGreaterThan(1000);
    expect(onSidewalk(made)).toBe(0);
  });

it('leaves the older layouts as they were', () => {
  expect(onSidewalk(city({ layout: 'PERIMETER' }, 15, 120, 120))).toBeGreaterThan(3);
});
