// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { generateCity, generateWater, pointInWater, type GenerateCityOptions, type RoadSegment } from '..';
import { joinStreets } from '../../utils/joinedStreets';
import { pointToSegmentDist } from '../../utils/overpassHelpers';
import { metropolisWater } from '../metropolis';
import { seededRng } from '../rng';
import { fitBridges, planBridges, wayAround } from '../v2/crossings/bridge';
import type { Point } from '../v2/roads/network';
import { combine } from '../v2/roads/regions';
import { fitShore } from '../v2/roads/shoreline';

type Water = { points: Point[] };
const road = (x1: number, z1: number, x2: number, z2: number, width = 5): RoadSegment => ({ x1, z1, x2, z2, width });
const box = (x: number, z: number, w: number, d: number): Water =>
  ({ points: [{ x, z }, { x: x + w, z }, { x: x + w, z: z + d }, { x, z: z + d }] });
const rules = { sidewalk: 1.5, bank: 1, give: 1, radius: 12, puddle: 400, edge: () => false };

const signed = (points: Point[]) => points.reduce((sum, p, i) => {
  const q = points[(i + 1) % points.length];
  return sum + p.x * q.z - q.x * p.z;
}, 0) / 2;
const left = ({ points }: Water) => ({ points: signed(points) < 0 ? [...points].reverse() : points });
const covered = (water: Water[]) => combine(water.map(left)).reduce((sum, l) => sum + signed(l.points), 0);
const area = (water: Water[]) => water.reduce((sum, w) => sum + Math.abs(signed(w.points)), 0);

/** The least room between the sidewalks, as the map draws them, and the water. Zero if they touch. */
function room(water: Water[], roads: RoadSegment[], landings: Point[] = []) {
  let least = Infinity;
  for (const { points } of joinStreets(roads, landings).walks) points.forEach((a, i) => {
    const b = points[(i + 1) % points.length], count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z));
    for (let k = 0; k < count; k++) {
      const x = a.x + (b.x - a.x) * k / count, z = a.z + (b.z - a.z) * k / count;
      if (pointInWater(water, x, z)) least = 0;
      else for (const w of water) w.points.forEach((p, j) => {
        const q = w.points[(j + 1) % w.points.length];
        least = Math.min(least, pointToSegmentDist(x, z, p.x, p.z, q.x, q.z));
      });
    }
  });
  return least;
}
/** The sharpest turn from one point of the shore to the next, in degrees. */
const sharpest = ({ points }: Water, skip: (p: Point) => boolean = () => false) => Math.max(...points.map((p, i) => {
  const a = points[(i + points.length - 1) % points.length], b = points[(i + 1) % points.length];
  const ux = p.x - a.x, uz = p.z - a.z, vx = b.x - p.x, vz = b.z - p.z;
  return skip(p) ? 0 : Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz)) * 180 / Math.PI;
}));

