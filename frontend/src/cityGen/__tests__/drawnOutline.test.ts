// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { generateCity, pointInPolygon, pointInWater, type GenerateCityContext, type GenerateCityOptions } from '..';
import { joinStreets } from '../../utils/joinedStreets';
import { metropolisJunctions, metropolisWater } from '../v2/presets/metropolis';
import { seededRng } from '../rng';
import { distance, gap, segment, streetGraph, type Point } from '../v2/roads/network';
import { areaAround, endAt, landWithin, outsideOf, waterWithin } from '../v2/roads/waterfront';

const box = (x: number, z: number, w: number, d: number): Point[] => [{ x, z }, { x: x + w, z }, { x: x + w, z: z + d }, { x, z: z + d }];
const rules = { slack: 5, neck: 12, island: 1600 };
const edges = (points: Point[]) => points.map((p, i) => segment(p, points[(i + 1) % points.length], 0));
const within = (points: Point[], x: number, z: number) => pointInPolygon({ points }, x, z);

/** An outline as a hand traces it: a point every few units along these corners, each a little off. */
function traced(corners: [number, number][], seed = 7, step = 4, wobble = 2.5): Point[] {
  const rng = seededRng(seed);
  return corners.flatMap(([x, z], i) => {
    const [u, v] = corners[(i + 1) % corners.length], n = Math.max(1, Math.round(Math.hypot(u - x, v - z) / step));
    return Array.from({ length: n }, (_, k) => ({ x: x + (u - x) * k / n + (rng() - .5) * wobble, z: z + (v - z) * k / n + (rng() - .5) * wobble }));
  });
}
const round = (r: number, squash = 1): [number, number][] => Array.from({ length: 40 }, (_, i) => [r * Math.cos(i * Math.PI / 20), squash * r * Math.sin(i * Math.PI / 20)]);
const ell: [number, number][] = [[-240, -240], [-40, -240], [-40, -10], [240, -10], [240, 230], [-240, 230]];
const u: [number, number][] = [[-200, -200], [-30, -200], [-30, 60], [30, 60], [30, -200], [200, -200], [200, 200], [-200, 200]];
const eight: [number, number][] = [[-240, -120], [-60, -120], [60, 120], [240, 120], [240, -120], [60, -120], [-60, 120], [-240, 120]];

describe('what lies outside a drawn outline', () => {
  const frame = box(-300, -300, 600, 600);

  it('is closed to streets, and the inside is not, whichever way it was drawn', () => {
    for (const points of [traced(round(180)), traced(round(180)).reverse()]) {
      const land = landWithin(outsideOf({ points }, frame, rules));
      expect(pointInPolygon(land, 0, 0)).toBe(true);
      for (const [x, z] of [[190, 0], [0, -190], [250, 250]]) expect(pointInPolygon(land, x, z)).toBe(false);
      // On a calmer line, which never goes past the drawn one.
      expect(land.points.length).toBeLessThan(points.length / 4);
      for (const p of land.points) expect(within(points, p.x, p.z) || Math.min(...edges(points).map(e => gap(p, e))) < .01).toBe(true);
    }
  });

  it('is nothing at all around an area too small for a city', () => {
    expect(outsideOf({ points: box(0, 0, 30, 30) }, frame, rules)).toEqual([]);
    expect(landWithin([])).toEqual({ points: [] });
    expect(outsideOf({ points: box(0, 0, 60, 60) }, frame, rules)).toHaveLength(2);
  });

  it('leaves both halves of a figure eight', () => {
    const land = landWithin(outsideOf({ points: traced(eight) }, frame, rules));
    for (const x of [-150, 150]) expect(pointInPolygon(land, x, 0)).toBe(true);
    for (const z of [-100, 100]) expect(pointInPolygon(land, 0, z)).toBe(false);
  });
});

