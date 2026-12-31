// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { drawnOverpass } from '../../utils/drawnOverpass';
import { feetOf, SHAPES, type Shape } from '../../utils/rampShapes';
import { pointToSegmentDist, raisedPath, type OverpassRow } from '../../utils/overpassHelpers';
import { generateCity } from '../index';
import { seededRng } from '../rng';
import type { Block, GenerateCityContext, GenerateCityOptions, GenerateCityResult, Obstacle, OverpassSpec, RoadSegment } from '../types';
import { pointInPolygon, pointInWater, type Polygon } from '../water';
import { resolveDetails } from '../v2/details/detailSettings';
import { placementReport } from '../v2/details/placementReport';
import { metropolisInterchanges } from '../v2/presets/metropolis';
import { clearLots } from '../v2/blocks/clearLots';
import type { SiteGroup } from '../v2/blocks/plazas';
import { apart, footprintOf, standingOn } from '../v2/crossings/clearance';
import { groundUnder } from '../v2/crossings/curvedHighway';
import { loopOf, planInterchanges } from '../v2/crossings/interchanges';

const road = (x1: number, z1: number, x2: number, z2: number, width = 5): RoadSegment => ({ x1, z1, x2, z2, width });
const highway = drawnOverpass([{ x: -500, z: 0 }, { x: 500, z: 0 }], { height: 9, width: 14.8, ramp: 60, kind: 'HIGHWAY' }, { roads: [], overpasses: [] }) as OverpassSpec;
/** One street all the way under it, and one that ends at it. */
const through = road(0, -260, 0, 260, 7), ending = road(0, 0, 0, 260, 7);
const box = (x: number, z: number, size = 6): Obstacle => ({ x, z, width: size, depth: size });

