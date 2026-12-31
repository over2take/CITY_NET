import { describe, expect, it } from 'vitest';
import { drawnOverpass } from '../drawnOverpass';
import { steepest, tightest } from '../drawnRamps';
import { mapStreets } from '../joinedStreets';
import { bridgeLandings, isHighway, parseOverpassPoints, raisedPath, type OverpassRow } from '../overpassHelpers';
import { isRamp, rampJoins } from '../ramps';
import { autoShape, shortBy, feetOf, linksOf, linksTo, linksWith, placedShapes, planShape, shapeCrossings, shapeUp, type Building, type Shape, type ShapeMap, type ShapeRoad, type Shaped } from '../rampShapes';

/** The shapes in DRAW_ROADS: ramps between a highway and what passes under it. */

type P = [number, number];
const line = (a: P, b: P, bow = 0) => Array.from({ length: 41 }, (_, i) => {
  const t = i / 40, long = Math.hypot(b[0] - a[0], b[1] - a[1]), out = bow * Math.sin(Math.PI * t) / long;
  return { x: a[0] + (b[0] - a[0]) * t - (b[1] - a[1]) * out, z: a[1] + (b[1] - a[1]) * t + (b[0] - a[0]) * out };
});
const raisedRoad = (a: P, b: P, { height = 8, width = 9, id = 1, bow = 0, kind = 'HIGHWAY' as 'HIGHWAY' | 'STREET' } = {}) =>
  ({ ...drawnOverpass(line(a, b, bow), { height, width, ramp: 50, kind }, { roads: [], overpasses: [] })!, id }) as OverpassRow;
const street = (points: { x: number; z: number }[], more: Partial<ShapeRoad> = {}): ShapeRoad[] => points.slice(1).map((p, i) => ({ id: 100 + i, x1: points[i].x, z1: points[i].z, x2: p.x, z2: p.z, width: 6, joined: 1, ...more }));
const highway = raisedRoad([-260, 0], [260, 0]), across = street([{ x: 0, z: 220 }, { x: 0, z: -220 }]), ends = street([{ x: 0, z: 220 }, { x: 0, z: 9 }]);
const plain: ShapeMap = { roads: across, overpasses: [highway] }, stop: ShapeMap = { roads: ends, overpasses: [highway] };
const two: ShapeMap = { roads: [], overpasses: [raisedRoad([-260, 0], [260, 0], { height: 14 }), raisedRoad([0, 260], [0, -260], { width: 8, id: 2 })] };
const box = (id: number, x: number, z: number, more: Partial<Building> = {}): Building => ({ id, x, z, y: 0, width: 8, depth: 8, height: 12, shape: 'box', ...more });
const only = (map: ShapeMap) => { const found = shapeCrossings(map); expect(found).toHaveLength(1); return found[0]; };
const plan = (map: ShapeMap, shape: Shape) => planShape(only(map), shape, map);
/** The map once it has been saved. */
const saved = (map: ShapeMap, made: Shaped): ShapeMap => ({
  ...map, overpasses: [...map.overpasses.filter(o => !made.goneRamps.includes(o.id)), ...made.rows.map((r, i) => ({ ...r, id: 50 + i, points: JSON.stringify(r.points) }))],
  roads: [...map.roads.filter(r => !made.goneRoads.includes(r)), ...made.roads.map((r, i) => ({ ...r, id: 500 + i }))],
});
const key = '0.0,0.0';

