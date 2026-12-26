// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { laneLines } from '../../utils/overpassLook';
import { heading, laneOffset, lengths, network, ON_STREET, spot, type Deck, type Road } from '../network';

const road = (x1: number, z1: number, x2: number, z2: number, width = 6): Road => ({ x1, z1, x2, z2, width });
/** How many streets meet at each place, the most first. */
const meets = (roads: Road[], decks: Deck[] = []) => network(roads, decks).hubs.map(h => h.arms.length).sort((a, b) => b - a);

/** A roundabout of 12 pieces around 0, 0, with a street from each side. */
const ring = (r = 14, width = 5) => [
  ...Array.from({ length: 12 }, (_, i) => [i, i + 1].map(k => k * Math.PI / 6)).map(([a, b]) => road(r * Math.cos(a), r * Math.sin(a), r * Math.cos(b), r * Math.sin(b), width)),
  road(r, 0, 120, 0), road(-r, 0, -120, 0), road(0, r, 0, 120), road(0, -r, 0, -120)];

describe('the streets as the cars see them', () => {
  it('meet where the roads on the map cross, and where one ends on another', () => {
    expect(meets([road(-50, 0, 50, 0), road(0, -50, 0, 50)])).toEqual([4, 1, 1, 1, 1]);
    expect(meets([road(-50, 0, 50, 0), road(0, 0, 0, 50)])).toEqual([3, 1, 1, 1]);
    // Drawn by hand it stops a little short, or goes a little over.
    for (const z of [2.5, -2.5]) expect(meets([road(-50, 0, 50, 0), road(0, z, 0, 50)]), String(z)).toEqual([3, 1, 1, 1]);
    expect(meets([road(-50, 0, 50, 0), road(0, 4, 0, 50)])).toEqual([1, 1, 1, 1]);
    // An end that already meets another road stays where that is.
    expect(meets([road(-50, 0, 50, 0), road(0, 2, 0, 50), road(0, 2, 30, 40)])).toEqual([1, 1, 1, 1]);
  });

  it('are one street from end to end, whatever pieces it is saved in', () => {
    const [street, ...more] = network([road(0, 0, 40, 0), road(80, 10, 40, 0), road(80, 10, 120, 10), road(40, 0, 0, 0)], []).streets;
    expect(more).toEqual([]);
    expect(street.length).toBeCloseTo(80 + Math.hypot(40, 10));
    // A loop with no corner is one too.
    expect(network([road(0, 0, 40, 0), road(40, 0, 40, 40), road(40, 40, 0, 0)], []).streets).toHaveLength(1);
  });

  it('finds the same ones however far apart they are', () => {
    const roads = Array.from({ length: 30 }, (_, i) => [road(-500, i * 34 - 500, 500, i * 34 - 500), road(i * 34 - 500, -500, i * 34 - 500, 500)]).flat();
    expect(network(roads, []).hubs.filter(h => h.arms.length === 4)).toHaveLength(29 * 29);
  });

  it('have more lanes where they are wider, on the right, and stop short of a corner', () => {
    const lanes = (width: number) => network([road(0, 0, 60, 0, width)], []).streets[0].lanes;
    expect([4, 6, 9].map(w => lanes(w).length)).toEqual([2, 4, 6]);
    // Going east, the right side is where z is more.
    for (const { dir, line } of lanes(6)) expect(Math.sign(line[0].z)).toBe(dir);
    for (const lane of network([road(-50, 0, 50, 0, 8), road(0, -50, 0, 50, 4)], []).streets.flatMap(s => s.lanes)) {
      const [first, last] = [lane.line[0], lane.line[lane.line.length - 1]];
      for (const p of [first, last]) expect(Math.max(Math.abs(p.x) - 2, Math.abs(p.z) - 4)).toBeGreaterThan(0);
      expect(first.y).toBe(ON_STREET);
    }
  });

  it('are one place where two corners have no room between them', () => {
    expect(meets([road(-50, 0, 50, 0), road(-3, 0, -3, 50), road(3, 0, 3, -50)])).toEqual([4, 1, 1, 1, 1]);
    expect(meets([road(-50, 0, 50, 0), road(-15, 0, -15, 50), road(15, 0, 15, -50)])).toEqual([3, 3, 1, 1, 1, 1]);
  });

  it('go one way around a roundabout, against the clock from above, in both of its lanes', () => {
    const net = network(ring(), []), around = net.streets.filter(s => s.ring >= 0);
    expect([net.rings, around.length]).toEqual([1, 4]);
    for (const { lanes } of around) {
      expect(lanes).toHaveLength(2);
      for (const { line } of lanes) {
        const p = line[1], way = heading(line.slice(1), false);
        // On the map x goes right and z goes down.
        expect(p.x * way.z - p.z * way.x).toBeLessThan(0);
      }
      // One on each side of the line in the middle, the first inside. The road is 5 wide.
      const [inner, outer] = lanes.map(({ line }) => Math.hypot(line[1].x, line[1].z));
      expect([inner, outer]).toEqual([12.85, 15.15].map(r => expect.closeTo(r, 0)));
      expect(outer - inner).toBeCloseTo(2.3, 1);
    }
    // A narrow one has one.
    expect(network(ring(14, 3), []).streets.filter(s => s.ring >= 0).map(s => s.lanes.length)).toEqual([1, 1, 1, 1]);
    // Half of one is a bend like any other.
    expect(network(ring().slice(0, 6), []).rings).toBe(0);
  });
});

