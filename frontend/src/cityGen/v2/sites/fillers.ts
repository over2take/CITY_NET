import type { Obstacle, RawBuilding, Rng } from '../../types';
import { frame, type Point } from './blockGround';

/** What stands on an open spot. Each takes the size it is given, and is made of the shapes the map already has. Nothing on them moves. */

export type FillerKind = 'pad' | 'court' | 'tower' | 'tanks' | 'homes' | 'hoops' | 'globe';

/** Everything as seen from the middle of the spot: `u` along its longer side, `v` across, `y` the foot of a part. */
export interface Part {
  u: number; v: number; y: number;
  /** Along `u`, up, and along `v`, before it is turned. */
  w: number; h: number; d: number;
  shape?: 'cylinder' | 'sphere' | 'pyramid'; sides?: number;
  /** How it faces, and how far it leans along its own length. */
  turn?: number; tilt?: number;
  /** A cylinder lying down, along `u` or `v`. */
  lay?: 'u' | 'v';
  /** For a tree, which has a name and a color of its own. */
  name?: string; color?: string;
}

export interface FillerRoom {
  /** The spot, never deeper than wide. */
  w: number; d: number;
  rng: Rng;
  /** How high a tower may get. */
  tall: number;
  /** How far past each end of the spot a pipe can run to a building next door, 0 for not at all. */
  ends: [number, number];
  /** Where a crane standing here has the most room for its arm, and how much. */
  swing: (u: number, v: number, top: number) => { turn: number; reach: number };
}
type Look = { name: string; draw: (room: FillerRoom) => Part[] };

const QUARTER = Math.PI / 2;
/** Markings on the ground or a deck. */
const PAINT = .08;

export function kit() {
  const parts: Part[] = [];
  const box = (u: number, y: number, v: number, w: number, h: number, d: number, more: Partial<Part> = {}) => { parts.push({ u, v, y, w, h, d, ...more }); };
  return {
    parts, box,
    drum: (u: number, y: number, v: number, radius: number, h: number, sides = 8) => box(u, y, v, radius * 2, h, radius * 2, { shape: 'cylinder', sides }),
    /** A pipe from one place to another along `u` or `v`, its middle at a height. */
    pipe: (lay: 'u' | 'v', from: number, to: number, y: number, other: number, radius: number, sides = 8) => {
      const mid = (from + to) / 2, long = Math.abs(to - from);
      box(lay === 'u' ? mid : other, y - long / 2, lay === 'u' ? other : mid, radius * 2, long, radius * 2, { shape: 'cylinder', sides, lay });
    },
    strip: (u: number, v: number, w: number, d: number, y = 0) => box(u, y, v, w, PAINT, d),
  };
}
export type Kit = ReturnType<typeof kit>;

/** Places from one end to the other, about this far apart. */
const spread = (from: number, to: number, about: number) => {
  const n = Math.max(1, Math.round((to - from) / about));
  return Array.from({ length: n + 1 }, (_, i) => from + (to - from) * i / n);
};
/** Places around a middle. */
const around = (n: number, radius: number, first = 0) => Array.from({ length: n }, (_, i) => {
  const a = first + i * 2 * Math.PI / n;
  return { a, u: Math.cos(a) * radius, v: Math.sin(a) * radius };
});

// ─── landing pad ───

/** An H in a ring, with a short bar to each side. */
function marks({ drum, strip }: Kit, u: number, v: number, r: number, y: number) {
  const half = r * .26, w = Math.max(.35, r * .07), top = y + PAINT;
  drum(u, y, v, r * .62, PAINT, 16);
  for (const k of [-1, 1]) {
    strip(u + k * half, v, w, half * 2.4, top);
    strip(u + k * r * .78, v, r * .16, w, y);
    strip(u, v + k * r * .78, w, r * .16, y);
  }
  strip(u, v, half * 2 - w, w, top);
}

