// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { generateCity } from '..';
import { streetSurfaces } from '../../utils/junctions';
import { metropolisTurns } from '../metropolis';
import { seededRng } from '../rng';
import type { GenerateCityContext, RoadSegment } from '../types';
import { distance, streetGraph } from '../v2/roads/network';
import { segmentCrossing } from '../water';
import { dropTwins, meetEnds, oneStreet, withoutStreets } from '../v2/roads/twins';

const road = (x1: number, z1: number, x2: number, z2: number, width = 5): RoadSegment => ({ x1, z1, x2, z2, width });
const path = (width: number, ...points: [number, number][]) =>
  points.slice(1).map(([x, z], i) => road(points[i][0], points[i][1], x, z, width));
const rules = {
  sidewalk: 1.5, bankWidth: 6, scrap: 200, reserved: [] as RoadSegment[],
  inside: (p: { x: number; z: number }, margin: number) => Math.abs(p.x) <= 200 - margin && Math.abs(p.z) <= 200 - margin,
  blocked: (part: RoadSegment) => part.width === -1,
};
const nodes = (roads: RoadSegment[]) => [...new Set(streetGraph(roads).edges.flatMap(e => [e.a, e.b]))];
const deadEnds = (roads: RoadSegment[]) => nodes(roads).filter(p => p.arms.length === 1);
/** The width of the street that runs through a point, or nothing. */
const at = (roads: RoadSegment[], x: number, z: number) => {
  const hit = streetGraph([...roads, road(x - .01, z - .013, x + .01, z + .013, 1)]).edges
    .find(e => e.road.width !== 1 && [e.a, e.b].some(p => Math.hypot(p.x - x, p.z - z) < .02));
  return hit?.road.width;
};

// A straight street and a shore road that swings out around the same scrap.
const straight = road(-100, 0, 100, 0);
const around = path(6, [-30, 0], [0, 14], [30, 0]);

