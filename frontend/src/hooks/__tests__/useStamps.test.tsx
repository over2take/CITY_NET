import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { drawnOverpass } from '../../utils/drawnOverpass';
import type { OverpassRow } from '../../utils/overpassHelpers';
import type { ShapeRoad } from '../../utils/rampShapes';
import { useRampShapes, type RampShapes } from '../useRampShapes';
import { useStamps } from '../useStamps';

/** A shape of ramps that brings its own roads, in DRAW_ROADS from picking it up to GENERATE. */

type Map = { roads: ShapeRoad[]; overpasses: OverpassRow[]; buildings: []; water: [] };
const bare: Map = { roads: [], overpasses: [], buildings: [], water: [] }, HERE = { x: 40, z: -30 }, THERE = { x: 400, z: 100 };
const open = (map: Map = bare, on = true, sizes = { height: 8, width: 9, ramp: 50 }) => {
  const first = { on, map, sizes }, { result, rerender } = renderHook(({ on, map, sizes }: typeof first) => { const stamps = useStamps(on, map, sizes); return { ...useRampShapes(on, { ...map, stamps }), made: stamps.made, whole: stamps.whole, trying: stamps.trying }; }, { initialProps: first });
  return { now: () => result.current, set: (more: Partial<typeof first>) => rerender({ ...first, ...more }), go: (f: (s: RampShapes) => void) => act(() => f(result.current)) };
};
type Open = ReturnType<typeof open>;
const put = (o: Open, shape: Parameters<RampShapes['choose']>[0], at = HERE) => { o.go(s => s.choose(shape)); o.go(s => s.place(at)); };
/** The map once what was put down is saved. */
const built = (o: Open): Map => {
  const { shaped, made } = o.now();
  return { ...bare, roads: shaped!.roads.map((r, i) => ({ ...r, id: 50 + i })), overpasses: [...made!.rows, ...shaped!.rows].map((r, i) => ({ ...r, id: 10 + i })) as OverpassRow[] };
};
const counts = ({ now }: Open) => [now().made?.rows.length, now().shaped?.rows.length, now().shaped?.goneRamps.length, now().shaped?.goneRoads.length];

