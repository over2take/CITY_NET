import { describe, expect, it } from 'vitest';
import { createSectorLayout, generateCity, seededRng } from '../index';
import { metropolisWithSites } from '../metropolis';
import { planCampuses, type SiteGroup } from '../v2/blocks/plazas';
import { ZONE } from '../zoning';
import { footprintInWater } from '../water';

const site = { x: 0, z: 0, w: 60, d: 60 };
const groups = [{ site, first: 0, end: 2 }];
const districts = [{ zone: ZONE.CORPO, value: .7 }, { zone: ZONE.CORPO, value: .9 }];
const road = { x1: 35, x2: 35, z1: -50, z2: 50, width: 5 };
const input = { groups, districts, roads: [road], isBlocked: () => false, obstructed: () => false, limit: 4 };

describe('whole-block corporate sites', () => {
  it('uses the most valuable address and opens toward the widest viable street', () => {
    const west = { ...road, width: 7, x1: -35, x2: -35 };
    const [campus] = planCampuses({ ...input, roads: [road, west] });
    expect(campus.anchor).toBe(1);
    const { plaza, tower } = campus;
    expect(plaza.x - plaza.w / 2).toBe(-35);
    expect(tower.x - tower.w / 2).toBeGreaterThan(plaza.x + plaza.w / 2);
    expect(tower.x + tower.w / 2).toBeLessThan(30);
    expect(Math.min(plaza.w, plaza.d)).toBeGreaterThanOrEqual(14);
  });

  it('uses the local position of a snapped road and requires continuous frontage', () => {
    const [campus] = planCampuses({ ...input, roads: [{ ...road, x1: 31, x2: 39 }] });
    expect(campus.plaza.x + campus.plaza.w / 2).toBeCloseTo(35);
    for (const bad of [{ ...road, z2: 4 }, { ...road, x1: 10 }, { ...road, x1: 50, x2: 50 }]) {
      expect(planCampuses({ ...input, roads: [bad] })).toEqual([]);
    }
  });

  it('preserves small or obstructed blocks and rejects a blocked path even outside the block', () => {
    const narrow = { ...input, roads: [{ ...road, x1: 26.5, x2: 26.5 }] };
    expect(planCampuses({ ...narrow, groups: [{ ...groups[0], site: { ...site, w: 43 } }] })).toEqual([]);
    expect(planCampuses({ ...narrow, groups: [{ ...groups[0], site: { ...site, w: 44 } }] })).toHaveLength(1);
    expect(planCampuses({ ...input, obstructed: x => x === 0 })).toEqual([]);
    expect(planCampuses({ ...input, obstructed: x => x > 10 })).toEqual([]);
    expect(planCampuses({ ...input, isBlocked: () => true })).toEqual([]);
    expect(planCampuses({ ...input, districts: districts.map(d => ({ ...d, zone: ZONE.URBAN })) })).toEqual([]);
  });

  it('fits around a clipped corner without narrowing the court', () => {
    const [full] = planCampuses(input);
    const [trimmed] = planCampuses({ ...input, isBlocked: (_x, _z, w) => w >= full.tower.w });
    expect(trimmed.tower.w).toBeLessThan(full.tower.w);
    expect(trimmed.plaza).toEqual(full.plaza);
  });

  it('ranks whole blocks before applying the cap', () => {
    const other = { first: 2, end: 3, site: { ...site, z: 100 } };
    const result = planCampuses({ ...input, groups: [...groups, other], limit: 1,
      roads: [{ ...road, z2: 150 }], districts: [...districts, { zone: ZONE.CORPO, value: 1 }] });
    expect(result.map(c => c.anchor)).toEqual([2]);
  });
});

describe('METROPOLIS open courts', () => {
  const bounds = { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } };
  const generate = (water: 'NONE' | 'RIVER', excludeRoads = false) => generateCity(bounds, {
    layout: 'METROPOLIS', sectionType: 'MIXED', excludeRoads, water,
    roundabouts: water === 'RIVER' ? 'normal' : 'off', parkPonds: true,
  }, { locations: [], roads: [] }, seededRng(42));

  it.each(['NONE', 'RIVER'] as const)('leaves dry space for tokens on %s maps', water => {
    const city = generate(water);
    const courts = city.plazas ?? [];
    expect(courts.length).toBeGreaterThan(0);
    expect(courts.length).toBeLessThanOrEqual(4);
    for (const p of courts) {
      expect(footprintInWater(city.waterBodies, p.x, p.z, p.w, p.d)).toBe(false);
      const overlaps = city.buildings.filter(b => Math.abs(b.x - p.x) * 2 < b.width + p.w &&
        Math.abs(b.z - p.z) * 2 < b.depth + p.d);
      expect(overlaps).toHaveLength(0);
      // A six-unit token can travel from the street into the middle of the
      // court. Test its full footprint against real generated model parts.
      const street = city.roads.find(r => {
        if (Math.min(r.z1, r.z2) > p.z || Math.max(r.z1, r.z2) < p.z || r.z1 === r.z2) return false;
        const x = r.x1 + (p.z - r.z1) * (r.x2 - r.x1) / (r.z2 - r.z1);
        return Math.abs(Math.abs(x - p.x) - p.w / 2) < .001;
      });
      expect(street).toBeDefined();
      const side = Math.sign(street!.x1 + (p.z - street!.z1) * (street!.x2 - street!.x1) / (street!.z2 - street!.z1) - p.x);
      for (const fraction of [0, .25, .5, .75, 1]) {
        const x = p.x + side * p.w / 2 * fraction;
        expect(footprintInWater(city.waterBodies, x, p.z, 6, 6)).toBe(false);
        expect(city.buildings.some(b => Math.abs(b.x - x) * 2 < b.width + 6 &&
          Math.abs(b.z - p.z) * 2 < b.depth + 6)).toBe(false);
      }
      expect(city.buildings.some(b => b.name === 'CORPO' &&
        (p.x - b.x) * side > p.w / 2 && (p.x - b.x) * side < p.w / 2 + 75 &&
        Math.abs(b.z - p.z) < 24)).toBe(true);
    }
  });

  it('gives the corporate building exclusive use of the original block', () => {
    const city = generate('NONE');
    const groups: SiteGroup[] = [];
    const rng = seededRng(42);
    createSectorLayout(rng);
    metropolisWithSites(groups)(bounds, false, rng);
    for (const court of city.plazas ?? []) {
      const group = groups.find(({ site: b }) => Math.abs(b.x - court.x) < b.w / 2 && b.z === court.z)!;
      const ids = new Set(city.buildings.map(b => Number(b.temp_block_id?.slice(4)))
        .filter(id => id >= group.first && id < group.end));
      expect(ids.size).toBe(1);
    }
  });

  it('leaves the original subdivision alone without streets', () => {
    expect(generate('NONE', true).plazas).toBeUndefined();
  });
});
