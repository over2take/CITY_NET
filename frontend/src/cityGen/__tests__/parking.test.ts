import { resolveDetails } from '../v2/details/detailSettings';
import { surfaceParking } from '../v2/parking/surfaceParking';
import { describe, expect, it } from 'vitest';
import { generateCity, seededRng } from '../index';
import { alleyParking } from '../v2/parking/parking';
import type { CityDetails, RawBuilding, ServiceAlley } from '../types';

const lane: ServiceAlley = {
  x: 0, z: 0, w: 60, d: 7,
  lots: [{ plotId: 'plot', x: 0, z: 13.5, w: 16, d: 20 }],
};
const root: RawBuilding = {
  name: 'URBAN', x: 0, z: 13.5, y: 0, width: 10, depth: 10, height: 10,
  temp_block_id: 'plot', shape: 'box', color: '',
};

it('fits two parking formats and keeps one empty space in each row', () => {
  for (const [depth, bays, length] of [[10, 6, 3], [15, 3, 1.6]]) {
    const parts = alleyParking([lane], [{ ...root, depth }]);
    expect(parts.filter(p => p.width === .1 && p.depth === length)).toHaveLength(bays + 1);
    expect(parts.filter(p => p.depth === .1)).toHaveLength(1);
    expect(parts.filter(p => p.height > .1).length).toBeLessThan(bays);
    for (const p of parts) {
      expect(p).toMatchObject({ temp_block_id: 'plot', parent_name: 'ROOT', color: '', name: 'URBAN' });
      expect(p.z - p.depth / 2).toBeGreaterThan(3.5);
      expect(p.z + p.depth / 2).toBeLessThan(root.z - depth / 2);
    }
  }
});

it('rejects an obstructing wing, missing or distant root, rotation and narrow lots', () => {
  const wing = { ...root, parent_name: 'ROOT', z: 10.6 };
  for (const row of [[root, wing], [wing], [{ ...root, z: 29 }], [{ ...root, rotation: .3 }]]) {
    expect(alleyParking([lane], row)).toEqual([]);
  }
  expect(alleyParking([{ ...lane, lots: [{ ...lane.lots[0], w: 5 }] }], [root])).toEqual([]);
});

it('only appends repeatable details inside the correct parcels and keeps every alley open', () => {
  const run = (alleyParking?: boolean, layout: 'METROPOLIS' | 'GRID' = 'METROPOLIS') => generateCity(
    { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } },
    { layout, sectionType: 'MIXED', excludeRoads: false, alleyParking, garageDensity: 0 },
    { locations: [], roads: [] }, seededRng(43));
  const base = run();
  const city = run(true);
  const n = base.buildings.length;
  const added = city.buildings.slice(n);
  expect(added.some(p => p.height > .1)).toBe(true);
  expect(city.parkingAreas).toEqual({
    garages: 0,
    street: added.filter(p => !p.parent_name).length,
    alley: new Set(added.filter(p => !p.temp_block_id?.startsWith('gen_parking_')).map(p => p.temp_block_id)).size,
  });
  expect({ ...city, parkingAreas: undefined, buildings: city.buildings.slice(0, n) }).toEqual(base);
  expect(added).toEqual(run(true).buildings.slice(n));
  const parcels = city.alleys!.flatMap(a => a.lots);
  for (const p of added) {
    if (!p.temp_block_id?.startsWith('gen_parking_')) {
      const lot = parcels.find(l => l.plotId === p.temp_block_id)!;
      expect(2 * Math.abs(p.x - lot.x) + p.width).toBeLessThan(lot.w);
      expect(2 * Math.abs(p.z - lot.z) + p.depth).toBeLessThan(lot.d);
    }
    for (const a of city.alleys!) {
      expect(2 * Math.abs(p.x - a.x) >= a.w + p.width || 2 * Math.abs(p.z - a.z) >= a.d + p.depth).toBe(true);
    }
  }
  expect(run(true, 'GRID')).toEqual(run(false, 'GRID'));
});