describe('where a shape can be', () => {
  it('is where a highway passes over a street, a street ends at one, or two highways cross', () => {
    expect([plain, stop, two].map(m => { const c = only(m); return [c.kind, [...c.shapes], c.key, +c.top.toFixed(2)]; })).toEqual([
      ['street', ['CLOVERLEAF', 'TWO LOOPS', 'DIAMOND'], key, 8.25], ['end', ['TRUMPET', 'NEAR SIDE'], key, 8.25], ['highway', ['CLOVERLEAF'], key, 14.25]]);
    // One that goes on under it for only a little ends there too.
    expect(only({ ...plain, roads: street([{ x: 0, z: 220 }, { x: 0, z: -12 }]) }).kind).toBe('end');
    expect(only({ ...plain, roads: street([{ x: 0, z: 220 }, { x: 0, z: -30 }]) }).kind).toBe('street');
  });

  it('is not at a road that is no highway, too low, too slanted, too far off or past its end', () => {
    const none = (map: ShapeMap) => expect(shapeCrossings(map)).toEqual([]);
    none({ ...plain, overpasses: [raisedRoad([-260, 0], [260, 0], { kind: 'STREET' })] });
    none({ ...plain, overpasses: [raisedRoad([-260, 0], [260, 0], { height: 4 })] });
    none({ ...plain, roads: street([{ x: -200, z: 60 }, { x: 200, z: -60 }]) });
    none({ ...plain, roads: street([{ x: 0, z: 220 }, { x: 0, z: 40 }]) });
    none({ ...plain, roads: street([{ x: 280, z: 220 }, { x: 280, z: -220 }]) });
    none({ roads: [], overpasses: [two.overpasses[1], raisedRoad([-260, 0], [260, 0], { height: 10 })] });
    none({ ...plain, roads: [] });
  });

  it('is one place where the street comes in many pieces, and not at a corner of one that ends beside another', () => {
    expect(shapeCrossings({ ...plain, roads: street(line([0, 220], [0, -220])) }).map(c => c.kind)).toEqual(['street']);
    // It joins a street that runs along the highway.
    expect(shapeCrossings({ ...stop, roads: [...ends, ...street([{ x: -100, z: 9 }, { x: 0, z: 9 }, { x: 100, z: 9 }])] })).toEqual([]);
  });
});

