import { describe, expect, it } from 'vitest';
import { drawnOverpass, drawnOverpasses } from '../drawnOverpass';
import { gap, tightest, type Spot } from '../drawnRamps';
import { openEnds } from '../openEnds';
import { parseOverpassPoints, raisedPath, type OverpassRow } from '../overpassHelpers';
import { shapeCrossings, shapeUp, type Building, type Shape, type ShapeRoad } from '../rampShapes';
import { outline, stampUp, streetDots, wholes, withDrawn, type Entry, type Low, type Sizes, type Stamp } from '../freeShapes';

/** A shape of ramps put down where nothing crosses yet, with a highway and a street of its own. */

const sizes: Sizes = { height: 8, width: 9, ramp: 50 }, bare = { roads: [] as ShapeRoad[], overpasses: [] as OverpassRow[] };
const stamp = (shape: Shape, more: Partial<Stamp> = {}): Stamp => ({ shape, at: { x: 40, z: -30 }, turn: 0, low: 'street', ...more });
const put = (...stamps: Stamp[]): Entry[] => stamps.map((s, i) => ({ id: i + 1, put: s }));
const line = (a: number[], b: number[]) => Array.from({ length: 21 }, (_, i) => ({ x: a[0] + (b[0] - a[0]) * i / 20, z: a[1] + (b[1] - a[1]) * i / 20 }));
const highway = (a: number[], b: number[], id: number, more: Partial<Sizes> = {}, up = [true, true]) => ({ ...drawnOverpass(line(a, b), { ...sizes, ...more, kind: 'HIGHWAY' }, bare, up)!, id }) as OverpassRow;
/** The ramps of all of them, as the page asks for them. */
const ramps = (entries: Entry[], made: ReturnType<typeof stampUp>) => {
  const map = { roads: made.roadsNow, overpasses: made.overpassesNow }, all = shapeCrossings(map);
  return shapeUp(map, Object.fromEntries(entries.flatMap(({ put: s }) => { const c = s && all.find(o => gap(o.at, s.at) < 1.5); return c ? [[c.key, s.shape]] : []; })), all);
};
/** The map once all of it is saved. */
const saved = (entries: Entry[], map: { roads: ShapeRoad[]; overpasses: OverpassRow[] } = bare) => {
  const made = stampUp(entries, map, sizes), shaped = ramps(entries, made);
  expect([made.problem, shaped.problem]).toEqual([null, null]);
  return { made, shaped, roads: [...made.roadsNow, ...shaped.roads].map((r, i) => ({ ...r, id: r.id ?? 500 + i })), overpasses: [...made.overpassesNow, ...shaped.rows].map((r, i) => ({ ...r, id: r.id > 0 ? r.id : 900 + i })) as OverpassRow[] };
};
const COUNT: Record<Shape, number> = { DIAMOND: 4, 'TWO LOOPS': 6, CLOVERLEAF: 8, 'NEAR SIDE': 2, TRUMPET: 4 }, all = Object.keys(COUNT) as Shape[];