describe('one street where two do the same job', () => {
  it('keeps the straight way, as wide as the wider of the two', () => {
    const { roads, gone, added } = dropTwins([straight, ...around], [], rules);
    expect(at(roads, 0, 14)).toBeUndefined();
    expect(at(roads, 0, 0)).toBe(6);
    expect(at(roads, -60, 0)).toBe(5);
    expect(gone).toHaveLength(2);
    expect(added).toEqual([road(-30, 0, 30, 0, 6)]);
    expect(deadEnds(roads)).toHaveLength(2);
  });

  it('does not widen the way that stays into a building', () => {
    const { roads, gone } = dropTwins([straight, ...around], [], { ...rules, blocked: () => true });
    expect(gone).toHaveLength(2);
    expect(at(roads, 0, 0)).toBe(5);
  });

  it('leaves land that is big enough to use', () => {
    const wide = [straight, ...path(6, [-60, 0], [0, 40], [60, 0])];
    expect(dropTwins(wide, [], rules)).toEqual({ roads: wide, gone: [], added: [] });
  });

  it('takes the narrowest side when three streets close in a scrap', () => {
    const roads = [road(-60, 0, 60, 0, 6), road(-10, -40, -10, 60, 4), road(-40, 45, 20, -15, 6)];
    const { roads: kept, gone } = dropTwins(roads, [], rules);
    expect(gone.map(r => r.width)).toEqual([4]);
    expect(at(kept, -10, 7)).toBeUndefined();
    expect(at(kept, 0, 0)).toBe(6);
    expect(at(kept, -2, 7)).toBe(6);
  });

  it('never takes an avenue, however much shorter the other way is', () => {
    const { roads } = dropTwins([straight, ...path(7, [-30, 0], [0, 14], [30, 0])], [], rules);
    expect(at(roads, 0, 14)).toBe(7);
    expect(at(roads, 0, 0)).toBeUndefined();
    expect(at(roads, 60, 0)).toBe(5);
  });

  it('keeps the edge of the map if something else can go, and only then', () => {
    const edge = path(6, [-100, -199], [-30, -199], [0, -199], [30, -199], [100, -199]);
    // The edge is the longer way here, because it goes out to the corner.
    const corner = path(6, [100, -199], [180, -199], [199, -199], [199, -180], [199, 0]);
    const { roads } = dropTwins([...corner, road(180, -199, 199, -180, 6)], [], rules);
    expect(at(roads, 190, -199)).toBe(6);
    expect(at(roads, 189.5, -189.5)).toBeUndefined();
    const avenue = path(7, [-30, -199], [0, -185], [30, -199]);
    expect(at(dropTwins([...edge, ...avenue], [], rules).roads, 15, -199)).toBeUndefined();
  });

  it('leaves a loop that is all one junction', () => {
    const roads = [road(-60, 0, 60, 0, 5), road(0, -60, 0, 0, 5), road(-4, 0, 0, -6, 5)];
    expect(dropTwins(roads, [], rules).gone).toEqual([]);
  });

  it('walks around a dead end inside the scrap', () => {
    const { roads } = dropTwins([straight, ...around, road(5, 0, 5, 3, 4)], [], rules);
    expect(at(roads, 0, 14)).toBeUndefined();
    expect(at(roads, 0, 0)).toBe(6);
  });

  it('leaves a small ring that hangs off one street, or off none', () => {
    const ring = path(5, [0, 0], [12, 4], [12, 12], [0, 16], [-12, 12], [-12, 4], [0, 0]);
    expect(dropTwins(ring, [], rules).roads).toBe(ring);
    const hung = [road(0, -60, 0, 0, 5), ...ring];
    expect(dropTwins(hung, [], rules).roads).toBe(hung);
  });

  it('takes one side at a time where scraps share a corner', () => {
    // Three scraps around one middle. Taking a narrow side of each at once would leave a stump.
    const [a, b, c, middle]: [number, number][] = [[-20, 0], [20, 0], [0, 30], [0, 10]];
    const roads = [...path(6, [-90, 0], a, b, [90, 0]), ...path(6, a, c, b), ...path(4, a, middle, c), ...path(6, middle, b)];
    expect(deadEnds(dropTwins(roads, [], rules).roads)).toHaveLength(2);
  });

  it.each([0, 1, 2, 3, 4, 5, 6, 7])('leaves streets that close in no land at all (turned %s)', k => {
    // Their area comes out a hair above or below zero, depending on the angle.
    const c = Math.cos(k * .7), s = Math.sin(k * .7), turn = (x: number, z: number) => [x * c - z * s, x * s + z * c] as const;
    const tree = ([[0, 0, 61.3, 2.7], [0, 0, -40.1, 33.3], [0, 0, -12.7, -58.9], [61.3, 2.7, 90.9, 31.1], [61.3, 2.7, 88.7, -20.3]])
      .map(([x1, z1, x2, z2]) => road(...turn(x1, z1), ...turn(x2, z2)));
    expect(dropTwins(tree, [], rules)).toEqual({ roads: tree, gone: [], added: [] });
  });

  it('settles a row of scraps one after the other', () => {
    const roads = [straight, ...path(6, [-60, 0], [-40, 12], [-20, 0], [0, 12], [20, 0], [40, 12], [60, 0])];
    const { roads: kept } = dropTwins(roads, [], rules);
    for (const x of [-40, 0, 40]) {
      expect(at(kept, x, 12)).toBeUndefined();
      expect(at(kept, x, 0)).toBe(6);
    }
  });
});

describe('beside a bridge', () => {
  // The bridge leaves to the north. An avenue runs behind the landing.
  const link = road(0, 0, 0, 5, 7);
  const lead = road(0, 0, 0, -100, 7), avenue = road(-100, -14, 100, -14, 9);
  const left = path(6, [0, 0], [-30, -14]), right = path(6, [0, 0], [100, 0]);

  it('takes the spare arm and keeps the way on and one street across', () => {
    const { roads } = dropTwins([lead, avenue, ...left, ...right], [link], rules);
    expect(at(roads, -15, -7)).toBeUndefined();
    expect(at(roads, 0, -7)).toBe(7);
    expect(at(roads, 50, 0)).toBe(6);
  });

  it('keeps the last street across', () => {
    const roads = [lead, avenue, ...left];
    expect(dropTwins(roads, [link], rules).roads).toBe(roads);
  });

  it('goes by the landing, whichever way the streets were laid', () => {
    const back = (r: RoadSegment) => road(r.x2, r.z2, r.x1, r.z1, r.width);
    const { roads } = dropTwins([lead, avenue, ...left, ...right].map(back), [link], rules);
    expect(at(roads, 0, -7)).toBe(7);
    expect(at(roads, 50, 0)).toBe(6);
    const last = [lead, avenue, ...left].map(back);
    expect(dropTwins(last, [link], rules).roads).toBe(last);
  });

  it('counts no short street as the one across', () => {
    // The end of this one is close enough to the landing to be joined to it.
    const roads = [lead, avenue, ...left, road(8, -3, 100, 60, 6)];
    expect(dropTwins(roads, [link], rules).roads).toBe(roads);
  });

  it('joins nothing to the foot of the bridge itself', () => {
    const roads = [lead, ...path(6, [0, 0], [-100, 0]), ...path(6, [0, 0], [20, -2], [20, 12], [8, 9], [60, 60])];
    expect(dropTwins(roads, [road(0, 0, 0, 10, 7)], rules).roads).toBe(roads);
  });

  it('keeps a bridge whose foot points into the scrap', () => {
    const inward = road(0, 14, 0, 9, 4);
    const { roads, gone } = dropTwins([straight, ...around, ...path(6, [0, 14], [0, 100])], [inward], rules);
    expect(gone.some(r => r.width === 4)).toBe(false);
    expect(at(roads, 0, 50)).toBe(6);
  });

  it('keeps a narrow way onto the bridge', () => {
    const roads = [road(0, 0, 0, -100, 4), avenue, ...left, ...right];
    expect(at(dropTwins(roads, [{ ...link, width: 4 }], rules).roads, 0, -7)).toBe(4);
  });

  it('never gives the bridge back as a street', () => {
    const { roads, added } = dropTwins([lead, avenue, ...left, ...right], [link], rules);
    expect([...roads, ...added]).not.toContain(link);
  });
});

