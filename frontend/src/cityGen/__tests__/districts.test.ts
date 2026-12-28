import { planStreets } from '../streetPlan';
import { LAYOUTS } from '../layouts';
import { describe, expect, it } from 'vitest';
import { createSectorLayout, generateCity, heightScaleFor, seededRng } from '../index';
import { landValue, planDistricts } from '../v2/blocks/districts';
import { ZONE } from '../zoning';

const bounds = { min: { x: -300, z: -300 }, max: { x: 300, z: 300 } };
const sectors = { industrialAngle: Math.PI, slumAngle: 0 };
const lot = (x: number, z = 0) => ({ x, z, w: 20, d: 20 });
const base = { bounds, sectors, roads: [], water: [], blocks: [lot(0), lot(-240), lot(-260), lot(270)] };
const river = [{ points: [
  { x: 275, z: -300 }, { x: 295, z: -300 }, { x: 295, z: 300 }, { x: 275, z: 300 },
] }];

describe('district planning', () => {
  it('rewards frontage, central sites and views, discounts industrial neighbors and stays bounded', () => {
    const site = { centrality: .5, access: 0, waterfront: 0, industry: 0 };
    const value = landValue(site);
    expect(landValue({ ...site, centrality: .7 })).toBeGreaterThan(value);
    expect(landValue({ ...site, access: .5 })).toBeGreaterThan(value);
    expect(landValue({ ...site, waterfront: 1 })).toBeGreaterThan(value);
    expect(landValue({ ...site, industry: .5 })).toBeLessThan(value);
    expect(landValue({ ...site, centrality: 1, access: 1, waterfront: 1 })).toBe(1);
    expect(landValue({ ...site, centrality: 0, industry: 1 })).toBe(0);
  });

  it('groups neighboring industry and moves freight to a dry waterfront site', () => {
    expect(planDistricts(base).map(s => s.zone)).toEqual([
      ZONE.CORPO, ZONE.INDUSTRIAL, ZONE.INDUSTRIAL, ZONE.SLUMS,
    ]);
    const wet = planDistricts({ ...base, water: river, blocks: [...base.blocks, lot(276)] });
    expect(wet[3].zone).toBe(ZONE.INDUSTRIAL);
    expect(wet[1].zone).toBe(ZONE.URBAN);
    const submerged = planDistricts({ ...base, water: river, blocks: [lot(-240), lot(276)] });
    expect(submerged[0].zone).toBe(ZONE.INDUSTRIAL);
  });

  it('values the closest point of a main road without double counting split edges', () => {
    const input = { ...base, blocks: [lot(120), lot(120, 130), lot(-240)] };
    const road = { x1: 110, x2: 110, z1: -100, z2: 100, width: 8 };
    const near = planDistricts({ ...input, roads: [road] });
    expect(near[0].zone).toBe(ZONE.CORPO);
    expect(near[1].zone).toBe(ZONE.URBAN);
    expect(planDistricts({ ...input, roads: [{ ...road, z2: 0 }, { ...road, z1: 0 }] })).toEqual(near);
    expect(planDistricts({ ...input, roads: [{ ...road, width: 3 }] })).toEqual(planDistricts(input));
  });

  it('can plan a district without any fringe or dry sites', () => {
    expect(planDistricts({ ...base, blocks: [] })).toEqual([]);
    expect(planDistricts({ ...base, blocks: [lot(0)] })[0].zone).toBe(ZONE.CORPO);
  });

  it('applies the planned zones and heights to mixed sites and respects explicit overrides', () => {
    for (const sectionType of ['MIXED', 'URBAN'] as const) {
      const city = generateCity(bounds, { layout: 'METROPOLIS', sectionType, excludeRoads: false },
        { locations: [], roads: [] }, seededRng(42), {
          fillPlot(x, z, w, d, zone, _blocked, _key, _grid, out) {
            // Large enough that no whole block counts as unused.
            out.push({ name: 'probe', x, z, y: 2, width: w * .9, depth: d * .9, height: 10, color: '', shape: 'box', zone });
          },
        });
      // District access uses the reserved frontage before final corner widths.
      const rng = seededRng(42);
      const sectors = createSectorLayout(rng);
      const frontage = planStreets({ bounds, layout: LAYOUTS.METROPOLIS, existingRoads: [],
        water: [], excludeRoads: false, deferBridges: true }, rng);
      expect(frontage.blocks).toEqual(city.blocks);
      const plan = planDistricts({ bounds, blocks: city.blocks, roads: frontage.roads, water: [], sectors });
      const probes = city.buildings.filter(b => b.name === 'probe');
      expect(probes.length).toBeGreaterThan(20);
      for (const probe of probes) {
        const site = plan[Number(probe.temp_block_id?.slice(4))];
        expect(probe.zone).toBe(sectionType === 'URBAN' ? ZONE.URBAN : site.zone);
        if (sectionType === 'MIXED') {
          expect(probe.height).toBeCloseTo(10 * heightScaleFor(1 - site.value));
          expect(probe.y).toBeCloseTo(2 * heightScaleFor(1 - site.value));
        }
      }
    }
  });

  it('repeats mixed districts without moving streets or overriding a forced zone', () => {
    const make = (sectionType: 'MIXED' | 'URBAN') => generateCity(bounds, {
      layout: 'METROPOLIS', sectionType, excludeRoads: false,
    }, { roads: [], locations: [] }, seededRng(42));
    const mixed = make('MIXED');
    expect(make('MIXED')).toEqual(mixed);
    const urban = make('URBAN');
    expect(urban.roads).toEqual(mixed.roads);
    expect(urban.blocks).toEqual(mixed.blocks);
    expect(urban.buildings).not.toEqual(mixed.buildings);
  });
});
