import { describe, expect, it } from 'vitest';
import { trafficDecks } from '../../traffic/fromMap';
import { network } from '../../traffic/network';
import { courseOf } from '../deckCourse';
import { drawnOverpasses, type DrawnSettings } from '../drawnOverpass';
import { steepest, tightest } from '../drawnRamps';
import { ledFrom, openEnds } from '../openEnds';
import { raisedPath, type OverpassRow } from '../overpassHelpers';
import { shapeCrossings, shapeUp } from '../rampShapes';
import { rampJoins } from '../ramps';

type P = [number, number];
const line = (...at: P[]) => at.slice(1).flatMap(([x, z], i) => Array.from({ length: 21 }, (_, k) => ({ x: at[i][0] + (x - at[i][0]) * k / 20, z: at[i][1] + (z - at[i][1]) * k / 20 })).slice(i ? 1 : 0));
const settings: DrawnSettings = { height: 8, width: 9, ramp: 50, kind: 'HIGHWAY' };
const make = (at: P[], overpasses: OverpassRow[] = [], more: Partial<DrawnSettings> = {}, roads: { x1: number; z1: number; x2: number; z2: number; width?: number }[] = []) => drawnOverpasses([line(...at)], { ...settings, ...more }, { roads, overpasses });
/** As the server gives it back. */
const saved = (row: object, id: number) => ({ ...row, id, points: JSON.stringify((row as OverpassRow).points) }) as OverpassRow;
const first = saved(make([[-200, 0], [0, 0]]).rows[0], 7), second = saved(make([[200, 0], [400, 0]]).rows[0], 8);
const heights = (row: OverpassRow) => { const course = courseOf(raisedPath(row)); return (x: number) => course.on(course.seen(x, 0).s).y; };
const far = (row: OverpassRow) => { const path = raisedPath(row); return [path[0], path[path.length - 1]].map(p => [Math.round(p.x) + 0, Math.round(p.z) + 0]); };

describe('an open end', () => {
  it('is each end of a highway drawn by hand, and the way on from it', () => {
    expect(openEnds([first], []).map(({ end, at, way }) => [end, Math.round(at.x), Math.round(way.x)])).toEqual([[0, -200, -1], [1, 0, 1]]);
  });

  it('is none where it comes down to a street, or goes on as ramps, nor of a road of another kind', () => {
    expect(openEnds([first], [{ x1: 0, z1: -40, x2: 0, z2: 40, width: 6 }]).map(e => e.end)).toEqual([0]);
    expect(openEnds([first], [{ x1: 40, z1: -40, x2: 40, z2: 40, width: 6 }])).toHaveLength(2);
    // Up in the air a street below is no matter.
    expect(openEnds([{ ...first, ramp_length_end: 0 }], [{ x1: 0, z1: -40, x2: 0, z2: 40, width: 6 }])).toHaveLength(2);
    expect(openEnds([saved(make([[0, 0], [100, 0]], [], { kind: 'STREET' }).rows[0], 1)], [])).toEqual([]);
    expect(openEnds([{ ...first, style: 'needle' } as OverpassRow], [])).toEqual([]);
    const ends = make([[80, 200], [80, 6]], [saved(make([[-200, 0], [400, 0]]).rows[0], 1)]), all = [saved(make([[-200, 0], [400, 0]]).rows[0], 1), ...ends.rows];
    expect(ends.rows).toHaveLength(3);
    expect(openEnds(all, []).map(e => [e.row.id < 0, e.end])).toEqual([[false, 0], [false, 1], [true, 0]]);
  });
});

describe('a line from an open end', () => {
  it('starts the way the highway goes and bends no tighter than it may', () => {
    const led = ledFrom(line([4, 4], [30, 160]), { at: { x: 0, z: 0 }, way: { x: 1, z: 0 } }, 9)!;
    expect(led[0]).toEqual({ x: 0, z: 0 });
    expect(Math.abs(led[1].z)).toBeLessThan(.2);
    expect(tightest(led.map(p => ({ ...p, y: 0 })))).toBeGreaterThan(8);
    expect(led[led.length - 1]).toEqual({ x: 30, z: 160 });
  });

  it('is none where it would have to turn on the spot', () => {
    expect(ledFrom(line([0, 0], [-12, 0]), { at: { x: 0, z: 0 }, way: { x: 1, z: 0 } }, 9)).toBeNull();
  });
});

