import { CELLS, NEON, type CellKind } from './sheet';

// Where a city's generated signs go: buildings and streets in, a list of flat signs out. It keeps nothing, so a saved map, an old one or one made
// by hand gets its signs the same way, and the same map always gets the same ones.
//
// A sign only goes on a wall that can be seen, and the small ones only on a wall that faces a street. A big building gets a banner up its side, its
// name near the top, a sign out from the corner and tubes of light. The others get small ones near the street.

export interface Part { x: number; y: number; z: number; width: number; height: number; depth: number; rotation: number; /** Straight walls that stand upright, so it can carry a sign. */ flat: boolean }
export interface SignedBuilding { /** Its largest part first. */ parts: Part[]; /** What it counts as: CORPO, MARKETS, URBAN and so on. */ zone: string; signs: boolean; /** What someone called it, for the sign over its door. */ name?: string }
export interface Street { x1: number; z1: number; x2: number; z2: number; width?: number | null }
export interface SignRules { density: number; banners: 'SOME' | 'ALL' }

/** What a sign does: nothing, flicker now and then, or change its picture. */
export type Motion = 'still' | 'flicker' | 'change';
export interface PlacedSign {
  kind: CellKind;
  cell: number;
  /** Its middle. Turned by `yaw` as the map's own parts are: at 0 it faces +z. */
  x: number; y: number; z: number; yaw: number;
  width: number; height: number;
  /** Which of the neon colors it has. */
  tint: number;
  motion: Motion;
  /** A number of its own from 0 to 1, so no two move together. */
  seed: number;
  /** It lies on the ground: the light a sign throws in front of it. */
  down?: boolean;
  /** For the light around a banner: which banner. */
  banner?: number;
  /** Someone's own name for the building, in place of a picture. */
  name?: string;
}
/** What a sign hangs on: a dark box behind it, or a post. */
export interface Frame { x: number; y: number; z: number; yaw: number; width: number; height: number; depth: number }

interface Wall { part: Part; yaw: number; width: number; /** How far it is from the middle of its part. */ out: number; bottom: number; top: number }
interface Taken { u: number; y: number; width: number; height: number }

const NO_SIGNS = new Set(['PARK', 'LANDMARK']);
/** How likely each kind of sign is, by what the building counts as. */
const CHANCE: Record<'banner' | 'title' | 'screen' | 'corner' | 'door' | 'roof' | 'small', Record<string, number>> = {
  banner: { CORPO: .8, MARKETS: .75, URBAN: .58, other: .3 },
  title: { CORPO: .7, MARKETS: .5, URBAN: .5, other: .25 },
  screen: { CORPO: .5, MARKETS: .6, URBAN: .4, other: .12 },
  corner: { MARKETS: .85, URBAN: .5, CORPO: .5, SLUMS: .3, other: .15 },
  door: { MARKETS: .75, CORPO: .55, URBAN: .5, SLUMS: .22, other: .3 },
  roof: { MARKETS: .45, URBAN: .3, INDUSTRIAL: .3, other: .05 },
  /** How many on a wall 8 wide. */
  small: { MARKETS: 5, URBAN: 2.7, SLUMS: 1.2, CORPO: .8, other: .6 },
};
/** The arrangements of the tubes of light on a tower. Each tube: at one edge (1) or the other (-1), how many places in from it, and from where to
 * where up the wall. */
const TUBES: [edge: 1 | -1, step: number, from: number, to: number][][] = [
  [[1, 0, 0, 1], [-1, 0, 0, 1]],
  [[1, 0, .3, 1], [-1, 0, 0, .7]],
  [[1, 0, .1, 1], [1, 1, .4, 1], [1, 2, .65, 1]],
  [[1, 0, 0, .8], [1, 1, .25, 1]],
  [[1, 0, 0, .45], [1, 1, 0, .7], [1, 2, 0, .25]],
  [[1, 0, .45, 1]],
];
const chance = (kind: keyof typeof CHANCE, zone: string) => CHANCE[kind][zone] ?? CHANCE[kind].other;

