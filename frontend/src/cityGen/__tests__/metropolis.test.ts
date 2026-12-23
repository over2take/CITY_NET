import { generateCity } from '../index';
import { LAYOUTS, type LayoutType } from '../layouts';
import type { WaterType } from '../waterGen';
import { expect, it } from 'vitest';
import type { SiteGroup } from '../v2/blocks/plazas';
import { metropolisLayout, metropolisWithSites } from '../metropolis';
import { seededRng } from '../rng';

const bounds = { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } };
const city = (seed: number) => metropolisLayout(bounds, false, seededRng(seed));

it('repeats a seed, including backwards drags, and varies the streets between seeds', () => {
  const reverse = { min: bounds.max, max: bounds.min };
  expect(metropolisLayout(reverse, false, seededRng(42))).toEqual(city(42));
  expect(city(42).roads).not.toEqual(city(731).roads);
});

it('uses the middle half of the direction roll for straight streets and reserves frontage only on diagonals', () => {
  for (const [roll, direction] of [[0, -1], [.249, -1], [.25, 0], [.749, 0], [.75, 1], [.999, 1]]) {
    const groups: SiteGroup[] = [];
    const { roads } = metropolisWithSites(groups)(bounds, false, () => roll);
    const boulevard = roads.find(r => r.width === 9)!;
    expect(Math.sign(boulevard.z2 - boulevard.z1)).toBe(direction);
    expect(groups.some(g => g.frontage !== undefined)).toBe(direction !== 0);
  }
});

it('joins side streets to the main avenue and keeps lots clear of either boulevard', () => {
  for (const seed of [42, 731, 45]) {
    const { roads, blocks } = city(seed);
    const boulevards = roads.filter(r => r.width === 9);
    expect(boulevards).toHaveLength(1);
    const [b] = boulevards;
    expect(roads.filter(r => r.x1 !== r.x2 && r.z1 !== r.z2)).toHaveLength(seed === 42 ? 0 : 1);
    expect([b.x1, b.x2, b.width]).toEqual([-350, 350, 9]);
    const avenue = roads.find(r => r.width === 7)!;
    expect([avenue.z1, avenue.z2]).toEqual([-300, 300]);
    const cross = roads.filter(r => r.width === 5);
    expect(cross.some(r => r.x1 === avenue.x1)).toBe(true);
    expect(cross.some(r => r.x2 === avenue.x1)).toBe(true);
    expect(blocks.some(p => p.lot)).toBe(true);
    expect(blocks.some(p => !p.lot && p.x > avenue.x1)).toBe(true);
    const slope = (b.z2 - b.z1) / (b.x2 - b.x1);
    const clearance = blocks.map(p => Math.abs(p.z - b.z1 - slope * (p.x - b.x1))
      - p.d / 2 - Math.abs(slope) * p.w / 2);
    expect(Math.min(...clearance)).toBeGreaterThan(4.5 * Math.hypot(1, slope));
  }
});

it.each([42, 731])('cuts the boulevard at both river banks for seed %i', seed => {
  const points = [{ x: -10, z: -400 }, { x: 10, z: -400 }, { x: 10, z: 400 }, { x: -10, z: 400 }];
  const { roads } = metropolisLayout(bounds, false, seededRng(seed), [{ points }]);
  const spans = roads.filter(r => r.width === 9);
  expect(spans).toHaveLength(2);
  expect(spans[0].x2).toBeCloseTo(-10);
  expect(spans[1].x1).toBeCloseTo(10);
});

it('tapers the reserved strip away from the avenue on both banks of the boulevard', () => {
  const groups: SiteGroup[] = [];
  metropolisWithSites(groups, true)(bounds, false, () => .5);
  const gap = (x: number, north: boolean) => Math.min(...groups.map(({ site: s }) =>
    Math.abs(s.x - x) <= s.w / 2 && (s.z < 42) === north ? Math.abs(s.z - 42) - s.d / 2 : Infinity));
  for (const north of [true, false]) {
    for (const x of [-30, 30]) expect(gap(x, north)).toBeCloseTo(18);
    expect(gap(-90, north)).toBeCloseTo(18 - 350 / 60);
    expect(gap(200, north)).toBeCloseTo(6);
  }
});

