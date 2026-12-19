import { expect, it } from 'vitest';
import { generateCity, seededRng, seedFrom } from '../index';
import { standaloneGarage } from '../garageCatalog';
import { envelope } from '../frontage';
import type { CityDetails } from '../types';

function city(extra: CityDetails = {}, seed = '42') {
  return generateCity({ min: { x: -350, z: -300 }, max: { x: 350, z: 300 } },
    { layout: 'METROPOLIS', sectionType: 'MIXED', includeReport: true, parkingEnabled: true,
      garageDensity: 100, ...extra }, { locations: [], roads: [] }, seededRng(seedFrom(seed)));
}

it('builds repeatable standalone decks without courts, street lots or alley bays', () => {
  const options = { streetLots: false, alleyBays: false, openCourts: false };
  const result = city(options);
  const decks = result.buildings.filter(p => p.temp_block_id?.startsWith('gen_garage_'));
  expect(result.parkingAreas).toEqual({ street: 0, alley: 0, garages: 2 });
  expect(result.openCourts).toBeUndefined();
  expect(decks).toHaveLength(106);
  expect(decks.every(p => p.name === 'URBAN' && p.design === 'West Deck' && p.color === '')).toBe(true);
  const roots = decks.filter(p => !p.parent_name);
  expect(roots.map(p => p.temp_block_id)).toEqual(['gen_garage_0', 'gen_garage_1']);
  expect(result.report?.find(r => r.label === 'Standalone garages')?.sites)
    .toEqual(roots.map(({ x, z }) => ({ x, z })));
  expect(city().buildings.filter(p => p.design === 'West Deck')).toEqual(decks);
  const disabled = city({ ...options, parkingEnabled: false });
  expect(result.roads).toEqual(disabled.roads);
  expect(result.buildings.filter(p => !decks.includes(p))).toEqual(disabled.buildings);
});

it('reports zero density, no fit and disabled garages separately', () => {
  const row = (extra: CityDetails, seed?: string) =>
    city(extra, seed).report?.find(r => r.label === 'Standalone garages');
  expect(row({ garageDensity: 0 })).toMatchObject({ sites: [], hint: 'Garage density is 0%.' });
  expect(row({}, '731')).toMatchObject({ sites: [], hint: expect.stringContaining('frontage') });
  expect(row({ parkingGarages: false })).toBeUndefined();
  expect(row({ parkingEnabled: false })).toBeUndefined();
  const without = city({ openCourts: true, garageDensity: 0 }, '2026');
  expect(without.openCourts?.some(c => c.kind === 'garage')).toBe(true);
  expect(without.parkingAreas?.garages).toBe(0);
});

it.each([0, 1, 2, 3])('fits all parts at quarter turn %i and retains the three ramp tilts', turn => {
  const footprint = { x: -68, z: 25, w: turn % 2 ? 29 : 40, d: turn % 2 ? 40 : 29 };
  const yaw = turn * Math.PI / 2;
  const group = standaloneGarage({ design: 'West Deck', footprint, reservation: footprint, site: footprint, yaw }, 7);
  expect(group[0]).toMatchObject({ rotation: yaw, temp_block_id: 'gen_garage_7' });
  expect(group.slice(1).every(p => p.parent_name === 'ROOT')).toBe(true);
  expect(group.filter(p => p.rotation_z).map(p => Math.sign(p.rotation_z!))).toEqual([1, -1, 1]);
  for (const part of group) {
    const box = envelope(part);
    expect(Math.abs(box.x - footprint.x) * 2 + box.width).toBeLessThanOrEqual(footprint.w + 1e-6);
    expect(Math.abs(box.z - footprint.z) * 2 + box.depth).toBeLessThanOrEqual(footprint.d + 1e-6);
  }
});