const clamp = (value: number, least: number, most: number) => Math.max(least, Math.min(most, value));
/** How far one way of facing is from another, 0 for the same to 1 for its back. */
const apart = (a: number, b: number) => Math.abs(Math.sin((a - b) / 2));

function randomFrom(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** What stands around a place, and whether it is on a street. */
class Around {
  private static readonly SIZE = 14;
  private parts = new Map<number, Part[]>();
  private streets = new Map<number, Street[]>();

  constructor(buildings: SignedBuilding[], streets: Street[]) {
    for (const p of buildings.flatMap(b => b.parts)) {
      const reach = Math.hypot(p.width, p.depth) / 2;
      this.put(this.parts, p, p.x - reach, p.x + reach, p.z - reach, p.z + reach);
    }
    for (const s of streets) {
      const half = (s.width ?? 4) / 2;
      this.put(this.streets, s, Math.min(s.x1, s.x2) - half, Math.max(s.x1, s.x2) + half, Math.min(s.z1, s.z2) - half, Math.max(s.z1, s.z2) + half);
    }
  }

  private key(i: number, k: number) { return i * 65536 + k; }
  private at(v: number) { return Math.floor(v / Around.SIZE); }
  private put<T>(to: Map<number, T[]>, one: T, x0: number, x1: number, z0: number, z1: number) {
    for (let i = this.at(x0); i <= this.at(x1); i++) for (let k = this.at(z0); k <= this.at(z1); k++) {
      const list = to.get(this.key(i, k));
      if (list) list.push(one);
      else to.set(this.key(i, k), [one]);
    }
  }

  near(x: number, z: number) { return this.parts.get(this.key(this.at(x), this.at(z))) ?? []; }

  /** Whether something stands here. */
  solid(x: number, y: number, z: number) {
    return this.near(x, z).some(p => {
      if (p.y >= y || p.y + p.height <= y) return false;
      const c = Math.cos(p.rotation), s = Math.sin(p.rotation), dx = x - p.x, dz = z - p.z;
      return Math.abs(dx * c - dz * s) < p.width / 2 && Math.abs(dx * s + dz * c) < p.depth / 2;
    });
  }

  onStreet(x: number, z: number) {
    return (this.streets.get(this.key(this.at(x), this.at(z))) ?? []).some(({ x1, z1, x2, z2, width }) => {
      const long = (x2 - x1) ** 2 + (z2 - z1) ** 2 || 1, t = clamp(((x - x1) * (x2 - x1) + (z - z1) * (z2 - z1)) / long, 0, 1);
      return Math.hypot(x - x1 - (x2 - x1) * t, z - z1 - (z2 - z1) * t) < (width ?? 4) / 2;
    });
  }
}

const wallsOf = (parts: Part[]): Wall[] => parts.filter(p => p.flat && p.height > 1.2).flatMap(part => {
  const { rotation: r, width, depth, y, height } = part;
  return ([[r, width, depth / 2], [r + Math.PI, width, depth / 2], [r + Math.PI / 2, depth, width / 2], [r - Math.PI / 2, depth, width / 2]] as const)
    .map(([yaw, wide, out]) => ({ part, yaw, width: wide, out, bottom: y, top: y + height }));
});

/** A place on a wall: `u` along it from its middle, `d` out from it. */
function spot({ part, yaw, out }: Wall, u: number, d: number) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  return { x: part.x + s * (out + d) + c * u, z: part.z + c * (out + d) - s * u };
}

/** One building's signs, as they are hung. */
class Hanging {
  readonly walls: Wall[];
  /** The walls that face a street, the nearest to one first. */
  readonly front: Wall[];
  readonly top: number;
  private taken = new Map<Wall, Taken[]>();
  private mine: PlacedSign[] = [];

