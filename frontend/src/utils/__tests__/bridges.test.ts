// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { bridgeFrame } from '../../cityGen/v2/crossings/styles';
import { bridgeKind, bridgePing, bridgeShot, findBridge, knownBridgesIn, mapBridges, raisedNote, type BridgeRow } from '../bridges';
import type { BridgeLook, OverpassPoint } from '../overpassHelpers';

/** A river from top to bottom, 20 wide, as the server sends it. */
const river = { id: 1, points: [{ x: -10, z: -100 }, { x: 10, z: -100 }, { x: 10, z: 100 }, { x: -10, z: 100 }], points_json: '' };
river.points_json = JSON.stringify(river.points);
const row = (id: number, points: OverpassPoint[], more: Partial<BridgeRow> = {}): BridgeRow =>
  ({ id, points: JSON.stringify(points), height: 5, width: 8, ramp_length: 12, pillar_spacing: 12, ...more });
const wet = (id: number, more: Partial<BridgeRow> = {}) => row(id, [{ x: -30, z: 4 }, { x: 30, z: 4 }], more);
const dry = (id: number, more: Partial<BridgeRow> = {}) => row(id, [{ x: 40, z: 0 }, { x: 90, z: 0 }], more);
const labels = (rows: BridgeRow[], water: unknown[] = [river]) => mapBridges(rows, water).map(b => b.label);