describe('water gives way to a street', () => {
  // A street along the bottom of a lake, half in the water, and one that ends in it.
  const lake = box(0, 0, 100, 80), streets = [road(-40, 78, 140, 78), road(50, 78, 50, 66)];

  it('keeps a bank between the sidewalk and the water', () => {
    const fitted = fitShore([lake], streets, rules);
    expect(fitted).toHaveLength(1);
    expect(room([lake], streets)).toBe(0);
    expect(room(fitted, streets)).toBeGreaterThanOrEqual(1);
    expect(room(fitted, streets)).toBeLessThan(2.5);
    // It gave way around the streets, not everywhere.
    expect(area(fitted)).toBeGreaterThan(.8 * area([lake]));
  });

  it('only ever takes water away', () => {
    const fitted = fitShore([lake], streets, rules);
    expect(covered([lake, ...fitted])).toBeCloseTo(area([lake]), 0);
  });

  it('comes out the same whichever way around the water was drawn', () => {
    const fitted = fitShore([lake], streets, rules), other = fitShore([{ points: [...lake.points].reverse() }], streets, rules);
    expect(covered([...fitted, ...other])).toBeCloseTo(area(fitted), 0);
    expect(area(other)).toBeCloseTo(area(fitted), 0);
  });

  it.each([17, 90, 201])('comes out the same turned %s degrees', degrees => {
    const t = degrees * Math.PI / 180, spin = ({ x, z }: Point) => ({ x: x * Math.cos(t) - z * Math.sin(t), z: x * Math.sin(t) + z * Math.cos(t) });
    const turned = streets.map(r => {
      const a = spin({ x: r.x1, z: r.z1 }), b = spin({ x: r.x2, z: r.z2 });
      return road(a.x, a.z, b.x, b.z);
    });
    const fitted = fitShore([{ points: lake.points.map(spin) }], turned, rules);
    expect(area(fitted)).toBeCloseTo(area(fitShore([lake], streets, rules)), -1);
    expect(room(fitted, turned)).toBeGreaterThanOrEqual(1);
  });

  it('leaves water alone with no street near it', () => {
    expect(fitShore([lake], [road(-40, 140, 140, 140)], rules)).toEqual([lake]);
    expect(fitShore([lake], [], rules)).toEqual([lake]);
    expect(fitShore([], streets, rules)).toEqual([]);
  });

  it('curves the shore, steps and corners included', () => {
    const [fitted] = fitShore([lake], streets, rules);
    expect(sharpest(lake)).toBeCloseTo(90);
    expect(sharpest(fitted)).toBeLessThan(25);
    expect(new Set(fitted.points.map(p => `${p.x.toFixed(3)},${p.z.toFixed(3)}`)).size).toBe(fitted.points.length);
  });

  it('curves a corner of the land too, without moving the water past it', () => {
    // Water around two sides of a point of land at 60, 40.
    const bay = { points: [{ x: 0, z: 0 }, { x: 120, z: 0 }, { x: 120, z: 40 }, { x: 60, z: 40 }, { x: 60, z: 100 }, { x: 0, z: 100 }] };
    const [fitted] = fitShore([bay], [road(-40, 110, 140, 110)], rules);
    expect(sharpest(fitted)).toBeLessThan(25);
    const near = Math.min(...fitted.points.map((p, i) => {
      const q = fitted.points[(i + 1) % fitted.points.length];
      return pointToSegmentDist(60, 40, p.x, p.z, q.x, q.z);
    }));
    expect(near).toBeGreaterThan(.2);
    expect(near).toBeLessThan(1);
    expect(pointInWater([fitted], 60, 40)).toBe(false);
    expect(covered([bay, fitted])).toBeCloseTo(area([bay]), 0);
  });

  it.each([15, 20, 25, 30, 45, 60, 90, 120, 150])('never curves water past a point of land that turns %s degrees', turn => {
    // Both banks are 60 long, so nothing but the rule holds the curve back.
    const t = turn * Math.PI / 180, tip = { x: 60, z: 40 }, end = { x: 60 + 60 * Math.cos(t), z: 40 + 60 * Math.sin(t) };
    const bay = { points: [{ x: 0, z: 40 }, tip, end, { x: 200, z: end.z }, { x: 200, z: -80 }, { x: 0, z: -80 }] };
    const [fitted] = fitShore([bay], [road(-40, -90, 240, -90)], rules);
    expect(covered([bay, fitted])).toBeCloseTo(area([bay]), 0);
    expect(room([fitted], [road(-40, -90, 240, -90)])).toBeGreaterThanOrEqual(1);
    const gaps = fitted.points.map((p, i) => {
      const q = fitted.points[(i + 1) % fitted.points.length];
      return pointToSegmentDist(tip.x, tip.z, p.x, p.z, q.x, q.z);
    });
    expect(Math.min(...gaps)).toBeGreaterThan(.2);
    expect(Math.min(...gaps)).toBeLessThan(1);
  });

  it('slopes the bank up to a street that sticks out a little', () => {
    // The end of a bridge, 4 past the shore. Without a slope there is a square step on each side.
    const shore = box(0, 0, 200, 100), [fitted] = fitShore([shore], [road(100, 140, 100, 97)], rules);
    const bank = (x: number) => Math.max(...fitted.points.filter(p => Math.abs(p.x - x) < 6).map(p => p.z));
    const tip = Math.min(...fitted.points.filter(p => p.z > 60 && p.x > 80 && p.x < 120).map(p => p.z));
    expect(tip).toBeLessThan(95);
    // Ten to the side, the shore is still on its way back.
    for (const x of [88, 112]) expect(bank(x)).toBeLessThan(99);
    expect(sharpest(fitted)).toBeLessThan(25);
  });
});