it('keeps surface lots when roads are excluded, clipped, wet or too short', () => {
  const surface = metropolisWithSites(undefined, false);
  const river = [{ points: [{ x: 0, z: -400 }, { x: 10, z: -400 }, { x: 10, z: 400 }, { x: 0, z: 400 }] }];
  const small = { min: bounds.min, max: { x: -150, z: 300 } };
  for (const args of [[bounds, true], [bounds, false, river], [bounds, false, [], river[0]],
    [small, false]] as const) {
    const [area, excluded, water, boundary] = args;
    const run = (layout: typeof surface) => layout(area, excluded, seededRng(42), water && [...water], boundary);
    expect(run(metropolisWithSites(undefined, true))).toEqual(run(surface));
  }
});

it.each([42, 731, 2026])('reserves approaches only for heavy overpasses with seed %i', seed => {
  const plots = (overpassDensity?: 'off' | 'normal' | 'heavy') => generateCity(bounds,
    { layout: 'METROPOLIS', sectionType: 'MIXED', overpassDensity },
    { roads: [], locations: [] }, seededRng(seed)).blocks;
  const surface = plots();
  expect(plots('off')).toEqual(surface);
  expect(plots('normal')).toEqual(surface);
  expect(plots('heavy')).not.toEqual(surface);
});

it.each([42, 731, 2026])('ends local streets at connected junctions before both approaches for %i', seed => {
  const { roads } = generateCity(bounds, { layout: 'METROPOLIS', sectionType: 'MIXED', overpassDensity: 'heavy' },
    { roads: [], locations: [] }, seededRng(seed));
  const b = roads.find(r => r.width === 9)!;
  const avenue = roads.find(r => r.width === 7)!;
  const locals = roads.filter(r => r.width === 4 && Math.abs(r.x1 - avenue.x1) <= 122);
  expect(locals.length).toBeGreaterThanOrEqual(4);
  for (const r of locals) {
    const end = r.z1 === -300 ? r.z2 : r.z1;
    expect(roads.some(row => row.z1 === end && row.z2 === end && row.x1 <= r.x1 && row.x2 >= r.x1)).toBe(true);
    for (const x of [r.x1 - 2, r.x1 + 2]) {
      const z = b.z1 + (x - b.x1) * (b.z2 - b.z1) / (b.x2 - b.x1);
      expect(Math.max(r.z1 - z, z - r.z2)).toBeGreaterThan(18 - Math.abs(x - avenue.x1) / 10);
    }
  }
});

it('marks every street of a 2.0 city and none of a legacy one, even beside 2.0 streets', () => {
  const area = { min: { x: -280, z: -230 }, max: { x: 280, z: 230 } };
  const beside = [{ x1: -600, z1: 0, x2: -280, z2: 0, width: 5, joined: 1 }];
  const run = (layout: LayoutType, water: WaterType, overpassDensity: 'off' | 'heavy') => generateCity(area, {
    sectionType: 'MIXED', excludeRoads: false, layout, water, overpassDensity,
  }, { locations: [], roads: beside }, seededRng(731)).roads;
  // Bridge landings on the river, a flyover's cut street on dry land, neither when they are off.
  for (const [water, density] of [['RIVER', 'heavy'], ['NONE', 'heavy'], ['COAST', 'off']] as const) {
    const roads = run('METROPOLIS', water, density);
    expect(roads.length).toBeGreaterThan(20);
    expect(roads.filter(r => r.joined !== 1)).toEqual([]);
  }
  for (const layout of Object.keys(LAYOUTS) as LayoutType[]) {
    if (layout === 'METROPOLIS') continue;
    const roads = run(layout, 'RIVER', 'heavy');
    expect(roads.length, layout).toBeGreaterThan(5);
    expect(roads.filter(r => 'joined' in r), layout).toEqual([]);
  }
});