describe('ramps where the streets meet the highway', () => {
  const plan = (more: Partial<Parameters<typeof planInterchanges>[0]> = {}) => planInterchanges({
    shapes: SHAPES, seed: 5, streets: [through], firm: [], highway: [highway], bridges: [], locations: [], water: [],
    inside: p => Math.abs(p.x) < 500 && Math.abs(p.z) < 300, apart: 40, ...more });
  const only = (shape: Shape, more = {}) => plan({ shapes: [shape], ...more });

  it('take each shape that is ticked where there is a place for it', () => {
    for (const shape of ['DIAMOND', 'TWO LOOPS', 'CLOVERLEAF'] as const) {
      expect(only(shape).placed).toEqual([{ shape, at: { x: 0, z: 0 } }]);
      expect(only(shape, { streets: [ending] })).toMatchObject({ placed: [], decks: [], ground: [], loops: [], streets: [ending], missing: { [shape]: 'place' } });
    }
    for (const shape of ['NEAR SIDE', 'TRUMPET'] as const) {
      expect(only(shape).missing).toEqual({ [shape]: 'place' });
      expect(only(shape, { streets: [ending] }).placed.map(p => p.shape)).toEqual([shape]);
    }
    expect(plan({ shapes: [] })).toMatchObject({ placed: [], missing: {}, streets: [through] });
  });

  it('are the raised roads that are drawn by hand: each foot has its short road to the street, and each knows its shape', () => {
    const { decks, streets, loops, ground } = only('CLOVERLEAF');
    expect(decks).toHaveLength(8);
    for (const deck of decks) {
      expect(deck.points[0]).toMatchObject({ shape: { name: 'CLOVERLEAF', x: 0, z: 0 } });
      // The map gives each its number.
      expect(deck).not.toHaveProperty('id');
    }
    const ends = streets.flatMap(r => [{ x: r.x1, z: r.z1 }, { x: r.x2, z: r.z2 }]), feet = feetOf(decks as OverpassRow[]);
    expect(feet.length).toBeGreaterThan(0);
    for (const f of feet) expect(ends.some(e => Math.hypot(e.x - f.x, e.z - f.z) < .05)).toBe(true);
    // Four loops, one in each corner, with the ground inside them taken too.
    expect(loops.map(l => `${Math.sign(l.x)} ${Math.sign(l.z)}`).sort()).toEqual(['-1 -1', '-1 1', '1 -1', '1 1']);
    for (const { x, z, r } of loops) {
      expect(r).toBeGreaterThan(5);
      for (const deck of decks) for (const p of raisedPath({ ...deck, id: 1 } as OverpassRow)) expect(Math.hypot(p.x - x, p.z - z)).toBeGreaterThan(r + deck.width / 2);
      const inside = [[0, 0], [.85, 0], [-.85, 0], [0, .85], [0, -.85]].map(([u, v]) => standingOn(box(x + u * r, z + v * r, .1)));
      for (const spot of inside) expect(ground.some(g => !apart(footprintOf(g, 0), spot))).toBe(true);
    }
  });

  it('go to the widest street first, as many as there is room for, and never right beside each other', () => {
    const streets = [road(-250, -260, -250, 260, 6), road(-200, -260, -200, 260, 9), road(200, -260, 200, 260, 6)];
    const at = (more: object) => only('DIAMOND', more).placed.map(p => Math.round(p.at.x));
    expect(at({ streets })).toEqual([-200, 200]);
    expect(at({ streets: [road(-220, -260, -220, 260, 6), ...streets.slice(2)] })).toEqual([-220, 200]);
    // Farther apart than they are here, and there is only the one.
    expect(at({ streets, apart: 420 })).toEqual([-200]);
    // From ramp to ramp, not only from street to street.
    const pair = [road(-120, -260, -120, 260, 7), road(120, -260, 120, 260, 7)];
    expect([at({ streets: pair, apart: 40 }).length, at({ streets: pair, apart: 100 }).length]).toEqual([2, 1]);
  });

  it('are by the seed, and what stands at one place changes nothing at the others', () => {
    const streets = [-300, 0, 300].map(x => road(x, -260, x, 260, 7)), at = (seed: number, more = {}) => plan({ seed, streets, ...more }).placed.map(p => `${p.at.x} ${p.shape}`);
    expect(at(5)).toHaveLength(3);
    expect(at(5)).toEqual(at(5));
    expect(new Set([1, 2, 3, 4, 5, 6, 7, 8].map(seed => at(seed).join())).size).toBeGreaterThan(3);
    for (const seed of [1, 2, 3, 4]) expect(at(seed, { locations: [box(-300, 24), box(-300, -24), box(-276, 24), box(-324, -24)] }).filter(p => !p.startsWith('-300'))).toEqual(at(seed).filter(p => !p.startsWith('-300')));
  });

  it('stay off what is there, off water, and inside the city, and it says there is no room', () => {
    const beside = [box(40, 14), box(-40, 14), box(40, -14), box(-40, -14)];
    const none = { placed: [], missing: { DIAMOND: 'room' } };
    expect(only('DIAMOND', { locations: beside })).toMatchObject(none);
    expect(only('DIAMOND', { water: [{ points: [{ x: 6, z: 10 }, { x: 200, z: 10 }, { x: 200, z: 200 }, { x: 6, z: 200 }] }] })).toMatchObject(none);
    expect(only('DIAMOND', { inside: (p: { x: number }) => Math.abs(p.x) < 40 })).toMatchObject(none);
    // A street it would have to cut, which is not one of its own.
    const lane = road(-200, 60, 200, 60, 4), cut = only('CLOVERLEAF', { streets: [through, lane] });
    expect([cut.placed.length, cut.streets.includes(lane)]).toEqual([1, false]);
    expect(only('CLOVERLEAF', { firm: [lane] })).toMatchObject({ placed: [], missing: { CLOVERLEAF: 'room' } });
    // Nor does it use a street that can't change.
    expect(only('DIAMOND', { streets: [], firm: [through] })).toMatchObject({ placed: [], missing: { DIAMOND: 'place' } });
  });

  it('says when another shape got the only place', () => {
    const { placed, missing } = plan({ shapes: ['DIAMOND', 'CLOVERLEAF'] }), [{ shape }] = placed;
    expect(placed).toHaveLength(1);
    expect(missing).toEqual({ [shape === 'DIAMOND' ? 'CLOVERLEAF' : 'DIAMOND']: 'taken' });
  });

  it('knows a loop from a bend', () => {
    const circle = (from: number, to: number) => Array.from({ length: 40 }, (_, i) => { const a = from + (to - from) * i / 39; return { x: 100 + 20 * Math.cos(a), z: 50 + 20 * Math.sin(a) }; });
    const loop = loopOf(circle(0, 4.7), 3)!;
    expect([loop.x, loop.z, loop.r]).toEqual([expect.closeTo(100, 0), expect.closeTo(50, 0), expect.closeTo(20 - 3.8, 0)]);
    expect(loopOf(circle(0, 3), 3)).toBeUndefined();
    expect(loopOf([...circle(0, 4.7)].reverse(), 3)).toBeDefined();
  });
});

