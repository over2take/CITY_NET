// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { bridgeTowers } from '../../utils/bridgeTowers';
import { buildOverpassGeometry, sampleOverpassPath, type BridgeLook, type OverpassPoint } from '../../utils/overpassHelpers';
import { THEMES } from '../../theme/themes';
import { generateCity } from '../index';
import { metropolisLooks } from '../metropolis';
import { seededRng } from '../rng';
import type { GenerateCityResult, OverpassSpec, RoadSegment } from '../types';
import { bridgeSite, planLooks } from '../v2/crossings/looks';
import { bridgeFrame } from '../v2/crossings/styles';

const PROFILE = { sidewalk: 1.5, gatesUnder: 50, plainFrom: 170, near: 45, give: 12, lanes: 4 };
/** A bridge along x at z, with its middle at 0. */
const bridge = (length: number, z = 0, width = 6): OverpassSpec => {
  const start: OverpassPoint = { x: -length / 2, z, eased: true };
  return { points: [start, { x: length / 2, z }], width, height: 3, pillar_spacing: 16,
    ramp_length: length * .4, ramp_length_start: length * .4, ramp_length_end: length * .4 };
};
/** Water under a bridge, but for `bank` at each end. */
const under = (length: number, z = 0, bank = 4) => ({ points: [
  { x: bank - length / 2, z: z - 20 }, { x: length / 2 - bank, z: z - 20 }, { x: length / 2 - bank, z: z + 20 }, { x: bank - length / 2, z: z + 20 }] });
const road = (x1: number, z1: number, x2: number, z2: number, width = 6): RoadSegment => ({ x1, z1, x2, z2, width });
const block = (x: number, z: number, height: number, more = {}) => ({ x, z, width: 8, depth: 8, y: 0, height, ...more });
const lookOf = (span: OverpassSpec) => (span.points[0] as OverpassPoint).look!;
const plan = (spans: OverpassSpec[], more: Partial<Parameters<typeof planLooks>[1]> = {}, profile = PROFILE) =>
  planLooks(spans, { streets: [], buildings: [], water: spans.map(s => under(-2 * s.points[0].x, s.points[0].z)), ...more }, profile).map(lookOf);
const styles = (looks: BridgeLook[]) => looks.map(l => l.style);

describe('which bridge gets which look', () => {
  const four = [bridge(40), bridge(60, 100), bridge(110, 200), bridge(49, 300)];

  it('makes the longest a needle tower, short ones gates and the rest a cable tower', () => {
    expect(styles(plan(four))).toEqual(['gates', 'cable', 'needle', 'gates']);
    // Each preset sets its own lengths.
    expect(styles(plan(four, {}, { ...PROFILE, gatesUnder: 45 }))).toEqual(['gates', 'cable', 'needle', 'cable']);
    expect(styles(plan([bridge(50), bridge(90, 100)]))).toEqual(['cable', 'needle']);
  });

  it('has one landmark, however many are as long', () => {
    expect(styles(plan([bridge(40), bridge(40, 100)]))).toEqual(['needle', 'gates']);
    expect(styles(plan([bridge(30)]))).toEqual(['needle']);
    expect(plan([])).toEqual([]);
  });

  it('gives an overpass on dry land its lanes, and leaves it out of the count', () => {
    const [dry, wet] = plan([bridge(200), bridge(60, 100)], { water: [under(60, 100)] });
    expect(dry).toEqual({ style: 'plain', sky: 0, banks: [0, 200], walk: true, lanes: 4 });
    expect(plan([bridge(200)], { water: [] }, { ...PROFILE, lanes: 6 })[0].lanes).toBe(6);
    expect(wet.style).toBe('needle');
  });

  it('passes the landmark on when a street runs too close beside the longest', () => {
    // The needle's legs reach about 7 from the middle of the deck.
    const beside = (z: number, half = 20) => plan([bridge(60, 100), bridge(110)], { streets: [road(-half, z, half, z)] });
    expect(styles(beside(14))).toEqual(['cable', 'needle']);
    // Two cable towers still stand clear, one at each quarter.
    expect(styles(beside(9.5))).toEqual(['needle', 'cable']);
    // With no room anywhere, it stays plain.
    expect(styles(beside(9.5, 60))).toEqual(['needle', 'plain']);
    // It is a bridge all the same, and has no lanes.
    for (const look of beside(9.5, 60)) expect(look).not.toHaveProperty('lanes');
  });

  it('gives a short bridge a cable tower where its gates or their beams have no room', () => {
    const spans = [bridge(90, 100), bridge(40)];
    expect(styles(plan(spans))).toEqual(['needle', 'gates']);
    // Beside the deck, clear of both gates but not of the beam between them.
    expect(styles(plan(spans, { buildings: [block(8, 10, 4, { width: 2 })] }))).toEqual(['needle', 'cable']);
    expect(styles(plan(spans, { buildings: [block(8, 10.1, 4, { width: 2 })] }))).toEqual(['needle', 'gates']);
    // Across the bank, far past where a gate may step to.
    expect(styles(plan(spans, { streets: [road(-20, 8, 2, 8, 5)] }))).toEqual(['needle', 'plain']);
  });

  it('goes by how a building is turned', () => {
    // A long thin one that runs through the needle's leg, and its mirror image that doesn't.
    const turned = (rotation: number) => styles(plan([bridge(60)], { buildings: [block(-10, 13.85, 20, { width: 30, depth: 2, rotation })] }));
    expect([turned(.6), turned(-.6)]).toEqual([['plain'], ['needle']]);
  });

  it('is set up for METROPOLIS', () => {
    const spans = [bridge(110), bridge(49, 100), bridge(50, 200)], water = [under(110), under(49, 100), under(50, 200)];
    const around = { water, buildings: [block(0, 160, 77)], streets: [road(-24.5 + 11, 60, -24.5 + 11, 140, 4)] };
    const looks = metropolisLooks(spans, around, 1.5).map(lookOf);
    expect(looks).toEqual(planLooks(spans, around, PROFILE).map(lookOf));
    expect(styles(looks)).toEqual(['needle', 'plain', 'cable']);
    const closer = { ...around, streets: [road(-24.5 + 8, 60, -24.5 + 8, 140, 4)] };
    expect(metropolisLooks(spans, closer, 1.5).map(lookOf)).toEqual(planLooks(spans, closer, PROFILE).map(lookOf));
  });

  it('keeps towers off another bridge', () => {
    expect(styles(plan([bridge(100), bridge(60, 10)]))).toEqual(['plain', 'plain']);
    expect(styles(plan([bridge(100), bridge(60, 40)]))).toEqual(['needle', 'cable']);
  });
});

