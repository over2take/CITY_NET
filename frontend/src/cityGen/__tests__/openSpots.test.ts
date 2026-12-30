import { describe, expect, it } from 'vitest';
import { generateCity } from '../index';
import { seededRng } from '../rng';
import type { GenerateCityOptions, RawBuilding } from '../types';
import { pointInPolygon } from '../water';
import { resolveDetails } from '../v2/details/detailSettings';
import { filler, FILLERS, type FillerKind, type FillerRoom } from '../v2/sites/fillers';
import { openSpots } from '../v2/sites/openSpots';
import { siteCatalog } from '../v2/sites/siteCatalog';

/** Landing pads, food courts, unfinished towers, tanks, container homes, ball courts and holo globes on what a finished city leaves open. */

type Point = { x: number; z: number };
type Around = Parameters<typeof openSpots>[2];
const kinds = Object.keys(FILLERS) as FillerKind[];
const looks = kinds.flatMap(kind => FILLERS[kind].looks.map((l, look) => ({ kind, look, name: l.name })));

/** The corners of a part as the map turns it: around itself, then toward `z`, then along its own length. */
const corners = (p: RawBuilding) => {
  const [y, x, z] = [p.rotation ?? 0, p.rotation_x ?? 0, p.rotation_z ?? 0], out: (Point & { y: number })[] = [];
  for (const i of [-.5, .5]) for (const j of [-.5, .5]) for (const k of [-.5, .5]) {
    const a = i * p.width, b = j * p.height, c = k * p.depth;
    const a1 = a * Math.cos(z) - b * Math.sin(z), b1 = a * Math.sin(z) + b * Math.cos(z), b2 = b1 * Math.cos(x) - c * Math.sin(x), c2 = b1 * Math.sin(x) + c * Math.cos(x);
    out.push({ x: p.x + a1 * Math.cos(y) + c2 * Math.sin(y), y: p.y + p.height / 2 + b2, z: p.z - a1 * Math.sin(y) + c2 * Math.cos(y) });
  }
  return out;
};
const reachOf = (parts: RawBuilding[]) => {
  const all = parts.flatMap(corners);
  return { u: Math.max(...all.map(p => Math.abs(p.x))), v: Math.max(...all.map(p => Math.abs(p.z))), low: Math.min(...all.map(p => p.y)), left: Math.min(...all.map(p => p.x)), right: Math.max(...all.map(p => p.x)) };
};
const room = (w: number, d: number, more: Partial<FillerRoom> = {}): FillerRoom => ({ w, d, rng: seededRng(w * 31 + d), tall: 40, ends: [0, 0], swing: () => ({ turn: 0, reach: 24 }), ...more });
const east = { x: 1, z: 0 }, middle = { x: 0, z: 0 };
const make = (kind: FillerKind, look: number, r: FillerRoom) => filler(kind, look, r, middle, east, 'spot');