describe('the ramps of a city', () => {
  it('stay inside it, off the sidewalk along its edge, and inside an area drawn by hand', () => {
    const lines = { deck: highway, links: [], center: { x: 0, z: 0 }, ground: [], streets: [] }, bounds = (z: number) => ({ min: { x: -500, z: -z }, max: { x: 500, z } });
    const made = (z: number, boundary?: Polygon) => metropolisInterchanges(['CLOVERLEAF'], { curved: lines }, [through], [], 1.5, { roads: [], locations: [] }, bounds(z), [], boundary);
    expect([made(280).placed.length, made(60).placed.length]).toEqual([1, 0]);
    const drawn = (z: number) => ({ points: [{ x: -499, z: -z }, { x: 499, z: -z }, { x: 499, z: 270 }, { x: -499, z: 270 }] });
    expect([made(280, drawn(270)).placed.length, made(280, drawn(60)).placed.length]).toEqual([1, 0]);
    expect(made(60).missing).toEqual({ CLOVERLEAF: 'room' });
  });
});

describe('blocks after ramps took ground', () => {
  const block = (x: number, z: number, w = 20, d = 20, more = {}): Block => ({ x, z, w, d, ...more });
  const group = (first: number, end: number, site: Block): SiteGroup => ({ first, end, site }) as SiteGroup;
  const strip = road(0, -200, 0, 200, 10);

  it('leaves a whole block whole, and builds up what is left of the others in lots', () => {
    const left = block(-100, 0, 80, 80), under = block(0, 0, 80, 80);
    const blocks = [block(-200, 0), block(0, 150), block(-120, 0), block(-80, 0), block(-20, 0), block(20, 0), block(200, 0)];
    const out = clearLots(blocks, [group(4, 6, under), group(2, 4, left)], [strip]);
    // The lone block under it is gone. The group beside it is as it was.
    expect(out.blocks.slice(0, 3)).toEqual([blocks[0], blocks[2], blocks[3]]);
    expect(out.groups).toEqual([{ first: 1, end: 3, site: left }]);
    expect(out.blocks[out.blocks.length - 1]).toEqual(blocks[6]);
    const lots = out.blocks.slice(3, -1);
    expect(lots.length).toBeGreaterThan(2);
    for (const lot of lots) expect([lot.lot !== undefined, Math.abs(lot.x) - lot.w / 2 >= 5 - 1e-6, Math.abs(lot.x) + lot.w / 2 <= 40.01]).toEqual([true, true, true]);
  });

  it('keeps the lots there are when a group is of lots already', () => {
    const lots = [block(-30, 0, 20, 20, { lot: true }), block(0, 0, 20, 20, { lot: true }), block(30, 0, 20, 20, { lot: true })];
    expect(clearLots(lots, [group(0, 3, block(0, 0, 80, 20))], [strip])).toEqual({ blocks: [lots[0], lots[2]], groups: [] });
  });
});

// ---- whole cities ----------------------------------------------------------------------------------------------------------------------
const area = (w: number, d: number) => ({ min: { x: -w / 2, z: -d / 2 }, max: { x: w / 2, z: d / 2 } });
const empty: GenerateCityContext = { roads: [], locations: [] };
const build = (seed: number, more: Partial<GenerateCityOptions> = {}, [w, d] = [700, 560], there: GenerateCityContext = empty) => {
  const rng = seededRng(seed);
  const made = generateCity(area(w, d), { layout: 'METROPOLIS', sectionType: 'MIXED', overpassDensity: 'normal', overpasses: true, openCourts: true, ...more }, there, rng);
  return { ...made, next: rng() };
};
/** Each of them made once: several tests look at the same one. */
const made = new Map<string, ReturnType<typeof build>>();
const city = (...how: Parameters<typeof build>) => {
  const key = JSON.stringify(how), known = made.get(key) ?? build(...how);
  made.set(key, known);
  return known;
};
const highways = (c: GenerateCityResult) => c.overpasses.filter(o => o.width > 14), ramps = (c: GenerateCityResult) => c.overpasses.filter(o => o.points[0].shape);
const all = [...SHAPES];

