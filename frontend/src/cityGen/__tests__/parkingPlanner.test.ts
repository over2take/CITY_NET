import { describe, expect, it } from 'vitest';
import { garageDesigns, type GarageDesign } from '../v2/parking/garageSites';
import { planParking } from '../v2/parking/parkingPlanner';
import { resolveDetails } from '../v2/details/detailSettings';
import { generateCity, seededRng } from '../index';

const settings = { layout: 'METROPOLIS', sectionType: 'MIXED', openCourts: true } as const;
const all = Object.keys(garageDesigns) as GarageDesign[];
const alternate = { supported: true, parking: true, streetDensity: 100, garageDensity: 100, designs: all };
const options = resolveDetails({ ...settings, layout: 'GRID' }, alternate);

function parcel(w: number, d: number) {
  const site = { x: 0, z: 0, w, d };
  const z = d / 2 + 5;
  const street = { x1: -100, x2: 100, z1: z, z2: z, width: 4 };
  return { sites: [site], streets: [street], buildings: [], existing: [], alleys: [], reserved: [], decks: [], water: [] };
}

describe('parking presets', () => {
  it('reads legacy choices, prioritizes explicit settings and respects feature availability', () => {
    const paused = resolveDetails({ ...settings, alleyParking: true, parkingEnabled: false }, alternate);
    expect(paused).toMatchObject({ parking: false, garages: false, streetDensity: 0, garageDensity: 0,
      bays: false, designs: [], courts: ['market', 'garden'] });
    const enabled = resolveDetails({ ...settings, alleyParking: false, parkingEnabled: true });
    expect(enabled).toMatchObject({ parking: true, garages: true, streetDensity: 80, garageDensity: 25,
      bays: true, designs: all, courts: ['market', 'garden', 'garage'] });
    expect(resolveDetails(settings, { ...alternate, features: { bays: false, street: false, garages: false } }))
      .toMatchObject({ parking: true, street: false, streetDensity: 0, bays: false, garages: false,
        designs: [], courts: ['market', 'garden'] });
    expect(resolveDetails({ ...settings, garageDensity: 0, alleysEnabled: false }, alternate))
      .toMatchObject({ streetDensity: 100, bays: false, garageDensity: 0, courts: ['market', 'garden', 'garage'] });
    expect(resolveDetails({ ...settings, layout: 'GRID', parkingEnabled: true }).parking).toBe(false);
  });

  it('gives the new switch identical seeded output and enables the catalog', () => {
    const run = (flags: { parkingEnabled?: boolean; alleyParking?: boolean }) => generateCity(
      { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } },
      { ...settings, ...flags }, { locations: [], roads: [] }, seededRng(2026));
    expect(run({ parkingEnabled: true })).toEqual(run({ alleyParking: true }));
    expect(run({ parkingEnabled: false, alleyParking: true }).parkingAreas).toBeUndefined();
    expect(all).toContain(planParking(parcel(120, 100), resolveDetails({ ...settings, parkingEnabled: true, garageDensity: 100 })).garages[0].design);
  });
});

