import { expect, it } from 'vitest';
import { campusBuilding, campusInfill } from '../v2/sites/campusInfill';
import { createIsBlocked, footprintOnRoad, SpatialGrid } from '../collision';
import { generateCity, seededRng } from '../index';
import { footprintInWater } from '../water';
import type { Block } from '../types';

it('keeps each annex in its lot with one editable root in all orientations', () => {
  for (const face of ['north', 'south', 'east', 'west'] as const) {
    for (const style of ['office', 'service', 'studio'] as const) {
      const parts = campusBuilding(style, { x: 0, z: 0, w: 20, d: 14 }, face);
      expect(parts.filter(p => !p.parent_name)).toHaveLength(1);
      expect(parts.length).toBeGreaterThanOrEqual(6);
      for (const p of parts) {
        expect(p).toMatchObject({ name: 'CORPO', color: '' });
        expect(Math.abs(p.x) * 2 + p.width).toBeLessThanOrEqual(20);
        expect(Math.abs(p.z) * 2 + p.depth).toBeLessThanOrEqual(14);
        expect(Math.hypot(p.x - parts[0].x, p.z - parts[0].z)).toBeLessThan(20);
      }
    }
  }
});

const site = { x: 0, z: 0, w: 100, d: 80 };
const street = { x1: -55, x2: 55, z1: -45, z2: -45, width: 4 };

it('aligns to the curb, preserves the approach and keeps smaller levels stable', () => {
  function run(limit: number) {
    const areas: Block[] = [];
    const grid = new SpatialGrid();
    const parts = campusInfill({
      site, id: 'sample', streets: [street], limit, blocked: createIsBlocked(grid, [], false),
      reserve: b => {
        grid.add({ x: b.x, z: b.z, width: b.w, depth: b.d });
        areas.push(b);
      },
    });
    return { areas, parts };
  }
  const { areas, parts } = run(3);
  expect(areas.map(b => b.d)).toEqual([17, 20, 17]);
  expect(areas.every(b => b.z - b.d / 2 === -43)).toBe(true);
  expect(parts.filter(p => !p.parent_name).map(p => p.temp_block_id))
    .toEqual(['sample_office', 'sample_service', 'sample_studio']);
  const office = parts.filter(p => p.temp_block_id === 'sample_office');
  expect(office[4].z).toBeLessThan(office[0].z);
  expect(run(1).parts).toEqual(office);
  expect(run(0).parts).toEqual([]);
  for (const [i, a] of areas.entries()) {
    for (const b of areas.slice(i + 1)) expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(23);
  }
});

it('skips severed streets, blocked entrances and a road crossing the footprint', () => {
  const input = { site: { ...site, w: 14 }, id: 'test', limit: 1, streets: [street],
    blocked: () => false, reserve: () => {} };
  expect(campusInfill(input).length).toBeGreaterThan(0);
  expect(campusInfill({ ...input, streets: [{ ...street, x2: 1 }] })).toEqual([]);
  expect(campusInfill({ ...input, blocked: (_x, z, _w, d) => z - d / 2 < -42 })).toEqual([]);
  expect(campusInfill({ ...input, streets: [street, { x1: 0, x2: 0, z1: -50, z2: 50, width: 5 }] })).toEqual([]);
});

it.each(['NONE', 'RIVER'] as const)('adds only clear annexes after parking and courts on %s maps', water => {
  const run = (campusInfill?: number, excludeRoads = false) => generateCity(
    { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } },
    { layout: 'METROPOLIS', sectionType: 'MIXED', water, excludeRoads, alleyParking: true, courtDetail: 3, campusInfill },
    { locations: [], roads: [] }, seededRng(42));
  // What stands by the water and the squares on empty blocks come last of all.
  const own = (c: ReturnType<typeof run>) => ({ ...c, buildings: c.buildings.filter(p => !/^gen_(plaza|waterside)_/.test(p.temp_block_id ?? '')) });
  const base = own(run());
  const city = own(run(3));
  const n = base.buildings.length;
  expect({ ...city, buildings: city.buildings.slice(0, n) }).toEqual(base);
  const added = city.buildings.slice(n);
  expect(added.length).toBeGreaterThan(0);
  expect(own(run(3)).buildings.slice(n)).toEqual(added);
  expect(run(3, true).buildings.some(p => p.temp_block_id?.startsWith('gen_annex_'))).toBe(false);
  for (const p of added) {
    expect(footprintOnRoad(city.roads, p.x, p.z, p.width, p.depth)).toBe(false);
    expect(footprintInWater(city.waterBodies, p.x, p.z, p.width, p.depth)).toBe(false);
    for (const b of [...city.plazas!, ...(city.alleys ?? [])]) {
      expect(Math.abs(b.x - p.x) * 2 >= b.w + p.width || Math.abs(b.z - p.z) * 2 >= b.d + p.depth).toBe(true);
    }
  }
});
