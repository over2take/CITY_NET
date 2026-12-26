import { describe, expect, it } from 'vitest';
import { generateCity } from '../index';
import { seededRng } from '../rng';
import type { RoadSegment } from '../types';
import { metropolisRoundabouts } from '../v2/presets/metropolis';
import { distance, ends, gap, segment } from '../v2/roads/network';
import { layRoundabouts, planRoundabouts, type Ring } from '../v2/roads/roundabouts';
import { pointInWater } from '../water';

const road = (x1: number, z1: number, x2: number, z2: number, width = 5): RoadSegment => ({ x1, z1, x2, z2, width });
const profile = {
  share: 1, minRoad: 5, maxWidth: 7, scale: 2.6, minRadius: 12, maxRadius: 22, spacing: 4, sidewalk: 1.5, room: 8,
  clear: () => true,
};
const avenue = road(0, -100, 0, 100, 7), cross = road(-100, 0, 100, 0);
const plan = (roads: RoadSegment[], over: Partial<Parameters<typeof planRoundabouts>[1]> = {}) =>
  planRoundabouts(roads, { ...profile, ...over });

describe('planRoundabouts', () => {
  it('sizes one to the widest street that meets there', () => {
    expect(plan([avenue, cross])).toEqual([{ x: 0, z: 0, width: 7, radius: 7 * 2.6 }]);
    expect(plan([road(0, -100, 0, 100), cross])).toEqual([{ x: 0, z: 0, width: 5, radius: 13 }]);
    expect(plan([avenue, { ...cross, width: 9 }])).toEqual([{ x: 0, z: 0, width: 7, radius: 22 }]);
    expect(plan([road(0, -100, 0, 100), cross], { minRadius: 15 })[0].radius).toBe(15);
  });

  it('needs three wide streets, counting each way out', () => {
    expect(plan([avenue, road(0, 0, 100, 0)])).toHaveLength(1);
    expect(plan([avenue, { ...cross, width: 4 }])).toEqual([]);
    expect(plan([road(0, 0, 0, 100, 7), road(0, 0, 100, 0)])).toEqual([]);
    // A stub that ends inside the ring isn't a way out.
    expect(plan([avenue, road(0, 0, 10, 0)])).toEqual([]);
  });

  it('leaves a stretch of street before the next junction', () => {
    // Past the ring come its sidewalk, the room and the sidewalk of the side street.
    const nearest = 18.2 + 3.5 + 1.5 + 8 + 1.5 + 2.5;
    const side = (x: number) => road(x, 0, x, 100, 4);
    expect(plan([avenue, cross, side(nearest - .1)])).toEqual([]);
    expect(plan([avenue, cross, side(nearest + .1)])).toHaveLength(1);
    // A dead end that close would leave a stub.
    expect(plan([avenue, road(-100, 0, 30, 0)])).toEqual([]);
  });

  it('keeps away from a street that only passes by', () => {
    const nearest = 18.2 + 3.5 + 1.5 + 8 + 1.5 + 2;
    const passing = (at: number) => road(-at / Math.SQRT2 - 50, -at / Math.SQRT2 + 50, -at / Math.SQRT2 + 50, -at / Math.SQRT2 - 50, 4);
    const roads = [road(0, 0, 0, 100, 7), road(0, 0, 100, 0), road(0, 0, 80, 80)];
    expect(plan([...roads, passing(nearest - .1)])).toEqual([]);
    expect(plan([...roads, passing(nearest + .1)])).toHaveLength(1);
    // One that cuts across the ring itself without meeting anything.
    expect(plan([...roads, passing(10)])).toEqual([]);
  });

  it('follows a street around a bend', () => {
    expect(plan([avenue, road(0, 0, 25, 5), road(25, 5, 100, 5)])).toHaveLength(1);
    expect(plan([avenue, road(0, 0, 25, 5), road(25, 5, 30, 5)])).toEqual([]);
  });

  it('grows where streets meet at a sharp angle, up to a point', () => {
    const lean = (degrees: number) => road(0, 0, 100 * Math.sin(degrees * Math.PI / 180), -100 * Math.cos(degrees * Math.PI / 180));
    const roads = [road(0, 0, 0, -100), road(0, 0, 0, 100)];
    expect(plan([...roads, lean(60)])[0].radius).toBe(13);
    expect(plan([...roads, lean(40)])[0].radius).toBeCloseTo(13 * 1.2);
    // Not so far that it no longer suits the streets.
    expect(plan([...roads, lean(30)])).toEqual([]);
  });

  it('takes in two junctions that are too close together', () => {
    const staggered = (apart: number) => [road(0, -100, 0, 200, 7), road(-100, 0, 0, 0), road(0, apart, 100, apart)];
    expect(plan(staggered(16))).toEqual([{ x: 0, z: 8, width: 7, radius: 18.2 }]);
    // The side streets would no longer lead toward the middle.
    expect(plan(staggered(30))).toEqual([]);
    expect(plan(staggered(80))).toHaveLength(2);
  });

  it('asks whether there is space for all of it, sidewalk included', () => {
    const asked: [number, number, number][] = [];
    expect(plan([avenue, cross], { clear: ({ x, z }, reach) => { asked.push([x, z, reach]); return false; } })).toEqual([]);
    expect(asked[0]).toEqual([0, 0, 18.2 + 3.5 + 1.5]);
  });

  it('takes a share of the places, and at least one', () => {
    const roads = [avenue, ...[-300, -200, -100, 0, 100, 200, 300].map(z => road(-100, z, 100, z))];
    roads[0] = road(0, -400, 0, 400, 7);
    const all = plan(roads), some = plan(roads, { share: .5 });
    expect(all).toHaveLength(7);
    expect(some).toHaveLength(4);
    expect(all.slice(0, 4)).toEqual(some);
    expect(plan(roads, { share: .01 })).toHaveLength(1);
    expect(plan(roads, { share: 0 })).toEqual([]);
    // Not simply in the order the streets came in.
    expect(all.map(r => r.z)).not.toEqual([...all.map(r => r.z)].sort((a, b) => a - b));
    expect(plan([...roads].reverse()).map(r => r.z)).toEqual(all.map(r => r.z));
  });

  it('spaces them by their size', () => {
    const roads = (apart: number) => [road(0, -300, 0, 300, 7), road(-100, 0, 100, 0), road(-100, apart, 100, apart)];
    expect(plan(roads(18.2 * 4 - 1))).toHaveLength(1);
    expect(plan(roads(18.2 * 4 + 1))).toHaveLength(2);
  });
});