describe('approved standalone parking envelopes', () => {
  // Street-facing width and inward depth after turning the entrance toward the curb.
  const sizes: [GarageDesign, number, number, number][] = [
    ['West Deck', 29, 40, 14], ['Switchback', 34, 30, 20], ['Orbit Plaza', 32, 48, 16],
    ['Meridian', 44, 30, 19], ['Skybridge', 54, 32, 23], ['Terrace House', 46, 34, 20],
    ['Freight Hall', 54, 34, 17], ['Dock Nine', 50, 32, 18], ['Foundry Yard', 48, 36, 21],
    ['Lift Bank', 22, 22, 35], ['Carousel', 26, 26, 31], ['Shuttle Pair', 34, 22, 42],
    ['Grand Terminal', 100, 64, 34], ['Helix Center', 94, 60, 38], ['Crown District', 90, 80, 48],
  ];
  it.each(sizes)('%s fits at its limit with its entrance facing the street', (key, w, d, height) => {
    const opts = { ...options, designs: [key] };
    const plan = planParking(parcel(w + 2, d), opts);
    expect(garageDesigns[key].height).toBe(height);
    expect(plan.garages).toHaveLength(1);
    expect(plan.garages[0]).toMatchObject({ design: key, footprint: { x: 0, z: 0, w, d },
      reservation: { w, d: d + 3 }, yaw: key === 'West Deck' ? Math.PI / 2 : key === 'Orbit Plaza' ? -Math.PI / 2 : 0 });
    expect(planParking(parcel(w + 1, d), opts).garages).toEqual([]);
    expect(planParking(parcel(w + 2, d - 1), opts).garages).toEqual([]);
  });

  it('rotates on a side street, rejects clipped frontage and falls back to smaller models', () => {
    const east = { x1: 20, x2: 20, z1: -23, z2: 23, width: 4 };
    const input = { ...parcel(30, 46), streets: [east] };
    const opts = { ...options, designs: ['Grand Terminal', 'Meridian'] as const };
    expect(planParking(input, opts).garages[0]).toMatchObject({
      design: 'Meridian', yaw: Math.PI / 2, footprint: { w: 30, d: 44 },
    });
    expect(planParking({ ...input, streets: [{ ...east, z2: 22 }] }, opts).garages).toEqual([]);
    expect(planParking({ ...input, streets: [] }, opts).garages).toEqual([]);
  });

  it('keeps approaches and footprints clear of obstacles, decks, boundaries, water and through roads', () => {
    // Keep frontage tight so the planner cannot shift around the obstacle.
    const input = parcel(24, 90);
    const pond = { points: [{ x: -1, z: 40 }, { x: 1, z: 40 }, { x: 0, z: 41 }] };
    const crossing = { ...input.streets[0], z1: 35, z2: 35 };
    for (const change of [
      { existing: [{ x: 0, z: 47, width: 1, depth: 1 }] }, { decks: [crossing] },
      { water: [pond] }, { boundary: pond }, { reserved: [{ x: 0, z: 40, w: 6, d: 6 }] },
      { streets: [...input.streets, crossing] },
    ]) expect(planParking({ ...input, ...change }, options).garages, JSON.stringify(change)).toEqual([]);
  });

  it('uses clear frontage to either side of an occupied center without crossing the curb ends', () => {
    const input = parcel(100, 40);
    const reserved = [{ x: 0, z: 0, w: 20, d: 40 }];
    const result = planParking({ ...input, reserved }, { ...options, designs: ['West Deck'] });
    expect(result.garages).toHaveLength(1);
    const { footprint } = result.garages[0];
    expect(Math.abs(footprint.x)).toBeGreaterThanOrEqual(25);
    expect(Math.abs(footprint.x) + footprint.w / 2).toBeLessThanOrEqual(49);
  });

  it('protects alley access even when the preset disables bays', () => {
    const input = parcel(36, 30);
    const alleys = [{ x: 0, z: 12, w: 36, d: 6, lots: [] }];
    const result = planParking({ ...input, alleys }, { ...options, bays: false });
    expect(result.garages).toEqual([]);
    expect(result.lots).toEqual([]);
  });

  it('checks distant corners of a mega garage outside the center grid neighborhood', () => {
    const input = parcel(102, 64);
    const existing = [{ x: -49, z: -31, width: 1, depth: 1 }];
    const mega = { ...options, designs: ['Grand Terminal'] as const };
    expect(planParking({ ...input, existing }, mega).garages).toEqual([]);
  });

  it('uses independent density and design rolls, claims one site and preserves unrelated street IDs', () => {
    const input = parcel(120, 90);
    const second = { ...input.sites[0], x: 80, w: 22 };
    const pair = { ...input, sites: [...input.sites, second] };
    const opts = { ...options, garageDensity: 25 };
    const run = (roll: number) => planParking(pair, opts, () => () => roll);
    expect(run(.25).garages).toEqual([]);
    expect(run(.24).garages[0].design).toBe('Meridian');
    expect(run(.24).lots.filter(p => !p.parent_name).map(p => p.temp_block_id)).toEqual(['gen_parking_1']);
    expect(planParking(input, { ...options, garageDensity: 0 }).counts.street).toBe(1);
    expect(planParking(input, { ...options, garages: false }).garages).toEqual([]);
    const only = planParking(input, { ...options, streetDensity: 0 });
    expect(only.garages).toHaveLength(1);
    expect(planParking(input, options).garages).toEqual(only.garages);
    const duplicate = planParking({ ...input, sites: [input.sites[0], { ...input.sites[0] }] }, options);
    expect(duplicate.garages).toHaveLength(1);
    expect(duplicate.lots).toEqual([]);
  });
});