describe('each shape', () => {
  const count: Record<Shape, number> = { DIAMOND: 4, 'TWO LOOPS': 6, CLOVERLEAF: 8, 'NEAR SIDE': 2, TRUMPET: 4 };
  /** What has to hold for every shape anywhere: all its ramps meet the road above, go gently, and come down on a street. */
  const sound = (map: ShapeMap, shape: Shape, label: string) => {
    const made = plan(map, shape), rows = made.rows.map((r, i) => ({ ...r, id: 50 + i }) as OverpassRow), paths = rows.map(raisedPath), highways = shape === 'CLOVERLEAF' && !map.roads.length;
    expect([label, made.problem, rows.length, rows.every(isRamp)]).toEqual([label, null, count[shape], true]);
    // Every top beside the highway, and with two highways every foot as well.
    const joins = rampJoins([...map.overpasses, ...rows]);
    expect([label, joins.length]).toEqual([label, highways ? 16 : count[shape]]);
    // Its cars run the way the road beside it does: it begins where they leave that, and ends where they come onto it.
    expect([label, joins.filter(j => j.off !== (j.end === 0))]).toEqual([label, []]);
    expect(Math.max(...paths.map(steepest))).toBeLessThan(.2);
    expect(Math.min(...paths.map(tightest))).toBeGreaterThan(9);
    if (highways) { expect(made.roads).toEqual([]); return made; }
    // A link to each foot.
    const links = linksOf(rows, made.roads);
    expect([label, links.length]).toEqual([label, count[shape]]);
    for (const l of links) expect(only(map).low.course.seen(l.x1, l.z1).side).toBeCloseTo(0, 1);
    // They join their street as one: no two corners of its curbs cross anything else.
    expect(mapStreets([...map.roads, ...made.roads] as never, [...map.overpasses, ...rows].flatMap(bridgeLandings)).joined).toBeTruthy();
    return made;
  };

  it('meets the highway and the street, straight, bent, slanted, higher up, and from either side', () => {
    for (const [label, bow, slant, height, flip] of [['straight', 0, 0, 8, 1], ['slanted', 0, 20, 8, 1], ['the other way', 0, -30, 8, -1], ['bent', 25, 0, 8, 1], ['both', -30, 15, 8, -1], ['high', 0, 0, 14, 1]] as const) {
      const a = slant * Math.PI / 180, dx = Math.sin(a) * 220 * flip, dz = Math.cos(a) * 220 * flip, over = raisedRoad([-260, 0], [260, 0], { bow, height });
      for (const shape of ['DIAMOND', 'TWO LOOPS', 'CLOVERLEAF'] as const) sound({ roads: street(line([dx, dz], [-dx, -dz])), overpasses: [over] }, shape, `${label} ${shape}`);
    }
    for (const [label, slant, stops, flip] of [['ends before it', 0, .04, 1], ['under it', -20, -.05, -1], ['slanted', 20, .04, -1]] as const) {
      const a = slant * Math.PI / 180, dx = Math.sin(a) * 220 * flip, dz = Math.cos(a) * 220 * flip;
      for (const shape of ['NEAR SIDE', 'TRUMPET'] as const) sound({ roads: street([{ x: dx, z: dz }, { x: dx * stops, z: dz * stops }]), overpasses: [highway] }, shape, `${label} ${shape}`);
    }
    sound(two, 'CLOVERLEAF', 'two highways');
  });

  it('is one-way for traffic on the right: the way on goes up and the way off comes down', () => {
    const { rows } = plan(plain, 'DIAMOND'), way = rows.map(r => { const p = r.points; return [p[0].y! < p[p.length - 1].y! ? 'on' : 'off', p[p.length - 1].x > p[0].x ? 'east' : 'west', (p[0].z + p[p.length - 1].z) / 2 > 0 ? 'south' : 'north'].join(' '); });
    // Eastbound is the south side of the highway: off before the street, on after it. Westbound is the north.
    expect(way.sort()).toEqual(['off east south', 'off west north', 'on east south', 'on west north']);
    // On the ground only where there is a street, with a slope there.
    for (const r of rows) { const up = r.points[0].y! < 0; expect([r.ramp_length_start! > 0, r.ramp_length_end! > 0]).toEqual([up, !up]); }
  });

  it('is known again on the map as one thing', () => {
    const { rows } = plan(plain, 'TWO LOOPS'), there = rows.map((r, i) => ({ ...r, id: i, points: JSON.stringify(r.points) }));
    expect(placedShapes([highway, ...there]).map(p => [p.key, p.shape, p.ramps.length])).toEqual([[key, 'TWO LOOPS', 6]]);
    expect(there.some(isHighway)).toBe(false);
  });

  it('TRUMPET takes the street on under the highway', () => {
    const { roads } = plan(stop, 'TRUMPET'), on = roads.find(r => r.width === 6)!;
    expect([on.x1, on.z1, on.x2]).toEqual([0, 9, 0]);
    expect(on.z2).toBeLessThan(-12);
    expect(plan(stop, 'NEAR SIDE').roads.every(r => r.width === 4)).toBe(true);
  });

  it('has links like their street: joined, or not', () => {
    expect(plan(plain, 'DIAMOND').roads.every(r => r.joined === 1)).toBe(true);
    expect(plan({ ...plain, roads: street([{ x: 0, z: 220 }, { x: 0, z: -220 }], { joined: 0 }) }, 'DIAMOND').roads.some(r => 'joined' in r)).toBe(false);
  });
});