describe('layRoundabouts', () => {
  const ring: Ring = { x: 0, z: 0, radius: 18.2, width: 6.5 };
  const away = road(-100, 60, 100, 60);
  const laid = layRoundabouts([avenue, cross, away, road(-3, 2, 4, 2)], [ring]);
  const round = laid.filter(r => r.width === 6.5), streets = laid.filter(r => r.width !== 6.5);

  it('stops the streets at the ring and drops what was inside', () => {
    expect(streets).toHaveLength(5);
    expect(streets).toContain(away);
    for (const r of streets) expect(gap(ring, r)).toBeGreaterThanOrEqual(18.2 - 1e-9);
    expect(streets.map(r => r.width).sort()).toEqual([5, 5, 5, 7, 7]);
  });

  it('is round, closed and has a joint at each street', () => {
    round.forEach((r, i) => {
      const [a, b] = ends(r), [next] = ends(round[(i + 1) % round.length]);
      expect(distance(b, next)).toBeLessThan(1e-9);
      expect(distance(a, ring)).toBeCloseTo(18.2);
      expect(gap(ring, r)).toBeGreaterThan(18.2 - .051);
    });
    for (const p of [[18.2, 0], [-18.2, 0], [0, 18.2], [0, -18.2]]) {
      expect(round.some(r => distance(ends(r)[0], { x: p[0], z: p[1] }) < 1e-9)).toBe(true);
    }
  });

  it('can take up all of its ground', () => {
    const solid = layRoundabouts([avenue], [ring], true).filter(r => r.width !== 7);
    for (let reach = 0; reach <= 21; reach += 3) for (let turn = 0; turn < 6.2; turn += .3) {
      const p = { x: reach * Math.cos(turn), z: reach * Math.sin(turn) };
      expect(solid.some(r => gap(p, r) <= r.width! / 2)).toBe(true);
    }
    for (let turn = 0; turn < 6.2; turn += .3) {
      const p = { x: 21.5 * Math.cos(turn), z: 21.5 * Math.sin(turn) };
      expect(solid.some(r => gap(p, r) <= r.width! / 2)).toBe(false);
    }
  });

  it('leaves the streets as they are without any', () => {
    const roads = [avenue, cross];
    expect(layRoundabouts(roads, [])).toBe(roads);
  });
});

