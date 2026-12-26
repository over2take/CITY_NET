import { pavedPassage } from '../v2/blocks/alleys';
import { describe, expect, it } from 'vitest';
import { generateThemedBuildingsForPlot } from '../../components/Buildings';
import { buildingModels, selectBuilding } from '../v2/buildings/modelSelection';
import { libraryModels, type LibraryModel } from '../buildingSelection';
import { designCampus, placeCampusLayouts } from '../v2/sites/campusLayouts';
import { ORIGINAL_CORPORATE_COUNT } from '../corporatePool';
import { envelope } from '../frontage';
import { generateCity, seededRng, type CityDetails } from '../index';

const models = buildingModels(generateThemedBuildingsForPlot, ORIGINAL_CORPORATE_COUNT);
const site = { x: 0, z: 0, w: 108, d: 78 };
const roads = [-1, 1].flatMap(s => [
  { x1: -60, x2: 60, z1: s * 45, z2: s * 45, width: 4 },
  { x1: s * 60, x2: s * 60, z1: -70, z2: 70, width: 4 },
]);
const campus = { group: { site, first: 0, end: 4 }, anchor: 1, tower: site, plaza: site };
const root = { name: 'Studio', x: 80, z: 20, y: 3, width: 30, depth: 24, height: 50,
  color: '#123456', shape: 'box', rotation: .1, description: 'private', npcs: 'private' };
const prefab: LibraryModel = { ...root, id: 7, parts: [{ ...root, x: 76, width: 12, y: 53 }] };
// This seed fits all three campus kinds after the opposite streets share a junction.
const run = (options: CityDetails = {}) => generateCity(
  { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } },
  { layout: 'METROPOLIS', sectionType: 'MIXED', roundabouts: 'off', alleyParking: true,
    openCourts: true, campusLayouts: true, courtDetail: 3, campusInfill: 3, ...options },
  { locations: [], roads: [] }, seededRng(2055));

describe('role-based building selection', () => {
  it('draws all original, named and catalog headquarters and avoids repeats', () => {
    const pool = models.filter(m => m.role === 'headquarters');
    expect(pool).toHaveLength(29);
    const used = new Set<string>();
    for (const m of pool) {
      const lot = { ...site, w: 54, d: 42 };
      const item = selectBuilding(pool, 'headquarters', lot, seededRng(3), new Set(), used)!;
      expect(used.has(item.key)).toBe(false);
      used.add(item.key);
      expect(m.fits(lot)).toBe(true);
      expect(item.parts.filter(p => !p.parent_name)).toHaveLength(1);
      for (const b of item.parts.map(envelope)) {
        expect(Math.abs(b.x) * 2 + b.width).toBeLessThanOrEqual(54.001);
        expect(Math.abs(b.z) * 2 + b.depth).toBeLessThanOrEqual(42.001);
      }
    }
  });

  it('uses only assigned geometry, reads edits and keeps the original intact', () => {
    const build = (source: LibraryModel) => libraryModels([source], { 7: 'office' })[0];
    expect(libraryModels([prefab], {})).toEqual([]);
    expect(build({ ...prefab, width: 0 })).toBeUndefined();
    expect(build({ ...prefab, rotation_z: 1 })).toBeUndefined();
    const model = build(prefab);
    expect(model.role).toBe('office');
    expect(model.fits({ ...site, w: 3 })).toBe(false);
    const [base, top] = model.draw(site, 1);
    expect(base.y).toBe(0);
    expect(top.y).toBeCloseTo(base.height);
    expect(top.parent_name).toBe('ROOT');
    expect(base.rotation).toBe(.1);
    for (const field of ['id', 'npcs', 'description', 'parts', 'classification']) expect(base).not.toHaveProperty(field);
    expect(build({ ...prefab, height: 31 }).draw(site, 1)[0].height).not.toEqual(base.height);
    expect(prefab.height).toBe(50);
  });
});

describe('corporate campus layouts', () => {
  it.each(['twin', 'union', 'cascade'] as const)('keeps a clear passage through %s on either diagonal', kind => {
    for (const frontage of [-1, 1]) {
      const road = { x1: -60, x2: 60, z1: frontage * 45, z2: frontage * 57, width: 9 };
      const input = { ...campus, group: { ...campus.group, frontage } };
      const { parts, layout } = designCampus(input, kind, [road, ...roads], models, new Set(), 3)!;
      expect(layout.passage.w).toBe(6);
      expect(pavedPassage(layout.passage, 0, 'court_walk')).toMatchObject({
        shape: 'court_walk', width: 2.5, depth: layout.passage.d,
      });
      expect(layout.designs.length).toBe(kind === 'union' ? 4 : 6);
      expect(new Set(layout.designs).size).toBe(layout.designs.length);
      expect(parts.some(p => p.temp_block_id?.startsWith('gen_court_'))).toBe(true);
      for (const p of parts.filter(p => p.name === 'MARKETS')) expect(Math.tan(p.rotation!)).toBeCloseTo(-.1 * frontage);
      for (const box of parts.map(envelope)) {
        expect(Math.abs(box.x - layout.passage.x) - box.width / 2).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('places an assigned prefab as a complete themed group without copying its metadata', () => {
    const available = [...libraryModels([prefab], { 7: 'headquarters' }),
      ...models.filter(m => m.role !== 'headquarters')];
    const { parts, layout } = designCampus(campus, 'twin', roads, available, new Set(), 0)!;
    expect(layout.designs[0]).toBe('custom-7');
    const hq = parts.filter(p => p.temp_block_id === 'gen_1');
    expect(hq).toHaveLength(2);
    expect(hq[0]).toMatchObject({ color: '', name: 'CORPO', design: 'custom-7' });
    expect(hq[1].parent_name).toBe('ROOT');
    expect(hq[0]).not.toHaveProperty('description');
    expect(hq[0]).not.toHaveProperty('npcs');
  });

  it('retains the existing tower when another structure occupies the site', () => {
    const buildings = [{ ...root, x: -10, z: 0, temp_block_id: 'gen_1' }];
    const result = placeCampusLayouts({ choices: ['twin'], level: 0, campuses: [campus], models, buildings,
      existing: [{ x: -22, z: 12, width: 3, depth: 3 }], roads: () => roads, decks: [], water: [] });
    expect(result.placed).toEqual([]);
    expect(result.buildings).toEqual(buildings);
  });

  it('isolates settings and reserves walks from other generation stages', () => {
    const city = run();
    expect(new Set(city.campusLayouts?.map(c => c.kind))).toEqual(new Set(['twin', 'union', 'cascade']));
    expect(run().campusLayouts).toEqual(city.campusLayouts);
    const off = run({ campusLayouts: false });
    expect(city.roads).toEqual(off.roads);
    expect(run({ campusKinds: { twin: false, cascade: false, union: false } })).toEqual(off);
    expect(new Set(run({ campusKinds: { twin: false, cascade: false } }).campusLayouts?.map(c => c.kind)))
      .toEqual(new Set(['union']));
    for (const { passage: p } of city.campusLayouts!) {
      expect(city.buildings.map(envelope).some(b => Math.abs(b.x - p.x) * 2 < b.width + p.w - .001 &&
        Math.abs(b.z - p.z) * 2 < b.depth + p.d - .001)).toBe(false);
    }
  });
});
