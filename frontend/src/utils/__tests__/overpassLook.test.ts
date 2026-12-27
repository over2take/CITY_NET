// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { goesOn, laneCenter, laneLines, overpassLamps, overpassLegs, risen } from '../overpassLook';
import { savedOverpasses, type OverpassRow } from '../overpassHelpers';
import type { RoadSegment } from '../roadHelpers';

/** A raised street 180 long, its middle at 0 on the x axis, turned by `turn` around it. */
const raised = ({ id = 1, turn = 0, height = 9, width = 9, half = 90, x = 0 } = {}): OverpassRow => ({
  id, points: [{ x: x - half * Math.cos(turn), z: -half * Math.sin(turn), eased: true, look: { style: 'plain', sky: 0, banks: [0, 2 * half], walk: true, lanes: 4 } },
    { x: x + half * Math.cos(turn), z: half * Math.sin(turn) }], height, width,
  ramp_length: half * .8, ramp_length_start: half * .8, ramp_length_end: half * .8, pillar_spacing: 16,
});
const street = (x: number, width = 7, slant = 0): RoadSegment => ({ x1: x - slant * 60, z1: -60, x2: x + slant * 60, z2: 60, width });
const pathOf = (row: OverpassRow) => savedOverpasses([row], [])[0].path;
/** Where its legs stand, from its middle. */
const legs = (streets: RoadSegment[], { row = raised(), others = [] }: { row?: OverpassRow; others?: OverpassRow[] } = {}) => {
  const path = pathOf(row), half = Math.hypot(path[0].x - path[path.length - 1].x, path[0].z - path[path.length - 1].z) / 2;
  return overpassLegs(path, row.width, streets, others).at.map(s => Math.round((s - half) * 100) / 100);
};
const lamps = (others: OverpassRow[] = [], row = raised()) => overpassLamps(pathOf(row), row.width, others).map(s => Math.round(s - 90));

describe('the legs of an overpass', () => {
  it('stand on both sides of the street under it, at the edge of its sidewalk, and every 20 from there', () => {
    // Half of a 7 wide street, its sidewalk of 1.5, and a leg.
    expect(legs([street(0)])).toEqual([-46, -26, -6, 6, 26, 46]);
    expect(legs([street(0, 9)])).toEqual([-47, -27, -7, 7, 27, 47]);
  });

  it('go from its middle where nothing passes under it, with one pair there', () => {
    expect(legs([])).toEqual([-40, -20, 0, 20, 40]);
  });

  it('are one at each place under a single lane, where two would stand under more', () => {
    const row = raised({ width: 4.4 }), of = (lanes?: number) => overpassLegs(pathOf(row), 4.4, [], [], lanes);
    expect(of(1)).toEqual({ ...of(4), side: 0 });
    expect(of()).toEqual(of(4));
    expect(of(4).side).toBeGreaterThan(1);
  });

  it('step over another street, and stand past it', () => {
    expect(legs([street(0), street(26)])).toEqual([-46, -26, -6, 6, 32, 52]);
    // Clear of it with both, where it runs at a slant.
    const slanted = legs([street(0, 7, .8)]), nearest = Math.min(...slanted.map(Math.abs));
    expect(nearest).toBeGreaterThan(9);
    expect(nearest).toBeLessThan(12);
  });

  it('none where the road is low, whichever way it runs', () => {
    expect(legs([street(0)], { row: raised({ height: 3 }) })).toEqual([]);
    expect(legs([], { row: raised({ height: 5.5 }) })).toEqual([-20, 0, 20]);
    expect(legs([], { row: raised({ height: 5.5, turn: .7 }) })).toEqual([-20, 0, 20]);
  });

  it('stand on both sides of a street that runs along under it, at the edges of its sidewalk', () => {
    const wide = { ...raised({ width: 14.8 }), points: [{ x: -90, z: 0 }, { x: 90, z: 0 }], ramp_length: 0, ramp_length_start: 0, ramp_length_end: 0 };
    const path = [{ x: -90, y: 9, z: 0 }, { x: 90, y: 9, z: 0 }], along = (z = 0, slant = 0, from = -200, to = 200, width = 9) => ({ x1: from, z1: z, x2: to, z2: z + slant, width });
    const side = (...streets: RoadSegment[]) => +overpassLegs(path, wide.width, streets, []).side.toFixed(2);
    // Half of its 9, the sidewalk of 1.5 and half a leg. In pieces it is the same street.
    expect([side(along()), side(along(0, 0, -200, 10), along(0, 0, 10, 200)), side(along(.3))]).toEqual([6.65, 6.65, 6.95]);
    expect(overpassLegs(path, wide.width, [along()], []).at.map(s => s - 90)).toEqual([-80, -60, -40, -20, 0, 20, 40, 60, 80]);
    // The street that crosses stays free, and so does one along its edge, where no leg can stand.
    expect(overpassLegs(path, wide.width, [along(), street(0)], []).at.map(s => s - 90)).toEqual([-86, -66, -46, -26, -6, 6, 26, 46, 66, 86]);
    expect(overpassLegs(path, wide.width, [along(5)], []).at).toEqual([]);
    // Nothing runs under this: a street past its end, one that crosses it at a slant, a short one at a slant all under it, and none at all.
    for (const streets of [[along(0, 0, -200, -90)], [along(-20, 40)], [along(-4, 8, 0, 6, 4)], []]) expect(side(...streets)).toBeCloseTo(5.33, 2);
  });

  it('stand near an end up in the air too, as near as there is room', () => {
    const level = (length: number, ...streets: RoadSegment[]) => overpassLegs([{ x: 0, y: 9, z: 0 }, { x: length, y: 9, z: 0 }], 14.8, streets, []).at.map(s => +s.toFixed(2));
    // Ten or more from the last pair, or it does without.
    expect(level(60)).toEqual([10, 30, 50]);
    expect(level(64)).toEqual([1.3, 12, 32, 52, 62.7]);
    expect(level(63)).toEqual([1.3, 11.5, 31.5, 51.5, 61.7]);
    expect(level(62)).toEqual([11, 31, 51]);
    // Past a street that crosses there, or before one with no room behind it.
    expect([171, 176].map(x => level(180, street(x)).slice(-1)[0])).toEqual([expect.closeTo(171 + 6, 0), expect.closeTo(176 - 6, 0)]);
    // With no room at all on one half, that half has none, and not one more on the other.
    expect(level(100, ...[54, 64, 74, 84, 94].map(x => street(x)))).toEqual([8, 28, 48]);
    // Only a middle pair on a short one.
    expect([level(20), level(10)]).toEqual([[10], [5]]);
  });

  it('never go down through a lower road, and may stand under a higher one', () => {
    const across = (height: number) => raised({ id: 2, turn: Math.PI / 2, height, half: 60 });
    expect(legs([], { others: [across(5)] })).toEqual([-47, -27, -7, 7, 27, 47]);
    expect(legs([], { others: [across(18)] })).toEqual([-40, -20, 0, 20, 40]);
  });
});

