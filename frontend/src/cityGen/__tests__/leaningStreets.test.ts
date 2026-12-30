import { describe, expect, it } from 'vitest';
import { pointToSegmentDist } from '../../utils/overpassHelpers';
import { generateCity, seededRng, type GenerateCityOptions, type GenerateCityResult } from '../index';
import { metropolisNeighborhoods } from '../metropolis';
import type { RoadSegment } from '../types';
import { pointInPolygon, segmentCrossing, submergedSpans, type Polygon } from '../water';
import { generateWater, type WaterType } from '../waterGen';
import { planNeighborhoods, type NeighborhoodAmount } from '../v2/neighborhoods/plan';
import { distance, gridsApart, heading, middleOf, sidesOf } from '../v2/neighborhoods/shapes';
import { neighborhoodStreets } from '../v2/neighborhoods/streets';
import { finishLocalEnds, meetBends } from '../v2/roads/junctions';

const streetsIn = (input: Parameters<typeof neighborhoodStreets>[0]) => { const { roads: local, cells } = neighborhoodStreets(input); return { local, cells }; };
const box = (w: number, d: number) => ({ min: { x: -w / 2, z: -d / 2 }, max: { x: w / 2, z: d / 2 } });
const ends = (r: RoadSegment) => [{ x: r.x1, z: r.z1 }, { x: r.x2, z: r.z2 }];
const gap = (p: { x: number; z: number }, r: RoadSegment) => pointToSegmentDist(p.x, p.z, r.x1, r.z1, r.x2, r.z2);
const long = (r: RoadSegment) => distance(...ends(r) as [{ x: number; z: number }, { x: number; z: number }]);
const seeds = Array.from({ length: 25 }, (_, i) => 977 * i + 11);

function lay(seed: number, kind: WaterType = 'NONE', amount: NeighborhoodAmount = 'normal', [w, d] = [640, 520]) {
  const bounds = box(w, d), water = generateWater(kind, bounds, seededRng(seed));
  const plan = planNeighborhoods({ bounds, water, river: kind === 'RIVER' ? water[0] : undefined, amount, seed, widths: { main: 9, between: 7, edge: 5 } });
  return { ...plan, water, ...streetsIn({ bounds, ...plan, seed, widths: { row: 5, column: 4 }, blocks: { central: { w: 82, d: 88 }, outer: { w: 61, d: 64 } } }) };
}

describe('the streets inside neighborhoods', () => {
  it('run the way their neighborhood does, but for a last stretch that meets a street across', () => {
    let straight = 0, all = 0;
    for (const seed of seeds) {
      const { neighborhoods, local } = lay(seed);
      for (const r of local) {
        const [a, b] = ends(r), own = neighborhoods.filter(({ sides }) => pointInPolygon({ points: sides }, (a.x + b.x) / 2, (a.z + b.z) / 2));
        expect(own).toHaveLength(1);
        const off = gridsApart(heading(a, b), own[0].angle);
        all++;
        if (off < 1e-6) straight++;
        else expect(Math.sin(off) * long(r)).toBeLessThan(15);
      }
      expect(new Set(local.map(r => r.width))).toEqual(new Set([4, 5]));
    }
    expect(straight / all).toBeGreaterThan(.85);
    expect(straight).toBeLessThan(all);
  });

  it('keep their distance along a wide street, and meet right across from each other or not at all', () => {
    let met = 0;
    // In the last two, joining the nearest one across would bring two on the same side too near each other.
    const cities = [...seeds.map(seed => lay(seed)), lay(118228, 'NONE', 'few'), lay(315582, 'NONE', 'many')];
    for (const { neighborhoods, streets, local } of cities) {
      for (const wide of streets.filter(r => r.width! > 5)) {
        const mouths = local.flatMap(r => { const [a, b] = ends(r); return [[a, b], [b, a]].filter(([p, q]) => gap(p, wide) < .05 && gap(q, wide) > 1).map(([p, q]) => ({ p, own: neighborhoods.findIndex(({ sides }) => pointInPolygon({ points: sides }, (p.x + q.x) / 2, (p.z + q.z) / 2)) })); });
        mouths.forEach(({ p, own }, i) => mouths.slice(i + 1).forEach(other => {
          const away = distance(p, other.p);
          if (own === other.own) expect(away).toBeGreaterThan(26.9);
          else if (away > .01) expect(away).toBeGreaterThan(21.9);
          else met++;
        }));
        for (const { p } of mouths) expect(Math.min(...ends(wide).map(q => distance(p, q)))).toBeGreaterThan(15.9);
      }
    }
    expect(met).toBeGreaterThan(seeds.length);
  });

  it('make larger blocks in the middle of the city, in one neighborhood at the least', () => {
    const typical = (all: number[]) => all.sort((a, b) => a - b)[Math.floor(all.length / 2)];
    for (const amount of ['few', 'many'] as const) {
      const lengths = { inner: [] as number[], outer: [] as number[] };
      for (const seed of seeds) {
        const { neighborhoods, local } = lay(seed, 'RIVER', amount);
        const off = neighborhoods.map(({ sides }) => { const { x, z } = middleOf(sides); return Math.hypot(x, z); }), nearest = off.indexOf(Math.min(...off));
        for (const r of local) {
          const own = neighborhoods.findIndex(({ sides }) => pointInPolygon({ points: sides }, (r.x1 + r.x2) / 2, (r.z1 + r.z2) / 2));
          if (own === nearest) lengths.inner.push(long(r));
          else if (own >= 0 && off[own] > 320 * .45) lengths.outer.push(long(r));
        }
      }
      expect(typical(lengths.inner), amount).toBeGreaterThan(typical(lengths.outer) + 10);
    }
  });

  it('end at their own bank of a river, clear of where a wide street comes to it', () => {
    let reached = 0;
    for (const seed of seeds) {
      const { local, landings, streets, water: [river] } = lay(seed, 'RIVER');
      const bank = sidesOf(river.points).map(({ from, to }) => ({ x1: from.x, z1: from.z, x2: to.x, z2: to.z, width: 0 }));
      const off = (p: { x: number; z: number }) => Math.min(...bank.map(r => gap(p, r)));
      const wide = streets.filter(r => r.width! > 5);
      for (const r of local) {
        for (const p of ends(r)) if (wide.some(o => gap(p, o) < .05)) for (const l of landings) expect(distance(l, p)).toBeGreaterThan(39.9);
        expect(submergedSpans([river], r).reduce((sum, s) => sum + (s.t1 - s.t0) * long(r), 0)).toBeLessThan(.01);
        const [a, b] = ends(r);
        expect(Math.max(off(a), off(b), off({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }))).toBeGreaterThan(24);
        for (const p of [a, b]) if (off(p) < .05) { reached++; for (const l of landings) expect(distance(l, p)).toBeGreaterThan(30); }
      }
    }
    // Both banks have streets that come down to them.
    expect(reached / seeds.length).toBeGreaterThan(8);
  });

  it('are the same for a seed and others for the next', () => {
    expect(lay(5).local).toEqual(lay(5).local);
    expect(lay(5).local).not.toEqual(lay(6).local);
  });
});