describe('what stands on an open spot', () => {
  it.each(looks)('$name keeps to its spot at every size, stands on the ground, and is one structure', ({ kind, look }) => {
    for (let w = 18; w <= 66; w += 4) for (let d = 18; d <= Math.min(w, 42); d += 4) {
      const all = make(kind, look, room(w, d)), where = `${w} x ${d}`;
      expect(all.length, where).toBeGreaterThan(10);
      expect(all.length, where).toBeLessThan(230);
      expect(all.every(p => p.width > 0 && p.depth > 0 && p.height > 0 && p.temp_block_id === 'spot' && p.name === FILLERS[kind].name), where).toBe(true);
      expect(all.map(p => p.parent_name), where).toEqual(all.map((_, i) => i ? 'ROOT' : undefined));
      // Only a crane's arm may hang out over what is next to it, well above the ground.
      const { u, v, low } = reachOf(kind === 'tower' ? all.filter(p => p.y < 14) : all);
      expect(u, where).toBeLessThanOrEqual(w / 2 + .5);
      expect(v, where).toBeLessThanOrEqual(d / 2 + .5);
      // The low corner of something that leans may dip into the ground.
      expect(low, where).toBeGreaterThan(-.25);
      expect(Math.min(...all.map(p => corners(p)[0].y)), where).toBeLessThan(.5);
    }
  });

  it('no deck of a landing pad is wider than 75 feet, however much room there is', () => {
    for (const look of [0, 1, 2]) {
      const decks = make('pad', look, room(60, 40)).filter(p => p.shape === 'cylinder' && p.width > 8);
      expect(decks.length).toBeGreaterThan(0);
      expect(Math.max(...decks.map(p => p.width))).toBeLessThanOrEqual(look === 1 ? 12 : 15);
    }
  });

  it('a pad on legs has its stairs and tower only where there is room beside it', () => {
    const top = (w: number) => Math.max(...make('pad', 0, room(w, 20)).map(p => p.y + p.height));
    expect(make('pad', 0, room(34, 20)).length).toBeGreaterThan(make('pad', 0, room(20, 20)).length + 8);
    expect(top(34)).toBeGreaterThan(12);
    expect(top(20)).toBeLessThan(6);
  });

  it('a crane points where it has room, no farther than that, and there is no tower where it has none', () => {
    const arm = (turn: number, reach: number) => reachOf(make('tower', 0, room(24, 24, { swing: () => ({ turn, reach }) })));
    expect(arm(0, 20).right).toBeGreaterThan(20);
    expect(arm(0, 20).right).toBeLessThan(26);
    expect(arm(Math.PI, 20).left).toBeLessThan(-14);
    expect(arm(0, 10).right).toBeLessThan(arm(0, 20).right - 6);
    expect(make('tower', 0, room(24, 24, { swing: () => ({ turn: 0, reach: 8 }) }))).toEqual([]);
  });

  it('a tower goes up with what is around it, and its pipes run on only where a building is', () => {
    const top = (tall: number) => Math.max(...make('tower', 0, room(24, 24, { tall })).map(p => p.y + p.height));
    expect(top(46)).toBeGreaterThan(top(24) + 10);
    const { left, right } = reachOf(make('tanks', 0, room(40, 26, { ends: [0, 9] })));
    expect(left).toBeGreaterThan(-20.1);
    expect(right).toBeCloseTo(29, 5);
  });

  it('its pipes lie at the height of their trestles', () => {
    const pipes = make('tanks', 0, room(40, 26)).filter(p => p.rotation_z || p.rotation_x);
    expect(pipes.length).toBeGreaterThan(5);
    for (const p of pipes) expect(Math.abs(p.y + p.height / 2 - 3.7)).toBeLessThan(.6);
  });

  it('is in the list of premade structures, every look of it, around the middle and on one root', () => {
    const own = siteCatalog.filter(d => d.family === 'Open spots');
    expect(own.map(d => d.name)).toEqual(['Plaza', ...looks.map(l => l.name)]);
    for (const { name, parts } of own) {
      const all = parts(), xs = all.map(p => p.x);
      expect(all.filter(p => !p.parent_name), name).toHaveLength(1);
      expect(Math.max(...xs.map(Math.abs)), name).toBeLessThan(30);
      expect(all, name).toEqual(parts());
    }
  });
});

/** A block as the map outlines it, its streets on the outside. */
const block = (x0: number, z0: number, x1: number, z1: number) => ({ points: [{ x: x0, z: z0 }, { x: x0, z: z1 }, { x: x1, z: z1 }, { x: x1, z: z0 }] });
const house = (x: number, z: number, width: number, depth: number, height: number, name: string): RawBuilding => ({ x, y: 0, z, width, depth, height, name, color: '', shape: 'box' });
const open: Around = { buildings: [], decks: [], reserved: [], parks: [], water: [], within: () => true };
const plan = (loops: { points: Point[] }[], more: Partial<Around> = {}, share = 1) => openSpots(loops, share, { ...open, ...more });
/** A row of blocks a street apart, each with a building at its west end and a wide open part beside it. */
const row = (n: number, name: string, height = 12) => ({
  loops: Array.from({ length: n }, (_, i) => block(i * 200, 0, i * 200 + 50, 30)),
  buildings: Array.from({ length: n }, (_, i) => house(i * 200 + 7, 15, 10, 20, height, name)),
});
const kindsOn = (name: string, height?: number, n = 8) => { const { loops, buildings } = row(n, name, height); return plan(loops, { buildings }).map(s => s.kind); };
const count = (list: string[], kind: string) => list.filter(k => k === kind).length;