it('leaves a ramp as it came, and never makes it the landmark, however far over water', () => {
  const look: BridgeLook = { style: 'plain', sky: 0, banks: [0, 77], walk: false, lanes: 1 }, ramp = bridge(77, 100, 4.4), [start, end] = ramp.points;
  const spans = [{ ...ramp, points: [{ ...start, look }, end] }, bridge(60)];
  const planned = planLooks(spans, { streets: [], buildings: [], water: [under(77, 100), under(60)] }, PROFILE);
  expect(planned[0]).toEqual(spans[0]);
  expect(styles(planned.map(lookOf))).toEqual(['plain', 'needle']);
});

describe('a highway over water', () => {
  /** Up in the air at both ends, and wider than any other. */
  const high = (length: number, z = 0): OverpassSpec =>
    ({ ...bridge(length, z, 14.8), points: [{ x: -length / 2, z }, { x: length / 2, z }], height: 9, ramp_length: 0, ramp_length_start: 0, ramp_length_end: 0 });

  it('is a bridge with its lanes, and never a sidewalk', () => {
    expect(plan([high(60)])[0]).toMatchObject({ style: 'needle', walk: false, lanes: 4 });
    expect(plan([high(60)], {}, { ...PROFILE, lanes: 6 })[0].lanes).toBe(6);
    const beside = plan([bridge(60, 100), high(60)]);
    expect(beside.map(l => l.lanes)).toEqual([undefined, 4]);
    expect(beside.map(l => l.walk)).toEqual([true, false]);
  });

  it('is the landmark before any longer one, if a needle has room there', () => {
    expect(styles(plan([bridge(110, 100), high(60)]))).toEqual(['cable', 'needle']);
    expect(styles(plan([bridge(110, 100), high(60)], { streets: [road(-20, 13, 20, 13)] }))).toEqual(['needle', 'plain']);
  });

  it('stands on its legs over more water than a tower carries', () => {
    expect(styles(plan([high(169), bridge(60, 100)]))).toEqual(['needle', 'cable']);
    expect(plan([high(170), bridge(60, 100)]).map(l => [l.style, l.lanes])).toEqual([['plain', 4], ['needle', undefined]]);
  });

  it('says so to who asks for a sidewalk', () => {
    const at = (lanes?: number) => bridgeSite(high(60), { streets: [], buildings: [], water: [under(60)], raised: [] }, { sidewalk: 1.5, near: 45, give: 12, lanes });
    expect([at(4), at()].map(({ high: up, walk }) => [up, walk])).toEqual([[true, false], [false, true]]);
    expect(at(4).stand({ style: 'arches' }).look).toEqual({ style: 'arches', sky: 0, banks: [2.3, 57.7], walk: false, lanes: 4 });
    expect(at().stand({ style: 'arches' }).look).not.toHaveProperty('lanes');
  });
});

