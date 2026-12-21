import { expect, it } from 'vitest';
import { generateThemedBuildingsForPlot } from '../../components/Buildings';
import { footprintOnRoad, generateCity, seededRng, seedFrom, type GenerateCityOptions } from '../index';

// Same street layout, different parking policy. No extra layout in the GM panel.
const compact = {
  parking: true, streetDensity: 100, garageDensity: 50,
  designs: ['Lift Bank'], features: { bays: false },
} as const;

function run(overrides: Partial<GenerateCityOptions> = {}, preset = true) {
  return generateCity({ min: { x: -350, z: -300 }, max: { x: 350, z: 300 } },
    { layout: 'METROPOLIS', sectionType: 'MIXED', includeReport: true,
      openCourts: true, courtKinds: { market: false, garden: false }, ...overrides },
    { locations: [], roads: [] }, seededRng(seedFrom('2026')),
    preset ? { fillPlot: generateThemedBuildingsForPlot, parkingPreset: compact } : undefined);
}

it('uses the compact catalog for reservations, placement and reports without changing normal defaults', () => {
  const city = run();
  expect(city.parkingAreas).toEqual({ garages: 5, street: 39, alley: 0 });
  const lots = city.buildings.filter(b => b.temp_block_id?.startsWith('gen_parking_'));
  expect(lots.filter(b => !b.parent_name)).toHaveLength(39);
  expect(lots.some(b => footprintOnRoad(city.roads, b.x, b.z, b.width, b.depth))).toBe(false);
  const parts = city.buildings.filter(b => b.temp_block_id?.startsWith('gen_garage_'));
  const roots = parts.filter(b => !b.parent_name);
  expect(roots).toHaveLength(5);
  expect(parts.every(b => b.design === 'Lift Bank' && b.color === '')).toBe(true);
  expect(city.report?.find(r => r.label === 'Standalone garages')?.sites)
    .toEqual(roots.map(({ x, z }) => ({ x, z })));
  expect(city.report?.find(r => r.label === 'Garage Court')?.sites).toHaveLength(1);
  expect(city.report?.some(r => r.label === 'Alley parking')).toBe(false);
  expect(run({}, false).parkingAreas).toBeUndefined();
  expect(run()).toEqual(city);
});

it('keeps court eligibility separate from standalone density and honors saved switches', () => {
  const saved = { garageDensity: 0, surfaceParkingDensity: 0, alleyBays: true };
  const city = run(JSON.parse(JSON.stringify(saved)));
  expect(city.parkingAreas).toEqual({ garages: 0, street: 0, alley: 0 });
  expect(city.openCourts?.map(c => c.kind)).toEqual(['garage', 'garage']);
  expect(city.report?.find(r => r.label === 'Standalone garages')?.hint).toBe('Garage density is 0%.');
  const full = run({ garageDensity: 100, streetLots: false, openCourts: false });
  expect(full.parkingAreas).toEqual({ garages: 9, street: 0, alley: 0 });
  expect(full.openCourts).toBeUndefined();
  expect(full.roads).toEqual(city.roads);
  const off = run({ parkingGarages: false });
  expect(off.openCourts).toBeUndefined();
  expect(off.parkingAreas?.garages).toBe(0);
  expect(off.parkingAreas?.street).toBeGreaterThan(0);
  expect(run({ alleyParking: false })).toEqual(run({ parkingEnabled: false }));
  expect(run({ parkingEnabled: false }).parkingAreas).toBeUndefined();
});

it.each(['BSP', 'GRID', 'SUPERBLOCK', 'RING', 'VORONOI', 'PERIMETER'] as const)(
  'leaves seeded %s output unchanged even with saved parking choices', layout => {
    expect(run({ layout, parkingEnabled: true })).toEqual(run({ layout }, false));
  });