describe('which raised roads are bridges', () => {
  it('those over water, numbered in the order they were built, and not one over dry land', () => {
    const found = mapBridges([dry(3), wet(4), wet(9)], [river]);
    expect(found.map(b => [b.id, b.label])).toEqual([[4, 'BRIDGE 1'], [9, 'BRIDGE 2']]);
    expect(mapBridges([wet(4)], [])).toEqual([]);
  });

  it('says how many of each a new city has', () => {
    const over = { points: [{ x: -30, z: 4 }, { x: 30, z: 4 }] }, land = { points: [{ x: 40, z: 0 }, { x: 90, z: 0 }] };
    const note = (...paths: { points: typeof over.points; ramp_length?: number }[]) => raisedNote(paths, [river]);
    const high = { ...land, ramp_length: 0 }, low = { ...land, ramp_length: 60 };
    expect([note(high), note(high, over), note(low, high, high)]).toEqual([' / 1 HIGHWAY', ' / 1 BRIDGE / 1 HIGHWAY', ' / 2 HIGHWAYS / 1 OVERPASS']);
    expect([note(), note(over), note(land), note(land, over, over), note(land, over, land)]).toEqual(
      ['', ' / 1 BRIDGE', ' / 1 OVERPASS', ' / 2 BRIDGES / 1 OVERPASS', ' / 1 BRIDGE / 2 OVERPASSES']);
  });

  it('knows a highway that comes down by itself, over water too', () => {
    const own = (from: number, to: number) => ({ points: [{ x: from, z: 4, highway: true }, { x: to, z: 4 }], ramp_length: 60 });
    expect([raisedNote([own(20, 90)], [river]), raisedNote([own(-90, 90)], [river])]).toEqual([' / 1 HIGHWAY', ' / 1 BRIDGE / 1 HIGHWAY']);
  });

  it('counts a highway once, however many bridges it has', () => {
    const piece = (from: number, to: number) => ({ points: [{ x: from, z: 4 }, { x: to, z: 4 }], ramp_length: 0 });
    expect(raisedNote([piece(-90, -15), piece(-15, 15), piece(15, 90)], [river])).toBe(' / 1 BRIDGE / 1 HIGHWAY');
    expect(raisedNote([piece(-90, -15), piece(15, 90)], [river])).toBe(' / 2 HIGHWAYS');
  });

  it('leaves the ramps of a highway to it, over water too, and counts them apart', () => {
    const look = (lanes: number): BridgeLook => ({ style: 'plain', sky: 0, banks: [0, 60], walk: false, lanes });
    const ramp = (from: number, to: number) => ({ points: [{ x: from, z: 4, look: look(1) }, { x: to, z: 4 }], ramp_length: 76 }), high = { points: [{ x: -90, z: 4, look: look(4) }, { x: 90, z: 4 }], ramp_length: 0 };
    expect(labels([wet(1), row(2, ramp(-30, 30).points), wet(3)])).toEqual(['BRIDGE 1', 'BRIDGE 2']);
    expect(raisedNote([high, ramp(-30, 30), ramp(40, 90)], [river])).toBe(' / 1 BRIDGE / 1 HIGHWAY / 2 RAMPS');
    expect(raisedNote([{ ...high, points: [{ x: 20, z: 4, look: look(4) }, { x: 90, z: 4 }] }, ramp(40, 90)], [river])).toBe(' / 1 HIGHWAY / 1 RAMP');
  });

  it('one that bends counts by every stretch of it', () => {
    // From end to end in a straight line it never crosses the river.
    expect(labels([row(1, [{ x: 40, z: 50 }, { x: -40, z: 0 }, { x: 40, z: -50 }])])).toEqual(['BRIDGE 1']);
    expect(labels([row(1, [{ x: 40, z: 50 }, { x: 60, z: 0 }, { x: 40, z: -50 }])])).toEqual([]);
  });

  it('goes by its name once it has one, and the next keeps its number', () => {
    expect(labels([wet(1), wet(2, { name: 'Rustwater Span' }), wet(3)])).toEqual(['BRIDGE 1', 'Rustwater Span', 'BRIDGE 3']);
  });

  it.each([['a name', { name: 'Span' }], ['a description', { description: 'Old.' }], ['someone there', { npcs: 'A gang' }],
    ['a photo', { photo_url: '/a.png' }], ['a star', { isFavorite: 1 }], ['a danger mark', { isDanger: 1 }], ['a battle map', { battle_maps: 1 }]])('one with %s stays a bridge without its water', (_, more) => {
    expect(mapBridges([dry(1, more), dry(2, { battle_maps: 0 })], [])).toHaveLength(1);
  });

  it('is known once it is named or described, not by its photo or its marks', () => {
    const known = (more: Partial<BridgeRow>) => mapBridges([wet(1, more)], [river])[0].known;
    expect([{ name: 'Span' }, { description: 'Old.' }, { npcs: 'A gang' }].map(known)).toEqual([true, true, true]);
    expect([{}, { photo_url: '/a.png' }, { isFavorite: 1 }, { isDanger: 1 }, { battle_maps: 2 }, { description: '  ' }].map(known)).toEqual([false, false, false, false, false, false]);
  });

  it('leaves out a road that goes nowhere', () => {
    expect(labels([row(1, [{ x: 0, z: 0 }], { name: 'Stump' }), row(2, [], { name: 'Nothing' })])).toEqual([]);
  });
});

