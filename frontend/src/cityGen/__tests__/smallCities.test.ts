// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { generateCity, pointInWater, type GenerateCityOptions, type GenerateCityResult } from '..';
import { seededRng } from '../rng';
import type { RoadSegment } from '../types';
import { distance, streetGraph } from '../v2/roads/network';

/** Small METROPOLIS cities, where the wide streets, the banks and a river are all close together. */

const city = (size: number, water: GenerateCityOptions['water'], seed: number, options: Partial<GenerateCityOptions> = {}, waterBodies: unknown[] = []): GenerateCityResult =>
  generateCity({ min: { x: -size / 2, z: -size / 2 }, max: { x: size / 2, z: size / 2 } },
    { layout: 'METROPOLIS', sectionType: 'MIXED', overpasses: true, overpassDensity: 'normal', alleysEnabled: true, water, ...options }, { locations: [], roads: [], waterBodies }, seededRng(seed));

/** The pieces of land closed in by streets, less the streets and their sidewalks. */
function land(roads: RoadSegment[]) {
  const { edges } = streetGraph(roads), seen = new Set<string>(), found: number[] = [];
  for (const first of edges) for (const start of [first.a, first.b]) {
    let edge = first, from = start, area = 0, street = 0;
    while (!seen.has(edge.id + (from === edge.a ? 'a' : 'b'))) {
      seen.add(edge.id + (from === edge.a ? 'a' : 'b'));
      const to = from === edge.a ? edge.b : edge.a, back = Math.atan2(from.z - to.z, from.x - to.x);
      area += (to.x * from.z - from.x * to.z) / 2;
      street += distance(from, to) * ((edge.road.width ?? 4) / 2 + 1.2);
      const turn = (id: number) => { const e = edges[id], p = e.a === to ? e.b : e.a; return (Math.atan2(p.z - to.z, p.x - to.x) - back + 4 * Math.PI) % (2 * Math.PI); };
      const [next = edge.id] = to.arms.filter(id => id !== edge.id).sort((p, q) => turn(p) - turn(q));
      from = to;
      edge = edges[next];
    }
    if (area > 1) found.push(area - street);
  }
  return found;
}
const wetUnder = ({ overpasses, waterBodies }: GenerateCityResult) => overpasses.map(({ points: [a, b] }) => {
  let wet = 0;
  for (let t = 0; t < 1; t += .005) if (pointInWater(waterBodies, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) wet += .005;
  return wet * distance(a, b);
});

describe('small METROPOLIS cities', () => {
  it.each([[76, 731], [76, 1001], [76, 1002], [110, 1000], [110, 1002], [110, 1004], [110, 1009], [160, 1004], [160, 1011], [200, 1011]] as const)(
    'have no loop of street without land in it (%s across, seed %s)', (size, seed) => {
      expect(land(city(size, 'RIVER', seed).roads).filter(left => left < 0)).toEqual([]);
    });

  it.each([[76, 5013], [110, 1002], [110, 1004], [110, 5022], [130, 731], [130, 5046], [160, 1000], [160, 1011]] as const)(
    'get a bridge over a narrow river, which runs on under it (%s across, seed %s)', (size, seed) => {
      const made = city(size, 'RIVER', seed), xs = made.waterBodies.flatMap(b => b.points.map(p => p.x));
      expect(made.overpasses).toHaveLength(1);
      expect(Math.min(...wetUnder(made))).toBeGreaterThan(3);
      // One river, from one side of the map to the other.
      expect(made.waterBodies).toHaveLength(1);
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(size * .97);
    });

  it('get none where hardly any water would be left under it', () => {
    expect(city(76, 'RIVER', 1001).overpasses).toEqual([]);
  });

  it('get none with bridges off', () => {
    expect(city(130, 'RIVER', 731, { overpassDensity: 'off' }).overpasses).toEqual([]);
  });

  it('stay off water that was on the map', () => {
    // The city can't move its bank, so an approach may not stand in it. Here one would, by less than the city's own water gives.
    const slanted = { id: 1, points_json: JSON.stringify([{ x: -119.6, z: -10.4 }, { x: 119.6, z: -1.4 }, { x: 119.6, z: 10.4 }, { x: -119.6, z: 1.4 }]) };
    expect(city(119.6, 'NONE', 249212, {}, [slanted]).overpasses).toEqual([]);
    for (const half of [6, 7, 8, 9, 10]) for (const seed of [1, 2, 3]) {
      const river = { id: 1, points_json: JSON.stringify([{ x: -60, z: -half }, { x: 60, z: -half }, { x: 60, z: half }, { x: -60, z: half }]) };
      const points = JSON.parse(river.points_json) as { x: number; z: number }[], { overpasses, roads } = city(120, 'NONE', seed, {}, [river]);
      for (const { points: ends } of overpasses) for (const p of [ends[0], ends[ends.length - 1]]) expect(pointInWater([{ points }], p.x, p.z)).toBe(false);
      for (const r of roads) for (const t of [0, .25, .5, .75, 1]) expect(pointInWater([{ points }], r.x1 + (r.x2 - r.x1) * t, r.z1 + (r.z2 - r.z1) * t)).toBe(false);
    }
  });
});
