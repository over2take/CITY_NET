import { describe, expect, it } from 'vitest';
import { streetSurfaces } from '../junctions';
import { joinStreets, mapStreets } from '../joinedStreets';
import type { RoadSegment } from '../roadHelpers';

const road = (x1: number, z1: number, x2: number, z2: number, width = 9, joined = 0): RoadSegment => ({ x1, z1, x2, z2, width, joined });
/** A street, and the link of a ramp that comes to its middle at a slant. */
const street = road(0, -200, 0, 200), link = road(0, 0, 12, 20.8, 4);
const inside = (loops: { points: { x: number; z: number }[] }[], x: number, z: number) => loops.reduce((odd, { points }) => points.reduce((o, a, i) => {
  const b = points[(i + 1) % points.length];
  return (a.z > z) !== (b.z > z) && x < a.x + (z - a.z) / (b.z - a.z) * (b.x - a.x) ? !o : o;
}, odd), false);
/** How far along z the newer streets reach at this x. */
const reach = (streets: ReturnType<typeof mapStreets>, x = 0) => {
  const there = Array.from({ length: 801 }, (_, i) => i / 2 - 200).filter(z => inside(streets.joined!.curbs, x, z + .01));
  return there.length ? [there[0], there[there.length - 1]] : null;
};

describe('an older street with the link of a ramp', () => {
  it('is drawn as ever without one', () => {
    const roads = [street, road(-50, 0, 50, 0)];
    expect(mapStreets(roads, [], [])).toEqual(streetSurfaces(roads));
  });

  it('has no curb across the way in, and the rest of it stays as it was', () => {
    const made = mapStreets([street, link], [], [link]), { curbs, strips, lanes } = made.joined!;
    for (let d = 0; d < 23; d += .5) { expect(inside(curbs, d / 2, d * .866)).toBe(true); expect(inside(strips, d / 2, d * .866)).toBe(false); }
    const [from, to] = reach(made)!;
    expect(from).toBeLessThan(-6);
    expect(from).toBeGreaterThan(-40);
    expect(to).toBeGreaterThan(18);
    expect(to).toBeLessThan(50);
    // Nothing between the two parts, or drawn twice.
    expect(made.chains.map(({ points }) => points.map(p => Math.round(p.z)).sort((a, b) => a - b)).sort((a, b) => a[0] - b[0])).toEqual([[-200, Math.round(from)], [Math.round(to), 200]].map(l => l.map(z => expect.closeTo(z, -1))));
    // The sidewalks go on where the two parts meet: open there, with none across.
    for (const z of [from - .4, to + .4]) expect(inside(strips, 0, z)).toBe(false);
    // One way, so no line down its middle.
    expect(lanes.flatMap(l => l.points).every(p => Math.abs(p.x) < .01)).toBe(true);
  });

  it('takes a crossing near the link along, and leaves one farther off', () => {
    const close = road(-100, -25, 100, -25), far = road(-100, -120, 100, -120), made = mapStreets([street, close, far, link], [], [link]);
    expect(inside(made.joined!.curbs, 6, -25)).toBe(true);
    expect(inside(made.joined!.curbs, 60, -25)).toBe(false);
    expect(reach(made)![0]).toBeGreaterThan(-60);
    // All of it, not up to its middle.
    expect(reach(made)![0]).toBeLessThan(-30);
    expect(made.patches).toHaveLength(1);
    expect(made.patches[0].center).toEqual({ x: 0, z: -120 });
  });

  it('keeps the curb around the end of a street that ends there', () => {
    const open = (from: number) => mapStreets([road(0, from, 0, 200), link], [], [link]).joined!.walks.flatMap(l => l.open).filter(Boolean).length;
    expect([open(-200) - open(-8), open(-8) > 0]).toEqual([open(-8), true]);
  });

  it('takes no more of a street of many short pieces', () => {
    const pieces = Array.from({ length: 80 }, (_, i) => road(0, -200 + i * 5, 0, -195 + i * 5)), whole = reach(mapStreets([street, link], [], [link]))!, made = reach(mapStreets([...pieces, link], [], [link]))!;
    made.forEach((z, i) => expect(Math.abs(z - whole[i])).toBeLessThan(3));
  });

  it('is left alone by the link of a street that is not near it', () => {
    const newer = { ...street, x1: 100, x2: 100, joined: 1 }, there = { ...link, x1: 100, x2: 112, joined: 1 }, made = mapStreets([street, newer, there], [], [there]);
    expect([made.chains, made.patches]).toEqual([streetSurfaces([street]).chains, []]);
    // Which is drawn as before, but for the line on its link.
    const before = joinStreets([newer, there]);
    expect(made.joined!.curbs).toEqual(before.curbs);
    expect([before.lanes.length, made.joined!.lanes.length]).toEqual([3, 2]);
  });
});
