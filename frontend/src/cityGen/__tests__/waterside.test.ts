import { describe, expect, it } from 'vitest';
import { generateCity } from '../index';
import { seededRng } from '../rng';
import type { RawBuilding } from '../types';
import { apart, cornersOf, standingOn } from '../v2/crossings/clearance';
import { outlineRoads } from '../v2/roads/outline';
import { openGround } from '../v2/sites/blockGround';
import { boundsOf } from '../v2/sites/partSizes';
import { siteCatalog } from '../v2/sites/siteCatalog';
import { waterside } from '../v2/sites/waterside';
import { pointInPolygon } from '../water';
import { standsLowIn } from '../../utils/standsLow';

/** What stands on the blocks by the water: docks, buildings with the shape of their corner, and overlooks. */

type Point = { x: number; z: number };
type Around = Parameters<typeof waterside>[2];
type Profile = Parameters<typeof waterside>[1];
/** A block as the map outlines it, its streets on the outside. */
const block = (...points: [number, number][]) => {
  const ring = points.map(([x, z]) => ({ x, z })), area = ring.reduce((sum, a, i) => { const b = ring[(i + 1) % ring.length]; return sum + a.x * b.z - b.x * a.z; }, 0);
  return { points: area < 0 ? ring : ring.reverse() };
};
const box = (x0: number, z0: number, x1: number, z1: number) => block([x0, z0], [x1, z0], [x1, z1], [x0, z1]);
/** The sea south of z = 0, and a triangle beside the street along it. */
const sea = { points: box(-300, 0, 300, 200).points };
const wedge = block([-40, -12], [40, -12], [-40, -62]);
const small = box(-20, -32, 20, -20);
const open: Around = { buildings: [], decks: [], reserved: [], water: [sea], within: () => true };
const rules: Profile = { near: 22, small: 600, room: 12, plaza: Infinity, dock: { area: 1000, across: 34, bend: 9, bridge: 40 } };
const plan = (loops: { points: Point[] }[], more: Partial<Around> = {}, profile: Partial<Profile> = {}) => waterside(loops, { ...rules, ...profile }, { ...open, ...more });
const noDock = { dock: { ...rules.dock, area: Infinity } };
const kinds = (sites: ReturnType<typeof plan>) => sites.map(s => s.kind);
const tower = (x: number, z: number, width: number, depth: number, height = 30, name = 'URBAN'): RawBuilding => ({ x, y: 0, z, width, depth, height, name, color: '', shape: 'box' });

const corners = (p: RawBuilding) => {
  const turn = p.rotation ?? 0, x = Math.cos(turn) * p.width / 2, z = -Math.sin(turn) * p.width / 2;
  return cornersOf({ x1: p.x - x, z1: p.z - z, x2: p.x + x, z2: p.z + z, width: p.depth });
};
const toEdge = ({ points }: { points: Point[] }, p: Point) => Math.min(...points.map((a, i) => {
  const b = points[(i + 1) % points.length], dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz);
}));
const grounded = (parts: RawBuilding[]) => parts.filter(p => p.y === 0);
/** All its corners in the block, at least so far from the sidewalk. */
const stands = (loop: { points: Point[] }, p: RawBuilding, margin: number) => corners(p).every(q => pointInPolygon(loop, q.x, q.z) && toEdge(loop, q) >= margin - 1e-6);
const benches = (parts: RawBuilding[]) => parts.filter(p => p.height === .55);
const trees = (parts: RawBuilding[]) => parts.filter(p => p.name === 'HOLOTREE_CANOPY');