describe('a shape on empty ground', () => {
  it.each(all.flatMap(shape => [0, 35, 90, 215].map(turn => [shape, turn] as const)))('%s has all of its ramps, turned by %i', (shape, turn) => {
    const { made, shaped } = saved(put(stamp(shape, { turn })));
    expect([made.rows.length, made.roads.length, shaped.rows.length, shaped.cut]).toEqual([1, 1, COUNT[shape], 0]);
    // Its highway runs the way it is turned, and stays up at both ends.
    const path = raisedPath(made.rows[0] as OverpassRow), [a, b] = [path[0], path[path.length - 1]];
    expect(Math.round(Math.atan2(b.z - a.z, b.x - a.x) * 180 / Math.PI + 360) % 360).toBe(turn);
    expect([a.y, b.y]).toEqual([expect.closeTo(8, 5), expect.closeTo(8, 5)]);
    expect(openEnds(made.rows as OverpassRow[], made.roads)).toHaveLength(2);
  });

  it.each([5, 8, 14])('is as long as its ramps need at a height of %i, and little more', height => {
    for (const shape of all) {
      const entries = put(stamp(shape, { height })), made = stampUp(entries, bare, sizes);
      expect([made.problem, ramps(entries, made).problem]).toEqual([null, null]);
      const path = raisedPath(made.rows[0] as OverpassRow);
      expect(gap(path[0], path[path.length - 1])).toBeLessThan(440);
    }
  });

  it('can be a CLOVERLEAF of two highways, the lower as high as HEIGHT says', () => {
    const { made, shaped } = saved(put(stamp('CLOVERLEAF', { low: 'highway', turn: 20 })));
    expect([made.rows.map(r => r.height), made.roads, shaped.rows.length, shaped.roads]).toEqual([[13, 8], [], 8, []]);
  });

  it('is as high and as wide as the sliders say, but never too narrow for a highway', () => {
    const size = (more: Partial<Sizes>) => { const [row] = stampUp(put(stamp('DIAMOND')), bare, { ...sizes, ...more }).rows; return [row.height, row.width]; };
    expect([size({ height: 11, width: 6 }), size({ width: 2.4 })]).toEqual([[11, 6], [8, 9]]);
    expect(stampUp(put(stamp('DIAMOND')), bare, { ...sizes, height: 3 }).problem).toBe('SET HEIGHT TO 4.8 OR MORE FOR A STREET TO PASS UNDER IT.');
  });

  it('is drawn around the middle for the pointer: its two roads and its ramps', () => {
    for (const low of ['street', 'highway'] as Low[]) {
      const paths = outline({ shape: 'CLOVERLEAF', low }, sizes);
      expect(paths).toHaveLength(10);
      expect([paths[0].path[0].z, paths[1].path[0].x]).toEqual([0, 0]);
    }
  });
});