it('preserves building order when bridge clearance groups the parts of each lot', () => {
  // Seed 45 has two lake crossings within the V2 span limit.
  const run = (alleyParking: boolean) => generateCity(
    { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } },
    { layout: 'METROPOLIS', sectionType: 'MIXED', water: 'LAKE', excludeRoads: false, alleyParking, garageDensity: 0 },
    { locations: [], roads: [] }, seededRng(45));
  // What stands by the water comes after it.
  const own = (c: ReturnType<typeof run>) => ({ ...c, buildings: c.buildings.filter(p => !/^gen_(plaza|waterside)_/.test(p.temp_block_id ?? '')) });
  const a = own(run(false));
  const b = own(run(true));
  expect(a.overpasses.length).toBeGreaterThan(0);
  expect(b.overpasses).toEqual(a.overpasses);
  expect(b.buildings.length).toBeGreaterThan(a.buildings.length);
  expect(b.buildings.slice(0, a.buildings.length)).toEqual(a.buildings);
});

it('connects paired rows to a real street and protects a six-unit driveway', () => {
  const street = { x1: -20, x2: 20, z1: -15, z2: -15, width: 4 };
  const site = { x: 0, z: 0, w: 15, d: 20 };
  const input = { sites: [site], streets: [street], buildings: [], decks: [], existing: [], reserved: [], water: [], density: 100 };
  const lot = surfaceParking(input);
  expect(lot.filter(p => !p.parent_name)).toHaveLength(1);
  expect(lot.filter(p => p.height === .04)).toHaveLength(16);
  for (const p of lot) {
    expect(Math.abs(p.x) - p.width / 2).toBeGreaterThanOrEqual(3);
    expect(p.z - p.depth / 2).toBeGreaterThan(-10);
    expect(p.z + p.depth / 2).toBeLessThan(10);
  }
  const entrance = { x: 0, z: -12, width: 1, depth: 1 };
  const pond = { points: [{ x: -1, z: -8 }, { x: 1, z: -8 }, { x: 0, z: -7 }] };
  for (const change of [
    { streets: [] }, { streets: [{ ...street, x2: 6 }] }, { density: 0 },
    { existing: [entrance] }, { buildings: [root, { ...root, ...entrance }] },
    { reserved: [site] }, { decks: [{ ...street, z1: -10, z2: -10 }] },
    { water: [pond] }, { boundary: pond },
    { streets: [street, { ...street, z1: -7, z2: -7 }] },
  ]) expect(surfaceParking({ ...input, ...change })).toEqual([]);
});

it('adds street lots without alleys and keeps existing lots identical as density increases', () => {
  const run = (surfaceParkingDensity: number) => generateCity(
    { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } },
    { layout: 'METROPOLIS', sectionType: 'MIXED', water: 'RIVER', excludeRoads: false,
      alleysEnabled: false, alleyParking: true, garageDensity: 0, surfaceParkingDensity },
    { locations: [], roads: [] }, seededRng(43));
  // What stands by the water comes after it.
  const own = (c: ReturnType<typeof run>) => ({ ...c, buildings: c.buildings.filter(p => !/^gen_(plaza|waterside)_/.test(p.temp_block_id ?? '')) });
  const base = own(run(0));
  const mid = own(run(50));
  const full = own(run(100));
  expect(base.alleys).toBeUndefined();
  expect(base.buildings.some(p => p.temp_block_id?.startsWith('gen_parking_'))).toBe(false);
  const ids = new Set(mid.buildings.slice(base.buildings.length).map(p => p.temp_block_id));
  expect(ids.size).toBeGreaterThan(5);
  expect(full.buildings.length).toBeGreaterThan(mid.buildings.length);
  expect(full.buildings.filter(p => ids.has(p.temp_block_id))).toEqual(mid.buildings.slice(base.buildings.length));
  expect(base.parkingAreas).toEqual({ street: 0, alley: 0, garages: 0 });
  expect(full.parkingAreas!.street).toBeGreaterThan(ids.size);
  expect({ ...full, parkingAreas: base.parkingAreas, buildings: full.buildings.slice(0, base.buildings.length) }).toEqual(base);
});

