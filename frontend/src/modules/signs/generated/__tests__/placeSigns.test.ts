import { describe, expect, it } from 'vitest';
import { generateCity } from '../../../../cityGen';
import { seededRng } from '../../../../cityGen/rng';
import { signedBuildings } from '../fromMap';
import { placeSigns, type Part, type PlacedSign, type SignedBuilding, type SignRules, type Street } from '../placeSigns';
import { CELLS, NEON } from '../sheet';

const RULES: SignRules = { density: 1, banners: 'SOME' }, FULL: SignRules = { density: 5, banners: 'ALL' };
const part = (x: number, z: number, width: number, height: number, depth: number, more: Partial<Part> = {}): Part => ({ x, y: 0, z, width, height, depth, rotation: 0, flat: true, ...more });
const building = (zone: string, parts: Part[], more: Partial<SignedBuilding> = {}): SignedBuilding => ({ zone, parts, signs: true, ...more });
/** A street along x at z = 0, and buildings of this kind on its far side, each with its front toward it. */
const STREET: Street[] = [{ x1: -2000, z1: 0, x2: 2000, z2: 0, width: 6 }];
const row = (zone: string, count: number, width: number, height: number, more: Partial<SignedBuilding> = {}) =>
  Array.from({ length: count }, (_, i) => building(zone, [part((i - count / 2) * 34, -15, width, height, 14)], more));
const count = (signs: PlacedSign[], ...kinds: string[]) => signs.filter(s => kinds.includes(s.kind)).length;
const SOLID = (s: PlacedSign) => s.kind !== 'halo', STANDS_OUT = (s: PlacedSign) => s.kind === 'blade' || s.kind === 'corp';

/** Whether this point is inside a building. */
const inside = (parts: Part[], x: number, y: number, z: number) => parts.some(p => {
  const c = Math.cos(p.rotation), s = Math.sin(p.rotation), dx = x - p.x, dz = z - p.z;
  return p.y < y && p.y + p.height > y && Math.abs(dx * c - dz * s) < p.width / 2 && Math.abs(dx * s + dz * c) < p.depth / 2;
});
/** A place on a sign: `u` and `v` from -.5 to .5 across and up it, `d` out from it. */
const on = (s: PlacedSign, u: number, v: number, d: number) =>
  [s.x + Math.sin(s.yaw) * d + Math.cos(s.yaw) * u * s.width, s.y + v * s.height, s.z + Math.cos(s.yaw) * d - Math.sin(s.yaw) * u * s.width] as const;
const inStreet = (streets: Street[], x: number, z: number) => streets.some(({ x1, z1, x2, z2, width }) => {
  const long = (x2 - x1) ** 2 + (z2 - z1) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (z - z1) * (z2 - z1)) / long));
  return Math.hypot(x - x1 - (x2 - x1) * t, z - z1 - (z2 - z1) * t) < (width ?? 4) / 2;
});

/** A whole generated city, as it comes back from the server. */
function city(seed: number, layout: 'METROPOLIS' | 'GRID', water: 'NONE' | 'RIVER') {
  const made = generateCity({ min: { x: -150, z: -150 }, max: { x: 150, z: 150 } }, { layout, sectionType: 'MIXED', water } as never, { roads: [], locations: [], waterBodies: [] } as never, seededRng(seed));
  const roots = new Map<string, number>();
  const rows = made.buildings.map((b, i) => {
    const block = b.temp_block_id, parent = block ? roots.get(block) : undefined;
    if (block && !parent) roots.set(block, i + 1);
    return { ...b, id: i + 1, parent_id: parent ?? null, structure_type: parent ? null : b.name };
  });
  return { buildings: signedBuildings(rows), streets: made.roads as Street[] };
}