/** One wide deck on slanted legs, open underneath, with stairs and a small control tower where there is room. */
function padOnLegs({ w, d }: FillerRoom) {
  const k = kit(), { box, drum } = k, r = Math.min(d / 2 - 1.4, 7.5), deep = Math.min(d, r * 2 + 3), room = Math.min(w - r * 2 - 1, 7.5), beside = room > 5, u = beside ? -room / 2 : 0, high = 5;
  drum(u, high - .55, 0, r, .55);
  drum(u, high - 1, 0, r * .86, .45);
  marks(k, u, 0, r, high);
  drum(u, 0, 0, r * .16, high - 1);
  const lean = .42, leg = (high - .8) / Math.cos(lean), middle = (high - .9) / 2;
  for (const { a } of around(4, 0, Math.PI / 4)) {
    const at = (far: number) => [u + Math.cos(a) * far, Math.sin(a) * far];
    const [lu, lv] = at(r * .6), [fu, fv] = at(r * .6 - .95);
    box(lu, middle - leg / 2, lv, .7, leg, .7, { turn: -a, tilt: -lean });
    box(fu, 0, fv, 1.5, .35, 1.5, { turn: -a });
  }
  for (const p of around(8, r * .95, Math.PI / 8)) box(u + p.u, high, p.v, .3, .6, .3);
  if (!beside) return k.parts;
  const t = u + r + Math.min(room - 1.5, 6.5) - 1.9, v = -deep * .16;
  box(t, 0, v, 3.4, high + 3, 3.4);
  box(t, high + 3, v, 4.6, .3, 4.6);
  box(t, high + 3.3, v, 3.8, 1.8, 3.8);
  box(t, high + 5.1, v, 4.6, .3, 4.6);
  drum(t, high + 5.4, v, .1, 3, 6);
  box((u + r + t) / 2 - .6, high - .45, v, Math.max(1, t - u - r), .4, 1.6);
  if (room > 7) {
    const from = u + r + 6, long = 6.4, steps = 9;
    for (let i = 0; i < steps; i++) box(from - long * (i + .5) / steps, 0, deep * .14, long / steps, high * (i + 1) / steps, 1.6);
  }
  return k.parts;
}

/** Two decks at two heights, either side of a slim tower. */
function padTwin({ w, d }: FillerRoom) {
  const k = kit(), { box, drum } = k, r = Math.min(d / 2 - 1.4, (w - 7) / 4, 6), u = Math.min(r + 2.4, w / 2 - r - 1);
  for (const [side, high] of [[-1, 4], [1, 8]]) {
    drum(side * u, 0, 0, r * .3, high - 1.1);
    drum(side * u, high - 1.1, 0, r * .62, .5);
    drum(side * u, high - .6, 0, r, .6);
    marks(k, side * u, 0, r, high);
    box(side * (u - r), high - .5, 0, Math.max(1.2, (u - r) * 2), .4, 2.2);
  }
  box(0, 0, 0, 3.6, 13, 3.6);
  box(0, 13, 0, 5, .4, 5);
  box(0, 13.4, 0, 3.8, 1.9, 3.8);
  box(0, 15.3, 0, 4.6, .3, 4.6);
  drum(0, 15.6, 0, .1, 4, 6);
  return k.parts;
}

/** A low hall with the deck as its roof, set out over the front on columns. */
function padOnRoof({ w, d }: FillerRoom) {
  const k = kit(), { box, drum } = k, r = Math.min(d / 2 - 1.2, 7.5), deep = Math.min(d, r * 2 + 4), wide = Math.min(w - 2, r * 2 + 12), u = wide / 2 - r, high = 6.4, hall = wide - r * .7;
  box(-r * .35, 0, 0, hall - 2, high - .7, deep * .62);
  for (let i = 0; i < 4; i++) box(-wide / 2 + 3 + i * (hall - 6) / 3, .9, deep * .31 + .05, 2.2, 2.6, .12);
  drum(u, high - .7, 0, r, .7);
  marks(k, u, 0, r, high);
  for (const s of [-1, 1]) box(u + r * .72, 0, s * r * .45, .8, high - .7, .8);
  const a = -wide / 2 + 2.6;
  box(a, high - .7, 0, 4, 4.2, deep * .4);
  box(a, high + 3.5, 0, 4.8, .3, deep * .4 + .8);
  drum(a, high + 3.8, 0, .1, 3.2, 6);
  return k.parts;
}

// ─── night food court ───

/** A table with four stools. */
function table({ drum }: Kit, u: number, v: number, first: number) {
  drum(u, 0, v, .2, .85, 6);
  drum(u, .85, v, .95, .14);
  for (const s of around(4, 1.55, first)) drum(u + s.u, 0, v + s.v, .34, .52, 6);
}