describe('where gates stand', () => {
  it('is by the water, or as far out over it as the street needs', () => {
    expect(plan([bridge(80), bridge(40, 100)])[1].banks).toEqual([2.3, 37.7]);
    expect(plan([bridge(80), bridge(40, 100)], { water: [under(80), under(40, 100, 9)] })[1].banks).toEqual([6.7, 33.3]);
    // The sidewalk of the street along the bank reaches .8 past the end of the deck.
    const banks = (x: number) => plan([bridge(80), bridge(40, 100)], { streets: [road(x, 60, x, 140)] })[1].banks;
    expect(banks(-23.7)).toEqual([3.3, 37.7]);
    expect(banks(23.7)).toEqual([2.3, 36.7]);
    // Past the end of the deck it takes no room.
    expect(banks(-24.6)).toEqual([2.3, 37.7]);
  });

  it('is the same with and without a sidewalk over the bridge', () => {
    // A street alongside, as far off as a gate reaches when there is a sidewalk between.
    const near = { streets: [road(-23, 110.2, -14, 110.2, 4)] };
    const open = plan([bridge(80), bridge(40, 100)], near)[1];
    expect(open.banks[0]).toBeGreaterThan(8);
    const shut = plan([bridge(80), bridge(40, 100)], { ...near, buildings: [block(10, 108, 9, { width: 2 })] })[1];
    expect([open.walk, shut.walk]).toEqual([true, false]);
    expect(shut.banks).toEqual(open.banks);
  });

  it('is nowhere on a bridge too short for two', () => {
    expect(styles(plan([bridge(13)]))).toEqual(['plain']);
    expect(styles(plan([bridge(14)]))).toEqual(['needle']);
  });
});

describe('the skyline around it', () => {
  const sky = (...buildings: Parameters<typeof planLooks>[1]['buildings']) => plan([bridge(60)], { buildings })[0].sky;

  it('is the top of the tallest building nearby', () => {
    expect(sky()).toBe(0);
    expect(sky(block(0, 50, 31.27), block(20, 40, 12))).toBe(31.3);
    // A tower on a podium counts from the ground.
    expect(sky(block(0, 50, 31), block(0, 50, 20, { y: 31 }))).toBe(51);
    expect(sky(block(0, 74, 90))).toBe(90);
    expect(sky(block(0, 76, 90))).toBe(0);
  });

  it('sets the height of the towers, within reason', () => {
    const tall = (style: BridgeLook['style'], at: number, length = 60) =>
      bridgeFrame({ style, sky: at, banks: [2.3, length - 2.3], walk: true }, length, 6, 1.5).tall;
    for (const style of ['needle', 'cable'] as const) {
      expect(tall(style, 60)).toBeCloseTo(30);
      expect(tall(style, 50)).toBeCloseTo(25);
      // No lower than .7 of its usual height, and no higher than twice.
      expect(tall(style, 1000) / tall(style, 0)).toBeCloseTo(2 / .7);
    }
    expect(tall('gates', 14)).toBeCloseTo(7);
    expect(tall('gates', 1000)).toBeCloseTo(7 * 2 ** .6);
    expect(tall('gates', 0)).toBeCloseTo(7 * .7 ** .6);
    expect([tall('needle', 0, 20), tall('cable', 0, 20), tall('plain', 100)]).toEqual([9.1, 7, 0].map(n => expect.closeTo(n)));
    // No higher than one can be set to by hand, on the longest bridges.
    expect([tall('needle', 1000, 169), tall('cable', 1000, 169)].every(n => n <= 120)).toBe(true);
    expect(tall('needle', 1000, 300)).toBe(120);
  });

  it('puts two towers on a long cable bridge and one on the rest', () => {
    const feet = (length: number) => bridgeFrame({ style: 'cable', sky: 0, banks: [4, length - 4], walk: true }, length, 6, 1.5).feet;
    expect(feet(90)).toEqual([45]);
    expect(feet(91)).toEqual([25.5, 65.5]);
  });
});

