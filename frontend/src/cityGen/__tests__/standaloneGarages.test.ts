import { garageDesigns } from '../v2/parking/garageSites';
import { expect, it } from 'vitest';
import { generateCity, seededRng, seedFrom } from '../index';
import { standaloneGarage, standaloneDesigns } from '../v2/parking/garageCatalog';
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
  expect(result.parkingAreas).toEqual({ street: 0, alley: 0, garages: 9 });
  expect(result.openCourts).toBeUndefined();
  expect(new Set(decks.map(p => p.design)).size).toBeGreaterThan(1);
  expect(decks.every(p => p.name === 'URBAN' && p.color === '')).toBe(true);
  const roots = decks.filter(p => !p.parent_name);
  expect(roots.map(p => p.temp_block_id)).toEqual(Array.from({ length: 9 }, (_, i) => 'gen_garage_' + i));
  expect(result.report?.find(r => r.label === 'Standalone garages')?.sites)
    .toEqual(roots.map(({ x, z }) => ({ x, z })));
  expect(city().buildings.filter(p => p.temp_block_id?.startsWith('gen_garage_'))).toEqual(decks);
  const disabled = city({ ...options, parkingEnabled: false });
  expect(result.roads).toEqual(disabled.roads);
  expect(result.buildings.length - decks.length).toBeLessThan(disabled.buildings.length);
  expect(city({ ...options, garageDensity: 0 }).buildings).toEqual(disabled.buildings);
});

it('reports zero density, no fit and disabled garages separately', () => {
  const row = (extra: CityDetails, seed?: string) =>
    city(extra, seed).report?.find(r => r.label === 'Standalone garages');
  expect(row({ garageDensity: 0 })).toMatchObject({ sites: [], hint: 'Garage density is 0%.' });
  const small = generateCity({ min: { x: -15, z: -15 }, max: { x: 15, z: 15 } },
    { layout: 'METROPOLIS', sectionType: 'MIXED', parkingEnabled: true, garageDensity: 100, includeReport: true },
    { locations: [], roads: [] }, seededRng(731));
  expect(small.report?.find(r => r.label === 'Standalone garages'))
    .toMatchObject({ sites: [], hint: expect.stringContaining('frontage') });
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

// Part, tilted beam or ramp, and cylinder counts from the approved study.
const signatures = {
  'West Deck': [53, 3, 0],
  'Switchback': [51, 8, 0],
  'Orbit Plaza': [118, 64, 0],
  'Meridian': [46, 0, 0],
  'Skybridge': [68, 0, 0],
  'Terrace House': [41, 0, 0],
  'Freight Hall': [34, 12, 0],
  'Dock Nine': [52, 15, 0],
  'Foundry Yard': [43, 0, 8],
  'Lift Bank': [83, 0, 0],
  'Carousel': [262, 0, 2],
  'Shuttle Pair': [100, 0, 0],
  'Grand Terminal': [226, 0, 0],
  'Helix Center': [502, 256, 0],
  'Crown District': [248, 0, 0],
};

it.each(standaloneDesigns)('%s stays inside its approved volume at every curb', design => {
  const { w, d, height } = garageDesigns[design];
  for (let turn = 0; turn < 4; turn++) {
    const yaw = turn * Math.PI / 2;
    const footprint = { x: -17, z: 39, w: turn % 2 ? d : w, d: turn % 2 ? w : d };
    const parts = standaloneGarage({ design, footprint, reservation: footprint, site: footprint, yaw }, 3);
    expect([parts.length, parts.filter(p => p.rotation_z).length, parts.filter(p => p.shape === 'cylinder').length])
      .toEqual(signatures[design]);
    expect(parts.every((p, i) => p.design === design && p.color === '' && p.temp_block_id === 'gen_garage_3' &&
      p.parent_name === (i ? 'ROOT' : undefined))).toBe(true);
    for (const p of parts) {
      const tilt = Number(p.rotation_z);
      const c = Math.abs(Math.cos(tilt)), s = Math.abs(Math.sin(tilt));
      const box = envelope({ ...p, width: c * p.width + s * p.height });
      const half = (c * p.height + s * p.width) / 2;
      const center = p.y + p.height / 2;
      const overflow = Math.max(Math.abs(p.x - footprint.x) + (box.width - footprint.w) / 2,
        Math.abs(p.z - footprint.z) + (box.depth - footprint.d) / 2, half - center, center + half - height);
      expect(overflow).toBeLessThan(1e-6);
    }
  }
});

it('adds curb yaw to the tangent of each Orbit Plaza ramp segment', () => {
  const footprint = { x: 0, z: 0, w: 32, d: 48 };
  const parts = standaloneGarage({ design: 'Orbit Plaza', footprint, reservation: footprint,
    site: footprint, yaw: Math.PI / 2 }, 1);
  const ramp = parts.filter(p => p.rotation_z);
  ramp.forEach((p, i) => expect(p.rotation).toBeCloseTo(Math.PI / 2 + i * Math.PI / 8));
});