/** Two rows of stalls under awnings, with tables between them. */
function courtRows({ w, d, rng }: FillerRoom) {
  const k = kit(), { box, drum } = k, wide = Math.min(w - 2, 34), deep = Math.min(d - 2, 24), stall = 4.2, count = Math.floor(wide / 5), step = wide / count;
  for (const s of [-1, 1]) {
    const v = s * (deep / 2 - stall / 2), front = v - s * stall / 2;
    box(0, 0, s * (deep / 2 - .15), wide, 3, .3);
    box(0, 3.3, v - s * .3, wide + .8, .22, stall + 1);
    for (let i = 0; i <= count; i++) box(-wide / 2 + i * step, 0, front, .22, 3.3, .22);
    for (let i = 0; i < count; i++) {
      const u = -wide / 2 + (i + .5) * step;
      if (rng() < .12) { box(u, 0, front + s * .3, step - .5, 3, .2); continue; }
      box(u, 0, front + s * .5, step - 1, 1.05, .9);
      for (const m of [-.75, .75]) drum(u + m, 1.05, front + s * .5, .32, .4);
      box(u + (rng() - .5) * 1.2, 0, v + s * 1.1, 1.7, 2.1, .8);
    }
  }
  const edge = deep / 2 - stall - 2.8;
  for (const v of edge >= 1.9 ? spread(-edge, edge, 4.6) : [0]) for (const u of spread(-wide / 2 + 2.4, wide / 2 - 2.4, 5.4)) if (rng() >= .14) table(k, u + (rng() - .5) * .8, v, .5);
  return k.parts;
}

/** One kitchen in the middle, a counter all around it, and tables under four small roofs at the corners. */
function courtKitchen({ w, d, rng }: FillerRoom) {
  const k = kit(), { box, drum } = k, wide = Math.min(w - 2, 30), deep = Math.min(d - 2, 24), a = Math.min(7, wide * .3), b = Math.min(6, deep * .3);
  box(0, 0, 0, a - 1.6, 3.6, b - 1.6);
  box(0, 3.6, 0, a + 2.4, .25, b + 2.4);
  box(0, 3.85, 0, a * .4, 1.3, b * .4);
  drum(a * .32, 3.85, -b * .3, .35, 2.2);
  for (const s of [-1, 1]) {
    box(0, 0, s * (b / 2 + .2), a + 1, 1.05, .7);
    box(s * (a / 2 + .2), 0, 0, .7, 1.05, b - .3);
    for (const m of [-1, 1]) box(s * (a / 2 + 1), 0, m * (b / 2 + 1), .22, 3.6, .22);
    for (const i of [-1, 0, 1]) {
      drum(i * a * .34, 0, s * (b / 2 + 1.1), .34, .62, 6);
      drum(s * (a / 2 + 1.1), 0, i * b * .3, .34, .62, 6);
    }
  }
  const u = wide / 2 - 2.6, v = deep / 2 - 2.6;
  for (const s of [-1, 1]) for (const q of [-1, 1]) {
    drum(s * u, 0, q * v, .14, 3.2, 6);
    drum(s * u, 3.2, q * v, 2.5, .22);
    drum(s * u, .85, q * v, 1.15, .14);
    for (const p of around(4, 1.8, .5)) drum(s * u + p.u, 0, q * v + p.v, .34, .52, 6);
  }
  if (wide > 22 && deep >= 19) for (const q of [-1, 1]) for (const s of [-3.2, 3.2]) table(k, s, q * v, rng());
  return k.parts;
}

// ─── unfinished tower ───

