// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { generateCity } from '..';
import { streetSurfaces } from '../../utils/junctions';
import { metropolisTurns } from '../metropolis';
import { seededRng } from '../rng';
import type { GenerateCityContext, RoadSegment } from '../types';
import { segmentCrossing, submergedSpans, type Polygon } from '../water';
import { generateWater } from '../waterGen';
import { dryStreets, joinEnds } from '../v2/roads/deadEnds';
import { distance, gap, segment, streetGraph, type Point } from '../v2/roads/network';

const road = (x1: number, z1: number, x2: number, z2: number, width = 5): RoadSegment => ({ x1, z1, x2, z2, width });
const path = (width: number, ...points: [number, number][]) =>
  points.slice(1).map(([x, z], i) => road(points[i][0], points[i][1], x, z, width));
const rules = {
  sidewalk: 1.5, minSpacing: 16, reach: 90, reserved: [] as RoadSegment[], water: [] as Polygon[],
  clear: (part: RoadSegment) => part.width !== -1, blocked: (part: RoadSegment) => part.width === -1, met: (p: Point) => p.x === Infinity,
};
const nodes = (roads: RoadSegment[]) => [...new Set(streetGraph(roads).edges.flatMap(e => [e.a, e.b]))];
const open = (roads: RoadSegment[]) => nodes(roads).filter(p => p.arms.length === 1).map(({ x, z }) => [+x.toFixed(2), +z.toFixed(2)]);
const arms = (roads: RoadSegment[], x: number, z: number) => nodes(roads).find(p => distance(p, { x, z }) < .01)?.arms.length;
const length = (roads: RoadSegment[]) => roads.reduce((sum, r) => sum + Math.hypot(r.x2 - r.x1, r.z2 - r.z1), 0);
/** Clear unless it comes this close to a point. */
const around = (x: number, z: number, room: number) => (part: RoadSegment) => gap({ x, z }, part) > room;

// A block of streets to start from, 200 by 200, with nothing open.
const block = path(5, [-100, -100], [100, -100], [100, 100], [-100, 100], [-100, -100]);

describe('streets that would run over the water', () => {
  // A river that leaves the map at z = 0.
  const river = [{ points: [{ x: -20, z: -60 }, { x: 20, z: -60 }, { x: 30, z: 0 }, { x: -10, z: 0 }] }];

  it.each([['along the edge of the map', road(-90, 0, 80, 0)], ['the other way around', road(80, 0, -90, 0)]])(
    'stop on both banks of a river\'s mouth, %s', (_, street) => {
      const parts = dryStreets([street], river).sort((p, q) => Math.min(p.x1, p.x2) - Math.min(q.x1, q.x2));
      expect(parts.map(r => [r.x1, r.x2].sort((p, q) => p - q))).toEqual([[-90, -10], [30, 80]]);
      expect(parts.every(r => r.width === 5 && r.z1 === 0 && r.z2 === 0)).toBe(true);
    });

  it('stop at the water when they cross it inland', () => {
    const parts = dryStreets([road(-90, -60 + 1e-9, 80, -60 + 1e-9), road(-90, -30, 80, -30)], river);
    expect(parts.slice(-2).map(r => [r.x1, r.x2])).toEqual([[-90, -15], [25, 80]]);
  });

  it('keep only what is dry when they start or end in the river\'s mouth', () => {
    expect(dryStreets([road(0, 0, 80, 0), road(-5, 0, 25, 0), road(-90, 0, 10, 0)], river)).toEqual([road(30, 0, 80, 0), road(-90, 0, -10, 0)]);
  });

  it('stay as they are beside it, up to it and past it', () => {
    const roads = [road(-90, 2, 80, 2), road(-90, -30, -15, -30), road(30, 0, 80, 0), road(-90, 0, -10, 0), road(0, 0, 0, 40)];
    const dry = dryStreets(roads, river);
    expect(dry).toHaveLength(roads.length);
    dry.forEach((r, i) => expect(r).toBe(roads[i]));
    expect(dryStreets([road(-90, 0, 80, 0)], [])).toHaveLength(1);
  });
});

