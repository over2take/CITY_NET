import { describe, expect, it } from 'vitest';
import { drawnOverpasses, type DrawnSettings } from '../drawnOverpass';
import { clash, climbing, rampable, steepest, targetOf } from '../drawnRamps';
import { deckAt, mapDecks } from '../decks';
import { courseOf } from '../deckCourse';
import { crossings, raisedJunctions } from '../raisedJunctions';
import { isRamp, openings, rampJoins, rampSplits } from '../ramps';
import { DECK_THICKNESS, isHighway, parseOverpassPoints, raisedPath, savedOverpasses, type OverpassRow } from '../overpassHelpers';
import { seededRng } from '../../cityGen/rng';

/** STREET and HIGHWAY in DRAW_ROADS: ramps where a road ends at a highway, and a climb where it crosses one. */

type Line = [number, number][];
const HIGHWAY = { kind: 'HIGHWAY' } as const, STREET = { kind: 'STREET' } as const, wide: DrawnSettings = { height: 8, width: 9, ramp: 45 };
const spots = (line: Line) => line.map(([x, z]) => ({ x, z }));
const make = (map: OverpassRow[], line: Line, more: Partial<DrawnSettings> = {}, roads: { x1: number; z1: number; x2: number; z2: number }[] = []) => drawnOverpasses([spots(line)], { ...wide, ...more }, { roads, overpasses: map });
/** On the map with the others, as it is after it has been saved. */
const save = (map: OverpassRow[], made: ReturnType<typeof make>): OverpassRow[] => [...map, ...made.rows.map((r, i) => ({ ...r, id: map.length + i + 1, points: JSON.stringify(r.points) }))];
const main: Line = [[-160, 0], [160, 0]], bent: Line = Array.from({ length: 80 }, (_, i) => [-160 + 320 * i / 79, -46 * Math.sin(Math.PI * i / 79) ** 2]);
const map = (line = main, more: Partial<DrawnSettings> = HIGHWAY) => save([], make([], line, more));
const into: Line = [[20, 160], [20, 2]];
const paths = (rows: OverpassRow[]) => rows.map(row => raisedPath(row));