/** Finished at the foot, floors and columns above, nothing but columns at the top, and a crane. None where its arm has no room. */
function tower({ w, d, rng, tall, swing }: FillerRoom) {
  const k = kit(), { box, pipe, parts } = k, wide = Math.min(w - 3, 18), deep = Math.min(d - 3, 18), floor = 3.2, floors = Math.max(6, Math.min(16, Math.round(tall * .85 / floor))), clad = Math.max(2, Math.round(floors * .35));
  const mid = -Math.max(0, (w - wide) / 2 - 2) * .5, us = spread(-wide / 2 + .4, wide / 2 - .4, 5.6), vs = spread(-deep / 2 + .4, deep / 2 - .4, 5.6);
  const top = floors * floor + 9, cu = mid + 3.4, cv = 3.4, room = swing(cu, cv, top), reach = Math.min(24, wide * 1.25, room.reach);
  if (reach < 9) return [];
  box(mid, 0, 0, wide, clad * floor, deep);
  for (let i = clad; i < floors; i++) {
    const last = i === floors - 1;
    for (const u of us) for (const v of vs) {
      if (Math.abs(u) < wide / 2 - .5 && Math.abs(v) < deep / 2 - .5 || last && rng() < .3) continue;
      box(mid + u, i * floor, v, .5, floor, .5);
    }
    if (i > clad) box(mid - (last ? wide * .2 : 0), i * floor - .3, 0, last ? wide * .6 : wide, .3, deep);
  }
  box(mid, clad * floor, 0, 4, (floors - clad) * floor + 1.4, 4);
  // The mast stands beside the core. Everything on it points where there is room.
  box(cu, clad * floor, cv, 1.1, top - clad * floor, 1.1);
  const { at } = frame({ x: cu, z: cv }, { x: Math.cos(room.turn), z: -Math.sin(room.turn) });
  const arm = (u: number, y: number, v: number, aw: number, h: number, ad: number, tilt = 0) => { const p = at(u, v); parts.push({ u: p.x, v: p.z, y: top + y, w: aw, h, d: ad, turn: room.turn, tilt }); };
  const back = Math.min(9, reach * .6), load = reach * .72;
  arm(reach / 2, .5, 0, reach, .7, .8);
  arm(-back / 2, .5, 0, back, .7, .8);
  arm(1.4 - back, -1.4, 0, 2.2, 2, 1.8);
  arm(1.2, -1.2, 1.2, 1.7, 1.7, 1.5);
  arm(0, 1.2, 0, .5, 4, .5);
  arm(load, -11.6, 0, 5, .5, .5);
  arm(load, -11.1, 0, .14, 11.6, .14);
  for (const u of [reach * .8, 1 - back]) arm(u / 2, 3.2, 0, Math.hypot(u, 4), .14, .14, -Math.atan2(4, Math.abs(u)) * Math.sign(u));
  // Steel lying ready beside it.
  const free = w / 2 - mid - wide / 2;
  if (free > 4) for (let i = 0; i < 3; i++) for (let j = 0; j < 3 - i; j++) pipe('v', -4.5, 4.5, .45 + i * .8, mid + wide / 2 + free / 2 + (j - (2 - i) / 2) * .95, .42);
  return parts;
}

// ─── tanks and pipes ───

/** One or two rows of tanks, and pipes on trestles along them to the building next door. */
function tanks({ w, d, rng, ends }: FillerRoom) {
  const k = kit(), { box, drum, pipe } = k, wide = Math.min(w - 2, 44), both = d > 20, lane = 3.4, r = Math.min(5.4, both ? (Math.min(d, 28) - 2 - lane) / 4 : (d - 3 - lane) / 2);
  const count = Math.max(2, Math.floor((wide - 1) / (r * 2 + 1.4))), step = wide / count, rack = both ? 0 : -d / 2 + 2.4;
  for (const s of both ? [-1, 1] : [1]) for (let i = 0; i < count; i++) {
    const u = -wide / 2 + (i + .5) * step, v = both ? s * (lane / 2 + r + .2) : rack + lane / 2 + r, high = r * (1.1 + rng() * .7), size = Math.min(r, step / 2 - .4);
    if (both && s === 1 && i === count - 1) {
      box(u, 0, v, Math.min(step - 1.6, r * 2), 4.6, r * 1.7);
      box(u, 4.6, v, 2.2, 1.6, 2.2);
    } else if (rng() < .22) {
      box(u, 1.4, v, size * 1.8, size * 1.8, size * 1.8, { shape: 'sphere', sides: 12 });
      for (const p of around(4, size * .72, Math.PI / 4)) box(u + p.u, 0, v + p.v, .35, size * .95, .35);
    } else {
      drum(u, 0, v, size, high, 12);
      drum(u, high, v, size * .96, .35, 12);
      drum(u, high + .35, v, size * .22, .8);
    }
    pipe('v', rack, v - s * r * .8, 4.05, u + .5, .24);
  }
  for (const [v, y, radius] of [[-.75, 3.35, .42], [.2, 3.3, .36], [.95, 3.25, .28]]) pipe('u', -wide / 2 - (ends[0] && ends[0] + (w - wide) / 2), wide / 2 + (ends[1] && ends[1] + (w - wide) / 2), y, rack + v, radius);
  for (const u of spread(-wide / 2 + .5, wide / 2 - .5, 6.5)) {
    box(u, 0, rack - 1.3, .3, 2.7, .3);
    box(u, 0, rack + 1.4, .3, 2.7, .3);
    box(u, 2.6, rack, .35, .3, 3.1);
  }
  return k.parts;
}

// ─── container homes ───