describe('what it says is wrong', () => {
  const says = (map: ShapeMap, shape: Shape) => plan(map, shape).problem;
  it('names the thing that is in the way', () => {
    expect(says({ ...plain, overpasses: [raisedRoad([-110, 0], [110, 0])] }, 'DIAMOND')).toMatch(/^NO ROOM FOR DIAMOND: THE HIGHWAY IS TOO SHORT\. IT NEEDS ABOUT \d+ MORE AT EACH END, AS THE MAP SHOWS, OR A SHORTER RAMP_LENGTH\.$/);
    expect(says({ roads: [], overpasses: [two.overpasses[0], raisedRoad([0, 110], [0, -110], { id: 2 })] }, 'CLOVERLEAF')).toMatch(/^NO ROOM FOR CLOVERLEAF: THE HIGHWAY IS TOO SHORT/);
    // Long enough, but it climbs over something there.
    const climbs = { ...highway, points: raisedPath(highway).map((p, i) => ({ ...p, y: 8 + 6 * Math.max(0, 1 - Math.abs(p.x - 75) / 20), ...(i ? {} : { ...parseOverpassPoints(highway.points)[0], y: 8 }) })) } as OverpassRow;
    expect(says({ ...plain, overpasses: [climbs] }, 'DIAMOND')).toBe('NO ROOM FOR DIAMOND: THE HIGHWAY HAS TO BE LEVEL ON BOTH SIDES OF THE CROSSING.');
    expect(says({ ...plain, roads: street([{ x: 0, z: 40 }, { x: 0, z: -40 }]) }, 'CLOVERLEAF')).toBe('NO ROOM FOR CLOVERLEAF: THE STREET IS TOO SHORT. DRAW IT LONGER.');
    expect(says({ ...plain, overpasses: [highway, raisedRoad([-60, 200], [-60, -200], { id: 3, kind: 'STREET', height: 3 })] }, 'CLOVERLEAF')).toBe('NO ROOM FOR CLOVERLEAF: IT WOULD RUN INTO ANOTHER RAISED ROAD.');
    const pool = [[-90, 20], [90, 20], [90, 90], [-90, 90]].map(([x, z]) => ({ x, z }));
    expect(says({ ...plain, water: [{ points: pool }] }, 'DIAMOND')).toBe('NO ROOM FOR DIAMOND: ITS RAMPS WOULD COME DOWN IN THE WATER.');
  });

  it('has no room beside another shape, and has with enough between', () => {
    const beside = (x: number) => { const next = street([{ x, z: 220 }, { x, z: -220 }], { id: 7 }), map = { overpasses: [raisedRoad([-400, 0], [400, 0])], roads: [...across, ...next] }, had = saved(map, shapeUp(map, { [key]: 'DIAMOND' })); return shapeUp(had, { [`${x.toFixed(1)},0.0`]: 'DIAMOND' }); };
    expect(beside(120).problem).toBe('NO ROOM FOR DIAMOND: IT WOULD RUN INTO ANOTHER RAISED ROAD.');
    expect(beside(170).problem).toBe('NO ROOM FOR DIAMOND: OTHER RAMPS, A JUNCTION OR A BRIDGE ARE IN THE WAY ON THE HIGHWAY.');
    expect(beside(240).problem).toBeNull();
  });
});

it('finds the link of a ramp, and none at a road that comes down to the street by itself', () => {
  const down = [{ x: 0, z: 0, y: 8 }, { x: 60, z: 0, y: -.2 }], road = { x1: 60, z1: 0, x2: 70, z2: 0, width: 4 }, row = (lanes: number) => ({ ...highway, points: down.map((p, i) => (i ? p : { ...p, look: { style: 'plain', sky: 0, banks: [0, 60], walk: false, lanes } })) }) as OverpassRow;
  expect([linksTo(feetOf([row(1)]), [road]), linksTo(feetOf([row(2)]), [road])]).toEqual([[road], []]);
});