describe('a dead end goes on', () => {
  it.each([20, 5])('to the edge street, where the two make a corner (it stops at %i)', tip => {
    // The waterfront stops short of the edge of the map, and the edge street runs on to the bank.
    const roads = [...path(5, [-100, 100], [-100, 0], [tip, 0]), ...path(6, [-100, 100], [0, 100], [6, 60], [0, 30])];
    const result = joinEnds(roads, [], rules);
    expect(open(result.roads)).toEqual([]);
    expect(result.added).toHaveLength(1);
    const [{ x1, z1, x2, z2, width }] = result.added;
    expect([x1, z1, z2, width]).toEqual([0, 30, 0, 6]);
    expect(x2).toBeCloseTo(-6);
    expect(arms(result.roads, x2, 0)).toBe(2);
    expect(length(result.gone)).toBeCloseTo(tip - x2);
  });

  it('straight ahead, along its own line, when that is no farther', () => {
    const { roads, added } = joinEnds([...block, road(-100, -20, 80, 10)], [], rules);
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({ x1: 80, z1: 10, x2: 100, width: 5 });
    // Not a little bend to meet it square.
    expect(added[0].z2).toBeCloseTo(10 + 20 / 6);
    expect(open(roads)).toEqual([]);
  });

  it('to the street it was heading for, not a nearer one beside it', () => {
    const { added } = joinEnds([...block, road(-100, 65, 72, 65)], [], rules);
    expect(added[0]).toMatchObject({ x2: 100 });
    // Unless that one is much nearer.
    expect(joinEnds([...block, road(-100, 80, 50, 80)], [], rules).added[0]).toMatchObject({ z2: 100 });
  });

  it('straight on to a street that leans a little, and with a bend to one that leans a lot', () => {
    const lean = (top: number, bottom: number) => {
      const [{ x1, z1, x2, z2 }] = joinEnds([...path(5, [-100, -100], [top, -100], [bottom, 100], [-100, 100], [-100, -100]),
        road(-100, 0, 40, 0)], [], rules).added;
      const run = Math.hypot(x2 - x1, z2 - z1), other = Math.hypot(top - bottom, 200);
      return { z2, sharp: Math.abs((x2 - x1) * (bottom - top) + (z2 - z1) * 200) / run / other };
    };
    expect(lean(100, 40).z2).toBeCloseTo(0);
    const { z2, sharp } = lean(180, -20);
    expect(z2).toBeGreaterThan(0);
    expect(sharp).toBeLessThan(.6);
  });

  it('to another dead end, with one piece between the two', () => {
    const { roads, added } = joinEnds([...block, road(-100, 0, -20, 0), road(20, 4, 100, 4)], [], rules);
    expect(added).toHaveLength(1);
    expect(length(added)).toBeCloseTo(Math.hypot(40, 4));
    expect(open(roads)).toEqual([]);
  });

  it('but never so far that it is another part of town', () => {
    const far = [...path(5, [-100, -100], [300, -100], [300, 100], [-100, 100], [-100, -100]), road(-100, 0, 100, 0)];
    expect(joinEnds(far, [], { ...rules, reach: 90 }).added).toEqual([]);
    expect(joinEnds(far, [], { ...rules, reach: 210 }).added).toHaveLength(1);
    // Nor to a far part of a street that is near.
    const wall = { ...rules, blocked: (part: RoadSegment) => Math.abs(part.z2) < 30 };
    const roads = [...block, road(-100, 0, 60, 0)];
    expect(joinEnds(roads, [], { ...wall, reach: 45 }).added).toEqual([]);
    expect(joinEnds(roads, [], { ...wall, reach: 55 }).added).toHaveLength(1);
  });

  it('to a corner or junction straight ahead, though one street there leans its way', () => {
    const { added } = joinEnds([...block, road(100, 0, 60, 100), road(-100, 0, 60, 0)], [], rules);
    expect(added).toEqual([road(60, 0, 100, 0)]);
  });

  it('but not to another dead end where the two would double back', () => {
    const { roads } = joinEnds([...block, road(-100, 0, 0, 0), road(-1.4, 100, 30, 0)], [], rules);
    expect(arms(roads, 30, 0)).toBeUndefined();
    expect(open(roads)).toEqual([]);
  });

  it('to a street that another dead end has only just gone on to', () => {
    // The first one can only reach what the second one adds.
    const blocked = (p: RoadSegment) => p.x1 < -12 && (p.z2 > 99 || p.z2 < 30);
    const { added, gone } = joinEnds([...block, road(-100, 80, -40, 80), road(-10, -100, -10, 20)], [], { ...rules, blocked });
    expect(added[0]).toEqual(road(-10, 20, -10, 100));
    expect(added[1]).toMatchObject({ x1: -40, z1: 80, x2: -10 });
    expect(added).toHaveLength(2);
    expect(gone).toEqual([]);
  });

  it('around a building, and away from the water', () => {
    const roads = [...block, road(-100, 0, 60, 0)];
    for (const part of ['blocked', 'clear'] as const) {
      const near = around(80, 0, 6), check = part === 'clear' ? near : (r: RoadSegment) => !near(r);
      const result = joinEnds(roads, [], { ...rules, [part]: check });
      expect(result.added).toHaveLength(1);
      expect(near(result.added[0])).toBe(true);
      expect(open(result.roads)).toEqual([]);
    }
  });

  it('before its end, where the end itself is hemmed in', () => {
    const { roads, added, gone } = joinEnds([...block, road(-100, 60, 40, 60)], [], { ...rules, clear: around(40, 60, 7) });
    expect(added).toHaveLength(1);
    expect(added[0].x1).toBe(32);
    expect(gone).toEqual([road(32, 60, 40, 60)]);
    expect(open(roads)).toEqual([]);
    // Any farther back it would be a different street.
    expect(joinEnds([...block, road(-100, 60, 40, 60)], [], { ...rules, clear: around(40, 60, 30) }).added).toEqual([]);
  });

  it('from its very end when turning off sooner would save little', () => {
    // It leans away from the street beside it, so that one was nearer a while back.
    const { added, gone } = joinEnds([...block, ...path(5, [-100, -60], [87, -18], [75, 20])], [], rules);
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({ x1: 75, z1: 20, x2: 100 });
    expect(gone).toEqual([]);
  });

  it('without crossing or crowding another street on the way', () => {
    // A bridge's lead stands between this end and the street ahead.
    const link = road(80, -40, 80, 100);
    const { added } = joinEnds([...block, road(-100, 0, 60, 0)], [link], rules);
    for (const part of added) {
      expect(segmentCrossing(part, link)).toBeNull();
      expect(Math.min(gap({ x: part.x1, z: part.z1 }, link), gap({ x: part.x2, z: part.z2 }, link))).toBeGreaterThanOrEqual(8);
    }
  });

  it('with room for its own junction', () => {
    // A side street comes in 8 away from the spot straight ahead.
    const { added } = joinEnds([...block, road(100, 8, 160, 8), road(160, 8, 160, 100), road(160, 100, 100, 100), road(-100, 0, 40, 0)], [], rules);
    expect(added).toHaveLength(1);
    expect(Math.abs(added[0].z2 - 8) < .01 || Math.abs(added[0].z2 - 8) >= 16).toBe(true);
  });

  it('never back the way it came', () => {
    // The nearest street is behind it.
    const roads = [...block, ...path(5, [-100, 60], [-60, 60], [-60, -60], [-70, -60])];
    const [part] = joinEnds(roads, [], rules).added;
    expect(part.x2).toBeLessThanOrEqual(-70);
  });
});