/** Nothing that was built stands in it, and every ramp comes down to a road, on land and in the city. */
function check(c: GenerateCityResult, inside: (p: { x: number; z: number }) => boolean) {
  const raised = [...highways(c), ...ramps(c)], ground = raised.flatMap(o => groundUnder(o.points, o.width)).map(r => footprintOf(r, 0));
  const loops = ramps(c).flatMap(r => loopOf(r.points, r.width / 2) ?? []);
  for (const b of c.buildings) {
    const own = standingOn(b as unknown as Obstacle);
    expect(ground.some(g => !apart(own, g)), `${b.name} at ${b.x}, ${b.z}`).toBe(false);
    // But for the loop's own yard.
    if (!b.temp_block_id?.startsWith('gen_loop_')) expect(loops.some(l => Math.hypot(l.x - b.x, l.z - b.z) < l.r - 1), `${b.name} in a loop`).toBe(false);
  }
  const ends = c.roads.flatMap(r => [{ x: r.x1, z: r.z1 }, { x: r.x2, z: r.z2 }]);
  for (const f of feetOf(ramps(c) as OverpassRow[])) expect(ends.some(e => Math.hypot(e.x - f.x, e.z - f.z) < .05)).toBe(true);
  // The highway comes down to a road at each end too.
  for (const { points } of highways(c)) if (points[0].highway) for (const p of [points[0], points[points.length - 1]]) expect(ends.some(e => Math.hypot(e.x - p.x, e.z - p.z) < .05)).toBe(true);
  for (const o of raised) expect(o.points.every(inside)).toBe(true);
  for (const o of ramps(c)) expect(o.points.some(p => pointInWater(c.waterBodies, p.x, p.z))).toBe(false);
}

describe('a city with neighborhoods', () => {
  const hood = (seed: number, more: Partial<GenerateCityOptions> = {}, size?: number[]) => city(seed, { neighborhoods: 'normal', ramps: all, ...more }, size as [number, number]);

  it('has its highway from edge to edge, with ramps, and nothing in their way', () => {
    const made = hood(34);
    expect(highways(made)).toHaveLength(1);
    expect(ramps(made).length).toBeGreaterThan(1);
    check(made, p => Math.abs(p.x) <= 350 && Math.abs(p.z) <= 280);
    // Its lots are laid out beside it, not under it and taken away again.
    const ground = [...highways(made), ...ramps(made)].flatMap(o => groundUnder(o.points, o.width)).map(r => footprintOf(r, 0));
    for (const { x, z, w, d, rotation } of made.blocks) expect(ground.some(g => !apart(standingOn({ x, z, width: w, depth: d, rotation }), g))).toBe(false);
    // Between two edges of the city.
    const { points } = highways(made)[0], end = (p: { x: number; z: number }) => Math.min(350 - Math.abs(p.x), 280 - Math.abs(p.z));
    for (const p of [points[0], points[points.length - 1]]) expect(end(p)).toBeLessThan(41);
    // The same again, to the last number.
    expect(build(34, { neighborhoods: 'normal', ramps: all })).toEqual(made);
  });

  it('is the bridge where that highway crosses a river, and no other bridge is under it', () => {
    const made = hood(35, { water: 'RIVER' }), [over] = highways(made), path = raisedPath({ ...over, id: 1 } as OverpassRow);
    expect(path.some(p => pointInWater(made.waterBodies, p.x, p.z))).toBe(true);
    check(made, p => Math.abs(p.x) <= 350 && Math.abs(p.z) <= 280);
    for (const o of made.overpasses) if (o !== over && !o.points[0].shape) {
      const strip = footprintOf(road(o.points[0].x, o.points[0].z, o.points[o.points.length - 1].x, o.points[o.points.length - 1].z, o.width), 0);
      expect(groundUnder(over.points, over.width).some(g => !apart(footprintOf(g, 0), strip))).toBe(false);
    }
  });

  it('has a highway without ramps when none are ticked, and no highway at all without the setting or an older caller', () => {
    const bare = hood(34, { ramps: [], includeReport: true });
    expect([highways(bare).length, ramps(bare).length]).toEqual([1, 0]);
    expect(bare.report!.slice(0, 2).map(r => r.label)).toEqual(['Highway', 'Alleys']);
    for (const more of [{ overpasses: false }, { ramps: undefined }]) expect(hood(34, more).overpasses).toEqual([]);
    expect(hood(34, { ramps: undefined })).toEqual(hood(34, { overpasses: false }));
    // Without roads there is nothing to leave room for either.
    expect(hood(34, { excludeRoads: true })).toEqual(hood(34, { excludeRoads: true, ramps: undefined }));
  });

  it('keeps to an area drawn by hand', () => {
    const points = [[-320, -215], [130, -280], [345, 20], [150, 270], [-300, 226]].map(([x, z]) => ({ x, z }));
    const found = [5, 6, 7].map(seed => hood(seed, { neighborhoods: 'few', boundary: { points } }));
    expect(found.filter(c => highways(c).length).length).toBeGreaterThan(0);
    for (const c of found) check(c, p => pointInPolygon({ points }, p.x, p.z));
  });

  it('goes around what was there, and leaves it alone', () => {
    const made = hood(34), [{ points }] = highways(made), mid = points[Math.floor(points.length / 2)];
    const locations = [{ x: mid.x, z: mid.z, width: 10, depth: 10, height: 10, rotation: 0 }] as unknown as GenerateCityContext['locations'];
    const next = city(34, { neighborhoods: 'normal', ramps: all }, [700, 560], { roads: [], locations });
    const own = standingOn(box(mid.x, mid.z, 10));
    for (const o of [...highways(next), ...ramps(next)]) for (const g of groundUnder(o.points, o.width)) expect(apart(own, footprintOf(g, 0))).toBe(true);
  });
});

