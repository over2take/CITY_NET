import { describe, expect, it } from 'vitest';
import { commercialPool, commercialStyles, storefront } from '../v2/buildings/commercial';
import { generateCity, seededRng, type RoadSegment } from '../index';
import { generateThemedBuildingsForPlot } from '../../components/Buildings';
import { ZONE_TYPE_NAMES } from '../../utils/locationHelpers';

const site = { x: 0, z: 0, w: 30, d: 20 };
const road = { x1: -40, x2: 40, z1: 16, z2: 16, width: 7 };

describe('commercial frontage', () => {
  it('groups six theme-neutral designs within all four rotated lot boundaries', () => {
    for (const face of ['north', 'south', 'east', 'west'] as const) {
      const lot = { ...site, x: -30, z: 117 };
      const designs = commercialStyles.map(style => storefront(style, lot, 20, face));
      expect(new Set(designs.map(parts => JSON.stringify(parts))).size).toBe(6);
      for (const [root, ...children] of designs) {
        expect(root.parent_name).toBeUndefined();
        expect(children.every(p => p.parent_name === 'ROOT')).toBe(true);
        for (const p of [root, ...children]) {
          expect(p).toMatchObject({ name: 'MARKETS', color: '', shape: 'box' });
          expect(ZONE_TYPE_NAMES.has(p.name)).toBe(true);
          expect(Math.min(p.width, p.depth, p.height)).toBeGreaterThan(0);
          expect(Math.abs(p.x - lot.x) + p.width / 2).toBeLessThanOrEqual(lot.w / 2 + 1e-8);
          expect(Math.abs(p.z - lot.z) + p.depth / 2).toBeLessThanOrEqual(lot.d / 2 + 1e-8);
        }
      }
      const [row, cinema] = designs;
      const axis = face === 'east' || face === 'west' ? 'x' : 'z';
      const sign = face === 'north' || face === 'west' ? -1 : 1;
      expect(row).toHaveLength(axis === 'x' ? 9 : 11);
      expect((row[1][axis] - row[0][axis]) * sign).toBeGreaterThan(0);
      expect((cinema[2][axis] - cinema[0][axis]) * sign).toBeGreaterThan(0);
    }
  });

  it('keeps a six-unit ground passage between the arcade wings', () => {
    const parts = storefront('arcade', { ...site, w: 20, d: 12 }, 20, 'south');
    expect(parts.filter(p => p.y === 0)).toHaveLength(2);
    for (const p of parts) {
      if (p.y < 6) expect(Math.abs(p.x) - p.width / 2).toBeGreaterThanOrEqual(3);
    }
  });

  function sample(roads: RoadSegment[], value = .5, w = 30) {
    const pick = commercialPool(roads, () => () => 0)(value);
    const heights: number[] = [];
    for (let i = 0; i < 300; i++) {
      const result = pick({ ...site, w }, 100, i / 300, 10);
      if (typeof result !== 'number') heights.push(Math.round(result[0].height));
    }
    return heights;
  }

  it('favors main streets, excludes disconnected sites and respects available frontage', () => {
    expect(sample([])).toHaveLength(0);
    expect(sample([{ ...road, z1: 25, z2: 25 }])).toHaveLength(0);
    expect(sample([{ ...road, z1: 11, z2: 11 }])).toHaveLength(0);
    const avenue = sample([road]);
    const collector = sample([{ ...road, width: 5 }]);
    const lane = sample([{ ...road, width: 3 }]);
    expect(avenue.length).toBeGreaterThan(collector.length);
    expect(collector.length).toBeGreaterThan(lane.length);
    expect(new Set(avenue)).toEqual(new Set([45, 63, 58, 28, 47, 32]));
    expect(sample([road], .2)).not.toContain(32);
    expect(new Set(sample([road], .2, 12))).toEqual(new Set([28]));
  });

  it('passes the original roll, height and editor count through on a residential site', () => {
    const pick = commercialPool([], (value, face) => (lot, height, roll, count) => {
      expect([value, face, lot, height, roll, count]).toEqual([.4, 'south', site, 18, .315, 10]);
      return 3;
    });
    expect(pick(.4)(site, 18, .315, 10)).toBe(3);
  });

  it('retains manual market styles and the first custom market slot', () => {
    const custom = { id: 4, classification: 'MARKETS', name: 'GM market', x: 0, y: 0, z: 0,
      height: 12, width: 10, depth: 10, color: '#123456', shape: 'box' };
    for (let i = 0; i <= 5; i++) {
      const parts: { name: string }[] = [];
      generateThemedBuildingsForPlot(0, 0, 30, 20, 2, () => false, () => 'key', {}, parts, [custom],
        'preview', 20, i, seededRng(42), undefined, () => { throw new Error('Unexpected urban selection'); });
      expect(parts.length).toBeGreaterThan(0);
      expect(parts[0].name === custom.name).toBe(i === 5);
    }
  });

  it('repeats shop groups on the boulevard and stays out of roadless maps', () => {
    const run = (excludeRoads = false) => generateCity({ min: { x: -350, z: -300 }, max: { x: 350, z: 300 } },
      { layout: 'METROPOLIS', sectionType: 'MIXED', excludeRoads, roundabouts: 'off' },
      { locations: [], roads: [] }, seededRng(42));
    const city = run();
    expect(city).toEqual(run());
    const shops = city.buildings.filter(p => p.name === 'MARKETS');
    expect(shops.some(p => p.rotation)).toBe(true);
    expect(shops.every(p => p.temp_block_id)).toBe(true);
    expect(run(true).buildings.some(p => p.name === 'MARKETS')).toBe(false);
  });
});