describe('on empty ground', () => {
  it('is tried where the pointer rests, and stays where it is clicked, picked', () => {
    const o = open(), { now, go } = o;
    expect([now().rings, now().ghost]).toEqual([[], null]);
    go(s => s.choose('DIAMOND'));
    expect([now().held!.shape, now().ghost!.length, now().shaped, now().changed]).toEqual(['DIAMOND', 6, null, false]);
    go(s => s.aim(HERE));
    // No ring for what the pointer carries: it would hold on to itself.
    expect([counts(o), now().rings, now().changed]).toEqual([[1, 4, 0, 0], [], false]);
    go(s => s.aim(null));
    expect(now().shaped).toBeNull();
    go(s => s.place(HERE));
    expect([now().held, counts(o), now().changed, now().put]).toEqual([null, [1, 4, 0, 0], true, 1]);
    expect(now().rings.map(r => [r.key, r.wants, r.stands])).toEqual([['40.0,-30.0', 'DIAMOND', 'NONE']]);
    expect([now().picked!.key, now().shaped!.at['40.0,-30.0'].shape, now().shaped!.problem]).toEqual(['40.0,-30.0', 'DIAMOND', null]);
  });

  it('is not there while something else is done, and AUTO only goes on a ring', () => {
    const o = open();
    put(o, 'DIAMOND');
    o.set({ on: false });
    expect([o.now().shaped, o.now().made, o.now().rings]).toEqual([null, null, []]);
    const auto = open();
    put(auto, 'AUTO');
    auto.go(s => s.aim(HERE));
    expect([auto.now().ghost, auto.now().shaped, auto.now().trying, auto.now().held!.shape]).toEqual([null, null, null, 'AUTO']);
  });

  it('is not where the pointer was before, when it is picked up again', () => {
    const { now, go } = open();
    go(s => s.choose('DIAMOND'));
    go(s => s.aim(HERE));
    go(s => s.letGo());
    go(s => s.choose('DIAMOND'));
    expect(now().trying).toBeNull();
    go(s => s.aim(HERE));
    go(s => s.place(THERE));
    go(s => s.move());
    expect([now().held!.shape, now().trying, now().made]).toEqual(['DIAMOND', null, null]);
  });

  it('counts a street that both its own and its ramps are in the way of once', () => {
    const along: ShapeRoad = { id: 1, x1: HERE.x + 1.5, z1: HERE.z - 400, x2: HERE.x + 11.5, z2: HERE.z + 400, width: 6 }, o = open({ ...bare, roads: [along] });
    put(o, 'CLOVERLEAF');
    const { made, shaped } = o.now(), twice = made!.roads.filter(r => !shaped!.roads.includes(r));
    expect([made!.cut, twice.length > 0, shaped!.cut, shaped!.goneRoads]).toEqual([1, true, 1, [along]]);
  });

  it('turns while it is held and once it stands, all the way around', () => {
    const o = open(), { now, go } = o, way = () => now().made!.rows[0].points[0].piece!.turn;
    go(s => s.choose('DIAMOND'));
    go(s => s.turn(-15));
    expect(now().held!.turn).toBe(345);
    go(s => s.place(HERE));
    expect(way()).toBe(345);
    go(s => s.turn(30));
    expect([way(), now().picked!.entry!.put!.turn, now().put]).toEqual([15, 15, 1]);
  });

  it('follows the sliders until it is built', () => {
    const o = open();
    put(o, 'DIAMOND');
    o.set({ sizes: { height: 12, width: 6, ramp: 50 } });
    expect(o.now().made!.rows[0]).toMatchObject({ height: 12, width: 6 });
  });

  it('is another shape, over a street or a highway, and back', () => {
    const o = open(), { now, go } = o;
    put(o, 'DIAMOND');
    go(s => s.choose('CLOVERLEAF'));
    expect([counts(o), now().put]).toEqual([[1, 8, 0, 0], 1]);
    go(s => s.cross('highway'));
    expect([counts(o), now().rings[0].kind]).toEqual([[2, 8, 0, 0], 'highway']);
    // Only that one can pass over a highway.
    go(s => s.choose('TRUMPET'));
    expect([counts(o), now().picked!.entry!.put!.low]).toEqual([[1, 4, 0, 0], 'street']);
    go(s => s.letGo());
    go(s => s.choose('CLOVERLEAF'));
    go(s => s.cross('highway'));
    expect([now().held!.low, now().ghost!.length]).toEqual(['highway', 10]);
    go(s => s.choose('DIAMOND'));
    expect(now().held!.low).toBe('street');
  });

  it('is moved, let go of back where it was, and taken away', () => {
    const o = open(), { now, go } = o;
    put(o, 'TWO LOOPS');
    go(s => s.turn(30));
    go(s => s.move());
    expect([now().held, now().rings, now().shaped, now().picked]).toMatchObject([{ shape: 'TWO LOOPS', turn: 30 }, [], null, null]);
    go(s => s.letGo());
    expect(now().rings.map(r => r.key)).toEqual(['40.0,-30.0']);
    go(s => s.press('40.0,-30.0'));
    go(s => s.move());
    go(s => s.place(THERE));
    expect([now().rings.map(r => r.key), now().put, now().picked!.entry!.put!.turn]).toEqual([['400.0,100.0'], 1, 30]);
    go(s => s.remove());
    expect([now().shaped, now().rings, now().changed]).toEqual([null, [], false]);
  });

  it('can be picked where it does not fit, too', () => {
    const o = open(bare, true, { height: 3, width: 9, ramp: 50 }), { now, go } = o;
    put(o, 'DIAMOND');
    expect([now().shaped!.problem, now().picked!.wants, now().rings.length]).toEqual(['SET HEIGHT TO 4.8 OR MORE FOR A STREET TO PASS UNDER IT.', 'DIAMOND', 1]);
    go(s => s.remove());
    expect(now().rings).toEqual([]);
  });

  it('is one of several, the last of which is taken back first', () => {
    const o = open(), { now, go } = o;
    put(o, 'DIAMOND');
    // A shape for the one that is picked would change that.
    go(s => s.letGo());
    put(o, 'CLOVERLEAF', THERE);
    expect([counts(o), now().put]).toEqual([[2, 12, 0, 0], 2]);
    // Held over one that brought its own roads, a click does nothing to that.
    go(s => s.letGo());
    go(s => s.choose('TWO LOOPS'));
    go(s => s.press('40.0,-30.0'));
    expect(now().held!.shape).toBe('TWO LOOPS');
    go(s => s.takeBack());
    go(s => s.letGo());
    expect([now().rings.map(r => r.wants), now().put]).toEqual([['DIAMOND'], 1]);
    go(s => s.clear());
    expect([now().rings, now().shaped, now().changed]).toEqual([[], null, false]);
  });

  it('takes nothing from a highway that is drawn on from it', () => {
    const o = open(), { now } = o;
    put(o, 'DIAMOND');
    const [row] = now().made!.rows;
    expect(row.id).toBeLessThan(-99);
    const drawn = { ...drawnOverpass([{ x: -400, z: -30 }, { x: 160, z: -30 }], { height: 8, width: 9, ramp: 50, kind: 'HIGHWAY' }, { roads: [], overpasses: [] }, [true, true])!, id: row.id } as OverpassRow;
    const longer = renderHook(() => { const stamps = useStamps(true, bare, { height: 8, width: 9, ramp: 50 }); return useRampShapes(true, { ...bare, drawn: [drawn], gone: [row.id], stamps }); });
    act(() => longer.result.current.choose('DIAMOND'));
    act(() => longer.result.current.place(HERE));
    expect(longer.result.current.shaped).toMatchObject({ problem: null, rows: { length: 4 } });
  });
});

