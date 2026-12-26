import { describe, expect, it } from 'vitest';
import { sampleOverpassPath, type OverpassPoint } from '../../utils/overpassHelpers';
import { overpassLegs } from '../../utils/overpassLook';
import { generateCity } from '../index';
import { seededRng } from '../rng';
import type { Block, GenerateCityOptions, Obstacle, OverpassSpec, RawBuilding, RoadSegment } from '../types';
import { apart, footprintOf, standingOn } from '../v2/crossings/clearance';
import { planRamp, type Ramp } from '../v2/crossings/ramp';
import { rampMarkets } from '../v2/sites/rampMarket';

/** The markets between a highway and its ramps: a straight row of stalls for each, clear of everything. */

const road = (x1: number, z1: number, x2: number, z2: number, width = 5) => ({ x1, z1, x2, z2, width });
type Around = Parameters<typeof rampMarkets>[3];
const profile = { from: 26, to: 56, pitch: 5, rows: [9.8, 9.6, 9.4, 9.2], share: 1, least: 3, sidewalk: 1.5, headroom: 4 };

/** A highway from edge to edge with its four ramps at a street, turned as much as asked. */
function site(turn = 0) {
  const c = Math.cos(turn), s = Math.sin(turn), at = (x: number, z: number): [number, number] => [x * c - z * s, x * s + z * c];
  const strip = road(...at(-300, 0), ...at(300, 0), 14.8), street = road(...at(20, -300), ...at(20, 300), 7), boulevard = { ...strip, width: 9 };
  const ramps = ([[1, 1], [1, -1], [-1, 1], [-1, -1]] as const).map(([side, way]) => planRamp({ strip, height: 9, land: [0, 600], level: [83, 517] }, street, side, way,
    { width: 4.4, out: 16.5, foot: [8, 20], maxGrade: .18, headroom: 5, sidewalk: 1.5 }, { streets: [], buildings: [], water: [], outside: [] })!);
  const highway: OverpassSpec = { points: [{ x: strip.x1, z: strip.z1, look: { style: 'plain', sky: 0, banks: [0, 600], walk: false, lanes: 4 } }, { x: strip.x2, z: strip.z2 }], width: 14.8, height: 9, pillar_spacing: 20, ramp_length: 0 };
  return { strip, ramps, streets: [street, boulevard], decks: [highway, ...ramps.map(r => r.deck)], at };
}
const plan = (more: Partial<Around> = {}, changed: Partial<typeof profile> = {}, { strip, ramps, streets, decks } = site(), some = ramps) =>
  rampMarkets(some, strip, { ...profile, ...changed }, { streets, decks, buildings: [], reserved: [], water: [], ...more });
/** The ground under a part. An awning leans, and is shorter seen from above. */
const ground = (p: RawBuilding) => standingOn({ ...p, depth: p.depth * Math.cos(Number(p.rotation_x) || 0) });
const stalls = (market: RawBuilding[]) => market.filter(p => !p.parent_name);
const all = (markets: RawBuilding[][]) => markets.flatMap(stalls);

/** Where the map draws the legs of raised roads. */
const legs = (decks: OverpassSpec[], streets: RoadSegment[]) => decks.flatMap((d, i) => {
  const [a, b] = d.points as OverpassPoint[], l = Math.hypot(b.x - a.x, b.z - a.z), x = (b.x - a.x) / l, z = (b.z - a.z) / l;
  const path = sampleOverpassPath(d.points, { height: d.height, rampLength: d.ramp_length, rampLengthStart: d.ramp_length_start, rampLengthEnd: d.ramp_length_end });
  const { side, at } = overpassLegs(path, d.width, streets, decks.flatMap((o, id) => id === i ? [] : [{ id, ...o }]), a.look?.lanes);
  return at.flatMap(s => [-side, side].map(out => ({ x: a.x + x * s - z * out, z: a.z + z * s + x * out, width: 1.3, depth: 1.3, rotation: Math.atan2(-z, x) })));
});
/** How high a ramp's road is over a place, or far up beside it. */
const over = ({ deck }: Ramp, p: { x: number; z: number }) => {
  const [top, foot] = deck.points, l = Math.hypot(foot.x - top.x, foot.z - top.z), x = (top.x - foot.x) / l, z = (top.z - foot.z) / l, s = (p.x - foot.x) * x + (p.z - foot.z) * z;
  return Math.abs((p.z - foot.z) * x - (p.x - foot.x) * z) > deck.width / 2 || s < 0 || s > l ? Infinity : 9 * (s / l) ** 2 * (3 - 2 * s / l);
};
const corners = (o: Obstacle) => { const { x, z, axes: [u, v] } = standingOn(o); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({ x: x + a * u.x * u.radius + b * v.x * v.radius, z: z + a * u.z * u.radius + b * v.z * v.radius })); };