describe('a corner building', () => {
  const [site] = plan([wedge], {}, noDock), wings = grounded(site.parts);

  it('has a wing along each side, clear of the sidewalk, each a different height', () => {
    expect(site.kind).toBe('corner');
    expect(wings.length).toBeGreaterThan(2);
    for (const p of wings) expect(stands(wedge, p, 2)).toBe(true);
    // Along the street that runs at a slant too.
    const slant = Math.atan2(50, 80);
    expect(wings.some(p => Math.abs(Math.sin((p.rotation ?? 0) - slant)) < .01 || Math.abs(Math.sin((p.rotation ?? 0) + slant)) < .01)).toBe(true);
    expect(wings.some(p => Math.abs(Math.sin(p.rotation ?? 0)) < .01)).toBe(true);
    const tops = wings.map(p => p.height);
    for (const [i, a] of tops.entries()) for (const b of tops.slice(i + 1)) expect(Math.abs(a - b)).toBeGreaterThan(1);
  });

  it('goes around once more where a side is long, and no wing hides another', () => {
    const [{ parts }] = plan([block([-60, -12], [60, -12], [-60, -92])], {}, noDock), own = grounded(parts);
    expect(own).toHaveLength(4);
    for (const p of own) for (const q of own) if (p !== q) expect(apart(standingOn(p), standingOn({ ...q, width: q.width / 2, depth: q.depth / 2 }))).toBe(true);
  });

  it('is as high as what stands around it, and every roof has something on it', () => {
    const top = (parts: RawBuilding[]) => Math.max(...parts.map(p => p.y + p.height));
    const around = (height: number) => plan([wedge], { buildings: Array.from({ length: 9 }, (_, i) => tower(-80 + i * 20, -100, 8, 8, height)) }, noDock)[0].parts;
    expect(top(around(10))).toBeLessThan(top(around(30)));
    // Never a thin slab, however high its neighbors are.
    for (const p of grounded(around(400))) expect(p.height).toBeLessThanOrEqual(p.depth * 5);
    for (const w of wings) expect(site.parts.some(p => Math.abs(p.y - w.height) < 1e-6 && Math.hypot(p.x - w.x, p.z - w.z) < 1e-6 && p.width < w.width)).toBe(true);
  });

  it('stands clear of what is on the block already', () => {
    const there = tower(-24, -26, 18, 18), [next] = plan([wedge], { buildings: [there] }, { ...noDock, room: 4 });
    expect(grounded(next.parts).length).toBeGreaterThan(0);
    for (const p of next.parts) expect(apart(standingOn(p), standingOn({ ...there, width: 20, depth: 20 }))).toBe(true);
  });
});

describe('an overlook', () => {
  const [site] = plan([small]);

  it('has benches and lamps along the side to the water, and few trees', () => {
    expect(site.kind).toBe('overlook');
    const seats = benches(site.parts);
    expect(seats.length).toBeGreaterThan(2);
    for (const p of seats) expect(Math.abs(p.z + 22.6)).toBeLessThan(.01);
    for (const p of grounded(site.parts)) expect(stands(small, p, .9)).toBe(true);
    const posts = site.parts.filter(p => p.height === 4.4);
    expect(posts.length).toBeGreaterThan(0);
    for (const p of posts) expect(site.parts.some(q => q.y === 4.4 && q.x === p.x && q.z === p.z)).toBe(true);
    expect(trees(site.parts).length).toBeGreaterThan(0);
    expect(trees(site.parts).length).toBeLessThanOrEqual(3);
  });

  it('has a stand or steps in its middle, and nothing runs into anything else', () => {
    let steps = 0, stalls = 0;
    for (let x = 0; x < 30; x++) {
      const [{ parts }] = plan([box(x, -40, x + 24, -20)]), prints = grounded(parts).map(standingOn);
      const rows = parts.filter(p => p.height === .65), stall = parts.filter(p => p.height === 2.6);
      if (rows.length) {
        steps++;
        expect(rows).toHaveLength(3);
        // Up from the water, so everyone sees it.
        const [low, , high] = rows.map(p => Math.max(...corners(p).map(q => q.z)));
        expect(low).toBeGreaterThan(high);
      }
      if (stall.length) stalls++;
      for (const [i, p] of prints.entries()) for (const q of prints.slice(i + 1)) expect(apart(p, q)).toBe(true);
    }
    expect(steps).toBeGreaterThan(5);
    expect(stalls).toBeGreaterThan(5);
    expect(steps + stalls).toBe(30);
  });

  it('gives way to a building where other buildings stand between it and the water', () => {
    const loop = box(-30, -90, 30, -20), wall = tower(0, -28, 56, 12);
    const sites = plan([loop], { buildings: [wall] }, { ...noDock, small: Infinity });
    expect(sites[0].kind).toBe('corner');
  });
});

