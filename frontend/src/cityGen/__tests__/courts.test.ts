import { expect, it } from 'vitest';
import { courtDetails } from '../v2/sites/courts';
import { generateCity, seededRng } from '../index';
import { footprintOnRoad } from '../collision';
import { footprintInWater } from '../water';

const plaza = { x: 0, z: 0, w: 28, d: 24 };
const court = (level: number, side = 1) => courtDetails(plaza, side, 'entry', level, () => false);

it('offers open, lit, landscaped and sheltered courts with separate editable terraces', () => {
  expect(court(0)).toEqual([]);
  expect(court(1)).toHaveLength(12);
  expect(court(2).filter(p => p.shape === 'pyramid')).toHaveLength(10);
  expect(court(2).some(p => p.width === 5.6)).toBe(false);
  const parts = court(3);
  expect(parts.filter(p => p.width === 5.6)).toHaveLength(2);
  expect(parts.filter(p => p.width === 4.6)).toHaveLength(1);
  expect(parts.filter(p => !p.parent_name)).toHaveLength(2);
  expect(court(3, -1)).toEqual(parts.map(p => ({ ...p, x: -p.x })));
  for (const p of parts) {
    const root = parts.find(r => !r.parent_name && r.temp_block_id === p.temp_block_id)!;
    expect(Math.hypot(root.x - p.x, root.z - p.z)).toBeLessThan(20);
    expect(p.name).toBe('CORPO');
    expect(p.color).toBe('');
    expect(Math.abs(p.z) - p.depth / 2).toBeGreaterThanOrEqual(5);
    expect(Math.abs(p.z) + p.depth / 2).toBeLessThan(12);
  }
});

it('shortens the terrace at a wide street and skips blocked or undersized sides', () => {
  const parts = courtDetails(plaza, 1, 'test', 3, (x, z, w) => z < 0 || x + w / 2 > 0);
  expect(parts.length).toBeGreaterThan(0);
  for (const p of parts) {
    expect(p.x + p.width / 2).toBeLessThan(0);
    expect(p.z).toBeGreaterThan(0);
  }
  expect(courtDetails({ ...plaza, d: 18 }, 1, 'test', 3, () => false)).toEqual([]);
  expect(courtDetails({ ...plaza, w: 15 }, 1, 'test', 3, () => false)).toEqual([]);
});

it.each(['NONE', 'RIVER'] as const)('preserves parking, towers and clear approaches with %s', water => {
  const run = (courtDetail?: number, excludeRoads = false) => generateCity(
    { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } },
    { layout: 'METROPOLIS', sectionType: 'MIXED', water, excludeRoads, alleyParking: true, courtDetail },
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
  expect(run(3, true).buildings.some(p => p.temp_block_id?.startsWith('gen_court_'))).toBe(false);
  for (const p of added) {
    expect(city.plazas!.some(a => Math.abs(p.x - a.x) * 2 + p.width <= a.w &&
      Math.abs(p.z - a.z) * 2 + p.depth <= a.d && Math.abs(p.z - a.z) * 2 - p.depth >= 10)).toBe(true);
    expect(footprintOnRoad(city.roads, p.x, p.z, p.width, p.depth)).toBe(false);
    expect(footprintInWater(city.waterBodies, p.x, p.z, p.width, p.depth)).toBe(false);
  }
});