describe('the markets of a highway', () => {
  it('are one straight row of stalls at each ramp, from past the corner to where it is high', () => {
    const markets = plan();
    expect(markets).toHaveLength(4);
    for (const [i, market] of markets.entries()) {
      const row = stalls(market), out = i < 2 ? 1 : -1, way = i % 2 ? -1 : 1;
      expect(row.length).toBeGreaterThanOrEqual(5);
      expect(new Set(row.map(p => p.z.toFixed(3))).size).toBe(1);
      expect(row[0].z * out).toBeGreaterThan(9);
      expect(row[0].z * out).toBeLessThan(10);
      for (const p of row) expect([26, 31, 36, 41, 46, 51, 56]).toContain(Math.round((p.x - 20) * way));
    }
  });

  it('have an awning that leans down over the front, toward the street below, and a counter under some', () => {
    const { strip, ramps } = site(), markets = plan();
    const counters = markets.flat().filter(p => p.height === .8);
    expect(counters.length).toBeGreaterThan(2);
    expect(counters.length).toBeLessThan(all(markets).length);
    for (const [i, market] of markets.entries()) for (const p of market) {
      const box = stalls(market).find(s => s.temp_block_id === p.temp_block_id)!, side = Math.sign(ramps[i].link.z1 - strip.z1);
      if (p === box) { expect(p).toMatchObject({ y: 0, width: 3.6, depth: 2 }); expect(p.height).toBeGreaterThanOrEqual(2); expect(p.height).toBeLessThan(2.7); continue; }
      // Nearer to the middle of the road than the stall, and joined to it.
      expect((box.z - p.z) * side).toBeCloseTo(p.height === .8 ? 1.6 : 1.55);
      expect(p.x).toBeCloseTo(box.x);
      if (p.height === .8) continue;
      // Its high edge is at the top of the stall, and the low one half a unit under that.
      const drop = Math.sin(p.rotation_x as number) * p.depth, middle = p.y + p.height / 2;
      expect(middle + drop / 2).toBeCloseTo(box.height);
      expect(drop).toBeCloseTo(.5);
      expect(Math.cos(p.rotation_x as number) * p.depth).toBeCloseTo(1.1);
      // The low edge is the one toward the street.
      expect(Math.cos(p.rotation as number) * side).toBeCloseTo(-1);
    }
  });

  it('are buildings of their own that nobody has named, saved as any other', () => {
    const parts = plan().flat(), ids = parts.filter(p => !p.parent_name).map(p => p.temp_block_id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of parts) expect(p).toMatchObject({ name: 'MARKETS', shape: 'box', color: '', has_signage: 0, temp_block_id: expect.stringMatching(/^gen_stall_\d_\d$/) });
    // A stall comes before what belongs to it.
    parts.forEach((p, i) => { if (p.parent_name) expect(p.temp_block_id).toBe(parts[i - 1].temp_block_id); });
  });

  it.each([0, .3, -1.1, 2.5])('stand clear of the legs, the ramps and the streets with the highway turned by %s', turn => {
    const at = site(turn), { decks, streets, ramps } = at, parts = plan({}, {}, at).flat();
    expect(parts.length).toBeGreaterThan(30);
    const taken = [...legs(decks, streets).map(standingOn), ...streets.map(r => footprintOf(r, 1.5))];
    for (const p of parts) {
      expect(taken.every(o => apart(ground(p), o))).toBe(true);
      // Under a ramp only where there is room above the roof.
      for (const c of corners(p)) for (const r of ramps) expect(over(r, c)).toBeGreaterThan(p.y + p.height + .9);
    }
  });

  // This row is right beside the legs, which turn with their road.
  it.each([.4, Math.PI / 4])('are the same with the city turned by %s', turn => {
    const there = site(turn), row = { rows: [9.5] }, [flat, turned] = [plan({}, row), plan({}, row, there)].map(all);
    expect(flat.length).toBeGreaterThan(15);
    expect(turned).toHaveLength(flat.length);
    flat.forEach((p, i) => { const [x, z] = there.at(p.x, p.z); expect([turned[i].x, turned[i].z]).toEqual([expect.closeTo(x, 1), expect.closeTo(z, 1)]); });
  });

  it('leave out a stall where something is already there', () => {
    const one = (more: Partial<Around>) => stalls(plan(more, { rows: [9.6] })[0]), [first] = one({}), gone = (more: Partial<Around>) => one(more).every(p => Math.abs(p.x - first.x) > 1), full = one({}).length;
    const area: Block = { x: first.x, z: first.z, w: 2, d: 2 }, pool = { points: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({ x: first.x + a, z: first.z + b })) };
    expect(gone({})).toBe(false);
    for (const more of [{ buildings: [{ x: first.x, z: first.z, width: 2, depth: 2 }] }, { reserved: [area] }, { water: [pool] }] as Partial<Around>[]) {
      expect(gone(more)).toBe(true);
      expect(one(more)).toHaveLength(full - 1);
    }
    // Nothing of it reaches out of an area drawn by hand.
    const edge = first.x + 6, boundary = { points: [{ x: edge, z: -400 }, { x: 400, z: -400 }, { x: 400, z: 400 }, { x: edge, z: 400 }] };
    for (const p of plan({ boundary }).flat()) expect(p.x - p.width / 2).toBeGreaterThan(edge);
    // A street that passes under the ramp, with its sidewalks.
    const street = road(first.x + 10, -300, first.x + 10, 300), { streets } = site();
    for (const p of plan({ streets: [...streets, street] }).flat()) expect(Math.abs(p.x - street.x1) - p.width / 2).toBeGreaterThan(4);
  });

  it('stand in the row with the most places, and in the first of those', () => {
    const z = (rows: number[]) => Math.abs(stalls(plan({}, { rows })[0])[0].z);
    // Farther in it would stand among the legs, and farther out in the ramp.
    expect(z([14, 9.6, 8])).toBeCloseTo(9.6);
    expect(z([9.4, 9.6])).toBeCloseTo(9.4);
    // Enough fit in the first here, and more in the second.
    const row = (v: number) => stalls(plan({}, { rows: [v] })[0]).length;
    expect([row(10.3) >= 3, row(10.3) < row(9.6)]).toEqual([true, true]);
    expect(z([10.3, 9.6])).toBeCloseTo(9.6);
  });

  it('go by legs only where the map draws them', () => {
    // An older kind of bridge along the row has none. One with lanes has them, the first in its middle.
    const { decks } = site(), over = (look?: OverpassPoint['look']): OverpassSpec => ({ points: [{ x: -244, z: 9.6, look }, { x: 356, z: 9.6 }], width: 1, height: 14, pillar_spacing: 20, ramp_length: 0 });
    const count = (deck: OverpassSpec) => all(plan({ decks: [...decks, deck] })).length;
    expect(count(over())).toBe(all(plan()).length);
    expect(count(over({ style: 'plain', sky: 0, banks: [0, 600], walk: false, lanes: 1 }))).toBeLessThan(all(plan()).length);
  });

  it('are none where too few fit, or without a ramp', () => {
    expect(plan({}, { least: 8 })).toEqual([]);
    expect(plan({}, { share: 0 })).toEqual([]);
    expect(plan({}, {}, site(), [])).toEqual([]);
    // One ramp that has no room leaves the others theirs.
    expect(plan({ buildings: [{ x: 61, z: 10, width: 40, depth: 6 }] })).toHaveLength(3);
  });

  it('have gaps of their own, the same each time', () => {
    const some = plan({}, { share: .7 });
    expect(some).toEqual(plan({}, { share: .7 }));
    expect(all(some).length).toBeLessThan(all(plan()).length);
    expect(new Set(some.map(m => stalls(m).map(p => String(p.temp_block_id).split('_')[3]).join())).size).toBeGreaterThan(1);
  });
});