describe('which spot gets what', () => {
  it('goes by the type of block, and takes turns', () => {
    expect(kindsOn('INDUSTRIAL')).toEqual(['tanks', 'homes', 'tanks', 'homes', 'tanks', 'homes', 'tanks', 'homes']);
    expect(kindsOn('SLUMS')).toEqual(['homes', 'hoops', 'homes', 'hoops', 'homes', 'hoops', 'homes', 'hoops']);
    expect(new Set(kindsOn('URBAN'))).toEqual(new Set(['court', 'hoops', 'tower']));
    expect(new Set(kindsOn('CORPO'))).toEqual(new Set(['pad', 'globe', 'tower']));
    // However high it is.
    expect(new Set(kindsOn('INDUSTRIAL', 80))).toEqual(new Set(['tanks', 'homes']));
  });

  it('puts landing pads and globes in the city only where it is high end', () => {
    expect(new Set(kindsOn('URBAN', 60))).toEqual(new Set(['pad', 'court', 'globe', 'tower']));
    expect(new Set(kindsOn('URBAN', 59))).toEqual(new Set(['court', 'hoops', 'tower']));
    const near = (x: number, height: number) => { const { loops, buildings } = row(1, 'URBAN'); return plan(loops, { buildings: [...buildings, house(x, 15, 20, 20, height, 'CORPO')] })[0].kind; };
    expect(near(90, 40)).toBe('pad');
    expect(near(90, 20)).toBe('court');
    expect(near(140, 40)).toBe('court');
  });

  it('has two unfinished towers and two globes to a city at most', () => {
    for (const name of ['URBAN', 'CORPO']) expect(count(kindsOn(name, 12, 14), 'tower'), name).toBe(2);
    expect(count(kindsOn('CORPO', 12, 14), 'globe')).toBe(2);
    expect(kindsOn('CORPO', 12, 14)).toHaveLength(14);
  });

  it('mixes the kinds on one block before it repeats one', () => {
    const loop = block(0, 0, 110, 30), buildings = [35, 73].map(x => house(x, 15, 4, 26, 8, 'SLUMS'));
    expect(plan([loop], { buildings }).map(s => s.kind).sort()).toEqual(['homes', 'homes', 'hoops']);
    // Even where the city already has far more of one of them.
    const { loops, buildings: more } = row(6, 'SLUMS'), urban = plan([...loops, block(4000, 0, 4110, 30)], { buildings: [...more, ...buildings.map(b => ({ ...b, x: b.x + 4000, name: 'URBAN' }))] }).slice(6);
    expect(urban.map(s => s.kind).sort()).toEqual(['court', 'hoops', 'tower']);
  });

  it('shows each look in turn', () => {
    const { loops, buildings } = row(8, 'SLUMS'), courts = plan(loops, { buildings }).filter(s => s.kind === 'hoops');
    // Only the full court has a circle in the middle.
    expect(courts.map(s => s.parts.some(p => p.shape === 'cylinder' && p.width > 3))).toEqual([true, false, true, false]);
  });
});

