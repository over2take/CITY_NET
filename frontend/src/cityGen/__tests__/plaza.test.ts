import { describe, expect, it } from 'vitest';
import { generateCity } from '../index';
import { seededRng } from '../rng';
import { ALLEY_PAVEMENT_WIDTH, type RawBuilding } from '../types';
import { apart, cornersOf, standingOn } from '../v2/crossings/clearance';
import { outlineRoads } from '../v2/roads/outline';
import { plazas } from '../v2/sites/plaza';
import { pointInPolygon } from '../water';

/** The square on a block that is still empty: a monument, paths to the sidewalks, benches, lamps, planters and stands. */

type Point = { x: number; z: number };
type Around = Parameters<typeof plazas>[2];
/** A block as the map outlines it, turned as much as asked. The streets are on its outside. */
const block = (w: number, d: number, turn = 0) => {
  const c = Math.cos(turn), s = Math.sin(turn);
  return { points: [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([i, j]) => ({ x: (i * w * c - j * d * s) / 2, z: (i * w * s + j * d * c) / 2 })) };
};
const open: Around = { buildings: [], decks: [], reserved: [], water: [], within: () => true };
const plan = (loop = block(90, 80), more: Partial<Around> = {}, profile = { room: 14, margin: 2 }) => plazas([loop], profile, { ...open, ...more });
const corners = (p: RawBuilding) => {
  const turn = p.rotation ?? 0, x = Math.cos(turn) * p.width / 2, z = -Math.sin(turn) * p.width / 2;
  return cornersOf({ x1: p.x - x, z1: p.z - z, x2: p.x + x, z2: p.z + z, width: p.depth });
};
const toEdge = ({ points }: { points: Point[] }, p: Point) => Math.min(...points.map((a, i) => {
  const b = points[(i + 1) % points.length], l = Math.hypot(b.x - a.x, b.z - a.z);
  return Math.abs((p.x - a.x) * (b.z - a.z) - (p.z - a.z) * (b.x - a.x)) / l;
}));
const walks = (parts: RawBuilding[]) => parts.filter(p => p.shape === 'court_walk');
const standing = (parts: RawBuilding[]) => parts.filter(p => p.shape !== 'court_walk');
const trees = (parts: RawBuilding[]) => parts.filter(p => p.name === 'HOLOTREE_CANOPY');