describe('in a whole city', () => {
  const city = (seed: number, options: Partial<GenerateCityOptions> = {}, w = 700, d = 560) => {
    const rng = seededRng(seed), made = generateCity({ min: { x: -w / 2, z: -d / 2 }, max: { x: w / 2, z: d / 2 } },
      { layout: 'METROPOLIS', sectionType: 'MIXED', overpassDensity: 'normal', overpasses: true, alleysEnabled: true, openCourts: true, streetLots: true, includeReport: true, ...options } as GenerateCityOptions, { roads: [], locations: [], waterBodies: [] }, rng);
    return { ...made, stalls: made.buildings.filter(b => String(b.temp_block_id).startsWith('gen_stall_')), next: rng() };
  };

  it.each([[5137, 'NONE'], [3014551171, 'RIVER'], [731, 'NONE']] as const)('they stand clear of all of it (seed %s, %s)', (seed, water) => {
    const { stalls: parts, buildings, roads, overpasses, report } = city(seed, { water });
    expect(parts.length).toBeGreaterThan(5);
    const others = [...buildings.filter(b => !parts.includes(b)), ...legs(overpasses, roads)].map(standingOn), streets = roads.map(r => footprintOf(r, 1.49));
    for (const p of parts) expect([...others, ...streets].filter(o => !apart(ground(p), o))).toEqual([]);
    // Past the corner, where the ramp has begun.
    const ramps = overpasses.map(o => o.points as OverpassPoint[]).filter(([p]) => p.look?.lanes === 1);
    for (const p of parts) {
      const [top, foot] = ramps[Number(String(p.temp_block_id).split('_')[2])], l = Math.hypot(top.x - foot.x, top.z - foot.z);
      expect(((p.x - foot.x) * (top.x - foot.x) + (p.z - foot.z) * (top.z - foot.z)) / l).toBeGreaterThan(4);
    }
    const markets = report!.find(r => r.label === 'Ramp markets')!;
    expect(markets.sites).toHaveLength(new Set(parts.map(p => String(p.temp_block_id).split('_')[2])).size);
  });

  it('they come with the highway only', () => {
    expect(city(5137, { overpasses: false }).stalls).toEqual([]);
    const small = city(5137, {}, 280, 280);
    expect(small.stalls).toEqual([]);
    expect(small.report!.some(r => r.label === 'Ramp markets')).toBe(false);
  });
});