  private readonly building: SignedBuilding;
  private readonly around: Around;
  private readonly rules: SignRules;
  private readonly random: () => number;
  private readonly signs: PlacedSign[];
  private readonly frames: Frame[];

  constructor(building: SignedBuilding, around: Around, rules: SignRules, random: () => number, signs: PlacedSign[], frames: Frame[]) {
    this.building = building;
    this.around = around;
    this.rules = rules;
    this.random = random;
    this.signs = signs;
    this.frames = frames;
    this.walls = wallsOf(building.parts);
    this.top = Math.max(...building.parts.map(p => p.y + p.height));
    this.front = this.walls.map(wall => ({ wall, far: wall.width > 1.6 && wall.bottom < .6 ? this.street(wall) : undefined }))
      .filter((f): f is { wall: Wall; far: number } => f.far !== undefined).sort((a, b) => a.far - b.far || b.wall.width - a.wall.width).map(f => f.wall);
  }

  all() {
    const { density } = this.rules, more = Math.sqrt(density), { name } = this.building;
    // Its own name comes before anything else that could take the place.
    if (name) this.door(density);
    const tall = this.top > 20 ? this.banners(more) : [];
    if (this.top > 24 && this.happens(chance('title', this.building.zone) * more, .9)) this.title();
    if (this.happens(chance('screen', this.building.zone) * density, .9)) this.screen();
    if (this.top > 8 && this.front.length && this.happens(chance('corner', this.building.zone) * density, .95)) this.corner();
    if (tall.length && this.happens(.4 * more, .8)) this.tubes(tall);
    if (!name) this.door(density);
    for (const wall of this.front) this.small(wall, density);
    if (this.top > 4 && this.top < 22 && this.front.length && this.happens(chance('roof', this.building.zone) * density, .8)) this.roof();
  }

  private happens(odds: number, most: number) { return this.random() < Math.min(most, odds); }
  private pick(count: number) { return Math.floor(this.random() * count); }

  /** How far off the street before a wall is. Undefined when there is none, or something stands between. */
  private street(wall: Wall) {
    for (let d = .6; d < 15; d += .7) {
      const { x, z } = spot(wall, 0, d);
      if (this.around.onStreet(x, z)) return d;
      if (this.around.solid(x, wall.bottom + 1.6, z)) return undefined;
    }
    return undefined;
  }

  private faces(wall: Wall) { return this.front.some(f => apart(f.yaw, wall.yaw) < .1); }

  /** How far back someone could stand from here before something is in the way. */
  private open(wall: Wall, u: number, y: number, most: number) {
    for (let d = .35; d < most; d += d < 2 ? .5 : 2) {
      const { x, z } = spot(wall, u, d);
      if (this.around.solid(x, y, z)) return d;
    }
    return most;
  }

  /** Whether nothing at all, not even a ledge, stands within `deep` before this much of a wall. */
  private clean(wall: Wall, u: number, y: number, width: number, height: number, deep: number) {
    const s = Math.sin(wall.yaw), c = Math.cos(wall.yaw), found = new Set<Part>();
    for (let a = -width / 2; ; a = Math.min(width / 2, a + 6)) {
      for (const d of [.2, deep]) {
        const { x, z } = spot(wall, u + a, d);
        for (const p of this.around.near(x, z)) found.add(p);
      }
      if (a >= width / 2) break;
    }
    for (const p of found) {
      if (p.y >= y + height / 2 || p.y + p.height <= y - height / 2) continue;
      const turn = p.rotation - wall.yaw, cos = Math.abs(Math.cos(turn)), sin = Math.abs(Math.sin(turn));
      const across = (cos * p.width + sin * p.depth) / 2, along = (sin * p.width + cos * p.depth) / 2, dx = p.x - wall.part.x, dz = p.z - wall.part.z;
      const v = dx * c - dz * s, d = dx * s + dz * c - wall.out;
      if (Math.abs(v - u) < across + width / 2 && d + along > .08 && d - along < deep) return false;
    }
    return true;
  }