it('centers a larger lot on an open superblock and favors nearby buildings over empty corners', () => {
  const site = { x: 0, z: 0, w: 100, d: 100 };
  const street = { x1: -55, x2: 55, z1: -55, z2: -55, width: 5 };
  const input = { sites: [site], streets: [street], buildings: [], decks: [], existing: [], reserved: [], water: [], density: 100 };
  const lot = surfaceParking(input);
  const stripes = lot.filter(p => p.width === .1);
  expect(stripes.map(p => p.x)).toEqual([-13.5, -1.5, 1.5, 13.5]);
  expect(stripes.every(p => p.depth === 23)).toBe(true);
  const parents = lot.filter(p => !p.parent_name);
  expect(parents).toHaveLength(1);
  for (const p of lot) {
    expect(Math.hypot(p.x - parents[0].x, p.z - parents[0].z)).toBeLessThan(20);
    expect(Math.abs(Math.abs(p.x) - 7.5) - p.width / 2).toBeGreaterThanOrEqual(2.999);
  }
  const short = surfaceParking({ ...input, streets: [{ ...street, x1: -14, x2: 14 }] });
  expect(short.filter(p => p.width === .1)).toHaveLength(2);
  const shifted = surfaceParking({ ...input, buildings: [{ ...root, x: 39, z: -22 }] });
  expect(Math.min(...shifted.map(p => p.x))).toBeGreaterThan(-4);
});

describe('shared generator dependencies', () => {
  const settings = { layout: 'METROPOLIS', sectionType: 'MIXED', alleyParking: true, openCourts: true,
    campusLayouts: true, campusInfill: 2, courtDetail: 2 } as const;
  it('pauses features without losing choices and accepts another preset', () => {
    for (const change of [{ excludeRoads: true }, { layout: 'GRID' }, { sectionType: 'URBAN' }] as const) {
      const result = resolveDetails({ ...settings, ...change });
      expect(result).toMatchObject({ enabled: false, alleys: false, parking: false, streetDensity: 0,
        bays: false, courts: [], campuses: [], infill: 0, courtDetail: 0 });
      expect(result.usesRole('storefront')).toBe(false);
    }
    const alternate = resolveDetails({ ...settings, layout: 'GRID' }, { supported: true, streetDensity: 35 });
    expect(alternate.streetDensity).toBe(35);
    expect(alternate.bays).toBe(true);
    expect(resolveDetails(settings).streetDensity).toBe(80);
    const none = resolveDetails({ ...settings, alleysEnabled: false, campusKinds: { twin: false, union: false, cascade: false },
      courtKinds: { garage: false, market: false, garden: false } });
    expect(none.usesRole('office')).toBe(false);
    expect(none.usesRole('civic')).toBe(false);
    expect(none.courtDetail).toBe(2);
    expect(none.infill).toBe(2);
  });

  it('places only the requested types and keeps Garage Court independent of street density', () => {
    const run = (extra: CityDetails) => generateCity(
      { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } },
      { ...settings, ...extra }, { locations: [], roads: [] }, seededRng(2026));
    const all = run({});
    expect(all.parkingAreas!.street).toBeGreaterThan(0);
    expect(all.parkingAreas!.alley).toBeGreaterThan(0);
    expect(all.openCourts!.some(c => c.kind === 'garage')).toBe(true);
    const noBays = run({ alleyBays: false });
    expect(noBays.parkingAreas!.alley).toBe(0);
    expect(noBays.parkingAreas!.street).toBeGreaterThan(0);
    for (const opt of [{ streetLots: false }, { surfaceParkingDensity: 0 }]) {
      const noLots = run(opt);
      expect(noLots.parkingAreas!.street).toBe(0);
      expect(noLots.parkingAreas!.alley).toBeGreaterThan(0);
      expect(noLots.openCourts).toEqual(all.openCourts);
    }
    const noGarage = run({ parkingGarages: false });
    expect(noGarage.openCourts!.some(c => c.kind === 'garage')).toBe(false);
    expect(noGarage.buildings.some(b => b.design === 'West Deck')).toBe(false);
    expect(run({ alleyParking: false }).parkingAreas).toBeUndefined();
  });
});
