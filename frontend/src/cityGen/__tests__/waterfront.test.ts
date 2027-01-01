// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { generateCity, generateWater, pointInWater, type GenerateCityOptions, type RoadSegment } from '..';
import { joinStreets } from '../../utils/joinedStreets';
import { metropolisWater } from '../metropolis';
import { seededRng } from '../rng';
import { distance, gap, segment, streetGraph, type Point } from '../v2/roads/network';
import { meetBank } from '../v2/roads/junctions';
import { calmShores, clearBanks, joinShores, waterfront, waterWithin, wound } from '../v2/roads/waterfront';
import type { Polygon } from '../water';

const road = (x1: number, z1: number, x2: number, z2: number, width = 5): RoadSegment => ({ x1, z1, x2, z2, width });
const box = (x: number, z: number, w: number, d: number): Point[] => [{ x, z }, { x: x + w, z }, { x: x + w, z: z + d }, { x, z: z + d }];
const signed = (points: Point[]) => points.reduce((sum, p, i) => {
  const q = points[(i + 1) % points.length];
  return sum + p.x * q.z - q.x * p.z;
}, 0) / 2;
const corners = (points: Point[]) => points.map(p => [Math.round(p.x), Math.round(p.z)]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
const rules = { slack: 5, neck: 12, island: 1600 };
const front = { radius: 20, give: 1.5, step: 6, offset: 7, width: 6, least: 600 };

/** A line as a hand draws it: a point every few units, each a little off. */
function drawn(at: (t: number) => Point, step: number, wobble: number, seed = 7): Point[] {
  const rng = seededRng(seed), points: Point[] = [];
  let last = at(0);
  points.push(last);
  for (let t = .001; t < 1; t += .001) {
    const p = at(t);
    if (distance(p, last) < step) continue;
    last = p;
    points.push({ x: p.x + (rng() - .5) * wobble, z: p.z + (rng() - .5) * wobble });
  }
  return points;
}
const oval = (x: number, z: number, a: number, b: number) => (t: number) => ({ x: x + a * Math.cos(2 * Math.PI * t), z: z + b * Math.sin(2 * Math.PI * t) });
const eight = (a: number, b: number) => (t: number) => ({ x: a * Math.sin(2 * Math.PI * t), z: b * Math.sin(4 * Math.PI * t) });

describe('a line that crosses itself', () => {
  it('goes around both halves of a figure eight', () => {
    const loops = wound({ points: drawn(eight(80, 40), 4, 0) });
    expect(loops).toHaveLength(2);
    // Every loop has its water on the left, whichever way it was drawn.
    for (const loop of loops) expect(signed(loop)).toBeGreaterThan(3000);
    const both = waterWithin(joinShores(loops, 0));
    for (const x of [-50, 50]) expect(pointInWater(both, x, 0)).toBe(true);
  });

  it('is the same water drawn either way around', () => {
    const points = box(0, 0, 60, 40);
    for (const way of [points, [...points].reverse()]) {
      const [loop, ...rest] = wound({ points: way });
      expect(rest).toEqual([]);
      expect(signed(loop)).toBeCloseTo(2400, 0);
    }
  });

  it('leaves the land inside a ring drawn in one go', () => {
    // Out around it, over its own start, and back around the inside.
    const ring = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 30, z: 20 }, { x: 20, z: 20 }, { x: 20, z: 80 }, { x: 80, z: 80 }, { x: 80, z: 21 }, { x: 25, z: 21 }, { x: 5, z: -1 }, { x: 100, z: -1 }, { x: 100, z: 100 }, { x: 0, z: 100 }];
    for (const way of [ring, [...ring].reverse()]) {
      const moat = waterWithin(calmShores([{ points: way }], rules));
      expect(pointInWater(moat, 50, 50)).toBe(false);
      for (const [x, z] of [[10, 50], [50, 10], [90, 50], [50, 90]]) expect(pointInWater(moat, x, z)).toBe(true);
    }
  });

  it('leaves no speck where the hand slipped', () => {
    // A tiny knot in the corner of a pond.
    const knot = [{ x: 0, z: 0 }, { x: 60, z: 0 }, { x: 60, z: 40 }, { x: -1, z: 40 }, { x: -1, z: 41 }, { x: 0, z: 39 }];
    expect(joinShores(wound({ points: knot }), 0)).toHaveLength(1);
  });
});