describe('water that ends at a drawn line', () => {
  const outside = outsideOf({ points: box(0, 0, 200, 200) }, box(-300, -300, 800, 800), rules);
  const size = (points: Point[]) => Math.abs(points.reduce((sum, p, i) => sum + p.x * points[(i + 1) % points.length].z - points[(i + 1) % points.length].x * p.z, 0)) / 2;

  it('keeps what is inside, without the crumbs', () => {
    const river = { points: box(-50, 80, 300, 40) };
    const [cut, ...rest] = endAt(outside, [river, { points: box(-50, 0, 60, 30) }], 400);
    expect(rest).toEqual([]);
    expect(size(cut.points)).toBeCloseTo(200 * 40);
    expect(cut.points.every(p => p.x >= 0 && p.x <= 200)).toBe(true);
    expect(endAt(outside, [{ points: box(-50, 0, 60, 30) }], 200)).toHaveLength(1);
    expect(endAt([], [river], 400)).toEqual([river]);
  });

  it('keeps an island in it', () => {
    const [cut] = endAt(outside, waterWithin([box(-50, 40, 200, 120), box(60, 80, 50, 50).reverse()]), 400);
    expect([pointInPolygon(cut, 85, 105), pointInPolygon(cut, 30, 105), pointInPolygon(cut, -20, 105)]).toEqual([false, true, false]);
  });
});

describe('everything a drawn line goes around', () => {
  it('is the line itself when it never crosses itself', () => {
    const { points } = areaAround(box(0, 0, 60, 40));
    expect(points).toHaveLength(4);
    for (const p of box(0, 0, 60, 40)) expect(points.some(q => distance(p, q) < .001)).toBe(true);
  });

  it('takes in the part that was gone around twice', () => {
    // On past the start, and in over the line. Counted crossing by crossing, that corner is outside.
    const line = [...box(0, 0, 100, 100), { x: 0, z: -10 }, { x: 40, z: -10 }, { x: 40, z: 30 }, { x: -10, z: 30 }], area = areaAround(line);
    expect(within(line, 20, 20)).toBe(false);
    for (const [x, z] of [[20, 20], [20, -5], [80, 80], [60, 10]]) expect(pointInPolygon(area, x, z)).toBe(true);
    for (const [x, z] of [[60, -5], [-20, 20], [110, 50]]) expect(pointInPolygon(area, x, z)).toBe(false);
  });

  it('keeps every part of a line that crosses itself, and nothing between them', () => {
    const area = areaAround(eight.map(([x, z]) => ({ x, z })));
    for (const x of [-150, 150]) expect(pointInPolygon(area, x, 0)).toBe(true);
    for (const z of [-100, 100]) expect(pointInPolygon(area, 0, z)).toBe(false);
    // Four parts, joined in one path.
    const chain = areaAround([[0, 0], [20, 20], [40, 0], [60, 20], [60, 0], [40, 20], [20, 0], [0, 20]].map(([x, z]) => ({ x, z })));
    for (const x of [3, 20, 40, 57]) expect(pointInPolygon(chain, x, 10)).toBe(true);
    for (const [x, z] of [[10, 3], [30, 17], [50, 3]]) expect(pointInPolygon(chain, x, z)).toBe(false);
  });

  it('is nothing without an area', () => {
    expect(areaAround([]).points).toEqual([]);
    expect(areaAround([{ x: 0, z: 0 }, { x: 9, z: 9 }]).points).toEqual([]);
  });
});

