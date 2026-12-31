import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { drawnOverpass } from '../../utils/drawnOverpass';
import type { OverpassRow } from '../../utils/overpassHelpers';
import { shapeUp, type ShapeRoad } from '../../utils/rampShapes';
import { ringName } from '../../utils/ringName';
import { useRampShapes } from '../useRampShapes';
import { useStamps } from '../useStamps';

/** The ramp shapes in DRAW_ROADS, from the first click on a ring up to GENERATE. */

const line = (a: number[], b: number[]) => Array.from({ length: 21 }, (_, i) => ({ x: a[0] + (b[0] - a[0]) * i / 20, z: a[1] + (b[1] - a[1]) * i / 20 }));
const highway = { ...drawnOverpass(line([-300, 0], [560, 0]), { height: 8, width: 9, ramp: 50, kind: 'HIGHWAY' }, { roads: [], overpasses: [] })!, id: 1 } as OverpassRow;
const across: ShapeRoad = { id: 1, x1: 0, z1: 220, x2: 0, z2: -220, width: 6, joined: 1 }, second = { ...across, id: 2, x1: 300, x2: 300 }, ends = { ...across, id: 3, x1: 300, x2: 300, z2: 9 };
const A = '0.0,0.0', B = '300.0,0.0';
const map = { roads: [across, second], overpasses: [highway], buildings: [], water: [] };
const sizes = { height: 8, width: 9, ramp: 50 };
/** Both halves, as the page has them. */
const useShapes = (on: boolean, map: Omit<Parameters<typeof useRampShapes>[1], 'stamps'>) => { const stamps = useStamps(on, map, sizes); return { ...useRampShapes(on, { ...map, stamps }), stamps }; };
const open = (more: Partial<Parameters<typeof useShapes>[1]> = {}, on = true) => {
  const first = { on, ...map, ...more }, { result, rerender } = renderHook(({ on, ...rest }: typeof first) => useShapes(on, rest), { initialProps: first });
  return { now: () => result.current, set: (next: Partial<typeof first>) => rerender({ ...first, ...next }), go: (f: (s: typeof result.current) => void) => act(() => f(result.current)) };
};
/** The map with a shape saved on it. */
const withShape = (shape: 'DIAMOND' | 'CLOVERLEAF') => { const made = shapeUp(map, { [A]: shape }); return { roads: [...map.roads, ...made.roads.map((r, i) => ({ ...r, id: 90 + i }))], overpasses: [highway, ...made.rows.map((r, i) => ({ ...r, id: 50 + i, points: JSON.stringify(r.points) }))] }; };

describe('the rings', () => {
  it('are there while an overpass is drawn, NONE on each, and nothing changes', () => {
    const { now, set } = open();
    expect(now().rings.map(r => [r.key, r.kind, r.stands, r.wants, +r.at.y.toFixed(2)])).toEqual([[A, 'street', 'NONE', 'NONE', 8.25], [B, 'street', 'NONE', 'NONE', 8.25]]);
    expect([now().shaped, now().picked, now().held, now().changed]).toEqual([null, null, null, false]);
    set({ on: false });
    expect(now().rings).toEqual([]);
  });

  it('are at a highway that is being drawn too', () => {
    const { now } = open({ overpasses: [], drawn: [{ ...highway, id: -1 }] });
    expect(now().rings.map(r => r.key)).toEqual([A, B]);
  });

  it('say what stands there, and one is there for a shape whose highway is gone, that can only go', () => {
    const { roads, overpasses } = withShape('DIAMOND');
    expect(open({ roads, overpasses }).now().rings.map(r => [r.key, r.stands])).toEqual([[A, 'DIAMOND'], [B, 'NONE']]);
    const { now, go } = open({ roads, overpasses: overpasses.slice(1) });
    expect(now().rings.map(r => [r.key, r.kind, r.stands, r.shapes])).toEqual([[A, 'gone', 'DIAMOND', []]]);
    go(s => s.press(A));
    go(s => s.choose('NONE'));
    expect([now().shaped!.goneRamps.length, now().shaped!.goneRoads.length, now().changed]).toEqual([4, 4, true]);
  });

  it('have names', () => {
    const { now, go } = open();
    go(s => s.press(A));
    go(s => s.choose('AUTO'));
    expect(now().rings.map((r, i) => ringName(r, i, now().shaped))).toEqual(['CROSSING 1: CLOVERLEAF', 'CROSSING 2: NO RAMPS']);
  });
});

describe('a ring first, then a shape', () => {
  it('shows it there, and picking what was there is no change', () => {
    const { now, go } = open();
    go(s => s.press(A));
    expect(now().picked!.key).toBe(A);
    go(s => s.choose('DIAMOND'));
    expect([now().shaped!.rows.length, now().picked!.wants, now().changed]).toEqual([4, 'DIAMOND', true]);
    go(s => s.choose('NONE'));
    expect([now().shaped, now().changed]).toEqual([null, false]);
    go(s => s.press(A));
    expect(now().picked).toBeNull();
  });
});