describe('a road that ends at a highway', () => {
  it('stops short of it, level, and goes on as two one-way ramps, whichever of the two is the highway', () => {
    for (const [one, other] of [[HIGHWAY, STREET], [STREET, HIGHWAY], [HIGHWAY, HIGHWAY]]) {
      const before = map(main, one), made = make(before, into, other), [road, on, off] = made.rows;
      expect(made).toMatchObject({ problem: null, joined: [1], says: 'TWO ONE-WAY RAMPS, ON AND OFF, FOR THE SIDE IT COMES TO.' });
      expect(made.rows.map(isRamp)).toEqual([false, true, true]);
      expect([road.ramp_length_start, road.ramp_length_end, isHighway(road)]).toEqual([45, 0, other === HIGHWAY]);
      // 34 from its edge.
      expect(road.points[road.points.length - 1]).toMatchObject({ x: expect.closeTo(20, 1), z: expect.closeTo(39, 0) });
      // Traffic keeps right: up from the south it turns east onto it, and comes off it from the west.
      expect([on.points[on.points.length - 1], off.points[0]]).toEqual([{ x: 62, z: 6.75, y: 8 }, expect.objectContaining({ x: -22, z: 6.75, y: 8 })]);
      expect(raisedJunctions(save(before, made))).toEqual([]);
    }
  });

  it('has them wherever it was drawn from, and past the far edge too', () => {
    const plain = make(map(), into, STREET).rows.map(r => r.points[r.points.length - 1]);
    const [road, on, off] = make(map(), [...into].reverse(), STREET).rows;
    expect([road.ramp_length_start, road.ramp_length_end]).toEqual([0, 45]);
    expect(road.points[0]).toMatchObject({ x: expect.closeTo(plain[0].x, 1), eased: true });
    expect(Math.abs(road.points[0].z - plain[0].z)).toBeLessThan(1);
    expect([on, off].map(r => r.points[r.points.length - 1].x)).toEqual([expect.closeTo(plain[1].x, 0), expect.closeTo(plain[2].x, 0)]);
    const past = make(map(), [[20, 160], [20, -8]], STREET);
    expect([past.problem, past.rows.length]).toEqual([null, 3]);
    expect(past.rows[0].points.every(p => p.z > 30)).toBe(true);
    // From the north they go the other way around.
    expect(make(map(), [[20, -160], [20, -2]], STREET).rows[1].points.pop()).toMatchObject({ x: -22, z: -6.75 });
  });

  it('has them open the wall of the highway, and is seen to leave and join by where they are', () => {
    for (const line of [main, bent]) {
      const before = map(line), end: Line = line === main ? into : [[25, 130], [10, 60], [0, -40]], rows = save(before, make(before, end, STREET)), joins = rampJoins(rows), course = courseOf(raisedPath(rows[0]));
      expect(joins.map(j => [j.ramp.id, j.road.id, j.end, j.off])).toEqual([[3, 1, 1, false], [4, 1, 0, true]]);
      expect(rampSplits(rows).map(s => [s.ramp.id, s.end, s.road.id, s.roadEnd])).toEqual([[3, 0, 2, 1], [4, 1, 2, 1]]);
      const open = openings(rows[0], joins);
      expect(open.map(o => [o.side, o.to - o.from])).toEqual([[1, expect.closeTo(30, 0)], [1, expect.closeTo(30, 0)]]);
      for (const { edge, rim } of joins) {
        expect(edge[0]).toEqual(rim[0]);
        for (const p of edge) expect(course.seen(p.x, p.z).side).toBeCloseTo(4.5, 1);
        // As wide as the ramp at the end of it, evenly from nothing.
        rim.forEach((p, i) => expect(course.seen(p.x, p.z).side).toBeCloseTo(4.5 + 4.5 * i / 12, 1));
      }
      // One wall between a ramp and the highway where they part, on the side of the highway.
      for (const [row, at] of [[rows[2], 'to'], [rows[3], 'from']] as const) {
        const [own, ...more] = openings(row, joins), length = courseOf(raisedPath(row)).length;
        expect(more).toEqual([]);
        expect([own.side, own.mouth, own[at]]).toEqual([-1, true, at === 'to' ? length : 0]);
        expect(own.to - own.from).toBeGreaterThan(3);
        expect(own.to - own.from).toBeLessThan(15);
      }
      // The road itself and a ramp without its highway have none.
      expect([openings(rows[1], joins), rampJoins(rows.slice(1)), openings(rows[2], [])]).toEqual([[], [], []]);
    }
  });

  it('has something to stand on all the way from the one road to the other', () => {
    for (const height of [8, 12]) {
      const before = map(bent), rows = save(before, make(before, [[25, 150], [10, 60], [0, -40]], { ...STREET, height })), top = mapDecks(rows);
      for (const { edge, rim } of rampJoins(rows)) for (let i = 1; i < edge.length; i++) {
        const p = { x: (edge[i].x + rim[i].x) / 2, z: (edge[i].z + rim[i].z) / 2 };
        expect(deckAt(top, p.x, p.z)).toBeCloseTo(8 + DECK_THICKNESS / 2, 1);
      }
      for (const path of paths(rows).slice(2)) for (const p of path) expect(Math.abs(deckAt(top, p.x, p.z)! - p.y - DECK_THICKNESS / 2)).toBeLessThan(.1);
    }
  });

  it('slopes from its own height to that of the highway, and is level at both ends', () => {
    for (const height of [5, 8, 13]) {
      const { rows: [, on, off], problem } = make(map(), into, { ...STREET, height });
      expect(problem).toBeNull();
      for (const [ramp, a, b] of [[on, height, 8], [off, 8, height]] as const) {
        const path = raisedPath({ ...ramp, id: 1 });
        expect([path[0].y, path[path.length - 1].y]).toEqual([a, b]);
        expect(Math.abs(path[1].y - a) + Math.abs(path[path.length - 2].y - b)).toBeLessThan(.2);
        expect(ramp.height).toBe(Math.max(a, b));
      }
    }
  });

  it('can have them at both ends, and come from the highway a city was made with, saved in pieces', () => {
    const second = save(map(), make(map(), [[-160, 200], [160, 200]], HIGHWAY)), made = make(second, [[0, 198], [0, 2]], STREET);
    expect([made.problem, made.rows.length, made.says]).toEqual([null, 5, 'FOUR ONE-WAY RAMPS, ON AND OFF, FOR THE SIDE IT COMES TO.']);
    expect([made.rows[0].ramp_length_start, made.rows[0].ramp_length_end, [...made.joined].sort()]).toEqual([0, 0, [1, 2]]);
    expect(rampSplits(save(second, made)).map(s => s.roadEnd).sort()).toEqual([0, 0, 1, 1]);
    const piece = (id: number, a: number, b: number): OverpassRow => ({ id, height: 9, width: 14.8, pillar_spacing: 20, ramp_length: 0, ramp_length_start: 0, ramp_length_end: 0,
      points: [{ x: a, z: 0, eased: true, look: { style: 'plain', sky: 0, banks: [0, b - a], walk: false, lanes: 4 } }, { x: b, z: 0 }] });
    const city = [piece(1, -200, -10), piece(2, -10, 40), piece(3, 40, 200)], off = make(city, into, STREET), rows = save(city, off), joins = rampJoins(rows);
    expect([off.problem, [...off.joined].sort()]).toEqual([null, [1, 2, 3]]);
    expect(city.map(row => openings(row, joins).map(o => [Math.round(o.from), Math.round(o.to), o.side]))).toEqual([[[148, 178, 1]], [], [[22, 52, 1]]]);
  });

  it('stays as it is saved, and a city keeps it as it was drawn', () => {
    const before = map(), made = make(before, into, { ...STREET, height: 12 }), rows = save(before, made);
    rows.slice(1).forEach((row, i) => expect(savedOverpasses([row], [])[0].path).toEqual(savedOverpasses([{ ...made.rows[i], id: 1 }], [])[0].path));
  });

  it('has them only at what they can meet: not at a street, a bridge with a sidewalk or one of the old look, nor along a road all the way', () => {
    const [road] = map(), points = parseOverpassPoints(road.points), look = points[0].look!, other = (first: object, id: number): OverpassRow => ({ ...road, id, points: [{ ...points[0], ...first }, ...points.slice(1)] });
    expect(rampable([road, other({ look: { ...look, walk: true } }, 2), other({ look: undefined }, 3)]).map(m => m.row.id)).toEqual([1]);
    const at = (line: Line, end: 0 | 1 = 1) => targetOf(spots(line), end, rampable([road]));
    expect([at([[-50, 5], [0, 5], [50, 5]]), at([[0, 90], [0, 30]])]).toEqual([null, null]);
    expect(at([[0, 90], [0, 30], [0, 6]])).toMatchObject({ side: 1, clear: 1 });
    // A street that ends at a street joins it flat, with a highway elsewhere on the map.
    const both = save(map(), make(map(), [[-160, 200], [160, 200]], STREET)), flat = make(both, [[0, 340], [0, 202]], STREET);
    expect(flat).toMatchObject({ problem: null, joined: [2], says: null });
    expect([flat.rows.length, raisedJunctions(save(both, flat)).length]).toEqual([1, 1]);
  });

  it('says what is wrong where there is no room, and is no different for a street that meets none', () => {
    const before = map(), problem = (line: Line, more: Partial<DrawnSettings> = STREET, on = before) => make(on, line, more).problem;
    expect(problem([[20, 84], [20, 2]])).toBe('NO ROOM FOR ITS RAMPS. START IT ABOUT 5 FARTHER AWAY, OR USE A SHORTER RAMP_LENGTH.');
    expect(problem([[20, 84], [20, 2]], { ramp: 30 })).toBeNull();
    expect(problem([[-100, 160], [-100, 2]])).toMatch(/^NO ROOM FOR ITS RAMPS THERE\. END IT FARTHER FROM WHERE THE OTHER ONE COMES DOWN/);
    expect(problem([[-100, 75], [60, 2]])).toMatch(/TOO SHARP A SLANT/);
    expect(problem(into, { height: 20 })).toBe('ITS RAMPS WOULD BE TOO STEEP. SET HEIGHT CLOSER TO 8.');
    expect(problem(into, { width: 4 })).toBe('A ROAD WITH RAMPS IS 5 WIDE OR MORE. SET ROAD_THICKNESS TO 5 OR MORE.');
    expect(problem([[0, 300], [100, 300]], { ...HIGHWAY, width: 2.4 })).toMatch(/^A HIGHWAY IS 5 WIDE OR MORE/);
    // Where another road has its ramps already.
    const busy = save(before, make(before, into, STREET));
    expect(problem([[40, 160], [40, 2]], STREET, busy)).toMatch(/OTHER RAMPS, A JUNCTION OR A BRIDGE ARE IN THE WAY|INTO ANOTHER ROAD/);
    expect(problem([[20, -160], [20, -2]], STREET, busy)).toMatch(/OTHER RAMPS/);
    // A third road right beside it.
    const third = save(before, make(before, [[-60, 22], [120, 22]], STREET));
    expect(problem(into, STREET, third)).toBe('ITS RAMPS WOULD RUN INTO ANOTHER ROAD. END IT SOMEWHERE ELSE.');
    const far: Line = [[-100, 300], [100, 340]], plain = (on: OverpassRow[]) => make(on, far, {}, [{ x1: -102, z1: 301, x2: -140, z2: 301 }]);
    expect(plain(before)).toEqual(plain([]));
    expect(plain(before).rows[0].points[0]).toMatchObject({ x: -102, z: 301, joins: true });
  });
});