describe('streets that touch without meeting', () => {
  // The shore bends 7 away from the street beside it. Their sidewalks overlap.
  const street = road(0, -100, 0, 100, 5), cross = road(-20, 30, 100, 30, 5);
  const shore = path(6, [-20, 30], [-7, 0], [-60, -60]);

  it('joins them with a short street and drops the twin', () => {
    const { roads, gone } = dropTwins([street, cross, ...shore], [], rules);
    expect(gone.length).toBeGreaterThan(0);
    const before = deadEnds([street, cross, ...shore]);
    expect(deadEnds(roads)).toHaveLength(before.length);
    // Still one city: the shore below the bend reaches the street.
    const graph = streetGraph(roads);
    const seen = new Set([graph.edges[0].a]);
    for (const p of seen) for (const id of p.arms) seen.add(graph.edges[id].a).add(graph.edges[id].b);
    expect(seen.size).toBe(nodes(roads).length);
    expect([...seen].some(p => distance(p, { x: -60, z: -60 }) < .01)).toBe(true);
  });

  it('says which short street it laid, no wider than the narrower of the two', () => {
    const { added } = dropTwins([street, cross, ...shore], [], rules);
    expect(added).toContainEqual(road(-7, 0, 0, 0, 5));
  });

  it('reaches across a crack between two sidewalks, and no further', () => {
    // 5.5 of pavement and 3 of sidewalk lie between the two center lines.
    const bend = (x: number) => [street, cross, ...path(6, [-20, 30], [x, 0], [-60, -60])];
    expect(dropTwins(bend(-9), [], rules).gone.length).toBeGreaterThan(0);
    expect(dropTwins(bend(-10), [], rules).gone).toEqual([]);
  });

  it('leaves no stump of its own', () => {
    const main = road(-60, 0, 100, 0, 5);
    const { roads } = dropTwins([main, ...path(5, [0, 0], [10, 2], [40, 8], [60, 0])], [], rules);
    expect(at(roads, 5, 1)).toBeUndefined();
    expect(at(roads, 25, 5)).toBeUndefined();
    expect(deadEnds(roads)).toHaveLength(2);
  });

  it('takes a real street, even where the short one is the narrowest', () => {
    const narrow = [road(0, -100, 0, 12, 4), road(0, 12, 0, 100, 6), { ...cross, width: 6 }];
    const { gone } = dropTwins([...narrow, ...shore], [], rules);
    expect(gone.length).toBeGreaterThan(0);
    expect(gone).not.toContainEqual(road(-7, 0, 0, 0, 4));
  });

  it('never trades one short street it laid for another', () => {
    // From a real city. Two short streets could each stand in for the other, and took turns forever.
    const roads = [road(-1.5, -55.3, 3.1, 117.1, 4), road(-306, 1.5, 26.9, 7.7), ...path(6, [31.7, 9.8], [8.3, -.3], [6.5, -27.3], [6.7, -47.8])];
    const { roads: kept, gone, added } = dropTwins(roads, [], { ...rules, inside: () => true });
    expect(gone).toHaveLength(5);
    expect(added).toHaveLength(4);
    // The two long streets are still there.
    expect(at(kept, 2, 75.9)).toBe(4);
    expect(at(kept, -153.1, 4.35)).toBe(5);
  });

  it('adds nothing where no twin goes', () => {
    // Too much land above the bend to call it a scrap.
    const roads = [street, road(-60, 90, 100, 90, 5), ...path(6, [-60, 90], [-7, 0], [-60, -60])];
    expect(dropTwins(roads, [], rules)).toEqual({ roads, gone: [], added: [] });
  });

  it('does not build the short street through a building', () => {
    const roads = [street, cross, ...shore];
    expect(dropTwins(roads, [], { ...rules, blocked: () => true }).roads).toBe(roads);
  });

  it('leaves two streets on their way to a junction they share', () => {
    const roads = [road(0, 0, 100, 0, 5), ...path(5, [0, 0], [12, 8], [30, 60])];
    expect(dropTwins(roads, [], rules).roads).toBe(roads);
  });
});

