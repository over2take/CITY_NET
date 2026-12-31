// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { pointToSegmentDist, raisedPath, type OverpassRow } from '../../utils/overpassHelpers';
import type { Obstacle, RoadSegment } from '../types';
import { cutStreets, trimTails } from '../v2/crossings/cutStreets';
import { groundUnder, planCurvedHighway } from '../v2/crossings/curvedHighway';
import { rounded, waysAcross } from '../v2/crossings/wayAcross';

const road = (x1: number, z1: number, x2: number, z2: number, width = 5): RoadSegment => ({ x1, z1, x2, z2, width });
const at = (x: number, z: number) => ({ x, z });
const line = (points: { x: number; z: number }[]) => points.map(p => `${Math.round(p.x)}/${Math.round(p.z)}`).join(' ');
const roads = (list: RoadSegment[]) => list.map(r => [r.x1, r.z1, r.x2, r.z2].map(Math.round).join(' '));
const atEdge = (p: { x: number }) => Math.abs(p.x) > 299;

describe('the ways across', () => {
  const ways = (streets: RoadSegment[], more = {}) => waysAcross(streets, { least: 6, atEdge, span: 400, ...more });
  const straight = [road(-300, 0, 0, 0, 9), road(0, 0, 300, 0, 9)];

  it('follow the wide streets from edge to edge, the one with the fewest bends first', () => {
    const around = [road(0, 0, 100, 60, 7), road(100, 60, 300, 60, 7)];
    // Each from either end.
    expect(ways([...around, ...straight]).map(way => line(way[0].x < 0 ? way : [...way].reverse()))).toEqual([
      '-300/0 0/0 300/0', '-300/0 0/0 300/0', '-300/0 0/0 100/60 300/60', '-300/0 0/0 100/60 300/60',
    ]);
    // Narrow streets are none.
    expect(ways([straight[0], { ...straight[1], width: 5 }])).toEqual([]);
    expect(ways([straight[0], { ...straight[1], width: undefined }])).toEqual([]);
    // Nor is a piece with no length, and ends that are nearly at each other meet.
    expect(ways([straight[0], road(0, 0, 1, 0, 9), road(1.2, 0, 300, 0, 9)])).toHaveLength(2);
  });

  it('take no sharp corner, no way that is mostly around, and none that is too short', () => {
    const corner = (x: number) => [road(-300, 0, 0, 0, 9), road(0, 0, x, 200, 9), road(x, 200, 300, 200, 9)];
    expect(ways(corner(260)).length).toBe(2);
    expect(ways(corner(120)).length).toBe(0);
    expect([ways(straight, { span: 600 }).length, ways(straight, { span: 601 }).length]).toEqual([2, 0]);
    // It is not a way across where it comes to an edge and goes on.
    expect(ways([...straight, road(300, 0, 500, 0, 9)]).map(line)).not.toContain('-300/0 0/0 300/0 500/0');
  });

  it('do not go most of the way around the city, however wide the bend', () => {
    const arc = (turn: number) => Array.from({ length: 24 }, (_, i) => (i / 23 - .5) * turn).map(a => at(350 * Math.sin(a), 350 * Math.cos(a)));
    const along = (turn: number) => { const p = arc(turn), ends = [p[0], p[23]]; return ways(p.slice(1).map((q, i) => road(p[i].x, p[i].z, q.x, q.z, 9)), { atEdge: (q: { x: number; z: number }) => ends.some(e => Math.hypot(e.x - q.x, e.z - q.z) < 1) }).length; };
    expect([along(2.6), along(4)]).toEqual([2, 0]);
  });

  it('are the shortest where two are as straight, and the wide bend rather than the detour', () => {
    // The same two ends, once along a gentle bow and once with a kink in it.
    const bow = [road(-300, 0, 0, 20, 9), road(0, 20, 300, 0, 9)], kink = [road(-300, 0, 0, 160, 9), road(0, 160, 300, 0, 9)];
    expect(line(ways([...kink, ...bow])[0])).toBe('-300/0 0/20 300/0');
  });

  it('are rounded at each corner, as wide as there is room for', () => {
    const corner = [at(0, 0), at(100, 0), at(200, 100)], round = rounded(corner, 60);
    expect([line([round[0]]), line([round[round.length - 1]]), round.length]).toEqual(['0/0', '200/100', 11]);
    const from = Math.hypot(round[1].x - 100, round[1].z);
    expect(from).toBeCloseTo(60 * Math.tan(Math.PI / 8));
    // Never past the middle of a short piece.
    expect(Math.hypot(rounded(corner, 5000)[1].x - 100, 0)).toBeCloseTo(48);
    // Each point turns only a little, where the corner itself turned 45 degrees at once.
    const turns = round.slice(2).map((p, i) => { const [a, b] = [round[i], round[i + 1]], t = Math.atan2(p.z - b.z, p.x - b.x) - Math.atan2(b.z - a.z, b.x - a.x); return Math.abs(t); });
    expect(Math.max(...turns)).toBeLessThan(.15);
    // What is all but straight stays as it is.
    expect(rounded([at(0, 0), at(100, 0), at(200, 1)], 60)).toHaveLength(3);
  });
});

