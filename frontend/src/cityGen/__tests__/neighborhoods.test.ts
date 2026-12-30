import { describe, expect, it } from 'vitest';
import { pointToSegmentDist } from '../../utils/overpassHelpers';
import { seededRng } from '../rng';
import type { RoadSegment } from '../types';
import { pointInPolygon } from '../water';
import { generateWater, type WaterType } from '../waterGen';
import { dividingWater, planNeighborhoods, type Neighborhood, type NeighborhoodAmount } from '../v2/neighborhoods/plan';
import { beside, cutRing, distance, gridAngle, gridsApart, heading, lineAlong, middleOf, sidesOf, size, turn, type Side } from '../v2/neighborhoods/shapes';

const widths = { main: 9, between: 7, edge: 5 };
const box = (w: number, d: number, x = 0, z = 0) => ({ min: { x: x - w / 2, z: z - d / 2 }, max: { x: x + w / 2, z: z + d / 2 } });
const plan = (w: number, d: number, seed: number, amount: NeighborhoodAmount = 'normal', kind: WaterType = 'NONE', bounds = box(w, d)) => {
  const water = generateWater(kind, bounds, seededRng(seed));
  return { water, ...planNeighborhoods({ bounds, water, river: kind === 'RIVER' ? water[0] : undefined, amount, widths, seed }) };
};
const seeds = Array.from({ length: 40 }, (_, i) => 90001 * i + 7);
const of = (streets: RoadSegment[], width: number) => streets.filter(r => r.width === width);
const long = (r: RoadSegment) => Math.hypot(r.x2 - r.x1, r.z2 - r.z1);
const degrees = (angle: number) => angle * 180 / Math.PI;
/** How much of a side two of them share. */
const shared = (a: Neighborhood, b: Neighborhood) => sidesOf(a.sides).reduce((sum, p) => sum + sidesOf(b.sides).reduce((most, q) => {
  const l = distance(p.from, p.to), line = { at: p.from, along: { x: (p.to.x - p.from.x) / l, z: (p.to.z - p.from.z) / l } };
  if (Math.abs(beside(line, q.from)) > .01 || Math.abs(beside(line, q.to)) > .01) return most;
  const [from, to] = [q.from, q.to].map(o => (o.x - p.from.x) * line.along.x + (o.z - p.from.z) * line.along.z).sort((m, n) => m - n);
  return Math.max(most, Math.min(l, to) - Math.max(0, from));
}, 0), 0);
const pairs = (all: Neighborhood[]) => all.flatMap((a, i) => all.slice(i + 1).filter(b => shared(a, b) > 2).map(b => [a, b] as const));

describe('neighborhood shapes', () => {
  const ring: Side[] = [{ x: 0, z: 0, width: 5 }, { x: 100, z: 0, width: 5 }, { x: 100, z: 60, width: 5 }, { x: 0, z: 60, width: 5 }];

  it('turns the way a part on the map does and reads the same angle back', () => {
    const p = turn({ x: 10, z: 0 }, Math.PI / 6);
    expect(p.x).toBeCloseTo(8.66, 2);
    expect(p.z).toBeCloseTo(-5, 5);
    expect(heading({ x: 0, z: 0 }, p)).toBeCloseTo(Math.PI / 6, 6);
  });

  it('takes a quarter turn for the same grid', () => {
    expect(gridAngle(Math.PI / 2 + .2)).toBeCloseTo(.2, 6);
    expect(gridsApart(.7, -.7)).toBeCloseTo(Math.PI / 2 - 1.4, 6);
    expect(gridsApart(.1, Math.PI + .1)).toBeCloseTo(0, 6);
  });

  it('cuts a ring in two that share the new side and keep their old ones', () => {
    const cut = cutRing(ring, { at: { x: 40, z: 0 }, along: { x: 0, z: 1 } }, { width: 7, seam: 3 })!;
    expect(cut.parts.map(size).sort((a, b) => a - b)).toEqual([2400, 3600]);
    expect(cut.ends.map(p => p.x)).toEqual([40, 40]);
    for (const part of cut.parts) {
      expect(part).toHaveLength(4);
      const fresh = sidesOf(part).filter(({ from }) => from.seam === 3);
      expect(fresh).toHaveLength(1);
      expect(fresh[0].from.width).toBe(7);
      expect([fresh[0].from.x, fresh[0].to.x]).toEqual([40, 40]);
      expect(sidesOf(part).filter(({ from }) => from.seam === undefined).every(({ from, to }) => from.width === 5 && !(from.x === 40 && to.x === 40))).toBe(true);
    }
    expect(cutRing(ring, { at: { x: 140, z: 0 }, along: { x: 0, z: 1 } }, { width: 7, seam: 3 })).toBeUndefined();
  });

  it('finds the middle and the way a row of points runs, wherever they are', () => {
    expect(middleOf(ring.map(p => ({ x: p.x + 500, z: p.z - 300 })))).toEqual({ x: 550, z: -270 });
    const { at, along } = lineAlong([{ x: 500, z: 0 }, { x: 510, z: 10 }, { x: 520, z: 20 }]);
    expect(at).toEqual({ x: 510, z: 10 });
    expect(Math.abs(along.x)).toBeCloseTo(Math.SQRT1_2, 6);
    expect(along.x).toBeCloseTo(along.z, 6);
  });
});