describe('a street that stops just short', () => {
  const near = (z: number, tip: number) => [...block, road(-100, z, tip, z)];

  it('meets it, whatever stands beside the two', () => {
    const { roads, added } = joinEnds(near(0, 95), [], { ...rules, blocked: () => true });
    expect(added).toEqual([road(95, 0, 100, 0)]);
    expect(open(roads)).toEqual([]);
    // Farther off there is room for a building.
    expect(joinEnds(near(0, 85), [], { ...rules, blocked: () => true }).added).toEqual([]);
    // Nor by turning off where it was closer, before it bent away.
    const away = path(5, [-100, -60], [94.2, 10], [89, 40]);
    expect(joinEnds([...block, ...away], [], { ...rules, blocked: () => true }).added).toEqual([]);
  });

  it('meets it right beside another junction', () => {
    expect(joinEnds([...near(0, 95), road(100, 5, 180, 5), road(180, 5, 180, 100), road(180, 100, 100, 100)], [], rules).added)
      .toEqual([road(95, 0, 100, 0)]);
  });

  it('meets it on the bank, but never over the water', () => {
    const pond = (z: number) => [{ points: [{ x: 90, z }, { x: 99, z }, { x: 99, z: z + 9 }, { x: 90, z: z + 9 }] }];
    const at = (z: number) => joinEnds(near(0, 95), [], { ...rules, clear: () => false, water: pond(z) }).added;
    expect(at(.1)).toEqual([road(95, 0, 100, 0)]);
    expect(at(-4)).toEqual([]);
    // Nor along its edge, where a river leaves the map.
    expect(at(0)[0].z2).toBeLessThan(0);
  });
});

