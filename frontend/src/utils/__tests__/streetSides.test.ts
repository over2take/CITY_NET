import { describe, expect, it } from 'vitest';
import { generateCity } from '../../cityGen';
import { seededRng } from '../../cityGen/rng';
import { trafficDecks } from '../../traffic/fromMap';
import { network } from '../../traffic/network';
import { drawnOverpasses, type DrawnKind } from '../drawnOverpass';
import { mapStreets } from '../joinedStreets';
import { SIDEWALK_WIDTH } from '../junctions';
import { openEnds } from '../openEnds';
import { bridgeLandings, type OverpassRow } from '../overpassHelpers';
import { deadEnds, isOff, mouthsOf, toStreet } from '../streetSides';

type P = [number, number];
const line = ([x, z]: P, [u, v]: P) => Array.from({ length: 31 }, (_, i) => ({ x: x + (u - x) * i / 30, z: z + (v - z) * i / 30 }));
/** A street drawn by hand, in pieces, or one of a new city. */
const street = (joined: number, width = 7) => [-160, -80, 0, 80].map((x, i) => ({ id: i + 1, x1: x, z1: 0, x2: x + 80, z2: 0, width, joined }));
const make = (from: P, to: P, roads: ReturnType<typeof street>, kind: DrawnKind = 'HIGHWAY') => drawnOverpasses([line(from, to)], { height: 8, width: 9, ramp: 50, kind }, { roads, overpasses: [] });
const half = 3.5 + SIDEWALK_WIDTH, end = (row: { points: { x: number; z: number }[] }, first = false) => row.points[first ? 0 : row.points.length - 1];

