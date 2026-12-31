import { describe, it, expect } from 'vitest';
import { areaNote, CITY_SETTING_HELP, cityPages, DEFAULT_LAYOUT, DEFAULT_NEIGHBORHOODS, LAYOUT_GROUPS, makesNeighborhoods, NEIGHBORHOODS, neighborhoodsNote, RAMP_SAYS, rampsNote, settingNotes } from '../cityMenu';
import { rampPicture } from '../rampPicture';
import { SHAPES } from '../rampShapes';
import { resolveDetails } from '../../cityGen/v2/details/detailSettings';
import { LAYOUTS } from '../../cityGen/layouts';
import { alleyDefaults } from '../../cityGen/v2/blocks/alleyDetails';
import type { CityDetails } from '../../cityGen/types';

const active = (details: CityDetails) => resolveDetails({ layout: 'METROPOLIS', sectionType: 'MIXED', excludeRoads: false, ...details });

describe('the pages', () => {
  it('has BLOCKS only for the layout it does something on', () => {
    expect(cityPages('METROPOLIS')).toEqual(['PLAN', 'STREETS', 'BLOCKS', 'RESULT']);
    for (const { value } of LAYOUT_GROUPS[1].options) expect(cityPages(value)).toEqual(['PLAN', 'STREETS', 'RESULT']);
  });

  it('lists every layout there is, once, the default first', () => {
    const listed = LAYOUT_GROUPS.flatMap(group => group.options.map(o => o.value));
    expect(listed[0]).toBe(DEFAULT_LAYOUT);
    expect([...listed].sort()).toEqual([...new Set([...Object.keys(LAYOUTS), 'METROPOLIS'])].sort());
  });

  it('explains every setting in a sentence', () => {
    for (const [name, words] of Object.entries(CITY_SETTING_HELP)) expect(words, name).toMatch(/^[A-Z].*\.$/s);
  });
});

describe('the shapes of the ramps', () => {
  it('are named in one line, in their own order', () => {
    expect(rampsNote(SHAPES)).toBe('RAMPS: ALL 5 SHAPES');
    expect(rampsNote(['CLOVERLEAF', 'DIAMOND'])).toBe('RAMPS: DIAMOND · CLOVERLEAF');
    expect(rampsNote([])).toBe('NO RAMPS TICKED: THE HIGHWAY GETS NONE');
  });

  it('have a picture with as many ramps as their words say, inside its frame', () => {
    const words = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'];
    for (const shape of SHAPES) {
      const { ends, ramps } = rampPicture(shape), says = RAMP_SAYS[shape];
      expect(ramps).toHaveLength(words.indexOf(says.split(' ')[0]));
      expect(ends).toBe(says.includes('ends'));
      const points = ramps.flatMap(r => r.split(' ').map(p => p.split(',').map(Number)));
      expect(points.length).toBeGreaterThan(20);
      expect(Math.max(...points.map(([, z]) => z))).toBeLessThan(ends ? 106 : 88);
      expect(Math.min(...points.map(([, z]) => z))).toBeGreaterThan(ends ? -70 : -88);
      expect(rampPicture(shape)).toBe(rampPicture(shape));
    }
  });
});