describe('roads that end close by', () => {
  /** Where the roads of a DIAMOND end, put down at 0, 0. */
  const alone = stampUp(put(stamp('DIAMOND', { at: { x: 0, z: 0 } })), bare, sizes), [lane] = alone.roads, far = Math.max(lane.z1, lane.z2), path = raisedPath(alone.rows[0] as OverpassRow), east = path[path.length - 1].x;
  const at0 = put(stamp('DIAMOND', { at: { x: 0, z: 0 } }));
  const to = (x: number, z: number, x2: number, z2: number, width = 4): ShapeRoad => ({ id: 1, x1: x, z1: z, x2, z2, width });

  it('are joined by a bend, and are not changed themselves', () => {
    const street = to(9, far + 30, 9, far + 200), { made, roads } = saved(at0, { roads: [street], overpasses: [] });
    expect([made.says[1], made.goneRoads, made.cut, roads.includes(street) || roads.some(r => r.id === 1)]).toEqual(['JOINED TO A STREET CLOSE BY.', [], 0, true]);
    const bits = made.roads.slice(1);
    expect(bits.length).toBeGreaterThan(3);
    expect([bits[0].x1, bits[0].z1, bits[bits.length - 1].x2, bits[bits.length - 1].z2]).toEqual([0, expect.closeTo(far, 2), 9, far + 30]);
    // One street from end to end, as wide as the one it goes to.
    expect(new Set(bits.map(b => b.width))).toEqual(new Set([4]));
    expect(shapeCrossings({ roads: made.roadsNow, overpasses: made.overpassesNow })[0].low.roads).toHaveLength(made.roads.length + 1);
  });

  it.each([
    ['too far', to(0, far + 45, 0, far + 200)], ['beside it', to(30, far + 5, 30, far + 200)], ['the wrong way', to(-60, far + 20, 0, far + 20)], ['away from it', to(0, far + 30, 60, far + 30)],
    ['off to the side of where it goes', to(34, far + 19, 200, far + 60)], ['facing past it', to(0, far + 38, 95, far + 85)], ['ahead but too tight to bend to', to(6, far + 7, 6, far + 200)],
  ])('are not where they are %s', (_, street) => {
    expect(stampUp(at0, { roads: [street], overpasses: [] }, sizes)).toMatchObject({ says: {}, roads: { length: 1 } });
  });

  it('are not the ends that something comes down on, or up from', () => {
    const street = to(0, far + 30, 0, far + 200), over = { ...highway([60, far + 30], [0, far + 30], 7, {}, [true, false]) };
    expect(stampUp(at0, { roads: [street], overpasses: [over] }, sizes).says).toEqual({});
  });

  it('are highways too, which become one, as high and as wide as it was', () => {
    const other = highway([east + 45, 5], [east + 260, 5], 7, { height: 10, width: 7 }), { made, shaped } = saved(at0, { roads: [], overpasses: [other] });
    expect([made.says[1], made.gone, made.rows.map(r => [r.id, r.height, r.width]), shaped.rows.length]).toEqual(['JOINED TO A HIGHWAY CLOSE BY.', [7], [[7, 10, 7]], 4]);
    const one = raisedPath(made.rows[0] as OverpassRow);
    expect(Math.max(...one.map(p => p.x))).toBeCloseTo(east + 260, 0);
    expect(tightest(one)).toBeGreaterThan(8);
    // It is part of a longer one, so it is not a thing of its own.
    expect(wholes(made.rows as OverpassRow[], made.roads)).toEqual([]);
  });

  it('are joined at both ends, and only one that is as high as the nearest', () => {
    const right = highway([east + 10, 0], [east + 200, 0], 7), left = highway([-east - 20, 0], [-east - 200, 0], 8);
    const both = stampUp(at0, { roads: [], overpasses: [right, left] }, sizes);
    expect([both.problem, both.says[1], both.rows.length, [...both.gone].sort()]).toEqual([null, 'JOINED TO 2 HIGHWAYS CLOSE BY.', 1, [7, 8]]);
    const one = stampUp(at0, { roads: [], overpasses: [right, { ...left, height: 12 }] }, sizes);
    expect([one.problem, one.gone, one.rows[0].height]).toEqual([null, [7], 8]);
    // Nor one that is wider.
    const wide = stampUp(at0, { roads: [], overpasses: [right, highway([-east - 20, 0], [-east - 200, 0], 8, { width: 14 })] }, sizes);
    expect([wide.gone, wide.rows[0].width]).toEqual([[7], 9]);
  });

  it('are joined once where both are of the same highway, which goes around', () => {
    const r = 120, half = (cx: number, from: number) => Array.from({ length: 25 }, (_, i) => { const t = (from + 180 * i / 24) * Math.PI / 180; return { x: cx + r * Math.cos(t), z: r + r * Math.sin(t) }; });
    const around = { ...drawnOverpass([...half(east + 20, -90), ...half(-east - 20, 90)], { ...sizes, kind: 'HIGHWAY' }, bare, [true, true])!, id: 7 } as OverpassRow;
    const made = stampUp(at0, { roads: [], overpasses: [around] }, sizes);
    expect([made.says[1], made.gone, made.rows.length]).toEqual(['JOINED TO A HIGHWAY CLOSE BY.', [7], 1]);
  });

  it('are not one that the upper highway would have to go under the lower for', () => {
    const made = stampUp(put(stamp('CLOVERLEAF', { low: 'highway', at: { x: 0, z: 0 }, height: 12 })), bare, sizes), end = Math.max(...made.rows[0].points.map(p => p.x));
    const beside = stampUp(put(stamp('CLOVERLEAF', { low: 'highway', at: { x: 0, z: 0 }, height: 12 })), { roads: [], overpasses: [highway([end + 20, 0], [end + 200, 0], 7, { height: 5 })] }, sizes);
    expect([beside.gone, beside.rows.map(row => row.height)]).toEqual([[], [17, 12]]);
  });

  it('are not one across the highway from a street that stops there', () => {
    for (const shape of ['TRUMPET', 'NEAR SIDE'] as Shape[]) {
      const entries = put(stamp(shape, { at: { x: 0, z: 0 } })), [own] = stampUp(entries, bare, sizes).roads, near = Math.abs(own.z1) < Math.abs(own.z2) ? own.z1 : own.z2, side = Math.sign(near);
      expect(stampUp(entries, { roads: [to(0, near - side * 38, 0, near - side * 200)], overpasses: [] }, sizes).says).toEqual({});
    }
  });

  it('lift the upper of two highways where the lower goes on from a higher one', () => {
    const { rows: [, low] } = stampUp(put(stamp('CLOVERLEAF', { low: 'highway', at: { x: 0, z: 0 } })), bare, sizes), end = Math.max(...low.points.map(p => p.z));
    const { made } = saved(put(stamp('CLOVERLEAF', { low: 'highway', at: { x: 0, z: 0 } })), { roads: [], overpasses: [highway([0, end + 25], [0, end + 200], 7, { height: 11 })] });
    expect(made.rows.map(r => [r.id > 0, r.height])).toEqual([[false, 16], [true, 11]]);
  });

  it('make a second one part of the first that is not saved yet', () => {
    const first = stamp('DIAMOND', { at: { x: 0, z: 0 } }), made = stampUp(put(first, { ...first, at: { x: 2 * east + 20, z: 0 } }), bare, sizes);
    expect([made.problem, made.rows.length, made.gone, made.says[2]]).toEqual([null, 1, [], 'JOINED TO A HIGHWAY CLOSE BY.']);
    expect(ramps(put(first, { ...first, at: { x: 2 * east + 20, z: 0 } }), made).rows).toHaveLength(8);
  });
});

