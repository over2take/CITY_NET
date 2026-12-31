import { describe, expect, it } from 'vitest';
import { drawnOverpass, drawnOverpasses, lanesFor, smoothLine } from '../drawnOverpass';
import { courseOf } from '../deckCourse';
import { savedOverpasses, type OverpassPoint, type OverpassRow } from '../overpassHelpers';
import { overpassLegs } from '../overpassLook';

type Spot = { x: number; z: number };
const gap = (a: Spot, b: Spot) => Math.hypot(b.x - a.x, b.z - a.z);
const long = (line: Spot[]) => line.slice(1).reduce((sum, p, i) => sum + gap(line[i], p), 0);
/** The tightest bend of a line: the radius it turns on. */
const tightest = (line: Spot[]) => Math.min(...line.slice(1, -1).map((b, i) => {
  const a = line[i], c = line[i + 2], turn = Math.abs(Math.atan2((b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x), (b.x - a.x) * (c.x - b.x) + (b.z - a.z) * (c.z - b.z)));
  return (gap(a, b) + gap(b, c)) / 2 / Math.max(turn, 1e-9);
}));
const bare = { roads: [], overpasses: [] };
const wide = { height: 8, width: 9, ramp: 50 };
const straight = [{ x: 0, z: 0 }, { x: 160, z: 0 }];

describe('a hand\'s line made smooth', () => {
  it('loses its shake and keeps its ends and its way', () => {
    const shaky = Array.from({ length: 101 }, (_, i) => ({ x: i * 2, z: i % 2 ? .8 : -.8 })), line = smoothLine(shaky, 8);
    expect(line[0]).toEqual(shaky[0]);
    expect(gap(line[line.length - 1], shaky[100])).toBeLessThan(1e-9);
    expect(Math.max(...line.slice(8, -8).map(p => Math.abs(p.z)))).toBeLessThan(.05);
    expect(long(line)).toBeLessThan(202);
  });

  it('has no bend tighter than it may, at a corner or where it turns back', () => {
    const corner = [{ x: 0, z: 0 }, { x: 80, z: 0 }, { x: 80, z: 80 }], back = [{ x: 0, z: 0 }, { x: 90, z: 0 }, { x: 90, z: 40 }, { x: 0, z: 40 }];
    for (const line of [corner, back]) for (const radius of [8, 14]) expect(tightest(smoothLine(line, radius))).toBeGreaterThan(radius * .9);
    // With no room to turn it is still a line, no longer than it was.
    const hairpin = smoothLine([{ x: 0, z: 0 }, { x: 90, z: 0 }, { x: 90, z: 3 }, { x: 0, z: 3 }], 14);
    expect(hairpin.every(p => Number.isFinite(p.x + p.z))).toBe(true);
    expect(long(hairpin)).toBeLessThan(183);
  });

  it('eases a tight corner and leaves the wide bend after it as it was', () => {
    const bend = Array.from({ length: 40 }, (_, i) => ({ x: 100 + 40 * Math.sin(i / 13), z: 40 - 40 * Math.cos(i / 13) }));
    const line = smoothLine([{ x: 30, z: 60 }, { x: 30, z: 0 }, ...bend], 14);
    const far = line.filter(p => p.x > 105 && p.z > 5 && p.z < 70);
    expect(far.length).toBeGreaterThan(20);
    for (const p of far) expect(Math.abs(gap(p, { x: 100, z: 40 }) - 40)).toBeLessThan(.5);
  });

  it('leaves a wide loop as wide as it was drawn', () => {
    const loop = Array.from({ length: 60 }, (_, i) => ({ x: 40 * Math.cos(i / 12), z: 40 * Math.sin(i / 12) }));
    const line = smoothLine(loop, 9);
    for (const p of line) expect(gap(p, { x: 0, z: 0 })).toEqual(expect.closeTo(40, 0));
  });
});

