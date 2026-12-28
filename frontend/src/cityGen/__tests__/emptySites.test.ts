import { describe, expect, it } from 'vitest';
import { generateCity } from '../index';
import { seededRng } from '../rng';
import type { Block, GenerateCityOptions, RawBuilding } from '../types';
import { emptySites, fillsPlot, siteLots } from '../v2/blocks/emptySites';
import { outlineRoads } from '../v2/roads/outline';
import { pointInPolygon } from '../water';

/** Blocks kept whole for one large complex, or for a campus, where nothing came to stand: they are built up in lots. */

const site: Block = { x: 40, z: -20, w: 90, d: 100 };
const lots = (n: number): Block[] => Array.from({ length: n }, (_, i) => ({ x: i * 20, z: 0, w: 18, d: 18, lot: true }));
const none = new Set<number>();

describe('the lots of a site that stayed empty', () => {
  it('are laid along its edges, inside it, the same each time', () => {
    const made = siteLots(site);
    expect(made.length).toBeGreaterThan(8);
    expect(siteLots({ ...site })).toEqual(made);
    expect(siteLots({ ...site, x: 41 })).not.toEqual(made);
    for (const lot of made) {
      expect(lot.lot).toBe(true);
      expect(Math.abs(lot.x - site.x) + lot.w / 2).toBeLessThanOrEqual(site.w / 2 + 1e-9);
      expect(Math.abs(lot.z - site.z) + lot.d / 2).toBeLessThanOrEqual(site.d / 2 + 1e-9);
    }
  });

  it('replace a whole site only when nothing stands on it', () => {
    const group = { site, first: 0, end: 1 };
    expect(emptySites([group], [site], () => false, none)).toEqual([{ group, from: 0, lots: siteLots(site) }]);
    expect(emptySites([group], [site], i => i === 0, none)).toEqual([]);
  });

  it('are its own again where a campus kept them free and then did not stand', () => {
    const blocks = [...lots(3), ...lots(2)], groups = [{ site, first: 0, end: 3 }, { site, first: 3, end: 5 }];
    // Lots that had their chance are left.
    expect(emptySites(groups, blocks, () => false, none)).toEqual([]);
    expect(emptySites(groups, blocks, () => false, new Set([3]))).toEqual([{ group: groups[1], from: 3, lots: blocks.slice(3) }]);
    expect(emptySites(groups, blocks, () => false, new Set([1]))).toEqual([{ group: groups[0], from: 0, lots: blocks.slice(0, 3) }]);
    expect(emptySites(groups, blocks, i => i === 4, new Set([3]))).toEqual([]);
  });
});

describe('a plot is made use of', () => {
  const part = (x: number, z: number, width: number, depth: number, more: Partial<RawBuilding> = {}) => ({ x, z, y: 0, width, depth, height: 9, color: '', shape: 'box', polyCount: 5, name: 'CORPO', ...more }) as RawBuilding;
  const plot = { x: 40, z: -20, w: 100, d: 50 };

  it('with a fifth of it built on, by all its parts together', () => {
    expect(fillsPlot([], plot)).toBe(false);
    expect(fillsPlot([part(40, -20, 40, 26)], plot)).toBe(true);
    expect(fillsPlot([part(40, -20, 40, 24)], plot)).toBe(false);
    // Two wings with a yard between them.
    expect(fillsPlot([part(20, -20, 8, 26), part(60, -20, 8, 26)], plot)).toBe(true);
    expect(fillsPlot([part(40, -35, 25, 6), part(40, -5, 25, 6)], plot)).toBe(false);
    // By the room it takes up as it is turned.
    expect(fillsPlot([part(40, -20, 40, 26, { rotation: Math.PI / 2 }), part(40, -20, 5, 5)], plot)).toBe(true);
    expect(fillsPlot([part(40, -20, 2, 60, { rotation: Math.PI / 4 })], plot)).toBe(true);
  });

  it('by a park, a landmark, or anything on an ordinary lot', () => {
    for (const name of ['PARK', 'LANDMARK']) expect(fillsPlot([part(40, -20, 4, 4), part(44, -20, 4, 4, { name })], plot)).toBe(true);
    expect(fillsPlot([part(40, -20, 4, 4)], { ...plot, lot: true })).toBe(true);
    expect(fillsPlot([], { ...plot, lot: true })).toBe(false);
  });
});