describe('the sidewalk over it', () => {
  const walk = (...buildings: Parameters<typeof planLooks>[1]['buildings']) => plan([bridge(60)], { buildings })[0].walk;

  it('goes over unless a building stands in the way', () => {
    // The deck is 3 to either side and the sidewalk 1.5 more.
    expect([walk(), walk(block(0, 8.6, 20)), walk(block(0, 8.4, 20))]).toEqual([true, true, false]);
    // Turned, a corner reaches farther than a side.
    expect([walk(block(0, 10, 20)), walk(block(0, 10, 20, { rotation: Math.PI / 4 }))]).toEqual([true, false]);
    // Under the deck there is room for what is lower than it, and less toward its ends.
    expect([walk(block(0, 7, 2.6)), walk(block(0, 7, 2.9)), walk(block(24, 7, 2.6))]).toEqual([true, false, false]);
    expect(walk(block(0, 7, 1, { y: 2 }))).toBe(false);
    // A long one goes by the lower end of the deck over it, not by the middle.
    expect([walk(block(10, 7, 1.7)), walk(block(10, 7, 1.7, { width: 34 }))]).toEqual([true, false]);
  });
});

describe('one bridge and the look asked for', () => {
  const ROOM = { sidewalk: 1.5, near: 45, give: 12 };
  const site = (more: Partial<Parameters<typeof bridgeSite>[1]> = {}, length = 60) => bridgeSite(bridge(length), { streets: [], buildings: [], water: [under(length)], raised: [], ...more }, ROOM);

  it('says how long it is, whether it crosses water and whether a sidewalk fits', () => {
    expect(site()).toMatchObject({ length: 60, wet: true, walk: true });
    expect(site({ water: [], buildings: [block(0, 8.4, 20)] })).toMatchObject({ wet: false, walk: false });
  });

  it('stands on the bridge as it is asked, between the banks', () => {
    for (const style of ['needle', 'gates', 'cable', 'arches', 'suspension'] as const) {
      expect(site().stand({ style })).toEqual({ look: { style, sky: 0, banks: [2.3, 57.7], walk: true }, problem: undefined });
    }
    expect(site().stand({ style: 'arches', tall: 22, walk: false }).look).toEqual({ style: 'arches', sky: 0, banks: [2.3, 57.7], walk: false, tall: 22 });
    expect(site().stand({ style: 'plain' })).toEqual({ look: { style: 'plain', sky: 0, banks: [0, 60], walk: true }, problem: undefined });
  });

  it('is looked at where it already stands, if it does', () => {
    // A post beside the deck, where the legs of a needle farther along would come down.
    const post = { buildings: [block(9, 7.2, 20, { width: 1, depth: 1 })] }, banks: [number, number] = [20, 57.7];
    expect(site(post).stand({ style: 'needle' })).toMatchObject({ look: { banks: [2.3, 57.7] }, problem: undefined });
    expect(site(post).stand({ style: 'needle', banks })).toMatchObject({ look: { banks }, problem: 'building' });
    expect(site().stand({ style: 'needle', banks })).toMatchObject({ look: { banks }, problem: undefined });
  });

  it('stands at the ends of one whose water is gone', () => {
    expect(site({ water: [] }).stand({ style: 'gates' })).toEqual({ look: { style: 'gates', sky: 0, banks: [2.3, 57.7], walk: true }, problem: undefined });
  });

  it('says what is in the way, a street before a building before another raised road', () => {
    const line = road(-30, 9, 30, 9), house = block(0, 9, 20, { width: 60, depth: 4 });
    const why = (more: Parameters<typeof site>[0], style: BridgeLook['style'] = 'gates') => site(more).stand({ style }).problem;
    expect(why({ streets: [line], buildings: [house], raised: [line] })).toBe('street');
    expect(why({ buildings: [house], raised: [line] })).toBe('building');
    expect(why({ raised: [line] })).toBe('raised');
    // A road with no length is nothing to be in the way of.
    expect(why({ streets: [road(0, 0, 0, 0)], raised: [road(0, 0, 0, 0)] })).toBeUndefined();
    // Two thirds of the way along, clear of every tower: only in the way of what runs all along the deck.
    const post = { buildings: [block(12, 5.9, 3, { width: 1, depth: 1 })] };
    expect((['gates', 'arches', 'suspension', 'needle', 'plain'] as const).map(style => why(post, style))).toEqual(['building', 'building', undefined, undefined, undefined]);
    expect(site({}, 11).stand({ style: 'arches' }).problem).toBe('short');
    expect(site({}, 11).stand({ style: 'plain' }).problem).toBeUndefined();
  });

  it('has no sidewalk pushed through a building, whatever its style', () => {
    const narrow = site({ buildings: [block(0, 8.4, 20)] });
    expect(narrow.stand({ style: 'plain' })).toMatchObject({ look: { walk: false }, problem: undefined });
    expect(narrow.stand({ style: 'plain', walk: true })).toMatchObject({ look: { walk: true }, problem: 'building' });
    expect(narrow.stand({ style: 'needle', walk: true }).problem).toBe('building');
  });

  it('is as tall as it is asked to be, or by the skyline and its length, and never too low', () => {
    const tall = (style: BridgeLook['style'], sky: number, asked?: number, banks: [number, number] = [5, 65]) => bridgeFrame({ style, sky, banks, walk: true, tall: asked }, 70, 6, 1.5).tall;
    expect((['gates', 'cable', 'needle', 'arches', 'suspension'] as const).map(style => [tall(style, 60, 33), tall(style, 60, 2)])).toEqual([[33, 5], [33, 7], [33, 9], [33, 5], [33, 6]]);
    expect(tall('plain', 60, 33)).toBe(0);
    // An arch is a fifth as high as it is long, a suspension bridge at least 8.
    expect([tall('arches', 24), tall('arches', 0), tall('arches', 1000)]).toEqual([12, 8.4, 24].map(n => expect.closeTo(n)));
    expect([tall('suspension', 1000), tall('suspension', 0, undefined, [0, 180])]).toEqual([16, .7 * 36 * 2.7 / 5].map(n => expect.closeTo(n)));
  });
});