describe('streets that stop short', () => {
  const street = road(0, -100, 0, 100, 7);

  it('carries one on to the street ahead, along its own line', () => {
    const short = road(-60, -20, -5, 2, 5);
    const { roads, added } = meetEnds([street, short], [], rules);
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({ x1: -5, z1: 2, width: 5 });
    expect(added[0].x2).toBeCloseTo(0);
    expect(added[0].z2).toBeCloseTo(4);
    expect(roads).toContain(short);
    expect(deadEnds(roads)).toHaveLength(3);
  });

  it('takes the closest point when it would only just miss', () => {
    const corner = path(7, [0, -100], [0, 0], [60, -60]);
    const { roads, added } = meetEnds([...corner, road(-60, .5, -.4, .5, 5)], [], rules);
    expect(added).toEqual([road(-.4, .5, 0, 0, 5)]);
    expect(deadEnds(roads)).toHaveLength(3);
  });

  it('takes the closest point when its own line would meet the street far ahead', () => {
    const { added } = meetEnds([street, road(-6.5, -60, -.5, 0, 5)], [], rules);
    expect(added).toEqual([road(-.5, 0, 0, 0, 5)]);
  });

  it('joins an end that lies on top of the street beside it', () => {
    expect(meetEnds([street, road(-60, 0, -.5, 0, 5), road(-.5, 0, -.5, 20, 5)], [], rules).added)
      .toEqual([road(-.5, 20, 0, 20, 5)]);
  });

  it('goes to the first street ahead, not the one behind it', () => {
    const { added } = meetEnds([street, road(3, -100, 3, 100, 7), road(-60, 0, -5, 0, 5)], [], rules);
    expect(added).toEqual([road(-5, 0, 0, 0, 5)]);
  });

  it('lays one piece between two ends, and none back along its own street', () => {
    expect(meetEnds([road(-60, 0, -2, 0, 5), road(2, 0, 60, 0, 5)], [], rules).added).toHaveLength(1);
    // This one runs half a unit past the street it meets.
    expect(meetEnds([street, road(-60, 0, .5, 0, 5)], [], rules).added).toEqual([]);
  });

  it('does not turn into a street that runs beside it', () => {
    const roads = [street, road(-6, -90, -6, 20, 5)];
    expect(meetEnds(roads, [], rules)).toEqual({ roads, added: [] });
  });

  it('stops for a building, and for a street out of reach', () => {
    const near = [street, road(-60, 0, -5, 0, 5)], away = [street, road(-60, 0, -12, 0, 5)];
    expect(meetEnds(near, [], { ...rules, blocked: () => true }).roads).toBe(near);
    expect(meetEnds(away, [], rules).roads).toBe(away);
  });

  it('leaves the foot of a bridge, and never runs onto one', () => {
    const link = road(-60, 0, -5, 0, 5);
    expect(meetEnds([street], [link], rules).added).toEqual([]);
    const roads = [road(-60, 0, -5, 0, 5)];
    expect(meetEnds(roads, [street], rules).roads).toBe(roads);
  });
});

it('reports the ends it carried on along with the twins', () => {
  const short = road(-60, 60, -5, 60, 5);
  const { added, gone } = oneStreet([straight, ...around, road(0, 40, 0, 100, 7), short], [], rules);
  expect(gone).toHaveLength(2);
  expect(added).toEqual([road(-5, 60, 0, 60, 5), road(-30, 0, 30, 0, 6)]);
});