describe('where an open spot is', () => {
  const ends = (parts: RawBuilding[]) => { const all = parts.flatMap(corners); return { x0: Math.min(...all.map(p => p.x)), x1: Math.max(...all.map(p => p.x)), z0: Math.min(...all.map(p => p.z)), z1: Math.max(...all.map(p => p.z)) }; };
  const slum = (x: number, z: number, w = 10, d = 10) => house(x, z, w, d, 6, 'SLUMS');

  it('is clear of the sidewalks, of buildings, of ground kept open and of a road overhead', () => {
    const loop = block(0, 0, 60, 34), [bare] = plan([loop], { buildings: [slum(5, 17, 6, 6)] });
    const e = ends(bare.parts);
    expect(e.x0).toBeGreaterThan(10);
    expect(e.x1).toBeLessThan(58);
    expect(e.z0).toBeGreaterThan(2);
    expect(e.z1).toBeLessThan(32);
    const kept = ends(plan([loop], { buildings: [slum(5, 17, 6, 6)], reserved: [{ x: 50, z: 17, w: 10, d: 34 }] })[0].parts);
    expect(kept.x1).toBeLessThan(43);
    // Turned, the same ground is kept as it lies.
    expect(ends(plan([loop], { buildings: [slum(5, 17, 6, 6)], reserved: [{ x: 50, z: 17, w: 34, d: 10, rotation: Math.PI / 2 }] })[0].parts)).toEqual(kept);
    const under = ends(plan([loop], { buildings: [slum(5, 17, 6, 6)], decks: [{ x1: 50, z1: -50, x2: 50, z2: 90, width: 8 }] })[0].parts);
    expect(under.x1).toBeLessThan(42);
  });

  it('takes 90 feet each way, on a block that is not a park, has no monument, and has no water in it', () => {
    const loop = block(0, 0, 40, 30), some = [slum(3, 3, 2, 2)];
    expect(plan([loop], { buildings: some })).toHaveLength(1);
    expect(plan([block(0, 0, 60, 21)], { buildings: some })).toEqual([]);
    expect(plan([block(0, 0, 24, 24)], { buildings: some })).toEqual([]);
    // Wide enough, but too little in all.
    expect(plan([block(0, 0, 40, 23)], { buildings: [house(6, 11, 12, 20, 6, 'SLUMS')] })).toHaveLength(1);
    expect(plan([block(0, 0, 40, 23)], { buildings: [house(7, 11, 14, 20, 6, 'SLUMS')] })).toEqual([]);
    // The outline of the city itself is no block.
    expect(plan([{ points: [...loop.points].reverse() }], { buildings: some })).toEqual([]);
    for (const name of ['PARK', 'LANDMARK']) expect(plan([loop], { buildings: [...some, house(38, 28, 1, 1, 3, name)] }), name).toEqual([]);
    expect(plan([loop], { buildings: some, water: [{ points: block(15, 10, 25, 20).points }] })).toEqual([]);
    expect(plan([loop], { buildings: some, water: [{ points: block(30, -20, 60, 50).points }] })).toEqual([]);
    expect(plan([loop], { buildings: some, within: p => p.x < 18 })).toEqual([]);
  });

  it('leaves the lot of a park as it is, and uses the rest of its block', () => {
    const loop = block(0, 0, 90, 34), lot = { x: 20, z: 17, w: 36, d: 30 }, buildings = [house(12, 12, 1, 1, 6, 'PARK'), house(86, 17, 4, 4, 9, 'SLUMS')];
    expect(plan([loop], { buildings })).toEqual([]);
    const [site, ...more] = plan([loop], { buildings, parks: [lot] });
    expect(more).toEqual([]);
    expect(ends(site.parts).x0).toBeGreaterThan(40);
    // A plaza has no lot, so a block that has one too stays open.
    expect(plan([loop], { buildings: [...buildings, house(60, 17, 1, 1, 3, 'PARK')], parks: [lot] })).toEqual([]);
    expect(plan([loop], { buildings, parks: [{ ...lot, w: lot.d, d: lot.w, rotation: Math.PI / 2 }] }).map(s => s.kind)).toEqual([site, ...more].map(s => s.kind));
  });

  it('runs along the longest side of its block, turned as the block is', () => {
    const turn = .5, at = (x: number, z: number) => ({ x: x * Math.cos(turn) + z * Math.sin(turn), z: z * Math.cos(turn) - x * Math.sin(turn) });
    const [{ parts }] = plan([{ points: block(-30, -15, 30, 15).points.map(p => at(p.x, p.z)) }], { buildings: [slum(0, 300)] });
    expect(parts.length).toBeGreaterThan(10);
    for (const p of parts.flatMap(corners)) {
      const u = p.x * Math.cos(turn) - p.z * Math.sin(turn), v = p.x * Math.sin(turn) + p.z * Math.cos(turn);
      expect(Math.abs(u)).toBeLessThan(28);
      expect(Math.abs(v)).toBeLessThan(13);
    }
  });

  it('runs the other way where that is longer', () => {
    const [{ kind, parts }] = plan([block(0, 0, 90, 46)], { buildings: [house(31, 23, 60, 40, 6, 'SLUMS')] }), { x0, x1, z0, z1 } = ends(parts);
    expect(kind).toBe('homes');
    expect(z1 - z0).toBeGreaterThan(x1 - x0 + 4);
    expect(Math.abs(Math.sin(parts[0].rotation!))).toBeCloseTo(1);
  });

  it('is cut in two where it is far longer than what goes there', () => {
    const across = (length: number) => plan([block(0, 0, length, 30)], { buildings: [slum(2, 15, 2, 2)] });
    expect(across(60)).toHaveLength(1);
    const [a, b] = across(90).map(s => ends(s.parts)).sort((p, q) => p.x0 - q.x0);
    expect(b.x0).toBeGreaterThan(a.x1);
  });

  it('is at most three to a block', () => {
    const walls = [30, 60, 90, 120].map(x => house(x, 15, 3, 28, 6, 'SLUMS'));
    expect(plan([block(0, 0, 150, 30)], { buildings: walls })).toHaveLength(3);
  });

  it('runs its pipes to the building beside it, but not across what is kept open', () => {
    const loop = block(0, 0, 80, 40), works = [house(71, 20, 10, 30, 12, 'INDUSTRIAL')], lane = { x: 60, z: 20, w: 5, d: 40 };
    const pipes = (more: Partial<Around>) => ends(plan([loop], { buildings: works, ...more })[0].parts).x1;
    expect(plan([loop], { buildings: works })[0].kind).toBe('tanks');
    expect(pipes({})).toBeGreaterThan(66);
    expect(pipes({})).toBeLessThan(69);
    expect(pipes({ reserved: [lane] })).toBeLessThan(58);
    // Too low to reach into.
    expect(pipes({ buildings: [{ ...works[0], height: 4 }] })).toBeLessThan(66);
  });

  it('turns a crane away from what is as high as it is', () => {
    const { loops, buildings } = row(1, 'URBAN'), more = [...buildings, house(-60, 15, 6, 6, 9, 'CORPO')];
    // Two spots before it, so the third is a tower.
    const three = [...row(2, 'URBAN').loops.map(l => ({ points: l.points.map(p => ({ x: p.x + 1000, z: p.z })) })), ...loops], others = row(2, 'URBAN').buildings.map(b => ({ ...b, x: b.x + 1000 }));
    const arm = (wall: RawBuilding[]) => { const site = plan(three, { buildings: [...others, ...more, ...wall] }).at(-1)!; expect(site.kind).toBe('tower'); return site.parts; };
    const wall = house(58, 12, 10, 10, 90, 'MONUMENT'), runsInto = (parts: RawBuilding[]) => parts.flatMap(corners).some(p => p.x > 50 && Math.abs(p.z - 12) < 8), long = (parts: RawBuilding[]) => Math.max(...parts.filter(p => p.y > 25).map(p => p.width));
    expect(runsInto(arm([]))).toBe(true);
    expect(runsInto(arm([wall]))).toBe(false);
    expect(long(arm([wall]))).toBeCloseTo(long(arm([])), 0);
    // Walls all around leave no room for one at all.
    const shut = plan(three, { buildings: [...others, ...more, house(62, 15, 8, 90, 90, 'MONUMENT'), house(-8, 15, 8, 90, 90, 'MONUMENT'), house(25, 45, 90, 8, 90, 'MONUMENT'), house(25, -14, 90, 8, 90, 'MONUMENT')] });
    expect(shut.at(-1)!.kind).not.toBe('tower');
    expect(shut).toHaveLength(3);
  });
});

