import { describe, expect, it } from 'vitest';
import { drawnOverpasses, type DrawnSettings } from '../drawnOverpass';
import { deckAt, mapDecks } from '../decks';
import { courseOf } from '../deckCourse';
import { DECK_THICKNESS, raisedPath, type OverpassRow } from '../overpassHelpers';
import { clearOf, deckPieces, raisedJunctions } from '../raisedJunctions';

const wide: DrawnSettings = { height: 8, width: 9, ramp: 50 };
type Line = [number, number][];
const spots = (line: Line) => line.map(([x, z]) => ({ x, z }));
/** Drawn one after the other, and saved. */
const drawn = (...lines: (Line | [Line, Partial<DrawnSettings>])[]) => lines.reduce<OverpassRow[]>((map, one, i) => {
  const [line, more] = (Array.isArray(one[0][0]) ? one : [one, {}]) as [Line, Partial<DrawnSettings>];
  const { rows } = drawnOverpasses([spots(line)], { ...wide, ...more }, { roads: [], overpasses: map });
  return [...map, { ...rows[0], id: i + 1 }];
}, []);
const problemOf = (map: OverpassRow[], line: Line, more: Partial<DrawnSettings> = {}) => drawnOverpasses([spots(line)], { ...wide, ...more }, { roads: [], overpasses: map }).problem;

const main: Line = [[-150, 0], [150, 0]], across: Line = [[0, -150], [0, 150]], into: Line = [[0, 150], [0, 1]];

describe('raised roads that meet', () => {
  it('join where one ends at the side of the other, whichever way it was drawn', () => {
    for (const line of [into, [...into].reverse()]) {
      const map = drawn(main, line), [j, ...more] = raisedJunctions(map);
      expect(more).toEqual([]);
      expect(j).toMatchObject({ through: 1, side: 2 });
      expect(Math.hypot(j.at.x, j.at.z)).toBeLessThan(.2);
      expect(j.mouths).toHaveLength(1);
      expect([j.from, j.to]).toEqual([expect.closeTo(150 - 9.5, 0), expect.closeTo(150 + 9.5, 0)]);
    }
  });

  it('join where they cross at the same height, and the one drawn later is the one in two parts', () => {
    const map = drawn(main, across), [j] = raisedJunctions(map);
    expect(j).toMatchObject({ through: 1, side: 2 });
    expect(j.mouths.map(m => m.hand).sort()).toEqual([-1, 1]);
    const pieces = deckPieces(2, raisedPath(map[1]), [j]);
    expect(pieces.map(p => p.joined)).toEqual([[false, true], [true, false]]);
    expect(pieces.map(p => p.mouths.length)).toEqual([1, 1]);
    // The other goes on in one, open on both sides and in its middle.
    const [whole, ...none] = deckPieces(1, raisedPath(map[0]), [j]);
    expect(none).toEqual([]);
    expect(whole.path).toBe(raisedPath(map[0]));
    expect(whole.open.map(o => [o.side, !!o.mouth]).sort()).toEqual([[-1, true], [0, false], [1, true]]);
  });

  it('go through on the wider one', () => {
    expect(raisedJunctions(drawn([main, { width: 5 }], across))[0]).toMatchObject({ through: 2, side: 1 });
  });

  it('take the height of the other within half a step, and else one goes over', () => {
    const near = drawn(main, [across, { height: 8.4 }]);
    expect(near[1].height).toBe(8);
    expect(raisedJunctions(near)).toHaveLength(1);
    expect(raisedJunctions(drawn(main, [across, { height: 13 }]))).toEqual([]);
  });

  it('leaves two that crossed at the same height before as they were', () => {
    const plain = drawn(main, across).map(row => ({ ...row, points: (row.points as object[]).map(p => ({ ...p, joins: undefined })) }) as OverpassRow);
    expect(raisedJunctions(plain)).toEqual([]);
  });

  it('has a mouth without a gap or a step: from the edge of one road, around rounded corners, to the other', () => {
    const slanted: Line = [[90, 150], [1, 1]], bend: Line = [[-120, 90], [-40, 20], [0, 0], [40, 20], [120, 90]];
    for (const [one, other] of [[main, into], [main, slanted], [bend, into], [bend, across]]) {
      const map = drawn(one, other), [j] = raisedJunctions(map), [a, b] = [j.through, j.side].map(id => courseOf(raisedPath(map[id - 1])));
      for (const { mouth: { rows, edges }, s } of j.mouths) {
        for (const p of rows[0]) expect(Math.abs(Math.abs(a.seen(p.x, p.z).side) - 4.5)).toBeLessThan(.03);
        const end = rows[rows.length - 1].map(p => b.seen(p.x, p.z));
        for (const p of end) expect(p.s).toBeCloseTo(s, 1);
        expect(end.map(p => Math.abs(p.side)).filter(n => n > 4.4)).toHaveLength(2);
        for (const { line, inward } of edges) {
          // It never turns sharply, and the road is on the side it says.
          const course = courseOf(line.map(p => ({ ...p, y: 0 })));
          for (let i = 1; i < course.ways.length; i++) expect(course.ways[i].x * course.ways[i - 1].x + course.ways[i].z * course.ways[i - 1].z).toBeGreaterThan(.85);
          const middle = rows[7][3];
          expect(Math.sign(course.seen(middle.x, middle.z).side)).toBe(inward);
        }
      }
    }
  });

  it('carries whoever stands on a rounded corner', () => {
    const map = drawn(main, into), top = 8 + DECK_THICKNESS / 2;
    // Just outside both roads, in the corner between them.
    expect(deckAt(mapDecks(map), 5, 5)).toBeCloseTo(top);
    expect(deckAt(mapDecks([map[0]]), 5, 5)).toBeNull();
    expect(deckAt(mapDecks(map), 12, 12)).toBeNull();
  });

  it('has no lamp in it', () => {
    const [j] = raisedJunctions(drawn(main, across));
    expect([150, 130, 160, 170].map(clearOf(1, [j]))).toEqual([false, true, false, true]);
    expect([150, 120].map(clearOf(2, [j]))).toEqual([false, true]);
    expect(clearOf(3, [j])(150)).toBe(true);
  });
});

