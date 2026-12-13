import { expect, it } from 'vitest';
import { generateCity, seededRng } from '../index';
import { alleyParking } from '../parking';
import type { RawBuilding, ServiceAlley } from '../types';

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
    { layout, sectionType: 'MIXED', excludeRoads: false, alleyParking },
    { locations: [], roads: [] }, seededRng(43));
  const base = run();
  const city = run(true);
  const n = base.buildings.length;
  const added = city.buildings.slice(n);
  expect(added.some(p => p.height > .1)).toBe(true);
  expect({ ...city, buildings: city.buildings.slice(0, n) }).toEqual(base);
  expect(added).toEqual(run(true).buildings.slice(n));
  const parcels = city.alleys!.flatMap(a => a.lots);
  for (const p of added) {
    const lot = parcels.find(l => l.plotId === p.temp_block_id)!;
    expect(2 * Math.abs(p.x - lot.x) + p.width).toBeLessThan(lot.w);
    expect(2 * Math.abs(p.z - lot.z) + p.depth).toBeLessThan(lot.d);
    for (const a of city.alleys!) {
      expect(2 * Math.abs(p.x - a.x) >= a.w + p.width || 2 * Math.abs(p.z - a.z) >= a.d + p.depth).toBe(true);
    }
  }
  expect(run(true, 'GRID')).toEqual(run(false, 'GRID'));
});

it('preserves building order when bridge clearance groups the parts of each lot', () => {
  const run = (alleyParking: boolean) => generateCity(
    { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } },
    { layout: 'METROPOLIS', sectionType: 'MIXED', water: 'LAKE', excludeRoads: false, alleyParking },
    { locations: [], roads: [] }, seededRng(43));
  const a = run(false);
  const b = run(true);
  expect(a.overpasses.length).toBeGreaterThan(0);
  expect(b.buildings.length).toBeGreaterThan(a.buildings.length);
  expect(b.buildings.slice(0, a.buildings.length)).toEqual(a.buildings);
});