describe('small leftovers', () => {
  it('fills in a puddle that a street cuts off', () => {
    const across = [road(20, -40, 20, 140)];
    expect(fitShore([box(0, 0, 100, 80)], across, { ...rules, puddle: 0 })).toHaveLength(2);
    const fitted = fitShore([box(0, 0, 100, 80)], across, { ...rules, puddle: 2000 });
    expect(fitted).toHaveLength(1);
    expect(Math.min(...fitted[0].points.map(p => p.x))).toBeGreaterThan(20);
  });

  it('keeps both sides when both are big enough', () => {
    expect(fitShore([box(0, 0, 100, 80)], [road(50, -40, 50, 140)], rules)).toHaveLength(2);
  });

  it('keeps small water that is all there is', () => {
    expect(fitShore([box(0, 0, 18, 18)], [road(-40, 20, 60, 20)], rules)).toHaveLength(1);
  });

  it('is fine with streets that cover all of it', () => {
    expect(fitShore([box(0, 0, 6, 6)], [road(-40, 3, 60, 3, 9)], rules)).toEqual([]);
  });
});

describe('the edge of the map', () => {
  // A river that leaves the map at z = 100, at a slant.
  const river = { points: [{ x: 0, z: -100 }, { x: 40, z: -100 }, { x: 70, z: 100 }, { x: 30, z: 100 }] };
  const edge = ({ z }: Point) => Math.abs(z) > 99.99;

  it.each([-1, 1])('runs straight off it at a steep slant (%s)', way => {
    // The end of the strip along the bank would leave a sliver of water beside it.
    const steep = { points: river.points.map(({ x, z }) => ({ x: way * (x + .9 * z), z })) };
    const [fitted] = fitShore([steep], [road(way * -60, 60, way * -20, 60)], { ...rules, edge });
    const ends = fitted.points.filter(p => Math.abs(p.z) === 100);
    expect(ends).toHaveLength(4);
    expect(sharpest(fitted, edge)).toBeLessThan(25);
    for (const z of [-100, 100]) {
      const [a, b] = ends.filter(p => p.z === z).map(p => p.x);
      expect(Math.abs(a - b)).toBeGreaterThan(36);
      expect(Math.abs(a - b)).toBeLessThan(38);
    }
  });

  it('keeps its corner where a street bites off just the end of a bank', () => {
    const straight = { points: [{ x: 0, z: -100 }, { x: 60, z: -100 }, { x: 60, z: 100 }, { x: 0, z: 100 }] };
    const [fitted] = fitShore([straight], [road(58, 101, 140, 101)], { ...rules, edge });
    const mouth = fitted.points.filter(p => p.z === 100).map(p => p.x);
    expect(mouth).toHaveLength(2);
    expect(Math.max(...mouth)).toBeGreaterThan(50);
    expect(Math.max(...mouth)).toBeLessThan(55);
  });

  it('runs straight off it', () => {
    const [fitted] = fitShore([river], [road(-60, 60, 20, 60)], { ...rules, edge });
    const ends = fitted.points.filter(p => Math.abs(p.z) === 100);
    expect(ends).toHaveLength(4);
    // The rest of the shore is curved, and nothing is left past the end of a bank.
    expect(sharpest(fitted, edge)).toBeLessThan(25);
    for (const z of [-100, 100]) {
      const [a, b] = ends.filter(p => p.z === z).map(p => p.x);
      expect(Math.abs(a - b)).toBeGreaterThan(36);
      expect(Math.abs(a - b)).toBeLessThan(40);
    }
  });

  it('still does where a street along the edge takes a bite out of it', () => {
    const [fitted] = fitShore([river], [road(74, 60, 74, 100), road(74, 100, 140, 100)], { ...rules, edge });
    const mouth = fitted.points.filter(p => p.z === 100).map(p => p.x);
    expect(mouth).toHaveLength(2);
    expect(Math.max(...mouth)).toBeLessThan(74 - 2.5 - 1.5 - 1);
    expect(Math.max(...mouth)).toBeGreaterThan(60);
  });
});