describe('neighborhoods', () => {
  it('gives the same plan for a seed and another for the next', () => {
    expect(plan(640, 520, 12)).toEqual(plan(640, 520, 12));
    expect(plan(640, 520, 12).streets).not.toEqual(plan(640, 520, 13).streets);
  });

  it.each(['NONE', 'RIVER', 'LAKE', 'COAST'] as const)('covers the city once, with room in each, water %s', kind => {
    for (const seed of seeds) for (const [w, d] of [[640, 520], [350, 900]]) {
      const { neighborhoods } = plan(w, d, seed, 'normal', kind);
      expect(neighborhoods.reduce((sum, n) => sum + size(n.sides), 0)).toBeCloseTo(w * d, 3);
      for (const { sides, angle } of neighborhoods) {
        expect(Math.abs(angle)).toBeLessThanOrEqual(Math.PI / 4);
        sides.forEach((corner, i) => {
          const before = sides[(i || sides.length) - 1], after = sides[(i + 1) % sides.length];
          expect(distance(corner, after)).toBeGreaterThan(70);
          const u = { x: before.x - corner.x, z: before.z - corner.z }, v = { x: after.x - corner.x, z: after.z - corner.z };
          expect(degrees(Math.acos((u.x * v.x + u.z * v.z) / Math.hypot(u.x, u.z) / Math.hypot(v.x, v.z)))).toBeGreaterThan(50);
        });
      }
    }
  });

  it('has more of them the more are asked for, and none much larger than the rest', () => {
    for (const seed of seeds) {
      const [few, normal, many] = (['few', 'normal', 'many'] as const).map(amount => plan(1000, 1000, seed, amount).neighborhoods);
      expect(few.length).toBeLessThan(normal.length);
      expect(normal.length).toBeLessThan(many.length);
      expect(few.length).toBeGreaterThanOrEqual(6);
      expect(normal.length).toBeGreaterThanOrEqual(14);
      for (const { sides } of normal) expect(size(sides)).toBeLessThan(54000 * 2);
    }
  });

  it('puts a wide street wherever two meet and a street around the city', () => {
    for (const seed of seeds) {
      const { neighborhoods, streets } = plan(640, 520, seed);
      const on = (r: RoadSegment, p: { x: number; z: number }) => Math.abs(beside({ at: { x: r.x1, z: r.z1 }, along: { x: (r.x2 - r.x1) / long(r), z: (r.z2 - r.z1) / long(r) } }, p)) < .01;
      for (const { sides } of neighborhoods) for (const { from, to } of sidesOf(sides)) {
        expect(streets.some(r => r.width === from.width && on(r, from) && on(r, to))).toBe(true);
        expect(from.width === 5).toBe(from.seam === undefined);
      }
      expect(of(streets, 9)).toHaveLength(1);
      expect(of(streets, 9)[0]).toBe(streets[0]);
      expect(of(streets, 7)).toHaveLength(neighborhoods.length - 2);
      expect(of(streets, 5).map(long)).toEqual([640, 520, 640, 520]);
    }
  });

  it('leans its main street 10 to 20 degrees, both ways', () => {
    const leans = seeds.map(seed => { const [main] = plan(640, 520, seed).streets; return degrees(gridAngle(heading({ x: main.x1, z: main.z1 }, { x: main.x2, z: main.z2 }))); });
    for (const lean of leans) { expect(Math.abs(lean)).toBeGreaterThan(9.9); expect(Math.abs(lean)).toBeLessThan(20.1); }
    expect(leans.some(lean => lean > 0) && leans.some(lean => lean < 0)).toBe(true);
  });

  it('never gives neighbors on dry land the same direction, and lines each up with a side of its own where it can', () => {
    let own = 0, all = 0;
    for (const seed of seeds) for (const amount of ['few', 'normal', 'many'] as const) {
      const { neighborhoods } = plan(640, 520, seed, amount);
      for (const [a, b] of pairs(neighborhoods)) expect(gridsApart(a.angle, b.angle)).toBeGreaterThanOrEqual(.1);
      for (const { sides, angle, anchor } of neighborhoods) {
        all++;
        if (anchor === undefined) continue;
        own++;
        const { from, to } = sidesOf(sides)[anchor];
        expect(from.width).toBeGreaterThan(0);
        expect(gridsApart(heading(from, to), angle)).toBeCloseTo(0, 6);
      }
    }
    expect(own / all).toBeGreaterThan(.8);
  });

  it('divides a city at its river and crosses it with the main street, nearly square', () => {
    for (const seed of seeds) for (const [w, d] of [[640, 520], [300, 300], [900, 350]]) {
      const { neighborhoods, streets, water } = plan(w, d, seed, 'normal', 'RIVER');
      const main = of(streets, 9), dry = neighborhoods.flatMap(({ sides }) => sidesOf(sides)).filter(({ from }) => !from.width);
      expect(dry.length).toBeGreaterThanOrEqual(4);
      // One straight street from edge to edge.
      expect(main).toHaveLength(1);
      for (const p of [{ x: main[0].x1, z: main[0].z1 }, { x: main[0].x2, z: main[0].z2 }]) expect(Math.min(w / 2 - Math.abs(p.x), d / 2 - Math.abs(p.z))).toBeCloseTo(0, 6);
      expect(streets.every(r => r.width! > 0)).toBe(true);
      const course = lineAlong(water[0].points).along, cross = heading({ x: main[0].x1, z: main[0].z1 }, { x: main[0].x2, z: main[0].z2 });
      expect(degrees(gridsApart(cross, heading({ x: 0, z: 0 }, course)))).toBeLessThan(20.1);
    }
  });

  it('gives each neighborhood by a river its own bank, and ends the wide streets there', () => {
    let landed = 0;
    for (const seed of seeds) {
      const { neighborhoods, streets, landings, water: [river] } = plan(640, 520, seed, 'many', 'RIVER');
      const lands = neighborhoods.flatMap(({ bank }) => bank ? [bank.land] : []);
      expect(new Set(lands).size).toBe(2);
      for (const { sides, bank } of neighborhoods) {
        expect(!!bank).toBe(sides.some(s => !s.width));
        if (!bank) continue;
        // Its land is on the side it is on, and none of it is across the river.
        const off = (p: { x: number; z: number }) => Math.min(...river.points.map(r => distance(p, r))), middle = middleOf(sides);
        const corner = [...sides].sort((p, q) => off(q) - off(p))[0], inland = [corner.x * .99 + middle.x * .01, corner.z * .99 + middle.z * .01] as const;
        expect(pointInPolygon(bank.land, ...inland)).toBe(true);
        expect(pointInPolygon(lands.find(land => land !== bank.land)!, ...inland)).toBe(false);
        expect(bank.sides).toHaveLength(sides.length);
        expect(size(bank.sides)).toBeGreaterThan(size(sides));
      }
      // Each comes to the bank of the river or to another street, however far the water winds.
      const bank = sidesOf(river.points).map(({ from, to }) => ({ x1: from.x, z1: from.z, x2: to.x, z2: to.z, width: 0 }));
      for (const r of of(streets, 7)) for (const p of [{ x: r.x1, z: r.z1 }, { x: r.x2, z: r.z2 }])
        expect(Math.min(...[...bank, ...streets.filter(o => o !== r)].map(o => pointToSegmentDist(p.x, p.z, o.x1, o.z1, o.x2, o.z2)))).toBeLessThan(.1);
      for (const r of of(streets, 7).filter(r => landings.some(l => distance(l, { x: r.x2, z: r.z2 }) < .1))) for (const t of [.02, .25, .5, .75, .98]) expect(pointInPolygon(river, r.x1 + (r.x2 - r.x1) * t, r.z1 + (r.z2 - r.z1) * t)).toBe(false);
      const [main] = streets, at = (p: { x: number; z: number }) => Math.abs(beside({ at: { x: main.x1, z: main.z1 }, along: { x: (main.x2 - main.x1) / long(main), z: (main.z2 - main.z1) / long(main) } }, p));
      expect(landings.filter(p => at(p) < .01).length).toBeGreaterThanOrEqual(2);
      landed += landings.length - 2;
    }
    expect(landed).toBeGreaterThan(seeds.length);
  });

  it('puts the main street where it gets its bridge, and somewhere all the same when it gets none', () => {
    for (const seed of seeds) {
      const bounds = box(640, 520), water = generateWater('RIVER', bounds, seededRng(seed)), input = { bounds, water, river: water[0], amount: 'normal' as const, widths, seed };
      const asked: RoadSegment[] = [], [first] = planNeighborhoods({ ...input, bridged: main => { asked.push(main); return asked.length === 5; } }).streets;
      expect(asked).toHaveLength(5);
      expect(first).toEqual(asked[4]);
      expect(planNeighborhoods({ ...input, bridged: () => false }).streets[0]).toEqual(planNeighborhoods(input).streets[0]);
    }
  });

  it('knows a river that divides the city from a coast and a lake', () => {
    for (const seed of seeds.slice(0, 10)) {
      const bounds = box(640, 520), of = (kind: WaterType) => generateWater(kind, bounds, seededRng(seed));
      const [river] = of('RIVER'), [coast] = of('COAST'), [lake] = of('LAKE');
      expect(dividingWater(bounds, [coast, lake, river])).toBe(river);
      expect(dividingWater(bounds, [coast, lake])).toBeUndefined();
    }
  });

  it('crosses a winding river where the street meets its banks most squarely', () => {
    // Steep in the middle and level at both ends, where a street leaning the other way would meet it square.
    const bank = (z: number) => [[-320, -60], [-120, -60], [120, 60], [320, 60]].map(([x, at]) => ({ x, z: at + z }));
    const river = { points: [...bank(-25), ...bank(25).reverse()] };
    const slants = seeds.map(seed => {
      const [main] = planNeighborhoods({ bounds: box(640, 520), water: [river], river, amount: 'normal', widths, seed }).streets;
      const along = { x: (main.x2 - main.x1) / long(main), z: (main.z2 - main.z1) / long(main) }, line = { at: { x: main.x1, z: main.z1 }, along };
      const met = sidesOf(river.points).filter(({ from, to }) => beside(line, from) > 0 !== beside(line, to) > 0);
      return met.reduce((sum, { from, to }) => sum + Math.abs((to.x - from.x) * along.x + (to.z - from.z) * along.z) / distance(from, to), 0);
    });
    expect(Math.max(...slants)).toBeLessThan(.2);
  });

  it('never lines streets up with the middle of a river', () => {
    for (const seed of seeds) {
      const { water } = plan(900, 350, seed, 'few', 'RIVER');
      const { neighborhoods } = planNeighborhoods({ bounds: box(900, 350), water: [], river: water[0], amount: 'few', widths, seed });
      for (const { sides, anchor } of neighborhoods) if (anchor !== undefined) expect(sides[anchor].width).toBeGreaterThan(0);
    }
  });

  it('runs streets along the water, and never takes the edge of the map for a bank', () => {
    const slope = .1, shore = (x: number) => 150 + slope * x;
    for (const flip of [1, -1]) {
      const points = [{ x: -320, z: shore(-320) }, { x: 320, z: shore(320) }, { x: 320, z: 600 }, { x: -320, z: 600 }].map(p => ({ x: p.x * flip, z: p.z * flip }));
      for (const seed of seeds) {
        const { neighborhoods } = planNeighborhoods({ bounds: box(640, 520), water: [{ points }], amount: 'normal', widths, seed });
        const wet = neighborhoods.filter(({ sides }) => {
          // The part of the shore between where it enters and leaves this one.
          const cut = cutRing(sides, { at: { x: 0, z: 150 * flip }, along: { x: Math.cos(Math.atan(slope)), z: Math.sin(Math.atan(slope)) } }, { width: 0, seam: -1 });
          return cut && distance(...cut.ends) > 110;
        });
        expect(wet.length).toBeGreaterThan(1);
        for (const { angle } of wet) expect(angle).toBeCloseTo(-Math.atan(slope), 2);
      }
    }
  });

  it('is the same city wherever it stands, and whichever corner comes first', () => {
    const here = plan(640, 520, 5), there = plan(640, 520, 5, 'normal', 'NONE', box(640, 520, 3000, -800));
    expect(there.neighborhoods.map(n => n.angle.toFixed(6))).toEqual(here.neighborhoods.map(n => n.angle.toFixed(6)));
    expect(there.streets.map(r => [r.x1 - 3000, r.z1 + 800].map(v => v.toFixed(4)))).toEqual(here.streets.map(r => [r.x1, r.z1].map(v => v.toFixed(4))));
    const { min, max } = box(640, 520);
    expect(plan(640, 520, 5, 'normal', 'NONE', { min: max, max: min })).toEqual(here);
  });

  it('leaves a small area whole, straight, with only the street around it, and an empty one empty', () => {
    for (const seed of seeds) {
      const { neighborhoods, streets } = plan(150, 150, seed);
      expect(neighborhoods.map(n => n.angle)).toEqual([0]);
      expect(streets.map(r => r.width)).toEqual([5, 5, 5, 5]);
    }
    expect(plan(0, 300, 1)).toMatchObject({ neighborhoods: [], streets: [] });
  });
});