/** What must never happen to a city's streets. */
function inspect({ roads, overpasses, waterBodies = [] }: GenerateCityResult, inside: (p: { x: number; z: number }) => boolean) {
  const group = roads.map((_, i) => i), root = (i: number): number => group[i] === i ? i : group[i] = root(group[i]);
  roads.forEach((r, i) => roads.slice(0, i).forEach((o, j) => {
    if (segmentCrossing(r, o) || ends(r).some(p => gap(p, o) < .02) || ends(o).some(p => gap(p, r) < .02)) group[root(i)] = root(j);
  }));
  for (const { points } of overpasses) {
    const [a, b] = [points[0], points[points.length - 1]].map(p => roads.reduce((best, r, i) => gap(p, r) < gap(p, roads[best]) ? i : best, 0));
    group[root(a)] = root(b);
  }
  const kinks = roads.filter(r => r.width! > 6).flatMap(r => ends(r).flatMap((p, i) => roads.filter(o => o !== r && o.width === r.width).flatMap(o => ends(o).flatMap((q, j) => {
    if (distance(p, q) > .01) return [];
    const u = heading(ends(r)[1 - i], p), v = heading(q, ends(o)[1 - j]), turn = Math.abs(Math.atan2(Math.sin(u - v), Math.cos(u - v)));
    return turn > .2 && turn < 1.2 ? [p] : [];
  }))));
  return {
    parts: new Set(roads.map((_, i) => root(i))).size,
    wet: roads.filter(r => submergedSpans(waterBodies as Polygon[], r).some(s => (s.t1 - s.t0) * long(r) > .5)).length,
    dead: roads.flatMap(ends).filter(p => inside(p) && roads.filter(o => gap(p, o) < o.width! / 2).length < 2
      && !overpasses.some(o => o.points.some(q => distance(p, q) < 8))).length,
    main: overpasses.filter(o => o.width === 9).length, kinks: kinks.length / 2,
  };
}
const city = (seed: number, options: Partial<GenerateCityOptions>, [w, d] = [640, 520], context = {}) => {
  const rng = seededRng(seed);
  const result = generateCity(box(w, d), { layout: 'METROPOLIS', sectionType: 'MIXED', excludeRoads: false, neighborhoods: 'normal', ...options }, { locations: [], roads: [], ...context }, rng);
  return { ...result, next: rng() };
};
const within = (w: number, d: number) => (p: { x: number; z: number }) => Math.abs(p.x) < w / 2 - 4 && Math.abs(p.z) < d / 2 - 4;
/** How much of its streets runs along the sides of the map, or straight up and down it. */
const straight = (roads: RoadSegment[]) => roads.reduce((sum, r) => sum + (gridsApart(heading(...ends(r) as [never, never]), 0) < .02 ? long(r) : 0), 0) / roads.reduce((sum, r) => sum + long(r), 0);

