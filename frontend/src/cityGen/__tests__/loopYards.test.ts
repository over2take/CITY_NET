import { describe, expect, it } from 'vitest';
import { structureColor } from '../../utils/structureColor';
import { pointToSegmentDist, sampleOverpassPath } from '../../utils/overpassHelpers';
import { generateCity } from '../index';
import { seededRng } from '../rng';
import type { GenerateCityOptions, RawBuilding } from '../types';
import { apart, standingOn } from '../v2/crossings/clearance';
import { loopOf } from '../v2/crossings/interchanges';
import { metropolisYards, type Raised } from '../v2/presets/metropolis';
import { loopYards, yardKinds, type YardKind } from '../v2/sites/loopYards';

/** Trees, a works yard or a storage yard inside each loop of a highway's ramps. */

type Around = Parameters<typeof loopYards>[2];
const KINDS: YardKind[] = ['storage', 'trees', 'works'];
const open: Around = { streets: [], decks: [], buildings: [], water: [], sidewalk: 2 };
const loops = (r: number, count = 3) => Array.from({ length: count }, (_, i) => ({ x: i * 100, z: 0, r }));
/** One of a kind on open ground, or with something around it. */
const yard = (kind: YardKind, r = 14.8, seed = 5, around: Partial<Around> = {}) => {
  const i = loopYards(loops(r), seed, open).findIndex(y => y.kind === kind);
  return { x: i * 100, parts: loopYards(loops(r), seed, { ...open, ...around }).find(y => y.kind === kind)?.parts ?? [] };
};
/** The ground under a part. One that lies down along its length takes its height. */
const print = (p: RawBuilding) => standingOn(p.rotation_z && Math.abs(p.rotation_z) > 1.5 ? { ...p, width: p.height } : p);
const cornersOf = (p: RawBuilding) => {
  const { x, z, axes: [u, v] } = print(p);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({ x: x + a * u.x * u.radius + b * v.x * v.radius, z: z + a * u.z * u.radius + b * v.z * v.radius }));
};
/** Parts that touch, together: the things of a yard. */
const things = (parts: RawBuilding[]) => {
  const own = parts.map((_, i) => i), first = (i: number): number => own[i] === i ? i : first(own[i]), prints = parts.map(print);
  prints.forEach((a, i) => prints.slice(0, i).forEach((b, j) => { if (!apart(a, b)) own[first(i)] = first(j); }));
  return new Set(own.map((_, i) => first(i))).size;
};

describe('which yard a loop gets', () => {
  it('takes turns, so a cloverleaf has all three and none is beside another like it', () => {
    const firsts = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const kinds = yardKinds(8, seededRng(seed));
      expect([...new Set(kinds.slice(0, 3))].sort()).toEqual(KINDS);
      kinds.slice(1).forEach((k, i) => expect(k).not.toBe(kinds[i]));
      firsts.add(kinds.slice(0, 3).join());
    }
    // Every order there is.
    expect(firsts.size).toBe(6);
  });

  it('is the same for the same city', () => {
    expect(loopYards(loops(14), 8, open)).toEqual(loopYards(loops(14), 8, open));
    expect(new Set([1, 2, 3, 4, 5, 6].map(seed => JSON.stringify(loopYards(loops(14), seed, open)))).size).toBe(6);
  });

  it('lays out two of a kind in one city differently', () => {
    const four = loopYards(loops(14, 6), 8, open), seen = (i: number) => four[i].parts.map(p => [p.x - i * 100, p.z].map(v => v.toFixed(3)).join()).join('/');
    for (const i of [0, 1, 2]) {
      expect(four[i + 3].kind).toBe(four[i].kind);
      expect(seen(i + 3)).not.toBe(seen(i));
    }
  });
});

