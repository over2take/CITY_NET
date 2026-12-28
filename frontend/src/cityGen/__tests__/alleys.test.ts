import { alleyDefaults, planAlleyDetails } from '../v2/blocks/alleyDetails';
import { describe, expect, it } from 'vitest';
import { addAlleys, planAlley } from '../v2/blocks/alleys';
import { envelope } from '../frontage';
import { generateCity, seededRng, type Block, type RawBuilding } from '../index';

const site = { x: 0, z: 0, w: 90, d: 40 };
const roads = [-1, 1].flatMap(s => [
  { x1: -50, x2: 50, z1: s * 24, z2: s * 24, width: 5 },
  { x1: s * 50, x2: s * 50, z1: 24, z2: -24, width: 4 },
]);

function input(): Parameters<typeof addAlleys>[0] {
  const blocks = [-36, -18, 0, 18, 36].map(x => ({ x, z: 0, w: 17.4, d: 40, lot: true }));
  const buildings: RawBuilding[] = blocks.flatMap(({ x }, i) => {
    const root = { x, z: 0, width: 16, depth: 36, y: 0, height: 15,
      name: 'URBAN', color: '', shape: 'box', temp_block_id: 'gen_' + i };
    return [root, { ...root, parent_name: 'ROOT', z: -10, depth: 10, y: 15, height: 3 }];
  });
  return {
    groups: [{ site, first: 0, end: 5 }], blocks, buildings, roads: [...roads],
    decks: [], existing: [], plazas: [], water: [], values: blocks.map(() => .4),
  };
}

const lay = (data: ReturnType<typeof input>) => addAlleys({ ...data, roads: () => data.roads });

function clear(lane: Block & { slope?: number }, buildings: RawBuilding[]) {
  const slope = lane.slope ?? 0;
  const half = lane.d * Math.hypot(1, slope) / 2;
  return !buildings.map(envelope).some(b => {
    // Check only the interval where the box and pavement overlap along X.
    const left = Math.max(-lane.w / 2, b.x - lane.x - b.width / 2);
    const right = Math.min(lane.w / 2, b.x - lane.x + b.width / 2);
    const low = lane.z + Math.min(left * slope, right * slope) - half;
    const high = lane.z + Math.max(left * slope, right * slope) + half;
    return right > left + 1e-7 && b.z + b.depth / 2 > low + 1e-7 && b.z - b.depth / 2 < high - 1e-7;
  });
}

describe('through lots and service alleys', () => {
  it.each([.2, -.2])('detects overlaps at the far end of a slope of %s', slope => {
    const lane = { ...site, d: 6, slope };
    const part = { ...input().buildings[0], x: 40, width: 4, depth: 2 };
    expect(clear(lane, [part])).toBe(true);
    expect(clear(lane, [{ ...part, z: 40 * slope }])).toBe(false);
  });

  it('runs from street to street with sidewalk clearance in both orientations', () => {
    const horizontal = planAlley(site, roads)!;
    expect(horizontal.lane).toEqual({ x: 0, z: 0, w: 100, d: 6 });
    const front = horizontal.halfLot(site, 1);
    expect(front.z + front.d / 2).toBe(24 - 2.5 - 2.5);
    expect(front.z - front.d / 2).toBe(3);
    const other = { ...site, w: site.d, d: site.w };
    const vertical = planAlley(other, roads.map(r => ({
      x1: r.z1, z1: r.x1, x2: r.z2, z2: r.x2, width: r.width,
    })))!;
    expect(vertical.lane).toEqual({ x: 0, z: 0, w: 6, d: 100 });
    const west = vertical.halfLot(other, -1);
    expect(west.x + west.w / 2).toBe(-3);
    expect(west.x - west.w / 2).toBe(-19);
    expect(planAlley({ ...site, d: 29 }, roads)).toBeUndefined();
  });

  it('staggered rows keep their gaps, grouped heights and distinct IDs', () => {
    const data = input();
    const base = structuredClone(data.blocks);
    const [lane] = lay(data);
    expect(clear(lane, data.buildings)).toBe(true);
    expect(data.blocks).toEqual(base);
    expect(lane.lots).toHaveLength(10);
    const rear = lane.lots.filter(lot => lot.plotId.startsWith('gen_alley_'));
    expect(data.buildings[1]).toMatchObject({ parent_name: 'ROOT', y: 15, height: 3, temp_block_id: 'gen_0' });
    expect(data.buildings[1].z).toBeLessThan(data.buildings[0].z);
    expect(rear[0].w).not.toBeCloseTo(lane.lots[0].w);
    for (const lot of lane.lots) {
      const parts = data.buildings.filter(p => p.temp_block_id === lot.plotId);
      expect(parts.filter(p => !p.parent_name)).toHaveLength(1);
      for (const p of parts) {
        expect(Math.abs(p.x - lot.x) + p.width / 2).toBeLessThanOrEqual(lot.w / 2 + 1e-7);
        expect(Math.abs(p.z - lot.z) + p.depth / 2).toBeLessThanOrEqual(lot.d / 2 + 1e-7);
      }
    }
    for (let i = 1; i < rear.length; i++) {
      const left = rear[i - 1], lot = rear[i];
      expect(lot.x - lot.w / 2 - left.x - left.w / 2).toBeCloseTo(.6);
    }
    const again = input();
    lay(again);
    expect(again).toEqual(data);
  });

  it('keeps the whole original block if clearance or eligibility fails', () => {
    const changes: ((data: ReturnType<typeof input>) => void)[] = [
      a => { a.buildings[0].name = 'PARK'; },
      a => { a.buildings[0].name = 'CORPO'; },
      a => { a.buildings[1].rotation = .2; },
      a => { a.blocks[1].d = 18; },
      a => { a.groups[0].frontage = -1; },
      a => { a.roads.pop(); },
      a => { a.roads.push({ x1: 0, z1: -40, x2: 0, z2: 40, width: 4 }); },
      a => { a.existing.push({ x: 49, z: 0, width: 1, depth: 1 }); },
      a => { a.plazas.push({ x: -42, z: -10, w: 2, d: 2 }); },
      a => { a.decks.push({ x1: 30, z1: -30, x2: 30, z2: 30, width: 4 }); },
      a => { a.water.push({ points: [{ x: 6, z: -50 }, { x: 7, z: -50 }, { x: 6, z: 40 }] }); },
      a => { a.boundary = { points: [{ x: -50, z: -50 }, { x: 50, z: -50 }, { x: 50, z: 0 }] }; },
    ];
    for (const change of changes) {
      const data = input();
      change(data);
      const before = structuredClone(data);
      expect(lay(data)).toEqual([]);
      expect(data).toEqual(before);
    }
  });

  it('keeps six-unit passage clear in generated blocks and skips other layouts', () => {
    const run = (layout: 'METROPOLIS' | 'BSP', excludeRoads = false) => generateCity(
      { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } },
      { layout, sectionType: 'MIXED', excludeRoads, roundabouts: 'off' },
      { locations: [], roads: [] }, seededRng(42));
    const city = run('METROPOLIS');
    expect(city.alleys!.length).toBeGreaterThan(5);
    for (const lane of city.alleys!) {
      expect(Math.min(lane.w, lane.d)).toBeGreaterThanOrEqual(6);
      expect(clear(lane, city.buildings)).toBe(true);
    }
    expect(run('BSP').alleys).toBeUndefined();
    expect(run('METROPOLIS', true).alleys).toBeUndefined();
  });
});