describe('a city with NEIGHBORHOODS off', () => {
  it('is the city it always was with only DIAMOND ticked, down to the next random number', () => {
    for (const more of [{}, { water: 'RIVER' }] as const) expect(city(34, { ...more, ramps: ['DIAMOND'] })).toEqual(city(34, more));
  });

  it('has the shapes that are ticked instead, on blocks that make way for them', () => {
    const made = city(34, { ramps: all, includeReport: true }), plain = city(34);
    // The same one, but for the towers beside it, which a sign may stand under.
    const course = (c: GenerateCityResult) => highways(c).map(({ points, ...o }) => ({ ...o, points: points.map(({ x, z }) => ({ x, z })) }));
    expect(course(made)).toEqual(course(plain));
    expect(ramps(plain)).toEqual([]);
    const names = new Set(ramps(made).map(r => r.points[0].shape!.name));
    expect(names.size).toBeGreaterThan(0);
    check(made, p => Math.abs(p.x) <= 350 && Math.abs(p.z) <= 280);
    // None of its lots lies under a ramp.
    const ground = ramps(made).flatMap(o => groundUnder(o.points, o.width)).map(r => footprintOf(r, 0));
    for (const { x, z, w, d } of made.blocks) expect(ground.some(g => !apart(standingOn({ x, z, width: w, depth: d }), g))).toBe(false);
    // One shape alone gives only that one, and none gives none.
    expect(new Set(ramps(city(34, { ramps: ['CLOVERLEAF'] })).map(r => r.points[0].shape!.name))).toEqual(new Set(['CLOVERLEAF']));
    const none = city(34, { ramps: [] });
    expect([highways(none).length, none.overpasses.length]).toEqual([1, 1]);
  });
});

/** The ends of streets that meet no other street and no ramp or bridge. */
const looseEnds = ({ roads, overpasses }: GenerateCityResult) => {
  const streets = roads.filter(r => Math.hypot(r.x2 - r.x1, r.z2 - r.z1) > .5), feet = overpasses.flatMap(({ points }) => [points[0], points[points.length - 1]]);
  return streets.flatMap(r => [[r.x1, r.z1], [r.x2, r.z2]].filter(([x, z]) =>
    !streets.some(o => o !== r && pointToSegmentDist(x, z, o.x1, o.z1, o.x2, o.z2) < 1.2) && !feet.some(p => Math.hypot(p.x - x, p.z - z) < 2)));
};

// Each had two to six of them, some just short of the short road at the foot of a ramp, and at the edge of the city under the highway.
it.each([[34, 900, 760, 'normal'], [2, 700, 560, 'normal'], [5, 700, 560, undefined]] as const)('leaves no street that stops short of the next one (seed %i, %i by %i, neighborhoods %s)', (seed, width, depth, neighborhoods) => {
  const made = generateCity({ min: { x: -width / 2, z: -depth / 2 }, max: { x: width / 2, z: depth / 2 } } as never,
    { layout: 'METROPOLIS', sectionType: 'SLUMS', overpassDensity: 'normal', water: 'NONE', neighborhoods, overpasses: true, ramps: [...SHAPES] } as never, { roads: [], locations: [] } as never, seededRng(seed));
  expect(made.overpasses.some(o => o.points[0].shape)).toBe(true);
  expect(looseEnds(made)).toEqual([]);
});