describe('a bridge that crosses next to nothing', () => {
  const bank = (z: number) => road(-60, z, 60, z), wide = (w: number) => [bank(-w), bank(w), road(0, -60, 0, -w), road(0, w, 0, 60)];
  const profile = { sidewalk: 1.5, maxGrade: .18, rise: 3, pillarSpacing: 16, maxSpan: 160, bankReach: 18, spacing: 85 };
  const count = (w: number, minSpan?: number) => planBridges(wide(w), [box(-60, -4, 120, 8)], { ...profile, minSpan }).length;

  it('is left out below the shortest span', () => {
    // The deck starts past each street and its sidewalk: 2 * 12 - 2 * 4 long.
    expect(count(12)).toBe(1);
    expect(count(12, 15.9)).toBe(1);
    expect(count(12, 16.1)).toBe(0);
  });

  it('gets one that is shorter where nothing else crosses, down to the shortest', () => {
    const once = (w: number, shortest?: number) => planBridges(wide(w), [box(-60, -4, 120, 8)], { ...profile, minSpan: 20, shortest });
    expect([once(12).length, once(12, 15.9).length, once(12, 16.1).length]).toEqual([0, 1, 0]);
    // Of two short ones the river gets one, on the wider street. Beside a longer bridge there is none.
    const more = (x: number, width: number) => [road(x, -60, x, -12, width), road(x, 12, x, 60, width)];
    const river = [box(-300, -4, 600, 8)], banks = [road(-300, -12, 300, -12), road(-300, 12, 300, 12)];
    const [only, ...rest] = planBridges([...banks, ...more(-200, 5), ...more(200, 6)], river, { ...profile, minSpan: 20, shortest: 12 });
    expect([only.deck.points[0].x, only.deck.width, rest.length]).toEqual([200, 6, 0]);
    const long = [road(-300, -12, -100, -12), road(-300, 12, -100, 12), ...more(-200, 7), road(100, -20, 300, -20), road(100, 20, 300, 20), road(200, -60, 200, -20), road(200, 20, 200, 60)];
    expect(planBridges(long, river, { ...profile, minSpan: 20, shortest: 12 }).map(b => b.deck.points[0].x)).toEqual([200]);
  });

  it('may reach into water that gives way, and only then', () => {
    // The sidewalk ends 4 past the middle of the street, and the water starts 3 past it.
    const near = (give?: number, shortest: number | undefined = 12) => planBridges(wide(12), [box(-60, -9, 120, 18)], { ...profile, minSpan: 20, shortest, give });
    expect([near().length, near(.9).length, near(1.1).length]).toEqual([0, 0, 1]);
    const roads = wide(12), water = [box(-60, -9, 120, 18)], route = near(1.1);
    expect(fitBridges(route, roads, water, { ...profile, give: 1.1 })).toHaveLength(1);
    expect(fitBridges(route, roads, water, profile)).toEqual([]);
    // It is only for water that nothing else crosses, however long it is itself.
    const two = [road(-300, -12, -100, -12), road(-300, 12, -100, 12), road(-200, -60, -200, -12, 7), road(-200, 12, -200, 60, 7),
      road(100, -20, 300, -20), road(100, 20, 300, 20), road(200, -60, 200, -20), road(200, 20, 200, 60)];
    expect(planBridges(two, [box(-300, -9, 600, 18)], { ...profile, minSpan: 5, shortest: 5, give: 1.1 }).map(b => b.deck.points[0].x)).toEqual([200]);
  });

  it('is left out where the way around the water is hardly longer', () => {
    // The tip of a lake: 24 across, and 26 or 44 along the bank.
    const tip = (deep: number) => [{ points: [{ x: -12, z: 0 }, { x: 0, z: -deep }, { x: 12, z: 0 }, { x: 200, z: 300 }, { x: -200, z: 300 }] }];
    const across = [road(-19, -60, -19, 60), road(19, -60, 19, 60), road(-80, 0, -19, 0), road(19, 0, 80, 0)];
    const count = (deep: number, minSaving?: number) => planBridges(across, tip(deep), { ...profile, minSaving }).length;
    expect([count(5), count(5, 1), count(5, 15), count(20, 15), count(20, 25)]).toEqual([1, 1, 0, 1, 0]);
  });

  it('knows the way along the bank, whichever way is shorter', () => {
    const lake = [box(0, 0, 100, 40)];
    expect(wayAround(lake, { x: 10, z: 0 }, { x: 10, z: 40 })).toBeCloseTo(60);
    expect(wayAround(lake, { x: 90, z: 40 }, { x: 90, z: 0 })).toBeCloseTo(60);
    expect(wayAround(lake, { x: 20, z: 0 }, { x: 60, z: 0 })).toBeCloseTo(40);
    // From one lake to the next there is none.
    expect(wayAround([...lake, box(0, 60, 100, 40)], { x: 10, z: 40 }, { x: 10, z: 60 })).toBe(Infinity);
  });

  it('leaves a METROPOLIS lake to the road around its tip', () => {
    const { overpasses, roads, waterBodies } = city('LAKE', 1037511786, 783.40, 894.49);
    expect(overpasses).toEqual([]);
    expect(room(waterBodies, roads)).toBeGreaterThanOrEqual(1);
  });
});