describe('metropolisRoundabouts', () => {
  // The ring, its sidewalk, and for a street the two sidewalks between and half its width.
  const reach = 18.2 + 3.5 + 1.5, street = reach + 3 + 2.5;
  type Args = Parameters<typeof metropolisRoundabouts>;
  const count = ({ sides = [], water = [], roads = [], locations = [], bridges = [], over, boundary, density = 'normal' }: {
    sides?: number[]; water?: Args[3]; roads?: RoadSegment[]; locations?: object[]; bridges?: Args[5]; over?: Args[7]; boundary?: Args[8]; density?: Args[1];
  } = {}) => metropolisRoundabouts([road(0, -300, 0, 300, 7), road(-300, 0, 300, 0)], density, 1.5, water,
    { roads, locations } as Args[4], bridges, { min: { x: -(sides[0] ?? 200), z: -(sides[1] ?? 200) }, max: { x: sides[2] ?? 200, z: sides[3] ?? 200 } }, over, boundary).length;
  /** A raised road, 100 long, with flat links. */
  const raised = (at: number) => ({ links: [road(at, 90, at, 100), road(at, -100, at, -90)], deck: { points: [{ x: at, z: -90 }, { x: at, z: 90 }], width: 5 } });
  const box = (x: number, x2 = 400) => ({ points: [{ x, z: -400 }, { x: x2, z: -400 }, { x: x2, z: 400 }, { x, z: 400 }] });

  it.each([
    ...['west', 'north', 'east', 'south'].map((side, i) => [`the ${side} edge of the area`, reach,
      (at: number) => ({ sides: [200, 200, 200, 200].map((far, k) => k === i ? at : far) })] as [string, number, (at: number) => object]),
    ['the water', reach, (at: number) => ({ water: [box(at)] })],
    ['the edge of a drawn area', reach, (at: number) => ({ boundary: box(-400, at) })],
    ['a street of an earlier city', street, (at: number) => ({ roads: [road(at, -400, at, 400)] })],
    ['a street that is raised', street, (at: number) => ({ over: { flyover: raised(at) } as unknown as Args[7] })],
    ['a highway', reach + 3 + 7.4, (at: number) => ({ over: { highway: { strip: road(at, -200, at, 200, 14.8) } } as unknown as Args[7] })],
    ['a bridge', street, (at: number) => ({ bridges: [raised(at)] as unknown as Args[5] })],
    ['an old building', reach + Math.SQRT2 * 5, (at: number) => ({ locations: [{ x: at, z: 0, width: 10, depth: 10 }] })],
  ])('keeps clear of %s', (_, nearest, near) => {
    expect(count(near(nearest - .1))).toBe(0);
    expect(count(near(nearest + .1))).toBe(1);
  });

  it('has none until asked', () => {
    expect([count({ density: 'off' }), count({ density: undefined }), count({ density: 'sparse' })]).toEqual([0, 1, 1]);
    expect(metropolisRoundabouts([avenue, cross], undefined, 1.5, [], { roads: [], locations: [] }, [], { min: { x: -200, z: -200 }, max: { x: 200, z: 200 } })).toEqual([]);
  });
});