describe('the water and the edge of a drawn city', () => {
  const bounds = { min: { x: -200, z: -200 }, max: { x: 200, z: 200 } }, boundary = { points: box(-200, -200, 400, 400) };

  it('make one bank, with a road along it, and stay apart where it counts', () => {
    // A lake that runs out over the right edge.
    const lake = [{ points: box(100, -50, 140, 100) }];
    const { area, water, closed, firm, waterfront = [] } = metropolisWater(lake, [], bounds, boundary);
    const wet = (part: typeof water, x: number, z: number) => pointInWater(part, x, z);
    for (const part of [closed, firm]) expect([wet(part, 150, 0), wet(part, 220, 150), wet(part, 0, 0)]).toEqual([true, true, false]);
    // Bridges and buildings go by the water alone.
    expect([wet(water, 150, 0), wet(water, 220, 150), wet(water, 0, 0)]).toEqual([true, false, false]);
    expect(pointInPolygon(area!, 0, 0)).toBe(true);
    // Along the lake, and on along the edge of the city.
    for (const [x, z] of [[93, 0], [193, 120], [-193, 0], [0, 193]]) expect(Math.min(...waterfront.map(r => gap({ x, z }, r)))).toBeLessThan(.5);
    expect(waterfront.every(r => Math.abs(r.x1) < 200 && Math.abs(r.z1) < 200)).toBe(true);
  });

  it('bring every street to the road along the edge', () => {
    const { area, water, closed, waterfront = [] } = metropolisWater([], [], bounds, boundary);
    const fit = metropolisJunctions(1.5, water, { locations: [], roads: [] }, 'off', area, closed);
    expect(fit([segment({ x: -200, z: 20 }, { x: 200, z: 20 }, 4)], waterfront)).toEqual([segment({ x: -193, z: 20 }, { x: 193, z: 20 }, 4)]);
  });

  it('leave a city without an outline as it was', () => {
    const { area, water, closed } = metropolisWater([{ points: box(-40, -40, 80, 80) }], [], bounds);
    expect(area).toBeUndefined();
    expect(closed).toBe(water);
  });

  it('let the water that comes with the city give way to a street, never the edge', () => {
    const { firm } = metropolisWater([], [{ points: box(-40, -40, 80, 80) }], bounds, boundary);
    expect([pointInWater(firm, 0, 0), pointInWater(firm, 210, 0)]).toEqual([false, true]);
  });
});

function city(points: Point[], seed: number, options: Partial<GenerateCityOptions> = {}, context: Partial<GenerateCityContext> = {}) {
  const xs = points.map(p => p.x), zs = points.map(p => p.z);
  return generateCity({ min: { x: Math.min(...xs), z: Math.min(...zs) }, max: { x: Math.max(...xs), z: Math.max(...zs) } },
    { layout: 'METROPOLIS', sectionType: 'MIXED', water: 'NONE', overpassDensity: 'normal', boundary: { points }, ...options },
    { locations: [], roads: [], ...context }, seededRng(seed));
}
type City = ReturnType<typeof city>;
/** Streets you could see end: not at the foot of a bridge. */
const loose = ({ roads, overpasses }: City) => {
  const feet = overpasses.flatMap(o => [o.points[0], o.points[o.points.length - 1]]), graph = streetGraph(roads);
  return [...new Set(graph.edges.flatMap(e => [e.a, e.b]))].filter(p => p.arms.length === 1 && feet.every(f => distance(f, p) > .05) &&
    graph.edges.every(e => p.arms.includes(e.id) || gap(p, segment(e.a, e.b, 0)) > .5)).map(({ x, z }) => [x, z]);
};

