import { describe, expect, it } from 'vitest';
import { libraryModels } from '../buildingSelection';
import { planAlley } from '../v2/blocks/alleys';
import { envelope } from '../frontage';
import { generateCity, seededRng, seedFrom } from '../index';
import { boulevardEdge, laneBounds, streetModels, streetRow } from '../v2/blocks/streetRows';

const site = { x: 0, z: 0, w: 108, d: 78 };
const roads = [-1, 1].flatMap(s => [
  { x1: -60, x2: 60, z1: s * 45, z2: s * 45, width: 4 },
  { x1: s * 60, x2: s * 60, z1: -70, z2: 70, width: 4 },
]);

describe('Metropolis street rows', () => {
  it.each([[.36, 5, 10, 4], [.35, 4, 7, 6]])('scales the reference block at value %s', (value, shops, count, gap) => {
    const plan = planAlley(site, roads)!;
    expect(plan.lane.d).toBe(6);
    const row = streetRow(site, plan, value, 0, 1)!;
    expect(new Set(row.lots.map(l => l.plotId)).size).toBe(count);
    expect(row.parts.every(p => p.height > 0)).toBe(true);
    const front = row.lots.filter(l => l.z > 0);
    expect(front.length).toBe(shops);
    expect(front[1].x - front[0].x - front[0].w).toBeCloseTo(gap);
    for (const b of row.parts.map(envelope)) expect(Math.abs(b.z) - b.depth / 2).toBeGreaterThanOrEqual(3);
  });

  it('follows a boulevard on the street side only', () => {
    const road = { x1: -60, x2: 60, z1: 45, z2: 57, width: 9 };
    const edge = boulevardEdge(site, 1, [road])!;
    const plan = planAlley(site, [edge.projected, ...roads.slice(0, 2), roads[3]], 10)!;
    const row = streetRow(site, plan, .5, 0, 1, edge.road)!;
    expect(row.lane.slope).toBeCloseTo(.05);
    for (const x of [-60, 60]) {
      const curb = 45 + (x + 60) * .1 - 7 * Math.hypot(1, .1);
      expect(row.lane.z + x * row.lane.slope!).toBeCloseTo((curb - 40.5) / 2);
    }
    expect(row.parts.filter(p => p.z > 0).every(p => p.rotation === -Math.atan(.1))).toBe(true);
    expect(row.parts.some(p => p.z < 0 && !p.rotation)).toBe(true);
  });

  it('reserves the entire taper with a descending boulevard and two rear homes', () => {
    const narrow = { ...site, w: 48 };
    const road = { x1: -29, x2: 29, z1: -45, z2: -55, width: 9 };
    const edge = boulevardEdge(narrow, -1, [road])!;
    const plan = planAlley(narrow, [edge.projected, roads[2],
      ...[-29, 29].map(x => ({ ...roads[1], x1: x, x2: x }))], 12, true)!;
    const row = streetRow(narrow, plan, .2, 0, -1, road)!;
    expect(row.lane.slope).toBeCloseTo(-5 / 58);
    expect(laneBounds(row.lane).d).toBeCloseTo(12 * Math.hypot(1, 5 / 58) + 5);
    expect(row.lots.filter(l => l.z > 0)).toHaveLength(2);
  });

  it('keeps both row profiles clear with parking enabled and preserves streets', () => {
    const run = (alleyParking: boolean, garageDensity = 0) => generateCity(
      { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } },
      { layout: 'METROPOLIS', sectionType: 'MIXED', alleyParking, garageDensity, roundabouts: 'off' },
      { locations: [], roads: [] }, seededRng(seedFrom('42')));
    const city = run(true, 100);
    const plain = run(false);
    expect(city.roads).toEqual(plain.roads);
    expect(run(true).alleys).toEqual(plain.alleys);
    expect(city.parkingAreas!.garages).toBeGreaterThan(0);
    const lanes = city.alleys!.filter(a => a.lots.some(l => l.plotId.startsWith('gen_row_')));
    expect(new Set(lanes.map(a => Math.min(a.w, a.d)))).toEqual(new Set([6]));
    expect(lanes.some(a => a.slope)).toBe(true);
    const boxes = city.buildings.map(envelope);
    for (const a of lanes) {
      expect(boxes.some(b => 2 * Math.abs(a.x - b.x) < a.w + b.width - 1e-6 &&
        2 * Math.abs(a.z + (a.slope ?? 0) * (b.x - a.x) - b.z) <
        a.d * Math.hypot(1, a.slope ?? 0) + Math.abs(a.slope ?? 0) * b.width + b.depth - 1e-6)).toBe(false);
    }
  });
});

describe('street row model roles', () => {
  const library = [1, 2, 3, 4].map(id => ({ id, shape: 'box', x: 0, z: 0, y: 0,
    width: 20, depth: id === 3 ? 10 : 20, height: 15, parts: [] }));
  const roles = { 1: 'residential', 2: 'storefront', 3: 'workshop', 4: 'office' } as const;
  const plan = planAlley(site, roads, 10)!;

  it('fits assigned models to tapered frontage and keeps the rear workshop clear of the lane', () => {
    const road = { x1: -60, x2: 60, z1: 45, z2: 57, width: 9 };
    const models = streetModels(libraryModels(library, roles)).filter(m => m.custom);
    expect(models.map(m => m.key)).toEqual(['custom-1', 'custom-2', 'custom-3']);
    const row = streetRow(site, plan, .5, 0, 1, road, models)!;
    expect(row.parts.filter(p => p.design === 'custom-3')).toHaveLength(1);
    expect(row.parts.filter(p => p.design === 'custom-2')).toHaveLength(5);
    for (const p of row.parts) {
      const box = envelope(p);
      const dz = box.z - row.lane.z - box.x * row.lane.slope!;
      expect(Math.abs(dz) - box.depth / 2 - .025 * box.width).toBeGreaterThanOrEqual(5);
      if (dz > 0) expect(p.rotation).toBeCloseTo(-Math.atan(.1));
      else expect(['custom-1', 'custom-3']).toContain(p.design);
    }
  });

  it('uses updated geometry for the same root and falls back for missing or oversized models', () => {
    const build = (height: number) => streetRow(site, plan, .5, 0, 1, undefined,
      libraryModels(library.map(p => ({ ...p, height })), roles))!;
    expect(build(20).parts[0].height).toBeCloseTo(build(10).parts[0].height * 2);
    const original = streetRow(site, plan, .5, 0, 1)!;
    expect(original.used.size).toBe(original.lots.length);
    for (const entries of [[], library.map(p => ({ ...p, width: 1000 }))]) {
      expect(streetRow(site, plan, .5, 0, 1, undefined, streetModels(libraryModels(entries, roles)))).toEqual(original);
    }
  });
});