describe('signs on a whole city', () => {
  it.each([[3014551171, 'METROPOLIS', 'RIVER'], [731, 'METROPOLIS', 'NONE'], [42, 'GRID', 'NONE']] as const)('seed %i, %s, water %s: each on a wall that can be seen, none over a street or another sign', (seed, layout, water) => {
    const { buildings, streets } = city(seed, layout, water), parts = buildings.flatMap(b => b.parts), { signs, frames } = placeSigns(buildings, streets, FULL), solid = signs.filter(SOLID);
    expect(solid.length).toBeGreaterThan(200);
    expect(frames.length).toBeGreaterThan(20);
    for (const s of solid) {
      const near = parts.filter(p => Math.hypot(p.x - s.x, p.z - s.z) < Math.hypot(p.width, p.depth) / 2 + s.width + 2), name = `${s.kind} at ${s.x.toFixed(1)}, ${s.y.toFixed(1)}, ${s.z.toFixed(1)}`;
      expect(s.cell, name).toBeLessThan(CELLS[s.kind].count);
      if (!STANDS_OUT(s)) for (const u of [-.45, -.15, .15, .45]) for (const v of [-.48, -.2, .1, .48]) for (const d of [.1, .8]) expect(inside(near, ...on(s, u, v, d)), `${name} is covered`).toBe(false);
      if (s.y - s.height / 2 < 6) expect(inStreet(streets, s.x, s.z), `${name} is over a street`).toBe(false);
    }
    const walls = solid.filter(s => !STANDS_OUT(s));
    for (const [i, a] of walls.entries()) for (const b of walls.slice(i + 1)) {
      const dx = b.x - a.x, dz = b.z - a.z;
      if (Math.abs(dx) > 16 || Math.abs(dz) > 16 || Math.cos(a.yaw - b.yaw) < .99) continue;
      const across = Math.abs(dx * Math.cos(a.yaw) - dz * Math.sin(a.yaw)), out = Math.abs(dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw));
      expect(out < 1 && across < (a.width + b.width) / 2 && Math.abs(a.y - b.y) < (a.height + b.height) / 2, `${a.kind} and ${b.kind} at ${a.x.toFixed(1)}, ${a.y.toFixed(1)}, ${a.z.toFixed(1)}`).toBe(false);
    }
  });

  it('the same map gets the same signs, in any order and whatever else is far away', () => {
    const { buildings, streets } = city(731, 'GRID', 'NONE'), first = placeSigns(buildings, streets, RULES), far = building('CORPO', [part(5000, 5000, 20, 60, 20)]);
    expect(placeSigns(buildings, streets, RULES)).toEqual(first);
    expect(placeSigns([far, ...buildings], streets, RULES).signs.filter(s => s.x < 1000)).toEqual(first.signs);
  });
});