describe('a dock', () => {
  const [site] = plan([wedge]), { parts } = site, wet = parts.filter(p => p.z > 0), dry = parts.filter(p => p.z < 0);

  it('has containers and a shed on the block, and a quay with cranes and a ship across the street', () => {
    expect(site.kind).toBe('dock');
    for (const p of dry) expect(stands(wedge, p, 2)).toBe(true);
    expect(dry.filter(p => p.width === 7.6).length).toBeGreaterThan(10);
    expect(dry.filter(p => p.width === 20 && p.depth === 11)).toHaveLength(1);
    const prints = grounded(dry).map(standingOn);
    for (const [i, p] of prints.entries()) for (const q of prints.slice(i + 1)) expect(apart(p, q)).toBe(true);
    // The quay from the shore on, the ship beside it and not on it.
    const quay = parts[0], hull = wet.filter(p => p.y === 0 && p.height === 3);
    expect(Math.min(...corners(quay).map(p => p.z))).toBeCloseTo(0);
    // Well above the water, and low enough for the map to keep the water behind it.
    expect(quay.height).toBe(1);
    expect(standsLowIn([sea], parts)).toBe(true);
    expect(hull).toHaveLength(2);
    for (const p of hull) expect(p.z - 4).toBeGreaterThan(11);
    expect(hull.map(p => p.polyCount ?? 0).sort()).toEqual([0, 3]);
    // Two cranes on four legs, each with its arm over the ship.
    expect(wet.filter(p => p.width === .6)).toHaveLength(8);
    const arms = wet.filter(p => p.depth === 21);
    expect(arms).toHaveLength(2);
    for (const p of arms) expect(p.z + 10.5).toBeGreaterThan(hull[0].z);
    // Every container rests on the ground, on deck or on another.
    for (const p of parts.filter(p => p.width === 7.6)) expect(p.y === 0 || p.y === 3 || parts.some(q => q.width === 7.6 && q.x === p.x && q.z === p.z && Math.abs(q.y + q.height - p.y) < 1e-6)).toBe(true);
  });

  it('the bow points away from the hull, as wide as it is', () => {
    const [body, bow] = parts.filter(p => p.y === 0 && p.height === 3 && p.z > 0).sort((a, b) => b.width - a.width);
    // The corners of a three-sided cylinder as the map draws it.
    const tips = [0, 1, 2].map(i => { const a = i / 3 * Math.PI * 2, u = Math.sin(a) * bow.width / 2, v = Math.cos(a) * bow.depth / 2, c = Math.cos(bow.rotation!), s = Math.sin(bow.rotation!); return { x: bow.x + u * c + v * s, z: bow.z - u * s + v * c }; });
    const way = Math.sign(bow.x - body.x), front = body.x + way * body.width / 2, point = tips.reduce((a, b) => (b.x - a.x) * way > 0 ? b : a), back = tips.filter(p => p !== point);
    expect(point.z).toBeCloseTo(body.z);
    expect((point.x - front) * way).toBeGreaterThan(8);
    for (const p of back) expect(Math.abs(p.x - front)).toBeLessThan(.2);
    expect(Math.abs(back[0].z - back[1].z)).toBeCloseTo(body.depth, 1);
  });

  it.each([
    ['in', [[-300, 0], [-20, 0], [20, 12], [300, 12]]],
    ['out', [[-300, -5], [-50, -5], [-22, 2], [6, -5], [300, -5]]],
  ] as [string, [number, number][]][])('fills the quay up to a shore that bends %s, without a gap', (_, shore) => {
    const bent = { points: block(...shore, [300, 200], [-300, 200]).points }, [{ kind, parts }] = plan([wedge], { water: [bent] });
    expect(kind).toBe('dock');
    const flat = parts.filter(p => p.y === 0 && p.height === parts[0].height).map(p => ({ points: corners(p) })), [quay] = parts, c = Math.cos(quay.rotation!), s = Math.sin(quay.rotation!);
    expect(flat.length).toBeGreaterThan(5);
    let checked = 0;
    for (let u = -23.4; u < 24; u += .5) for (let v = -15.1; v < 5.4; v += .25) {
      const x = quay.x + u * c + v * s, z = quay.z - u * s + v * c;
      if (!pointInPolygon(bent, x, z) || toEdge(bent, { x, z }) < .1) continue;
      checked++;
      expect(flat.some(f => pointInPolygon(f, x, z)), x + ', ' + z).toBe(true);
    }
    expect(checked).toBeGreaterThan(1000);
  });

  it('only on a bare corner large enough, with a wide water, a straight shore and no bridge close by', () => {
    const docks = (more: Partial<Around>, loop = wedge) => kinds(plan([loop], more)).includes('dock');
    expect(docks({})).toBe(true);
    expect(docks({}, box(-25, -34, 25, -16))).toBe(false);
    expect(docks({ buildings: [tower(-30, -20, 6, 6)] })).toBe(false);
    expect(docks({ water: [{ points: box(-300, 0, 300, 33).points }] })).toBe(false);
    expect(docks({ water: [{ points: box(-300, 0, 300, 40).points }] })).toBe(true);
    expect(docks({ water: [{ points: block([-300, 11], [-44, 11], [-22, 0], [0, 11], [300, 11], [300, 200], [-300, 200]).points }] })).toBe(false);
    expect(docks({ decks: [{ x1: -60, z1: -20, x2: -60, z2: 100, width: 8 }] })).toBe(false);
    expect(docks({ decks: [{ x1: 120, z1: -20, x2: 120, z2: 100, width: 8 }] })).toBe(true);
    expect(docks({ within: p => p.z < 8 })).toBe(false);
    // The end of the water is no place for a ship.
    expect(docks({ water: [{ points: box(-43, 0, 300, 200).points }] })).toBe(false);
    expect(docks({ buildings: [tower(0, 20, 6, 6)] })).toBe(false);
  });

  it('on one corner in three at most, and no two ships in one place', () => {
    const at = (dx: number, flip = false) => ({ points: (flip ? wedge.points.map(p => ({ x: p.x + dx, z: 38 - p.z })).reverse() : wedge.points.map(p => ({ x: p.x + dx, z: p.z }))) });
    const row = [-270, -180, -90, 0, 90, 180].map(x => at(x)), wide = [{ points: box(-400, 0, 400, 200).points }];
    expect(kinds(plan(row, { water: wide })).filter(k => k === 'dock')).toHaveLength(2);
    expect(kinds(plan(row.slice(0, 2), { water: wide })).filter(k => k === 'dock')).toHaveLength(1);
    // Across a river just wide enough for one.
    const river = [{ points: box(-400, 0, 400, 38).points }], both = [at(0), at(0, true), at(-90, true), at(90, true), at(-180, true), at(180, true)];
    const ships = plan(both, { water: river }).filter(s => s.kind === 'dock');
    expect(ships.length).toBeGreaterThan(0);
    const berths = ships.map(s => s.parts.filter(p => p.y === 0 && p.z > 0 && p.z < 38).map(standingOn));
    for (const [i, a] of berths.entries()) for (const b of berths.slice(i + 1)) for (const p of a) for (const q of b) expect(apart(p, q)).toBe(true);
  });
});