describe('a highway that is too short', () => {
  const at = (from: number, to: number): ShapeMap => ({ ...plain, overpasses: [raisedRoad([from, 0], [to, 0])] });
  it('fits once it is as much longer as it says, and not a little before', () => {
    for (const shape of ['DIAMOND', 'CLOVERLEAF'] as const) {
      const made = plan(at(-100, 100), shape), more = Number(made.short!.match(/^(\d+) MORE AT EACH END$/)![1]);
      expect(plan(at(-100 - more, 100 + more), shape).problem).toBeNull();
      expect(plan(at(-100 - more + 12, 100 + more - 12), shape).short).toMatch(/^1?[05] MORE/);
    }
    // Up and right down again.
    const more = Number(plan(at(-40, 40), 'DIAMOND').short!.match(/^(\d+) MORE AT EACH END$/)![1]);
    expect([plan(at(-40 - more, 40 + more), 'DIAMOND').problem, plan(at(-28 - more, 28 + more), 'DIAMOND').short]).toEqual([null, expect.any(String)]);
    expect(plan(at(-300, 100), 'DIAMOND').short).toMatch(/ MORE AT ONE END$/);
  });

  it('is shown how far to go from its own ends, with the ramps it would have', () => {
    const { tried, short } = plan(at(-100, 100), 'DIAMOND'), more = Number(short!.match(/\d+/)![0]);
    expect([tried.ramps.length, tried.reach.length]).toEqual([4, 2]);
    expect(tried.reach.map(([a]) => Math.round(a.x)).sort((a, b) => a - b)).toEqual([-100, 100]);
    for (const [a, b] of tried.reach) { expect(Math.sign(b.x)).toBe(Math.sign(a.x)); expect(Math.abs(b.x) - Math.abs(a.x)).toBeGreaterThan(more - 6); expect(b.y).toBe(8); }
    expect(plan(plain, 'DIAMOND').tried).toEqual({ ramps: [], reach: [] });
  });

  it('is known before a shape is picked, and AUTO says the same', () => {
    expect([shortBy(only(at(-100, 100)), at(-100, 100)), shortBy(only(plain), plain)]).toEqual([expect.stringMatching(/ MORE AT EACH END$/), null]);
    const made = shapeUp(at(-100, 100), { [key]: 'AUTO' });
    expect([made.problem, made.tried.ramps.length, made.rows]).toEqual([expect.stringMatching(/^NO ROOM FOR DIAMOND: THE HIGHWAY IS TOO SHORT/), 4, []]);
    expect(shapeUp(at(-100, 100), { [key]: 'CLOVERLEAF' }).tried.ramps).toHaveLength(8);
  });
});

describe('what is in its way', () => {
  it('are the buildings it touches, by their whole, and not those inside a loop, under a high part or on a battle map', () => {
    const hits = (...buildings: Building[]) => plan({ ...plain, buildings }, 'CLOVERLEAF').hits, foot = plan(plain, 'CLOVERLEAF').rows[0].points[5];
    expect(hits(box(1, foot.x, foot.z), box(2, 120, 120))).toEqual([1]);
    expect(hits(box(1, foot.x, foot.z, { parent_id: 9 }))).toEqual([9]);
    expect(hits(box(1, foot.x, foot.z, { battle_map_id: 3 }), box(2, foot.x, foot.z, { shape: 'rhombus' }))).toEqual([]);
    const high = plan(plain, 'CLOVERLEAF').rows[0].points.find(p => p.y! > 7.5)!;
    expect(hits(box(1, high.x, high.z, { height: 5 }))).toEqual([]);
    expect(hits(box(1, high.x, high.z, { height: 5, y: 3 }))).toEqual([1]);
    // Turned, its corner reaches.
    const low = plan(plain, 'DIAMOND').rows[0].points[0], beside = (rotation: number) => plan({ ...plain, buildings: [box(1, low.x, low.z + 14, { width: 2, depth: 40, rotation })] }, 'DIAMOND').hits.length;
    expect([beside(0), beside(Math.PI / 2)]).toEqual([1, 0]);
  });

  it('are streets it comes down on, cut back on both sides, and not those it passes over', () => {
    const side = (z: number) => street([{ x: -90, z }, { x: 90, z }], { id: 300 }), made = plan({ ...plain, roads: [...across, ...side(52)] }, 'CLOVERLEAF');
    expect(made.cut.map(r => r.id)).toEqual([300]);
    const left = made.roads.filter(r => r.z1 === 52 && r.z2 === 52);
    // The bit between the ramps goes too.
    expect(left.map(r => Math.sign(r.x1 + r.x2))).toEqual([-1, 1]);
    expect(left.every(r => r.x2 - r.x1 >= 16 && r.width === 6 && r.joined === 1)).toBe(true);
    // Kept clear of every low part of a ramp.
    for (const p of made.rows.flatMap(r => r.points).filter(p => p.y! < 5)) for (const r of left) expect(Math.hypot(Math.max(r.x1 - p.x, p.x - r.x2, 0), Math.max(Math.abs(p.z - 52) - 3, 0))).toBeGreaterThan(2);
    expect(plan({ ...plain, roads: [...across, ...side(150)] }, 'CLOVERLEAF').cut).toEqual([]);
    // Another one that goes under the highway, where the ramps are high.
    const next = { ...plain, roads: [...across, ...street([{ x: 72, z: 220 }, { x: 72, z: -220 }], { id: 300 })] }, under = planShape(shapeCrossings(next)[0], 'DIAMOND', next);
    expect(under.rows.flatMap(r => r.points).some(p => Math.abs(p.x - 72) < 3)).toBe(true);
    expect(under.cut).toEqual([]);
    const short = street([{ x: -Math.abs(left[0].x2) - 12, z: 52 }, { x: 0, z: 52 }], { id: 300 });
    expect(plan({ ...plain, roads: [...across, ...short] }, 'CLOVERLEAF').roads.filter(r => r.z1 === 52 && r.z2 === 52)).toEqual([]);
  });
});

