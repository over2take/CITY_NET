import { describe, expect, it } from 'vitest';
import { generateCity } from '../../../cityGen';
import { seededRng } from '../../../cityGen/rng';
import { mapStreets } from '../../../utils/joinedStreets';
import { bridgeLandings, parseOverpassPoints, pointToSegmentDist, type OverpassRow } from '../../../utils/overpassHelpers';
import type { RoadSegment } from '../../../utils/roadHelpers';
import { signedBuildings, type SignRow } from '../../signs/generated/fromMap';
import type { SignedBuilding } from '../../signs/generated/placeSigns';
import { lampsAt, placeLights, type Raised, type Spot } from '../placeLights';

const road = (x1: number, z1: number, x2: number, z2: number, width = 6): RoadSegment => ({ x1, z1, x2, z2, width });
const building = (zone: string, x: number, z: number, width: number, depth: number, height = 20): SignedBuilding => ({ zone, signs: true, parts: [{ x, y: 0, z, width, height, depth, rotation: 0, flat: true }] });
/** Buildings of this kind along both sides of a street along x, right behind its sidewalks. */
const row = (zone: string) => Array.from({ length: 30 }, (_, i) => [1, -1].map(s => building(zone, i * 40 - 580, s * 10.6, 38, 12))).flat();
const LONG = [road(-600, 0, 600, 0)], NOTHING: Raised[] = [];
const curb = (roads: RoadSegment[], x: number, z: number) => Math.min(...roads.map(r => pointToSegmentDist(x, z, r.x1, r.z1, r.x2, r.z2) - (r.width ?? 4) / 2));
/** The corners of a thing this big. */
const corners = (p: Spot, half: number, deep: number) => [-half, half].flatMap(u => [-deep, deep].map(v => [p.x + Math.cos(p.yaw) * u + Math.sin(p.yaw) * v, p.z - Math.sin(p.yaw) * u + Math.cos(p.yaw) * v] as const));
/** Whether a point is within these outlines, holes left out. */
const inside = (loops: { points: { x: number; z: number }[] }[], x: number, z: number) => loops.reduce((within, { points }) => points.reduce((odd, a, i) => {
  const b = points[(i + 1) % points.length];
  return (a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x ? !odd : odd;
}, within), false);

describe('along a street', () => {
  it('a lamp each 24, just off the curb, its arm over the street; on a wide one on both sides', () => {
    const { lamps } = placeLights(LONG, [], NOTHING), both = placeLights([road(-600, 0, 600, 0, 9)], [], NOTHING).lamps;
    expect(lamps).toHaveLength(50);
    const xs = lamps.map(l => l.x).sort((a, b) => a - b);
    for (const [i, x] of xs.slice(1).entries()) expect(x - xs[i]).toBeCloseTo(24);
    for (const l of [...lamps, ...both]) expect(Math.cos(l.yaw)).toBeCloseTo(-Math.sign(l.z));
    for (const l of lamps) expect(Math.abs(l.z) - 3).toBeCloseTo(.38, 0);
    expect([lamps, both].map(list => list.filter(l => l.z > 0).length / list.length).every(s => Math.abs(s - .5) < .05)).toBe(true);
    expect(both).toHaveLength(100);
  });

  it.each([['narrow', 6], ['wide', 9]])('LIGHT_DENSITY takes some away evenly on a %s one, and none that stays moves', (_, width) => {
    const { lamps } = placeLights([road(-600, 0, 600, 0, width)], [], NOTHING);
    let fewer: typeof lamps = [];
    for (const share of [.1, .3, .5, .8, 1]) {
      const now = lampsAt(lamps, share);
      expect(Math.abs(now.length / lamps.length - share)).toBeLessThan(.06);
      expect(now).toEqual(expect.arrayContaining(fewer));
      fewer = now;
    }
    // At half, one every 48 on a narrow street and every 24 on a wide one, and they still turn about.
    const half = lampsAt(lamps, .5).sort((a, b) => a.x - b.x), gaps = half.slice(1).map((l, i) => l.x - half[i].x);
    expect(Math.max(...gaps)).toBeLessThan(width > 7 ? 25 : 49);
    expect(Math.abs(half.filter(l => l.z > 0).length / half.length - .5)).toBeLessThan(.1);
  });

  it('a bus stop now and then, never close together, facing the street', () => {
    const roads = Array.from({ length: 9 }, (_, i) => road(-200, i * 40, 200, i * 40)), { stops, lamps } = placeLights(roads, [], NOTHING);
    expect(stops.length).toBeGreaterThan(2);
    for (const [i, s] of stops.entries()) {
      for (const other of stops.slice(i + 1)) expect(Math.hypot(s.x - other.x, s.z - other.z)).toBeGreaterThan(95);
      for (const l of lamps) expect(Math.hypot(s.x - l.x, s.z - l.z)).toBeGreaterThan(2.5);
      expect(curb(roads, s.x + Math.sin(s.yaw) * 2, s.z + Math.cos(s.yaw) * 2)).toBeLessThan(0);
    }
    expect(placeLights(roads.map(r => ({ ...r, width: 5 })), [], NOTHING).stops).toEqual([]);
    // Streets of many lengths, so on some of them a lamp is where the stop would go.
    for (let long = 40; long < 160; long += 2) {
      const one = placeLights([road(0, long, long, long)], [], NOTHING);
      for (const s of one.stops) for (const l of one.lamps) expect(Math.hypot(s.x - l.x, s.z - l.z)).toBeGreaterThan(2.5);
    }
  });

  it('vending machines only against a building, most where the markets are', () => {
    const at = (zone: string) => placeLights(LONG, row(zone), NOTHING).machines;
    expect(at('MARKETS').length).toBeGreaterThan(at('URBAN').length);
    expect(at('URBAN').length).toBeGreaterThan(0);
    expect(at('INDUSTRIAL')).toEqual([]);
    expect(placeLights(LONG, [], NOTHING).machines).toEqual([]);
    // With their backs to the open, 3 from the nearest wall.
    expect(placeLights(LONG, row('MARKETS').map(b => ({ ...b, parts: b.parts.map(p => ({ ...p, z: p.z + Math.sign(p.z) * 3 })) })), NOTHING).machines).toEqual([]);
    for (const m of at('MARKETS')) expect(Math.abs(m.z) + 1.7).toBeGreaterThan(4.6);
  });

  it('SLUMS miss some of their lamps', () => {
    const at = (zone: string) => placeLights(LONG, row(zone), NOTHING).lamps.length;
    expect(at('SLUMS')).toBeLessThan(at('URBAN') * .85);
    expect(at('SLUMS')).toBeGreaterThan(at('URBAN') * .5);
  });

  it('nothing on a sidewalk that is under water', () => {
    const { lamps } = placeLights(LONG, [], NOTHING, [[{ x: -100, z: -50 }, { x: 100, z: -50 }, { x: 100, z: 50 }, { x: -100, z: 50 }]]);
    expect(lamps).toHaveLength(42);
    for (const l of lamps) expect(Math.abs(l.x)).toBeGreaterThan(100);
  });

  it('nothing in a wall or over one, or under a raised road', () => {
    expect(placeLights(LONG, [building('URBAN', 0, 0, 1300, 30)], NOTHING)).toMatchObject({ lamps: [], stops: [], machines: [] });
    // One low enough to stand on leaves the arm its room, and so does one high above it.
    expect(placeLights(LONG, [building('URBAN', 0, 0, 1300, 30)].map(b => ({ ...b, parts: b.parts.map(p => ({ ...p, y: 10 })) })), NOTHING).lamps).toHaveLength(50);
    expect(placeLights(LONG, [building('URBAN', 0, 0, 1300, 30, .2)], NOTHING).lamps).toHaveLength(50);
    const over: Raised[] = [{ points: [{ x: 12, z: -80 }, { x: 12, z: 80 }], width: 14 }], { lamps } = placeLights(LONG, [], over);
    expect(lamps.length).toBeLessThan(50);
    for (const l of lamps) expect(Math.abs(l.x - 12)).toBeGreaterThan(11);
  });
});

describe('crossings', () => {
  const at = (roads: RoadSegment[], raised = NOTHING) => placeLights(roads, [], raised).crossings;
  it('one on each arm of a junction, in line with the other street\'s sidewalk', () => {
    const four = at([road(-60, 0, 60, 0), road(0, -60, 0, 60)]);
    expect(four.map(c => `${Math.sign(Math.round(c.x))} ${Math.sign(Math.round(c.z))}`.replace(/-0/g, '0')).sort()).toEqual(['-1 0', '0 -1', '0 1', '1 0']);
    for (const c of four) { expect(Math.hypot(c.x, c.z)).toBeCloseTo(3.75); expect(c.width).toBeCloseTo(6, 0); }
    expect(at([road(-60, 0, 60, 0), road(0, 0, 0, 60)])).toHaveLength(3);
  });
  it('none at a bend, a dead end, on an alley or where a bridge begins', () => {
    expect(at([road(-60, 0, 0, 0), road(0, 0, 0, 60)])).toEqual([]);
    expect(at(LONG)).toEqual([]);
    expect(at([road(-60, 0, 60, 0, 4), road(0, -60, 0, 60, 4)])).toEqual([]);
    expect(at([road(-60, 0, 60, 0), road(0, -60, 0, 60)], [{ points: [{ x: 9, z: 0 }, { x: 90, z: 0 }], width: 6 }]).filter(c => c.x > 0)).toEqual([]);
  });
});

describe('a whole city', () => {
  it.each([['METROPOLIS', 'RIVER', 731], ['METROPOLIS', 'LAKE', 3014551171], ['METROPOLIS', 'NONE', 777], ['BSP', 'NONE', 5]] as const)('%s %s %i: everything on a sidewalk, out of walls and water, and the same every time', (layout, water, seed) => {
    const made = generateCity({ min: { x: -170, z: -170 }, max: { x: 170, z: 170 } }, { layout, sectionType: 'MIXED', water, overpasses: true, overpassDensity: 'normal' } as never, { roads: [], locations: [], waterBodies: [] } as never, seededRng(seed)) as unknown as { roads: RoadSegment[]; buildings: SignRow[]; overpasses: (OverpassRow & { width: number })[]; waterBodies: { points: { x: number; z: number }[] }[] };
    const { roads, overpasses, waterBodies } = made, buildings = signedBuildings(made.buildings.map((b, i) => ({ ...b, shape: b.shape ?? 'box', id: i + 1, parent_id: null })));
    const raised = overpasses.map(o => ({ points: parseOverpassPoints(o.points), width: o.width })), streets = mapStreets(roads, overpasses.flatMap(bridgeLandings)).joined, wet = waterBodies.map(w => w.points);
    expect(!!streets).toBe(layout === 'METROPOLIS');
    const lights = placeLights(roads, buildings, raised, wet, streets);
    expect(lights).toEqual(placeLights(roads, buildings, raised, wet, streets));
    expect(lights.lamps.length).toBeGreaterThan(40);
    expect(lights.crossings.length).toBeGreaterThan(20);
    if (layout === 'METROPOLIS') expect(lights.stops.length).toBeGreaterThan(0);
    const wrong: string[] = [], inWater = (x: number, z: number) => waterBodies.some(w => inside([w], x, z));
    for (const [what, list, half, deep] of [['lamp', lights.lamps, .1, .1], ['stop', lights.stops, 1.65, .5], ['machine', lights.machines, .38, .24]] as const) for (const p of list) for (const [x, z] of corners(p, half, deep)) {
      const off = curb(roads, x, z);
      if (off < -.02 || off > 1.52) wrong.push(`${what} ${off.toFixed(2)} from the curb`);
      // A corner is rounded off, so the street there is wider than its roads.
      if (streets && inside(streets.curbs, x, z)) wrong.push(`${what} on a rounded corner`);
      if (inWater(x, z)) wrong.push(`${what} in water`);
      if (buildings.some(b => b.parts.some(w => { const c = Math.cos(w.rotation), s = Math.sin(w.rotation), dx = x - w.x, dz = z - w.z; return w.y < 1.2 && w.height > .3 && Math.abs(dx * c - dz * s) < w.width / 2 && Math.abs(dx * s + dz * c) < w.depth / 2; }))) wrong.push(`${what} in a building`);
      if (raised.some(o => o.points.slice(1).some((b, i) => pointToSegmentDist(x, z, o.points[i].x, o.points[i].z, b.x, b.z) < o.width / 2))) wrong.push(`${what} under a raised road`);
    }
    expect(wrong).toEqual([]);
  });
});
