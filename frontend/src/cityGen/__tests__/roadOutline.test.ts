// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { generateCity } from '../index';
import { seededRng } from '../rng';
import type { RoadSegment } from '../types';
import { outlineRoads } from '../v2/roads/outline';
import type { Loop } from '../v2/roads/regions';

type Point = { x: number; z: number };
const SIDEWALK = 1.5;
const road = (x1: number, z1: number, x2: number, z2: number, width = 4): RoadSegment => ({ x1, z1, x2, z2, width });
const outline = (roads: RoadSegment[], open?: (p: Point) => boolean | 'walk') => outlineRoads(roads, { sidewalk: SIDEWALK, open });
const area = (loops: Loop[]) => loops.reduce((sum, { points }) => sum + points.reduce((s, p, i) => {
  const q = points[(i + 1) % points.length];
  return s + (p.x * q.z - q.x * p.z) / 2;
}, 0), 0);
/** The edges in each row of the map, one unit high. A point only meets those in its own: trying a whole city's ran out of time on CI. */
const rows = new WeakMap<Loop[], Map<number, [Point, Point][]>>();
const rowsOf = (loops: Loop[]) => {
  const made = new Map<number, [Point, Point][]>();
  for (const { points } of loops) for (const [i, p] of points.entries()) {
    const q = points[(i + 1) % points.length];
    for (let row = Math.floor(Math.min(p.z, q.z)); row <= Math.max(p.z, q.z); row++) {
      const edges = made.get(row);
      if (edges) edges.push([p, q]); else made.set(row, [[p, q]]);
    }
  }
  rows.set(loops, made);
  return made;
};
const within = (loops: Loop[], { x, z }: Point) => ((rows.get(loops) ?? rowsOf(loops)).get(Math.floor(z)) ?? []).filter(([p, q]) =>
  p.z > z !== q.z > z && x < p.x + (z - p.z) / (q.z - p.z) * (q.x - p.x)).length % 2 === 1;
/** Distance to the pavement. Below zero is on it. */
const off = (roads: RoadSegment[], { x, z }: Point) => Math.min(...roads.map(r => {
  const dx = r.x2 - r.x1, dz = r.z2 - r.z1, t = ((x - r.x1) * dx + (z - r.z1) * dz) / (dx * dx + dz * dz || 1);
  const u = Math.max(0, Math.min(1, t));
  return Math.hypot(x - r.x1 - u * dx, z - r.z1 - u * dz) - r.width! / 2;
}));
/** Points down both edges and the middle of each street, `past` its pavement. Near its ends a
 * street may ease into a narrower one, so only the narrowest width counts there. */
const along = (roads: RoadSegment[], past: number) => roads.flatMap(r => {
  const narrow = Math.min(...roads.map(o => o.width!)) / 2;
  const length = Math.hypot(r.x2 - r.x1, r.z2 - r.z1), x = (r.x2 - r.x1) / length, z = (r.z2 - r.z1) / length;
  const out: Point[] = [];
  for (let d = .3; d < length - .2; d += .7) for (const s of [-1, 0, 1]) {
    const half = Math.min(d, length - d) < r.width! / 2 + 2 ? narrow : r.width! / 2, side = s * (half + past);
    out.push({ x: r.x1 + d * x - side * z, z: r.z1 + d * z + side * x });
  }
  return out;
});
const sharpest = (loops: Loop[], but: (p: Point) => boolean = () => false) => Math.max(0, ...loops.flatMap(({ points }) => points.map((p, i) => {
  if (but(p)) return 0;
  const a = points[(i + points.length - 1) % points.length], b = points[(i + 1) % points.length];
  const ux = p.x - a.x, uz = p.z - a.z, vx = b.x - p.x, vz = b.z - p.z;
  return Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz));
})));