describe('alley details', () => {
  const lanes = [{ x: 0, z: 0, w: 64, d: 6, lots: [{ x: 0, z: 13, w: 22, d: 20, plotId: 'home' }] }];
  const sites = { lanes, existing: [], buildings: [], reserved: [], streets: [], water: [] };
  const off = { markings: false, bins: false, vehicles: false, utility: false, loading: false, density: 100 };

  it.each(['bins', 'utility', 'loading', 'vehicles'] as const)('places only %s in clear rear parcels', kind => {
    const settings = { ...off, [kind]: true };
    const result = planAlleyDetails(sites, settings);
    expect(result.counts[kind]).toBe(1);
    expect(result.parts.filter(p => !p.parent_name)).toHaveLength(1);
    expect(result.lanes).toEqual(lanes);
    const existing = [{ x: 0, z: 5, width: 22, depth: 4 }];
    expect(planAlleyDetails({ ...sites, existing }, settings).parts).toEqual([]);
    expect(planAlleyDetails({ ...sites, streets: [{ x1: -12, z1: 4, x2: 12, z2: 4, width: 4 }] }, settings).parts).toEqual([]);
    expect(planAlleyDetails({ ...sites, reserved: [{ x: 0, z: 5, w: 22, d: 4 }] }, settings).parts).toEqual([]);
  });

  it.each([true, false])('preserves streets, lots and parking with parking %s', alleyParking => {
    const run = (density: number, alleysEnabled = true) => generateCity(
      { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } },
      { layout: 'METROPOLIS', sectionType: 'MIXED', alleyParking, alleysEnabled,
        alleyDetails: { ...alleyDefaults, density, vehicles: true } },
      { locations: [], roads: [] }, seededRng(42));
    const blank = run(0);
    const full = run(100);
    expect(run(100, false).alleyCounts).toBeUndefined();
    expect(blank.alleyCounts).toEqual({ markings: 0, utility: 0, loading: 0, bins: 0, vehicles: 0 });
    expect(full.alleyCounts?.markings).toBe(full.alleys!.length);
    expect(full.roads).toEqual(blank.roads);
    expect(full.parkingAreas).toEqual(blank.parkingAreas);
    expect(full.buildings.slice(0, blank.buildings.length)).toEqual(blank.buildings);
    const props = full.buildings.slice(blank.buildings.length);
    expect(props.length).toBeGreaterThan(0);
    expect(run(100).buildings.slice(blank.buildings.length)).toEqual(props);
    for (const lane of full.alleys!) expect(clear(lane, props)).toBe(true);
    const boxes = blank.buildings.map(envelope);
    for (const p of props) expect(boxes.some(b => 2 * Math.abs(b.x - p.x) < b.width + p.width &&
      2 * Math.abs(b.z - p.z) < b.depth + p.depth)).toBe(false);
  });
});
