import { describe, expect, it } from 'vitest';
import { planAlley } from '../alleys';
import { envelope } from '../frontage';
import { generateCity, seededRng, seedFrom } from '../index';
import { boulevardEdge, rowProfile, streetRow } from '../streetRows';

const site = { x: 0, z: 0, w: 108, d: 78 };
const roads = [-1, 1].flatMap(s => [
  { x1: -60, x2: 60, z1: s * 45, z2: s * 45, width: 4 },
  { x1: s * 60, x2: s * 60, z1: -70, z2: 70, width: 4 },
]);

describe('Metropolis street rows', () => {
  it.each([[.36, 10, 10, 4], [.35, 12, 7, 6]])('scales the reference block at value %s', (value, width, count, gap) => {
    const plan = planAlley(site, roads, rowProfile(value).lane)!;
    expect(plan.lane.d).toBe(width);
    const row = streetRow(site, plan, value, 0, 1)!;
    expect(new Set(row.lots.map(l => l.plotId)).size).toBe(count);
    expect(row.parts.every(p => p.height > 0)).toBe(true);
    const front = row.lots.filter(l => l.z > 0);
    expect(front.length).toBe(width === 10 ? 5 : 4);
    expect(front[1].x - front[0].x - front[0].w).toBeCloseTo(gap);
    for (const b of row.parts.map(envelope)) expect(Math.abs(b.z) - b.depth / 2).toBeGreaterThanOrEqual(width / 2);
  });

  it('follows a boulevard on the street side only', () => {
    const road = { x1: -60, x2: 60, z1: 45, z2: 57, width: 9 };
    const edge = boulevardEdge(site, 1, [road])!;
    const plan = planAlley(site, [edge.projected, ...roads.slice(0, 2), roads[3]], 10)!;
    const row = streetRow(site, plan, .5, 0, 1, edge.road)!;
    expect(row.parts.filter(p => p.z > 0).every(p => p.rotation === -Math.atan(.1))).toBe(true);
    expect(row.parts.some(p => p.z < 0 && !p.rotation)).toBe(true);
  });

  it('keeps both lane widths clear with parking enabled and preserves streets', () => {
    const run = (alleyParking: boolean) => generateCity(
      { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } },
      { layout: 'METROPOLIS', sectionType: 'MIXED', alleyParking, roundabouts: 'off' },
      { locations: [], roads: [] }, seededRng(seedFrom('42')));
    const city = run(true);
    const plain = run(false);
    expect(city.roads).toEqual(plain.roads);
    expect(city.alleys).toEqual(plain.alleys);
    const lanes = city.alleys!.filter(a => a.lots.some(l => l.plotId.startsWith('gen_row_')));
    expect(new Set(lanes.map(a => Math.min(a.w, a.d)))).toEqual(new Set([10, 12]));
    const boxes = city.buildings.map(envelope);
    for (const a of lanes) {
      expect(boxes.some(b => 2 * Math.abs(a.x - b.x) < a.w + b.width - 1e-6 &&
        2 * Math.abs(a.z - b.z) < a.d + b.depth - 1e-6)).toBe(false);
    }
  });
});
