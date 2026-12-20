import { describe, expect, it } from 'vitest';
import { civicMonument, civicPool, civicStyles, type CivicSelector } from '../v2/buildings/civic';
import {
  generateCity, generateLandmark, generateMonument, MONUMENT_COLOR, MONUMENT_STYLE_COUNT,
  POLY_COUNT, seededRng, SHAPES, SpatialGrid, type RawBuilding,
} from '../index';
import { LANDMARK_STYLE_COUNT } from '../landmarks';

const site = { x: 37, z: -23, w: 20, d: 20 };
const top = (parts: RawBuilding[]) => Math.max(...parts.map(p => p.y + p.height));

describe('civic monuments', () => {
  it('fits three theme-aware models in a traffic disc and the cleared part of a plot', () => {
    for (const style of civicStyles) {
      const island = civicMonument(style, site, 'island');
      expect(top(island)).toBeLessThan(2 * site.w);
      for (const p of island) {
        expect(Math.hypot(Math.abs(p.x - site.x) + p.width / 2,
          Math.abs(p.z - site.z) + p.depth / 2)).toBeLessThan(site.w / 2);
      }
      for (const [w, d] of [[20, 50], [50, 20]]) {
        const parts = civicMonument(style, { ...site, w, d }, 'plot');
        expect(parts[0].parent_name).toBeUndefined();
        expect(parts[0].y).toBe(0);
        expect(parts.slice(1).every(p => p.parent_name === 'ROOT')).toBe(true);
        for (const p of parts) {
          expect(SHAPES).toContain(p.shape);
          expect(p).toMatchObject({ name: 'LANDMARK', color: MONUMENT_COLOR, polyCount: POLY_COUNT });
          expect(Math.abs(p.x - site.x) + p.width / 2).toBeLessThanOrEqual(w * .35 + 1e-8);
          expect(Math.abs(p.z - site.z) + p.depth / 2).toBeLessThanOrEqual(d * .35 + 1e-8);
          if (p.y > 0) expect(parts.some(q => q !== p && q.y < p.y &&
            q.y + q.height >= p.y - 1e-8 && Math.abs(p.x - q.x) * 2 < p.width + q.width &&
            Math.abs(p.z - q.z) * 2 < p.depth + q.depth)).toBe(true);
        }
      }
    }
  });

  it('joins the Helix crown at the equator without using a token', () => {
    const crown = civicMonument('helix', site, 'plot').filter(p => p.shape === 'pyramid');
    expect(crown).toHaveLength(2);
    const [bottom, upper] = crown;
    expect(bottom).toMatchObject({ rotation_x: Math.PI, rotation: Math.PI, width: upper.width });
    expect(bottom.y + bottom.height).toBeCloseTo(upper.y);
    expect(upper.rotation_x).toBeUndefined();
  });

  it('leaves a hollow Sky Court and a mast above the two Relay decks', () => {
    const court = civicMonument('court', site, 'plot');
    expect(court).toHaveLength(9);
    expect(court.slice(1).every(p => Math.abs(p.x - site.x) > p.width / 2 ||
      Math.abs(p.z - site.z) > p.depth / 2)).toBe(true);
    const relay = civicMonument('relay', site, 'plot');
    expect(relay).toHaveLength(8);
    expect(relay[3].width).toBeGreaterThan(relay[4].width);
    expect(relay[5].width).toBeGreaterThan(relay[4].width);
    expect(relay[7].width).toBeLessThan(relay[6].width);
  });

  it('shares unique selections between sites and leaves undersized plots alone', () => {
    const pick = civicPool();
    const chosen = [];
    for (let i = 0; i < 50; i++) {
      expect(pick({ ...site, w: 11 }, i / 50, 'plot')).toBeUndefined();
      const parts = pick(site, i / 50, i % 2 ? 'island' : 'plot');
      if (parts) chosen.push(parts.length);
    }
    expect(chosen.sort()).toEqual([7, 8, 9]);
  });

  it('keeps the original draw count across all landmark and island choices', () => {
    for (const island of [true, false]) {
      const count = island ? MONUMENT_STYLE_COUNT : LANDMARK_STYLE_COUNT;
      for (let i = 0; i < count; i++) {
        const run = (pick?: CivicSelector) => {
          const out: RawBuilding[] = [];
          const grid = new SpatialGrid([]);
          let draws = 0;
          const rng = () => (++draws === 1 ? (i + .5) / count : .5);
          if (island) generateMonument(site, site.w, out, rng, pick);
          else generateLandmark(site, site.w, site.d, out, grid, rng, pick);
          if (pick && !island) expect(Object.values(grid.cells).flat()).toContain(out[0]);
          return { out, draws };
        };
        const original = run();
        const parts = civicMonument('relay', site, island ? 'island' : 'plot');
        expect(run(() => parts)).toEqual({ out: parts, draws: original.draws });
        expect(original.draws).toBe(!island || i === 1 || i === 4 ? 2 : 1);
      }
    }
  });

  it('repeats all three designs on seed 43 and leaves other layouts alone', () => {
    const run = (layout: 'METROPOLIS' | 'BSP') => generateCity(
      { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } },
      { layout, sectionType: 'MIXED', excludeRoads: false, roundabouts: 'normal' },
      { locations: [], roads: [] }, seededRng(43));
    const city = run('METROPOLIS');
    expect(city).toEqual(run('METROPOLIS'));
    const roots = city.buildings.filter(p => p.name === 'LANDMARK' && !p.parent_name &&
      Math.abs(p.height / p.width - 9 / 64) < 1e-8);
    expect(roots).toHaveLength(3);
    expect(roots.some(p => p.temp_block_id?.startsWith('gen_circus_'))).toBe(true);
    expect(roots.map(r => city.buildings.filter(p => p.temp_block_id === r.temp_block_id).length).sort())
      .toEqual([7, 8, 9]);
    expect(run('BSP').buildings.some(p => p.rotation_x === Math.PI && p.shape === 'pyramid')).toBe(false);
  });
});