/** Containers stacked around a yard and pushed out of line, with walkways, stairs and windows. */
function homes({ w, d, rng }: FillerRoom) {
  const k = kit(), { box, drum } = k, long = 6.4, deep = 2.7, high = 2.4, wide = Math.min(w - 2, 42), across = Math.min(d - 2, 26), count = Math.floor(wide / (long + .35)), step = wide / count;
  for (const s of [-1, 1]) {
    const v = s * (across / 2 - deep / 2 - .5), highs = Array.from({ length: count }, () => 2 + Math.floor(rng() * 2.7));
    highs[Math.floor(rng() * count)] = 4;
    highs.forEach((stack, i) => {
      const u = -wide / 2 + (i + .5) * step;
      for (let n = 0; n < stack; n++) {
        const y = n * high, own = v - s * (n && rng() < .4 ? (rng() - .35) * 1.3 : 0);
        box(u, y, own, long, high - .05, deep);
        // Its windows, on the yard and at the back.
        if (rng() < .55) box(u + (rng() < .5 ? -1.4 : 1.4), y + .9, own - s * (deep / 2 + .05), 1.5, .85, .12);
        if (rng() < .4) box(u + (rng() - .5) * 3, y + .9, own + s * (deep / 2 + .05), 1.5, .85, .12);
        if (n) box(u, y - .12, v - s * (deep / 2 + 1), step, .14, 1.5);
      }
      const roof = stack * high, what = rng();
      if (what < .3) drum(u - 1.6, roof, v, .9, 1.7);
      else if (what < .55) { drum(u + 2, roof, v, .06, 3, 6); drum(u + 2, roof + 2.6, v, .7, .12); }
      else if (what < .75) box(u + 1, roof, v, 1.7, .9, 1.4);
    });
    // Stairs up the front, one run to a floor, side by side.
    const u = -wide / 2 + (highs.indexOf(4) + .5) * step;
    for (let n = 0; n < 3; n++) box(u + (n % 2 ? .3 : -.3), n * high + high / 2 - .12, v - s * (deep / 2 + 2.15), Math.hypot(4.4, high), .16, .9, { tilt: (n % 2 ? -1 : 1) * Math.atan2(high, 4.4) });
  }
  // The yard: a pair across the end where there is room, a fire drum and a few seats.
  const a = across / 2 - deep - 2;
  if (wide > 26 && a > 3.4) for (let n = 0; n < 2; n++) box(wide / 2 - deep / 2 - .2 - n * .4, n * high, 0, deep, high - .05, Math.min(long, a * 2 - 1.6));
  const u = -wide * .12;
  drum(u, 0, 0, .7, 1.2);
  for (const p of around(3, 2.4, .4)) box(u + p.u, 0, p.v, 1.6, .5, .6, { turn: QUARTER - p.a });
  return k.parts;
}

// ─── ball court ───

/** A hoop at one end of a court, its board facing `-s`. */
function hoop({ box, drum }: Kit, end: number, s: number, v: number) {
  box(end + s * .7, 0, v, .3, 4.4, .3);
  box(end + s * .1, 3.1, v, .15, 1.5, 2.4);
  box(end + s * .4, 3.4, v, .7, .2, .2);
  drum(end - s * .55, 3.2, v, .5, .1);
}
/** Two lights on tall posts, either side of a court. */
function lights({ box }: Kit, u: number, v: number, half: number) {
  for (const q of [-1, 1]) {
    box(u, 0, v + q * (half + .8), .2, 6.5, .2);
    box(u, 6.5, v + q * (half + .8), 1.6, .25, .5);
  }
}

/** Lines on the ground, two hoops, and steps to sit on along one side where there is room. */
function courtFull({ w, d }: FillerRoom) {
  const k = kit(), { box, drum, strip } = k, seats = d > 19, long = Math.min(w - 4, 26), wide = Math.min(d - (seats ? 7.5 : 4), 14), v = seats ? -2.2 : 0;
  for (const s of [-1, 1]) {
    const end = s * long / 2;
    strip(0, v + s * wide / 2, long, .3);
    strip(end, v, .3, wide);
    for (const q of [-2, 2]) strip(end - s * 2.5, v + q, 5, .3);
    strip(end - s * 5, v, .3, 4);
    hoop(k, end, s, v);
    lights(k, end - s, v, wide / 2);
  }
  strip(0, v, .3, wide);
  drum(0, 0, v, 1.9, PAINT + .02, 16);
  if (seats) for (let i = 0; i < 3; i++) box(0, 0, v + wide / 2 + 2 + i * 1.2, long * .7, .7 * (i + 1), 1.2);
  return k.parts;
}