describe('a highway drawn on from its dot before anything is saved', () => {
  const first = stamp('DIAMOND', { at: { x: 0, z: 0 } }), second = stamp('TRUMPET', { at: { x: 500, z: 60 } }), draw = (made: ReturnType<typeof stampUp>, a: number[], b: number[]) => withDrawn(made, drawnOverpasses([line(a, b)], { ...sizes, width: 2.4, kind: 'HIGHWAY' }, { roads: made.roadsNow, overpasses: made.overpassesNow }));

  it('is one with it, or makes one of two, and those are not built beside it', () => {
    const made = stampUp(put(first, second), bare, sizes), [a, b] = made.rows.map(r => raisedPath(r as OverpassRow)), east = a[a.length - 1], west = b[0];
    expect(made.rows).toHaveLength(2);
    const on = draw(made, [east.x + 3, 4], [east.x + 90, -60]);
    expect([on.problem, on.rows.length, on.gone, on.rows.includes(made.rows[1])]).toEqual([null, 2, [], true]);
    const both = draw(made, [east.x, 0], [west.x, 60]);
    expect([both.problem, both.rows.length, both.gone, both.rows[0].width]).toEqual([null, 1, [], 9]);
  });

  it('keeps the highway of one that is moved, and nothing else is lost', () => {
    const map = saved(put(first)), [whole] = wholes(map.overpasses, map.roads), id = whole.highways[0].id, made = stampUp([{ id: 1, whole, put: { ...first, at: { x: 90, z: 0 } } }], map, sizes);
    const path = raisedPath(made.rows[0] as OverpassRow), end = path[path.length - 1], on = draw(made, [end.x, 0], [end.x + 100, 0]);
    expect([on.rows.map(r => r.id), on.gone]).toEqual([[id], [id]]);
    expect(withDrawn(made, null)).toMatchObject({ rows: [{ id }], gone: [id], problem: null });
  });
});

