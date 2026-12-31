// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { savedOverpasses, type BridgeLook, type OverpassPoint, type OverpassRow } from '../overpassHelpers';
import { closedParts, isRamp, openings, placesIn, rampJoins } from '../ramps';

/** Ramps: which road each leaves, where that is open for it, and which way its cars go. */

const look = (lanes: number): BridgeLook => ({ style: 'plain', sky: 0, banks: [0, 75], walk: false, lanes });
type Place = [number, number];
const row = (id: number, from: Place, to: Place, lanes: number, more: Partial<OverpassRow> = {}): OverpassRow => ({
  id, points: JSON.stringify([{ x: from[0], z: from[1], eased: true, look: look(lanes) }, { x: to[0], z: to[1] }]),
  height: 9, width: lanes === 1 ? 4.4 : 14.8, pillar_spacing: 20, ramp_length: lanes === 1 ? 75 : 0, ramp_length_start: 0, ramp_length_end: lanes === 1 ? 75 : 0, ...more,
});
/** East, in three pieces with a bridge as the second. Its edges are 7.4 from its middle. */
const highway = [row(1, [-200, 0], [-20, 0], 4), row(2, [-20, 0], [60, 0], 4), row(3, [60, 0], [200, 0], 4)];
/** 75 long at a small angle. With both signs 1 it lies south of the highway and runs down to the east, and its near corner is on the edge at 0. */
const ramp = (x: 1 | -1, z: 1 | -1, more: Partial<OverpassRow> = {}, out = 0) => row(10, [x * -.616, z * (9.512 + out)], [x * 71.384, z * (30.512 + out)], 1, more);
const at = (x: number, z: number) => ({ x: expect.closeTo(x), z: expect.closeTo(z) });

it('is a ramp with one lane, saved or not', () => {
  expect([1, 2, 4].map(lanes => isRamp(row(1, [0, 0], [9, 0], lanes)))).toEqual([true, false, false]);
  expect([[{ x: 0, z: 0, look: look(1) }], [{ x: 0, z: 0 }], []].map(points => isRamp({ points: points as OverpassPoint[] }))).toEqual([true, false, false]);
});

describe('the road a ramp leaves', () => {
  it('is the one whose edge its high end is at, whole, and it widens over the last 30 before that', () => {
    const own = ramp(1, 1), [join, ...more] = rampJoins([own, ...highway]);
    expect(more).toEqual([]);
    expect(join).toEqual({ ramp: own, road: expect.objectContaining({ width: 14.8 }), tip: at(-30, 7.4), inner: at(0, 7.4), outer: at(-1.232, 11.624), along: at(1, 0), off: true, end: 0,
      edge: [at(-30, 7.4), at(0, 7.4)].map(p => ({ ...p, y: 9 })), rim: [at(-30, 7.4), at(-1.232, 11.624)].map(p => ({ ...p, y: 9 })) });
    const [{ path }] = savedOverpasses([join.road], []);
    expect([path[0].x, path[path.length - 1].x]).toEqual([-200, 200]);
  });

  it('has cars come down on its right and go up on its left, as they keep right', () => {
    const joins = ([[1, 1], [1, -1], [-1, 1], [-1, -1]] as const).map(([x, z]) => rampJoins([...highway, ramp(x, z)])[0]);
    expect(joins.map(j => j.off)).toEqual([true, false, false, true]);
    expect(joins.map(j => j.tip)).toEqual([at(-30, 7.4), at(-30, -7.4), at(30, 7.4), at(30, -7.4)]);
    expect(joins.map(j => j.outer)).toEqual([at(-1.232, 11.624), at(-1.232, -11.624), at(1.232, 11.624), at(1.232, -11.624)]);
    expect(joins.map(j => j.along.x)).toEqual([1, 1, -1, -1]);
  });

  it('has one lane between two that face each other nearer than both need, as wide as they are, and they meet in its middle', () => {
    // Beside the road, flat: one ends going east at `x`, the next begins there going on east.
    const beside = (id: number, x: number, sign: 1 | -1) => row(id, [x, 9.6], [x + sign * 40, 9.6], 1, { points: JSON.stringify([{ x, z: 9.6, y: 9, eased: true, look: look(1) }, { x: x + sign * 20, z: 9.6, y: 9 }, { x: x + sign * 40, z: 30, y: 6 }]) });
    const joins = (gap: number) => rampJoins([...highway, beside(10, -gap / 2, -1), beside(11, gap / 2, 1)]).map(j => [j.tip.x, j.rim[0].z - j.edge[0].z].map(n => +n.toFixed(1)));
    expect(joins(40)).toEqual([[0, 4.4], [0, 4.4]]);
    // Each to a point of its own with room for both.
    expect(joins(70)).toEqual([[-5, 0], [5, 0]]);
    // One after the other, both the same way.
    expect(rampJoins([...highway, beside(10, -20, 1), beside(11, 25, 1)]).map(j => +(j.rim[0].z - j.edge[0].z).toFixed(1))).toEqual([0, 0]);
    // One on the other side of the road is no neighbor.
    const other = { ...beside(11, 20, 1), points: beside(11, 20, 1).points.toString().replaceAll('9.6', '-9.6') };
    expect(rampJoins([...highway, beside(10, -20, -1), other]).map(j => +Math.abs(j.rim[0].z - j.edge[0].z).toFixed(1))).toEqual([0, 0]);
  });

  it('is found whichever way that runs, and when it was built the other way around', () => {
    const turn = ([x, z]: Place): Place => [.6 * x - .8 * z + 5, .8 * x + .6 * z - 9];
    const slanted = row(1, turn([200, 0]), turn([-200, 0]), 4), own = row(2, turn([-.616, 9.512]), turn([71.384, 30.512]), 1);
    expect(rampJoins([slanted, own])).toEqual([expect.objectContaining({ inner: at(...turn([0, 7.4])), tip: at(...turn([-30, 7.4])), along: at(.6, .8), off: true })]);
  });

  it('is none if there is no road as high right beside it', () => {
    const found = (...rows: OverpassRow[]) => rampJoins(rows).length;
    expect(found(...highway, ramp(1, 1))).toBe(1);
    expect([found(ramp(1, 1)), found(...highway, ramp(1, 1, { height: 8 })), found(...highway, ramp(1, 1, {}, .1)), found(...highway, ramp(1, 1, {}, -.1))]).toEqual([0, 0, 0, 0]);
    // Past its end, on both ends.
    expect([found(row(1, [-200, 0], [-1, 0], 4), ramp(1, 1)), found(row(1, [1, 0], [200, 0], 4), ramp(1, 1))]).toEqual([0, 0]);
    // Another ramp is no road to leave, and neither is one that bends.
    expect(found(row(1, [-200, 0], [200, 0], 1, { width: 14.8 }), ramp(1, 1))).toBe(0);
    expect(found({ ...highway[0], points: [{ x: -200, z: 0 }, { x: 0, z: 40 }, { x: 200, z: 0 }] }, ramp(1, 1))).toBe(0);
    expect(rampJoins(highway)).toEqual([]);
  });
});

