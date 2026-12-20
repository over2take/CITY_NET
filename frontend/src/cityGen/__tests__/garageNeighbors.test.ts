import { expect, it } from 'vitest';
import { garageNeighbors } from '../v2/parking/garageNeighbors';
import { overlapsReservation } from '../v2/parking/garageReservations';
import { streetModels } from '../v2/blocks/streetRows';
import { envelope } from '../frontage';
import { generateCity, seededRng } from '../index';

const site = { x: 0, z: 0, w: 100, d: 100 };
const garage = { site, design: 'Foundry Yard' as const, yaw: Math.PI / 2,
  footprint: { x: 32, z: 0, w: 36, d: 48 }, reservation: { x: 33.5, z: 0, w: 39, d: 48 } };
const streets = [-55, 55].flatMap(v => [
  { x1: -55, x2: 55, z1: v, z2: v, width: 4 },
  { x1: v, x2: v, z1: -55, z2: 55, width: 4 },
]);
const input = { streets, existing: [], water: [], decks: [], buildings: [], reserved: [] };
const models = streetModels([]);

it('shares a Foundry Yard block without crossing the driveway or neighboring approaches', () => {
  const { parts, approaches } = garageNeighbors([garage], models, input);
  expect(approaches.length).toBeGreaterThanOrEqual(4);
  expect(parts.filter(p => !p.parent_name)).toHaveLength(approaches.length);
  expect(new Set(parts.map(p => p.temp_block_id)).size).toBe(approaches.length);
  approaches.forEach((area, i) => {
    expect(overlapsReservation({ ...area, w: area.w + 5.99, d: area.d + 5.99 },
      [garage.reservation, ...approaches.slice(0, i)])).toBe(false);
    const group = parts.filter(p => p.temp_block_id === 'gen_neighbor_' + i);
    expect(group.length).toBeGreaterThan(0);
    for (const part of group) {
      const p = envelope(part);
      expect(Math.abs(p.x - area.x) * 2 + p.width).toBeLessThanOrEqual(area.w + 1e-6);
      expect(Math.abs(p.z - area.z) * 2 + p.depth).toBeLessThanOrEqual(area.d + 1e-6);
      expect(Math.abs(p.x) * 2 + p.width).toBeLessThanOrEqual(site.w + 1e-6);
      expect(Math.abs(p.z) * 2 + p.depth).toBeLessThanOrEqual(site.d + 1e-6);
    }
  });
});

it('requires street access and respects reserved land, existing structures and decks', () => {
  for (const obstacle of [{ streets: [] }, { reserved: [site] },
    { existing: [{ x: 0, z: 0, width: 100, depth: 100 }] },
    { decks: [{ x1: -55, x2: 55, z1: 0, z2: 0, width: 110 }] }]) {
    expect(garageNeighbors([garage], models, { ...input, ...obstacle }).parts).toEqual([]);
  }
});

it('adds independently grouped neighbors even with courts, alleys and street parking off', () => {
  const city = generateCity({ min: { x: -450, z: -450 }, max: { x: 450, z: 450 } },
    { layout: 'METROPOLIS', sectionType: 'MIXED', parkingEnabled: true, garageDensity: 100,
      streetLots: false, openCourts: false, alleysEnabled: false }, { locations: [], roads: [] }, seededRng(42));
  const roots = city.buildings.filter(p => !p.parent_name && p.temp_block_id?.startsWith('gen_neighbor_'));
  expect(roots.length).toBeGreaterThan(0);
  expect(city.parkingAreas?.garages).toBe(18);
});