describe('a block by the water', () => {
  it('gets something when it is bare or has a wide open part, away from the water nothing', () => {
    expect(plan([small])).toHaveLength(1);
    expect(plan([box(-20, -60, 20, -40)])).toEqual([]);
    expect(plan([small], { water: [] })).toEqual([]);
    const large = box(-40, -80, 40, -20);
    expect(plan([large], { buildings: [tower(-25, -63, 20, 20)] }).length).toBeGreaterThan(0);
    expect(plan([large], { buildings: [tower(0, -50, 60, 40)] })).toEqual([]);
  });

  it('is left alone with a park or a monument on it, or with water in it', () => {
    const large = box(-40, -80, 40, -20);
    expect(plan([large]).length).toBeGreaterThan(0);
    for (const name of ['PARK', 'LANDMARK']) expect(plan([large], { buildings: [tower(-25, -63, 10, 10, 4, name)] })).toEqual([]);
    expect(plan([small], { water: [sea, { points: box(-2, -28, 2, -26).points }] })).toEqual([]);
    expect(plan([box(-60, -30, 60, 10)])).toEqual([]);
    expect(plan([{ points: [...small.points].reverse() }])).toEqual([]);
    expect(plan([small], { within: () => false })).toEqual([]);
  });

  it('is left for a plaza when it is the roomiest and gets no dock', () => {
    const at = (x: number, size: number) => box(x, -20 - size, x + size, -20), row = [at(-150, 30), at(-80, 44), at(0, 36)], left = (room: number, more: Partial<Profile> = noDock, around: Partial<Around> = {}) => {
      const sites = plan(row, around, { plaza: room, ...more });
      return row.filter(l => !sites.some(s => s.ring === l.points)).map(l => row.indexOf(l));
    };
    expect(left(14)).toEqual([1]);
    expect(left(20.5)).toEqual([1]);
    expect(left(23)).toEqual([]);
    // The one with the dock isn't, nor one a raised road crosses.
    expect(plan([row[1]], {}, { plaza: 14 })[0].kind).toBe('dock');
    expect(left(14, noDock, { decks: [{ x1: -58, z1: -90, x2: -58, z2: 0, width: 8 }] })).toEqual([2]);
    expect(left(14, noDock, { buildings: [tower(-74, -58, 4, 4)] })).toEqual([2]);
  });

  it('takes turns with its neighbors, and a small one has no building', () => {
    const row = [-120, -40, 40, 120].map(x => ({ points: wedge.points.map(p => ({ x: p.x + x, z: p.z })) }));
    const firsts = plan(row, {}, noDock).filter((s, i, l) => l.findIndex(q => q.ring === s.ring) === i).map(s => s.kind);
    expect(firsts).toEqual(['corner', 'overlook', 'corner', 'overlook']);
    expect(kinds(plan([small, small].map((l, i) => ({ points: l.points.map(p => ({ x: p.x + i * 60, z: p.z })) }))))).toEqual(['overlook', 'overlook']);
  });

  it('gets an overlook where it is too narrow for a building', () => {
    const [site] = plan([box(-45, -29, 45, -20)]);
    expect(kinds(plan([box(-45, -29, 45, -20)]))).toEqual(['overlook']);
    expect(benches(site.parts).length).toBeGreaterThan(5);
    expect(kinds(plan([box(-45, -29, 45, -20)], {}, { small: 0 }))).toEqual(['overlook']);
  });

  it('gets more than one thing when it is large, each a structure of its own', () => {
    const long = box(-110, -68, 110, -20), sites = plan([long], { buildings: [tower(0, -44, 10, 40)] }, noDock);
    expect(sites.length).toBeGreaterThan(1);
    expect(new Set(sites.map(s => s.parts[0].temp_block_id)).size).toBe(sites.length);
    const prints = sites.map(s => grounded(s.parts).map(standingOn));
    for (const p of prints[0]) for (const q of prints[1]) expect(apart(p, q)).toBe(true);
    // With no wide open part left, unless it had its turns.
    const left = openGround(long.points, [tower(0, -44, 10, 40), ...sites.flatMap(s => s.parts)]);
    expect(left.room < rules.room || sites.length === 3).toBe(true);
  });

  it('keeps off raised roads and kept ground', () => {
    const [free] = plan([small]), [under] = plan([small], { decks: [{ x1: 0, z1: -60, x2: 0, z2: 60, width: 8 }] }), [kept] = plan([small], { reserved: [{ x: 0, z: -26, w: 10, d: 12 }] });
    expect(free.parts.some(p => Math.abs(p.x) < 4)).toBe(true);
    for (const p of [...under.parts, ...kept.parts]) expect(Math.abs(p.x)).toBeGreaterThan(5);
    // Turned, the same ground is kept as it lies.
    const [turned] = plan([small], { reserved: [{ x: 0, z: -26, w: 12, d: 10, rotation: Math.PI / 2 }] });
    expect(turned.parts).toEqual(kept.parts);
  });

  it('holds on blocks of any shape', () => {
    const rng = seededRng(11);
    let made = 0;
    for (let n = 0; n < 60; n++) {
      const count = 3 + Math.floor(rng() * 4), turn = rng() * 6, loop = { points: Array.from({ length: count }, (_, i) => { const a = turn - (i + rng() * .5) / count * Math.PI * 2, r = 14 + rng() * 45; return { x: r * Math.cos(a) * 1.4, z: r * Math.sin(a) - 70 }; }) };
      const shift = -20 - Math.max(...loop.points.map(p => p.z));
      for (const p of loop.points) p.z += shift;
      const there = tower(loop.points[0].x * .6, -45, 8, 8), sites = plan([loop], { buildings: n % 2 ? [there] : [] }, {});
      for (const { kind, parts } of sites) {
        made++;
        const own = kind === 'dock' ? parts.filter(p => p.z < 0) : parts;
        for (const p of grounded(own)) expect(stands(loop, p, .9), `block ${n}: ${kind}`).toBe(true);
        if (n % 2) for (const p of own) expect(apart(standingOn(p), standingOn(there)), `block ${n}: ${kind}`).toBe(true);
      }
    }
    expect(made).toBeGreaterThan(40);
  });

  it('is the same each time, and is saved as one structure under a name a regenerate clears', () => {
    const loops = [wedge, small, block([60, -12], [140, -12], [60, -62])];
    expect(plan(loops)).toEqual(plan(loops));
    for (const { parts } of plan(loops)) {
      expect(parts.filter(p => !p.parent_name)).toEqual([parts[0]]);
      expect(new Set(parts.map(p => p.temp_block_id)).size).toBe(1);
      for (const p of parts) {
        expect(['URBAN', 'PARK', 'INDUSTRIAL', 'HOLOTREE_CANOPY']).toContain(p.name);
        expect(['', '#00ff66']).toContain(p.color);
      }
    }
  });
});