describe('a plaza', () => {
  it('has a monument in the middle, a path to each side, and few trees, all in planters', () => {
    const [parts] = plan();
    const monument = parts.filter(p => p.name === 'LANDMARK');
    expect(monument.length).toBeGreaterThan(3);
    for (const p of monument) expect(Math.hypot(p.x, p.z)).toBeLessThan(10);
    expect(walks(parts)).toHaveLength(4);
    expect(trees(parts).length).toBeGreaterThan(3);
    expect(trees(parts).length).toBeLessThanOrEqual(8);
    const planters = parts.filter(p => p.height === .7);
    expect(planters).toHaveLength(4);
    for (const t of trees(parts)) expect(planters.some(p => Math.abs(t.x - p.x) < p.width / 2 && Math.abs(t.z - p.z) < p.depth / 2)).toBe(true);
    // Two stands, each a counter with its roof.
    expect(parts.filter(p => p.height === 2.7)).toHaveLength(2);
    // Every lamp has its head on top.
    const posts = parts.filter(p => p.height === 4.4);
    expect(posts.length).toBeGreaterThan(3);
    for (const p of posts) expect(parts.some(q => q.y === 4.4 && q.x === p.x && q.z === p.z)).toBe(true);
    // Benches on both sides of the paths.
    for (const side of [-1, 1]) expect(parts.some(p => p.height === .55 && Math.abs(p.z * side - ALLEY_PAVEMENT_WIDTH / 2 - .9) < .01)).toBe(true);
  });

  it.each([0, .4, 1.1])('keeps everything that stands back from the sidewalk, turned by %s, and the paths reach just onto it', turn => {
    const loop = block(100, 70, turn), [parts] = plan(loop);
    for (const p of standing(parts).filter(p => p.name === 'PARK')) for (const q of corners(p)) {
      expect(pointInPolygon(loop, q.x, q.z)).toBe(true);
      expect(toEdge(loop, q)).toBeGreaterThan(1.9);
    }
    for (const w of walks(parts)) {
      expect(w.depth).toBe(ALLEY_PAVEMENT_WIDTH);
      // One end in the middle, the other over the edge with both its corners, so the map can cut it off there.
      const over = corners(w).filter(q => !pointInPolygon(loop, q.x, q.z));
      expect(over).toHaveLength(2);
      for (const q of over) expect(toEdge(loop, q)).toBeCloseTo(1.4, 1);
    }
    expect(walks(parts)).toHaveLength(4);
  });

  /** Where a path ends, and which way it goes. */
  const end = (w: RawBuilding) => {
    const way = { x: Math.cos(w.rotation!), z: -Math.sin(w.rotation!) };
    return { way, x: w.x + way.x * w.width / 2, z: w.z + way.z * w.width / 2 };
  };
  it('sends a path to each side, square to it, and never to a corner', () => {
    // A triangle with rounded corners, as a street along the water makes.
    const corner = (x: number, z: number, from: number, to: number) => Array.from({ length: 9 }, (_, i) => { const a = from + (to - from) * i / 8; return { x: x + 6 * Math.cos(a), z: z + 6 * Math.sin(a) }; });
    const loop = { points: [...corner(-44, -34, Math.PI * 1.5, Math.PI), ...corner(-44, 34, Math.PI, Math.PI / 2), ...corner(50, 34, Math.PI / 2, -.95)] };
    const [parts] = plan(loop), paths = walks(parts).map(end);
    expect(paths).toHaveLength(3);
    const tips = [[-44, -34], [-44, 34], [50, 34]];
    for (const p of paths) {
      for (const [x, z] of tips) expect(Math.hypot(p.x - x, p.z - z)).toBeGreaterThan(9);
      // Straight at the side it meets.
      const side = loop.points.map((q, i) => ({ q, r: loop.points[(i + 1) % loop.points.length] })).filter(({ q, r }) => Math.hypot(q.x - r.x, q.z - r.z) > 14)
        .find(({ q, r }) => Math.abs((p.x - q.x) * (r.z - q.z) - (p.z - q.z) * (r.x - q.x)) / Math.hypot(r.x - q.x, r.z - q.z) < 1.5)!;
      const l = Math.hypot(side.r.x - side.q.x, side.r.z - side.q.z);
      expect(Math.abs(p.way.x * (side.r.x - side.q.x) + p.way.z * (side.r.z - side.q.z)) / l).toBeLessThan(.01);
    }
  });

  it('sends no path across a street that cuts into the block', () => {
    const cut = { points: [[-60, -40], [-60, 40], [60, 40], [60, -40], [32, -40], [32, 26], [26, 26], [26, -40]].map(([x, z]) => ({ x, z })) };
    const ends = walks(plan(cut)[0]).map(end);
    expect(ends.length).toBeGreaterThan(2);
    for (const p of ends) expect(p.x).toBeLessThan(28);
  });

  it('counts a side that bends a little as one, and sends no two paths close together', () => {
    const bent = { points: [{ x: -45, z: -40 }, { x: -45, z: 40 }, { x: 0, z: 41 }, { x: 45, z: 40 }, { x: 45, z: -40 }] };
    const ends = walks(plan(bent)[0]).map(end);
    expect(ends).toHaveLength(4);
    // To the middle of it, not to one of its halves.
    expect(ends.some(p => p.z > 35 && Math.abs(p.x) < 1)).toBe(true);
    // Eight sides, 45 degrees apart: every other one.
    const eight = { points: Array.from({ length: 8 }, (_, i) => ({ x: 45 * Math.cos(-i * Math.PI / 4), z: 45 * Math.sin(-i * Math.PI / 4) })) };
    const ways = walks(plan(eight)[0]).map(w => end(w).way);
    expect(ways.length).toBeGreaterThan(2);
    for (const [i, p] of ways.entries()) for (const q of ways.slice(i + 1)) expect(p.x * q.x + p.z * q.z).toBeLessThan(.6);
  });

  it('holds on blocks of any shape: paths meet a side well away from its ends, and nothing stands in anything else', () => {
    const rng = seededRng(7);
    let made = 0, slanted = 0;
    for (let n = 0; n < 150; n++) {
      // Four to six corners, some of them pushed in.
      const count = 4 + Math.floor(rng() * 3), turn = rng() * 6;
      const loop = { points: Array.from({ length: count }, (_, i) => { const a = turn - (i + rng() * .5) / count * Math.PI * 2, r = 26 + rng() * 60; return { x: r * Math.cos(a) * 1.3, z: r * Math.sin(a) }; }) };
      // A corner that hardly bends is no corner: the test above.
      const way = (i: number) => { const a = loop.points[i % count], b = loop.points[(i + 1) % count]; return Math.atan2(b.z - a.z, b.x - a.x); };
      if (loop.points.some((_, i) => Math.abs(Math.sin(way(i + 1) - way(i))) < .06)) continue;
      const [parts] = plan(loop);
      if (!parts) continue;
      made++;
      for (const w of walks(parts)) {
        const { way, x, z } = end(w), tip = { x: x - way.x * 1.4, z: z - way.z * 1.4 };
        for (const p of loop.points) expect(Math.hypot(p.x - tip.x, p.z - tip.z), 'block ' + n).toBeGreaterThan(5.9);
        const sines = loop.points.map((q, i) => ({ q, r: loop.points[(i + 1) % count] })).filter(({ q, r }) => Math.abs(Math.hypot(tip.x - q.x, tip.z - q.z) + Math.hypot(tip.x - r.x, tip.z - r.z) - Math.hypot(q.x - r.x, q.z - r.z)) < .001)
          .map(({ q, r }) => Math.abs(way.x * (r.z - q.z) - way.z * (r.x - q.x)) / Math.hypot(q.x - r.x, q.z - r.z));
        expect(sines).toHaveLength(1);
        expect(sines[0]).toBeGreaterThan(.707);
        if (sines[0] < .99) slanted++;
        // Not across a street on its way.
        for (let s = 0; s < w.width - 4; s++) for (const k of [-1.2, 1.2]) expect(pointInPolygon(loop, tip.x - way.x * (s + 2.5) - way.z * k, tip.z - way.z * (s + 2.5) + way.x * k), 'block ' + n).toBe(true);
      }
      const ground = parts.filter(p => p.name === 'PARK' && p.y === 0), prints = ground.map(standingOn), lanes = walks(parts).map(w => standingOn({ ...w }));
      for (const [i, p] of prints.entries()) {
        for (const [j, q] of prints.entries()) if (j > i) expect(apart(p, q), `block ${n}: ${ground[i].height} in ${ground[j].height}`).toBe(true);
        if (i) for (const w of lanes) expect(apart(p, w), `block ${n}: ${ground[i].height} on a path`).toBe(true);
      }
    }
    expect(made).toBeGreaterThan(80);
    expect(slanted).toBeGreaterThan(5);
  });

  it('keeps the planters off the paths and apart', () => {
    for (const loop of [block(90, 80), block(130, 60, .3), block(60, 60)]) {
      const [parts] = plan(loop), solid = parts.filter(p => p.height === .7 || p.height === 2.7), prints = solid.map(standingOn);
      expect(solid.length).toBeGreaterThan(2);
      for (const [i, p] of prints.entries()) {
        for (const w of walks(parts)) expect(apart(p, standingOn({ ...w }))).toBe(true);
        for (const q of prints.slice(i + 1)) expect(apart(p, q)).toBe(true);
      }
    }
  });

  it('is the same each time, and two blocks differ', () => {
    expect(plan()).toEqual(plan());
    const moved = { points: block(90, 80).points.map(p => ({ x: p.x + 7, z: p.z })) };
    expect(JSON.stringify(plan(moved)[0].map(p => p.height))).not.toBe(JSON.stringify(plan()[0].map(p => p.height)));
  });

  it('is saved as one structure with its monument, under names a regenerate clears', () => {
    const [parts] = plan(), whole = parts.filter(p => p.temp_block_id === 'gen_plaza_0');
    expect(whole.filter(p => !p.parent_name)).toHaveLength(1);
    expect(parts.filter(p => p.temp_block_id === 'gen_plaza_0_monument' && !p.parent_name)).toHaveLength(1);
    expect(new Set(parts.map(p => p.temp_block_id)).size).toBe(6);
    for (const p of parts) expect(['PARK', 'HOLOTREE_CANOPY', 'LANDMARK', 'URBAN']).toContain(p.name);
    for (const p of parts) if (p.name !== 'HOLOTREE_CANOPY' && p.shape !== 'cylinder') expect(['', '#00ff00']).toContain(p.color);
  });
});