describe('a highway drawn on from the end of another', () => {
  it('makes that one longer, and level where the two meet', () => {
    const made = make([[3, 2], [100, 0], [200, 60]], [first]), [row] = made.rows;
    expect(made).toMatchObject({ problem: null, gone: [7], says: 'IT GOES ON FROM THE HIGHWAY THERE, 8 HIGH AND 9 WIDE.' });
    expect([made.rows.length, row.id, far(row)]).toEqual([1, 7, [[-200, 0], [200, 60]]]);
    for (const x of [-60, -20, 0, 20, 60]) expect(heights(row)(x)).toBeCloseTo(8, 1);
    // Down at its two ends.
    expect(raisedPath(row).filter((_, i, all) => !i || i === all.length - 1).every(p => p.y < 1)).toBe(true);
    expect(tightest(raisedPath(row))).toBeGreaterThan(8);
    expect(raisedPath(row).slice(1).every((p, i) => Math.hypot(p.x - raisedPath(row)[i].x, p.z - raisedPath(row)[i].z) > .01)).toBe(true);
    expect(row.points.slice(1).every((p, i) => p.x !== row.points[i].x || p.z !== row.points[i].z)).toBe(true);
    // The same once it is saved and loaded, and it can go on again.
    expect(raisedPath(saved(row, 7))).toEqual(raisedPath(row));
    expect(make([[200, 60], [300, 130]], [saved(row, 7)])).toMatchObject({ problem: null, rows: [{ id: 7 }] });
  });

  it('takes the height and the width of that one, from either end, whichever way the line was drawn', () => {
    for (const at of [[[-200, 0], [-340, 0]], [[-340, 0], [-203, 1]]] as P[][]) {
      const [row, ...more] = make(at, [first], { height: 14, width: 6 }).rows;
      expect([more.length, row.id, row.height, row.width, far(row)]).toEqual([0, 7, 8, 9, [[-340, 0], [0, 0]]]);
      expect(row.points[0]).toMatchObject({ highway: true, look: { lanes: 4, banks: [0, expect.closeTo(340, 0)] } });
      expect(row.points.slice(1).every(p => !p.look && !p.highway)).toBe(true);
    }
  });

  it('keeps the slope each end had of its own', () => {
    const [row] = make([[0, 0], [150, 0]], [{ ...first, ramp_length_start: 30 }], { split: [20, 44] }).rows;
    expect([row.ramp_length_start, row.ramp_length_end]).toEqual([30, 44]);
    expect([make([[150, 0], [0, 0]], [{ ...first, ramp_length_start: 30 }], { split: [20, 44] }).rows[0]].map(r => [r.ramp_length_start, r.ramp_length_end])).toEqual([[30, 20]]);
  });

  it('makes one of two, and keeps the one with something to it', () => {
    const made = make([[0, 0], [200, 0]], [first, second]);
    expect(made).toMatchObject({ problem: null, gone: [7, 8], says: 'IT MAKES ONE HIGHWAY OF THE TWO, 8 HIGH AND 9 WIDE.' });
    expect([made.rows.length, made.rows[0].id, far(made.rows[0])]).toEqual([1, 7, [[-200, 0], [400, 0]]]);
    for (const x of [-100, 0, 100, 200, 300]) expect(heights(made.rows[0])(x)).toBeCloseTo(8, 1);
    const named = { ...second, name: 'THE NINE' } as OverpassRow;
    expect(make([[0, 0], [200, 0]], [first, named]).rows[0].id).toBe(8);
    expect(make([[0, 0], [200, 0]], [{ ...first, battle_maps: 1 } as OverpassRow, named]).problem).toMatch(/^BOTH OF THESE HIGHWAYS HAVE A NAME/);
    expect(make([[0, 0], [200, 0]], [first, { ...second, height: 12 }]).problem).toMatch(/NOT AS HIGH OR AS WIDE/);
  });

  it('goes on from one that was only just drawn, and is still one new highway', () => {
    const made = drawnOverpasses([line([0, 0], [150, 0]), line([150, 0], [300, 0]), line([0, 200], [150, 200])], settings, { roads: [], overpasses: [] });
    expect([made.rows.map(r => r.id < 0), made.gone, new Set(made.rows.map(r => r.id)).size]).toEqual([[true, true], [], 2]);
    expect(far(made.rows[0])).toEqual([[0, 0], [300, 0]]);
    // With one of the map at its other end it is that one.
    const both = drawnOverpasses([line([0, 0], [150, 0]), line([150, 0], [200, 0])], settings, { roads: [], overpasses: [second] });
    expect([both.rows.map(r => r.id), both.gone, far(both.rows[0])]).toEqual([[8], [8], [[0, 0], [400, 0]]]);
  });

  it('climbs from the first end of one as well, and a short one gets no step where it was lifted', () => {
    const other = saved(make([[-350, -200], [-350, 200]]).rows[0], 9), short = saved(make([[-60, 0], [0, 0]]).rows[0], 7);
    const [row] = make([[-200, 0], [-600, 0]], [first, other]).rows;
    expect([row.id, steepest(raisedPath(row)) < .31]).toEqual([7, true]);
    expect(heights(row)(-350)).toBeGreaterThan(13);
    for (const x of [-230, -200, -170, -100]) expect(heights(row)(x)).toBeCloseTo(8, 1);
    const wall = saved(make([[150, -200], [150, 200]]).rows[0], 9), [once] = make([[0, 0], [400, 0]], [short, wall]).rows, cut = saved(once, 7);
    expect(steepest(raisedPath(once))).toBeLessThan(.31);
    const tiny = { ...cut, points: JSON.stringify(once.points.filter(p => p.x < 20)), ramp_length_end: 50 } as OverpassRow, [again] = make([[raisedPath(tiny).slice(-1)[0].x, 0], [200, 0]], [tiny]).rows;
    expect([again.id, steepest(raisedPath(again)) < .31]).toEqual([7, true]);
  });

  it('goes on under a higher highway right beside its end, and never makes a ring of itself', () => {
    const beside = saved(make([[9, -200], [9, 200]], [], { height: 14 }).rows[0], 9), made = make([[0, 0], [200, 0]], [first, beside]);
    expect([made.problem, made.rows.map(r => r.id)]).toEqual([null, [7]]);
    const around = make([[0, 0], [60, 0], [60, 90], [-260, 90], [-260, 0], [-203, 0]], [first]), path = raisedPath(around.rows[0]);
    expect([around.rows.length, around.gone]).toEqual([1, [7]]);
    expect(path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - path[i].x, p.z - path[i].z), 0)).toBeLessThan(850);
  });

  it('climbs over a road in its way, and says where it would cross itself', () => {
    const other = saved(make([[150, -200], [150, 200]]).rows[0], 9), made = make([[0, 0], [400, 0]], [first, other]), [row] = made.rows;
    expect([made.problem, row.id]).toEqual([null, 7]);
    expect(heights(row)(150)).toBeGreaterThan(13);
    expect(heights(row)(-20)).toBeCloseTo(8, 1);
    expect(heights(row)(-200)).toBeLessThan(1);
    // Each of its two slopes has the shape a slope has, that of before and the new one.
    for (const x of [-190, -180, -170, -160]) expect([heights(row)(x), heights(row)(200 - x)]).toEqual([expect.closeTo(heights(first)(x), 1), expect.closeTo(heights(first)(x), 1)]);
    expect(steepest(raisedPath(row))).toBeLessThan(.31);
    // One that has heights of its own goes on as well.
    const on = make([[-200, 0], [-400, 0]], [saved(row, 7), other]);
    expect([on.problem, on.rows[0].id]).toEqual([null, 7]);
    expect(heights(on.rows[0])(-200)).toBeCloseTo(8, 1);
    expect(heights(on.rows[0])(150)).toBeGreaterThan(13);
    for (const x of [10, 20, 30, 40]) expect(heights(on.rows[0])(x - 400)).toBeCloseTo(heights(first)(x - 200), 1);
    expect(make([[0, 0], [80, 0], [80, 80], [-60, 80], [-60, -80]], [first]).problem).toBe('IT CROSSES THE HIGHWAY IT GOES ON FROM. GO AROUND THAT.');
    // Where that one is low now and is lifted, too.
    expect(make([[0, 0], [80, 0], [80, 80], [-14, 80], [-14, -80]], [first]).problem).toBe('IT CROSSES THE HIGHWAY IT GOES ON FROM. GO AROUND THAT.');
  });

  it('gets its ramps where its other end comes to a highway', () => {
    const across = saved(make([[250, -250], [250, 250]]).rows[0], 9), made = make([[0, 0], [246, 0]], [first, across]);
    expect([made.problem, made.rows.length, made.rows[0].id, made.gone]).toEqual([null, 3, 7, [7]]);
    expect(rampJoins([across, ...made.rows]).length).toBe(2);
  });

  it('is left alone by a STREET, a line that ends farther off, and one that comes from behind', () => {
    for (const [at, more] of [[[[0, 0], [150, 0]], { kind: 'STREET' }], [[[20, 0], [150, 0]], {}]] as [P[], Partial<DrawnSettings>][]) expect(make(at, [first], more)).toMatchObject({ gone: [], rows: [{ id: -1 }] });
  });

  it('keeps the ramps it had, and the cars drive on over where the two met', () => {
    const roads = [{ id: 1, x1: -100, z1: 220, x2: -100, z2: -220, width: 6, joined: 1 }], long = saved(make([[-360, 0], [160, 0]]).rows[0], 7), map = { roads, overpasses: [long] };
    const shaped = shapeUp(map, { [shapeCrossings(map)[0].key]: 'DIAMOND' }), ramps = shaped.rows.map((r, i) => saved(r, 20 + i));
    expect(ramps).toHaveLength(4);
    const made = make([[160, 0], [300, 40]], [long, ...ramps]), all = [...ramps, ...made.rows], decks = trafficDecks(all, roads);
    expect([made.problem, rampJoins(all).length]).toEqual([null, 4]);
    const net = network(roads, decks);
    expect(net.streets.filter(s => s.high && !s.way).reduce((sum, s) => sum + s.length, 0)).toBeGreaterThan(640);
  });
});