describe('the plan', () => {
  it('changes nothing else about a bridge, and none of what it is given', () => {
    const spans = [bridge(60), bridge(40, 100)], copy = structuredClone(spans);
    const next = planLooks(spans, { streets: [], buildings: [], water: [under(60), under(40, 100)] }, PROFILE);
    expect(spans).toEqual(copy);
    expect(next.map(s => ({ ...s, points: s.points.map(({ x, z, eased }: OverpassPoint) => eased ? { x, z, eased } : { x, z }) }))).toEqual(copy);
    // It is saved with the bridge's points, and comes back as it was.
    expect(JSON.parse(JSON.stringify(next))).toEqual(next);
  });
});

/** Every piece of a drawn bridge, sampled along its edges. */
function drawn({ overpasses, roads }: GenerateCityResult, span: OverpassSpec) {
  const params = { height: span.height, width: span.width, rampLength: span.ramp_length,
    rampLengthStart: span.ramp_length_start, rampLengthEnd: span.ramp_length_end, pillarSpacing: span.pillar_spacing };
  const { pillars } = buildOverpassGeometry(span.points, params, roads, { otherOverpasses: overpasses.filter(o => o !== span) });
  const { solid } = bridgeTowers({ path: sampleOverpassPath(span.points, params), width: span.width, pillars, look: lookOf(span) }, THEMES.classic);
  const at = solid.getAttribute('position'), points: number[][] = [];
  for (let i = 0; i < at.count; i++) {
    const j = i % 3 < 2 ? i + 1 : i - 2, p = [at.getX(i), at.getY(i), at.getZ(i)], q = [at.getX(j), at.getY(j), at.getZ(j)];
    const n = Math.ceil(Math.hypot(...p.map((v, k) => q[k] - v)));
    for (let k = 0; k <= n; k++) points.push(p.map((v, c) => v + (q[c] - v) * k / (n || 1)));
  }
  return points;
}