describe('a dead end is cut back', () => {
  const nowhere = { ...rules, blocked: () => true };

  it('to its last junction, bends and all, when there is no way on', () => {
    const tail = path(5, [0, 100], [0, 60], [30, 30], [30, 0]);
    const { roads, gone, added } = joinEnds([...block, ...tail], [], nowhere);
    expect(roads).toEqual(block);
    expect(length(gone)).toBeCloseTo(length(tail));
    expect(added).toEqual([]);
  });

  it('and leaves the rest of the same street alone', () => {
    const { roads, gone } = joinEnds([...block, road(0, -100, 0, 100), road(-100, 0, 40, 0)], [], nowhere);
    expect(gone).toEqual([road(0, 0, 40, 0)]);
    expect(roads).toContainEqual(road(-100, 0, 0, 0));
    expect(roads).toContain(block[0]);
  });

  it('when it is only a stub past a junction, even with a street ahead', () => {
    const stub = (size: number) => joinEnds([...block, road(0, -100, 0, 100), road(-100, 0, size, 0)], [], rules);
    expect(stub(15).added).toEqual([]);
    expect(stub(15).gone).toEqual([road(0, 0, 15, 0)]);
    expect(stub(17).added).toHaveLength(1);
  });

  it('when it only pokes out of a junction, and not carried on to the street beside it', () => {
    const poke = (size: number) => joinEnds([...block, road(90, -100, 90, 100), road(-100, 0, 90 + size, 0)], [], rules);
    expect(poke(7)).toMatchObject({ added: [], gone: [road(90, 0, 97, 0)] });
    expect(poke(8.5).added).toEqual([road(98.5, 0, 100, 0)]);
  });

  it('before another street goes on to what is only a stub', () => {
    const { added, gone } = joinEnds([...block, road(0, -100, 0, 100), road(0, 0, 12, 0), road(100, 0, 50, 0)], [], rules);
    expect(gone).toEqual([road(0, 0, 12, 0)]);
    expect(added).toEqual([road(50, 0, 0, 0)]);
  });

  it('the shortest first, so a street that forks at its end keeps the longer arm', () => {
    const { added, gone } = joinEnds([...block, road(20, 0, 32, 8), road(20, 0, 24, 5), road(-100, 0, 20, 0)], [], rules);
    expect(gone).toEqual([road(20, 0, 24, 5)]);
    expect(added[0]).toMatchObject({ x1: 32, z1: 8 });
  });

  it('but not off a bridge, which always comes down on a street', () => {
    const link = road(-60, 0, -20, 0), off = path(5, [-20, 0], [20, 0], [20, 30]);
    const { roads, gone } = joinEnds(off, [link], nowhere);
    expect(roads).toBe(off);
    expect(gone).toEqual([]);
  });
});

describe('what joining dead ends leaves alone', () => {
  it('a plan without any', () => {
    expect(joinEnds(block, [], rules)).toEqual({ roads: block, gone: [], added: [] });
    expect(joinEnds(block, [], rules).roads).toBe(block);
  });

  it('an end that meets a road already on the map', () => {
    const roads = [...block, road(100, 0, 140, 0)];
    expect(joinEnds(roads, [], { ...rules, met: p => p.x === 140 }).roads).toBe(roads);
    expect(joinEnds(roads, [], rules).roads).not.toBe(roads);
  });

  it('the lead onto a bridge, and the deck', () => {
    const link = road(0, 100, 0, 130), deck = road(0, 130, 0, 200);
    const result = joinEnds(block, [link], { ...rules, reserved: [link, deck] });
    expect(result.roads).toBe(block);
    // Nothing is carried on to one either.
    const beside = [...block, road(-100, 120, -10, 120), road(-100, 100, -100, 120)];
    for (const r of joinEnds(beside, [link], { ...rules, reserved: [link, deck] }).added) expect(segmentCrossing(r, link)).toBeNull();
  });

  it('comes to an end where streets miss each other by a hair', () => {
    // Two ends at one spot, and a street that passes them at a thousandth.
    const hair = [road(-60, 0, 40, .0012), road(40.0009, 0, 40, 60), road(39.9995, -.0011, 100, -50), road(40, -80, 40, -.0008), road(0, .0009, 0, 70)];
    const { roads } = joinEnds([...block, ...hair], [], rules);
    expect(open(roads)).toEqual([]);
    // Two streets that cross and stop a few thousandths past each other.
    expect(open(joinEnds([...block, road(-100, 0, 40, 0), road(60, -100, 39.997, .004)], [], rules).roads)).toEqual([]);
  });
});