  /** Whether a sign fits on a wall here, beside those already on it. */
  private room(wall: Wall, u: number, y: number, width: number, height: number) {
    return Math.abs(u) + width / 2 <= wall.width / 2 - .12 && y - height / 2 >= wall.bottom + .3 && y + height / 2 <= wall.top - .12
      && !(this.taken.get(wall) ?? []).some(t => Math.abs(t.u - u) < (t.width + width) / 2 + .3 && Math.abs(t.y - y) < (t.height + height) / 2 + .3);
  }

  private add(sign: PlacedSign) {
    this.signs.push(sign);
    if (sign.kind !== 'halo') this.mine.push(sign);
  }

  private hang(wall: Wall, kind: CellKind, cell: number, u: number, y: number, width: number, height: number, out: number, tint: number, motion: Motion = 'still', name?: string) {
    this.add({ kind, cell, ...spot(wall, u, out), y, yaw: wall.yaw, width, height, tint, motion, seed: this.random(), ...(name ? { name } : {}) });
    this.taken.set(wall, [...(this.taken.get(wall) ?? []), { u, y, width, height }]);
  }

  private back(wall: Wall, u: number, y: number, width: number, height: number, depth: number) {
    this.frames.push({ ...spot(wall, u, depth / 2), y, yaw: wall.yaw, width, height, depth });
  }

  private light(wall: Wall, u: number, y: number, width: number, height: number, tint: number, out: number, more: Partial<PlacedSign> = {}) {
    this.add({ kind: 'halo', cell: 0, ...spot(wall, u, out), y, yaw: wall.yaw, width, height, tint, motion: 'still', seed: 0, ...more });
  }

  /** A sign's light: on the wall around it, and on the ground before it when it hangs low. */
  private shine(wall: Wall, u: number, y: number, width: number, height: number, tint: number, strong = 1) {
    this.light(wall, u, y, Math.min(width * 1.7, (wall.width / 2 - Math.abs(u)) * 2), Math.min(height * 2.6, Math.min(y - wall.bottom, wall.top - y) * 2), tint, .05);
    const deep = 3 + strong * 2.4;
    if (wall.bottom < .6 && y - height / 2 < 9) this.light(wall, u, .13, width * 1.5, deep, tint, deep / 2 + .1, { down: true });
  }

  /** Banners up the sides of a big building, on the walls seen from farthest. Gives those walls. */
  private banners(more: number): Wall[] {
    const { long, count } = CELLS.banner, good = this.walls.filter(w => w.top - w.bottom > 10 && w.width > 4.4 && w.top > 17).map(wall => {
      const y = wall.bottom + (wall.top - wall.bottom) * .45, free = Math.min(...[0, .3, -.3].map(k => this.open(wall, wall.width * k, y, 46)));
      return { wall, free, worth: free + (this.faces(wall) ? 16 : 0) + Math.min(24, wall.width * (wall.top - wall.bottom) * .03) + this.random() * 6 };
    }).filter(g => g.free > 11).sort((a, b) => b.worth - a.worth).map(g => g.wall);
    const odds = this.rules.banners === 'ALL' ? 1 : Math.min(.95, chance('banner', this.building.zone) * more), used: Wall[] = [];
    good.forEach((wall, i) => {
      if (used.length > 1 || used.some(u => apart(u.yaw, wall.yaw) < .5) || this.random() > (i && used.length ? odds * .5 : odds)) return;
      const tall = wall.top - wall.bottom, height = clamp(clamp(wall.width * .76, 3.2, 15) * long, 7, tall * .82), width = Math.min(clamp(wall.width * .76, 3.2, 15), height / long);
      const y = Math.max(wall.bottom + tall * .08, wall.bottom < .6 ? 4.6 : 0, 1) + height / 2;
      if (width < 2.8 || y + height / 2 > wall.top - .3 || !this.clean(wall, 0, y, width + .3, height + .3, 5)) return;
      const banner = this.pick(count);
      this.light(wall, 0, y, Math.min(wall.width, width * 1.5), Math.min(tall, height * 1.16), 0, .12, { banner });
      if (wall.bottom < .6 && y - height / 2 < 12) this.light(wall, 0, .13, width * 1.7, 10, 0, 5, { banner, down: true });
      this.back(wall, 0, y, width + .3, height + .3, .3);
      this.hang(wall, 'banner', banner, 0, y, width, height, .34, 0, 'change');
      used.push(wall);
    });
    return good;
  }