describe('a shape first, then where it goes', () => {
  it('shows it at the nearest ring, and a click leaves it there', () => {
    const { now, go } = open();
    go(s => s.choose('CLOVERLEAF'));
    expect([now().held!.shape, now().shaped]).toEqual(['CLOVERLEAF', null]);
    go(s => s.hover(B));
    expect([now().shaped!.at[B].shape, now().changed]).toEqual(['CLOVERLEAF', false]);
    go(s => s.hover(null));
    expect(now().shaped).toBeNull();
    go(s => s.press(B));
    expect([now().held, now().picked!.key, now().shaped!.at[B].shape, now().changed]).toEqual([null, B, 'CLOVERLEAF', true]);
  });

  it('is let go by a second click on it, and by letGo, and NONE is nothing to hold', () => {
    const { now, go } = open();
    go(s => s.choose('DIAMOND'));
    go(s => s.choose('DIAMOND'));
    expect(now().held).toBeNull();
    go(s => s.choose('DIAMOND'));
    go(s => s.hover(A));
    go(s => s.letGo());
    expect([now().held, now().shaped]).toEqual([null, null]);
    go(s => s.choose('NONE'));
    expect(now().held).toBeNull();
  });

  it('stays held where it cannot stand, and says why', () => {
    const { now, go } = open({ roads: [across, ends] });
    go(s => s.choose('CLOVERLEAF'));
    go(s => s.press(B));
    expect([now().held!.shape, now().picked, now().changed, now().shaped!.problem]).toEqual(['CLOVERLEAF', null, false, 'CLOVERLEAF IS FOR TWO ROADS THAT BOTH GO ON. HERE IT CAN BE TRUMPET OR NEAR SIDE.']);
    go(s => s.press(A));
    expect([now().held, now().shaped!.problem]).toEqual([null, null]);
  });
});

describe('with one crossing on the map', () => {
  it('a shape shows there as soon as it is picked, unless it cannot stand there, and AUTO goes there', () => {
    const { now, go } = open({ roads: [across] });
    go(s => s.choose('NEAR SIDE'));
    expect([now().held!.shape, now().shaped]).toEqual(['NEAR SIDE', null]);
    go(s => s.choose('DIAMOND'));
    expect([now().held!.shape, now().picked, now().shaped!.at[A].shape, now().changed]).toEqual(['DIAMOND', null, 'DIAMOND', false]);
    // One that has a shape keeps it.
    const has = open({ roads: [across] });
    has.go(s => s.press(A));
    has.go(s => s.choose('DIAMOND'));
    has.go(s => s.letGo());
    has.go(s => s.choose('CLOVERLEAF'));
    expect([has.now().held!.shape, has.now().shaped!.at[A].shape]).toEqual(['CLOVERLEAF', 'DIAMOND']);
    // Not over it any more.
    go(s => s.hover(null));
    expect(now().shaped).toBeNull();
    go(s => s.choose('AUTO'));
    expect([now().held, now().picked!.key, now().shaped!.at[A].shape, now().changed]).toEqual([null, A, 'CLOVERLEAF', true]);
  });
});

it('says how much longer the highway being drawn has to be, or the one that is picked', () => {
  const small = { ...drawnOverpass(line([-90, 0], [90, 0]), { height: 8, width: 9, ramp: 50, kind: 'HIGHWAY' }, { roads: [], overpasses: [] })! } as OverpassRow;
  expect(open({ roads: [across], overpasses: [], drawn: [{ ...small, id: -1 }] }).now().short).toMatch(/ MORE AT EACH END$/);
  const { now, go } = open({ roads: [across], overpasses: [{ ...small, id: 1 }] });
  expect(now().short).toBeNull();
  go(s => s.press(A));
  expect(now().short).toMatch(/ MORE AT EACH END$/);
  expect(open().now().short).toBeNull();
});

it('says when the highway being drawn crosses a street only where it is still low', () => {
  const drawn = (from: number, to: number) => [{ ...drawnOverpass(line([from, 0], [to, 0]), { height: 8, width: 9, ramp: 50, kind: 'HIGHWAY' }, { roads: [], overpasses: [] })!, id: -1 } as OverpassRow];
  const at = (from: number, to: number, roads = [across]) => { const { rings, climbing } = open({ roads, overpasses: [], drawn: drawn(from, to) }).now(); return [rings.length, climbing]; };
  expect([at(-20, 60), at(-10, 300), at(-300, 300), at(20, 300), at(-20, 60, [])]).toEqual([[0, true], [0, true], [1, false], [0, false], [0, false]]);
  expect(open({ roads: [across], overpasses: [], drawn: drawn(-20, 60) }, false).now().climbing).toBe(false);
});

describe('MOVE', () => {
  it('takes a shape from one crossing to another as one thing', () => {
    const { now, go } = open(withShape('CLOVERLEAF'));
    go(s => s.press(A));
    go(s => s.move());
    expect([now().held!.shape, now().picked]).toEqual(['CLOVERLEAF', null]);
    go(s => s.hover(B));
    expect(now().shaped).toMatchObject({ at: { [A]: { shape: 'NONE' }, [B]: { shape: 'CLOVERLEAF' } } });
    go(s => s.press(B));
    expect([now().shaped!.goneRamps.length, now().shaped!.rows.length, now().picked!.key]).toEqual([8, 8, B]);
  });

  it('back to where it was is no change, and one that is not built yet moves too', () => {
    const { now, go } = open(withShape('CLOVERLEAF'));
    go(s => s.press(A));
    go(s => s.move());
    go(s => s.press(A));
    expect([now().shaped, now().changed]).toEqual([null, false]);
    const other = open();
    other.go(s => s.move());
    other.go(s => s.press(A));
    other.go(s => s.move());
    expect(other.now().held).toBeNull();
    other.go(s => s.choose('AUTO'));
    other.go(s => s.move());
    expect(other.now().held!.shape).toBe('CLOVERLEAF');
    other.go(s => s.press(B));
    expect(Object.entries(other.now().shaped!.at).map(([k, v]) => [k, v.shape])).toEqual([[B, 'CLOVERLEAF']]);
  });
});

it('CLEAR_ALL_DRAWINGS lets go of all of it', () => {
  const { now, go } = open();
  go(s => s.press(A));
  go(s => s.choose('DIAMOND'));
  go(s => s.clear());
  expect([now().shaped, now().picked, now().held, now().changed]).toEqual([null, null, null, false]);
});