describe('how many of them get something', () => {
  const { loops, buildings } = row(12, 'URBAN');
  it('a smaller share leaves some out and changes nothing about the others', () => {
    const [none, half, most, all] = [0, .5, .75, 1].map(share => plan(loops, { buildings }, share).map(s => JSON.stringify(s)));
    expect([none, half, most, all].map(l => l.length)).toEqual([0, 6, 9, 12]);
    expect(half.every(s => most.includes(s))).toBe(true);
    expect(most.every(s => all.includes(s))).toBe(true);
  });
});

describe('open spots in a finished city', () => {
  const run = (options: Partial<GenerateCityOptions> = {}, seed = 1144281908, half = 300) => {
    const rng = seededRng(seed);
    const city = generateCity({ min: { x: -half, z: -half }, max: { x: half, z: half } } as never, { layout: 'METROPOLIS', sectionType: 'MIXED', water: 'RIVER', overpassDensity: 'normal', overpasses: true, ...options }, { roads: [], locations: [], waterBodies: [] }, rng);
    return { city, next: rng(), own: city.buildings.filter(p => p.temp_block_id?.startsWith('gen_open_')), rest: city.buildings.filter(p => !p.temp_block_id?.startsWith('gen_open_')) };
  };

  it('changes nothing else in the city and draws nothing from its seed', () => {
    const off = run(), half = run({ openSpots: 'half' }), all = run({ openSpots: 'all' });
    expect(off.own).toEqual([]);
    expect(half.own.length).toBeGreaterThan(20);
    expect(all.own.length).toBeGreaterThan(half.own.length);
    for (const { rest, next, city } of [half, all]) {
      expect(rest).toEqual(off.rest);
      expect(next).toBe(off.next);
      expect(city.roads).toEqual(off.city.roads);
    }
    const placed = new Set(all.own.map(p => JSON.stringify(p)));
    expect(half.own.every(p => placed.has(JSON.stringify(p)))).toBe(true);
  });

  it('uses what is open beside a park, and not the park', () => {
    // Every open spot of this small city is on a block with a park.
    const { own, rest } = run({ openSpots: 'all' }, 731, 95), parks = rest.filter(p => p.name === 'PARK');
    expect(own.length).toBeGreaterThan(10);
    expect(parks.length).toBeGreaterThan(0);
    for (const p of parks) expect(own.every(q => Math.hypot(p.x - q.x, p.z - q.z) > 3)).toBe(true);
  });

  it('is in the report, off or on', () => {
    const row = (openSpots: GenerateCityOptions['openSpots']) => run({ openSpots, includeReport: true }, 7, 150).city.report?.find(r => r.label === 'Open spots');
    expect(row('off')).toBeUndefined();
    expect(row('all')).toBeDefined();
    const { city, own } = run({ openSpots: 'all', includeReport: true });
    expect(city.report?.find(r => r.label === 'Open spots')?.sites).toHaveLength(new Set(own.map(p => p.temp_block_id)).size);
  });

  it('is for METROPOLIS with every type of block and streets', () => {
    const settings = { layout: 'METROPOLIS', sectionType: 'MIXED', openSpots: 'all' } as const;
    expect(resolveDetails(settings).openSpots).toBe(1);
    expect(resolveDetails({ ...settings, layout: 'GRID' }).openSpots).toBe(0);
    for (const more of [{ layout: 'GRID' }, { sectionType: 'URBAN' }, { excludeRoads: true }] as Partial<GenerateCityOptions>[]) expect(run({ openSpots: 'all', ...more }, 7, 150).own, JSON.stringify(more)).toEqual([]);
  });

  it('stays inside an area drawn by hand', () => {
    const points = Array.from({ length: 10 }, (_, i) => ({ x: Math.cos(i * Math.PI / 5) * 240, z: Math.sin(i * Math.PI / 5) * 240 })), { own } = run({ openSpots: 'all', boundary: { points } }, 731);
    expect(own.length).toBeGreaterThan(20);
    expect(own.filter(p => p.y < 14).every(p => pointInPolygon({ points }, p.x, p.z))).toBe(true);
  });
});
