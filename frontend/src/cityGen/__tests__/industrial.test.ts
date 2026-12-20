import { describe, expect, it } from 'vitest';
import { generateThemedBuildingsForPlot } from '../../components/Buildings';
import { industrialParts, industrialPool, industrialStyles, type IndustrialSelector } from '../v2/buildings/industrial';
import { footprintInWater, generateCity, seededRng, type RawBuilding } from '../index';

const site = { x: 0, z: 0, w: 30, d: 20 };
const bank = (z: number, span = 200) => ({ points: [
  { x: -span / 2, z }, { x: span / 2, z },
  { x: span / 2, z: z + 15 }, { x: -span / 2, z: z + 15 },
] });

describe('industrial yards', () => {
  it('fits six distinct assemblies above the existing pad on all four sides', () => {
    for (const face of ['north', 'south', 'east', 'west'] as const) {
      const pad = { ...site, x: 37, z: -61 };
      const designs = industrialStyles.map(style => industrialParts(style, pad, face, 1.2));
      expect(new Set(designs.map(parts => JSON.stringify(parts))).size).toBe(6);
      for (const parts of designs) {
        expect(Math.min(...parts.map(p => p.y))).toBeCloseTo(1.2);
        for (const p of parts) {
          expect(p).toMatchObject({ name: '', color: '', parent_name: 'ROOT' });
          expect(Math.min(p.width, p.height, p.depth)).toBeGreaterThan(0);
          expect(Math.abs(p.x - pad.x) + p.width / 2).toBeLessThanOrEqual(pad.w / 2);
          expect(Math.abs(p.z - pad.z) + p.depth / 2).toBeLessThanOrEqual(pad.d / 2);
        }
      }
      const [dock, , , , crane, grain] = designs;
      const axis = face === 'east' || face === 'west' ? 'x' : 'z';
      const sign = face === 'north' || face === 'west' ? -1 : 1;
      expect((dock[1][axis] - dock[0][axis]) * sign).toBeGreaterThan(0);
      expect((crane[8][axis] - pad[axis]) * sign).toBeGreaterThan(0);
      expect(crane[8].y).toBeCloseTo(crane[3].y + crane[3].height);
      expect(grain.filter(p => p.shape === 'cylinder')).toHaveLength(3);
      expect(grain.filter(p => p.shape === 'pyramid')).toHaveLength(3);
    }
  });

  it('turns port designs toward the shore, away from the road, and limits clusters', () => {
    const street = { x1: -100, x2: 100, z1: -15, z2: -15, width: 4 };
    const pick = industrialPool([street], [bank(20)]);
    const yards = [-31, 0, 31].map(x => pick({ ...site, x }, .25, 1.2));
    const gantry = yards.find(parts => parts?.length === 12)!;
    const silos = yards.find(parts => parts?.some(p => p.shape === 'pyramid'))!;
    expect(gantry[8].z).toBeGreaterThan(0);
    expect(silos[6].z).toBeGreaterThan(0);
    expect(yards[2]?.length).not.toBe(12);
    expect(yards[2]?.some(p => p.shape === 'pyramid')).not.toBe(true);
  });

  it('reserves port styles for substantial water close to a wide enough dry site', () => {
    for (const water of [[], [bank(15, 30)], [bank(47)], [bank(8)]]) {
      const pick = industrialPool([], water);
      for (let i = 0; i < 16; i++) {
        const parts = pick(site, i / 16, 1.2);
        expect(parts?.length).not.toBe(12);
        expect(parts?.some(p => p.shape === 'pyramid')).not.toBe(true);
      }
    }
    for (const pad of [{ ...site, w: 14 }, { ...site, d: 11 }]) {
      const yard = industrialPool([], [bank(20)])(pad, .4, 1.2);
      expect(yard?.some(p => p.shape === 'pyramid')).toBe(true);
    }
    expect(industrialPool([], [bank(46)])(site, .3, 1.2)).toBeDefined();
  });

  it('preserves the random stream and indexed root for every original industrial style', () => {
    for (let style = 0; style < 10; style++) {
      const fill = (select?: IndustrialSelector) => {
        const rng = seededRng(17);
        let first = true;
        const draw = () => {
          if (!first) return rng();
          first = false;
          return (style + .5) / 10;
        };
        const parts: RawBuilding[] = [];
        const grid: Record<string, RawBuilding[]> = {};
        generateThemedBuildingsForPlot(0, 0, 30, 20, -1, () => false, () => 'yard', grid, parts, [],
          'lot', undefined, undefined, draw, undefined, undefined, select);
        expect(grid.yard).toEqual([parts[0]]);
        return { parts, next: rng() };
      };
      const before = fill();
      const extra = industrialParts('mill', site, 'south', 1.2);
      const after = fill(() => extra);
      expect(after.next).toBe(before.next);
      expect(after.parts).toEqual([before.parts[0], ...extra]);
      expect(fill(() => undefined)).toEqual(before);
    }
  });

  it('keeps original editor slots and the first GM industrial building', () => {
    const custom = { id: 7, classification: 'INDUSTRIAL', name: 'GM yard', x: 0, z: 0, y: 0,
      width: 8, height: 9, depth: 12, color: '#56789a', shape: 'box' };
    for (let i = 0; i <= 10; i++) {
      const parts: RawBuilding[] = [];
      generateThemedBuildingsForPlot(0, 0, 30, 20, -1, () => false, () => 'yard', {}, parts, [custom],
        'preview', undefined, i, seededRng(5), undefined, undefined, () => { throw Error('Unexpected override'); });
      expect(parts[0].name === custom.name).toBe(i === 10);
    }
  });

  it('generates repeatable land-side terminals on the coast', () => {
    const run = () => generateCity({ min: { x: -350, z: -300 }, max: { x: 350, z: 300 } },
      { layout: 'METROPOLIS', sectionType: 'MIXED', water: 'COAST', excludeRoads: false, roundabouts: 'off' },
      { locations: [], roads: [] }, seededRng(14));
    const city = run();
    expect(city).toEqual(run());
    const parts = city.buildings.filter(p => p.name === 'INDUSTRIAL');
    expect(parts.some(p => p.shape === 'pyramid')).toBe(true);
    expect(parts.some(p => parts.filter(q => q.temp_block_id === p.temp_block_id).length === 13)).toBe(true);
    for (const p of parts) {
      expect(footprintInWater(city.waterBodies, p.x, p.z, p.width, p.depth)).toBe(false);
    }
  });
});