describe('a city of neighborhoods', () => {
  it.each([['NONE', 'normal'], ['LAKE', 'many'], ['COAST', 'few']] as const)('joins all its streets, dry and with no dead ends, water %s and %s of them', (water, neighborhoods) => {
    for (const seed of seeds.slice(0, 5)) {
      const made = city(seed, { water, neighborhoods, roundabouts: 'sparse' });
      expect(inspect(made, within(640, 520)), `seed ${seed}`).toMatchObject({ parts: 1, wet: 0, dead: 0 });
      expect(straight(made.roads)).toBeLessThan(.6);
    }
  }, 30000);

  it('keeps its streets as straight as they were laid', () => {
    const bends = [11, 2942, 5873, 6850].flatMap(seed => {
      const { roads } = city(seed, { water: 'NONE' });
      return roads.filter(r => r.width! <= 5).flatMap(r => ends(r).filter((p, i) => {
        const [next, ...more] = roads.filter(o => o !== r && ends(o).some(q => distance(p, q) < .01));
        if (!next || more.length || next.width !== r.width) return false;
        const [from, to] = ends(next), u = heading(ends(r)[1 - i], p), v = heading(p, distance(from, p) < .01 ? to : from), turn = Math.abs(Math.atan2(Math.sin(u - v), Math.cos(u - v)));
        return turn > .1 && turn < 1.2;
      }));
    });
    // Each is counted from both sides. Bent to end square, as streets that don't lean are, there are more than twice as many.
    expect(bends.length / 2).toBeLessThan(35);
  }, 30000);

  it('gets its main street over the river, straight up to it, with every seed', () => {
    let kinks = 0;
    for (const seed of seeds.slice(0, 8)) {
      const found = inspect(city(seed, { water: 'RIVER' }), within(640, 520));
      expect(found, `seed ${seed}`).toMatchObject({ parts: 1, wet: 0, dead: 0, main: 1 });
      kinks += found.kinks;
    }
    expect(kinks).toBeLessThan(3);
  }, 40000);

  it('does all that in an area drawn by hand, with a river that was drawn too', () => {
    const area = { points: Array.from({ length: 24 }, (_, i) => { const a = i / 12 * Math.PI, r = 1 + .12 * Math.sin(3 * a); return { x: Math.cos(a) * 270 * r, z: Math.sin(a) * 218 * r }; }) };
    const line = [[-60, -300], [-40, -120], [30, -20], [150, 40], [360, 70]], side = (by: number) => line.map(([x, z]) => ({ x: x + by, z: z - by }));
    const waterBodies = [{ id: 1, points_json: JSON.stringify([...side(-16), ...side(16).reverse()]) }];
    let main = 0;
    for (const seed of seeds.slice(0, 6)) {
      expect(inspect(city(seed, { water: 'RIVER', boundary: area }), p => pointInPolygon({ points: area.points.map(q => ({ x: q.x * .97, z: q.z * .97 })) }, p.x, p.z)), `area, seed ${seed}`).toMatchObject({ parts: 1, wet: 0, main: 1 });
      const own = inspect(city(seed, {}, undefined, { waterBodies }), within(640, 520));
      expect(own, `river, seed ${seed}`).toMatchObject({ parts: 1, dead: 0 });
      main += Math.min(1, own.main);
    }
    expect(main).toBeGreaterThan(4);
  }, 40000);

  it('is only for METROPOLIS, and changes nothing where it is off', () => {
    expect(city(5, { layout: 'GRID' })).toEqual(city(5, { layout: 'GRID', neighborhoods: undefined }));
    const today = city(5, { neighborhoods: undefined }).roads;
    expect(today.some(r => r.width === 9)).toBe(true);
    expect(straight(today)).toBeGreaterThan(.85);
    // Nothing is raised over streets that lean, and a city without roads has none of these either.
    expect(city(5, { overpasses: true }).roads).toEqual(city(5, {}).roads);
    expect(city(5, { excludeRoads: true }).roads).toEqual([]);
    expect(metropolisNeighborhoods('normal', 1.5, { locations: [], roads: [] }, { water: [] })(box(640, 520), true, seededRng(5))).toEqual({ roads: [], blocks: [] });
  }, 20000);
});

describe('leaning streets among the others', () => {
  const profile = { maxLocalWidth: 5, minSpacing: 16, sidewalk: 1.5, inside: () => true };
  const road = (x1: number, z1: number, x2: number, z2: number, width: number) => ({ x1, z1, x2, z2, width });

  it('go to a bend of the road along the bank that they almost meet', () => {
    const bank = [road(0, 0, 50, 0, 6), road(50, 0, 90, 30, 6)];
    expect(meetBends([road(48, 0, 40, -60, 4), road(20, 0, 20, -60, 4), road(51, 1, 49, -1, 4)], bank, 3))
      .toEqual([road(50, 0, 40, -60, 4), road(20, 0, 20, -60, 4)]);
  });

  it('end in no loop', () => {
    const lone = [road(0, 0, 0, 100, 4)];
    expect(finishLocalEnds(lone, profile, [], []).length).toBeGreaterThan(1);
    expect(finishLocalEnds(lone, { ...profile, leaning: true }, [], [])).toEqual(lone);
  });
});