describe('the open ground of a block', () => {
  it('leaves out what is built on, and nothing fits over a street that cuts in', () => {
    const cut = block([-30, -20], [30, -20], [30, 20], [2, 20], [2, -4], [-2, -4], [-2, 20], [-30, 20]).points;
    const ground = openGround(cut, []), built = openGround(cut, [{ x: 15, z: 0, width: 20, depth: 30 }]);
    expect(Math.abs(ground.area - (60 * 40 - 4 * 24))).toBeLessThan(160);
    expect(Math.abs(ground.area - built.area - 600)).toBeLessThan(110);
    expect(ground.places[0].room).toBe(ground.room);
    expect(ground.fits({ x: 0, z: -12, width: 40, depth: 10 }, 2)).toBe(true);
    expect(ground.fits({ x: 0, z: -9.5, width: 40, depth: 10 }, 2)).toBe(false);
    // All four corners are in the block.
    expect(ground.fits({ x: 0, z: 4, width: 40, depth: 10 }, 2)).toBe(false);
    expect(ground.fits({ x: 16, z: 4, width: 20, depth: 10 }, 2)).toBe(true);
    expect(ground.fits({ x: 16, z: 4, width: 27, depth: 10 }, 2)).toBe(false);
    expect(built.fits({ x: 16, z: 4, width: 20, depth: 10 }, 2)).toBe(false);
  });
});