describe('what the page says of where one crosses another', () => {
  it('nothing where they join, or one goes well over or under', () => {
    const map = drawn(main);
    expect(problemOf(map, across)).toBeNull();
    expect(problemOf(map, into)).toBeNull();
    expect(problemOf(map, across, { height: 13 })).toBeNull();
    expect(problemOf(drawn([main, { height: 13 }]), across)).toBeNull();
    // Far down its own slope, on the street.
    expect(problemOf(map, [[0, 3], [0, 200]], { height: 20 })).toBeNull();
  });

  it('how high it has to be where it is too close', () => {
    expect(problemOf(drawn(main), across, { height: 10 })).toMatch(/^TOO CLOSE .* HEIGHT TO 13 OR MORE TO GO OVER IT, OR TO 8 TO JOIN IT\./);
    expect(problemOf(drawn([main, { height: 10 }]), across)).toMatch(/HEIGHT TO 15 OR MORE .* OR TO 10 TO JOIN IT/);
    const legacy: OverpassRow = { id: 1, points: spots(main), height: 8, width: 4, ramp_length: 20, pillar_spacing: 12 };
    expect(problemOf([legacy], across)).toMatch(/HEIGHT TO 13 OR MORE TO GO OVER IT\. /);
  });

  it('that it can not join on a slope, at a slant, or beside another junction', () => {
    const slope: Line = [[-115, -150], [-115, 150]], slant: Line = [[-150, -40], [150, 40]];
    expect(problemOf(drawn(main), slant)).toMatch(/^IT CAN'T JOIN/);
    expect(problemOf(drawn(main), slope)).toMatch(/^IT CAN'T JOIN|^TOO CLOSE/);
    expect(problemOf(drawn(main, across), [[14, 150], [14, 1]])).toMatch(/^IT CAN'T JOIN/);
    // The one that was there stays.
    expect(raisedJunctions(drawn(main, across, [[14, 150], [14, 1]])).map(j => j.side)).toEqual([2]);
  });

  it('counts those drawn together with it, and names those already there that are joined', () => {
    const { rows, joined, problem } = drawnOverpasses([main, across].map(spots), wide, { roads: [], overpasses: [] });
    expect([rows.map(r => r.id), joined, problem]).toEqual([[-1, -2], [], null]);
    expect(drawnOverpasses([spots(across)], wide, { roads: [], overpasses: drawn(main) }).joined).toEqual([1]);
    expect(drawnOverpasses([main, [[-150, -40], [150, 40]] as Line].map(spots), wide, { roads: [], overpasses: [] }).problem).toMatch(/^IT CAN'T JOIN/);
    expect(drawnOverpasses([spots(across)], { ...wide, height: 14 }, { roads: [], overpasses: drawn(main) }).joined).toEqual([]);
  });
});