function city(water: GenerateCityOptions['water'], seed: number, w: number, h: number, options: Partial<GenerateCityOptions> = {}, waterBodies: unknown[] = []) {
  return generateCity({ min: { x: -w / 2, z: -h / 2 }, max: { x: w / 2, z: h / 2 } },
    { layout: 'METROPOLIS', sectionType: 'MIXED', water, overpassDensity: 'normal', ...options }, { locations: [], roads: [], waterBodies }, seededRng(seed));
}

describe('the bank at a bridge', () => {
  it('comes up to the approach, and stays back from every other street', () => {
    const river = box(-200, -10, 400, 20), streets = [road(-200, 16, 200, 16), road(-200, -16, 200, -16)], landings = [road(0, 16, 0, 11.5), road(0, -16, 0, -11.5)];
    const middle = (water: Water[]) => { let wet = 0; for (let z = -12; z < 12; z += .05) if (pointInWater(water, 0, z)) wet += .05; return wet; };
    const as = (parts: RoadSegment[], decks?: RoadSegment[]) => fitShore([river], parts, { ...rules, landings: decks });
    expect(middle(as([...streets, ...landings]))).toBeLessThan(17);
    expect(middle(as(streets, landings))).toBeGreaterThan(17.5);
    expect(room(as(streets, landings), landings)).toBeGreaterThan(0);
    // Water with nothing but an approach beside it gives way to it too.
    expect(room(as([], [road(0, 40, 0, 5)]), [road(0, 40, 0, 5)])).toBeGreaterThan(0);
  });
});

