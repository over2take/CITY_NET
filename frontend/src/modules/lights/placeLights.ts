import type { SignedBuilding } from '../signs/generated/placeSigns';
import { joinStreets, type JoinedStreets } from '../../utils/joinedStreets';
import { SIDEWALK_WIDTH } from '../../utils/junctions';
import { pointToSegmentDist } from '../../utils/overpassHelpers';
import type { RoadSegment } from '../../utils/roadHelpers';

// STREET LIGHTS (2026-12-26; approved mockup docs/mockups/lights.html): where a city's lamps, crossings, bus stops and vending machines stand. It
// is worked out from the streets each time and saved nowhere, so every map has them, an older one too, and they go along when a street moves.
// Everything stands on a sidewalk, clear of the pavement, the corners, walls and raised roads.

/** A place on the ground. At a `yaw` of 0 it faces +z, and a thing on a sidewalk faces its street. */
export interface Spot { x: number; z: number; yaw: number }
export interface Lamp extends Spot {
  /** How far its arm reaches over the street. */
  reach: number;
  /** Its place in the order, 0 to 1: it is there when LIGHT_DENSITY is above that. */
  rank: number;
}
/** Something with a color of its own, one of the theme's. */
export interface Tinted extends Spot { tint: number }
export interface Crossing extends Spot { width: number }
export interface Lights { lamps: Lamp[]; crossings: Crossing[]; stops: Tinted[]; machines: Tinted[] }
/** A raised road, by the line it follows. */
export interface Raised { points: { x: number; z: number }[]; width: number }
type Point = { x: number; z: number };

const CELL = 14, ZONES = new Set(['CORPO', 'MARKETS', 'URBAN', 'SLUMS', 'INDUSTRIAL']);
/** From one lamp to the next along a street, and the width from which it has them on both sides. */
const LAMP_GAP = 24, WIDE = 7;
/** How likely a stretch of sidewalk has vending machines, by what is beside it. */
const MACHINES: Record<string, number> = { MARKETS: .4, URBAN: .16, SLUMS: .12, CORPO: .07 };
/** SLUMS miss some of their lamps. */
const BROKEN = .3;

/** The order the lamps of a street come in, so that any share of them is spread evenly along it: at half, every other one. */
function order(n: number) {
  let turned = 0;
  for (let bit = 0; bit < 10; bit++) turned = turned * 2 + (n >> bit & 1);
  return turned / 1024;
}
/** Always the same number, 0 to 1, for the same place. */
const chance = (x: number, z: number, n: number) => { const v = Math.sin(x * 12.9898 + z * 78.233 + n * 37.719) * 43758.5453; return v - Math.floor(v); };
const clear = (list: Point[], x: number, z: number, far: number) => !list.some(p => Math.hypot(p.x - x, p.z - z) < far);

/** The lamps of a share of them, 0 to 1. Fewer only takes some away: the ones that stay don't move. */
export const lampsAt = (lamps: Lamp[], share: number) => lamps.filter(l => l.rank < share);

/** Things by the squares they lie in, to look only at what is near. */
class Near<T> {
  private readonly cells = new Map<string, T[]>();
  add(it: T, x0: number, x1: number, z0: number, z1: number) {
    for (let x = Math.floor(x0 / CELL); x <= Math.floor(x1 / CELL); x++) for (let z = Math.floor(z0 / CELL); z <= Math.floor(z1 / CELL); z++) {
      const list = this.cells.get(`${x},${z}`);
      if (list) list.push(it);
      else this.cells.set(`${x},${z}`, [it]);
    }
  }
  at(x: number, z: number): T[] { return this.cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []; }
}

/** Whether a point is within these outlines, holes left out. */
function within(loops: { points: Point[] }[]) {
  const rows = new Map<number, [Point, Point][]>(), HIGH = 6;
  for (const { points } of loops) points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    for (let row = Math.floor(Math.min(a.z, b.z) / HIGH); row <= Math.floor(Math.max(a.z, b.z) / HIGH); row++) {
      const list = rows.get(row);
      if (list) list.push([a, b]);
      else rows.set(row, [[a, b]]);
    }
  });
  return (x: number, z: number) => {
    let odd = false;
    for (const [a, b] of rows.get(Math.floor(z / HIGH)) ?? []) if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) odd = !odd;
    return odd;
  };
}

