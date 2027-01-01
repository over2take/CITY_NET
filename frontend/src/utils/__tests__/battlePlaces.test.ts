import { describe, expect, it } from 'vitest';
import type { ActiveUser, Location } from '../../types';
import { mapBridges, type BridgeRow } from '../bridges';
import { battleMapsUrl, battlePlace, battlePlaceOf, isFightingAt, mapScale, withBridgeNumber, withMapScale } from '../battlePlaces';

// Whose a battle map is (2026-12-24). Bridges and buildings are numbered apart, so bridge 4 and building 4 are told apart by the number their maps go by.

const row = (id: number, more: Partial<BridgeRow> = {}): BridgeRow => ({
  id, points: [{ x: 0, z: id * 20 }, { x: 60, z: id * 20 }], height: 4, width: 6, ramp_length: 9, pillar_spacing: 12, photo_url: '/a.png', ...more,
});
const bridges = mapBridges([row(3), row(4, { name: 'Mercy Crossing', map_scale_multiplier: '[2,10]' })], []);
const building = (id: number, more: object = {}) => ({ id, name: 'Tollhouse', description: 'Shut.', map_scale_multiplier: 3, ...more }) as unknown as Location;

describe('the number battle maps go by', () => {
  it("is a building's id, and below zero for a bridge, as on the server", async () => {
    const backend = await import('../../../../backend/bridges/battleMaps.js');
    for (const id of [1, 2, 4, 900]) {
      expect(battlePlaceOf(id)).toBe(backend.default.battlePlaceOf(id));
      // -1 is a token being cleared off a map.
      expect(battlePlaceOf(id)).toBeLessThan(-1);
    }
    expect([4, battlePlaceOf(4), battlePlaceOf(1)].map(battleMapsUrl)).toEqual(['/api/locations/4/battle_maps', '/api/overpasses/4/battle_maps', '/api/overpasses/1/battle_maps']);
  });
});

describe('the building or bridge a battle map belongs to', () => {
  it('is found by that number, never by the other kind with the same id', () => {
    expect(battlePlace(4, [building(4)], bridges)).toMatchObject({ label: 'Tollhouse', scales: 3, url: '/api/locations/4' });
    expect(battlePlace(battlePlaceOf(4), [building(4)], bridges)).toMatchObject({ label: 'Mercy Crossing', scales: '[2,10]', url: '/api/overpasses/4' });
    expect(battlePlace(battlePlaceOf(3), [], bridges)?.label).toBe('BRIDGE 1');
    expect(battlePlace(3, [building(4)], bridges)).toBeUndefined();
    expect(battlePlace(battlePlaceOf(9), [building(9)], bridges)).toBeUndefined();
    expect(battlePlace(4, [building(4, { name: null })], [])?.label).toBe('UNKNOWN');
  });

  it('is saved whole for a building, and by the one change for a bridge', () => {
    expect(battlePlace(4, [building(4)], bridges)!.change('[7]')).toEqual({ ...building(4), map_scale_multiplier: '[7]' });
    expect(battlePlace(battlePlaceOf(4), [building(4)], bridges)!.change('[7]')).toEqual({ map_scale_multiplier: '[7]' });
  });
});

describe('the scale of a floor', () => {
  it.each<[string, string | number | null | undefined, number, number]>([
    ['its own', '[2,10]', 1, 10], ["the first floor's, until it has one", '[2,10]', 2, 2], ["the first floor's, past an empty one", '[2,null,4]', 1, 2],
    ['5 where none has one', '[]', 0, 5], ['5 where only a higher one has', '[null,4]', 0, 5], ['the one number of an older place', 3, 2, 3], ['that number as text', '3.5', 0, 3.5],
    ['5 for a bridge that was never given one', null, 0, 5], ['5 when the place is gone', undefined, 1, 5], ['5 for what cannot be read', '[2,', 0, 5],
  ])('is %s', (_, scales, floor, feet) => {
    expect(mapScale(scales, floor)).toBe(feet);
  });

  it('is changed alone', () => {
    expect(withMapScale('[2,10]', 0, 4)).toBe('[4,10]');
    expect(withMapScale('[2]', 2, 4)).toBe('[2,null,4]');
    // An older place keeps its one number for its first floor.
    expect(withMapScale(3, 1, 4)).toBe('[3,4]');
    expect(withMapScale(null, 0, 4)).toBe('[4]');
    expect(withMapScale('[2]', 0, NaN)).toBe('[5]');
  });
});

describe('a place someone is fighting at', () => {
  it('is the one whose map they are on', () => {
    const on = (currentBattleMapId?: number | null) => ({ userName: 'Vex', currentBattleMapId }) as ActiveUser;
    expect(isFightingAt([on(null), on(battlePlaceOf(4))], battlePlaceOf(4))).toBe(true);
    expect(isFightingAt([on(battlePlaceOf(4))], 4)).toBe(false);
    expect(isFightingAt([on(4)], 4)).toBe(true);
    expect([isFightingAt([on(), on(null)], 4), isFightingAt([], 4), isFightingAt(undefined, 4)]).toEqual([false, false, false]);
  });
});

describe('what a fight on a bridge is called', () => {
  it('is the number the map gives one that nobody named', () => {
    expect(withBridgeNumber('BRIDGE — LOBBY', `${battlePlaceOf(3)}:0`, bridges)).toBe('BRIDGE 1 — LOBBY');
    expect(withBridgeNumber('BRIDGE', `building:${battlePlaceOf(3)}`, bridges)).toBe('BRIDGE 1');
    // One with a name, a building of that number, a bridge that's gone, and the city keep theirs.
    expect(withBridgeNumber('BRIDGE OF SIGHS — LOBBY', `${battlePlaceOf(4)}:0`, bridges)).toBe('BRIDGE OF SIGHS — LOBBY');
    expect(withBridgeNumber('BRIDGE BAR — LOBBY', '3:0', bridges)).toBe('BRIDGE BAR — LOBBY');
    expect(withBridgeNumber('BRIDGE — LOBBY', `${battlePlaceOf(9)}:0`, bridges)).toBe('BRIDGE — LOBBY');
    expect(withBridgeNumber('CITY MAP', 'city:0', bridges)).toBe('CITY MAP');
  });
});