describe('bodies that touch', () => {
  it('are one shore', () => {
    const shores = joinShores([box(0, 0, 60, 40), box(40, 10, 60, 40)], 1600);
    expect(shores).toHaveLength(1);
    expect(signed(shores[0])).toBeCloseTo(2400 + 2400 - 600, 0);
  });

  it('keep their own when they do not', () => {
    expect(joinShores([box(0, 0, 60, 40), box(80, 0, 60, 40)], 1600)).toHaveLength(2);
  });

  it('keep an island that is big enough to build on, and flood a smaller one', () => {
    const ring = (inner: number) => {
      const a = box(-100, -100, 200, 200), b = box(-inner / 2, -inner / 2, inner, inner).reverse();
      return joinShores([a, b], 1600);
    };
    expect(ring(60)).toHaveLength(2);
    expect(ring(30)).toHaveLength(1);
    const moat = waterWithin(ring(60));
    // The cut to the island goes out and back along one line, so it takes nothing away.
    expect(Math.abs(signed(moat[0].points))).toBeCloseTo(Math.abs(ring(60).reduce((sum, loop) => sum + signed(loop), 0)), 6);
    expect(moat).toHaveLength(1);
    expect(pointInWater(moat, 0, 0)).toBe(false);
    for (const [x, z] of [[60, 0], [-60, 0], [0, 60], [0, -60], [70, 70]]) expect(pointInWater(moat, x, z)).toBe(true);
    expect(pointInWater(waterWithin(ring(30)), 0, 0)).toBe(true);
  });

  it('puts each island in the water around it', () => {
    const island = (x: number) => box(x + 20, 20, 60, 60).reverse();
    const lakes = waterWithin([box(0, 0, 100, 100), box(200, 0, 100, 100), island(200), island(0)]);
    expect(lakes).toHaveLength(2);
    for (const x of [0, 200]) {
      expect(pointInWater(lakes, x + 50, 50)).toBe(false);
      expect(pointInWater(lakes, x + 10, 50)).toBe(true);
    }
  });
});