  /** Tubes of light on the first tall wall with room for them, in one of the arrangements. All of its tubes or none. */
  private tubes(walls: Wall[]) {
    const width = .9, tint = this.pick(NEON.length), side = this.random() < .5 ? -1 : 1, first = this.pick(TUBES.length);
    const ways = TUBES.map((_, i) => TUBES[(first + i) % TUBES.length]);
    for (const wall of walls) for (const way of ways) {
      const foot = wall.bottom + .5, tall = wall.top - .3 - foot;
      const all = way.map(([edge, step, from, to]) => ({ u: side * edge * (wall.width / 2 - .6 - step * 1.3), y: foot + tall * (from + to) / 2, height: tall * (to - from) }));
      const fits = all.every(({ u, y, height }) => {
        const { x, z } = spot(wall, u, 0);
        return this.room(wall, u, y, width, height) && this.clean(wall, u, y, width, height, 1.6)
          && !this.mine.some(s => Math.hypot(s.x - x, s.z - z) < (s.width + width) / 2 && Math.abs(s.y - y) < (s.height + height) / 2);
      });
      if (!fits) continue;
      for (const { u, y, height } of all) this.hang(wall, 'line', 0, u, y, width, height, .1, tint);
      return;
    }
  }

  /** The name of a tower near its top, on two sides. */
  private title() {
    const tint = this.pick(NEON.length), cell = this.pick(CELLS.door.count), size = (w: Wall) => w.width * Math.min(8, w.top - w.bottom) * w.top;
    let count = 0;
    for (const wall of this.walls.filter(w => w.width > 3.6 && w.top > this.top * .62 && w.top - w.bottom > 2.4).sort((a, b) => size(b) - size(a))) {
      if (count > 1) return;
      const width = Math.min(wall.width * .84, (wall.top - wall.bottom - .8) * 4, 15), height = width / 4, y = wall.top - .5 - height / 2, { x, z } = spot(wall, 0, 0);
      const beside = this.mine.some(o => Math.cos(o.yaw - wall.yaw) > .99 && Math.hypot(o.x - x, o.z - z) < (o.width + width) / 2 + .8 && Math.abs(o.y - y) < (o.height + height) / 2 + .3);
      if (beside || !this.room(wall, 0, y, width, height) || !this.clean(wall, 0, y, width, height, 6)) continue;
      this.shine(wall, 0, y, width, height, tint);
      this.hang(wall, 'door', cell, 0, y, width, height, .14, tint, 'still', this.building.name);
      count++;
    }
  }

  /** A wide screen on a long wall that isn't tall enough for a banner. */
  private screen() {
    const { long, count } = CELLS.screen, size = (w: Wall) => w.width * Math.min(20, w.top - w.bottom);
    const wall = this.walls.filter(w => w.width > 7 && w.top - w.bottom > 6.6 && w.top < 34 && this.faces(w) && !this.taken.has(w)).sort((a, b) => size(b) - size(a))[0];
    if (!wall) return;
    const width = Math.min(13, wall.width * .8, (wall.top - wall.bottom - 3.4) / long), height = width * long, y = Math.min(wall.top - .4 - height / 2, wall.bottom + (wall.bottom < .6 ? 4.4 : .8) + height / 2);
    if (width <= 4 || !this.room(wall, 0, y, width, height) || !this.clean(wall, 0, y, width + .3, height + .3, 9)) return;
    const tint = this.pick(NEON.length);
    this.back(wall, 0, y, width + .24, height + .24, .24);
    this.shine(wall, 0, y, width, height, tint);
    this.hang(wall, 'screen', this.pick(count), 0, y, width, height, .28, tint, 'change');
  }