describe('the open side of a road', () => {
  const span = (from: number, to: number, side: number) => ({ from: expect.closeTo(from), to: expect.closeTo(to), side });

  it('is where a ramp widens beside it, on that side', () => {
    const joins = rampJoins([...highway, ramp(1, 1), ramp(-1, -1)]), whole = row(9, [-200, 0], [200, 0], 4);
    expect(openings(whole, joins)).toEqual([span(170, 200, 1), span(200, 230, -1)]);
    expect(openings(row(9, [200, 0], [-200, 0], 4), joins)).toEqual([span(200, 230, -1), span(170, 200, 1)]);
  });

  it('is shared by the pieces of a highway, each with its own part', () => {
    const joins = rampJoins([...highway, ramp(1, 1)]);
    expect(highway.map(piece => openings(piece, joins))).toEqual([[span(170, 180, 1)], [span(0, 20, 1)], []]);
  });

  it('is on no other road, and not on the ramp itself', () => {
    const own = ramp(1, 1), joins = rampJoins([...highway, own]);
    expect([own, row(9, [-200, 0], [200, 0], 4, { height: 12 }), row(9, [-200, 3], [200, 3], 4)].map(r => openings(r, joins))).toEqual([[], [], []]);
    expect(openings({ ...highway[0], points: [{ x: 0, z: 0 }] }, joins)).toEqual([]);
  });

  it('leaves a wall before, between and after its openings', () => {
    const open = [{ from: 70, to: 100, side: 1 }, { from: 20, to: 40, side: 1 }, { from: 0, to: 30, side: -1 }];
    expect(closedParts(100, open, 1)).toEqual([[0, 20], [40, 70]]);
    expect(closedParts(100, open, -1)).toEqual([[30, 100]]);
    expect(closedParts(100, [], 1)).toEqual([[0, 100]]);
  });

  it('has its wall end right there, and not at the next place along the road', () => {
    expect(placesIn([0, 10, 20, 30, 40], [12, 30])).toEqual([12, 20, 30]);
    expect(placesIn([0, 10, 20], [0, 20])).toEqual([0, 10, 20]);
    expect(placesIn([0, 100], [40, 60])).toEqual([40, 60]);
  });
});