describe('a city', () => {
  const make = (seed: number, size = 600, more = {}) => generateCity({ min: { x: -size / 2, z: -size / 2 }, max: { x: size / 2, z: size / 2 } },
    { layout: 'METROPOLIS', sectionType: 'MIXED', overpassDensity: 'normal', overpasses: true, water: 'RIVER', ...more }, { roads: [], locations: [], waterBodies: [] }, seededRng(seed));
  const ours = (c: ReturnType<typeof make>) => c.buildings.filter(p => p.temp_block_id?.startsWith('gen_waterside_'));

  it('has no bare block by its river, and only a dock is on the water', () => {
    const c = make(1144281908), own = ours(c);
    expect(new Set(own.map(p => p.temp_block_id)).size).toBeGreaterThan(8);
    for (const p of own) if (p.name !== 'INDUSTRIAL') for (const w of c.waterBodies) expect(pointInPolygon(w, p.x, p.z)).toBe(false);
    const wet = (p: Point, far: number) => c.waterBodies.some(w => pointInPolygon(w, p.x, p.z) || toEdge(w, p) < far);
    for (const { points } of outlineRoads(c.roads, { sidewalk: 1.5 }).walks) {
      const area = points.reduce((sum, a, i) => { const b = points[(i + 1) % points.length]; return sum + (a.x * b.z - b.x * a.z) / 2; }, 0);
      if (area > -100 || points.some(p => wet(p, 0)) || c.waterBodies.some(w => w.points.some(p => pointInPolygon({ points }, p.x, p.z))) || !points.some(p => wet(p, 20))) continue;
      expect(c.buildings.some(b => pointInPolygon({ points }, b.x, b.z)), `${points[0].x}, ${points[0].z}`).toBe(true);
    }
  });

  it('has a dock on the test seed with its ship on the water, and none of it without water, streets or a mix of buildings', () => {
    const c = make(1143446694, 486.2781811505556, { water: 'COAST' }), hull = ours(c).filter(p => p.polyCount === 3);
    expect(hull).toHaveLength(1);
    expect(c.waterBodies.some(w => pointInPolygon(w, hull[0].x, hull[0].z))).toBe(true);
    // Its block has room for a plaza too, and gets none.
    const squares = c.buildings.filter(p => p.temp_block_id?.startsWith('gen_plaza_')).map(standingOn);
    for (const p of ours(c)) for (const q of squares) expect(apart(standingOn(p), q)).toBe(true);
    expect(ours(make(1144281908, 600, { water: 'NONE' }))).toEqual([]);
    expect(ours(make(1144281908, 600, { excludeRoads: true }))).toEqual([]);
    expect(ours(make(1144281908, 600, { sectionType: 'URBAN' }))).toEqual([]);
  });
});