describe('streets in the way', () => {
  const low = Array.from({ length: 9 }, (_, i) => at(0, i * 2 - 8));

  it('are cut, and go back to the last street they meet', () => {
    const across = road(-100, 0, 100, 0), side = road(-30, 0, -30, 80);
    // To the side street on the left. On the right there is none, so that piece goes.
    expect(roads(cutStreets([across, side], low))).toEqual(['-100 0 -30 0', '-30 0 -30 80']);
    // However far back that is.
    expect(roads(cutStreets([across, road(-90, 0, -90, 80), road(70, -40, 70, 40)], low))).toEqual(['-100 0 -90 0', '70 0 100 0', '-90 0 -90 80', '70 -40 70 40']);
  });

  it('stay whole when they are to be kept, or nowhere near', () => {
    const across = road(-100, 0, 100, 0), far = road(-100, 60, 100, 60);
    expect(cutStreets([across, far], low, r => r === across)).toEqual([across, far]);
    const streets = [far], left = cutStreets(streets, low);
    expect(left[0]).toBe(far);
  });

  it('keep an end that was there before, even one that leads nowhere', () => {
    const stub = road(0, 0, 20, 0);
    expect(trimTails([stub], [stub])).toEqual([stub]);
    // An end that met something before, and nothing now: gone. One that is firm stays.
    const met = road(20, -20, 20, 20);
    expect(trimTails([stub], [stub, met])).toEqual([]);
    expect(trimTails([stub], [stub, met], r => r === stub)).toEqual([stub]);
    // It goes back to where another one crosses it, not only to ends.
    const crossing = road(8, -20, 8, 20);
    expect(roads(trimTails([stub, crossing], [stub, crossing, met]))).toEqual(['0 0 8 0', '8 -20 8 20']);
  });

  it('are done with once there is nothing to take off, where two end just over 1 apart', () => {
    const first = road(0, 0, 40, 0), second = road(40.9, .9, 40.9, 50), start = road(0, -30, 0, 30), end = road(20, 50, 60, 50), gone = road(40, 0, 80, 0);
    expect(trimTails([start, first, second, end], [start, first, second, end, gone, road(40.9, .9, 80, .9)])).toEqual([start, first, second, end]);
  });

  it('leave none behind that only led to one of them', () => {
    // The last one ended at the second, which ended at the one that is gone.
    const first = road(0, 0, 40, 0), second = road(40, 0, 40, 50), third = road(40, 50, 90, 50), start = road(0, -30, 0, 30), end = road(90, 20, 90, 80);
    expect(trimTails([start, second, third], [start, first, second, third, end])).toEqual([start]);
    // Nor a stub past the last street that crosses it.
    expect(roads(trimTails([start, road(0, 0, 60, 0), road(40, -9, 40, 9)], [start, road(0, 0, 60, 0), road(40, -9, 40, 9), road(60, 0, 60, 50)]))).toEqual(['0 -30 0 30', '0 0 40 0', '40 -9 40 9']);
  });
});