const city = (w: number, d: number, seed: number, more: Partial<GenerateCityOptions> = {}) => {
  const rng = seededRng(seed);
  return generateCity({ min: { x: -w / 2, z: -d / 2 }, max: { x: w / 2, z: d / 2 } },
    { layout: 'METROPOLIS', sectionType: 'MIXED', overpassDensity: 'sparse', overpasses: true, ...more }, { roads: [], locations: [], waterBodies: [] }, rng);
};
/** The blocks as the map draws them that are full-size, with what stands on each. */
const fullBlocks = ({ roads, buildings, waterBodies }: ReturnType<typeof generateCity>) => outlineRoads(roads, { sidewalk: 1.5 }).walks.flatMap(({ points }) => {
  const sum = points.reduce((t, p, i) => { const q = points[(i + 1) % points.length]; return t + (p.x * q.z - q.x * p.z) / 2; }, 0);
  const around = points.reduce((t, p, i) => { const q = points[(i + 1) % points.length]; return t + Math.hypot(p.x - q.x, p.z - q.z); }, 0);
  const wet = waterBodies.some(w => w.points.some(p => pointInPolygon({ points }, p.x, p.z)) || points.some(p => pointInPolygon(w, p.x, p.z)));
  return -sum < 3000 || 4 * Math.PI * -sum / around ** 2 < .5 || wet ? [] : [{ points, on: buildings.filter(b => pointInPolygon({ points }, b.x, b.z)) }];
});
const at = (blocks: ReturnType<typeof fullBlocks>, x: number, z: number) => blocks.find(b => pointInPolygon({ points: b.points }, x, z))!;
const plots = (parts: RawBuilding[]) => new Set(parts.map(p => p.temp_block_id));

describe('a full-size block', () => {
  // Each had one with nothing on it (found by the owner, 2026-12-23).
  it.each([[660.08, 665.07, 2349039984, 178, -95], [642.39, 671.23, 3014551171, 124, -105]])('is built up by the river, %s × %s seed %s', (w, d, seed, x, z) => {
    const blocks = fullBlocks(city(w, d, seed, { water: 'RIVER' }));
    expect(blocks.length).toBeGreaterThan(5);
    // Buildings, not a square.
    expect(plots(at(blocks, x, z).on.filter(b => !b.temp_block_id!.startsWith('gen_plaza_'))).size).toBeGreaterThan(4);
    for (const b of blocks) expect(b.on.length).toBeGreaterThan(0);
  });

  it('is built up around a small building that stands alone on it, which stays', () => {
    // Found by the owner, 2026-12-26: a block of 64 by 88 with one building of 10 by 14, and one of 70 by 100.
    const blocks = fullBlocks(city(600, 600, 1144281908, { water: 'RIVER', overpassDensity: 'normal' }));
    for (const [x, z, id] of [[100, -90, 'gen_248'], [174, -83, 'gen_272']] as const) {
      const on = plots(at(blocks, x, z).on);
      expect(on.size).toBeGreaterThan(7);
      expect(on.has(id)).toBe(true);
    }
    // Where the large one fitted, with all its wings, it has the block to itself.
    for (const [x, z] of [[25, -260], [174, -260]]) expect(plots(at(blocks, x, z).on).size).toBe(1);
  });

  it('keeps the plaza of a campus with a slim tower', () => {
    expect(city(600, 600, 2312, { campusLayouts: true }).plazas).toHaveLength(3);
  });

  it('is built up in lots, not left open for a square, where a drawn line runs through the middle of a whole one', () => {
    const i = 3, r = 203, boundary = { points: Array.from({ length: 9 }, (_, k) => ({ x: Math.cos(k * .698) * r * (.8 + (k * i % 5) * .05), z: Math.sin(k * .698) * r * (.8 + (k * i % 3) * .08) })) };
    const { buildings } = city(r * 2, r * 2, 9100 + i, { water: 'COAST', boundary });
    expect(buildings.filter(b => b.temp_block_id!.startsWith('gen_plaza_'))).toEqual([]);
  });

  it('is never left bare, dry, by any water or in a drawn area, with every extra or none', () => {
    const extras = { parkingEnabled: true, campusLayouts: true, openCourts: true, courtDetail: 1, campusInfill: 2 } as const;
    let seen = 0;
    for (let i = 0; i < 24; i++) {
      const r = 230 + i * 3, boundary = { points: Array.from({ length: 9 }, (_, k) => ({ x: Math.cos(k * .698) * r * (.8 + (k * i % 5) * .05), z: Math.sin(k * .698) * r * (.8 + (k * i % 3) * .08) })) };
      const made = city(r * 2, r * 2, 9000 + i, { water: (['NONE', 'RIVER', 'LAKE', 'COAST'] as const)[i % 4], ...i % 3 ? {} : extras, ...i % 2 ? { boundary } : {} });
      for (const b of fullBlocks(made)) { seen++; expect(b.on.length, 'seed ' + (9000 + i)).toBeGreaterThan(0); }
    }
    expect(seen).toBeGreaterThan(300);
  }, 60000);
});
