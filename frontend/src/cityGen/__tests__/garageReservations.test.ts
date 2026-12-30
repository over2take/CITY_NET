import { garageDesigns, type GarageDesign } from '../v2/parking/garageSites';
import { standaloneGarage } from '../v2/parking/garageCatalog';
import { expect, it } from 'vitest';
import { chooseGarages, garageCandidates } from '../v2/parking/garageReservations';
import { generateCity, seededRng } from '../index';
import { ZONE } from '../zoning';
import { envelope } from '../frontage';
import { footprintOnRoad } from '../collision';
import { footprintInWater } from '../water';
import { laneBounds } from '../v2/blocks/streetRows';

const groups = Array.from({ length: 15 }, (_, first) => ({
  first, end: first + 1, site: { x: first * 65, z: 0, w: 55, d: 50 },
}));
const input = {
  groups, water: [], decks: [], reserved: [], existing: [],
  streets: [{ x1: -100, x2: 1100, z1: 30, z2: 30, width: 4 }],
  districts: groups.map(({ first }) => ({
    zone: first === 1 ? ZONE.CORPO : first === 3 ? ZONE.URBAN : ZONE.INDUSTRIAL,
    value: first === 1 ? .9 : .6,
  })),
};
type Input = Parameters<typeof garageCandidates>[0];
type Options = Parameters<typeof garageCandidates>[1];
const reserveGarages = (own: Input, settings: Options, area = 135000) => chooseGarages([garageCandidates(own, settings)], area, settings)[0];
const options = { garages: true, garageDensity: 100, designs: ['West Deck'] as const, bays: true, streetDensity: 80 };

it('caps small layouts and honors disabled and zero-density settings', () => {
  const close = { ...input, groups: groups.slice(0, 2) };
  expect(reserveGarages(close, options)).toHaveLength(1);
  // Three available slots at half density rounds to two, not one.
  expect(reserveGarages(input, { ...options, garageDensity: 50 })).toHaveLength(2);
  expect(reserveGarages({ ...input, groups: groups.slice(0, 6) }, options)).toHaveLength(1);
  expect(reserveGarages(input, { ...options, garages: false })).toEqual([]);
  expect(reserveGarages(input, { ...options, garageDensity: 0 })).toEqual([]);
});

it('starts near offices, favors commercial frontage and spreads later picks', () => {
  const plans = reserveGarages(input, options);
  expect(plans).toHaveLength(3);
  expect(plans[0].site).toBe(groups[1].site);
  expect(plans[1].site.x - plans[0].site.x).toBeGreaterThanOrEqual(300);
  const blocked = { ...input, reserved: [groups[1].site] };
  expect(reserveGarages(blocked, options)[0].site).toBe(groups[3].site);
  expect(reserveGarages({ ...input, streets: [] }, options)).toEqual([]);
  expect(reserveGarages({ ...input, existing: [{ x: 65, z: 0, width: 55, depth: 50 }] }, options)
    .some(p => p.site === groups[1].site)).toBe(false);
});

it('shares the same number out over a city in several pieces, by where they are in the city', () => {
  const list = garageCandidates(input, options), [one, two] = [list.slice(0, 8), list.slice(8)];
  const whole = reserveGarages(input, options), split = chooseGarages([one, two], 135000, options);
  expect(split.map(l => l.length).reduce((a, b) => a + b)).toBe(whole.length);
  expect(new Set(split.flat())).toEqual(new Set(whole));
  // Two pieces with the same ground of their own, far apart in the city: neither is in the way of the other.
  const near = chooseGarages([list.slice(0, 1), list.slice(0, 1)], 1e6, options);
  const far = chooseGarages([list.slice(0, 1), list.slice(0, 1), [], list.slice(0, 1), list.slice(0, 1), list.slice(0, 1), list.slice(0, 1), list.slice(0, 1), list.slice(0, 1), list.slice(0, 1)], 1e6, options, (site, i) => ({ x: site.x + i * 400, z: 0 }));
  expect(near.flat()).toHaveLength(1);
  expect(far.flat()).toHaveLength(2);
  expect(Math.max(...far.map(l => l.length))).toBe(1);
  expect(far[2]).toEqual([]);
  // Side by side in the city, wherever that is, only one of them gets a garage.
  expect(chooseGarages(Array.from({ length: 10 }, () => list.slice(0, 1)), 1e6, options, () => ({ x: 1000, z: 0 })).flat()).toHaveLength(1);
  expect(chooseGarages([[], []], 1e6, options)).toEqual([[], []]);
});