/** Two half courts back to back, with steps between them to sit on from both sides. */
function courtHalves({ w, d }: FillerRoom) {
  const k = kit(), { box, strip } = k, wide = Math.min(d - 4, 13), long = Math.min((w - 9) / 2, 10), from = 3;
  for (let i = 0; i < 3; i++) box(0, i * .65, 0, 4.2 - i * 1.4, .65, wide * .8);
  for (const s of [-1, 1]) {
    const end = s * (from + long);
    for (const q of [-1, 1]) strip(s * (from + long / 2), q * wide / 2, long, .3);
    strip(s * from, 0, .3, wide);
    strip(end, 0, .3, wide);
    for (const q of [-1.7, 1.7]) strip(end - s * long * .22, q, long * .44, .3);
    strip(end - s * long * .44, 0, .3, 3.7);
    hoop(k, end, s, 0);
    lights(k, end - s * .6, 0, wide / 2);
  }
  return k.parts;
}

// ─── holo globe ───

/** A round stage with a globe over it, a ring around the globe, and low seats around. */
function globe({ d }: FillerRoom) {
  const { parts, box, drum } = kit(), r = Math.min(d / 2 - 1.5, 10), ball = r * .55, middle = 3.2 + ball;
  drum(0, 0, 0, r * .62, .5, 16);
  drum(0, .5, 0, r * .46, .5, 16);
  drum(0, 1, 0, r * .2, .6);
  drum(0, 1.6, 0, r * .07, 1.7, 6);
  box(0, middle - ball, 0, ball * 2, ball * 2, ball * 2, { shape: 'sphere', sides: 12 });
  box(0, middle - .1, 0, ball * 2.9, .2, ball * 2.9, { shape: 'cylinder', sides: 16, tilt: .35 });
  for (const p of around(8, r * .9, Math.PI / 8)) box(p.u, 0, p.v, .8, .55, r * .42, { turn: -p.a });
  return parts;
}

/** `name` is what a part of it is called on the map, as the generator's other buildings are. `long` is the longest one worth making. */
export const FILLERS: Record<FillerKind, { name: string; long: number; looks: Look[] }> = {
  pad: { name: 'CORPO', long: 34, looks: [{ name: 'Landing Pad, On Legs', draw: padOnLegs }, { name: 'Landing Pad, Two Decks', draw: padTwin }, { name: 'Landing Pad, On a Roof', draw: padOnRoof }] },
  court: { name: 'URBAN', long: 38, looks: [{ name: 'Food Court, Two Rows', draw: courtRows }, { name: 'Food Court, One Kitchen', draw: courtKitchen }] },
  tower: { name: 'URBAN', long: 34, looks: [{ name: 'Unfinished Tower', draw: tower }] },
  tanks: { name: 'INDUSTRIAL', long: 48, looks: [{ name: 'Tanks and Pipes', draw: tanks }] },
  homes: { name: 'SLUMS', long: 46, looks: [{ name: 'Container Homes', draw: homes }] },
  hoops: { name: 'URBAN', long: 36, looks: [{ name: 'Ball Court, Full', draw: courtFull }, { name: 'Ball Court, Two Halves', draw: courtHalves }] },
  globe: { name: 'URBAN', long: 34, looks: [{ name: 'Holo Globe', draw: globe }] },
};

/** Parts as the map takes them, standing at a place and facing a direction. All of it is one structure, so a click finds the whole. */
export function standing(parts: Part[], called: string, place: Point, way: Point, id: string): RawBuilding[] {
  const { box } = frame(place, way);
  return parts.map(({ u, v, y, w, h, d, shape = 'box', sides, turn = 0, tilt, lay, name = called, color = '' }, i) => {
    const at: Obstacle = box(u, v, w, d);
    return {
      ...at, y, height: h, rotation: (at.rotation ?? 0) + turn, name, shape, color, has_signage: 0, temp_block_id: id,
      ...sides ? { polyCount: sides } : {}, ...tilt ? { rotation_z: tilt } : {},
      ...lay === 'u' ? { rotation_z: QUARTER } : lay ? { rotation_x: QUARTER } : {}, ...i ? { parent_name: 'ROOT' } : {},
    };
  });
}

/** One filler, standing at a place with its long side along a direction. */
export function filler(kind: FillerKind, look: number, room: FillerRoom, place: Point, way: Point, id: string): RawBuilding[] {
  const { name, looks } = FILLERS[kind];
  return standing(looks[look % looks.length].draw(room), name, place, way, id);
}