describe('METROPOLIS roundabouts', () => {
  const half = 280, bounds = { min: { x: -half, z: -half }, max: { x: half, z: half } };
  const city = (water: 'COAST' | 'RIVER' | 'NONE', seed: number, roundabouts: 'off' | 'sparse' | 'normal', extra = {}, locations: object[] = [], within = bounds) =>
    generateCity(within, { layout: 'METROPOLIS', sectionType: 'MIXED', water, overpassDensity: 'normal', roundabouts, ...extra } as Parameters<typeof generateCity>[1],
      { locations, roads: [] } as Parameters<typeof generateCity>[2], seededRng(seed));
  type City = ReturnType<typeof city>;
  /** Where the islands are, by what stands on them. */
  const islands = ({ buildings }: City) => [...new Set(buildings.map(b => b.temp_block_id).filter(id => id?.startsWith('gen_circus_')))]
    .map(id => buildings.filter(b => b.temp_block_id === id))
    .map(parts => ({ x: parts.reduce((sum, p) => sum + p.x, 0) / parts.length, z: parts.reduce((sum, p) => sum + p.z, 0) / parts.length }));
  const same = (a: RoadSegment, b: RoadSegment) => a.x1 === b.x1 && a.z1 === b.z1 && a.x2 === b.x2 && a.z2 === b.z2 && a.width === b.width;

  it.each([['COAST', 4242], ['RIVER', 3014551171]] as const)('keeps every other street, the bridges and the water of a %s city', (water, seed) => {
    const off = city(water, seed, 'off'), on = city(water, seed, 'normal'), at = islands(on);
    expect(at.length).toBeGreaterThan(0);
    const changed = on.roads.filter(r => !off.roads.some(o => same(o, r)));
    expect(changed.length).toBeGreaterThan(30);
    for (const o of off.roads) if (at.every(p => gap(p, o) > 32)) expect(on.roads.some(r => same(o, r))).toBe(true);
    // Each new piece is part of a ring, or a street that was cut back to one.
    for (const r of changed) {
      const cut = off.roads.some(o => o.width === r.width && ends(r).every(p => gap(p, o) < .001));
      expect(cut || at.some(p => Math.max(...ends(r).map(q => distance(p, q))) < 32)).toBe(true);
    }
    const lines = (c: City) => c.overpasses.map(o => o.points.map(({ x, z }) => [x, z]));
    expect(lines(on)).toEqual(lines(off));
    expect(on.waterBodies).toEqual(off.waterBodies);
    expect(on.roads.every(r => r.joined === 1)).toBe(true);
    expect(on.roads.every(r => ends(r).every(p => Math.abs(p.x) <= half + .001 && Math.abs(p.z) <= half + .001 && !pointInWater(on.waterBodies, p.x, p.z)))).toBe(true);
    expect(city(water, seed, 'normal')).toEqual(on);
  });

  it('puts something on every island, and nothing else', () => {
    for (const seed of [2, 731]) {
      const on = city('NONE', seed, 'normal'), rings = ringsOf(on);
      expect(rings.length).toBeGreaterThan(1);
      for (const r of rings) {
        const inside = on.buildings.filter(b => distance(b, r) < r.radius);
        expect(inside.length).toBeGreaterThan(4);
        expect(inside.every(b => b.temp_block_id?.startsWith('gen_circus_'))).toBe(true);
      }
    }
  });

  /** The roads of each ring share a middle, which is where the lines square to them cross. */
  function ringsOf({ roads }: City) {
    const found: { x: number; z: number; radius: number }[] = [];
    roads.forEach((r, i) => {
      const s = roads[i + 1];
      if (!s || r.x2 !== s.x1 || r.z2 !== s.z1 || r.width !== s.width || distance(...ends(r) as [never, never]) > 5) return;
      const [a, b] = ends(r), [, c] = ends(s), d = 2 * (a.x * (b.z - c.z) + b.x * (c.z - a.z) + c.x * (a.z - b.z));
      if (Math.abs(d) < .1) return;
      const sq = (p: typeof a) => p.x ** 2 + p.z ** 2;
      const x = (sq(a) * (b.z - c.z) + sq(b) * (c.z - a.z) + sq(c) * (a.z - b.z)) / d, z = (sq(a) * (c.x - b.x) + sq(b) * (a.x - c.x) + sq(c) * (b.x - a.x)) / d;
      if (!found.some(p => distance(p, { x, z }) < .5)) found.push({ x, z, radius: distance(a, { x, z }) });
    });
    return found.filter(p => p.radius > 11 && p.radius < 23);
  }

  it('has fewer on SPARSE, and none without streets', () => {
    expect(ringsOf(city('NONE', 731, 'sparse')).length).toBeLessThan(ringsOf(city('NONE', 731, 'normal')).length);
    const bare = city('NONE', 731, 'normal', { excludeRoads: true });
    expect(bare.roads).toEqual([]);
    expect(islands(bare)).toEqual([]);
  });

  it('leaves an island alone where a lot reaches onto it', () => {
    const w = 652.13 / 2, d = 668.22 / 2;
    const on = city('RIVER', 235765286, 'normal', {}, [], { min: { x: -w, z: -d }, max: { x: w, z: d } }), rings = ringsOf(on);
    expect(rings.length).toBeGreaterThan(0);
    for (const r of rings) expect(on.buildings.every(b => distance(b, r) > r.radius || b.temp_block_id?.startsWith('gen_circus_'))).toBe(true);
  });

  it('builds on the large lot beside one, not around where it was', () => {
    const { buildings } = city('COAST', 4201, 'normal');
    expect(buildings.some(b => Math.abs(b.x + 44) < 30 && Math.abs(b.z - 97) < 30 && b.height > 20)).toBe(true);
  });

  it('stays out of the way of an earlier city, a drawn boundary and a highway', () => {
    const [first] = ringsOf(city('NONE', 731, 'normal'));
    const kept = { id: 1, x: first.x + 12, z: first.z + 12, width: 4, depth: 4, height: 10, rotation: 0 };
    expect(ringsOf(city('NONE', 731, 'normal', {}, [kept])).some(r => distance(r, first) < 1)).toBe(false);
    const boundary = { points: [{ x: -half, z: -half }, { x: first.x + 10, z: -half }, { x: first.x + 10, z: half }, { x: -half, z: half }] };
    const shaped = city('NONE', 731, 'normal', { boundary });
    expect(ringsOf(shaped).every(r => r.x + r.radius < first.x + 10)).toBe(true);
    const raised = city('NONE', 731, 'normal', { overpasses: true });
    // The highway, 14.8 wide, and its four ramps, 4.4 wide.
    expect(raised.overpasses.map(o => o.ramp_length === 0)).toEqual([true, false, false, false, false]);
    expect(ringsOf(raised).length).toBeGreaterThan(0);
    for (const { points: [a, b], width } of raised.overpasses) for (const r of ringsOf(raised)) expect(gap(r, segment(a, b, 0))).toBeGreaterThan(r.radius + width / 2 + 1.5);
  });
});