function run(garageDensity: number, water: 'NONE' | 'RIVER' = 'NONE') {
  return generateCity({ min: { x: -450, z: -450 }, max: { x: 450, z: 450 } },
    { layout: 'METROPOLIS', sectionType: 'MIXED', parkingEnabled: true, garageDensity, water,
      campusLayouts: true, openCourts: true, parkPonds: true, campusInfill: 3, courtDetail: 3 },
    { locations: [], roads: [] }, seededRng(42));
}

it('adds sites progressively on a 900 × 900 map and keeps the same road plan', () => {
  const base = run(0);
  expect(base.parkingAreas!.garages).toBe(0);
  let last: string[] = [];
  for (const [density, min, max] of [[25, 3, 5], [50, 6, 10], [75, 10, 15], [100, 15, 20]]) {
    const city = run(density);
    expect(city.roads).toEqual(base.roads);
    const roots = city.buildings.filter(p => !p.parent_name && p.temp_block_id?.startsWith('gen_garage_'));
    expect(roots.length).toBeGreaterThanOrEqual(min);
    expect(roots.length).toBeLessThanOrEqual(max);
    const sites = roots.map(p => [p.x, p.z].join(':'));
    expect(sites.slice(0, last.length)).toEqual(last);
    last = sites;
  }
});

it.each(['NONE', 'RIVER'] as const)('keeps garage footprints clear of other uses on %s maps', water => {
  const city = run(100, water);
  const roots = city.buildings.filter(p => !p.parent_name && p.temp_block_id?.startsWith('gen_garage_'));
  expect(roots.length).toBeGreaterThan(0);
  const obstacles = city.buildings.filter(p => !p.temp_block_id?.startsWith('gen_garage_')).map(envelope);
  const paths = [...(city.alleys ?? []).map(laneBounds), ...(city.openCourts ?? []).map(c => c.passage),
    ...(city.campusLayouts ?? []).map(c => c.passage), ...(city.plazas ?? [])];
  const footprints = roots.map(root => {
    const design = root.design as GarageDesign;
    const { w, d } = garageDesigns[design];
    const origin = { x: 0, z: 0, w, d };
    const yaw = root.rotation!;
    const [offset] = standaloneGarage({ design, footprint: origin, reservation: origin, site: origin, yaw }, 0);
    const swap = Math.abs(Math.sin(yaw)) > .5;
    return { x: root.x - offset.x, z: root.z - offset.z, w: swap ? d : w, d: swap ? w : d };
  });
  for (const [i, { x, z, w, d }] of footprints.entries()) {
    expect(footprintOnRoad(city.roads, x, z, w, d)).toBe(false);
    expect(footprintInWater(city.waterBodies, x, z, w, d)).toBe(false);
    expect(paths.some(p => Math.abs(p.x - x) * 2 < p.w + w && Math.abs(p.z - z) * 2 < p.d + d)).toBe(false);
    expect(obstacles.some(p => Math.abs(p.x - x) * 2 < p.width + w - 1e-6 &&
      Math.abs(p.z - z) * 2 < p.depth + d - 1e-6)).toBe(false);
    for (const other of footprints.slice(i + 1)) {
      expect(Math.hypot(other.x - x, other.z - z)).toBeGreaterThanOrEqual(100);
    }
  }
});