describe('one that is built', () => {
  const first = open();
  put(first, 'DIAMOND');
  const map = built(first), ids = map.overpasses.map(r => r.id);

  it('is one thing: REMOVE takes its roads as well', () => {
    const o = open(map), { now, go } = o;
    expect([now().rings.map(r => [r.key, r.stands, !!r.whole]), now().changed, now().shaped]).toEqual([[['40.0,-30.0', 'DIAMOND', true]], false, null]);
    go(s => s.press('40.0,-30.0'));
    go(s => s.remove());
    expect(now().whole).toEqual([]);
    expect([now().made!.gone, now().shaped!.goneRamps, now().shaped!.goneRoads, now().rings, now().changed, now().shaped!.cut]).toEqual([[ids[0]], ids.slice(1), map.roads, [], true, 0]);
    go(s => s.takeBack());
    expect([now().rings.map(r => r.stands), now().whole.length]).toEqual([['DIAMOND'], 1]);
  });

  it('moves as it is, whatever the sliders say now, and stays where it is until it is put down', () => {
    const o = open(map, true, { height: 15, width: 5, ramp: 50 }), { now, go } = o;
    go(s => s.press('40.0,-30.0'));
    go(s => s.move());
    expect([now().shaped!.goneRamps.length, now().rings, now().changed]).toEqual([4, [], false]);
    go(s => s.letGo());
    expect([now().shaped, now().rings.length]).toEqual([null, 1]);
    go(s => s.press('40.0,-30.0'));
    go(s => s.move());
    go(s => s.aim(THERE));
    expect(counts(o)).toEqual([1, 4, 4, map.roads.length]);
    go(s => s.place(THERE));
    expect([now().made!.rows.map(r => [r.id, r.height, r.width]), now().rings.map(r => r.key), now().put]).toEqual([[[ids[0], 8, 9]], ['400.0,100.0'], 1]);
  });

  it('is turned and changed where it stands', () => {
    const o = open(map), { now, go } = o;
    go(s => s.press('40.0,-30.0'));
    go(s => s.turn(45));
    expect([now().made!.rows[0].id, now().made!.rows[0].points[0].piece!.turn, counts(o)]).toEqual([ids[0], 45, [1, 4, 4, map.roads.length]]);
    go(s => s.choose('CLOVERLEAF'));
    expect([counts(o), now().put, now().shaped!.problem]).toEqual([[1, 8, 4, map.roads.length], 1, null]);
  });

  it('gives its ramps to a crossing, and its roads go', () => {
    const highway = { ...drawnOverpass([{ x: -300, z: 500 }, { x: 300, z: 500 }], { height: 8, width: 9, ramp: 50, kind: 'HIGHWAY' }, { roads: [], overpasses: [] })!, id: 90 } as OverpassRow, across: ShapeRoad = { id: 90, x1: 0, z1: 300, x2: 0, z2: 700, width: 6, joined: 1 };
    const o = open({ ...map, roads: [...map.roads, across], overpasses: [...map.overpasses, highway] }), { now, go } = o;
    go(s => s.press('40.0,-30.0'));
    go(s => s.move());
    go(s => s.press('0.0,500.0'));
    expect([now().made!.gone, now().shaped!.goneRoads.length, now().shaped!.at['0.0,500.0'].shape, now().rings.map(r => r.key)]).toEqual([[ids[0]], map.roads.length, 'DIAMOND', ['0.0,500.0']]);
    // And the ramps of a crossing can go on roads of their own.
    const from = open({ ...bare, roads: [across], overpasses: [highway] });
    from.go(s => s.press('0.0,500.0'));
    from.go(s => s.choose('DIAMOND'));
    from.go(s => s.move());
    from.go(s => s.place(HERE));
    expect([counts(from), from.now().rings.map(r => r.wants)]).toEqual([[1, 4, 0, 0], ['NONE', 'DIAMOND']]);
  });
});