describe('what stands on more than one lot, or on what is left over', () => {
  const full: Partial<GenerateCityOptions> = { ramps: all, alleysEnabled: true, parkingEnabled: true, campusLayouts: true,
    openSpots: 'all', courtDetail: 2, campusInfill: 2, garageDensity: 50, surfaceParkingDensity: 50, roundabouts: 'normal' };

  it('is no more in the way of a ramp than a building on its own lot', () => {
    // A campus would have the ground of a ramp here.
    const made = city(34, full, [900, 760]);
    expect(ramps(made).length).toBeGreaterThan(0);
    check(made, p => Math.abs(p.x) <= 450 && Math.abs(p.z) <= 380);
  });

  it('is not put inside a loop', () => {
    const made = city(12, { ...full, neighborhoods: 'many' }, [800, 640]);
    expect(ramps(made).flatMap(r => loopOf(r.points, r.width / 2) ?? []).length).toBeGreaterThan(0);
    check(made, p => Math.abs(p.x) <= 400 && Math.abs(p.z) <= 320);
  });
});

describe('what RESULT says about them', () => {
  const rows = (c: GenerateCityResult) => { const end = c.report!.findIndex(r => r.label === 'Alleys'); return c.report!.slice(0, end < 0 ? undefined : end); };

  it('lists the highway and every shape that is ticked, with its places or why there are none', () => {
    const made = city(34, { neighborhoods: 'normal', ramps: all, includeReport: true }), list = rows(made), sets = new Map(ramps(made).map(r => [JSON.stringify(r.points[0].shape), r.points[0].shape!]));
    expect(list.map(r => r.label).filter(l => !l.endsWith('in a loop'))).toEqual(['Highway', 'Diamond ramps', 'Two loops', 'Cloverleaf', 'Near side ramps', 'Trumpet']);
    expect(list[0].sites).toHaveLength(1);
    const label = { DIAMOND: 'Diamond ramps', 'TWO LOOPS': 'Two loops', CLOVERLEAF: 'Cloverleaf', 'NEAR SIDE': 'Near side ramps', TRUMPET: 'Trumpet' };
    for (const shape of SHAPES) {
      const row = list.find(r => r.label === label[shape])!, here = [...sets.values()].filter(s => s.name === shape);
      expect(row.sites).toHaveLength(here.length);
      if (!here.length) expect(row.hint).toMatch(/^(It needs a street that .* and this city has none|It would fit, but another shape got the place|Not enough room at a street that .*)\.$/);
    }
    // Only those that are ticked.
    expect(rows(city(34, { neighborhoods: 'normal', ramps: ['TRUMPET'], includeReport: true })).map(r => r.label).filter(l => !l.endsWith('in a loop'))).toEqual(['Highway', 'Trumpet']);
  });

  it('counts the straight ramps of the ordinary highway as diamonds', () => {
    const [high, diamonds] = rows(city(34, { ramps: ['DIAMOND'], includeReport: true }));
    expect([high.label, diamonds.label]).toEqual(['Highway', 'Diamond ramps']);
    expect(diamonds.sites.length).toBeGreaterThan(0);
    for (const s of diamonds.sites) expect(Math.abs(s.z - high.sites[0].z)).toBeLessThan(6);
  });

  it('has a reason for straight ramps that had no room', () => {
    const highway = { center: { x: 5, z: 6 } } as NonNullable<Parameters<typeof placementReport>[6]>['highway'];
    const bare: Parameters<typeof placementReport>[0] = { ...city(34), alleys: undefined };
    expect(placementReport(bare, resolveDetails({ layout: 'METROPOLIS', sectionType: 'SLUMS', excludeRoads: false }), [], undefined, 0, false, { highway, ramps: [] }, [], ['DIAMOND']).slice(0, 2))
      .toEqual([{ label: 'Highway', sites: [{ x: 5, z: 6 }] }, { label: 'Diamond ramps', sites: [], hint: expect.stringMatching(/^Not enough room at/) }]);
  });

  it('says so when there is no way across, and shows it without the details of the blocks', () => {
    // Too small for a highway, and all but filled by a lake.
    const none = [1, 2, 3, 4, 5].map(seed => city(seed, { neighborhoods: 'normal', water: 'LAKE', ramps: all, includeReport: true }, [560, 460])).find(c => !highways(c).length)!;
    expect(rows(none)).toEqual([{ label: 'Highway', sites: [], hint: expect.stringMatching(/^No way for one from edge to edge/) }]);
    const slums = city(34, { sectionType: 'SLUMS', ramps: ['CLOVERLEAF'], includeReport: true });
    expect(slums.report!.map(r => r.label).slice(0, 2)).toEqual(['Highway', 'Cloverleaf']);
  });
});