describe('a calmer shore', () => {
  const calm = (points: Point[], more = {}) => calmShores([{ points }], { ...rules, ...more });

  it('takes the shakes out of a hand-drawn line and still holds all of the water', () => {
    const lake = drawn(oval(0, 0, 90, 60), 3, 3), [shore] = calm(lake);
    expect(lake.length).toBeGreaterThan(120);
    expect(shore.length).toBeLessThan(16);
    const held = [{ points: shore }];
    for (const p of lake) {
      const off = Math.min(...shore.map((a, i) => gap(p, segment(a, shore[(i + 1) % shore.length], 0))));
      expect(pointInWater(held, p.x, p.z) || off < .01).toBe(true);
      // Nowhere farther from the line that was drawn than it may be.
      expect(off).toBeLessThan(rules.slack + .01);
    }
  });

  it('leaves straight banks and true corners where they are', () => {
    expect(corners(calm(box(-60, -40, 120, 80))[0])).toEqual([[-60, -40], [-60, 40], [60, -40], [60, 40]]);
    // Also when the straight line is made of many small pieces.
    const pieces = box(-60, -40, 120, 80).flatMap((p, i, all) => Array.from({ length: 10 }, (_, k) => {
      const q = all[(i + 1) % 4];
      return { x: p.x + (q.x - p.x) * k / 10, z: p.z + (q.z - p.z) * k / 10 };
    }));
    expect(corners(calm(pieces)[0])).toEqual([[-60, -40], [-60, 40], [60, -40], [60, 40]]);
  });

  it('floods a narrow spit of land, and keeps a wide one', () => {
    // A long tongue of land, drawn with a point every few units.
    const spit = (wide: number) => calm([{ x: 0, z: 0 }, { x: 100, z: 0 }, { x: 100, z: 80 },
      ...Array.from({ length: 11 }, (_, i) => ({ x: 50 + wide / 2, z: 80 - 4 * i })), ...Array.from({ length: 11 }, (_, i) => ({ x: 50 - wide / 2, z: 40 + 4 * i })), { x: 0, z: 80 }]);
    expect(pointInWater([{ points: spit(8)[0] }], 50, 60)).toBe(true);
    expect(pointInWater([{ points: spit(30)[0] }], 50, 60)).toBe(false);
  });

  it('cuts off no more the more slack there is than it says', () => {
    const lake = drawn(oval(0, 0, 90, 60), 3, 3), sizes = [1, 5, 9].map(slack => calm(lake, { slack })[0].length);
    expect(sizes[0]).toBeGreaterThan(sizes[1]);
    expect(sizes[1]).toBeGreaterThan(sizes[2]);
  });

  it('stays put where water runs off the map', () => {
    const river = [{ x: -20, z: -100 }, { x: 20, z: -100 }, { x: 22, z: -40 }, { x: 20, z: 20 }, { x: 25, z: 100 }, { x: -15, z: 100 }, { x: -19, z: 10 }];
    const edge = ({ z }: Point) => Math.abs(z) > 99.99, [shore] = calm(river, { edge });
    expect(corners(shore.filter(edge))).toEqual(corners(river.filter(edge)));
    expect(shore.length).toBeLessThan(river.length);
  });

  it('is quick with a very long line', () => {
    const start = performance.now();
    calm(drawn(oval(0, 0, 900, 700), 2.8, 2));
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('the road along the water', () => {
  const lake = [{ points: box(-80, -50, 160, 100) }];
  const roads = waterfront(calmShores(lake, rules), front);
  const ends = (r: RoadSegment) => [{ x: r.x1, z: r.z1 }, { x: r.x2, z: r.z2 }];

  it('goes all the way around, on the land side', () => {
    roads.forEach((r, i) => {
      const next = roads[(i + 1) % roads.length];
      expect([r.x2, r.z2]).toEqual([next.x1, next.z1]);
      expect(r.width).toBe(6);
      for (const p of ends(r)) expect(pointInWater(lake, p.x, p.z)).toBe(false);
    });
  });

  it('runs straight along a straight bank, 7 from the water', () => {
    const longest = [...roads].sort((p, q) => distance(...ends(q) as [Point, Point]) - distance(...ends(p) as [Point, Point]))[0];
    expect(Math.abs(longest.x2 - longest.x1)).toBeGreaterThan(110);
    expect(Math.abs(longest.z1)).toBeCloseTo(57, 1);
    expect(longest.z2).toBeCloseTo(longest.z1, 5);
  });

  it('rounds its bends, in pieces long enough to look like one curve', () => {
    const turn = (q: RoadSegment) => Math.atan2(q.z2 - q.z1, q.x2 - q.x1);
    // A square corner in two pieces.
    expect(roads).toHaveLength(12);
    const around = waterfront(calmShores([{ points: drawn(oval(0, 0, 90, 60), 3, 3) }], rules), front);
    for (const [all, most] of [[roads, 54], [around, 30]] as const) for (const [i, r] of all.entries()) {
      expect(Math.cos(turn(all[(i + 1) % all.length]) - turn(r))).toBeGreaterThan(Math.cos(most * Math.PI / 180));
      expect(distance(...ends(r) as [Point, Point])).toBeGreaterThan(1.5);
    }
  });

  it('keeps room for its sidewalk in every bend', () => {
    const banks = lake[0].points.map((p, i, all) => segment(p, all[(i + 1) % 4], 0));
    for (const r of roads) for (const t of [0, .25, .5, .75, 1]) {
      const p = { x: r.x1 + (r.x2 - r.x1) * t, z: r.z1 + (r.z2 - r.z1) * t };
      expect(Math.min(...banks.map(b => gap(p, b)))).toBeGreaterThan(3 + 1.5);
    }
  });

  it('leaves out a pond too small for one', () => {
    const pond = (size: number) => waterfront([box(0, 0, size, size)], front);
    expect(pond(24)).toEqual([]);
    expect(pond(25).length).toBeGreaterThan(4);
    // Beside a lake, only the pond goes without.
    expect(waterfront([...calmShores(lake, rules), box(200, 0, 24, 24)], front)).toEqual(roads);
  });

  it('goes around an island on the island', () => {
    const shores = joinShores([box(-150, -150, 300, 300), box(-60, -60, 120, 120).reverse()], 1600);
    const inner = waterfront(shores, front).filter(r => ends(r).every(p => Math.max(Math.abs(p.x), Math.abs(p.z)) < 100));
    expect(inner.length).toBeGreaterThan(4);
    for (const r of inner) for (const p of ends(r)) expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBeLessThan(54);
  });

  it('never doubles back in a bay too tight for it', () => {
    // A bay 8 wide: the road would cross itself in there.
    const bay = [...box(-80, -50, 160, 100).slice(0, 2), { x: 80, z: -4 }, { x: 60, z: -4 }, { x: 60, z: 4 }, { x: 80, z: 4 }, { x: 80, z: 50 }, { x: -80, z: 50 }];
    const loop = joinShores([bay], 1600), along = waterfront(loop, { ...front, radius: 0 });
    const shore = loop[0];
    for (const r of along) {
      const mid = { x: (r.x1 + r.x2) / 2, z: (r.z1 + r.z2) / 2 };
      const near = shore.map((p, i) => ({ p, q: shore[(i + 1) % shore.length] })).sort((a, b) => gap(mid, segment(a.p, a.q, 0)) - gap(mid, segment(b.p, b.q, 0)));
      expect(near.some(({ p, q }) => (q.x - p.x) * (r.x2 - r.x1) + (q.z - p.z) * (r.z2 - r.z1) > 0)).toBe(true);
    }
    expect(along.length).toBeLessThan(shore.length);
  });
});

describe('a street that runs up to a bank', () => {
  // Water from x = 0 on, and the road along it 7 back.
  const off = ({ x }: Point) => Math.abs(x), along = [road(-7, -100, -7, 0, 6), road(-7, 0, -7, 100, 6)];
  const meet = (r: RoadSegment, bank = along, offBank = off) => meetBank([r], bank, offBank);

  it('ends where it crosses the road along it, as straight as it was laid', () => {
    expect(meet(road(-200, 20, 0, 20))).toEqual([road(-200, 20, -7, 20)]);
    const [back] = meet(road(0, 20, -200, 20));
    expect(back.x1).toBeCloseTo(-7, 9);
    expect([back.z1, back.x2, back.z2, back.width]).toEqual([20, -200, 20, 5]);
    const [slant, ...rest] = meet(road(-200, -30, 0, 30));
    expect(rest).toEqual([]);
    expect([slant.x1, slant.z1, slant.x2]).toEqual([-200, -30, -7]);
    expect((slant.z2 + 30) / 193).toBeCloseTo(60 / 200, 6);
  });

  it('is cut at both ends where it runs from bank to bank', () => {
    const banks = [...along, road(-193, -100, -193, 100, 6)];
    expect(meet(road(-200, 20, 0, 20), banks, ({ x }) => Math.min(Math.abs(x), Math.abs(x + 200)))).toEqual([road(-193, 20, -7, 20)]);
  });

  it('goes when it lies between that road and the water', () => {
    // From the road along the bank to the bank, and from one spot on the bank to another.
    expect(meet(road(-7, 0, 0, 60))).toEqual([]);
    expect(meet(road(0, -40, -5, 40), along, ({ x }) => (x < -4.9 ? 0 : -x))).toEqual([]);
  });

  it('is the very same street when it ends anywhere else', () => {
    for (const r of [road(-200, 20, -30, 20), road(-200, 20, -3, 20), road(-60, -80, -60, 80)]) expect(meet(r)[0]).toBe(r);
    const wet = road(-200, 20, 0, 20);
    expect(meetBank([wet], [], off)[0]).toBe(wet);
  });

  it('meets that road where it stops at the edge of the map', () => {
    // The end of one lies on the other, a hair off.
    expect(meet(road(-200, 100.01, 0, 100.01))[0].x2).toBeCloseTo(-7, 1);
    expect(meet(road(-200, 100.2, 0, 100.2))[0].x2).not.toBeCloseTo(-7, 1);
  });

  it('is not cut by the road along other water it has crossed on the way', () => {
    // There is a gap in the road along this bank, right where the street comes out.
    const far = [road(-150, -100, -150, 100, 6), road(-7, -100, -7, 10, 6)], wet = road(-200, 20, 0, 20);
    expect(meet(wet, far)[0]).toBe(wet);
    expect(meet(wet, [])[0]).toBe(wet);
  });
});

describe('streets beside water that stays as it was drawn', () => {
  const pond: Polygon[] = [{ points: box(0, 0, 40, 40) }];

  it('lose the stretch that would have its sidewalk over the bank', () => {
    // 2.5 of road and 1.5 of sidewalk: 4 on each side.
    expect(clearBanks([road(-50, -3, 90, -3)], pond, 1.5).map(r => [Math.round(r.x1 * 100) / 100, Math.round(r.x2 * 100) / 100]))
      .toEqual([[-50, -2.65], [42.65, 90]]);
  });

  it('are the very same streets when they stay clear of it', () => {
    const roads = [road(-50, -4.01, 90, -4.01), road(-50, -30, 90, -30), road(-30, 20, -4.01, 20)];
    const kept = clearBanks(roads, pond, 1.5);
    kept.forEach((r, i) => expect(r).toBe(roads[i]));
    expect(kept).toHaveLength(3);
  });

  it('stop short of a bank they run up to', () => {
    const [stub, ...rest] = clearBanks([road(-50, 20, -1, 20)], pond, 1.5);
    expect(rest).toEqual([]);
    expect(stub.x1).toBe(-50);
    expect(stub.x2).toBeCloseTo(-4, 2);
  });

  it('go by their own width', () => {
    expect(clearBanks([road(-50, -4, 90, -4, 4)], pond, 1.5)).toHaveLength(1);
    expect(clearBanks([road(-50, -4, 90, -4, 7)], pond, 1.5)).toHaveLength(2);
  });
});

function city(water: GenerateCityOptions['water'], seed: number, w: number, h: number, points: Point[][] = [], options: Partial<GenerateCityOptions> = {}) {
  return generateCity({ min: { x: -w / 2, z: -h / 2 }, max: { x: w / 2, z: h / 2 } },
    { layout: 'METROPOLIS', sectionType: 'MIXED', water, overpassDensity: 'normal', ...options },
    { locations: [], roads: [], waterBodies: points.map((p, id) => ({ id, points_json: JSON.stringify(p) })) }, seededRng(seed));
}

describe('a METROPOLIS city around water the GM drew', () => {
  const shapes: [string, Point[][]][] = [
    ['a lake', [drawn(oval(10, -20, 90, 60), 3, 3)]],
    ['a lake drawn the other way around', [drawn(oval(10, -20, 90, 60), 3, 3).reverse()]],
    ['a line that crosses itself', [drawn(eight(120, 60), 4, 2)]],
    ['two ponds that overlap', [drawn(oval(-40, 0, 60, 45), 3, 2), drawn(oval(40, 15, 60, 45), 3, 2, 8)]],
    ['a river across the map', [[...drawn(t => ({ x: -290 + 580 * t, z: 40 * Math.sin(5 * t) - 18 }), 4, 3), ...drawn(t => ({ x: 290 - 580 * t, z: 40 * Math.sin(5 * (1 - t)) + 18 }), 4, 3, 9)]]],
    ['two small ponds', [drawn(oval(-60, -50, 9, 7), 3, 1), drawn(oval(70, 60, 13, 10), 3, 1, 8)]],
    ['a lake half outside the map', [drawn(oval(250, 60, 90, 70), 3, 3)]],
    ['water all the way around the middle', [[...drawn(oval(0, 0, 150, 130), 4, 2), ...drawn(oval(0, 0, 90, 75), 4, 2).reverse()]]],
  ];

  it.each(shapes)('%s: keeps every street and sidewalk off it, and every street leads somewhere', (_, water) => {
    const { roads, buildings, overpasses, waterBodies } = city('NONE', 731, 520, 480, water);
    const wet = water.map(points => ({ points }));
    expect(waterBodies).toEqual([]);
    expect(roads.length).toBeGreaterThan(40);
    expect(buildings.length).toBeGreaterThan(40);
    const feet = overpasses.flatMap(o => [o.points[0], o.points[o.points.length - 1]]);
    let over = 0;
    for (const { points } of joinStreets(roads, feet).walks) points.forEach((a, i) => {
      const b = points[(i + 1) % points.length], count = Math.ceil(distance(a, b));
      for (let k = 0; k < count; k++) {
        const p = { x: a.x + (b.x - a.x) * k / count, z: a.z + (b.z - a.z) * k / count };
        // The corner right at the foot of a bridge goes with the bridge. The widest is 9, with a sidewalk of 1.5 on each side.
        if (pointInWater(wet, p.x, p.z) && feet.every(f => distance(f, p) > 7.5)) over++;
      }
    });
    expect(over).toBe(0);
    // A dock has its quay and its ship there.
    expect(buildings.filter(b => !b.temp_block_id?.startsWith('gen_waterside_') && pointInWater(wet, b.x, b.z))).toEqual([]);
    const { edges } = streetGraph(roads), loose = [...new Set(edges.flatMap(e => [e.a, e.b]))].filter(p => p.arms.length === 1 &&
      feet.every(f => distance(f, p) > .05) && edges.every(e => p.arms.includes(e.id) || gap(p, segment(e.a, e.b, 0)) > .5));
    expect(loose.map(({ x, z }) => [x, z])).toEqual([]);
  });

  it('joins no street to the next one over a bank', () => {
    // Two sidewalks that all but touched, with the edge of a pond between them.
    const { roads } = city('NONE', 12, 520, 480, shapes[5][1]), bank = shapes[5][1].map(points => ({ points }));
    for (const { points } of joinStreets(roads, []).walks) expect(points.filter(p => pointInWater(bank, p.x, p.z))).toEqual([]);
  });

  it('lays no road through the water next to it', () => {
    // 6 of land between two lakes, where each road would run 7 from its own.
    const lakes = [{ points: box(-100, -50, 97, 100) }, { points: box(3, -50, 97, 100) }];
    const { water, waterfront: along = [] } = metropolisWater(lakes, [], { min: { x: -200, z: -200 }, max: { x: 200, z: 200 } });
    expect(along.length).toBeGreaterThan(4);
    for (const r of along) for (let t = .02; t < 1; t += .02) expect(pointInWater(water, r.x1 + (r.x2 - r.x1) * t, r.z1 + (r.z2 - r.z1) * t)).toBe(false);
  });

  it('has a road along the bank, in long straight runs', () => {
    const lake = shapes[0][1], { waterfront: along = [] } = metropolisWater([{ points: lake[0] }], [], { min: { x: -260, z: -240 }, max: { x: 260, z: 240 } });
    const { roads } = city('NONE', 731, 520, 480, lake), total = along.reduce((sum, r) => sum + Math.hypot(r.x2 - r.x1, r.z2 - r.z1), 0);
    // Around an oval of 90 by 60, where the drawn line has a point every 3.
    expect(total).toBeGreaterThan(480);
    expect(total / along.length).toBeGreaterThan(9);
    expect(Math.max(...along.map(r => Math.hypot(r.x2 - r.x1, r.z2 - r.z1)))).toBeGreaterThan(25);
    expect(roads.filter(r => r.width === 6).length).toBeGreaterThan(8);
  });

  it.each([['RIVER', 3014551171], ['LAKE', 5], ['COAST', 731]] as const)('keeps the streets of a %s city straight, all the way to the water', (kind, seed) => {
    const { roads, alleys = [] } = city(kind, seed, 642.39, 671.23);
    let all = 0, leaning = 0;
    // The boulevard may cross at a slant, and the roads along the water follow it.
    for (const r of roads) if (r.width !== 6 && r.width !== 9) {
      const [lean, run] = [Math.abs(r.x2 - r.x1), Math.abs(r.z2 - r.z1)].sort((a, b) => a - b);
      all += run;
      if (lean > .3 && lean < .3 * run) leaning += run;
    }
    // It was half of the river city.
    expect(leaning / all).toBeLessThan(.1);
    expect(alleys.length).toBeGreaterThan(0);
  });

  it('builds on an island that is big enough', () => {
    const { roads, buildings } = city('NONE', 731, 520, 480, shapes[7][1]);
    const on = (x: number, z: number) => Math.hypot(x / 90, z / 75) < .8;
    // They run up to the road along its bank, so one of their ends may be out there.
    expect(roads.filter(r => on(r.x1, r.z1) || on(r.x2, r.z2)).length).toBeGreaterThanOrEqual(4);
    expect(buildings.filter(b => on(b.x, b.z)).length).toBeGreaterThanOrEqual(4);
  });

  it('takes no notice of water far from the city', () => {
    const near = city('NONE', 5, 400, 400), far = city('NONE', 5, 400, 400, [drawn(oval(900, 900, 60, 60), 3, 2)]);
    expect(far.roads).toEqual(near.roads);
    expect(far.buildings).toEqual(near.buildings);
  });

  it('joins drawn water to the water that comes with the city', () => {
    const bounds = { min: { x: -260, z: -240 }, max: { x: 260, z: 240 } }, lake = generateWater('LAKE', bounds, seededRng(9));
    const [a] = lake[0].points, pond = drawn(oval(a.x, a.z, 40, 40), 3, 2), inner = { x: a.x * .9, z: a.z * .9 };
    const { water, firm, generated } = metropolisWater([{ points: pond }], lake, bounds);
    expect([water.length, firm.length, generated.length]).toEqual([1, 1, 1]);
    // Only the city's own water may give way to a street.
    for (const part of [water, firm, generated]) expect(pointInWater(part, inner.x, inner.z)).toBe(true);
    expect(pointInWater(generated, a.x * 1.2, a.z * 1.2)).toBe(false);
    expect(pointInWater(firm, a.x * 1.2, a.z * 1.2)).toBe(true);
    const across = lake[0].points.reduce((p, q) => distance(q, a) > distance(p, a) ? q : p), other = { x: across.x * .9 + a.x * .1, z: across.z * .9 + a.z * .1 };
    expect(pointInWater(generated, other.x, other.z)).toBe(true);
    expect(pointInWater(firm, other.x, other.z)).toBe(false);
    expect(signed(water[0].points)).toBeLessThan(signed(firm[0].points) + signed(generated[0].points));
  });
});

describe('the water that comes with a METROPOLIS city', () => {
  it.each([['LAKE', 2349039984], ['COAST', 3058693638], ['RIVER', 3014551171]] as const)('is the seed\'s own %s on a calmer line', (kind, seed) => {
    const bounds = { min: { x: -300, z: -300 }, max: { x: 300, z: 300 } }, raw = generateWater(kind, bounds, seededRng(seed));
    const [calm, ...rest] = metropolisWater([], raw, bounds).generated;
    expect(rest).toEqual([]);
    expect(calm.points.length).toBeLessThan(raw[0].points.length);
    const grown = signed(calm.points) / Math.abs(signed(raw[0].points));
    expect(grown).toBeGreaterThanOrEqual(1);
    expect(grown).toBeLessThan(1.12);
  });
});