describe('the premade list', () => {
  it.each(siteCatalog)('has $name as one structure around the middle, stretched along its own axes', ({ parts: make }) => {
    const parts = make();
    expect(parts.length).toBeGreaterThan(5);
    expect(parts).toEqual(make());
    expect(parts.filter(p => !p.parent_name)).toEqual([parts[0]]);
    for (const p of parts) {
      for (const v of [p.x, p.y, p.z, p.width, p.depth, p.height]) expect(Number.isFinite(v)).toBe(true);
      expect(['box', 'cylinder', 'pyramid', 'sphere']).toContain(p.shape);
      expect(p.temp_block_id).toBeUndefined();
      const turns = (p.rotation ?? 0) / (Math.PI / 2);
      if (p.shape === 'box' && p.rotation) expect(Math.abs(turns - Math.round(turns))).toBeGreaterThan(.01);
    }
    const room = boundsOf(parts);
    for (const at of ['x', 'z'] as const) expect(room[at].middle).toBeCloseTo(0);
    // A leg that leans may dip its low corner into the ground.
    expect(Math.abs(room.y.min)).toBeLessThan(.25);
  });

  it('has everything the generator puts on whole blocks', () => {
    expect(siteCatalog.map(d => d.name).slice(0, 4)).toEqual(['Corner Building', 'Overlook', 'Shipping Dock', 'Plaza']);
    expect(siteCatalog[2].parts().filter(p => p.polyCount === 3)).toHaveLength(1);
    // A wing along each of its square sides.
    const wings = grounded(siteCatalog[0].parts()).filter(p => !p.rotation);
    expect(wings.some(p => p.width > p.depth) && wings.some(p => p.depth > p.width)).toBe(true);
  });
});