describe('a road that crosses a highway', () => {
  const across: Line = [[0, 160], [0, -160]];
  it('climbs over it at the same height and comes back down, and two streets still join', () => {
    for (const [one, other] of [[HIGHWAY, STREET], [STREET, HIGHWAY]]) {
      const before = map(main, one), made = make(before, across, other), rows = save(before, made), path = raisedPath(rows[1]);
      expect(made).toMatchObject({ problem: null, joined: [1], says: 'IT CLIMBS OVER WHAT IT MEETS AT ITS OWN HEIGHT AND COMES BACK DOWN.', rows: [{ height: 8 }] });
      expect(raisedJunctions(rows)).toEqual([]);
      // Clear of all of it, edge to edge, and at its own height before and after.
      for (const p of path) {
        if (Math.abs(p.z) < 4.5 + .5) expect(p.y).toBeGreaterThan(13);
        if (Math.abs(p.z) > 56 && Math.abs(p.z) < 110) expect(p.y).toBeCloseTo(8, 1);
      }
      expect([path[0].y, path[path.length - 1].y]).toEqual([-.2, -.2]);
      expect(steepest(path)).toBeLessThan(.3);
      expect(parseOverpassPoints(rows[1].points)[0]).toMatchObject({ eased: true, look: { lanes: 4 } });
    }
    expect(raisedJunctions(save(map(main, STREET), make(map(main, STREET), across, STREET)))).toHaveLength(1);
  });

  it('stays as it was drawn where it goes over or under by itself, and says what to do where there is no room', () => {
    for (const height of [13, 3]) {
      const made = make(map(), across, { ...STREET, height });
      expect(made).toMatchObject({ problem: null, says: null });
      expect(made.rows[0].points[0].y).toBeUndefined();
    }
    expect(make(map(), [[0, 40], [0, -160]], STREET).problem).toBe('NO ROOM TO CLIMB OVER THE ONE IT CROSSES. DRAW IT LONGER ON BOTH SIDES, OR SET HEIGHT TO 13 OR MORE.');
    // Over one, and then too near under another.
    const under = save(map(), make(map(), [[-160, -30], [160, -30]], { ...HIGHWAY, height: 15 }));
    expect(make(under, across, STREET).problem).toMatch(/TOO CLOSE TO THE OVERPASS IT CROSSES\. SET HEIGHT TO 20 OR MORE TO GO OVER IT\. A SHORTER/);
  });

  it('needs all of the climb on the road, and never joins one flat even where both are saved at one height', () => {
    const path = Array.from({ length: 101 }, (_, i) => ({ x: i * 2, y: 8, z: 0 })), over = (at: number) => climbing(path, [{ at, over: 8, half: 8 }]).problem;
    expect([over(100), over(57), over(143)]).toEqual([null, null, null]);
    expect([over(20), over(180)]).toEqual([expect.stringMatching(/^NO ROOM TO CLIMB/), expect.stringMatching(/^NO ROOM TO CLIMB/)]);
    const streets = save(map(main, STREET), make(map(main, STREET), across, STREET));
    const saved = (highway: boolean) => raisedJunctions(streets.map((r, i) => (i ? r : { ...r, points: parseOverpassPoints(r.points).map((p, k) => (k || !highway ? p : { ...p, highway })) }))).length;
    expect([saved(false), saved(true)]).toEqual([1, 0]);
  });

  it('climbs over one and has its ramps at the next, and says both', () => {
    const two = save(map(), make(map(), [[-160, 160], [160, 160]], HIGHWAY)), made = make(two, [[0, 330], [0, 2]], STREET);
    expect(made).toMatchObject({ problem: null, says: 'TWO ONE-WAY RAMPS, ON AND OFF, FOR THE SIDE IT COMES TO. IT CLIMBS OVER WHAT IT MEETS AT ITS OWN HEIGHT AND COMES BACK DOWN.' });
    expect(rampSplits(save(two, made))).toHaveLength(2);
  });

  it('climbs over a ramp as well, and over two highways one after the other', () => {
    const before = map(), rows = save(before, make(before, into, STREET)), over = make(rows, [[-160, 24], [160, 24]], STREET);
    expect(over.problem).toBeNull();
    expect(Math.max(...raisedPath({ ...over.rows[0], id: 9 }).map(p => p.y))).toBeCloseTo(13.5, 1);
    const two = save(before, make(before, [[-160, 70], [160, 70]], HIGHWAY)), both = make(two, [[0, 200], [0, -130]], STREET), path = raisedPath({ ...both.rows[0], id: 9 });
    expect([both.problem, both.joined.sort()]).toEqual([null, [1, 2]]);
    for (const z of [0, 70]) expect(path.reduce((best, p) => (Math.abs(p.z - z) < Math.abs(best.z - z) ? p : best)).y).toBeCloseTo(13.5, 1);
  });
});