describe('whole METROPOLIS cities', () => {
  it.each([
    ['LAKE', 2349039984, 480.56, 461.69], ['LAKE', 1867777636, 332.30, 877.08], ['COAST', 3058693638, 387.21, 343.23], ['COAST', 440745231, 576.50, 844.34],
    ['RIVER', 3014551171, 642.39, 671.23], ['RIVER', 2349039984, 660.08, 665.07], ['RIVER', 552636875, 469.42, 331.41], ['RIVER', 3365655589, 475.13, 766.12],
  ] as const)('keep every street of a %s city out of the water (seed %s)', (water, seed, w, h) => {
    const { roads, overpasses, waterBodies, buildings } = city(water, seed, w, h);
    const bounds = { min: { x: -w / 2, z: -h / 2 }, max: { x: w / 2, z: h / 2 } };
    expect(waterBodies).toHaveLength(1);
    // The approach to a bridge stands closer to the water than any other street.
    const feet = overpasses.flatMap(o => o.points), approach = (r: RoadSegment) => feet.some(p => Math.min(Math.hypot(p.x - r.x1, p.z - r.z1), Math.hypot(p.x - r.x2, p.z - r.z2)) < .01);
    expect(room(waterBodies, roads.filter(r => !approach(r)), feet)).toBeGreaterThanOrEqual(1);
    expect(room(waterBodies, roads, feet)).toBeGreaterThan(0);
    // There is still water under each bridge, and none under a building but a dock.
    for (const { points: [a, b] } of overpasses) expect(pointInWater(waterBodies, (a.x + b.x) / 2, (a.z + b.z) / 2)).toBe(true);
    expect(buildings.filter(b => !b.temp_block_id?.startsWith('gen_waterside_') && pointInWater(waterBodies, b.x, b.z))).toEqual([]);
    // The seed's own water on its calmer line, less a little. The grid that shapes are cut on moves a long shore by a hair.
    const [first] = calm(water, seed, bounds);
    expect(covered([first, ...waterBodies]) - area([first])).toBeLessThan(1.5);
    expect(area(waterBodies) / area([first])).toBeGreaterThan(.85);
    const edge = (p: Point) => Math.abs(p.x) > w / 2 - .01 || Math.abs(p.z) > h / 2 - .01;
    expect(sharpest(waterBodies[0], edge)).toBeLessThan(20);
    // Curves need room, so next to none of its sides are left from tiny bits of sidewalk.
    const tiny = waterBodies[0].points.filter((p, i, all) => Math.hypot(all[(i + 1) % all.length].x - p.x, all[(i + 1) % all.length].z - p.z) < .2);
    expect(tiny.length).toBeLessThan(6);
    // It still runs off the map on the same sides.
    for (const reach of [(p: Point) => p.x, (p: Point) => -p.x, (p: Point) => p.z, (p: Point) => -p.z]) {
      const [was, now] = [first, waterBodies[0]].map(w => Math.max(...w.points.map(reach)));
      const side = reach({ x: 1, z: 0 }) ? w / 2 : h / 2;
      if (was > side - .01) expect(now).toBeCloseTo(was, 2);
      else expect(now).toBeLessThan(was);
    }
  });

  it('leave water the GM drew as it was', () => {
    const pond = [{ x: -30, z: -30 }, { x: 40, z: -30 }, { x: 40, z: 30 }, { x: -30, z: 30 }], drawn = { id: 1, points_json: JSON.stringify(pond) };
    const { waterBodies } = city('NONE', 5, 400, 400, {}, [drawn]);
    expect(waterBodies).toEqual([]);
    expect(drawn.points_json).toBe(JSON.stringify(pond));
  });

  it('keep the calmer line as it is with no roads', () => {
    const bounds = { min: { x: -200, z: -200 }, max: { x: 200, z: 200 } };
    expect(city('LAKE', 9, 400, 400, { excludeRoads: true }).waterBodies).toEqual(calm('LAKE', 9, bounds));
  });
});

it.each(['BSP', 'GRID', 'VORONOI'] as const)('a %s city keeps the shore it always had', layout => {
  const bounds = { min: { x: -200, z: -200 }, max: { x: 200, z: 200 } };
  expect(city('RIVER', 9, 400, 400, { layout }).waterBodies).toEqual(original('RIVER', 9, bounds));
});

function original(water: GenerateCityOptions['water'], seed: number, bounds: Parameters<typeof generateWater>[1]) {
  return generateWater(water!, bounds, seededRng(seed));
}

function calm(water: GenerateCityOptions['water'], seed: number, bounds: Parameters<typeof generateWater>[1]) {
  return metropolisWater([], original(water, seed, bounds), bounds).generated;
}