it('takes the pieces that went out of a street that runs on past them', () => {
  const long = { ...road(0, 0, 100, 0), id: 7 } as RoadSegment, other = road(0, 5, 100, 5);
  expect(withoutStreets([long, other], [road(60, 0, 100, 0), road(40, 0, 20, 0)])).toEqual([
    { ...long, x1: 0, x2: 20 }, { ...long, x1: 40, x2: 60 }, other,
  ]);
  const roads = [long];
  expect(withoutStreets(roads, [])).toBe(roads);
});

it('tells the planner which land is free and which is road', () => {
  const plan = metropolisTurns([straight, ...around], 1.5, [], { locations: [], roads: [] }, [],
    { min: { x: -200, z: -200 }, max: { x: 200, z: 200 } }, undefined, streetSurfaces);
  for (const roads of [plan.streets, plan.pavement]) {
    expect(at(roads, 0, 14)).toBeUndefined();
    expect(roads.filter(r => segmentCrossing(r, { x1: 1, z1: -3, x2: 1, z2: 3 })).map(r => r.width)).toContain(6);
  }
});

describe('whole cities', () => {
  const city = (water: 'LAKE' | 'COAST' | 'RIVER' | 'NONE', density: 'sparse' | 'normal' | 'heavy', seed: number,
    w: number, h: number, context: Partial<GenerateCityContext> = {}) => generateCity(
    { min: { x: -w / 2, z: -h / 2 }, max: { x: w / 2, z: h / 2 } },
    { layout: 'METROPOLIS', sectionType: 'MIXED', water, overpassDensity: density },
    { locations: [], roads: [], ...context }, seededRng(seed));
  const frame = (w: number, h: number) => ({ ...rules,
    inside: (p: { x: number; z: number }, m: number) => Math.abs(p.x) <= w / 2 - m && Math.abs(p.z) <= h / 2 - m });

  it('leaves one road at the tip of the lake, with an older city still standing', () => {
    const old = city('LAKE', 'sparse', 3014551171, 642.39, 671.23);
    const { roads } = city('LAKE', 'sparse', 2349039984, 480.56, 461.69,
      { locations: old.buildings.map((b, i) => ({ ...b, id: i + 1 })) as GenerateCityContext['locations'] });
    // Walk south across the tip. There used to be the street and the shore road.
    const walk = { x1: -12, z1: 60, x2: -12, z2: 100 };
    expect(roads.filter(r => segmentCrossing(r, walk))).toHaveLength(1);
  });

  it.each([
    ['LAKE', 'normal', 895.9519650321454, 397.5922779645771, 4213639801], // Never finished before.
    ['LAKE', 'sparse', 309.21, 655.75, 3270685280], ['LAKE', 'normal', 692.3, 582.52, 1760069496],
    ['COAST', 'sparse', 387.21, 343.23, 3058693638], ['COAST', 'heavy', 380.45, 769.46, 2323385629],
    ['RIVER', 'normal', 848.65, 479.81, 4018309170], ['RIVER', 'heavy', 833.2, 598.89, 1447664478],
  ] as const)('has nothing left to tidy on a %s %s city, and no street or bridge cut off', (water, density, w, h, seed) => {
    const result = city(water, density, seed, w, h);
    const feet = result.overpasses.flatMap(o => [o.points[0], o.points[o.points.length - 1]]);
    const isLink = (r: RoadSegment) => feet.some(p => distance(p, { x: r.x1, z: r.z1 }) < .01 || distance(p, { x: r.x2, z: r.z2 }) < .01);
    const links = result.roads.filter(isLink), roads = result.roads.filter(r => !isLink(r));
    const again = oneStreet(roads, links, frame(w, h));
    expect(again.gone).toEqual([]);
    expect(links).toHaveLength(feet.length);
    // Every bridge still comes down on a street that goes on and one across it.
    const { edges } = streetGraph(result.roads);
    for (const { a, b } of edges.filter(e => links.includes(e.road))) {
      const mouth = feet.some(p => distance(p, a) < .01) ? b : a;
      expect(mouth.arms.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps a short street it laid, also once another street has split it', () => {
    const { roads } = city('LAKE', 'normal', 1534238804, 221.2590173119679, 388.6519081424922);
    expect(at(roads, -50.45, 81.35)).toBe(4);
  });

  it('changes nothing where there is no water', () => {
    const { roads } = city('NONE', 'normal', 731, 560, 460);
    const plain = roads.map(({ x1, z1, x2, z2, width }) => ({ x1, z1, x2, z2, width }));
    expect(oneStreet(plain, [], frame(560, 460))).toEqual({ roads: plain, gone: [], added: [] });
  });
});