describe('a raised road that comes down beside a street', () => {
  it.each([['HIGHWAY', 0], ['HIGHWAY', 1], ['STREET', 0], ['STREET', 1]] as const)('stops at its sidewalk and meets it, a %s (joined: %i)', (kind, joined) => {
    const roads = street(joined);
    // Short of the street, on its near side, in its middle, and past it by a little.
    for (const z of [half + 4, 3, 0, -half - 3]) {
      const { rows: [row], problem } = make([20, 160], [20, z], roads, kind);
      expect([problem, end(row).x]).toEqual([null, expect.closeTo(20, 1)]);
      expect(end(row).z).toBeGreaterThanOrEqual(half - .01);
      expect(end(row).z).toBeLessThan(half + .4);
      expect(mouthsOf([row], roads)).toEqual([{ x1: 20, z1: end(row).z, x2: expect.closeTo(20, 1), z2: expect.closeTo(0, 5), width: 9, id: -1, end: 1 }]);
    }
  });

  it('does so at its start as well, and at both ends', () => {
    const roads = [...street(0), ...street(0).map(r => ({ ...r, id: r.id + 10, z1: 200, z2: 200 }))], { rows: [row] } = make([20, 2], [20, 197], roads);
    expect([end(row, true).z, end(row).z]).toEqual([expect.closeTo(half, 0), expect.closeTo(200 - half, 0)]);
    expect(mouthsOf([row], roads).map(m => [m.end, Math.round(m.z2)])).toEqual([[0, 0], [1, 200]]);
  });

  it('keeps all of its width off the sidewalk where it comes at a slant', () => {
    const roads = street(0), { rows: [row] } = make([100, 160], [20, 2], roads), [mouth] = mouthsOf([row], roads), way = { x: mouth.x2 - mouth.x1, z: mouth.z2 - mouth.z1 }, long = Math.hypot(way.x, way.z);
    const corners = [-4.5, 4.5].map(side => mouth.z1 + way.x / long * side);
    expect(Math.min(...corners)).toBeGreaterThanOrEqual(half - .05);
    expect(Math.min(...corners)).toBeLessThan(half + .5);
    expect(mouth.z2).toBeCloseTo(0, 5);
  });

  it('is left as drawn away from any street, along one, and at the end of one, where it goes on from that', () => {
    const roads = street(0);
    expect(end(make([20, 160], [20, half + 9], roads).rows[0]).z).toBeCloseTo(half + 9, 1);
    expect(end(make([-100, 12], [60, 4], roads).rows[0])).toMatchObject({ x: 60, z: 4 });
    const { rows: [on] } = make([300, 0], [163, 1], roads);
    expect(end(on)).toMatchObject({ x: 160, z: 0 });
    expect(mouthsOf([on], roads)).toEqual([]);
    // Where two pieces of it meet is no end.
    expect(end(make([1, 160], [1, 1], roads).rows[0]).z).toBeCloseTo(half, 0);
  });

  it('makes a corner with the end of a street it comes to from the side', () => {
    const roads = street(0), { rows: [row] } = make([160, 160], [161, 2], roads);
    expect([end(row).x, end(row).z]).toEqual([expect.closeTo(160, 0), expect.closeTo(half, 0)]);
    // Right on the end of it, so the cars go around the corner.
    expect(mouthsOf([row], roads)).toMatchObject([{ x2: 160, z2: 0 }]);
  });

  it('meets the first street in its way, in whatever order they are', () => {
    const roads = street(0), { rows: [row] } = make([20, 160], [20, 0], roads), farther = { ...roads[2], z1: -1, z2: -1 };
    for (const all of [[...roads, farther], [farther, ...roads]]) expect(mouthsOf([row], all)[0].z2).toBeCloseTo(0, 5);
  });

  it('takes no notice of a street under the end that a highway goes on from up in the air', () => {
    const high = { ...make([20, -200], [20, 0], []).rows[0], id: 9, ramp_length_end: 0 } as OverpassRow;
    const on = (under: ReturnType<typeof street>) => drawnOverpasses([line([20, 0], [60, 200])], { height: 8, width: 9, ramp: 50, kind: 'HIGHWAY' }, { roads: under, overpasses: [high] });
    expect(on(street(0))).toMatchObject({ gone: [9], problem: null });
    expect(on(street(0))).toEqual(on([]));
  });

  it('takes no notice of a street under an end that stays up at a highway', () => {
    const roads = street(0), high = { ...make([-300, 0], [300, 0], []).rows[0], id: 9 } as OverpassRow;
    const rows = (under: typeof roads) => drawnOverpasses([line([20, 200], [20, 5])], { height: 8, width: 9, ramp: 50, kind: 'HIGHWAY' }, { roads: under, overpasses: [high] }).rows;
    expect(rows(roads)).toHaveLength(3);
    expect(rows(roads)).toEqual(rows([]));
  });

  it('has no mouth where it stays up, is an old one, or stands well off', () => {
    const roads = street(0), { rows: [row] } = make([20, 160], [20, 0], roads), old = row.points.map(({ x, z }) => ({ x, z }));
    for (const other of [{ ...row, ramp_length_end: 0 }, { ...row, points: old }, { ...row, points: row.points.map(p => ({ ...p, z: p.z + 3 })) }, { ...row, points: row.points.map((p, i) => (i ? p : { ...p, look: { ...p.look!, lanes: 1 } })) }]) {
      expect(mouthsOf([other as OverpassRow], roads)).toEqual([]);
    }
    expect(mouthsOf([row], [])).toEqual([]);
  });

  it.each([0, 1])('opens the curb around its corners, and nothing else of the street changes (joined: %i)', joined => {
    const roads = street(joined), { rows: [row] } = make([20, 160], [20, 0], roads), mouths = mouthsOf([row], roads);
    const at = (m: typeof mouths) => mapStreets([...roads, ...m], bridgeLandings(row), m).joined!, open = at(mouths);
    const curbs = open.curbs.flatMap(c => c.points), beside = (z: number) => curbs.filter(p => Math.abs(p.x - 20) < 4 && Math.abs(p.z - z) < .3);
    expect(beside(3.5)).toHaveLength(0);
    expect(curbs.some(p => p.x > 24 && p.x < 32 && p.z > 3.6)).toBe(true);
    expect(curbs.some(p => p.x < 16 && p.x > 8 && p.z > 3.6)).toBe(true);
    // No curb across the foot of the raised road, whose walls go on from there.
    const foot = open.curbs.flatMap(c => c.points.flatMap((p, i) => { const q = c.points[(i + 1) % c.points.length]; return Math.abs(p.z - mouths[0].z1) < .05 && Math.abs(q.z - p.z) < .05 && Math.abs(p.x - q.x) > 4 ? [c.open?.[i]] : []; }));
    expect(foot).toEqual([true]);
  });

  it('takes the cars from one to the other', () => {
    const roads = street(0), { rows: [row] } = make([20, 160], [20, 0], roads), decks = trafficDecks([{ ...row, id: 5 }], roads);
    const joints = (more: ReturnType<typeof mouthsOf>) => { const net = network([...roads, ...more], decks); return net.streets.length; };
    // One street and one raised road, and then a street in two halves with the raised road coming in between.
    expect([joints([]), joints(mouthsOf([row], roads))]).toEqual([2, 3]);
  });

  it('is no end for a highway to go on from', () => {
    const roads = street(0), { rows } = make([20, 160], [20, 0], roads);
    expect(openEnds(rows, roads).map(e => e.end)).toEqual([0]);
    expect(openEnds(rows, []).map(e => e.end)).toEqual([0, 1]);
  });

  it.each([['RIVER', 5137, 170], ['COAST', 7, 230], ['NONE', 11, 300]] as const)('is nowhere in a city of the generator, which brings its own down at the ends of streets (%s %i)', (water, seed, x) => {
    const { roads, overpasses } = generateCity({ min: { x: -x, z: -180 }, max: { x, z: 180 } } as Parameters<typeof generateCity>[0],
      { layout: 'METROPOLIS', sectionType: 'MIXED', water, overpassDensity: 'heavy', overpasses: true } as unknown as Parameters<typeof generateCity>[1], { locations: [], roads: [] } as unknown as Parameters<typeof generateCity>[2], seededRng(seed));
    expect(overpasses.length).toBeGreaterThan(0);
    expect(mouthsOf(overpasses.map((o, i) => ({ ...o, id: i + 1 })) as OverpassRow[], roads)).toEqual([]);
  });
});