describe('what stands in one', () => {
  it.each(KINDS)('%s: on the ground, inside the loop at every size, and one structure', kind => {
    for (const r of [9, 10.5, 11.9, 13.4, 14.8, 15.7]) for (let seed = 1; seed <= 6; seed++) {
      const { x, parts } = yard(kind, r, seed), where = r + ' ' + seed;
      expect(parts.length, where).toBeGreaterThan(10);
      for (const p of parts) for (const c of cornersOf(p)) expect(Math.hypot(c.x - x, c.z), where).toBeLessThan(r);
      expect(parts[0].parent_name, where).toBeUndefined();
      expect(parts.slice(1).every(p => p.parent_name === 'ROOT'), where).toBe(true);
      expect(new Set(parts.map(p => p.temp_block_id)).size, where).toBe(1);
      for (const p of parts) expect(p.rotation_z ? p.y + p.height / 2 : p.y, where).toBeGreaterThanOrEqual(0);
    }
  });

  it('keeps its things apart', () => {
    for (const r of [11.9, 12.7, 13.4, 14, 14.8, 15.7]) for (let seed = 1; seed <= 12; seed++) {
      if (r > 14) for (const kind of ['works', 'storage'] as const) expect(things(yard(kind, r, seed).parts), kind + ' ' + r + ' ' + seed).toBe(17);
      const trees = yard('trees', r, seed).parts;
      expect(things(trees), 'trees ' + r + ' ' + seed).toBe(trees.length / 2);
      expect(trees.length / 2).toBeGreaterThan(9);
    }
  });

  it('has fewer things where a loop is small, and none in one with no room at all', () => {
    for (const kind of KINDS) expect(yard(kind, 9).parts.length, kind).toBeLessThan(yard(kind).parts.length);
    expect(loopYards(loops(.9), 5, open)).toEqual([]);
    expect(loopYards([], 5, open)).toEqual([]);
  });

  it('is drawn in the color of the buildings around it', () => {
    for (const kind of KINDS) for (const { color } of yard(kind).parts) {
      expect(structureColor(color, null, '#123456')).toBe('#123456');
      expect(structureColor(color, '#abcdef', '#123456')).toBe('#abcdef');
    }
  });
});

describe('what is in its way', () => {
  const ways: [string, (x: number) => Partial<Around>, (p: { x: number; z: number }, x: number) => number][] = [
    ['a street', x => ({ streets: [{ x1: x - 40, z1: 3, x2: x + 40, z2: 3, width: 5 }] }), p => Math.abs(p.z - 3) - 2.5 - 2],
    ['a raised road', x => ({ decks: [{ x1: x + 2, z1: -40, x2: x + 2, z2: 40, width: 6 }] }), (p, x) => Math.abs(p.x - x - 2) - 3],
    ['a building', x => ({ buildings: [{ x: x - 3, z: -3, width: 9, depth: 9 }] }), (p, x) => Math.max(Math.abs(p.x - x + 3), Math.abs(p.z + 3)) - 4.5],
    ['water', x => ({ water: [{ points: [{ x: x - 40, z: -40 }, { x: x + 40, z: -40 }, { x: x + 40, z: -2 }, { x: x - 40, z: -2 }] }] }), p => p.z + 2],
  ];
  it.each(ways)('%s: things there are left out, and the others stay where they are', (_, around, from) => {
    for (const kind of KINDS) for (let seed = 1; seed <= 6; seed++) {
      const { x, parts: all } = yard(kind, 14.8, seed), { parts } = yard(kind, 14.8, seed, around(x));
      expect(parts.length, kind).toBeGreaterThan(0);
      for (const p of parts) for (const c of cornersOf(p)) expect(from(c, x), kind + ' ' + seed).toBeGreaterThan(0);
      // A tree with no room there may stand somewhere else.
      if (kind === 'trees') continue;
      expect(parts.length, kind).toBeLessThan(all.length);
      const spots = new Set(all.map(p => [p.x, p.y, p.z].join()));
      expect(parts.every(p => spots.has([p.x, p.y, p.z].join())), kind).toBe(true);
    }
  });
});