it('tells the planner about the streets it carries on and cuts back', () => {
  const bounds = { min: { x: -100, z: -100 }, max: { x: 100, z: 100 } }, bank = path(6, [-100, 40], [0, 50], [60, 40]);
  const plan = (context: Partial<GenerateCityContext> = {}) => metropolisTurns([...block, ...bank], 1.5, [],
    { locations: [], roads: [], ...context }, [], bounds, undefined, streetSurfaces);
  const onward = plan();
  expect(open(onward.pavement)).toEqual([]);
  expect(open(onward.streets)).toEqual([]);
  // All the way across to the street at x = 100, 40 on.
  expect(onward.pavement.some(r => Math.min(r.x1, r.x2) < 61 && Math.max(r.x1, r.x2) === 100 && Math.max(r.z1, r.z2) < 90)).toBe(true);
  // Old buildings on every side of its end.
  const walls = [[80, 40], [80, 70], [80, 10], [50, 70], [50, 10]].map(([x, z], id) =>
    ({ id, x, z, width: 14, depth: 28, rotation: 0 })) as unknown as GenerateCityContext['locations'];
  const back = plan({ locations: walls });
  expect(open(back.pavement)).toEqual([]);
  expect(open(back.streets)).toEqual([]);
  // A road that was here first, which this street meets.
  const met = plan({ roads: [road(60, 40, 60, 44)] });
  expect(open(met.pavement)).toEqual([[60, 40]]);
});

describe('whole METROPOLIS cities', () => {
  const city = (water: 'LAKE' | 'COAST' | 'RIVER', density: 'off' | 'sparse' | 'normal' | 'heavy', seed: number, w: number, h: number,
    context: Partial<GenerateCityContext> = {}) => generateCity({ min: { x: -w / 2, z: -h / 2 }, max: { x: w / 2, z: h / 2 } },
    { layout: 'METROPOLIS', sectionType: 'MIXED', water, overpassDensity: density }, { locations: [], roads: [], ...context }, seededRng(seed));
  /** Ends you could see: not the foot of a bridge, and not within half a unit of the next street. */
  const loose = ({ roads, overpasses }: ReturnType<typeof city>) => {
    const { edges } = streetGraph(roads), feet = overpasses.flatMap(o => [o.points[0], o.points[o.points.length - 1]]);
    return [...new Set(edges.flatMap(e => [e.a, e.b]))].filter(p => p.arms.length === 1 && feet.every(f => distance(f, p) > .05) &&
      edges.every(e => e.id === p.arms[0] || gap(p, segment(e.a, e.b, 0)) > .5));
  };

  it.each([
    ['RIVER', 'sparse', 2349039984, 660.08, 665.07], ['RIVER', 'normal', 3365655589, 475.13, 766.12], ['RIVER', 'off', 4120851264, 501.31, 584.82],
    ['RIVER', 'normal', 3577711367, 622.92, 366.95], ['RIVER', 'heavy', 1106131024, 586.5, 414.67], ['COAST', 'heavy', 1970240453, 862.04, 694.04],
    ['COAST', 'off', 3035501594, 829.47, 650.91], ['LAKE', 'sparse', 2349039984, 480.56, 461.69], ['LAKE', 'off', 1547936863, 340.47, 734.16],
  ] as const)('have no dead end in a %s %s city, and no street in the water (seed %i)', (water, density, seed, w, h) => {
    const result = city(water, density, seed, w, h);
    expect(loose(result).map(({ x, z }) => [x, z])).toEqual([]);
    const wet = generateWater(water, { min: { x: -w / 2, z: -h / 2 }, max: { x: w / 2, z: h / 2 } }, seededRng(seed));
    // Its own shore, which the river's mouth is part of, before the bank is curved.
    for (const r of result.roads) {
      expect(length(submergedSpans(wet, r).map(({ t0, t1 }) => road(r.x1 + (r.x2 - r.x1) * t0, r.z1 + (r.z2 - r.z1) * t0,
        r.x1 + (r.x2 - r.x1) * t1, r.z1 + (r.z2 - r.z1) * t1)))).toBeLessThan(.5);
    }
  });

  it('carry a street on for a whole block where the next one is that far', () => {
    // It stopped at the river, along the edge of the map. It now turns inland, 63 to the next street.
    const { roads } = city('RIVER', 'sparse', 2349039984, 660.08, 665.07);
    expect(roads.some(r => gap({ x: -30.5, z: -300 }, r) < 1)).toBe(true);
  });

  it('have none with an older city still standing either', () => {
    const old = city('LAKE', 'sparse', 3014551171, 642.39, 671.23).buildings.map((b, i) => ({ ...b, id: i + 1 })) as GenerateCityContext['locations'];
    for (const [seed, w, h] of [[4081924705, 343.33, 432.67], [2576183953, 678.05, 566.31]]) {
      expect(loose(city('RIVER', 'heavy', seed, w, h, { locations: old })).map(({ x, z }) => [x, z])).toEqual([]);
    }
  });
});