function sound(roads: RoadSegment[], name: string, { curbs, walks } = outline(roads), mouths: Point[] = [], over = false) {
  // The whole street is paved, with its sidewalk beside it, and little else is.
  expect(along(roads, -.15).filter(p => !within(curbs, p)), name + ': unpaved').toEqual([]);
  // Nothing runs across the mouth of a bridge, not even the sidewalk of the next street.
  const crossed = (p: Point) => mouths.some(m => Math.hypot(p.x - m.x, p.z - m.z) < 8);
  expect(along(roads, SIDEWALK - .15).filter(p => !within(walks, p) && !crossed(p)), name + ': no sidewalk').toEqual([]);
  const curb = curbs.flatMap(l => l.points);
  expect(curb.filter(p => off(roads, p) > 3.5), name + ': paved too far').toEqual([]);
  expect(curb.filter((p, i) => i % 3 === 0 && !within(walks, p) && off(roads, p) > .1 && !crossed(p)), name + ': curb past the sidewalk').toEqual([]);
  // A folded or crossed curb turns nearly all the way back.
  expect(sharpest(curbs), name + ': folded').toBeLessThan(2.2);
  // Beside a bridge with a sidewalk, the street's own comes to a point where it curves into it.
  expect(sharpest(walks, p => over && crossed(p)), name + ': folded sidewalk').toBeLessThan(2.2);
}

/** A bridge with a sidewalk meets the street's own on both sides, in line with the end of the street. */
function carriesOn(roads: RoadSegment[], name: string, { walks }: ReturnType<typeof outline>, ends: Point[]) {
  let count = 0;
  for (const r of roads) for (const [x, z, fromX, fromZ] of [[r.x1, r.z1, r.x2, r.z2], [r.x2, r.z2, r.x1, r.z1]]) {
    if (!ends.some(e => Math.hypot(e.x - x, e.z - z) < .01)) continue;
    count++;
    const at = `${name}, sidewalk at ${x.toFixed(1)}, ${z.toFixed(1)}`, half = r.width! / 2;
    const length = Math.hypot(x - fromX, z - fromZ), dx = (x - fromX) / length, dz = (z - fromZ) / length;
    const spot = (past: number, left: number) => ({ x: x + past * dx - left * dz, z: z + past * dz + left * dx });
    const across = [0, .5, 1].map(t => t * half).concat([.05, .7, SIDEWALK - .05].map(d => half + d)).flatMap(d => [spot(0, d), spot(0, -d)]);
    const moved = (past: number) => across.map(p => ({ x: p.x + past * dx, z: p.z + past * dz }));
    expect(moved(-.05).filter(p => !within(walks, p)), at + ': stops short').toEqual([]);
    for (const past of [.05, .7, SIDEWALK - .05]) expect(moved(past).filter(p => within(walks, p)), at + ': goes on under it').toEqual([]);
  }
  return count;
}

/** Each bridge carries on from an opening as wide as its street. The sidewalk goes around the
 * end on both sides of it, all the way to the bridge, and never under it. */
function meets(roads: RoadSegment[], name: string, { curbs, walks }: ReturnType<typeof outline>, ends: Point[]) {
  let count = 0;
  for (const r of roads) for (const [x, z, fromX, fromZ] of [[r.x1, r.z1, r.x2, r.z2], [r.x2, r.z2, r.x1, r.z1]]) {
    if (!ends.some(e => Math.hypot(e.x - x, e.z - z) < .01)) continue;
    count++;
    const at = `${name}, bridge at ${x.toFixed(1)}, ${z.toFixed(1)}`, half = r.width! / 2;
    for (const loops of [curbs, walks]) {
      const wide = loops.flatMap(({ points, open }) => points.flatMap((p, i) => {
        const q = points[(i + 1) % points.length];
        return open[i] && Math.hypot((p.x + q.x) / 2 - x, (p.z + q.z) / 2 - z) < .02 ? [Math.hypot(p.x - q.x, p.z - q.z)] : [];
      }));
      expect(wide, at).toHaveLength(1);
      expect(wide[0], at).toBeCloseTo(r.width!, 1);
    }
    const length = Math.hypot(x - fromX, z - fromZ), dx = (x - fromX) / length, dz = (z - fromZ) / length;
    const spot = (past: number, left: number) => ({ x: x + past * dx - left * dz, z: z + past * dz + left * dx });
    for (const past of [.05, .7, SIDEWALK - .05]) {
      const beside = [.05, .7, SIDEWALK - .05].flatMap(d => [spot(past, half + d), spot(past, -half - d)]);
      expect(beside.filter(p => !within(walks, p)), at + ': no sidewalk beside it').toEqual([]);
      const under = [-1, -.5, 0, .5, 1].map(t => spot(past, t * (half - .05)));
      expect(under.filter(p => within(walks, p)), at + ': sidewalk under it').toEqual([]);
    }
  }
  return count;
}