describe('which signs a building gets', () => {
  it('banners on most tall buildings in CORPO and MARKETS, about half of the others, and on every one with EVERY TOWER', () => {
    const share = (zone: string, rules = RULES) => {
      const buildings = row(zone, 120, 16, 50), { signs } = placeSigns(buildings, STREET, rules);
      return buildings.filter(b => signs.some(s => s.kind === 'banner' && Math.abs(s.x - b.parts[0].x) < 9)).length / 120;
    };
    expect(share('CORPO')).toBeGreaterThan(.75);
    expect(share('MARKETS')).toBeGreaterThan(.7);
    // Two walls to a building can have one, so a bit over its chance.
    expect(share('SLUMS')).toBeGreaterThan(.25);
    expect(share('SLUMS')).toBeLessThan(.75);
    expect(share('SLUMS', { density: 1, banners: 'ALL' })).toBe(1);
  });

  it('a banner is in the shape of its picture, on a dark box, with its own light around it and at its foot', () => {
    const { signs, frames } = placeSigns(row('CORPO', 10, 16, 50), STREET, { density: 1, banners: 'ALL' }), banners = signs.filter(s => s.kind === 'banner');
    expect(banners.length).toBeGreaterThan(9);
    for (const b of banners) {
      expect(b.height / b.width).toBeCloseTo(CELLS.banner.long, 2);
      expect(b.motion).toBe('change');
      expect(b.y - b.height / 2).toBeGreaterThan(3.9);
      const lights = signs.filter(s => s.kind === 'halo' && s.banner === b.cell && Math.hypot(s.x - b.x, s.z - b.z) < 6);
      expect(lights.map(l => !!l.down).sort()).toContain(true);
      expect(lights.some(l => !l.down)).toBe(true);
      expect(frames.some(f => f.width > b.width && f.height > b.height && Math.hypot(f.x - b.x, f.z - b.z) < .5)).toBe(true);
    }
  });

  it('smaller signs for the others: no banner, name on top or company on a building under 20', () => {
    const { signs } = placeSigns(row('MARKETS', 60, 24, 12), STREET, FULL);
    expect(count(signs, 'banner', 'line')).toBe(0);
    for (const kind of ['neon', 'shop', 'poster', 'door', 'blade']) expect(count(signs, kind), kind).toBeGreaterThan(5);
    expect(Math.max(...signs.filter(s => s.kind === 'neon' || s.kind === 'shop').map(s => s.y))).toBeLessThan(11);
  });

  it('a wide low wall gets a screen, on a dark box', () => {
    const { signs, frames } = placeSigns(row('MARKETS', 40, 24, 18), STREET, RULES), screens = signs.filter(s => s.kind === 'screen');
    expect(screens.length).toBeGreaterThan(12);
    for (const s of screens) {
      expect(s.height / s.width).toBeCloseTo(CELLS.screen.long, 3);
      expect(frames.some(f => Math.hypot(f.x - s.x, f.z - s.z) < .5 && f.width > s.width)).toBe(true);
    }
  });

  it('more in MARKETS than SLUMS, and more with a higher SIGN_DENSITY', () => {
    const small = (zone: string, density: number) => count(placeSigns(row(zone, 60, 28, 12), STREET, { density, banners: 'SOME' }).signs, 'neon', 'shop');
    expect(small('MARKETS', 1)).toBeGreaterThan(1.8 * small('SLUMS', 1));
    expect(small('SLUMS', 5)).toBeGreaterThan(1.8 * small('SLUMS', 1));
    expect(small('SLUMS', .5)).toBeLessThan(small('SLUMS', 1));
  });

  it('small signs only face a street, and none of them without one', () => {
    const buildings = row('MARKETS', 40, 12, 12), { signs } = placeSigns(buildings, STREET, FULL);
    for (const s of signs.filter(s => ['neon', 'shop', 'poster', 'screen'].includes(s.kind))) expect(Math.cos(s.yaw)).toBeCloseTo(1);
    expect(placeSigns(buildings, [], FULL).signs).toEqual([]);
    // A long wall across the way hides the street.
    expect(placeSigns([building('PARK', [part(0, -5, 3000, 9, 1)]), ...buildings], STREET, FULL).signs.filter(s => s.kind === 'neon')).toEqual([]);
  });

  it('a sign out from the corner shows the same picture on both sides, clear of the street', () => {
    const signs = placeSigns(row('MARKETS', 60, 12, 14), STREET, RULES).signs.filter(STANDS_OUT);
    expect(signs.length).toBeGreaterThan(40);
    for (let i = 0; i < signs.length; i += 2) {
      const [a, b] = [signs[i], signs[i + 1]];
      expect([b.kind, b.cell, b.tint, b.motion, b.seed]).toEqual([a.kind, a.cell, a.tint, a.motion, a.seed]);
      expect(Math.cos(a.yaw - b.yaw)).toBeCloseTo(-1);
      expect(a.z + a.width / 2).toBeLessThan(-3);
      // Each on its own side of the box between them.
      expect((a.x - b.x) * Math.sin(a.yaw) + (a.z - b.z) * Math.cos(a.yaw)).toBeCloseTo(.28);
    }
    const close = placeSigns(row('MARKETS', 60, 12, 14), [{ ...STREET[0], width: 15.4 }], RULES).signs;
    expect(close.filter(STANDS_OUT)).toEqual([]);
    expect(count(close, 'neon')).toBeGreaterThan(20);
  });

  it('none where they are turned off for the building, on a park or landmark, on round or leaning walls, or on something low', () => {
    const none = (zone: string, one: Part, more = {}) => expect(placeSigns(Array.from({ length: 20 }, (_, i) => building(zone, [{ ...one, x: i * 40 }], { name: 'The Afterglow', ...more })), STREET, FULL).signs).toEqual([]);
    none('MARKETS', part(0, -15, 16, 30, 14), { signs: false });
    none('PARK', part(0, -15, 16, 30, 14));
    none('LANDMARK', part(0, -15, 16, 30, 14));
    none('MARKETS', part(0, -15, 16, 30, 14, { flat: false }));
    none('MARKETS', part(0, -15, 16, 2.9, 14));
    expect(placeSigns(row('MARKETS', 20, 16, 30, { name: 'The Afterglow' }), STREET, FULL).signs.length).toBeGreaterThan(100);
  });

  it('a building with a name has it over the door every time, and at the top when it is a tower', () => {
    const names = (height: number) => placeSigns(row('SLUMS', 40, 12, height, { name: 'Vic\'s Arms' }), STREET, { density: .5, banners: 'SOME' }).signs.filter(s => s.name);
    const low = names(9), tall = names(40);
    expect(low).toHaveLength(40);
    expect(low.every(s => s.name === 'Vic\'s Arms' && s.kind === 'door' && s.y < 5)).toBe(true);
    expect(tall.filter(s => s.y < 5)).toHaveLength(40);
    expect(tall.some(s => s.y > 30)).toBe(true);
    // With no street near, on the side with the most room before it.
    const yard = placeSigns([building('SLUMS', [part(0, 0, 12, 9, 12)], { name: 'The Yard' }), building('SLUMS', [part(0, 10, 60, 9, 4), part(-12, 0, 4, 9, 30), part(12, 0, 4, 9, 30)])], [], RULES).signs.filter(s => s.name);
    expect(yard.map(s => [s.name, Math.round(Math.cos(s.yaw))])).toEqual([['The Yard', -1]]);
    const unnamed = placeSigns(row('SLUMS', 40, 12, 9), STREET, RULES).signs;
    expect(unnamed.some(s => s.name)).toBe(false);
    expect(count(unnamed, 'door')).toBeLessThan(30);
  });

  it('letters on the roof stand on posts and read from both sides, only where nothing is above', () => {
    const { signs: all, frames } = placeSigns(row('MARKETS', 40, 12, 9), STREET, RULES), signs = all.filter(s => s.kind === 'door' && s.y > 9);
    expect(signs.length).toBeGreaterThan(20);
    expect(signs.length % 2).toBe(0);
    expect(Math.cos(signs[0].yaw - signs[1].yaw)).toBeCloseTo(-1);
    expect(frames.filter(f => f.y > 9)).toHaveLength(signs.length / 2 * 3);
    // Another building hangs over the front of the roof.
    const under = row('MARKETS', 40, 12, 9), over = under.map(b => building('PARK', [part(b.parts[0].x, -9, 12, 4, 4, { y: 9.6 })]));
    expect(placeSigns([...under, ...over], STREET, RULES).signs.filter(s => s.kind === 'door' && s.y > 9)).toEqual([]);
  });

  it('tubes of light on some towers: one to three on one wall in one color, along its edges, not all to the full height, clear of everything else', () => {
    const buildings = row('CORPO', 160, 16, 50), { signs } = placeSigns(buildings, STREET, FULL), ways = new Set<string>();
    for (const { parts: [p] } of buildings) {
      const near = signs.filter(s => Math.abs(s.x - p.x) < 11), tubes = near.filter(s => s.kind === 'line');
      if (!tubes.length) continue;
      const { yaw, tint } = tubes[0], along = (s: PlacedSign) => (s.x - p.x) * Math.cos(yaw) - (s.z - p.z) * Math.sin(yaw), half = Math.abs(Math.cos(yaw)) > .5 ? 8 : 7;
      ways.add(tubes.map(s => `${Math.round((s.y - s.height / 2) / 5)}-${Math.round((s.y + s.height / 2) / 5)}`).sort().join(' '));
      expect(tubes.length).toBeLessThan(4);
      for (const s of tubes) {
        expect([s.yaw, s.tint, s.motion]).toEqual([yaw, tint, 'still']);
        expect(s.y - s.height / 2).toBeGreaterThan(.4);
        expect(s.y + s.height / 2).toBeLessThan(49.8);
        // At an edge, or one or two places in from it.
        expect([.6, 1.9, 3.2].some(d => Math.abs(half - d - Math.abs(along(s))) < .01), `${along(s)}`).toBe(true);
        for (const o of near.filter(o => SOLID(o) && o.kind !== 'line')) expect(Math.hypot(o.x - s.x, o.z - s.z) > o.width / 2 + .4 || Math.abs(o.y - s.y) > (o.height + s.height) / 2).toBe(true);
      }
    }
    expect(ways.size).toBe(6);
  });

  it('neon in many colors, and a few that flicker', () => {
    const { signs } = placeSigns(row('MARKETS', 60, 12, 12), STREET, FULL), neon = signs.filter(s => s.kind === 'neon');
    expect(new Set(neon.map(s => s.tint))).toEqual(new Set(NEON.keys()));
    const flicker = neon.filter(s => s.motion === 'flicker').length / neon.length;
    expect(flicker).toBeGreaterThan(.05);
    expect(flicker).toBeLessThan(.25);
  });
});