describe('what is in its way', () => {
  const box = (id: number, x: number, z: number, height = 12, more: Partial<Building> = {}): Building => ({ id, x, z, y: 0, width: 8, depth: 8, height, ...more });
  const hits = (...buildings: Building[]) => stampUp(put(stamp('DIAMOND', { at: { x: 0, z: 0 } })), { ...bare, buildings }, sizes).hits;

  it('is a building on its street or as high as its highway, and none that is under that', () => {
    expect(hits(box(1, 2, 20, 3), box(2, 80, 0), box(3, -80, 0, 6), box(4, 80, 40), box(5, 90, 3, 12, { battle_map_id: 4 }), box(6, 0, -20, 3, { parent_id: 9 })).sort()).toEqual([1, 2, 9]);
  });

  it('is nothing along the highway it was joined to, which was there before', () => {
    const [own] = stampUp(put(stamp('DIAMOND', { at: { x: 0, z: 0 } })), bare, sizes).rows, end = Math.max(...own.points.map(p => p.x)), there = highway([end + 10, 0], [end + 300, 0], 7);
    expect(stampUp(put(stamp('DIAMOND', { at: { x: 0, z: 0 } })), { roads: [], overpasses: [there], buildings: [box(1, end + 250, 0), box(2, end - 20, 0)] }, sizes)).toMatchObject({ gone: [7], hits: [2] });
  });

  it('is a street that runs along its own, which is cut, and none that goes across', () => {
    const along: ShapeRoad = { id: 1, x1: 3, z1: -300, x2: 3, z2: 300, width: 6 }, across: ShapeRoad = { id: 2, x1: -300, z1: 90, x2: 300, z2: 90, width: 6 }, made = stampUp(put(stamp('DIAMOND', { at: { x: 0, z: 0 } })), { roads: [along, across], overpasses: [] }, sizes);
    expect([made.cut, made.goneRoads, made.roadsNow.includes(across)]).toEqual([1, [along], true]);
    // What is left of it goes on from there.
    expect(made.says[1]).toBe('JOINED TO 2 STREETS CLOSE BY.');
    expect(ramps(put(stamp('DIAMOND', { at: { x: 0, z: 0 } })), made).problem).toBeNull();
  });

  it.each(all.flatMap(shape => [0, 3].flatMap(x => [0, 20].map(slant => [shape, x, slant] as const))))('is a street that it is put on, for %s, %i beside it and %i at a slant', (shape, x, slant) => {
    for (const turn of [0, 180]) {
      const entries = put(stamp(shape, { at: { x: 0, z: 0 }, turn })), { made, shaped } = saved(entries, { roads: [{ id: 1, x1: x, z1: -400, x2: x + slant, z2: 400, width: 6 }], overpasses: [] });
      // Cut for its own street, or a little to the side of that for its ramps.
      expect([made.cut + shaped.cut > 0, shaped.rows.length]).toEqual([true, COUNT[shape]]);
    }
  });

  it('is another raised road, and water under its street', () => {
    const over = highway([80, -200], [80, 200], 5), pond = { points: [{ x: -20, z: 15 }, { x: 20, z: 15 }, { x: 20, z: 28 }, { x: -20, z: 28 }] };
    const problem = (more: object) => stampUp(put(stamp('DIAMOND', { at: { x: 0, z: 0 } })), { ...bare, ...more }, sizes).problem;
    expect(problem({ overpasses: [over] })).toMatch(/^NO ROOM HERE: ITS HIGHWAY WOULD RUN INTO ANOTHER RAISED ROAD\./);
    expect(problem({ water: [pond] })).toMatch(/^ITS STREET WOULD BE IN THE WATER\./);
    expect(problem({ overpasses: [{ ...over, height: 14 }] })).toBeNull();
  });
});