describe('a METROPOLIS city inside a drawn outline', () => {
  it.each([
    ['round', round(230), 'NONE', 731], ['round, with a river', round(230), 'RIVER', 5], ['round, with a lake', round(230, .8), 'LAKE', 5],
    ['L-shaped', ell, 'NONE', 731], ['L-shaped, on a coast', ell, 'COAST', 3], ['a wedge', [[-250, 200], [0, -240], [250, 200]], 'NONE', 99],
    ['a figure eight', eight, 'NONE', 731], ['U-shaped, with a river', u, 'RIVER', 25],
  ] as [string, [number, number][], GenerateCityOptions['water'], number][])('has no dead end and nothing past the line when it is %s', (_, corners, water, seed) => {
    const line = traced(corners), result = city(line, seed, { water }), { roads, buildings, overpasses, waterBodies } = result;
    expect(roads.length).toBeGreaterThan(30);
    expect(new Set(buildings.map(b => b.temp_block_id)).size).toBeGreaterThan(15);
    expect(loose(result)).toEqual([]);
    const past = (p: Point) => !within(line, p.x, p.z) && edges(line).every(e => gap(p, e) > .5);
    const feet = overpasses.flatMap(o => [o.points[0], o.points[o.points.length - 1]]);
    const walks = joinStreets(roads, feet).walks.flatMap(w => w.points);
    expect(walks.filter(past)).toEqual([]);
    expect(walks.filter(p => pointInWater(waterBodies, p.x, p.z) && feet.every(f => distance(f, p) > 7.5))).toEqual([]);
    expect(buildings.filter(past)).toEqual([]);
    // Only the open sea runs on past it.
    expect(waterBodies.length > 0).toBe(water !== 'NONE');
    expect(waterBodies.some(w => w.points.some(past))).toBe(water === 'COAST');
    if (water === 'COAST') expect(waterBodies).toHaveLength(1);
  });

  it.each([['round', round(230), 12], ['a figure eight', eight, 7], ['a wedge', [[-250, 200], [0, -240], [250, 200]], 6]] as [string, [number, number][], number][])(
    'leaves the strip between the line and the street along it empty when it is %s', (_, corners, seed) => {
      const line = traced(corners), rim = outsideOf({ points: line }, box(-400, -400, 800, 800), rules).flatMap(edges);
      expect(city(line, seed).buildings.filter(b => rim.some(e => gap(b, e) < 6))).toEqual([]);
    });

  it('has a street all along its edge', () => {
    const line = traced(round(230)), { roads } = city(line, 731), ring = roads.filter(r => r.width === 6);
    for (const p of line) expect(Math.min(...roads.map(r => gap(p, r)))).toBeLessThan(16);
    expect(ring.reduce((sum, r) => sum + Math.hypot(r.x2 - r.x1, r.z2 - r.z1), 0)).toBeGreaterThan(1100);
  });

  it('has bridges over its river', () => {
    expect(city(traced(round(230)), 5, { water: 'RIVER' }).overpasses.length).toBeGreaterThan(0);
  });

  it('builds no bridge over the ground outside it', () => {
    // The two arms of a U are 60 apart.
    for (const seed of [731, 5]) expect(city(traced(u), seed, { overpassDensity: 'heavy' }).overpasses).toEqual([]);
  });

  it('stays clear of water the GM drew inside it', () => {
    const lake = traced(round(60)), result = city(traced(round(230)), 731, {}, { waterBodies: [{ id: 1, points_json: JSON.stringify(lake) }] });
    expect(loose(result)).toEqual([]);
    expect(result.buildings.filter(b => !b.temp_block_id?.startsWith('gen_waterside_') && within(lake, b.x, b.z))).toEqual([]);
    for (const r of result.roads) for (const t of [0, .5, 1]) expect(within(lake, r.x1 + (r.x2 - r.x1) * t, r.z1 + (r.z2 - r.z1) * t)).toBe(false);
  });

  it('still cuts its streets off at the line when it is too small for one along it', () => {
    const line = box(0, 0, 38, 38), { roads } = city(line, 731);
    expect(roads.length).toBeGreaterThan(0);
    expect(roads.filter(r => r.width === 6)).toEqual([]);
  });

  it('has no streets when they are off, and still builds inside the line', () => {
    const line = traced(round(200)), { roads, buildings } = city(line, 731, { excludeRoads: true });
    expect(roads).toEqual([]);
    expect(buildings.length).toBeGreaterThan(50);
    // Only a small part of a building near the line reaches over it.
    expect(buildings.filter(b => !within(line, b.x, b.z) && edges(line).every(e => gap(b, e) > 12))).toEqual([]);
  });

  it('takes no notice of the outline in the older layouts', () => {
    // They are cut off at the line as it was drawn.
    const line = traced(round(200)), { roads } = city(line, 731, { layout: 'GRID' });
    expect(roads.some(r => edges(line).some(e => gap({ x: r.x2, z: r.z2 }, e) < .01))).toBe(true);
  });
});