it('makes nothing that isn\'t sound, however it is drawn', () => {
  const random = seededRng(12), between = (a: number, b: number) => a + (b - a) * random();
  let ramps = 0, climbs = 0, told = 0;
  for (const line of [main, bent]) for (const kind of [HIGHWAY, STREET]) {
    const before = map(line, kind);
    for (let k = 0; k < 60; k++) {
      const x = between(-120, 120), side = random() < .5 ? -1 : 1, end = random() < .7 ? between(-3, 3) : -side * between(60, 170);
      const drawn: Line = [[x + between(-70, 70), side * between(60, 190)], [x + between(-25, 25), side * between(35, 60)], [x, (line === bent ? -46 * Math.sin(Math.PI * (x + 160) / 320) ** 2 : 0) + end]];
      const height = Math.round(between(4, 26)) / 2, made = make(before, drawn, { kind: kind === HIGHWAY && random() < .5 ? 'STREET' : 'HIGHWAY', height, width: Math.round(between(5, 10)), ramp: Math.round(between(15, 60)) });
      const rows = save(before, made), own = paths(rows).slice(1), name = JSON.stringify({ drawn, height });
      expect(own.flat().every(p => Number.isFinite(p.x + p.y + p.z)), name).toBe(true);
      if (made.problem) { told++; continue; }
      const count = made.rows.filter(isRamp).length;
      ramps += count; climbs += Number(made.rows[0].points[0].y !== undefined);
      // Every ramp is part of both of its roads, without a step.
      expect([rampJoins(rows).length, rampSplits(rows).length], name).toEqual([count, count]);
      for (const { road, roadEnd, ramp, end } of rampSplits(rows)) { const [p, q] = [[road, roadEnd], [ramp, end]].map(([r, e]) => { const path = raisedPath(r as OverpassRow); return path[e ? path.length - 1 : 0]; }); expect(Math.abs(p.y - q.y), name).toBeLessThan(.02); }
      for (const path of own.slice(1)) expect(steepest(path), name).toBeLessThan(.21);
      // Nothing too close above another, and nothing through it.
      own.forEach((path, i) => { for (const other of [paths(rows)[0], ...own.slice(0, i)]) for (const { a, b } of crossings(courseOf(path), path, courseOf(other), other)) expect(Math.abs(courseOf(path).on(a).y - courseOf(other).on(b).y), name).toBeGreaterThan(4.9); });
      own.forEach((path, i) => own.slice(i + 1).forEach((other, n) => expect(clash({ path, width: rows[i + 1].width }, { path: other, width: rows[i + n + 2].width }), name).toBe(false)));
    }
  }
  expect([ramps > 80, climbs > 10, told > 20]).toEqual([true, true, true]);
});