  /** A sign that stands out from the corner, read from along the street, with a picture on each side. */
  private corner() {
    const wall = this.front[0], over = this.walls.filter(w => apart(w.yaw, wall.yaw) < .1 && Math.abs(w.out - wall.out) < .6 && Math.hypot(w.part.x - wall.part.x, w.part.z - wall.part.z) < .8);
    const top = Math.max(...over.map(w => w.top)), tall = top - wall.bottom, big = top > 24, height = clamp(tall * (big ? .4 : .52), 3.2, 19), width = height / CELLS.blade.long;
    const y = Math.max(3.1, tall * (big ? .2 : .3)) + height / 2, u = (this.random() < .5 ? -1 : 1) * (wall.width / 2 - .25);
    const free = [.2, .6, 1].every(k => [-.45, 0, .45].every(b => { const { x, z } = spot(wall, u, .3 + width * k); return !this.around.solid(x, y + b * height, z); }));
    // Never over the street itself.
    const edge = spot(wall, u, .4 + width);
    if (tall <= 5 || y + height / 2 >= top - .2 || !free || this.around.onStreet(edge.x, edge.z)) return;
    const kind = big || this.random() < .3 ? 'corp' : 'blade', cell = this.pick(CELLS[kind].count), tint = this.pick(NEON.length), motion = this.random() < .12 ? 'flicker' : 'still', seed = this.random();
    const { x, z } = spot(wall, u, .28 + width / 2), yaw = wall.yaw + Math.PI / 2, thick = .22;
    this.frames.push({ x, y, z, yaw, width: width + .12, height: height + .12, depth: thick });
    for (const side of [1, -1]) {
      const off = side * (thick / 2 + .03);
      this.add({ kind, cell, x: x + Math.sin(yaw) * off, y, z: z + Math.cos(yaw) * off, yaw: yaw + (side < 0 ? Math.PI : 0), width, height, tint, motion, seed });
    }
    for (const k of [-.36, .36]) this.frames.push({ ...spot(wall, u, .14), y: y + height * k, yaw: wall.yaw, width: .12, height: .12, depth: .34 });
  }

  /** Over the door, on the wall nearest a street. A building with a name of its own always has it there, or on its most open side with no street near. */
  private door(density: number) {
    const { name, zone } = this.building, fits = (w: Wall) => w.width > 2.6 && w.top - w.bottom > 2.7;
    const wall = this.front.find(fits) ?? (name ? this.walls.filter(w => fits(w) && w.bottom < .6).map(w => ({ w, free: this.open(w, 0, 2.6, 20) })).sort((a, b) => b.free - a.free)[0]?.w : undefined);
    if (!wall || !(name || this.happens(chance('door', zone) * density, .95))) return;
    const width = clamp(wall.width * .55, 1.8, name ? 9 : 5.6), height = width / 4, y = Math.min(wall.top - .2 - height / 2, 2.05 + height / 2);
    if (!this.room(wall, 0, y, width, height) || !this.clean(wall, 0, y, width, height, 2.4)) return;
    const tint = this.pick(NEON.length);
    this.shine(wall, 0, y, width, height, tint);
    this.hang(wall, 'door', this.pick(CELLS.door.count), 0, y, width, height, .1, tint, 'still', name);
  }