describe('in a finished city', () => {
  const city = (seed: number, options: Partial<GenerateCityOptions>) => generateCity({ min: { x: -450, z: -380 }, max: { x: 450, z: 380 } } as never, {
    layout: 'METROPOLIS', sectionType: 'MIXED', overpassDensity: 'normal', overpasses: true, water: 'NONE', ramps: ['DIAMOND', 'TWO LOOPS', 'CLOVERLEAF', 'NEAR SIDE', 'TRUMPET'], includeReport: true, ...options,
  }, { roads: [], locations: [] } as never, seededRng(seed));

  it.each([['straight streets', 4, {}], ['neighborhoods', 34, { neighborhoods: 'normal' }], ['one kind of building', 4, { sectionType: 'SLUMS' }]] as [string, number, Partial<GenerateCityOptions>][])('every loop has one, clear of the roads: %s', (_, seed, options) => {
    const { buildings, overpasses, roads, report } = city(seed, options), here = overpasses.flatMap(o => loopOf(o.points, o.width / 2) ?? []), yards = new Map<string, RawBuilding[]>();
    for (const b of buildings) if (b.temp_block_id?.startsWith('gen_loop_')) yards.set(b.temp_block_id, [...yards.get(b.temp_block_id) ?? [], b]);
    expect(here.length).toBeGreaterThan(3);
    expect(yards.size).toBe(here.length);
    const decks = overpasses.flatMap(o => { const path = sampleOverpassPath(o.points, { height: o.height, rampLength: o.ramp_length, rampLengthStart: o.ramp_length_start, rampLengthEnd: o.ramp_length_end }); return path.slice(1).map((b, i) => ({ a: path[i], b, half: o.width / 2 })); });
    const others = buildings.filter(b => !b.temp_block_id?.startsWith('gen_loop_')).map(standingOn);
    for (const parts of yards.values()) {
      expect(here.some(l => parts.every(p => Math.hypot(p.x - l.x, p.z - l.z) < l.r))).toBe(true);
      for (const p of parts) {
        for (const c of cornersOf(p)) {
          expect(decks.every(({ a, b, half }) => pointToSegmentDist(c.x, c.z, a.x, a.z, b.x, b.z) > half)).toBe(true);
          expect(roads.every(r => pointToSegmentDist(c.x, c.z, r.x1, r.z1, r.x2, r.z2) > (r.width ?? 4) / 2 + 2)).toBe(true);
        }
        expect(others.every(o => apart(o, print(p)))).toBe(true);
      }
    }
    // RESULT leads to each.
    const rows = report!.filter(r => r.label.endsWith('in a loop'));
    expect(rows.map(r => r.label)).toEqual(['Trees in a loop', 'Works yard in a loop', 'Storage yard in a loop']);
    expect(rows.flatMap(r => r.sites).map(s => s.x + '/' + s.z).sort()).toEqual([...yards.values()].map(([root]) => root.x + '/' + root.z).sort());
  }, 60_000);

  it('stays out from under any raised road that passes over a loop, not only its own ramp', () => {
    const sets = { loops: loops(14.8), placed: [{ shape: 'CLOVERLEAF', at: { x: 0, z: 0 } }] } as unknown as Raised['sets'], around = { streets: [], buildings: [], water: [] };
    const over = { points: [{ x: -60, z: 2 }, { x: 260, z: 2 }], width: 6, height: 8, ramp_length: 0 } as unknown as Parameters<typeof metropolisYards>[2][number];
    const under = (spans: typeof over[]) => metropolisYards({ sets }, 2, spans, around).flatMap(y => y.parts).filter(p => cornersOf(p).some(c => Math.abs(c.z - 2) < 3)).length;
    expect(under([])).toBeGreaterThan(20);
    expect(under([over])).toBe(0);
    expect(metropolisYards({}, 2, [], around)).toEqual([]);
  });

  it('has none without a loop', () => {
    const { buildings, report } = city(4, { ramps: ['DIAMOND'] });
    expect(buildings.some(b => b.temp_block_id?.startsWith('gen_loop_'))).toBe(false);
    expect(report!.some(r => r.label.endsWith('in a loop'))).toBe(false);
  }, 60_000);
});