describe('a block gets a plaza', () => {
  it('only with nothing on it and room enough', () => {
    expect(plan(block(90, 80), { buildings: [{ x: 30, z: 20, width: 4, depth: 4 }] })).toEqual([]);
    expect(plan(block(90, 80), { buildings: [{ x: 60, z: 20, width: 4, depth: 4 }] })).toHaveLength(1);
    expect(plan(block(90, 26))).toEqual([]);
    expect(plan(block(90, 30))).toHaveLength(1);
    // The outline of a street from the outside is no block.
    expect(plan({ points: [...block(90, 80).points].reverse() })).toEqual([]);
  });

  it('only in the area the city is made in, off kept ground, water and raised roads', () => {
    expect(plan(block(90, 80), { within: p => p.x > 5 })).toEqual([]);
    expect(plan(block(90, 80), { reserved: [{ x: 0, z: 0, w: 6, d: 6 }] })).toEqual([]);
    // One that is turned reaches the middle where the same one straight does not.
    const beside = { x: 0, z: 28, w: 60, d: 4 };
    expect(plan(block(90, 80), { reserved: [beside] })).toHaveLength(1);
    expect(plan(block(90, 80), { reserved: [{ ...beside, rotation: Math.PI / 2 }] })).toEqual([]);
    expect(plan(block(90, 80), { water: [{ points: [{ x: -5, z: -5 }, { x: 5, z: -5 }, { x: 5, z: 5 }, { x: -5, z: 5 }] }] })).toEqual([]);
    expect(plan(block(90, 80), { decks: [{ x1: -90, z1: 0, x2: 90, z2: 0, width: 8 }] })).toEqual([]);
  });

  it('with what is in the way left out, a path too', () => {
    const [all] = plan(), [some] = plan(block(90, 80), { reserved: [{ x: 30, z: 0, w: 6, d: 6 }] });
    expect(some.length).toBeLessThan(all.length);
    expect(walks(some)).toHaveLength(3);
    for (const p of standing(some)) expect(Math.abs(p.x - 30) > 3 || Math.abs(p.z) > 3).toBe(true);
  });
});

