import { describe, expect, it } from 'vitest';
import { alignFrontages, faceStreet } from '../v2/blocks/alignFrontages';
import { generateCity, seededRng, type RawBuilding } from '../index';

const street = { x1: -100, z1: -20, x2: 100, z2: 20, width: 9 };
const lot = { x: 0, z: -24, w: 18, d: 16, lot: true };
const part = (over: Partial<RawBuilding> = {}): RawBuilding => ({
  ...lot, name: 'URBAN', color: '', y: 0, shape: 'box', temp_block_id: 'gen_0',
  width: 16, depth: 14, height: 12, ...over,
});
const angle = Math.atan(.2);

describe('street frontage', () => {
  it.each([-1, 1])('keeps a perpendicular sidewalk and fits the lot on side %i', side => {
    const plot = { ...lot, z: -side * 24 };
    const [b] = faceStreet([part({ z: plot.z })], plot, street, side)!;
    expect(b.rotation).toBeCloseTo(-angle);
    expect(Math.cos(angle) * b.width + Math.sin(angle) * b.depth).toBeCloseTo(lot.w);
    expect(-side * b.z * Math.cos(angle) - b.depth / 2 - street.width / 2).toBeCloseTo(2.5);
    const reverse = { ...street, x1: 100, z1: 20, x2: -100, z2: -20 };
    expect(faceStreet([part({ z: plot.z })], plot, reverse, side)).toEqual([b]);
  });

  it('rotates and scales a wing around its root without losing its own yaw or elevation', () => {
    const parts = [part(), part({ x: 4, width: 2, depth: 2, rotation: .4, y: 8, parent_name: 'ROOT' })];
    const [root, wing] = faceStreet(parts, lot, street, 1)!;
    expect(wing.rotation).toBeCloseTo(.4 - angle);
    expect(wing).toMatchObject({ y: 8, height: 12, parent_name: 'ROOT', temp_block_id: 'gen_0' });
    expect(wing.x - root.x).toBeCloseTo(Math.cos(angle) * 4 * root.width / 16);
    expect(wing.z - root.z).toBeCloseTo(Math.sin(angle) * 4 * root.width / 16);
    expect(parts[0].z).toBe(-24);
  });

  it('rejects the wrong side, tiny lots and clipped or vertical roads', () => {
    expect(faceStreet([part()], lot, street, -1)).toBeUndefined();
    expect(faceStreet([part()], { ...lot, w: 4 }, street, 1)).toBeUndefined();
    expect(faceStreet([part()], lot, { ...street, x2: 1 }, 1)).toBeUndefined();
    expect(faceStreet([part()], lot, { ...street, x2: -100 }, 1)).toBeUndefined();
  });

  it('keeps the whole group in place if its new footprint is obstructed', () => {
    const input = {
      groups: [{ site: lot, first: 0, end: 1, frontage: 1 }], blocks: [lot], towers: new Map(),
      streets: [street], roads: [street], decks: [], plazas: [], existing: [], water: [],
    };
    const b = part();
    alignFrontages({ ...input, buildings: [b] });
    expect(b.rotation).toBeCloseTo(-angle);
    const obstacle = { x: 0, z: -11, width: 2, depth: 2 };
    const across = { x1: 0, x2: 0, z1: -30, z2: 0, width: 4 };
    for (const change of [
      { existing: [obstacle] }, { towers: new Map([[0, lot]]) },
      { decks: [across] }, { roads: [street, across] },
      { plazas: [{ x: 0, z: -11, w: 4, d: 4 }] },
      { water: [{ points: [{ x: -30, z: -11 }, { x: 30, z: -11 }, { x: 30, z: -10 }] }] },
    ]) {
      const buildings = [part(), part({ width: 3, depth: 3, x: 3 })];
      const original = structuredClone(buildings);
      alignFrontages({ ...input, ...change, buildings });
      expect(buildings).toEqual(original);
    }
  });

  it('aligns both banks of the boulevard in a repeatable mixed city', () => {
    const generate = () => generateCity({ min: { x: -350, z: -300 }, max: { x: 350, z: 300 } },
      { layout: 'METROPOLIS', sectionType: 'MIXED', excludeRoads: false },
      { locations: [], roads: [] }, seededRng(42));
    const city = generate();
    const road = city.roads.find(r => r.width === 9)!;
    const slope = (road.z2 - road.z1) / (road.x2 - road.x1);
    const aligned = city.buildings.filter(b => b.rotation === -Math.atan(slope));
    expect(new Set(aligned.map(b => b.temp_block_id)).size).toBeGreaterThan(10);
    const sides = new Set<number>();
    for (const b of aligned) {
      const distance = (b.z - road.z1 - slope * (b.x - road.x1)) / Math.hypot(1, slope);
      sides.add(Math.sign(distance));
      expect(Math.abs(distance) - b.depth / 2).toBeGreaterThanOrEqual(6.999);
    }
    expect(sides.size).toBe(2);
    expect(generate()).toEqual(city);
  });
});