describe('the ground under it', () => {
  it('is in as few straight pieces as follow the bends', () => {
    expect(roads(groundUnder([at(0, 0), at(20, 0), at(40, .1), at(60, 0)], 14))).toEqual(['0 0 60 0']);
    const path = Array.from({ length: 40 }, (_, i) => at(60 * Math.sin(i / 25), 60 - 60 * Math.cos(i / 25))), ground = groundUnder(path, 14);
    expect(ground.length).toBeGreaterThan(3);
    expect(ground.length).toBeLessThan(15);
    expect(ground.every(r => r.width === 14)).toBe(true);
    for (const p of path) expect(Math.min(...ground.map(r => pointToSegmentDist(p.x, p.z, r.x1, r.z1, r.x2, r.z2)))).toBeLessThan(.3);
    expect(groundUnder([at(0, 0), at(0, 0)], 14)).toEqual([]);
  });
});

describe('a highway along bent streets', () => {
  const rims = [road(-300, -200, -300, 0), road(-300, 0, -300, 200), road(300, -200, 300, 80), road(300, 80, 300, 200)];
  const ways = [road(-300, 0, 0, 0, 9), road(0, 0, 300, 80, 9)], side = road(40, -150, 40, 150), near = road(-275, -100, -275, 100);
  const profile = { width: 14.8, height: 9, ramp: 60, radius: 70, least: 6, span: 400, atEdge, headroom: 5, foot: [6, 40] as [number, number], sidewalk: 1.5 };
  const plan = (streets: RoadSegment[] = [], around: Partial<Parameters<typeof planCurvedHighway>[4]> = {}, more = {}, bridges: RoadSegment[] = []) =>
    planCurvedHighway([...rims, ...ways, side, ...streets], ways, bridges, { ...profile, ...more }, { existing: { roads: [], locations: [] }, water: [], ...around });
  const box = (x: number, z: number, size = 4): Obstacle => ({ x, z, width: size, depth: size });

  it('runs above them in one piece, comes down at both edges and is up in between', () => {
    const { deck, links, center, ground } = plan()!, path = raisedPath({ ...deck, id: 1 } as OverpassRow);
    expect(deck).toMatchObject({ width: 14.8, height: 9, ramp_length_start: 60, ramp_length_end: 60 });
    expect(deck.points[0].highway).toBe(true);
    // Above the streets, but for the corner that is rounded off.
    for (const p of path) expect(Math.min(...ways.map(r => pointToSegmentDist(p.x, p.z, r.x1, r.z1, r.x2, r.z2)))).toBeLessThan(2.5);
    expect(Math.max(...path.map(p => p.y))).toBeCloseTo(9, 0);
    // From the street at the edge to where it leaves the ground, on both sides.
    expect(links).toHaveLength(2);
    const ends = [path[0], path[path.length - 1]].map(p => p.x), edges = links.map(r => Math.min(Math.abs(Math.abs(r.x1) - 300), Math.abs(Math.abs(r.x2) - 300)));
    expect(edges).toEqual([0, 0]);
    for (const x of ends) { expect(Math.abs(x)).toBeLessThan(294.5); expect(Math.abs(x)).toBeGreaterThan(280); }
    expect(ground.length).toBeGreaterThan(1);
    expect(Math.abs(center.x)).toBeLessThan(60);
  });

  it('takes a corner of the street in a wide bend', () => {
    const corner = [road(-300, 0, 0, 0, 9), road(0, 0, 300, 220, 9)];
    const { deck } = planCurvedHighway([...rims.slice(0, 2), ...corner], corner, [], profile, { existing: { roads: [], locations: [] }, water: [] })!, path = raisedPath({ ...deck, id: 1 } as OverpassRow);
    const radius = path.slice(2).map((r, i) => {
      const [p, q] = [path[i], path[i + 1]], turn = Math.atan2(r.z - q.z, r.x - q.x) - Math.atan2(q.z - p.z, q.x - p.x);
      return Math.hypot(r.x - p.x, r.z - p.z) / 2 / Math.max(1e-6, Math.abs(turn));
    });
    expect(Math.min(...radius)).toBeGreaterThan(45);
  });

  it('leaves the streets that pass below, and takes what is in the way of its ends', () => {
    const other = road(-60, -150, -60, 150), meets = [80, -80].map(z => road(-275, z, -200, z)), { streets } = plan([near, other, ...meets])!, left = roads(streets);
    for (const kept of [...rims, side]) expect(left).toContain(roads([kept])[0]);
    // The street under it, from the first one that still meets it to the last.
    const below = streets.filter(r => r.width === 9), xs = below.flatMap(r => [r.x1, r.x2]);
    expect([Math.min(...xs), Math.max(...xs)].map(Math.round)).toEqual([-60, 40]);
    // With only one that meets it, it leads nowhere.
    expect(plan([near])!.streets.some(r => r.width === 9)).toBe(false);
    // One across the low end is in two parts, each from the last street it meets.
    expect(left).not.toContain(roads([near])[0]);
    expect(streets.filter(r => Math.round(r.x1) === -275 && Math.round(r.x2) === -275)).toHaveLength(2);
  });

  it('has no place where something stands under it, or where its ends would be on an older street or in water', () => {
    const existing = (locations: Obstacle[], roads: RoadSegment[] = []) => !!plan([], { existing: { locations, roads } });
    expect([existing([box(-100, 0)]), existing([box(-100, 9)]), existing([box(-100, 11)])]).toEqual([false, false, true]);
    // An older street passes below, but not where it is low.
    expect([existing([], [road(-100, -50, -100, 50)]), existing([], [road(-270, -50, -270, 50)])]).toEqual([true, false]);
    const pool = (from: number, to: number) => [{ points: [at(from, -60), at(to, -60), at(to, 60), at(from, 60)] }];
    expect([plan([], { water: pool(-120, -60) }), plan([], { water: pool(-280, -250) })].map(Boolean)).toEqual([true, false]);
  });

  it('stays in an area drawn by hand, and takes the next way when the best has no room', () => {
    const inside = (z: number) => ({ points: [at(-301, -z), at(301, -z), at(301, 201), at(-301, 201)] });
    expect([plan([], { boundary: inside(5) }), plan([], { boundary: inside(-5) })].map(Boolean)).toEqual([true, false]);
    const other = [road(-300, 0, -150, 40, 7), road(-150, 40, 300, 80, 7)];
    const next = planCurvedHighway([...rims, ...ways, ...other], [...ways, ...other], [], profile, { existing: { roads: [], locations: [box(0, 0)] }, water: [] })!;
    expect(Math.min(...raisedPath({ ...next.deck, id: 1 } as OverpassRow).map(p => pointToSegmentDist(p.x, p.z, -150, 40, 300, 80)))).toBeLessThan(1);
    expect(next.center.z).toBeGreaterThan(40);
  });

  it('is the bridge where a bridge carries the street over water', () => {
    const banks = [road(-300, 0, -40, 0, 9), road(40, 0, 300, 0, 9)], bridge = road(-40, 0, 40, 0, 9), water = [{ points: [at(-30, -300), at(30, -300), at(30, 300), at(-30, 300)] }];
    const across = (bridges: RoadSegment[]) => planCurvedHighway([...rims, ...banks], banks, bridges, profile, { existing: { roads: [], locations: [] }, water });
    expect(across([])).toBeUndefined();
    expect(across([bridge])?.deck.points[0].highway).toBe(true);
  });

  it('starts farther in where the street at the edge takes more room, and nowhere past the most it may', () => {
    const start = (more = {}) => { const p = plan([], {}, more)?.deck.points[0]; return p && 300 - Math.max(Math.abs(p.x)); };
    expect(start()).toBeCloseTo(6);
    expect(start({ foot: [12, 40] })).toBeCloseTo(12);
    expect(start({ foot: [2, 4], sidewalk: 6 })).toBeUndefined();
  });
});