describe('the parts of it', () => {
  it('knows the ends of a street from the joints of its pieces', () => {
    expect(deadEnds(street(0)).map(p => p.x)).toEqual([-160, 160]);
  });

  it('ends a line in the middle of the street it comes to, the nearest one', () => {
    const roads = [...street(0), { ...street(0)[2], z1: 12, z2: 12 }];
    expect(toStreet(line([20, 100], [20, 11]), roads, 5)!.slice(-1)[0]).toEqual({ x: expect.closeTo(20, 5), z: expect.closeTo(12, 5) });
    expect(toStreet(line([20, 100], [20, 40]), roads, 5)).toBeNull();
    expect(toStreet([{ x: 20, z: 0 }, { x: 20, z: 0 }], roads, 5)).toBeNull();
    // One on either side of where it ends: the nearer.
    for (const all of [roads, [...roads].reverse()]) expect(toStreet(line([20, 100], [20, 8]), all, 5)!.slice(-1)[0].z).toBeCloseTo(12, 5);
    // Along it, past the end of it, and one that starts beyond it and goes away.
    expect(toStreet(line([-40, 25], [20, 3]), street(0), 5)).toBeNull();
    expect(toStreet(line([163, 100], [163, 3]), street(0), 5)).toBeNull();
    expect(toStreet(line([20, -4], [20, -9.9]), street(0), 5)).toBeNull();
    // Never back past where it was drawn over it.
    const over = toStreet(line([20, 100], [20, 9]), roads, 5)!;
    expect(over.every((p, i) => !i || p.z < over[i - 1].z)).toBe(true);
  });

  it('is off a street with both of its corners, whatever runs along it', () => {
    const roads = street(0), way = { x: 0, z: -1 };
    expect([isOff({ x: 0, z: half + .1 }, way, 9, roads), isOff({ x: 0, z: half - .1 }, way, 9, roads)]).toEqual([true, false]);
    expect(isOff({ x: 0, z: half + .1 }, { x: .6, z: -.8 }, 9, roads)).toBe(false);
    expect(isOff({ x: 0, z: 1 }, { x: 1, z: 0 }, 9, roads)).toBe(true);
  });
});