describe('the whole map with what was asked for', () => {
  it('has nothing new for nothing asked, or for what stands there', () => {
    expect(shapeUp(plain, {})).toMatchObject({ rows: [], roads: [], goneRamps: [], goneRoads: [], at: {}, problem: null });
    expect(shapeUp(plain, { [key]: 'NONE' }).at).toEqual({});
    const there = saved(plain, shapeUp(plain, { [key]: 'DIAMOND' }));
    expect(shapeUp(there, { [key]: 'DIAMOND' }).at).toEqual({});
    expect(shapeUp(plain, { '900.0,0.0': 'DIAMOND' }).at).toEqual({});
  });

  it('puts one down, swaps it for another, and takes it away with its links', () => {
    const first = shapeUp(plain, { [key]: 'CLOVERLEAF' }), there = saved(plain, first);
    expect([first.rows.length, first.roads.length, first.meets, first.at[key].shape]).toEqual([8, 8, [1], 'CLOVERLEAF']);
    expect(new Set(first.rows.map(r => r.id)).size).toBe(8);
    expect(first.rows.every(r => r.id <= -1000)).toBe(true);
    // Its links are no streets of their own to cross.
    expect(shapeCrossings(there).map(c => c.key)).toEqual([key]);
    const swap = shapeUp(there, { [key]: 'DIAMOND' });
    expect([swap.problem, swap.rows.length, swap.goneRamps.length, swap.goneRoads.length]).toEqual([null, 4, 8, 8]);
    const away = shapeUp(there, { [key]: 'NONE' }), after = saved(there, away);
    expect([away.at[key], after.overpasses, after.roads]).toEqual([{ shape: 'NONE', says: '', problem: null }, plain.overpasses, plain.roads]);
  });

  it('takes one away whose highway is gone', () => {
    const there = saved(plain, shapeUp(plain, { [key]: 'DIAMOND' })), left = { ...there, overpasses: there.overpasses.filter(o => o.id !== 1) };
    expect(shapeCrossings(left)).toEqual([]);
    expect(saved(left, shapeUp(left, { [key]: 'NONE' }))).toMatchObject({ overpasses: [], roads: plain.roads });
  });

  it('AUTO is the most that fits without touching anything', () => {
    const c = only(plain), auto = (more: Partial<ShapeMap>) => autoShape(c, { ...plain, ...more })?.shape;
    const inLoop = plan(plain, 'TWO LOOPS').rows[2].points, clover = plan(plain, 'CLOVERLEAF').rows;
    expect(auto({})).toBe('CLOVERLEAF');
    expect(auto({ roads: [...across, ...street([{ x: -90, z: 52 }, { x: 90, z: 52 }], { id: 300 })] })).toBe('DIAMOND');
    const spot = clover.flatMap(r => r.points).find(p => p.y! < 3 && ['TWO LOOPS', 'DIAMOND'].every(s => !plan({ ...plain, buildings: [box(1, p.x, p.z)] }, s as Shape).hits.length))!;
    expect(auto({ buildings: [box(1, spot.x, spot.z)] })).toBe('TWO LOOPS');
    expect(auto({ buildings: [0, 1, 2, 3].map(i => box(i, (i % 2 ? 1 : -1) * Math.abs(inLoop[30].x), (i < 2 ? 1 : -1) * Math.abs(inLoop[30].z), { width: 2, depth: 2 })) })).toBe('DIAMOND');
    expect(auto({ buildings: Array.from({ length: 40 }, (_, i) => box(i, -80 + i * 4, i % 2 ? 24 : -24, { height: 20 })) })).toBeUndefined();
    expect(shapeUp(plain, { [key]: 'AUTO' }).at[key].says).toMatch(/^AUTO: CLOVERLEAF FITS HERE\. EIGHT RAMPS/);
    const full = shapeUp({ ...plain, buildings: Array.from({ length: 40 }, (_, i) => box(i, -80 + i * 4, i % 2 ? 24 : -24, { height: 20 })) }, { [key]: 'AUTO' });
    expect([full.problem, full.rows]).toEqual(['AUTO: NO ROOM FOR RAMPS HERE. PICK A SHAPE TO SEE WHAT IS IN ITS WAY.', []]);
  });

  it('builds nothing that does not fit there, and says where it does', () => {
    const made = shapeUp(stop, { [key]: 'CLOVERLEAF' });
    expect([made.rows, made.problem]).toEqual([[], 'CLOVERLEAF IS FOR TWO ROADS THAT BOTH GO ON. HERE IT CAN BE TRUMPET OR NEAR SIDE.']);
    const near = { ...plain, roads: street([{ x: 0, z: 40 }, { x: 0, z: -40 }]) };
    expect(shapeUp(near, { [key]: 'CLOVERLEAF' })).toMatchObject({ rows: [], roads: [], problem: expect.stringMatching(/TOO SHORT/) });
  });

  it('counts the buildings with a name of their own, and cuts one street for two shapes once', () => {
    const at = plan(plain, 'DIAMOND').rows[0].points[0];
    expect(shapeUp({ ...plain, buildings: [box(1, at.x, at.z, { name: 'THE OLD CLINIC' }), box(2, at.x, at.z)] }, { [key]: 'DIAMOND' })).toMatchObject({ hits: [1, 2], named: 1 });
    const long = street([{ x: -200, z: 45 }, { x: 500, z: 45 }], { id: 300 })[0], roads = [...across, ...street([{ x: 300, z: 220 }, { x: 300, z: -220 }], { id: 200 }), long];
    const made = shapeUp({ roads, overpasses: [raisedRoad([-260, 0], [560, 0])] }, { [key]: 'CLOVERLEAF', '300.0,0.0': 'CLOVERLEAF' });
    expect([made.problem, made.goneRoads.map(r => r.id), new Set(made.rows.map(r => r.id)).size]).toEqual([null, [300], 16]);
    expect(made.roads.some(r => r.z1 === 45 && r.x1 < 300 - 30 && r.x2 > 300 + 30)).toBe(false);
  });
});

describe('the links of a shape', () => {
  it('go with the ramps they lead to, and the streets the city made with its own ramps stay', () => {
    const { overpasses, roads } = saved(plain, shapeUp(plain, { [key]: 'DIAMOND' })), ramps = overpasses.filter(isRamp);
    expect(linksWith([ramps[0].id], overpasses, roads)).toHaveLength(1);
    expect(linksWith(overpasses.map(o => o.id), overpasses, roads)).toHaveLength(4);
    const unmarked = overpasses.map(o => ({ ...o, points: JSON.stringify(parseOverpassPoints(o.points).map(p => ({ ...p, shape: undefined }))) }));
    expect(linksWith(unmarked.map(o => o.id), unmarked, roads)).toEqual([]);
  });
});