describe('where a bridge is', () => {
  it('is the room it takes on the map, and how long its road is', () => {
    const [b] = mapBridges([row(1, [{ x: -30, z: 10 }, { x: 0, z: 10 }, { x: 0, z: 50 }])], [river]);
    expect(b).toMatchObject({ length: 70, middle: { x: 0, z: 15 }, tall: 0, box: { x: -15, y: 0, z: 30, width: 38, height: 5, depth: 48 } });
  });

  it('is pinged on its road, at a size that is not its length, and framed from nearer than a building as wide', () => {
    const [b] = mapBridges([row(1, [{ x: -30, z: 10 }, { x: 0, z: 10 }, { x: 0, z: 50 }])], [river]);
    expect(bridgePing(b)).toEqual({ x: 0, y: 5, z: 15, size: 16 });
    expect(bridgeShot(b)).toEqual({ ...b.box, width: 17.5, depth: 17.5 });
    // Every place on it the same: still somewhere.
    expect(mapBridges([row(1, [{ x: 3, z: 3 }, { x: 3, z: 3 }], { name: 'Stub' })], [])[0]).toMatchObject({ length: 0, middle: { x: 3, z: 3 } });
  });

  it('has its towers in it', () => {
    const look: BridgeLook = { style: 'needle', sky: 60, banks: [4, 56], walk: true };
    const [b] = mapBridges([row(1, [{ x: -30, z: 0, eased: true, look }, { x: 30, z: 0 }])], [river]);
    const { tall } = bridgeFrame(look, 60, 8, 1.5);
    expect(tall).toBeGreaterThan(9);
    expect(b.tall).toBe(tall);
    expect(b.box.height).toBe(5 + tall);
    const [set] = mapBridges([row(1, [{ x: -30, z: 0, eased: true, look }, { x: 30, z: 0 }], { tower_height: 44 })], [river]);
    expect([set.tall, set.box.height]).toEqual([44, 49]);
  });
});

it('counts those a REGENERATE would take down that someone named or wrote about, by the place in their path the server goes by', () => {
  const found = mapBridges([wet(1, { name: 'Span' }), wet(2), wet(3, { description: 'Old.' }), dry(4, { npcs: 'A gang' }), wet(5, { isDanger: 1 })], [river]);
  // The middle of a straight one, wherever its ends are.
  expect(knownBridgesIn(found, x => x === 0)).toBe(2);
  expect(knownBridgesIn(found, () => true)).toBe(3);
  expect(knownBridgesIn(found, x => Math.abs(x) === 30)).toBe(0);
  // The middle one of the places a bent one goes by.
  const bent = mapBridges([row(6, [{ x: -30, z: 0 }, { x: 2, z: 9 }, { x: 30, z: 0 }], { name: 'Bend' })], [river]);
  expect(knownBridgesIn(bent, (x, z) => x === 2 && z === 9)).toBe(1);
});

it('counts none that someone drew where those stay', () => {
  const found = mapBridges([row(1, [{ x: -30, z: 4, hand: true }, { x: 30, z: 4 }], { name: 'Mine' }), wet(2, { name: 'Span' })], [river]);
  expect([knownBridgesIn(found, () => true), knownBridgesIn(found, () => true, true)]).toEqual([2, 1]);
});

describe('the one that is picked', () => {
  it('is found again as it is now, by its id and its path', () => {
    const [before] = mapBridges([wet(1)], [river]), after = mapBridges([wet(1, { name: 'Span' })], [river]);
    const picked = { id: before.id, points: before.row.points };
    expect(findBridge(after, picked)).toBe(after[0]);
    expect(findBridge(after, null)).toBeUndefined();
    // Two on the very same path.
    const twice = mapBridges([wet(2), wet(1)], [river]);
    expect(findBridge(twice, picked)).toBe(twice[1]);
    // Another map, whose bridge happens to have the same id.
    expect(findBridge(mapBridges([row(1, [{ x: -20, z: 9 }, { x: 25, z: 9 }])], [river]), picked)).toBeUndefined();
  });
});

it('says what kind of bridge it is', () => {
  const kind = (style: BridgeLook['style']) => bridgeKind(row(1, [{ x: 0, z: 0, look: { style, sky: 0, banks: [0, 9], walk: false } }, { x: 9, z: 0 }]));
  expect((['needle', 'gates', 'cable', 'arches', 'suspension', 'plain'] as const).map(kind)).toEqual(['NEEDLE TOWER', 'NEON GATES', 'CABLE TOWER', 'ARCHES', 'SUSPENSION', 'PLAIN']);
  expect(bridgeKind(wet(1))).toBe('BRIDGE');
  // As it is now, not as the generator made it.
  expect(bridgeKind(wet(1, { style: 'arches', stands: '{"sky":0,"banks":[20,40],"walk":true}' }))).toBe('ARCHES');
});
