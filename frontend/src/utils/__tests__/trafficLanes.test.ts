// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { generateCity } from '../../cityGen';
import { seededRng } from '../../cityGen/rng';
import { approachTraffic, pointToSegmentDist, type OverpassRow } from '../overpassHelpers';
import { laneLines } from '../overpassLook';
import type { RoadSegment } from '../roadHelpers';
import { rampJoins } from '../ramps';
import { laneOffset, rampTraffic, trafficStreets } from '../trafficLanes';

const road = (x1: number, z1: number, x2: number, z2: number, width: number, joined = 1): RoadSegment =>
  ({ x1, z1, x2, z2, width, joined });
// A car is 0.3 wide.
const side = .15;

/** Every spot where the side of a car, in any lane, would be off the pavement. */
function strays(roads: RoadSegment[], pavement: RoadSegment[], landings: { x: number; z: number }[] = []) {
  const found: { x: number; z: number }[] = [];
  let spots = 0;
  for (const street of trafficStreets(roads, pavement, landings)) street.points.slice(1).forEach((b, i) => {
    const a = street.points[i], length = Math.hypot(b.x - a.x, b.z - a.z);
    for (let t = 0; t <= 1; t += Math.min(1, 1.5 / length)) for (const lane of [0, 1, 2]) for (const way of [-1, 1]) {
      const off = laneOffset(street, i, t, lane) * way;
      const x = a.x + (b.x - a.x) * t - (b.z - a.z) / length * off, z = a.z + (b.z - a.z) * t + (b.x - a.x) / length * off;
      spots++;
      if (!pavement.some(r => pointToSegmentDist(x, z, r.x1, r.z1, r.x2, r.z2) <= (r.width ?? 4) / 2 - side + .001)) found.push({ x, z });
    }
  });
  expect(spots).toBeGreaterThan(0);
  return found;
}

describe('cars on an overpass', () => {
  it('move over from the street into the middle of a marked lane as its walls come up', () => {
    const over = { width: 9, marked: { lanes: 4, walls: [0, 1, 1] } }, at = (piece: number, along: number) => [0, 1, 2].map(lane => laneOffset(over, piece, along, lane));
    // On the street as on any other.
    expect(at(0, 0)).toEqual([0, 1, 2].map(lane => laneOffset({ width: 9 }, 0, 0, lane)));
    expect(at(1, .5)).toEqual([1.275, 3.425, 3.425].map(n => expect.closeTo(n)));
    expect(at(0, .5)).toEqual([1.3125, 2.9275, 3.4675].map(n => expect.closeTo(n)));
  });

  it.each([7, 9])('keep off its walls, its lines and its sidewalks at %s wide', width => {
    for (const lane of [0, 1, 2]) {
      const off = laneOffset({ width, marked: { lanes: 4, walls: [1, 1] } }, 0, .5, lane);
      for (const line of [.2, ...laneLines(width, 4), width / 2]) expect(Math.abs(off - line)).toBeGreaterThan(side + .5);
    }
  });
});

it('has the cars of a ramp go one way, down from the lane beside it or up into that', () => {
  const row = (from: number[], to: number[], lanes: number | undefined, width: number): OverpassRow => ({ id: width, height: 9, width, pillar_spacing: 20, ramp_length: 0, ramp_length_start: 0, ramp_length_end: 0,
    points: [{ x: from[0], z: from[1], ...(lanes ? { look: { style: 'plain', sky: 0, banks: [0, 75], walk: false, lanes } } : {}) }, { x: to[0], z: to[1] }] });
  // They part from it at 0, and start to widen 30 before that.
  const cars = (x: number, z: number, lanes?: number) => rampTraffic(rampJoins([row([-200, 0], [200, 0], lanes, 14.8), row([x * -.616, z * 9.512], [x * 71.384, z * 30.512], 1, 4.4)])[0]);
  const outer = laneOffset({ width: 14.8, marked: { lanes: 4, walls: [1, 1] } }, 0, .5, 2), at = (px: number, pz: number) => ({ x: expect.closeTo(px), z: expect.closeTo(pz) });
  expect(outer).toBeCloseTo(5.6);
  expect(cars(1, 1, 4)).toEqual({ way: 1, lane: [at(-60, outer), at(-30, outer)] });
  expect(cars(-1, -1, 4)).toEqual({ way: 1, lane: [at(60, -outer), at(30, -outer)] });
  expect(cars(1, -1, 4)).toEqual({ way: -1, lane: [at(-60, -outer), at(-30, -outer)] });
  expect(cars(-1, 1, 4)).toEqual({ way: -1, lane: [at(60, outer), at(30, outer)] });
  // From a road with one lane each way.
  expect(cars(1, 1)).toEqual({ way: 1, lane: [at(-60, 3.8), at(-30, 3.8)] });
});

describe('cars on a street that changes width', () => {
  it.each([[6, 4], [4, 6], [9, 5]])('stay on the pavement from %s to %s wide', (first, then) => {
    const roads = [road(0, 0, 40, 0, first), road(40, 0, 80, 10, then), road(80, 10, 120, 10, first)];
    expect(trafficStreets(roads, roads, [])).toHaveLength(1);
    expect(strays(roads, roads)).toEqual([]);
  });

  it('use the room again where it is wide', () => {
    const [street] = trafficStreets([road(0, 0, 40, 0, 6), road(40, 0, 80, 0, 6), road(80, 0, 120, 0, 4)],
      [], []);
    expect(laneOffset(street, 0, 0, 2)).toBeCloseTo(.39 * 6);
    expect(laneOffset(street, 1, .5, 2)).toBeCloseTo(.39 * 5);
    expect(laneOffset(street, 2, 1, 2)).toBeCloseTo(.39 * 4);
  });

  it('go by one width on an older map, as its pavement does', () => {
    const [street] = trafficStreets([road(0, 0, 40, 0, 6, 0), road(40, 0, 80, 0, 4, 0)], [], []);
    expect(street).toMatchObject({ width: 6 });
    expect(street.widths).toBeUndefined();
    expect([0, 1, 2].map(lane => laneOffset(street, 0, .5, lane))).toEqual([.15 * 6, .27 * 6, .39 * 6]);
  });

  it('narrow at the foot of a bridge on an older map too', () => {
    // The link runs from the junction at 0, 0 to the foot of the bridge at 0, 5.
    const all = [road(0, 0, 0, 5, 5, 0), road(-40, 0, 0, 0, 6, 0), road(-80, 0, -40, 0, 4, 0)];
    const [street] = trafficStreets(all.slice(1), all, [{ x: 0, z: 5 }]);
    expect(street.widths).toEqual([4, 4, 6]);
  });
});

it.each([['RIVER', 2349039984, 660.08, 665.07], ['LAKE', 2349039984, 480.56, 461.69], ['COAST', 3058693638, 387.21, 343.23]] as const)(
  'no car leaves the road anywhere in a %s city', (water, seed, w, h) => {
    const { roads, overpasses } = generateCity({ min: { x: -w / 2, z: -h / 2 }, max: { x: w / 2, z: h / 2 } },
      { layout: 'METROPOLIS', sectionType: 'MIXED', water, overpassDensity: 'sparse' }, { locations: [], roads: [] }, seededRng(seed));
    const bridges = new Set(overpasses.flatMap(o => approachTraffic(o.points, roads).used));
    expect(strays(roads.filter(r => !bridges.has(r)), roads, overpasses.flatMap(o => o.points))).toEqual([]);
  });
