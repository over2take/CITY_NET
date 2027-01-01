import { describe, expect, it } from 'vitest';
import { pavedPassage, planAlley } from '../v2/blocks/alleys';
import { libraryModels } from '../buildingSelection';
import { envelope } from '../frontage';
import { generateCity, seededRng, seedFrom } from '../index';
import { courtChoices, courtModels, planOpenCourt, usesCourtRole } from '../v2/sites/openCourts';
import { boulevardEdge } from '../v2/blocks/streetRows';
import type { CityDetails } from '../types';

const site = { x: 0, z: 0, w: 108, d: 78 };
const roads = [-1, 1].flatMap(s => [
  { x1: -60, x2: 60, z1: s * 45, z2: s * 45, width: 4 },
  { x1: s * 60, x2: s * 60, z1: -70, z2: 70, width: 4 },
]);
const run = (options: CityDetails, layout: 'METROPOLIS' | 'GRID' = 'METROPOLIS') => generateCity(
  { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } },
  { layout, sectionType: 'MIXED', roundabouts: 'off', ...options },
  { locations: [], roads: [] }, seededRng(seedFrom('2026')));

describe('open courts', () => {
  it('honors every subset and gates garages on parking', () => {
    const kinds = ['market', 'garden', 'garage'] as const;
    for (let mask = 0; mask < 8; mask++) {
      const courtKinds = Object.fromEntries(kinds.map((k, i) => [k, !!(mask & (1 << i))]));
      for (const garages of [true, false]) {
        const expected = kinds.filter(k => courtKinds[k] && (garages || k !== 'garage'));
        expect(courtChoices({ openCourts: true, courtKinds }, garages)).toEqual(expected);
      }
    }
  });

  it.each(['market', 'garden', 'garage'] as const)('fits %s to the boulevard and keeps the walk clear', kind => {
    for (const side of [-1, 1]) {
      const road = { x1: -60, x2: 60, z1: 45 * side, z2: 57 * side, width: 9 };
      const edge = boulevardEdge(site, side, [road])!;
      const plan = planAlley(site, [edge.projected, ...roads], 10)!;
      const { parts, court } = planOpenCourt(site, plan, side, 0, kind, road)!;
      expect(court.passage).toMatchObject({ w: 6, d: 96, z: side * 3 });
      expect(pavedPassage(court.passage, 0, 'court_walk')).toMatchObject({ width: 2.5, depth: 96, z: side * 3 });
      const stores = parts.filter(p => p.temp_block_id?.includes('shop'));
      expect(stores.length).toBeGreaterThan(0);
      for (const p of stores) expect(Math.tan(p.rotation!)).toBeCloseTo(-.1 * side);
      for (const box of parts.map(envelope)) expect(Math.abs(box.x) - box.width / 2).toBeGreaterThanOrEqual(3);
      const roots = parts.filter(p => !p.parent_name && !p.temp_block_id?.includes('garden'));
      expect(roots).toHaveLength(kind === 'market' ? 8 : 6);
      expect(parts.filter(p => p.rotation_z)).toHaveLength(kind === 'garage' ? 3 : 0);
    }
  });

  it('keeps sidewalks, parking and neighboring plots out of every generated passage', () => {
    const options = { openCourts: true, alleyParking: true };
    const city = run(options);
    expect(new Set(city.openCourts?.map(c => c.kind))).toEqual(new Set(['garden', 'market', 'garage']));
    expect(run(options).openCourts).toEqual(city.openCourts);
    expect(city.roads).toEqual(run({}).roads);
    const boxes = city.buildings.map(envelope);
    for (const { passage: p } of city.openCourts!) {
      expect(boxes.some(b => Math.abs(p.x - b.x) * 2 < p.w + b.width - 1e-6 &&
        Math.abs(p.z - b.z) * 2 < p.d + b.depth - 1e-6)).toBe(false);
    }
  });

  it('allows just gardens without lanes and preserves old generation with no choices', () => {
    const courtKinds = { market: false, garden: true, garage: false };
    const city = run({ openCourts: true, alleysEnabled: false, courtKinds });
    expect(city.alleys).toBeUndefined();
    expect(new Set(city.openCourts?.map(c => c.kind))).toEqual(new Set(['garden']));
    expect(run({ openCourts: true, courtKinds: { ...courtKinds, garden: false } })).toEqual(run({}));
    expect(run({ openCourts: true }, 'GRID').openCourts).toBeUndefined();
  });
});

describe('open court models', () => {
  const plan = planAlley(site, roads, 10)!;
  const library = [1, 2, 3, 4].map(id => ({ id, x: 0, z: 0, y: 0, shape: 'box',
    width: id === 3 ? 34 : 20, depth: 20, height: 15, parts: [] }));
  const roles = { 1: 'residential', 2: 'storefront', 3: 'civic', 4: 'office' } as const;

  it('loads civic models only for market courts and ignores incompatible roles', () => {
    expect(usesCourtRole([], 'residential')).toBe(false);
    expect(usesCourtRole(['garage', 'garden'], 'civic')).toBe(false);
    expect(usesCourtRole(['market'], 'civic')).toBe(true);
    expect(usesCourtRole(['garden'], 'storefront')).toBe(true);
    expect(usesCourtRole(['garage'], 'workshop')).toBe(false);
  });

  it.each(['market', 'garden', 'garage'] as const)('keeps custom %s slots, walks and gardens separate', kind => {
    const models = courtModels(libraryModels(library, roles)).filter(m => m.custom);
    expect(models.map(m => m.key)).toEqual(['custom-1', 'custom-2', 'custom-3']);
    const road = { x1: -60, x2: 60, z1: 45, z2: 57, width: 9 };
    const { parts } = planOpenCourt(site, plan, 1, 0, kind, road, models)!;
    const structures = parts.filter(p => p.design?.startsWith('custom-'));
    expect(structures.filter(p => p.design === 'custom-3')).toHaveLength(kind === 'market' ? 1 : 0);
    expect(structures.filter(p => p.design === 'custom-2')).toHaveLength(kind === 'garden' ? 2 : kind === 'garage' ? 4 : 5);
    expect(parts.some(p => p.design === 'West Deck')).toBe(kind === 'garage');
    const gardens = parts.filter(p => p.temp_block_id?.includes('garden')).map(envelope);
    expect(gardens.length).toBeGreaterThan(0);
    for (const part of structures) {
      const box = envelope(part);
      expect(Math.abs(box.x) - box.width / 2).toBeGreaterThanOrEqual(3);
      expect(gardens.some(g => Math.abs(g.x - box.x) * 2 < g.width + box.width &&
        Math.abs(g.z - box.z) * 2 < g.depth + box.depth)).toBe(false);
      if (part.temp_block_id?.includes('shop')) expect(part.rotation).toBeCloseTo(-Math.atan(.1));
    }
  });

  it('avoids repeats when possible and falls back for oversized assignments', () => {
    const original = planOpenCourt(site, plan, 1, 0, 'market')!;
    expect(original.used.size).toBe(8);
    const models = courtModels(libraryModels(library.map(p => ({ ...p, width: 500 })), roles));
    expect(planOpenCourt(site, plan, 1, 0, 'market', undefined, models)).toEqual(original);
    const next = planOpenCourt(site, plan, 1, 0, 'market', undefined, models, original.used)!;
    const civic = (parts: typeof next.parts) => parts.find(p => p.temp_block_id?.endsWith('anchor1'))!.design;
    expect(civic(next.parts)).not.toBe(civic(original.parts));
  });
});
