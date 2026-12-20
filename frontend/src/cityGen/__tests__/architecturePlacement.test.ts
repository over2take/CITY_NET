import { expect, it } from 'vitest';
import { placeArchitecture, type ArchitectureSite } from '../v2/buildings/architecturePlacement';
import { generateCity, seededRng } from '../index';
import { ZONE } from '../zoning';

const road = { x1: -80, z1: 23, x2: 80, z2: 23, width: 4 };
const site = { x: 0, z: 0, w: 42, d: 32, value: .8, heightScale: .85, campus: false, zone: ZONE.URBAN };
function fixture(id: string, plot: ArchitectureSite = site) {
  const base = { x: 0, y: 0, z: 0, width: 20, depth: 20, height: 10,
    shape: 'box', name: 'URBAN', color: '', temp_block_id: id };
  return { sites: new Map([[id, plot]]), buildings: [base, { ...base, parent_name: 'ROOT', y: 10 }],
    existing: [], streets: [road], decks: [], plazas: [], water: [] };
}

it('mixes whole assemblies with existing plots and retains generated names and grouping', () => {
  let count = 0;
  for (let i = 0; i < 60; i++) {
    const input = fixture('gen_' + i);
    const parts = placeArchitecture(input);
    expect(parts).toEqual(placeArchitecture(input));
    if (parts === input.buildings) continue;
    count++;
    expect(parts.length).toBeGreaterThan(2);
    expect(parts.filter(p => !p.parent_name)).toHaveLength(1);
    for (const p of parts) {
      expect(p).toMatchObject({ temp_block_id: 'gen_' + i, name: 'URBAN', color: '' });
      expect(Math.abs(p.x) + p.width / 2).toBeLessThanOrEqual(21);
      expect(Math.abs(p.z) + p.depth / 2).toBeLessThanOrEqual(16);
    }
  }
  expect(count).toBeGreaterThan(5);
  expect(count).toBeLessThan(50);
});

it('keeps originals when a replacement would occupy a reserved or unsafe site', () => {
  const input = Array.from({ length: 60 }, (_, i) => fixture('gen_' + i))
    .find(row => placeArchitecture(row) !== row.buildings)!;
  const polygon = { points: [{ x: -4, z: -4 }, { x: 4, z: -4 }, { x: 0, z: 4 }] };
  for (const change of [
    { streets: [] }, { streets: [{ ...road, z1: 0, z2: 0 }] },
    { decks: [{ ...road, z1: 0, z2: 0 }] }, { water: [polygon] }, { boundary: polygon },
    { plazas: [site] }, { existing: [{ x: 15, z: 0, width: 1, depth: 1 }] },
  ]) expect(placeArchitecture({ ...input, ...change })).toEqual(input.buildings);
});

it('reserves the larger skyline models for suitable sites and scales connected parts together', () => {
  const plot = { ...site, campus: true, zone: ZONE.CORPO, w: 60, d: 40, heightScale: 1 };
  const input = Array.from({ length: 50 }, (_, i) => fixture('gen_' + i, plot))
    .find(row => placeArchitecture(row) !== row.buildings)!;
  const parts = placeArchitecture(input);
  expect(parts[0].name).toBe('CORPO');
  expect(Math.max(...parts.map(p => p.y + p.height))).toBeGreaterThan(100);
  const id = input.buildings[0].temp_block_id;
  const scaled = placeArchitecture(fixture(id, { ...plot, heightScale: .5 }));
  expect(scaled).toEqual(parts.map(p => ({ ...p, y: p.y / 2, height: p.height / 2 })));
  const tiny = fixture(id, { ...plot, w: 8, d: 8 });
  expect(placeArchitecture(tiny)).toEqual(tiny.buildings);
});

it('generates triangular corner buildings in a repeatable city with intact plot links', () => {
  const generate = (seed: number) => generateCity({ min: { x: -350, z: -300 }, max: { x: 350, z: 300 } },
    { layout: 'METROPOLIS', sectionType: 'MIXED', excludeRoads: false, roundabouts: 'off' },
    { locations: [], roads: [] }, seededRng(seed));
  const cities = [42, 731, 2026].map(generate);
  expect(cities[0]).toEqual(generate(42));
  const triangles = cities.flatMap(c => c.buildings.filter(p => p.shape === 'cylinder' && p.polyCount === 3));
  expect(triangles.some(p => p.parent_name === 'ROOT')).toBe(true);
  expect(triangles.every(p => p.temp_block_id)).toBe(true);
});