describe('the lamps of an overpass', () => {
  it('are spread evenly, about 52 apart and at least one, and not where it is low', () => {
    // 180 long, then 60, 300 and 580.
    expect(lamps()).toEqual([-60, 0, 60]);
    const long = (half: number) => overpassLamps([{ x: -half, y: 9, z: 0 }, { x: half, y: 9, z: 0 }], 9, []);
    expect(long(10)).toEqual([10]);
    expect(long(30)).toEqual([30]);
    expect(long(150)).toEqual([25, 75, 125, 175, 225, 275]);
    expect(long(290)).toHaveLength(11);
    expect(lamps([], raised({ height: 4 }))).toEqual([0]);
    expect(lamps([], raised({ height: 2 }))).toEqual([]);
  });

  it('are left out where they would reach up into another road, also by an arm', () => {
    const over = (x: number, height = 18) => raised({ id: 2, turn: Math.PI / 2, height, half: 60, x });
    expect(lamps([over(0)])).toEqual([-60, 60]);
    // Half of its 9 with the sidewalk is 6, and an arm reaches 2.35.
    expect(lamps([over(8.5)])).toEqual([-60, 60]);
    expect(lamps([over(9.5)])).toEqual([-60, 0, 60]);
    // One that passes below is in nobody's way.
    expect(lamps([over(0, 5)])).toEqual([-60, 0, 60]);
  });
});

it('goes on where another raised road is as high at the same place', () => {
  const at = (x: number, half: number, height = 9) => raised({ id: 2, x, half, height }), path = [{ x: -30, y: 9, z: 0 }, { x: 30, y: 9, z: 0 }];
  expect(goesOn(path, [at(-60, 30)])).toEqual([true, false]);
  expect(goesOn(path, [at(-60, 30), at(60, 30)])).toEqual([true, true]);
  expect(goesOn(path, [at(60, 30, 6), at(60, 29), at(0, 60)])).toEqual([false, false]);
  expect(goesOn(path, [])).toEqual([false, false]);
});

describe('its lanes', () => {
  it('are as wide as the road allows, on both sides of the wall in the middle', () => {
    expect(laneLines(9, 4)).toEqual([expect.closeTo(2.35)]);
    expect(laneLines(9, 2)).toEqual([]);
    expect(laneLines(16, 8)).toEqual([2.15, 4.1, 6.05].map(n => expect.closeTo(n)));
  });

  it('have a car in the middle of one, the outer one of two for most', () => {
    const slots = (lanes: number) => [0, 1, 2].map(slot => laneCenter(12.4, lanes, slot));
    expect(slots(2)).toEqual([3.2, 3.2, 3.2].map(n => expect.closeTo(n)));
    expect(slots(4)).toEqual([1.7, 4.7, 4.7].map(n => expect.closeTo(n)));
    expect(slots(6)).toEqual([1.2, 3.2, 5.2].map(n => expect.closeTo(n)));
  });

  it('get their walls a little way up', () => {
    expect([0, .05, .35, 1, 1.65, 9].map(risen)).toEqual([0, 0, 0, .5, 1, 1].map(n => expect.closeTo(n)));
  });
});