describe('once it is saved', () => {
  it.each([['DIAMOND', 'street'], ['TRUMPET', 'street'], ['CLOVERLEAF', 'highway']] as const)('%s over a %s is known as one thing, and goes as one', (shape, low) => {
    const map = saved(put(stamp(shape, { low, turn: 30 }))), [whole, ...more] = wholes(map.overpasses, map.roads);
    expect(more).toEqual([]);
    expect(whole).toMatchObject({ shape, low, turn: 30, height: 8, width: 9, highways: { length: low === 'highway' ? 2 : 1 }, ramps: { length: COUNT[shape] }, roads: { length: map.roads.length } });
    const gone = stampUp([{ id: 1, whole, put: null }], map, sizes);
    expect([gone.roadsNow, gone.overpassesNow, gone.gone.length + gone.goneRamps.length, gone.goneRoads.length]).toEqual([[], [], map.overpasses.length, map.roads.length]);
  });

  it('moves with the highway it has, and whatever else is about stays', () => {
    const map = saved(put(stamp('TWO LOOPS', { height: 10 }))), other: ShapeRoad = { id: 77, x1: 900, z1: 0, x2: 990, z2: 0, width: 6 }, there = { ...map, roads: [...map.roads, other] }, [whole] = wholes(there.overpasses, there.roads);
    const moved: Entry[] = [{ id: 1, whole, put: { shape: 'TWO LOOPS', low: whole.low, height: whole.height, width: whole.width, turn: 90, at: { x: 300, z: 0 } } }], made = stampUp(moved, there, sizes);
    expect([made.rows.map(r => [r.id, r.height]), made.gone, made.roadsNow.includes(other), made.goneRoads.includes(other)]).toEqual([[[whole.highways[0].id, 10]], [whole.highways[0].id], true, false]);
    expect(ramps(moved, made).rows).toHaveLength(6);
  });

  it('takes the streets that led from it to others, and leaves those, also where they were cut in pieces', () => {
    const first = stampUp(put(stamp('DIAMOND', { at: { x: 0, z: 0 } })), bare, sizes), far = Math.max(first.roads[0].z1, first.roads[0].z2), street: ShapeRoad = { id: 1, x1: 9, z1: far + 30, x2: 9, z2: far + 200, width: 4 };
    const map = saved(put(stamp('DIAMOND', { at: { x: 0, z: 0 } })), { roads: [street], overpasses: [] });
    const halves = map.roads.flatMap(r => (r.x1 === 0 && r.x2 === 0 ? [{ ...r, z2: 0 }, { ...r, id: 999, z1: 0 }] : [r])), [whole] = wholes(map.overpasses, halves);
    expect(stampUp([{ id: 1, whole, put: null }], { roads: halves, overpasses: map.overpasses }, sizes).roadsNow).toEqual([street]);
  });

  it('of two highways is one thing only while both are its own', () => {
    const map = saved(put(stamp('CLOVERLEAF', { low: 'highway' })));
    expect([wholes(map.overpasses, []).length, wholes(map.overpasses.slice(1), []).length]).toEqual([1, 0]);
  });

  it('is one thing without its ramps too', () => {
    const map = saved(put(stamp('DIAMOND'))), [whole] = wholes(map.overpasses.slice(0, 1), map.roads.slice(0, 1));
    expect([whole.shape, whole.ramps, whole.roads.length]).toEqual(['NONE', [], 1]);
  });

  it('has a dot at each end of its street, and none at one that stops at the highway or goes on', () => {
    const dots = (shape: Shape, more: ShapeRoad[] = []) => { const map = saved(put(stamp(shape, { at: { x: 0, z: 0 } }))); return streetDots(map.overpasses, [...map.roads, ...more]).map((p: Spot) => Math.sign(p.z)).sort(); };
    expect([dots('DIAMOND'), dots('CLOVERLEAF'), dots('TRUMPET'), dots('NEAR SIDE')]).toEqual([[-1, 1], [-1, 1], [1], [1]]);
    const { roads: [lane] } = stampUp(put(stamp('DIAMOND', { at: { x: 0, z: 0 } })), bare, sizes);
    expect(dots('DIAMOND', [{ id: 5, x1: lane.x1, z1: lane.z1, x2: 60, z2: lane.z1 * 1.5, width: 6 }])).toHaveLength(1);
    expect(streetDots([], [lane])).toEqual([]);
  });

  it('says on its highway what came with it', () => {
    const { made } = saved(put(stamp('DIAMOND', { turn: 15 })));
    expect(parseOverpassPoints(made.rows[0].points)[0]).toMatchObject({ highway: true, piece: { x: 40, z: -30, turn: 15, low: 'street', roads: [[expect.any(Number), expect.any(Number), expect.any(Number), expect.any(Number)]] } });
  });
});
