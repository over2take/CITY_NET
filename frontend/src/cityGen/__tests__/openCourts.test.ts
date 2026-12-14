import { describe, expect, it } from 'vitest';
import { planAlley } from '../alleys';
import { envelope } from '../frontage';
import { generateCity, seededRng, seedFrom } from '../index';
import { courtChoices, planOpenCourt } from '../openCourts';
import { boulevardEdge } from '../streetRows';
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
      for (const alleyParking of [true, false]) {
        const expected = kinds.filter(k => courtKinds[k] && (alleyParking || k !== 'garage'));
        expect(courtChoices({ openCourts: true, courtKinds, alleyParking })).toEqual(expected);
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