describe('the line under a setting', () => {
  it('counts the details of the alleys, and says when there are none', () => {
    expect(settingNotes.ALLEYS({})).toBe('4 OF 5 DETAILS · 65%');
    expect(settingNotes.ALLEYS({ alleyDetails: { ...alleyDefaults, vehicles: true, density: 20 } })).toBe('5 OF 5 DETAILS · 20%');
    expect(settingNotes.ALLEYS({ alleyDetails: { ...alleyDefaults, density: 0 } })).toBe('PLAIN, NO DETAILS');
    expect(settingNotes.ALLEYS({ alleyDetails: { density: 50, markings: false, utility: false, bins: false, loading: false, vehicles: false } })).toBe('PLAIN, NO DETAILS');
  });

  it('names only the parking that will be made', () => {
    const on = { parkingEnabled: true };
    expect(settingNotes.PARKING(active(on))).toBe('STREET 80% · ALLEYS · GARAGES 25%');
    expect(settingNotes.PARKING(active({ ...on, alleysEnabled: false, garageDensity: 0 }))).toBe('STREET 80%');
    expect(settingNotes.PARKING(active({ ...on, surfaceParkingDensity: 0, alleyBays: false, openCourts: true, garageDensity: 0 }))).toBe('GARAGE COURT');
    expect(settingNotes.PARKING(active({ ...on, streetLots: false, alleyBays: false, parkingGarages: false }))).toBe('NOTHING PICKED: NO PARKING IS MADE');
    // A preset with no garages that stand alone.
    expect(settingNotes.PARKING(resolveDetails({ layout: 'METROPOLIS', sectionType: 'MIXED', excludeRoads: false, ...on }, { streetDensity: 50, garageDensity: 25 }))).toBe('STREET 50% · ALLEYS');
  });

  it('names the courts and campuses, and says when none are picked', () => {
    expect(settingNotes.OPEN_COURTS(active({ openCourts: true, parkingEnabled: true }))).toBe('MARKET · GARDEN · GARAGE');
    expect(settingNotes.OPEN_COURTS(active({ openCourts: true, courtKinds: { market: false, garden: false } }))).toBe('NOTHING PICKED: NO COURTS ARE MADE');
    expect(settingNotes.CAMPUSES(active({ campusLayouts: true, campusKinds: { union: false } }))).toBe('TWIN RIVERS · CASCADE WORKS');
    expect(settingNotes.CAMPUSES(active({ campusLayouts: true, campusKinds: { twin: false, union: false, cascade: false } }))).toBe('NOTHING PICKED: NONE ARE MADE');
  });
});

it('makes neighborhoods where there is room for two, and says how much that takes where there is not', () => {
  const area = (w: number, d: number) => [{ x: 0, z: 0 }, { x: w, z: 0 }, { x: w, z: d }, { x: 0, z: d }];
  expect(NEIGHBORHOODS).toContain(DEFAULT_NEIGHBORHOODS);
  expect(DEFAULT_NEIGHBORHOODS).toBe('normal');
  for (const [amount, side] of [['few', 430], ['normal', 280], ['many', 230]] as const) {
    expect(makesNeighborhoods(amount, area(side, side))).toBe(true);
    expect(neighborhoodsNote(amount, area(side, side))).toBeUndefined();
    expect(makesNeighborhoods(amount, area(side - 10, side - 10))).toBe(false);
    expect(neighborhoodsNote(amount, area(side - 10, side - 10))).toBe(`THIS AREA IS TOO SMALL, SO IT IS MADE AS WITH OFF. NEEDS ABOUT ${side} × ${side}`);
    // Long and narrow is no room either.
    expect(makesNeighborhoods(amount, area(139, 2000))).toBe(false);
    expect(makesNeighborhoods(amount, area(2000, 139))).toBe(false);
    expect(makesNeighborhoods(amount, area(2000, 141))).toBe(true);
    // None picked yet.
    expect(makesNeighborhoods(amount, null)).toBe(true);
    expect(neighborhoodsNote(amount, null)).toBeUndefined();
  }
  expect(makesNeighborhoods('off', area(900, 900))).toBe(false);
  expect(makesNeighborhoods('off', null)).toBe(false);
  expect(neighborhoodsNote('off', area(10, 10))).toBeUndefined();
});

it('says how big the area is, whichever way it was dragged, or that there is none', () => {
  const bounds = { min: { x: 100, z: -20.4 }, max: { x: -100.3, z: 160 } };
  expect(areaNote('rect', bounds, 0)).toBe('200 × 180');
  expect(areaNote('rect', null, 9)).toBe('NO AREA');
  expect(areaNote('draw', bounds, 2)).toBe('NO AREA');
  expect(areaNote('draw', null, 3)).toBe('DRAWN AREA');
});
