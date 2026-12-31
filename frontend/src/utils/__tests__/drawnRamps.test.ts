import { describe, expect, it } from 'vitest';
import { drawnOverpasses, type DrawnSettings } from '../drawnOverpass';
import { clash, climbing, moved, rampable, steepest, targetOf, tries, type RampWays } from '../drawnRamps';
import { deckAt, mapDecks } from '../decks';
import { courseOf } from '../deckCourse';
import { crossings, raisedJunctions } from '../raisedJunctions';
import { isRamp, openings, rampJoins, rampSplits } from '../ramps';
import { overpassLegs } from '../overpassLook';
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

describe('ITS RAMPS', () => {
  const long: Line = [[-260, 0], [260, 0]], curved: Line = Array.from({ length: 100 }, (_, i) => [-260 + 520 * i / 99, -60 * Math.sin(Math.PI * i / 99) ** 2]);
  const ALL = { kind: 'STREET', ways: 'ALL WAYS' } as const, AUTO = { kind: 'STREET', ways: 'AUTO' } as const;
  const up: Line = [[20, 200], [20, 2]], names = (ways: RampWays, line: Line, on = map(long), more: Partial<DrawnSettings> = {}) => make(on, line, { kind: 'STREET', ways, ...more });

  it('ALL WAYS adds a bridge over it, a ramp around to the far side and a loop back up from there', () => {
    for (const [one, other] of [[HIGHWAY, STREET], [STREET, HIGHWAY]]) {
      const before = map(long, one), made = make(before, up, { ...other, ways: 'ALL WAYS' }), rows = save(before, made), [road, on, off, down, loop] = made.rows, last = <T>(list: T[]) => list[list.length - 1];
      expect(made).toMatchObject({ problem: null, joined: [1], says: 'FOUR ONE-WAY RAMPS, EVERY WAY ON AND OFF, WITH A BRIDGE AND A LOOP.' });
      expect([made.rows.length, isHighway(road), road.points[0].joins, road.ramp_length_end]).toEqual([5, other === HIGHWAY, other === HIGHWAY ? undefined : true, 0]);
      // The near two go the way those of NEAR SIDE do, and the far two the other way.
      expect([last(on.points), off.points[0], last(down.points), loop.points[0]].map(p => [p.x, p.z, p.y])).toEqual([[72, 6.75, 8], [-32, 6.75, 8], [-73.5, -6.75, 8], [-.25, -6.75, 8]]);
      // Over it with room for a truck, and in the end it is only the two far ramps.
      const path = raisedPath(rows[1]);
      for (const p of path) if (Math.abs(p.z) < 7) expect(p.y).toBeCloseTo(13.5, 1);
      expect(last(path)).toMatchObject({ x: expect.closeTo(20, 1), y: 13.5, z: expect.closeTo(-24.75, 1) });
      expect(path.filter(p => p.z > 80 && p.z < 140).every(p => Math.abs(p.y - 8) < .05)).toBe(true);
      expect(parseOverpassPoints(road.points)[0].look!.banks[1]).toBeCloseTo(courseOf(path).length, 0);
      // The near two part from the road beside it, and it goes on.
      expect(rampJoins(rows).map(j => [j.ramp.id, j.road.id, j.end, j.off])).toEqual([[3, 2, 0, true], [3, 1, 1, false], [4, 1, 0, true], [4, 2, 1, false], [5, 1, 1, false], [6, 1, 0, true]]);
      expect(rampSplits(rows).map(s => [s.ramp.id, s.end, s.road.id, s.roadEnd])).toEqual([[5, 0, 2, 1], [6, 1, 2, 1]]);
      expect([1, -1].map(side => openings(rows[1], rampJoins(rows)).filter(o => o.side === side).map(o => Math.round(o.to - o.from)))).toEqual([[30], [30]]);
      expect(openings(rows[0], rampJoins(rows)).map(o => o.side)).toEqual([1, 1, -1, -1]);
      expect(raisedJunctions(rows)).toEqual([]);
    }
  });

  it('ALL WAYS goes the same from the other end of the line and from the other side, and at both ends of one', () => {
    const ends = (line: Line) => names('ALL WAYS', line).rows.slice(1).map(r => [r.points[0], r.points[r.points.length - 1]].flatMap(p => [p.x, p.z]));
    const same = (a: number[][], b: number[][]) => { expect(a).toHaveLength(4); a.forEach((r, i) => r.forEach((n, k) => expect(Math.abs(n - b[i][k])).toBeLessThan(1))); };
    expect(names('ALL WAYS', [...up].reverse()).rows[0]).toMatchObject({ ramp_length_start: 0, ramp_length_end: 45 });
    same(ends([...up].reverse()), ends(up));
    // Turned half around.
    same(ends([[-20, -200], [-20, -2]]), ends(up).map(r => r.map(n => -n)));
    const two = save(map(long), make(map(long), long.map(([x]) => [x, 330]) as Line, HIGHWAY)), both = names('ALL WAYS', [[0, 328], [0, 2]], two), rows = save(two, both);
    expect([both.problem, both.rows.length, both.says]).toEqual([null, 9, 'EIGHT ONE-WAY RAMPS, EVERY WAY ON AND OFF, WITH A BRIDGE AND A LOOP AT EACH END.']);
    expect([rampJoins(rows).length, rampSplits(rows).map(s => s.roadEnd).sort()]).toEqual([12, [0, 0, 1, 1]]);
    expect([both.rows[0].ramp_length_start, both.rows[0].ramp_length_end]).toEqual([0, 0]);
  });

  it('ALL WAYS stays as high as it is where that is over the highway, and goes over it squarely where it comes to it at a slant', () => {
    const high = names('ALL WAYS', up, map(long), { height: 15 }), slanted = names('ALL WAYS', [[80, 200], [0, 2]]), path = raisedPath({ ...slanted.rows[0], id: 9 });
    expect([high.problem, raisedPath({ ...high.rows[0], id: 9 }).filter(p => p.z < 100).every(p => p.y === 15)]).toEqual([null, true]);
    expect(slanted.problem).toBeNull();
    expect(path[path.length - 1].x).toBeCloseTo(17.5, 0);
    // One gentle bend, not there and back.
    for (let i = 1; i < path.length; i++) expect(path[i].x).toBeLessThan(path[i - 1].x + .01);
  });

  it('ALL WAYS says what is wrong, and that NEAR SIDE needs less', () => {
    const problem = (line: Line, more: Partial<DrawnSettings> = {}, on = map(long)) => names('ALL WAYS', line, on, more).problem;
    expect(problem([[20, 110], [20, 2]])).toBe('NO ROOM FOR ITS RAMPS. START IT ABOUT 10 FARTHER AWAY, OR USE A SHORTER RAMP_LENGTH OR NEAR SIDE.');
    // Beside it they need room to widen, however short its slope is.
    expect([problem([[20, 105], [20, 2]], { ramp: 15 }), problem([[20, 112], [20, 2]], { ramp: 15 })]).toEqual([expect.stringMatching(/^NO ROOM FOR ITS RAMPS\. START IT ABOUT 5 /), null]);
    expect(problem([[-120, 200], [-120, 2]])).toBe('NO ROOM FOR ITS RAMPS THERE. END IT FARTHER FROM WHERE THE OTHER ONE COMES DOWN, OR USE NEAR SIDE.');
    expect(names('NEAR SIDE', [[-120, 200], [-120, 2]]).problem).toBeNull();
    expect(problem(up, { height: 20 })).toBe('ITS RAMPS WOULD BE TOO STEEP. SET HEIGHT CLOSER TO 8, OR USE NEAR SIDE.');
    expect(problem([[-90, 130], [60, 2]])).toMatch(/END IT MORE SQUARELY, OR USE NEAR SIDE\.$/);
    expect(problem([[-120, 200], [0, 2]])).toBe('ITS RAMPS WOULD RUN INTO EACH OTHER OR INTO IT. END IT MORE SQUARELY, OR USE NEAR SIDE.');
    // One of its near ramps would cross the road itself, both at one height.
    expect(problem([[-49, -181], [-118, -88], [-97, -40]], { ...HIGHWAY, height: 7.5, width: 5, ramp: 28 }, map(curved))).toMatch(/^ITS RAMPS WOULD RUN INTO EACH OTHER/);
    // On the inside of a tight bend.
    const arc = (r: number): Line => [[-240, r], ...Array.from({ length: 30 }, (_, i): [number, number] => [-r * Math.cos(Math.PI * i / 29), r - r * Math.sin(Math.PI * i / 29)]), [r, 200]];
    expect(problem([[0, -200], [0, -2]], {}, map(arc(70)))).toBe('IT MEETS THE OTHER ONE AT TOO SHARP A SLANT FOR RAMPS. END IT MORE SQUARELY, OR USE NEAR SIDE.');
    // Only the far side is taken there.
    const busy = save(map(long), make(map(long), [[20, -200], [20, -2]], STREET));
    expect(problem([[-20, 200], [-20, 2]], {}, busy)).toMatch(/^NO ROOM FOR ITS RAMPS THERE: OTHER RAMPS.*FARTHER ALONG, OR USE NEAR SIDE\.$/);
    // It can climb over a third road before its ramps, but not where they are.
    const third = (z: number) => save(map(long), make(map(long), [[-200, z], [240, z]], HIGHWAY));
    expect([problem([[20, 360], [20, 2]], {}, third(200)), problem([[20, 360], [20, 2]], {}, third(125))]).toEqual([null, expect.stringMatching(/^NO ROOM TO CLIMB OVER/)]);
  });

  it('AUTO is ALL WAYS where that fits, a little along if need be, or else NEAR SIDE', () => {
    const says = (line: Line, more: Partial<DrawnSettings> = {}, on = map(long)) => { const made = names('AUTO', line, on, more); return [made.problem, made.rows.length, made.says?.split('. ')[0]]; };
    expect(says(up)).toEqual([null, 5, 'AUTO: ALL WAYS FITS HERE']);
    expect(names('AUTO', up).rows).toEqual(names('ALL WAYS', up).rows);
    expect(says([[-108, 200], [-108, 2]])).toEqual([null, 5, 'AUTO: ALL WAYS FITS, A LITTLE ALONG FROM WHERE YOU ENDED IT']);
    expect(says([[-150, 200], [-150, 2]])).toEqual([null, 3, 'AUTO: NEAR SIDE FITS, A LITTLE ALONG FROM WHERE YOU ENDED IT']);
    expect(says([[20, 104], [20, 2]])).toEqual([null, 3, 'AUTO: NEAR SIDE FITS HERE']);
    // The end moves no more than it must, and the start not at all.
    const [road] = names('AUTO', [[-108, 200], [-108, 2]]).rows, start = names('ALL WAYS', [[-108, 200], [-108, 2]]).rows[0];
    expect(road.points[0].x).toBeCloseTo(start.points[0].x, 0);
    expect(road.points[road.points.length - 1].x).toBeGreaterThan(-109);
    expect(road.points[road.points.length - 1].x).toBeLessThan(-85);
    // With no room for either it says what NEAR SIDE needs.
    expect(names('AUTO', [[20, 70], [20, 2]])).toMatchObject({ problem: 'NO ROOM FOR ITS RAMPS. START IT ABOUT 20 FARTHER AWAY, OR USE A SHORTER RAMP_LENGTH.' });
    // Nor does it take what is too close to a third road, be it the road or its ramps.
    const stub = [...map(long), { id: 9, points: [{ x: 14, z: -14 }, { x: 26, z: -14 }], height: 16, width: 5, ramp_length: 0, ramp_length_start: 0, ramp_length_end: 0, pillar_spacing: 12 }];
    expect(names('ALL WAYS', up, stub).problem).toMatch(/^TOO CLOSE TO THE OVERPASS IT CROSSES/);
    expect(says(up, {}, stub)).toEqual([null, 5, 'AUTO: ALL WAYS FITS, A LITTLE ALONG FROM WHERE YOU ENDED IT']);
    const over = save(map(long), make(map(long), [[-200, -20], [240, -20]], { ...STREET, height: 16 }));
    expect(names('ALL WAYS', up, over).problem).toMatch(/TOO CLOSE|INTO ANOTHER ROAD/);
    expect(says(up, {}, over)).toEqual([null, 3, 'AUTO: NEAR SIDE FITS HERE']);
  });

  it('AUTO picks for each end of a road by itself, and makes no difference where there is no highway to meet', () => {
    const at = (z: number, short: Line): OverpassRow[] => save(map(long), make(map(long), short.map(([x]) => [x, z]) as Line, HIGHWAY));
    const both = names('AUTO', [[0, 328], [0, 2]], at(330, long));
    expect([both.problem, both.says]).toEqual([null, 'AUTO: ALL WAYS FITS HERE. EIGHT ONE-WAY RAMPS, EVERY WAY ON AND OFF, WITH A BRIDGE AND A LOOP AT EACH END.']);
    const mixed = names('AUTO', [[0, 328], [0, 2]], at(330, [[-140, 0], [140, 0]]));
    expect([mixed.problem, mixed.rows.length, mixed.says]).toEqual([null, 7, 'AUTO: NEAR SIDE AND ALL WAYS FIT HERE. SIX ONE-WAY RAMPS: EVERY WAY ON AND OFF AT ONE END, AND FOR THE SIDE IT COMES TO AT THE OTHER.']);
    // Too short between the two for all of it at both.
    const close = [158, 120].map(z => names('AUTO', [[0, z], [0, 2]], at(z + 2, long)));
    expect(close.map(made => [made.problem, made.rows.length])).toEqual([[null, 7], [null, 5]]);
    // Each end moves only if it must, and what won't do at the first is left out before the second is looked at.
    const short = at(330, [[-140, 0], [140, 0]]), along = 'AUTO: NEAR SIDE AND ALL WAYS FIT, A LITTLE ALONG FROM WHERE YOU ENDED IT', first = (line: Line) => { const made = names('AUTO', line, short); return [made.problem, made.says?.split('. ')[0]]; };
    expect(first([[85, 328], [85, 2]])).toEqual([null, along]);
    expect(first([[85, 2], [85, 328]])).toEqual([null, along.replace('NEAR SIDE AND ALL WAYS', 'ALL WAYS AND NEAR SIDE')]);
    expect(first([[0, 2], [100, 130], [100, 200], [0, 328]])).toEqual([null, 'AUTO: NEAR SIDE FITS, A LITTLE ALONG FROM WHERE YOU ENDED IT']);
    const far: Line = [[-100, 300], [100, 340]];
    expect(names('AUTO', far)).toEqual(names('NEAR SIDE', far));
    expect(make(map(long), up, STREET)).toEqual(names('NEAR SIDE', up));
  });

  it('tries the nearest place first, and moves only the end that is at the highway', () => {
    expect(tries.slice(0, 4)).toEqual([0, 8, -8, 16].map(by => ({ ways: 'ALL WAYS', by })));
    expect([tries.filter(t => t.ways === 'ALL WAYS').length, tries[11], tries[tries.length - 1]]).toEqual([11, { ways: 'NEAR SIDE', by: 0 }, { ways: 'NEAR SIDE', by: -80 }]);
    const line = spots([[0, 100], [0, 50], [0, 0]]), target = targetOf(line, 1, rampable(map(long)))!, other = targetOf([...line].reverse(), 0, rampable(map(long)))!;
    expect(moved(line, 1, target, 16).map(p => Math.round(p.x))).toEqual([0, 8, 16]);
    expect(moved([...line].reverse(), 0, other, 16).map(p => Math.round(p.x))).toEqual([16, 8, 0]);
  });

  it('is sound however it is drawn, with ALL WAYS and with AUTO, and no leg stands in a road below', () => {
    const random = seededRng(5), between = (a: number, b: number) => a + (b - a) * random();
    let all = 0, near = 0;
    for (const line of [long, curved]) for (const ways of [ALL, AUTO]) {
      const before = map(line);
      for (let k = 0; k < 10; k++) {
        const x = between(-140, 140), side = random() < .5 ? -1 : 1, z = line === curved ? -60 * Math.sin(Math.PI * (x + 260) / 520) ** 2 : 0;
        const drawn: Line = [[x + between(-90, 90), z + side * between(120, 260)], [x + between(-25, 25), z + side * between(35, 70)], [x, z + between(-3, 3)]];
        const made = make(before, random() < .5 ? drawn : drawn.reverse(), { ...ways, kind: random() < .5 ? 'STREET' : 'HIGHWAY', height: Math.round(between(10, 22)) / 2, width: Math.round(between(5, 10)), ramp: Math.round(between(30, 60)) }), name = JSON.stringify([ways.ways, drawn]);
        if (made.problem) continue;
        const rows = save(before, made), path = paths(rows), top = mapDecks(rows), four = made.rows.length === 5;
        if (four) all++; else near++;
        expect([rampJoins(rows).length, rampSplits(rows).length], name).toEqual(four ? [6, 2] : [2, 2]);
        path.forEach((p, i) => {
          if (i > 1) { expect(steepest(p), name).toBeLessThan(.21); for (const q of p.filter((_, n) => n % 3 === 1)) expect(Math.abs((deckAt(top, q.x, q.z, q.y + 2) ?? 99) - q.y - DECK_THICKNESS / 2), name).toBeLessThan(.12); }
          for (const q of path.slice(i + 1)) for (const { a, b } of crossings(courseOf(p), p, courseOf(q), q)) expect(Math.abs(courseOf(p).on(a).y - courseOf(q).on(b).y), name).toBeGreaterThan(4.9);
          const others = rows.filter((_, n) => n !== i), below = mapDecks(others), { at, on } = courseOf(p), legs = overpassLegs(p, rows[i].width, [], others, i > 1 ? 1 : 4);
          for (const s of legs.at) for (const way of legs.side ? [-1, 1] : [0]) { const { x, z } = at(s, way * legs.side); expect(deckAt(below, x, z, on(s).y - .5), name).toBeNull(); }
        });
      }
    }
    expect([all > 15, near > 2]).toEqual([true, true]);
  }, 20_000);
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
