import { describe, expect, it } from 'vitest';
import { generateThemedBuildingsForPlot } from '../../components/Buildings';
import { generateCity, seededRng, type RawBuilding } from '../index';
import { residence, residentialPool, residentialStyles } from '../v2/buildings/residential';
import { streetFront } from '../streetBuilding';
import { stylePool } from '../stylePool';

const lot = { x: 0, z: 0, w: 30, d: 20 };
const road = { x1: -40, x2: 40, z1: 15, z2: 15, width: 4 };

describe('residential architecture', () => {
  it('faces the nearest crossing street, including clipped diagonals and reversed segments', () => {
    const diagonal = { ...road, x1: 40, x2: -40, z1: -10, z2: -18 };
    const clipped = { ...road, x1: 1, z1: 11, z2: 11 };
    expect(streetFront(lot, [road, diagonal, clipped]).face).toBe('north');
    expect(streetFront(lot, [diagonal, { ...road, width: 8 }]).face).toBe('south');
    for (const x of [-18, 18]) {
      const side = { ...road, z1: -30, z2: 30, x1: x, x2: x };
      expect(streetFront(lot, [road, side]).face).toBe(x < 0 ? 'west' : 'east');
    }
  });

  it('keeps six distinct, single-root models within the lot on every frontage', () => {
    for (const face of ['north', 'south', 'east', 'west'] as const) {
      const site = { ...lot, x: -73, z: 14 };
      const models = residentialStyles.map(s => residence(s, site, 20, face));
      expect(new Set(models.map(m => JSON.stringify(m))).size).toBe(6);
      for (const parts of models) {
        expect(parts[0].parent_name).toBeUndefined();
        expect(parts.slice(1).every(p => p.parent_name === 'ROOT')).toBe(true);
        for (const p of parts) {
          expect(p).toMatchObject({ name: '', color: '', shape: 'box' });
          expect(Math.min(p.width, p.depth, p.height)).toBeGreaterThan(0);
          expect(Math.abs(p.x - site.x) + p.width / 2).toBeLessThanOrEqual(site.w / 2 + 1e-8);
          expect(Math.abs(p.z - site.z) + p.depth / 2).toBeLessThanOrEqual(site.d / 2 + 1e-8);
        }
      }
      const [row, steps, balconies] = models;
      const axis = face === 'east' || face === 'west' ? 'x' : 'z';
      const sign = face === 'north' || face === 'west' ? -1 : 1;
      expect(row).toHaveLength(axis === 'x' ? 6 : 10);
      expect((row[1][axis] - row[0][axis]) * sign).toBeGreaterThan(0);
      expect((steps[1][axis] - steps[0][axis]) * sign).toBeLessThan(0);
      expect((balconies[1][axis] - balconies[0][axis]) * sign).toBeGreaterThan(0);
      expect(balconies[1].y).toBeGreaterThan(0);
    }
  });

  it('admits a six-unit token into the smallest eligible garden', () => {
    const parts = residence('garden', { ...lot, w: 24, d: 14 }, 20, 'south');
    for (let z = 10; z >= 3.5; z -= .5) {
      expect(parts.some(p => Math.abs(p.x) < p.width / 2 + 3 &&
        Math.abs(p.z - z) < p.depth / 2 + 3)).toBe(false);
    }
  });

  it('mixes all original styles with eligible homes by frontage and value', () => {
    const choices = (w: number, value: number) => new Set(Array.from({ length: 200 }, (_, i) => {
      const choice = residentialPool([road])(value)({ ...lot, w }, 20, i / 200, 10);
      return typeof choice === 'number' ? choice : choice[0].height;
    }));
    const all = choices(30, .5);
    expect(all.size).toBe(16);
    for (let i = 0; i < 10; i++) expect(all.has(i)).toBe(true);
    expect(choices(30, .1).size).toBe(15);
    expect(choices(12, .5).size).toBe(13);
  });

  it('handles adjacent grid cells and exhaustion without selecting a zero-weight style', () => {
    const pick = stylePool(['rare'] as const, style => style === 'rare' ? 0 : 1, 36)(null);
    expect(pick({ ...lot, x: -1 }, 0, 2)).toBe(0);
    expect(pick(lot, 0, 2)).toBe(1);
    expect(pick(lot, .99, 2)).toBe(1);
    // Use fresh history so exhaustion cannot mask the radius boundary.
    const boundary = stylePool(['rare'] as const, () => 1, 36)(null);
    expect(boundary(lot, 0, 2)).toBe(0);
    expect(boundary({ ...lot, x: 36 }, 0, 2)).toBe(0);
  });

  it('leaves explicit apartment styles in control of the editor', () => {
    const parts: RawBuilding[] = [];
    const fail = (): never => { throw new Error('Unexpected style draw'); };
    generateThemedBuildingsForPlot(0, 0, 30, 20, .5, () => false, () => 'key', {}, parts, [],
      'preview', 18, 0, fail, undefined, fail);
    expect(parts[0]).toMatchObject({ width: 30, height: 18 });

    const custom = { id: 12, classification: 'URBAN', name: 'GM loft', color: '#345678',
      x: 0, y: 0, z: 0, width: 10, depth: 8, height: 7, shape: 'box' };
    const output: RawBuilding[] = [];
    generateThemedBuildingsForPlot(0, 0, 30, 20, .5, () => false, () => 'key', {}, output,
      [custom, { ...custom, id: 13, parent_id: 12, y: 7 }], 'preview', undefined, 10, fail, undefined, fail);
    expect(output).toHaveLength(2);
    expect(output[0]).toMatchObject({ name: custom.name, color: custom.color, height: 7 });
    expect(output[1]).toMatchObject({ parent_name: 'ROOT', temp_block_id: 'preview', y: 7 });
  });

  it('repeats the same mixed city with new apartments on both boulevard banks', () => {
    const generate = () => generateCity({ min: { x: -350, z: -300 }, max: { x: 350, z: 300 } },
      { layout: 'METROPOLIS', sectionType: 'MIXED', excludeRoads: false, roundabouts: 'off' },
      { locations: [], roads: [] }, seededRng(42));
    const city = generate();
    expect(generate()).toEqual(city);
    const r = city.roads.find(s => s.width === 9)!;
    const sides = new Set<number>();
    for (const root of city.buildings) {
      if (root.name !== 'URBAN' || !root.rotation || root.parent_name) continue;
      const parts = city.buildings.filter(p => p.temp_block_id === root.temp_block_id);
      if (parts.length < 2 || !parts.every(p => p.color === '' && p.shape === 'box')) continue;
      sides.add(Math.sign(root.z - r.z1 - (root.x - r.x1) * (r.z2 - r.z1) / (r.x2 - r.x1)));
    }
    expect(sides.size).toBe(2);
  });
});