describe('any number of streets at any angle', () => {
  const rng = seededRng(5150);
  const star = (arms: number) => Array.from({ length: arms }, () => {
    const t = rng() * 2 * Math.PI, length = 40 + rng() * 40;
    return road(3, -2, 3 + length * Math.cos(t), -2 + length * Math.sin(t), 4 + Math.floor(rng() * 6));
  });
  for (let arms = 3; arms <= 12; arms++) it(`joins ${arms} streets into one`, () => {
    for (let round = 0; round < 12; round++) {
      const roads = star(arms), joined = outline(roads);
      sound(roads, `${arms} arms, round ${round}`, joined);
      expect(joined.curbs).toHaveLength(1);
      expect(joined.walks).toHaveLength(1);
    }
  });

  it('gives the same junction turned, mirrored, reversed and in any order', () => {
    for (let round = 0; round < 10; round++) {
      const roads = star(5), size = area(outline(roads).curbs), walk = area(outline(roads).walks);
      const c = Math.cos(round + .4), s = Math.sin(round + .4);
      const move = (f: (x: number, z: number) => [number, number]) => roads.map(r => road(...f(r.x1, r.z1), ...f(r.x2, r.z2), r.width));
      for (const same of [
        move((x, z) => [x * c - z * s + 70, x * s + z * c - 30]), move((x, z) => [x, -z]),
        roads.map(r => road(r.x2, r.z2, r.x1, r.z1, r.width)), [...roads].reverse(),
      ]) {
        expect(Math.abs(area(outline(same).curbs) - size)).toBeLessThan(.5);
        expect(Math.abs(area(outline(same).walks) - walk)).toBeLessThan(.5);
      }
    }
  });
});

