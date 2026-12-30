// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { BridgeLook, OverpassRow } from '../../utils/overpassHelpers';
import { rampJoins } from '../../utils/ramps';
import { drawnOverpasses } from '../../utils/drawnOverpass';
import { besideRamp, trafficDecks } from '../fromMap';
import { network } from '../network';

const look = (lanes: number): BridgeLook => ({ style: 'plain', sky: 0, banks: [0, 75], walk: false, lanes });
type Place = [number, number];
const row = (id: number, from: Place, to: Place, lanes: number | undefined, more: Partial<OverpassRow> = {}): OverpassRow => ({
  id, points: JSON.stringify([{ x: from[0], z: from[1], ...(lanes ? { eased: true, look: look(lanes) } : {}) }, { x: to[0], z: to[1] }]),
  height: 9, width: lanes === 1 ? 4.4 : 14.8, pillar_spacing: 20, ramp_length: 0, ramp_length_start: 0, ramp_length_end: lanes === 1 ? 75 : 0, ...more });
/** A ramp beside a highway that runs east along z = 0. They part at x = 0, and it starts to widen 30 before that. */
const ramp = (id: number, x: 1 | -1, z: 1 | -1, more: Partial<OverpassRow> = {}) => row(id, [x * -.616, z * 9.512], [x * 71.384, z * 30.512], 1, more);
const highway = (lanes: number | undefined = 4) => row(1, [-200, 0], [200, 0], lanes);
const at = (x: number, z: number) => ({ x: expect.closeTo(x), z: expect.closeTo(z) });

describe('the raised roads for the cars', () => {
  it('has them leave the outer lane beside a ramp, and come in on it, where it starts to widen', () => {
    const from = (x: 1 | -1, z: 1 | -1, lanes?: number) => besideRamp(rampJoins([highway(lanes), ramp(2, x, z)])[0], lanes ?? 2);
    expect(from(1, 1, 4)).toEqual(at(-30, 5.6));
    expect(from(-1, -1, 4)).toEqual(at(30, -5.6));
    expect(from(1, -1, 4)).toEqual(at(-30, -5.6));
    expect(from(-1, 1, 4)).toEqual(at(30, 5.6));
    // From a road with one lane each way.
    expect(from(1, 1)).toEqual(at(-30, 3.8));
  });

  it('cuts a highway where its ramps leave it, and a ramp goes one way', () => {
    const decks = trafficDecks([highway(), ramp(2, 1, 1), ramp(3, 1, -1), ramp(4, -1, 1)], []);
    const [a, b, c, off, on, other] = decks;
    expect(decks).toHaveLength(6);
    // Two across from each other leave it at one place.
    expect([a, b, c].map(d => [d.path[0].x, d.path[d.path.length - 1].x].map(x => Math.round(x)))).toEqual([[-200, -30], [-30, 30], [30, 200]]);
    expect([off.way, on.way, other.way]).toEqual([1, -1, -1]);
    const net = network([], decks), up = net.streets.find(s => s.way && s.lanes[0].dir === -1)!;
    expect(net.hubs.map(h => h.arms.length).sort()).toEqual([1, 1, 1, 1, 1, 3, 4]);
    expect(up.lanes[0].line[0].y).toBeLessThan(1);
    // Level all the way, its cars between the walls.
    for (const d of [a, b, c]) for (const [i, p] of d.path.entries()) expect([p.y, d.walls![i], d.lanes]).toEqual([expect.closeTo(9.38), 1, 4]);
  });

  it('leaves it at one place for two ramps across from each other, whichever way it runs', () => {
    for (let angle = 0; angle < 360; angle += 15) {
      const turn = (o: OverpassRow) => ({ ...o, points: JSON.stringify((JSON.parse(o.points as string) as { x: number; z: number }[]).map(p => {
        const a = angle * Math.PI / 180;
        return { ...p, x: p.x * Math.cos(a) - p.z * Math.sin(a), z: p.x * Math.sin(a) + p.z * Math.cos(a) };
      })) });
      const decks = trafficDecks([highway(), ramp(2, 1, 1), ramp(3, 1, -1)].map(turn), []);
      expect([decks.length, network([], decks).hubs.map(h => h.arms.length).sort()], String(angle)).toEqual([4, [1, 1, 1, 1, 4]]);
    }
  });

  it('goes on where a highway crosses water on a bridge of its own, and ends in the air where it stays up', () => {
    const pieces = [row(1, [-200, 0], [-20, 0], 4), row(2, [-20, 0], [60, 0], 4), row(3, [60, 0], [200, 0], 4, { ramp_length_end: 76 })], decks = trafficDecks(pieces, []);
    expect(decks).toHaveLength(1);
    expect(decks[0].ends).toEqual([expect.any(String), null]);
    expect(decks[0].path[0].y).toBeCloseTo(9.38);
    expect(decks[0].path[decks[0].path.length - 1].y).toBeCloseTo(.18);
    expect(decks[0].walls![decks[0].walls!.length - 1]).toBe(0);
    // The street under its high end has nothing to do with it.
    expect(network([{ x1: -230, z1: 0, x2: -200, z2: 0, width: 6 }], decks).streets).toHaveLength(2);
  });

  it('is cut where one drawn by hand joins it, on whichever piece of it that is', () => {
    const pieces = [row(1, [-200, 0], [-20, 0], 4), row(2, [-20, 0], [60, 0], 4), row(3, [60, 0], [200, 0], 4)].map(r => ({ ...r, ramp_length_start: 0, ramp_length_end: 0 }));
    for (const x of [-100, 20, 130]) {
      const side = row(4, [x, 7.4], [x, 150], 4, { width: 9, ramp_length: 50, ramp_length_start: 0, ramp_length_end: 50 });
      const decks = trafficDecks([...pieces, side], []);
      expect(decks).toHaveLength(3);
      const names = decks.map(d => d.ends!), name = names[0][1]!;
      expect(name).toMatch(/^cross /);
      expect([names[1][0], names[2]]).toEqual([name, [name, null]]);
      expect(decks[0].path[decks[0].path.length - 1]).toMatchObject(at(x, 0));
      expect(decks[2].path[0]).toMatchObject(at(x, 0));
    }
  });

  it('is cut at the same place around a bend', () => {
    const line = (points: Place[]) => points.map(([x, z]) => ({ x, z }));
    const { rows } = drawnOverpasses([line([[0, 0], [150, 0], [150, 150]]), line([[260, 100], [151, 100]])], { height: 8, width: 9, ramp: 30 }, { roads: [], overpasses: [] });
    const decks = trafficDecks(rows as OverpassRow[], []), end = (path: { x: number; z: number }[]) => path[path.length - 1];
    expect(decks).toHaveLength(3);
    for (const p of [end(decks[0].path), decks[1].path[0], end(decks[2].path)]) expect(p).toMatchObject({ x: expect.closeTo(150, 0), z: expect.closeTo(100, 0) });
  });

  it('is as the map draws it for a bridge from before 2.0, and nothing for one without a length', () => {
    const [bridge] = trafficDecks([row(1, [0, 0], [100, 0], undefined, { ramp_length: 30, ramp_length_start: null, ramp_length_end: null })], []);
    expect([bridge.lanes, bridge.ends, Math.max(...bridge.path.map(p => p.y))]).toEqual([undefined, [null, null], expect.closeTo(9.33)]);
    expect(trafficDecks([row(1, [5, 5], [5, 5], 4), { ...row(2, [0, 0], [9, 0], 4), points: '[]' }], [])).toEqual([]);
  });
});