describe('generated cities', () => {
  const inside = (p: number[], b: { x: number; z: number; width: number; depth: number; rotation?: number }, margin = -.02) => {
    const c = Math.cos(b.rotation ?? 0), s = -Math.sin(b.rotation ?? 0), x = p[0] - b.x, z = p[2] - b.z;
    return Math.abs(x * c + z * s) < b.width / 2 + margin && Math.abs(z * c - x * s) < b.depth / 2 + margin;
  };
  /** Those near enough to hold any of the points. A city has thousands of buildings, and trying each one ran out of time on CI. */
  const beside = <T extends { x: number; z: number; width: number; depth: number }>(points: number[][], things: T[]) => {
    const [x0, x1, z0, z1] = points.reduce(([a, b, c, d], [x, , z]) => [Math.min(a, x), Math.max(b, x), Math.min(c, z), Math.max(d, z)],
      [Infinity, -Infinity, Infinity, -Infinity]);
    return things.filter(({ x, z, width, depth }) => {
      const r = Math.hypot(width, depth) / 2;
      return x + r > x0 && x - r < x1 && z + r > z0 && z - r < z1;
    });
  };
  // A test for each city, so they don't run out of time on CI.
  for (const [i, water] of (['RIVER', 'LAKE', 'COAST'] as const).entries()) for (let k = 0; k < 3; k++) {
    // Most larger lakes are too wide for a bridge. These have one.
    const seed = water === 'LAKE' ? [215558, 425016, 1053390][k] : 6100 + 104729 * (3 * i + k), size = [240, 330, 420][k];
    it(`stands every tower clear of streets and buildings on ${water} (seed ${seed})`, () => {
      const city = generateCity({ min: { x: -size, z: -size * .8 }, max: { x: size, z: size * .8 } },
        { layout: 'METROPOLIS', sectionType: 'MIXED', water, overpassDensity: k ? 'heavy' : 'normal' }, { locations: [], roads: [] }, seededRng(seed));
      const length = (o: OverpassSpec) => Math.hypot(o.points[1].x - o.points[0].x, o.points[1].z - o.points[0].z);
      if (water !== 'COAST') expect(city.overpasses.length).toBeGreaterThan(0);
      const needles = city.overpasses.filter(o => lookOf(o).style === 'needle');
      expect(needles).toHaveLength(city.overpasses.length ? 1 : 0);
      for (const o of city.overpasses) {
        const look = lookOf(o);
        if (look.style !== 'plain') expect(length(o)).toBeLessThanOrEqual(length(needles[0]));
        const points = drawn(city, o);
        const streets = beside(points, city.roads.map(r => ({ x: (r.x1 + r.x2) / 2, z: (r.z1 + r.z2) / 2, width: Math.hypot(r.x2 - r.x1, r.z2 - r.z1),
          depth: (r.width ?? 4) + 3, rotation: -Math.atan2(r.z2 - r.z1, r.x2 - r.x1) })));
        const buildings = beside(points, city.buildings);
        expect(points.filter(p => p[1] < 2 && streets.some(r => inside(p, r))), `${look.style} on a street`).toEqual([]);
        expect(points.filter(p => buildings.some(b => p[1] > b.y && p[1] < b.y + b.height - .02 && inside(p, b))), `${look.style} in a building`).toEqual([]);
      }
    });
  }

  it('goes by what already stands on the map around a new city', () => {
    const city = (existing: { locations?: object[]; roads?: RoadSegment[] }) => generateCity({ min: { x: -170, z: -150 }, max: { x: 170, z: 150 } },
      { layout: 'METROPOLIS', sectionType: 'MIXED', water: 'RIVER', overpassDensity: 'normal' },
      { locations: [], roads: [], ...existing } as Parameters<typeof generateCity>[2], seededRng(1)).overpasses;
    const alone = city({}), i = alone.findIndex(o => lookOf(o).style === 'needle'), [a, b] = alone[i].points;
    const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, length = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / length, dz = (b.z - a.z) / length;
    const spots = (spans: OverpassSpec[]) => spans.map(o => o.points.map(p => [p.x, p.z]));
    const tower = city({ locations: [{ x: -180, z, width: 8, depth: 8, y: 0, height: 400 }] });
    expect([lookOf(alone[i]).sky < 100, lookOf(tower[i]).sky]).toEqual([true, 400]);
    // An old street alongside, where the needle's leg would stand.
    const beside = city({ roads: [road(x - dz * 9 - dx * 3, z + dx * 9 - dz * 3, x - dz * 9 + dx * 3, z + dx * 9 + dz * 3, 4)] });
    expect(lookOf(beside[i]).style).not.toBe('needle');
    for (const same of [tower, beside]) expect(spots(same)).toEqual(spots(alone));
  });

  it('leaves the bridges of the older layouts as they were', () => {
    const city = generateCity({ min: { x: -240, z: -200 }, max: { x: 240, z: 200 } },
      { layout: 'BSP', sectionType: 'MIXED', water: 'RIVER', overpassDensity: 'heavy' }, { locations: [], roads: [] }, seededRng(12));
    expect(city.overpasses.length).toBeGreaterThan(0);
    expect(city.overpasses.flatMap(o => o.points).filter(p => 'look' in p)).toEqual([]);
  });
});