describe('how streets meet', () => {
  it('joins streets that cross, end on another or stop just short of it', () => {
    for (const roads of [
      [road(-30, 0, 30, 0), road(5, -30, 12, 30, 7)],
      [road(-30, 0, 30, 0), road(5, 0, 12, 30, 7)],
      [road(-30, 0, 30, 0), road(5, .4, 12, 30)],
      [road(-30, 0, 5, 0), road(5.3, .2, 30, 4), road(5, 0, 2, 30)],
    ]) {
      sound(roads, JSON.stringify(roads));
      expect(outline(roads).curbs).toHaveLength(1);
    }
  });

  it('leaves streets where they are when their ends are a little apart', () => {
    const roads = [road(-60, 0, 0, 0, 6), road(.2, .4, 50, .4, 6), road(0, .3, 5, 40, 5)], { curbs } = outline(roads);
    sound(roads, 'loose ends');
    expect(curbs).toHaveLength(1);
    expect(Math.min(...curbs[0].points.filter(p => p.x < -10).map(p => p.z))).toBeCloseTo(-3, 1);
    expect(Math.min(...curbs[0].points.filter(p => p.x > 10).map(p => p.z))).toBeCloseTo(-2.6, 1);
    // Ends that differ only by rounding are joined too.
    expect(outline([road(-60, 0, 0, 0), road(.0011, 0, 50, 0)]).curbs).toHaveLength(1);
  });

  it('leaves no slit between streets that carry on almost straight', () => {
    // Rounded to the grid, the two ends of these pairs came apart by a thousandth.
    const pairs: [number, number, number, number, number][][] = [
      [
        [-168.01551504082227, 4.4334979891410535, -190.49153057858348, 9.314965549856424, 5],
        [-190.49153057858348, 9.314965549856424, -212.96972129877383, 14.186407014838675, 5],
      ],
      [
        [-193.66100178450944, -63.96314193084543, -179.3551147915423, -45.95365561544895, 6],
        [-179.3551147915423, -45.95365561544895, -165.04535639905833, -27.947245236121955, 6],
      ],
      [
        [-158.2381953061559, -0.15869494745686552, -177.94466335326433, 11.701116058975458, 6],
        [-177.94466335326433, 11.701116058975458, -197.6547829905752, 23.554857404343696, 6],
      ],
    ];
    for (const pair of pairs) {
      const roads = pair.map(r => road(...r));
      sound(roads, 'nearly straight');
      expect(Math.abs(area(outline(roads).curbs) - 46 * roads[0].width!)).toBeLessThan(.6);
    }
  });

  it('surrounds a block with its own curb and sidewalk', () => {
    const roads = [road(0, 0, 40, 0), road(40, 0, 40, 30), road(40, 30, 0, 30), road(0, 30, 0, 0)];
    const { curbs, walks } = outline(roads);
    sound(roads, 'block');
    expect([curbs.length, walks.length]).toEqual([2, 2]);
    // Block inside the curbs is 36 by 26, inside the sidewalks 33 by 23. Rounding gives a little back.
    const [curb, walk] = [curbs, walks].map(l => Math.min(...l.map(v => area([v]))));
    expect(curb).toBeGreaterThan(-36 * 26);
    expect(curb).toBeLessThan(-36 * 26 + 12);
    expect(walk).toBeGreaterThan(-33 * 23);
    expect(walk).toBeLessThan(-33 * 23 + 6);
  });

  it('keeps parallel streets apart while two sidewalks fit between them', () => {
    // Four wide, so 8 apart leaves 4 of land and 7.5 leaves 3.5.
    expect(outline([road(0, 0, 60, 0), road(0, 8, 60, 8)]).walks).toHaveLength(2);
    const joined = [road(0, 0, 60, 0), road(0, 7.5, 60, 7.5)];
    expect(outline(joined).walks).toHaveLength(1);
    expect(within(outline(joined).curbs, { x: 30, z: 3.75 })).toBe(true);
  });

  it('rounds the corners of a block and the outside of a bend', () => {
    const cross = outline([road(-40, 0, 40, 0), road(0, -40, 0, 40)]).curbs;
    for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      expect(within(cross, { x: 2.8 * x, z: 2.8 * z })).toBe(true);
      expect(within(cross, { x: 3.4 * x, z: 3.4 * z })).toBe(false);
    }
    const bend = outline([road(-40, 0, 0, 0, 6), road(0, 0, 0, 40, 6)]).curbs;
    expect(within(bend, { x: 2.05, z: -2.05 })).toBe(true);
    expect(within(bend, { x: 2.25, z: -2.25 })).toBe(false);
  });

  it('never sticks out past the far side of the street it joins', () => {
    for (const z of [0, -.4, .4]) {
      const { curbs, walks } = outline([road(-40, 0, 40, 0), road(0, z, 30, 30 + z)]);
      expect(Math.min(...curbs[0].points.map(p => p.z))).toBeCloseTo(-2, 1);
      expect(Math.min(...walks[0].points.map(p => p.z))).toBeCloseTo(-3.5, 1);
    }
  });

  it('stops a wide street at the far side of a narrower one', () => {
    for (const x of [22, 40]) {
      const roads = [road(-40, 0, 40, 0), road(0, 0, x, 30, 12)];
      expect(Math.min(...outline(roads).curbs[0].points.map(p => p.z))).toBeCloseTo(-2, 1);
      expect(Math.min(...outline(roads).walks[0].points.map(p => p.z))).toBeCloseTo(-3.5, 1);
    }
  });

  it('eases a wide street into a narrower one it nearly lines up with', () => {
    for (const side of [1, -1]) {
      // The narrow street runs straight through at z = 0. The wide one comes in at 22 degrees.
      const roads = [road(-60, 0, 60, 0, 6), road(0, 0, 55.6, side * 22.5, 9)], { curbs } = outline(roads);
      sound(roads, 'shallow', { curbs, walks: outline(roads).walks });
      const middle = curbs.flatMap(l => l.points).filter(p => Math.abs(p.x) < 20);
      expect(middle.filter(p => side * p.z < -3.05)).toEqual([]);
      // Its upper edge comes down at 22 degrees until it meets the other one.
      const edge = (x: number) => { let z = 0; while (within(curbs, { x, z: side * z })) z += .01; return z; };
      for (const [x, z] of [[-14, 3], [-9, 3], [-4, 3.24], [-2, 4.05], [2, 5.66]]) expect(Math.abs(edge(x) - z)).toBeLessThan(.2);
    }
  });

  it('tapers where a street carries on narrower, straight or around a bend', () => {
    for (const angle of [0, .35, -.35]) {
      const roads = [road(-60, 0, 0, 0, 9), road(0, 0, 60 * Math.cos(angle), 60 * Math.sin(angle), 5)], { curbs, walks } = outline(roads);
      sound(roads, 'taper', { curbs, walks });
      // No edge of the taper stands across the street.
      for (const { points } of [...curbs, ...walks]) for (const [i, p] of points.entries()) {
        const q = points[(i + 1) % points.length], x = q.x - p.x, z = q.z - p.z;
        if (Math.hypot(p.x, p.z) > 20 || Math.hypot(x, z) < .3) continue;
        expect(Math.abs(z / x)).toBeLessThan(.75);
      }
    }
  });

  it('stops the taper of a very wide street where the narrow one ends', () => {
    // 30 wide into 9 wide, which ends after 18 at a street across.
    for (const length of [6, 18, 40]) {
      const roads = [road(-80, 0, 0, 0, 30), road(0, 0, length, 0, 9), road(length, -60, length, 60, 5)], { curbs, walks } = outline(roads);
      expect(curbs.flatMap(l => l.points).filter(p => p.x > length + 2.6), 'past ' + length).toEqual([]);
      expect(walks.flatMap(l => l.points).filter(p => p.x > length + 2.5 + SIDEWALK + .1), 'sidewalk past ' + length).toEqual([]);
      expect(sharpest(curbs), 'folded at ' + length).toBeLessThan(2.2);
    }
    // It goes on along the pieces of one straight street, and not around a bend.
    const reach = (...more: RoadSegment[]) => {
      const { curbs } = outline([road(-80, 0, 0, 0, 30), road(0, 0, 10, 0, 9), ...more]);
      // Where the edge comes down to that of the narrow street.
      return Math.max(...curbs.flatMap(l => l.points).filter(p => Math.abs(p.z) > 4.6 && Math.abs(p.z) < 14.9 && p.x < 60).map(p => p.x));
    };
    const whole = Math.max(...outline([road(-80, 0, 0, 0, 30), road(0, 0, 90, 0, 9)]).curbs.flatMap(l => l.points).filter(p => Math.abs(p.z) > 4.6 && Math.abs(p.z) < 14.9).map(p => p.x));
    expect(reach(road(10, 0, 20, 0, 9), road(90, 0, 20, 0, 9))).toBeCloseTo(whole, 1);
  });

  it('fills a bend where two streets lie on top of each other', () => {
    for (const [a, b] of [[4, 6], [6, 4], [9, 6]]) {
      const roads = [road(-13, 18, 0, 0, 6), road(0, 0, 9, -19, a), road(0, 0, 9, -19, b)], { curbs, walks } = outline(roads);
      sound(roads, a + ' on ' + b);
      // Nor does it matter if the two are a hair apart at the far end.
      const length = Math.hypot(9, 19);
      for (const x of [8.8, 9.2]) {
        const apart = [roads[0], roads[1], road(0, 0, x, -19, b)];
        sound(apart, a + ' beside ' + b);
        const reach = outline(apart).curbs[0].points.map(p => (9 * p.x - 19 * p.z) / length);
        expect(Math.max(...reach)).toBeLessThan(length + .5);
      }
      expect(curbs).toHaveLength(1);
      // Their shared dead end is closed off like any other.
      const alone = outline([roads[0], a > b ? roads[1] : roads[2]]);
      expect(area(curbs)).toBeCloseTo(area(alone.curbs), 0);
      expect(area(walks)).toBeCloseTo(area(alone.walks), 0);
    }
  });

  it('closes a dead end and opens the end where a bridge carries on', () => {
    const at = (loops: Loop[]) => Math.max(...loops[0].points.map(p => p.x));
    const closed = outline([road(0, 0, 30, 0)]);
    expect(at(closed.curbs)).toBeCloseTo(30);
    expect(at(closed.walks)).toBeCloseTo(31.5);
    expect([...closed.curbs, ...closed.walks].flatMap(l => l.open)).not.toContain(true);
    const open = outline([road(0, 0, 30, 0)], p => p.x === 30);
    expect(at(open.curbs)).toBeCloseTo(30);
    // The sidewalk goes around the end like any other, except where the bridge is.
    expect(at(open.walks)).toBeCloseTo(31.5);
    expect(area(closed.walks) - area(open.walks)).toBeCloseTo(4 * SIDEWALK, 1);
    for (const [{ points, open: marks }] of [open.curbs, open.walks]) {
      const ends = points.flatMap((p, i) => marks[i] ? [p, points[(i + 1) % points.length]] : []);
      expect(ends).toHaveLength(2);
      for (const p of ends) expect(p.x).toBeCloseTo(30);
      expect(ends.map(p => Math.abs(p.z))).toEqual([2, 2]);
    }
    // A wide street keeps its open end when its other end is trimmed at a narrower one.
    const slant = outline([road(-40, 0, 40, 0), road(0, 0, 22, 30, 12)], p => p.z === 30);
    expect(slant.curbs[0].open.filter(Boolean)).toHaveLength(1);
    // Where a second street carries on, the end isn't open.
    for (const next of [road(30, 0, 60, 0), road(30, 0, 0, 11), road(0, 11, 30, 0)]) for (const wide of [road(0, 0, 30, 0, 12), road(30, 0, 0, 0, 12)]) {
      const on = outline([wide, next], p => p.x === 30);
      expect([...on.curbs, ...on.walks].flatMap(l => l.open)).not.toContain(true);
    }
  });

  it('keeps the sidewalk of a street beside a bridge off its mouth', () => {
    // The bank street slants past the end of the short link on the right.
    const roads = [road(-40, 0, 40, 10, 6), road(0, -40, 0, 9, 7)], mouth = (p: Point) => p.z === 9;
    const { curbs, walks } = outline(roads, mouth);
    sound(roads, 'mouth', { curbs, walks }, [{ x: 0, z: 9 }]);
    expect(meets(roads, 'mouth', { curbs, walks }, [{ x: 0, z: 9 }])).toBe(1);
    for (const x of [-3, 0, 3]) {
      expect(within(curbs, { x, z: 8.8 })).toBe(true);
      expect(within(walks, { x, z: 9.2 })).toBe(false);
    }
    expect(within(walks, { x: 9, z: 5.6 })).toBe(true);
  });

  it('brings the sidewalk to a bridge without a step, whatever is beside it', () => {
    const bank = (angle: number, link: number) => {
      const x = 40 * Math.cos(angle), z = 40 * Math.sin(angle);
      return [road(-x, -z, 0, 0, 6), road(0, 0, x, z, 6), road(0, 0, 0, link, 7), road(0, 0, 0, -40, 7)];
    };
    // From a link that just clears the bank street to a long one, square and at a slant.
    for (const link of [5, 7, 9, 14, 30]) for (const angle of [0, .3, -.3, .6, -.6]) {
      const roads = bank(angle, link), end = { x: 0, z: link };
      expect(meets(roads, `link ${link} at ${angle}`, outline(roads, p => p.x === 0 && p.z === link), [end])).toBe(1);
      expect(carriesOn(roads, `link ${link} at ${angle}`, outline(roads, p => p.x === 0 && p.z === link && 'walk'), [end])).toBe(1);
    }
  });

  it('leaves the next sidewalk alone right beside a bridge that has its own', () => {
    // The bank street slants past the end of the link, close by on both sides.
    const roads = [road(-40, -12, 0, 0, 6), road(0, 0, 40, 12, 6), road(0, 0, 0, 5, 7)], end = (p: Point) => p.x === 0 && p.z === 5;
    const closed = outline(roads).walks, over = outline(roads, p => end(p) && 'walk').walks, half = 3.5 + SIDEWALK;
    const beside = [.05, .15, .25, .35].flatMap(d => [.1, .5, .9, 1.3].flatMap(past => [1, -1].map(s => ({ x: s * (half + d), z: 5 + past })))).filter(p => within(closed, p));
    expect(beside.length).toBeGreaterThan(4);
    expect(beside.filter(p => !within(over, p))).toEqual([]);
  });

  it('ends square where the sidewalk goes on over the bridge', () => {
    const { curbs, walks } = outline([road(0, 0, 30, 0)], p => p.x === 30 && 'walk');
    expect([curbs, walks].map(loops => Math.max(...loops[0].points.map(p => p.x)))).toEqual([30, 30].map(n => expect.closeTo(n)));
    for (const [{ points, open }, half] of [[curbs[0], 2], [walks[0], 2 + SIDEWALK]] as const) {
      const ends = points.flatMap((p, i) => open[i] ? [p, points[(i + 1) % points.length]] : []);
      expect(ends.map(p => Math.abs(p.z))).toEqual([half, half].map(n => expect.closeTo(n)));
    }
  });

  it('ignores streets with next to no length and copes with none at all', () => {
    expect(outline([])).toEqual({ curbs: [], walks: [] });
    expect(outline([road(0, 0, .3, 0)])).toEqual({ curbs: [], walks: [] });
    expect(area(outline([road(0, 0, 30, 0), road(30, 0, 30, 0)]).curbs)).toBeCloseTo(area(outline([road(0, 0, 30, 0)]).curbs));
  });
});

