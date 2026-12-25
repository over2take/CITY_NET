import { expect, it } from 'vitest';
import { generateCity, seededRng } from '../index';
import { alleyDefaults, alleyLabels } from '../v2/blocks/alleyDetails';
import type { GenerateCityOptions } from '../types';

function run(extra: Partial<GenerateCityOptions> = {}, radius = 350) {
  return generateCity({ min: { x: -radius, z: -300 }, max: { x: radius, z: 300 } },
    { layout: 'METROPOLIS', sectionType: 'MIXED', includeReport: true, alleyParking: true,
      alleyDetails: alleyDefaults, openCourts: true, campusLayouts: true, ...extra },
    { locations: [], roads: [] }, seededRng(2026));
}

it('reports the generated groups without changing the seeded city', () => {
  const { report, ...city } = run();
  expect(city).toEqual(run({ includeReport: false }));
  const sites = (label: string) => report!.find(r => r.label === label)!.sites;
  expect(sites('Alleys')).toEqual(city.alleys!.map(({ x, z }) => ({ x, z })));
  expect(sites('Street rows').length).toBeGreaterThan(0);
  expect(sites('Street lots')).toHaveLength(city.parkingAreas!.street);
  expect(sites('Alley parking')).toHaveLength(city.parkingAreas!.alley);
  for (const kind of ['markings', 'utility', 'bins', 'loading'] as const)
    expect(sites(alleyLabels[kind])).toHaveLength(city.alleyCounts![kind]);
  expect(sites('Market Court')).toHaveLength(city.openCourts!.filter(c => c.kind === 'market').length);
  expect(sites('Twin Rivers')).toHaveLength(city.campusLayouts!.filter(c => c.kind === 'twin').length);
});

it('explains zero density, missing sites and missing models separately', () => {
  const { report } = run({ surfaceParkingDensity: 0, modelRoles: { x: 'workshop' } }, 2);
  expect(report).toContainEqual({ label: 'Street lots', sites: [], hint: expect.stringContaining('0%') });
  expect(report).toContainEqual({ label: 'Alley parking', sites: [], hint: expect.stringContaining('No alley') });
  expect(report).toContainEqual({ label: 'Custom structures', sites: [], hint: expect.stringContaining('No compatible') });
});

it('says where the overpass is, or what it needs', () => {
  const row = (extra: Partial<GenerateCityOptions>, radius?: number) => run(extra, radius).report!.find(r => r.label === 'Overpass');
  const [{ x, z }] = row({ overpasses: true })!.sites, [{ points: [a, b] }] = run({ overpasses: true }).overpasses;
  expect([x, z]).toEqual([expect.closeTo((a.x + b.x) / 2), expect.closeTo((a.z + b.z) / 2)]);
  expect(row({ overpasses: true }, 60)).toEqual({ label: 'Overpass', sites: [], hint: expect.stringContaining('dry land') });
  expect(row({})).toBeUndefined();
});

it('omits paused choices and leaves legacy layouts untouched', () => {
  expect(run({ layout: 'GRID' }).report).toBeUndefined();
  expect(run({ excludeRoads: true }).report).toBeUndefined();
  expect(run({ alleysEnabled: false, streetLots: false, parkingGarages: false,
    courtKinds: { market: false, garden: false }, campusKinds: { twin: false, union: false, cascade: false } }).report).toEqual([]);
});