describe('a raised road among them', () => {
  const path = [{ x: 0, y: .18, z: 0 }, { x: 40, y: 9, z: 0 }, { x: 100, y: 9, z: 0 }, { x: 140, y: .18, z: 0 }];
  it('meets the street at its feet, there or in the middle of one, and nothing under it', () => {
    const roads = [road(-50, 0, 0, 0), road(140, -50, 140, 50), road(70, -50, 70, 50)];
    expect(meets(roads, [{ path, width: 6 }])).toEqual([3, 1, 1, 1, 1, 1]);
    const over = network(roads, [{ path, width: 6 }]).streets.find(s => s.high)!;
    expect(over.length).toBeGreaterThan(190);
    // Up there it is on the road, and on the street again past its foot.
    for (const { line } of over.lanes) for (const p of line) if (p.x >= 40 && p.x <= 100) expect(p.y).toBe(9); else if (p.x <= 0) expect(p.y).toBeCloseTo(ON_STREET);
  });

  it('that stays up at an end meets only what has the same name there', () => {
    const roads = [road(-50, 0, 50, 0)], high = path.slice(1, 3);
    expect(meets(roads, [{ path: high, width: 6, ends: ['a', 'b'] }])).toEqual([1, 1, 1, 1]);
    // Nor a street that ends right under it.
    expect(meets([road(-50, 0, 40, 0)], [{ path: high, width: 6, ends: ['a', 'b'] }])).toEqual([1, 1, 1, 1]);
    const ramp: Deck = { path: [{ x: 100, y: 9, z: 0 }, { x: 160, y: .18, z: 20 }], width: 4, way: 1, ends: ['b', null] };
    expect(meets([], [{ path: high, width: 6, ends: ['a', 'b'] }, ramp])).toEqual([2, 1, 1]);
    expect(network([], [ramp]).streets[0].lanes.map(l => [l.dir, l.line[0].x < l.line[1].x])).toEqual([[1, true]]);
    expect(network([], [{ ...ramp, way: -1 }]).streets[0].lanes.map(l => [l.dir, l.line[0].x < l.line[1].x])).toEqual([[-1, false]]);
  });

  it('has its cars in the middle of a marked lane as the walls come up', () => {
    const at = (wall: number, slot: number) => laneOffset({ width: 9, lanes: 4, wall }, slot, 2);
    expect([at(0, 0), at(0, 1)]).toEqual([0, 1].map(slot => laneOffset({ width: 9, wall: 0 }, slot, 2)));
    expect([at(1, 0), at(1, 1)]).toEqual([1.275, 3.425].map(n => expect.closeTo(n)));
    expect(at(.5, 1)).toBeCloseTo((at(0, 1) + at(1, 1)) / 2);
    for (const width of [7, 9, 14.8]) for (const slot of [0, 1]) for (const line of [.2, ...laneLines(width, 4), width / 2])
      expect(Math.abs(laneOffset({ width, lanes: 4, wall: 1 }, slot, 2) - line)).toBeGreaterThan(.65);
    const lanes = network([], [{ path, width: 9, lanes: 4, walls: [0, 1, 1, 0] }]).streets[0].lanes;
    expect(lanes.map(l => Math.abs(l.line[1].z))).toEqual([1.275, 3.425, 1.275, 3.425].map(n => expect.closeTo(n, 1)));
  });
});

it('says where along a line something is', () => {
  const line = [{ x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }, { x: 10, y: 0, z: 10 }];
  expect(lengths(line)).toEqual([0, 10, 20]);
  expect(spot(line, lengths(line), 15)).toMatchObject({ x: 10, z: 5, dx: 0, dz: 1, piece: 2 });
  expect(spot(line, lengths(line), 99)).toMatchObject({ x: 10, z: 10 });
});