/** `water` is the outline of each river and lake. `streets` are the outlines the map already has for these roads: older ones have none, and get them here. */
export function placeLights(roads: RoadSegment[], buildings: SignedBuilding[], raised: Raised[], water: Point[][] = [], streets: JoinedStreets = joinStreets(roads)): Lights {
  const out: Lights = { lamps: [], crossings: [], stops: [], machines: [] };
  const walls = new Near<SignedBuilding['parts'][number] & { zone: string }>(), paving = new Near<RoadSegment>();
  for (const { parts, zone } of buildings) for (const p of parts) {
    const r = Math.hypot(p.width, p.depth) / 2;
    walls.add({ ...p, zone }, p.x - r, p.x + r, p.z - r, p.z + r);
  }
  for (const r of roads) {
    const m = (r.width ?? 4) / 2 + 1;
    paving.add(r, Math.min(r.x1, r.x2) - m, Math.max(r.x1, r.x2) + m, Math.min(r.z1, r.z2) - m, Math.max(r.z1, r.z2) + m);
  }
  /** Whether a wall stands there, or closer than `room`. */
  const solid = (x: number, y: number, z: number, room = 0) => walls.at(x, z).some(p => {
    const c = Math.cos(p.rotation), s = Math.sin(p.rotation), dx = x - p.x, dz = z - p.z;
    return p.y < y && p.y + p.height > y && Math.abs(dx * c - dz * s) < p.width / 2 + room && Math.abs(dx * s + dz * c) < p.depth / 2 + room;
  });
  const paved = (x: number, z: number) => paving.at(x, z).some(r => pointToSegmentDist(x, z, r.x1, r.z1, r.x2, r.z2) < (r.width ?? 4) / 2);
  const under = (x: number, z: number, room: number) => raised.some(o => o.points.slice(1).some((b, i) => pointToSegmentDist(x, z, o.points[i].x, o.points[i].z, b.x, b.z) < o.width / 2 + room));
  /** The kind of district there, by the nearest building. */
  const zoneAt = (x: number, z: number) => {
    let near = 20, zone = '';
    for (const dx of [-CELL, 0, CELL]) for (const dz of [-CELL, 0, CELL]) for (const p of walls.at(x + dx, z + dz)) {
      const far = Math.hypot(p.x - x, p.z - z) - Math.min(p.width, p.depth) / 2;
      if (far < near && ZONES.has(p.zone)) [near, zone] = [far, p.zone];
    }
    return zone;
  };
  const landings = raised.flatMap(o => [o.points[0], o.points[o.points.length - 1]]).filter(Boolean);
  const onStreet = within(streets.curbs), onWhole = within(streets.walks), wet = water.map(points => within([{ points }]));
  /** Whether all of it is on a sidewalk: `half` to each side, `deep` to the front and back. */
  const stands = (p: Spot, half: number, deep: number) => [-half, 0, half].every(u => [-deep, deep].every(v => {
    const x = p.x + Math.cos(p.yaw) * u + Math.sin(p.yaw) * v, z = p.z - Math.sin(p.yaw) * u + Math.cos(p.yaw) * v;
    return onWhole(x, z) && !onStreet(x, z) && !wet.some(at => at(x, z));
  }));

  for (const { points, width } of streets.lanes) {
    const run = [0];
    points.slice(1).forEach((p, i) => run.push(run[i] + Math.hypot(p.x - points[i].x, p.z - points[i].z)));
    const length = run[run.length - 1];
    /** A place on the center line, and the way the street goes there. */
    const on = (s: number) => {
      let i = 1;
      while (i < run.length - 1 && run[i] < s) i++;
      const a = points[i - 1], b = points[i], long = run[i] - run[i - 1] || 1, t = (s - run[i - 1]) / long;
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / long, dz: (b.z - a.z) / long };
    };
    /** On the sidewalk there, `off` from the curb. Nothing where a stretch as `wide` as this has no plain curb beside it. */
    const walk = (s: number, side: number, off: number, wide: number) => {
      const c = on(s), nx = -c.dz * side, nz = c.dx * side, most = Math.max(7, width / 2 + 2);
      let curb = 1;
      while (curb < most && paved(c.x + nx * curb, c.z + nz * curb)) curb += .1;
      if (curb >= most) return undefined;
      for (const u of [-wide / 2, wide / 2]) {
        const e = on(Math.max(0, Math.min(length, s + u)));
        if (paved(e.x + nx * (curb + .06), e.z + nz * (curb + .06)) || !paved(e.x + nx * (curb - .5), e.z + nz * (curb - .5))) return undefined;
      }
      return { x: c.x + nx * (curb + off), z: c.z + nz * (curb + off), yaw: Math.atan2(-nx, -nz), curb };
    };

    // Lamps: on both sides of a wide street, and on one side and then the other of the rest.
    const wide = width >= WIDE, count = length < 9 ? 0 : Math.floor((length - 8) / LAMP_GAP) + 1, first = (length - (count - 1) * LAMP_GAP) / 2;
    const from = points[0], to = points[points.length - 1], start = Math.floor(chance(from.x + to.x, from.z + to.z, 13) * 1024);
    for (let i = 0; i < count; i++) for (const side of wide ? [1, -1] : [((i + start) >> 1 ^ (i + start)) & 1 ? 1 : -1]) {
      const w = walk(first + i * LAMP_GAP, side, .38, .8);
      if (!w || !stands(w, .14, .14) || under(w.x, w.z, 4) || !clear(out.lamps, w.x, w.z, wide ? 5 : 9)) continue;
      if (zoneAt(w.x, w.z) === 'SLUMS' && chance(w.x, w.z, 1) < BROKEN) continue;
      if (solid(w.x, 3, w.z, .3) || solid(w.x + Math.sin(w.yaw) * 2, 5.8, w.z + Math.cos(w.yaw) * 2, .3)) continue;
      // On a wide street the ones left at half are on one side and then the other too.
      const place = wide ? i * 2 + (side === (i % 2 ? 1 : -1) ? 0 : 1) : i;
      out.lamps.push({ x: w.x, z: w.z, yaw: w.yaw, reach: Math.min(3.4, w.curb * .85 + .4), rank: order(place + start & 1023) });
    }

    // Crossings: where this street meets another, in line with that one's sidewalk. At a bend nobody crosses.
    if (width >= 5 && length >= 7) for (const [end, way] of [[on(0), -1], [on(length), 1]] as const) {
      const dx = end.dx * way, dz = end.dz * way, x = end.x + dx * SIDEWALK_WIDTH / 2, z = end.z + dz * SIDEWALK_WIDTH / 2, past = { x: x + dx * 2.6, z: z + dz * 2.6 };
      if (!clear(landings, x, z, 9) || under(x, z, 1) || !clear(out.crossings, x, z, 5)) continue;
      const back = { x: end.x - dx, z: end.z - dz }, most = Math.max(6, width / 2 + 1);
      let half = 1;
      while (half < most && [1, -1].every(s => paved(back.x - dz * half * s, back.z + dx * half * s))) half += .1;
      if (![1, -1].some(s => paved(past.x - dz * s * (half + 3.2), past.z + dx * s * (half + 3.2)))) continue;
      out.crossings.push({ x, z, yaw: Math.atan2(dx, dz), width: half * 2 });
    }

    // A bus stop now and then, on the bigger streets.
    if (width >= 6 && length > 34) for (const share of [.36, .64]) {
      const w = walk(length * share, chance(from.x, from.z, 5) < .5 ? 1 : -1, .78, 3.6);
      if (!w || !stands(w, 1.7, .55) || !clear(out.stops, w.x, w.z, 95) || !clear(out.lamps, w.x, w.z, 2.6) || under(w.x, w.z, 3) || solid(w.x, 1, w.z, .6)) continue;
      out.stops.push({ x: w.x, z: w.z, yaw: w.yaw, tint: Math.floor(chance(w.x, w.z, 6) * 3) });
      break;
    }

    // Vending machines, one to three, with their backs to a building.
    for (let s = 7; s < length - 7; s += 9) for (const side of [1, -1]) {
      const w = walk(s, side, SIDEWALK_WIDTH - .32, 2.4);
      if (!w || chance(w.x, w.z, 7) > (MACHINES[zoneAt(w.x, w.z)] ?? 0)) continue;
      if (!solid(w.x - Math.sin(w.yaw) * 1.7, 1, w.z - Math.cos(w.yaw) * 1.7) || under(w.x, w.z, 2) || !clear(out.machines, w.x, w.z, 14) || !clear(out.stops, w.x, w.z, 4)) continue;
      const many = 1 + Math.floor(chance(w.x, w.z, 8) * 3);
      for (let i = 0; i < many; i++) {
        const u = (i - (many - 1) / 2) * .86, one = { x: w.x + Math.cos(w.yaw) * u, z: w.z - Math.sin(w.yaw) * u, yaw: w.yaw };
        if (!solid(one.x, .7, one.z, .34) && stands(one, .4, .26) && clear(out.lamps, one.x, one.z, .9)) out.machines.push({ ...one, tint: Math.floor(chance(one.x, one.z, 9) * 3) });
      }
    }
  }
  return out;
}