  /** Small ones near the street, more of them where the shops are, and posters one above the other at the edge of a tall wall. */
  private small(wall: Wall, density: number) {
    const high = Math.min(wall.top, 11);
    if (high < 3) return;
    const count = Math.floor(chance('small', this.building.zone) * density * clamp(wall.width / 8, .5, 2.4) + this.random());
    for (let i = 0; i < count; i++) for (let tries = 0; tries < 6; tries++) {
      const kind = this.random() < .2 ? 'shop' : 'neon', width = clamp(wall.width * (.24 + this.random() * .22), 1.2, kind === 'shop' ? 3.2 : 4.2), height = width * CELLS[kind].long;
      const u = (this.random() - .5) * (wall.width - width - .3), y = 2.2 + height / 2 + this.random() * this.random() * Math.max(0, high - 2.7 - height);
      if (!this.room(wall, u, y, width, height) || !this.clean(wall, u, y, width, height, 2.4)) continue;
      const tint = this.pick(NEON.length), cell = this.pick(CELLS[kind].count);
      if (kind === 'shop') this.back(wall, u, y, width + .12, height + .12, .14);
      else this.shine(wall, u, y, width, height, tint, .5);
      this.hang(wall, kind, cell, u, y, width, height, kind === 'neon' ? .12 : .17, tint, kind === 'neon' && this.random() < .14 ? 'flicker' : 'still');
      break;
    }
    if (high <= 8 || wall.width <= 4 || this.random() >= .34 * density) return;
    const { long, count: posters } = CELLS.poster, width = clamp(wall.width * .12, .8, 1.5), height = width * long, u = (this.random() < .5 ? -1 : 1) * (wall.width / 2 - width / 2 - .35), first = this.pick(posters);
    for (let i = 0, y = 2.6 + height / 2; i < 5 && y + height / 2 < Math.min(wall.top - .3, 15); i++, y += height + .3) {
      if (this.room(wall, u, y, width, height) && this.clean(wall, u, y, width, height, 2.4)) this.hang(wall, 'poster', (first + i * 5) % posters, u, y, width, height, .06, 0);
    }
  }

  /** Letters on the roof of a building that isn't tall. */
  private roof() {
    const roof = this.building.parts.find(p => p.flat && p.y + p.height > this.top - .05), wall = roof && this.walls.find(w => w.part === roof && this.faces(w));
    if (!wall || wall.width <= 3.6) return;
    const width = clamp(wall.width * .84, 3, 11), height = width / 4, y = this.top + .55 + height / 2;
    const free = [-.5, -.25, 0, .25, .5].every(a => [.2, .6, 1].every(b => [-1.4, -.5, .4].every(d => { const { x, z } = spot(wall, a * width, d); return !this.around.solid(x, this.top + .55 + height * b, z); })));
    if (!free) return;
    const cell = this.pick(CELLS.door.count), tint = this.pick(NEON.length);
    for (const side of [1, -1]) this.add({ kind: 'door', cell, ...spot(wall, 0, -.5 + side * .04), y, yaw: wall.yaw + (side < 0 ? Math.PI : 0), width, height, tint, motion: 'still', seed: 0 });
    for (const k of [-.4, 0, .4]) this.frames.push({ ...spot(wall, width * k, -.62), y: this.top + (height + .55) / 2, yaw: wall.yaw, width: .1, height: height + .55, depth: .1 });
  }
}

export function placeSigns(buildings: SignedBuilding[], streets: Street[], rules: SignRules) {
  const signs: PlacedSign[] = [], frames: Frame[] = [], around = new Around(buildings, streets);
  for (const building of buildings) {
    if (!building.signs || NO_SIGNS.has(building.zone) || !building.parts.some(p => p.y + p.height >= 3)) continue;
    const { x, z } = building.parts[0];
    new Hanging(building, around, rules, randomFrom(Math.imul(Math.round(x * 97), 73856093) ^ Math.imul(Math.round(z * 89), 19349663)), signs, frames).all();
  }
  return { signs, frames };
}