describe('generated cities', () => {
  // A test for each city: four in one ran out of time on CI.
  for (const [i, water] of (['NONE', 'RIVER', 'LAKE', 'COAST'] as const).entries()) for (let k = 0; k < 4; k++) {
    const seed = 4801 + 7919 * (4 * i + k), size = k % 2 ? 170 : 280;
    it(`joins every street on ${water} (seed ${seed})`, () => {
      const city = generateCity({ min: { x: -size, z: -size * .8 }, max: { x: size, z: size * .8 } },
        { layout: 'METROPOLIS', sectionType: 'MIXED', water, overpassDensity: 'heavy' }, { locations: [], roads: [] }, seededRng(seed));
      const landings = city.overpasses.flatMap(o => o.points);
      const roads = city.roads.map(r => ({ ...r, width: r.width ?? 4 }));
      expect(roads.length).toBeGreaterThan(10);
      const open = (p: Point) => landings.some(q => Math.hypot(p.x - q.x, p.z - q.z) < .01);
      const streets = outline(roads, open);
      sound(roads, `${water} ${seed}`, streets, landings);
      const bridges = meets(roads, `${water} ${seed}`, streets, landings);
      if (water === 'RIVER') expect(bridges).toBeGreaterThan(0);
      const over = outline(roads, p => open(p) && 'walk');
      sound(roads, `${water} ${seed} with sidewalks over`, over, landings, true);
      expect(carriesOn(roads, `${water} ${seed}`, over, landings)).toBe(bridges);
    });
  }
});