describe('an overpass drawn by hand with the look of 2.0', () => {
  it('has lanes for its width, and none where it is too narrow for walls', () => {
    expect([2.4, 4.9, 5, 8.4, 8.5, 10].map(lanesFor)).toEqual([undefined, undefined, 2, 2, 4, 4]);
    expect(drawnOverpass(straight, wide, bare)!.points[0]).toMatchObject({ x: 0, z: 0, eased: true, look: { style: 'plain', walk: false, lanes: 4, banks: [0, 160] } });
    expect(drawnOverpass(straight, { ...wide, width: 3 }, bare)!.points[0].look).not.toHaveProperty('lanes');
  });

  it('is saved with its height and width, one slope for both ends or one each', () => {
    expect(drawnOverpass(straight, wide, bare)).toMatchObject({ height: 8, width: 9, ramp_length: 50, ramp_length_start: 50, ramp_length_end: 50 });
    expect(drawnOverpass(straight, { ...wide, split: [30, 70] }, bare)).toMatchObject({ ramp_length: 50, ramp_length_start: 30, ramp_length_end: 70 });
  });

  it('starts at the end of a street near it, the nearest one', () => {
    const roads = [{ x1: -50, z1: 3, x2: -4, z2: 3 }, { x1: 1, z1: 1, x2: -40, z2: 1 }, { x1: 3, z1: 3, x2: 40, z2: 40 }];
    const { points } = drawnOverpass(straight, wide, { ...bare, roads })!;
    expect(points[0]).toMatchObject({ x: 1, z: 1 });
    expect(points[points.length - 1]).toMatchObject({ x: 160, z: 0 });
  });

  const other = (height: number): OverpassRow => ({ id: 7, points: [{ x: 160, z: -90 }, { x: 160, z: 90 }], height, width: 10, ramp_length: 20, pillar_spacing: 12 });
  it('stops at the edge of another road as high as it is, and stays up', () => {
    const made = drawnOverpass(straight, wide, { ...bare, overpasses: [other(8)] })!;
    expect(made).toMatchObject({ ramp_length_start: 50, ramp_length_end: 0 });
    expect(made.points[made.points.length - 1].x).toEqual(expect.closeTo(155, 0));
    const back = drawnOverpass([...straight].reverse(), { ...wide, split: [40, 60] }, { ...bare, overpasses: [other(8)] })!;
    expect(back).toMatchObject({ ramp_length_start: 0, ramp_length_end: 60 });
    expect(back.points[0].x).toEqual(expect.closeTo(155, 0));
  });
  it('comes down by itself where the other one is higher or lower', () => {
    for (const height of [4, 14]) expect(drawnOverpass(straight, wide, { ...bare, overpasses: [other(height)] })).toMatchObject({ ramp_length_end: 50 });
  });

  it('is none yet where its first steps still lie on the street it starts from, whichever way they go', () => {
    const roads = [{ id: 1, x1: -100, z1: 0, x2: 100, z2: 0, width: 8 }, { id: 2, x1: 0, z1: 0, x2: 0, z2: 100, width: 6 }];
    let made = 0;
    for (const kind of ['STREET', 'HIGHWAY'] as const) for (const [x, z] of [[-40, 3], [-40, 0], [3, 40], [1, 2], [99, 1]]) for (let way = 0; way < 6.28; way += .2) for (const far of [0, .5, 2, 5, 8, 12]) {
      const to = { x: x + Math.cos(way) * far, z: z + Math.sin(way) * far };
      made += drawnOverpasses([[{ x, z }, to]], { ...wide, kind }, { roads, overpasses: [] }).rows.length;
    }
    // Some are long enough to be one.
    expect(made).toBeGreaterThan(20);
  });

  it('is none where nothing was drawn but a click', () => {
    expect(drawnOverpass([{ x: 5, z: 5 }], wide, bare)).toBeNull();
    expect(drawnOverpass([{ x: 5, z: 5 }, { x: 5, z: 5 }], wide, bare)).toBeNull();
    expect(drawnOverpass([{ x: 5, z: 5 }, { x: 7, z: 5 }], wide, bare)).toBeNull();
  });

  it('is drawn as one smooth road around its bend, on legs beside a street below and never through its own ramp', () => {
    // Straight on, around in a ring, and out over its own ramp.
    const ring = Array.from({ length: 60 }, (_, i) => { const t = i / 59 * Math.PI * 1.5; return { x: 120 + 45 * Math.sin(t), z: 45 - 45 * Math.cos(t) }; });
    const loop = [{ x: 0, z: 0 }, ...ring, { x: 45, z: 20 }, { x: 45, z: -100 }];
    const row = { id: 1, ...drawnOverpass(loop, { ...wide, ramp: 90 }, bare)! }, [{ look, path }] = savedOverpasses([row], []);
    expect(look?.lanes).toBe(4);
    expect(long(path)).toEqual(expect.closeTo(long(row.points), -1));
    const { at: legs } = overpassLegs(path, 9, [], [], 4), own = path.filter(p => p.x < 85 && Math.abs(p.z) < 1);
    expect(legs.length).toBeGreaterThan(5);
    const over = path.map((p, i) => ({ p, s: i * long(path) / (path.length - 1) })).filter(({ s }) => s > 150).sort((a, b) => gap(a.p, { x: 45, z: 0 }) - gap(b.p, { x: 45, z: 0 }))[0];
    // It does pass over its own ramp, and there no leg comes down.
    expect(Math.min(...own.map(p => gap(p, over.p)))).toBeLessThan(6);
    const lowest = own.reduce((best, p) => (gap(p, over.p) < gap(best, over.p) ? p : best));
    expect(over.p.y - lowest.y).toBeGreaterThan(1);
    const { at: place } = courseOf(path), stand = legs.filter(s => s > 200).map(s => place(s, 0)).filter(q => q.x < 60);
    expect(stand.length).toBeGreaterThan(2);
    // Clear of its edge by a leg's own corner.
    expect(Math.min(...stand.map(q => Math.abs(q.z)))).toBeGreaterThan(4.5 + .9);
  });

  it('is on the points it is saved by, so it is the same after it is loaded', () => {
    const made = drawnOverpass([{ x: 0, z: 0 }, { x: 60, z: 0 }, { x: 60, z: 90 }], wide, bare)!;
    const again: OverpassPoint[] = JSON.parse(JSON.stringify(made.points));
    expect(savedOverpasses([{ id: 1, ...made, points: JSON.stringify(again) }], [])).toMatchObject([{ path: savedOverpasses([{ id: 1, ...made }], [])[0].path }]);
  });
});