describe('a city', () => {
  const make = (seed: number, more = {}) => generateCity({ min: { x: -300, z: -300 }, max: { x: 300, z: 300 } },
    { layout: 'METROPOLIS', sectionType: 'MIXED', overpassDensity: 'normal', overpasses: true, water: 'RIVER', ...more }, { roads: [], locations: [], waterBodies: [] }, seededRng(seed));
  const squares = (c: ReturnType<typeof make>) => c.buildings.filter(p => p.temp_block_id?.startsWith('gen_plaza_'));

  it('has them on the roomy blocks nothing else stands on, clear of water', () => {
    const c = make(1014), own = squares(c), rest = c.buildings.filter(p => !own.includes(p));
    expect(own.filter(p => p.name === 'PARK' && !p.parent_name).length).toBeGreaterThan(0);
    const loops = outlineRoads(c.roads, { sidewalk: 1.5 }).walks;
    for (const root of own.filter(p => p.name === 'PARK' && !p.parent_name)) {
      const loop = loops.filter(l => pointInPolygon(l, root.x, root.z)).sort((a, b) => a.points.length - b.points.length)[0];
      expect(rest.some(p => pointInPolygon(loop, p.x, p.z) && Math.hypot(p.x - root.x, p.z - root.z) < 20)).toBe(false);
    }
    for (const p of standing(own)) for (const w of c.waterBodies) expect(pointInPolygon(w, p.x, p.z)).toBe(false);
  });

  it('has none without streets or with one kind of building', () => {
    expect(squares(make(1014, { excludeRoads: true }))).toEqual([]);
    expect(squares(make(1014, { sectionType: 'URBAN' }))).toEqual([]);
  });
});
