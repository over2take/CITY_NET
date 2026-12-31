import { submergedSpans, type Polygon } from '../cityGen/water';
import { courseOf, type Course } from './deckCourse';
import type { Station } from './deckParts';
import { bend, cents, clash, gap, OVER, piecesOf, raised, rampable, sloped, steepest, taken, tightest, type Meets, type Spot } from './drawnRamps';
import { SIDEWALK_WIDTH } from './junctions';
import { isUserDefinedName } from './locationHelpers';
import { isTokenShape } from './mapExportBounds';
import { isHighway, parseOverpassPoints, raisedPath, RAMP_TAPER, type OverpassPoint, type OverpassRow } from './overpassHelpers';
import { crossings as crossed } from './raisedJunctions';
import { isRamp } from './ramps';
import type { RoadSegment } from './roadHelpers';

// The ramps between a highway and what passes under it, a street or another highway, as one shape the GM picks: DIAMOND, TWO LOOPS or CLOVERLEAF, and
// NEAR SIDE or TRUMPET where the street ends (docs/mockups/street-ramps.html, 2026-12-30). Traffic keeps right. A ramp comes down beside its street, and
// a short street of its own, a link, leads from there to the middle of it: so curbs, sidewalks, lamps and cars take it as any other place where streets
// meet. A shape is known by its ramps: each has its name and its place on its first point. The links are found by where they end.

export const SHAPES = ['DIAMOND', 'TWO LOOPS', 'CLOVERLEAF', 'NEAR SIDE', 'TRUMPET'] as const;
export type Shape = typeof SHAPES[number];
/** What the GM asks for at a crossing. AUTO is the most that fits without touching a building or a street. */
export type Wanted = Shape | 'AUTO' | 'NONE';
/** What each is, for the panel. */
export const SHAPE_HINT: Record<Wanted, string> = {
  NONE: 'IT PASSES OVER AND NOTHING MORE.',
  AUTO: 'THE MOST THAT FITS WITHOUT TOUCHING A BUILDING OR ANOTHER STREET.',
  DIAMOND: 'FOUR RAMPS. THE LEAST ROOM, AND CARS TURN ONTO THE STREET AT THEIR ENDS.',
  'TWO LOOPS': 'SIX RAMPS, TWO OF THEM LOOPS. ONLY CARS THAT LEAVE THE HIGHWAY WAIT TO TURN.',
  CLOVERLEAF: 'EIGHT RAMPS, FOUR OF THEM LOOPS. NOBODY WAITS TO TURN. THE MOST ROOM.',
  'NEAR SIDE': 'TWO RAMPS, FOR THE SIDE THE STREET COMES TO.',
  TRUMPET: 'FOUR RAMPS, ONE OF THEM A LOOP. EVERY WAY ON AND OFF.',
};
/** What can be placed where a street goes on under a highway, where one ends at it, and where two highways cross. The most first. */
const FITS = { street: ['CLOVERLEAF', 'TWO LOOPS', 'DIAMOND'], end: ['TRUMPET', 'NEAR SIDE'], highway: ['CLOVERLEAF'] } as const satisfies Record<string, readonly Shape[]>;

const NEEDS: Record<Shape, string> = { DIAMOND: 'A STREET THAT GOES ON UNDER THE HIGHWAY', 'TWO LOOPS': 'A STREET THAT GOES ON UNDER THE HIGHWAY', CLOVERLEAF: 'TWO ROADS THAT BOTH GO ON', 'NEAR SIDE': 'A STREET THAT ENDS AT THE HIGHWAY', TRUMPET: 'A STREET THAT ENDS AT THE HIGHWAY' };

/** The width of a ramp, and what is between a loop and the ramp around it. */
const WIDE = 4, CLEAR = 1.2;
/** The slant a link leaves its street at, the least radius of a loop, and the steepest and the tightest a ramp is made. */
const LEAN = Math.PI / 6, LOOP = 14, STEEP = .18, TIGHT = 9;
/** How high a ramp is where a street still passes under it, and what is kept between the two where it is lower. */
export const HEADROOM = 5;
const KEEP = WIDE / 2 + SIDEWALK_WIDTH + .5;
/** A shorter piece of a street that was cut is taken away with the rest: one with an end left, and one between two cuts. */
const STUB = 16, BETWEEN = 40;
/** How far past a highway a street may go and still end there, and how far before it. */
export const PAST = 21;
const BEFORE = 20;
/** The least slant two roads can cross at, as a sine. */
const SLANT = .6;
/** How far from a crossing a street is followed. */
const FAR = 230;
export const STREET = -.2;

/** A street or a highway below. */
interface Below { course: Course; width: number; y: number; row?: OverpassRow; roads: ShapeRoad[]; joined?: number | boolean }
export interface ShapeRoad extends RoadSegment { id?: number; joined?: number | boolean }
export interface Crossing {
  key: string;
  at: Spot;
  /** The top of the highway there. */
  top: number;
  kind: keyof typeof FITS;
  shapes: readonly Shape[];
  high: Meets;
  low: Below;
  /** How far along each of the two it is. */
  s: number;
  t: number;
}
export interface Building { id: number; x: number; y?: number; z: number; width: number; height: number; depth: number; rotation?: number | string | null; shape?: string; name?: string | null; parent_id?: number | null; battle_map_id?: number | null }
export interface ShapeMap { roads: ShapeRoad[]; overpasses: OverpassRow[]; buildings?: Building[]; water?: Polygon[] }

export type ShapeRow = Pick<OverpassRow, 'id' | 'height' | 'width' | 'ramp_length' | 'ramp_length_start' | 'ramp_length_end' | 'pillar_spacing'> & { points: OverpassPoint[] };
/** A shape as it will be built. */
export interface Plan {
  shape: Shape;
  rows: ShapeRow[];
  /** Its links, and what is left of the streets that were in the way. */
  roads: ShapeRoad[];
  /** Streets that go, or are cut, and how many of them. */
  cut: ShapeRoad[];
  /** Buildings in the way, by id. */
  hits: number[];
  problem: string | null;
  /** How much longer a highway has to be for it, in words, if that is what is wrong. */
  short: string | null;
  /** Where it would go, for one there is no room for: its ramps, and how much farther a highway has to reach. */
  tried: Tried;
}
export interface Tried { ramps: Station[][]; reach: Station[][] }

// ---- where a shape can be ------------------------------------------------------------------------------------------------------------------------

const ends = (r: RoadSegment): [Spot, Spot] => [{ x: r.x1, z: r.z1 }, { x: r.x2, z: r.z2 }];
const lengthOf = (r: RoadSegment) => Math.hypot(r.x2 - r.x1, r.z2 - r.z1);
export const keyOf = ({ x, z }: Spot) => `${x.toFixed(1)},${z.toFixed(1)}`;

/** The roads by where they end. */
function byEnds(roads: ShapeRoad[]) {
  const cells = new Map<string, ShapeRoad[]>();
  for (const r of roads) for (const p of ends(r)) { const key = `${Math.round(p.x)},${Math.round(p.z)}`; cells.set(key, [...cells.get(key) ?? [], r]); }
  return (p: Spot) => {
    const found = new Set<ShapeRoad>();
    for (const i of [-1, 0, 1]) for (const k of [-1, 0, 1]) for (const r of cells.get(`${Math.round(p.x) + i},${Math.round(p.z) + k}`) ?? []) if (ends(r).some(e => gap(e, p) < .5)) found.add(r);
    return [...found];
  };
}

/** A street from end to end, through every piece that goes on from this one. */
function follow(road: ShapeRoad, at: ReturnType<typeof byEnds>) {
  const used = new Set([road]), line = ends(road);
  for (const out of [0, 1] as const) {
    let far = 0;
    for (;;) {
      const [p, q] = out ? line.slice(-2) : [line[1], line[0]], long = gap(p, q) || 1;
      const next = at(q).filter(r => !used.has(r) && lengthOf(r) > .3).map(r => {
        const [a, b] = ends(r), to = gap(a, q) < gap(b, q) ? b : a;
        return { r, to, cos: ((to.x - q.x) * (q.x - p.x) + (to.z - q.z) * (q.z - p.z)) / long / (gap(to, q) || 1) };
      }).filter(n => n.cos > .8).sort((a, b) => b.cos - a.cos)[0];
      if (!next || far > FAR) break;
      used.add(next.r);
      far += gap(q, next.to);
      if (out) line.push(next.to); else line.unshift(next.to);
    }
  }
  return { line, roads: [...used] };
}

/** Every place where a highway passes over a street or another highway, or a street ends at one. */
export function shapeCrossings({ roads, overpasses }: ShapeMap): Crossing[] {
  const highways = rampable(overpasses).filter(({ row }) => isHighway(row)), found: Crossing[] = [];
  if (!highways.length) return found;
  const links = linksOf(overpasses, roads), streets = roads.filter(r => !links.includes(r) && lengthOf(r) > .3), at = byEnds(streets);
  const add = (high: Meets, s: number, kind: Crossing['kind'], low: Below, t: number) => {
    const p = high.course.at(s, 0), a = high.course.way(s), b = low.course.way(t), y = high.course.on(s).y;
    if (y - low.y < OVER - .01 || Math.abs(a.x * b.z - a.z * b.x) < SLANT || found.some(c => gap(c.at, p) < 1)) return;
    found.push({ key: keyOf(p), at: p, top: y + .25, kind, shapes: FITS[kind], high, low, s, t });
  };
  for (const high of highways) {
    const { course, path, row } = high, half = row.width / 2;
    const box = (k: 'x' | 'z') => [Math.min(...path.map(p => p[k])) - half - BEFORE, Math.max(...path.map(p => p[k])) + half + BEFORE], [x, z] = [box('x'), box('z')];
    for (const road of streets) {
      if (Math.max(road.x1, road.x2) < x[0] || Math.min(road.x1, road.x2) > x[1] || Math.max(road.z1, road.z2) < z[0] || Math.min(road.z1, road.z2) > z[1]) continue;
      const pair = ends(road), sides = pair.map(p => course.seen(p.x, p.z));
      const inside = (s: number) => s > 1 && s < course.length - 1;
      const over = sides[0].side < 0 !== sides[1].side < 0;
      /** One that stops at the highway without going on under it. */
      const short = !over && ([0, 1] as const).find(i => at(pair[i]).length === 1 && Math.abs(sides[i].side) < half + BEFORE && Math.abs(sides[i].side) < Math.abs(sides[1 - i].side) && inside(sides[i].s));
      if (!over && short === undefined) continue;
      const { line, roads: own } = follow(road, at), path2 = raised(line, () => 0), low: Below = { course: courseOf(path2), width: Math.max(...own.map(r => r.width ?? 4)), y: STREET, roads: own, joined: road.joined };
      if (!over) {
        const end = pair[short as 0 | 1], t = low.course.seen(end.x, end.z).s, out = t < low.course.length / 2 ? -1 : 1;
        // On the way it was going, to the middle of the highway.
        let far = 0;
        const side = Math.sign(sides[short as 0 | 1].side) || 1, still = (d: number) => { const p = low.course.at(t + out * d, 0); return course.seen(p.x, p.z).side * side > 0; };
        while (far < 60 && still(far)) far += .25;
        if (far >= 60) continue;
        const p = low.course.at(t + out * far, 0), s = course.seen(p.x, p.z).s;
        if (inside(s)) add(high, s, 'end', low, t + out * far);
        continue;
      }
      for (const { a: s, b: t } of crossed(course, path, low.course, path2)) {
        if (!inside(s)) continue;
        // It ends here if it goes on for only a little on one side.
        const least = Math.min(t, low.course.length - t), end = low.course.at(t < low.course.length / 2 ? 0 : low.course.length, 0);
        add(high, s, least < PAST && at(end).length < 2 ? 'end' : 'street', low, t);
      }
    }
    for (const other of highways) {
      if (other === high) continue;
      const below = { course: other.course, width: other.row.width, y: other.row.height, row: other.row, roads: [] };
      for (const { a: s, b: t } of crossed(course, path, other.course, other.path)) if (other.course.on(t).y < course.on(s).y) add(high, s, 'highway', below, t);
    }
  }
  return found;
}

// ---- the shapes already there --------------------------------------------------------------------------------------------------------------------

const markOf = (row: { points: string | OverpassPoint[] }) => parseOverpassPoints(row.points)[0]?.shape;
/** The ends of ramps that are on the ground. */
export const feetOf = (overpasses: OverpassRow[]): Spot[] => overpasses.filter(isRamp).flatMap(row => {
  const points = parseOverpassPoints(row.points);
  return points.length > 1 && points[0].y !== undefined ? [points[0], points[points.length - 1]].filter(p => p.y! <= STREET + .01).map(({ x, z }) => ({ x, z })) : [];
});
/** The short streets that lead to the ramps that end at these places, and nowhere else. */
export const linksTo = <R extends RoadSegment>(feet: Spot[], roads: R[]): R[] => (feet.length ? roads.filter(r => ends(r).some(e => feet.some(p => gap(e, p) < .05))) : []);
export const linksOf = (ramps: OverpassRow[], roads: ShapeRoad[]) => linksTo(feetOf(ramps), roads);

/** The links of the ramps of a shape that go with these raised roads. */
export const linksWith = (ids: number[], overpasses: OverpassRow[], roads: ShapeRoad[]) => linksOf(overpasses.filter(r => ids.includes(r.id) && markOf(r)), roads);

export interface Placed { key: string; shape: Shape; at: Spot; ramps: OverpassRow[] }
/** The shapes on a map, each as one thing. */
export function placedShapes(overpasses: OverpassRow[]): Placed[] {
  const found = new Map<string, Placed>();
  for (const row of overpasses) {
    const mark = markOf(row);
    if (!mark) continue;
    const key = keyOf(mark), had = found.get(key);
    if (had) had.ramps.push(row); else found.set(key, { key, shape: mark.name as Shape, at: { x: mark.x, z: mark.z }, ramps: [row] });
  }
  return [...found.values()];
}
/** The one that stands at a crossing. */
export const shapeAt = (placed: Placed[], at: Spot) => placed.find(p => gap(p.at, at) < 3);

// ---- one shape -----------------------------------------------------------------------------------------------------------------------------------

/** One ramp from the bottom to the top. Traffic goes up it if it is `on`. */
interface Made {
  line: Spot[];
  on: boolean;
  /** Where its link leaves the middle of its street. */
  from?: Spot;
  /** Where it leaves the highway below and which way it goes there, and the same at its top, on which side of the highway. */
  foot?: { v: number; way: 1 | -1 };
  top: { u: number; way: 1 | -1; side: 1 | -1 };
}

const unit = (x: number, z: number): Spot => { const long = Math.hypot(x, z) || 1; return { x: x / long, z: z / long }; };
const by = (p: Spot, a: Spot, s: number, b: Spot = p, t = 0): Spot => ({ x: p.x + a.x * s + b.x * t, z: p.z + a.z * s + b.z * t });

/** The ramps of a shape, planned around where the two cross: `u` along the highway and `v` along the road below, to the highway's right. */
function rampsOf({ high, low, s, t, kind }: Crossing, shape: Shape) {
  const under = low.course.way(t), over = high.course.way(s), rise = high.row.height - low.y;
  // The street that ends here comes from the side where `v` is over zero.
  const comes = kind === 'end' ? (t > low.course.length / 2 ? -1 : 1) : 1, right = over.x * under.z - over.z * under.x > 0 ? 1 : -1;
  const turn = kind === 'end' ? comes * right : 1, k = right * turn;
  const H = (u: number, v: number) => high.course.at(s + turn * u, turn * v), hWay = (u: number, sign: number) => { const w = high.course.way(s + turn * u); return { x: w.x * turn * sign, z: w.z * turn * sign }; };
  const L = (u: number, v: number) => low.course.at(t + k * v, -k * u), lWay = (v: number, sign: number) => { const w = low.course.way(t + k * v); return { x: w.x * k * sign, z: w.z * k * sign }; };
  /** To the side of the road below where `u` is over zero. */
  const out = (v: number, sign: number) => { const w = lWay(v, sign); return { x: w.z, z: -w.x }; };
  const flush = kind === 'highway', b = high.row.width / 2 + WIDE / 2, a = low.width / 2 + WIDE / 2, X = high.course.at(s, 0), sine = Math.abs(over.x * under.z - over.z * under.x);
  /** From the middle of a street to where its ramp starts to rise, past its sidewalk. */
  const lead = low.width / 2 + SIDEWALK_WIDTH + WIDE / 2 * Math.cos(LEAN) + .5, need = 1.5 * rise / (STEEP * .94);

  /** Up beside the highway, away from the crossing. As long as it has to be for its slope and its bends. */
  const longer = (make: (more: number) => Made): Made => {
    let made = make(0);
    for (let more = 4; more <= 100; more += 4) {
      const path = sloped(made.line, 0, rise);
      if (steepest(path) <= STEEP && tightest(path) >= TIGHT + 1) break;
      made = make(more);
    }
    return made;
  };
  /** From the road below, toward the highway: along it from beside another highway, or off a street on a link. */
  const start = (su: 1 | -1, sv: 1 | -1, v: number) => {
    if (flush) return { p: L(su * a, sv * v), way: lWay(sv * v, -sv), foot: { v: sv * v, way: -sv as 1 | -1 }, from: undefined };
    const w = lWay(sv * v, -sv), o = out(sv * v, su), way = { x: w.x * Math.cos(LEAN) + o.x * Math.sin(LEAN), z: w.z * Math.cos(LEAN) + o.z * Math.sin(LEAN) }, from = L(0, sv * v);
    return { p: by(from, way, lead / Math.sin(LEAN)), way, from, foot: undefined };
  };
  const top = (su: 1 | -1, sv: 1 | -1, u: number) => ({ p: H(su * u, sv * b), way: hWay(su * u, su), top: { u: su * u, way: su, side: sv } });

  /** Around a loop: on the right of whoever comes from under the highway, and back up to it. `room` moves it farther from the street. */
  const loop = (su: 1 | -1, sv: 1 | -1, room = 0) => {
    const lean = flush ? 0 : LEAN;
    let R = LOOP, C = X, began = 0, sweep = 0, u = 0, v = 0;
    for (let round = 0; round < 3; round++) {
      const far = [flush ? a + R : lead + room + R * Math.cos(LEAN), b + R];
      // As far from the middle of both roads as it should be, wherever they bend.
      const e = hWay(0, su), f = lWay(0, sv);
      C = by(X, e, far[0] / sine, f, far[1] / sine);
      for (let i = 0; i < 12; i++) C = by(C, e, (far[0] - Math.abs(low.course.seen(C.x, C.z).side)) / sine, f, (far[1] - Math.abs(high.course.seen(C.x, C.z).side)) / sine);
      u = (high.course.seen(C.x, C.z).s - s) * turn;
      v = (low.course.seen(C.x, C.z).s - t) * k;
      const w = lWay(v, sv), o = out(v, su), first = { x: w.x * Math.cos(lean) + o.x * Math.sin(lean), z: w.z * Math.cos(lean) + o.z * Math.sin(lean) }, last = hWay(u, -su);
      const hand = Math.sign(w.x * o.z - w.z * o.x);
      began = Math.atan2(first.z, first.x);
      sweep = (Math.atan2(last.z, last.x) - began) * hand;
      while (sweep < Math.PI) sweep += Math.PI * 2;
      R = Math.max(LOOP, need / sweep);
      sweep *= hand;
    }
    const side = Math.sign(sweep), line = Array.from({ length: 61 }, (_, i) => { const way = began + sweep * i / 60; return { x: C.x + side * R * Math.sin(way), z: C.z - side * R * Math.cos(way) }; });
    // Back from there to the middle of the street.
    const back = { x: -Math.cos(began), z: -Math.sin(began) }, was = Math.sign(low.course.seen(line[0].x, line[0].z).side), still = (d: number) => { const p = by(line[0], back, d); return low.course.seen(p.x, p.z).side * was > 0; };
    let far = 0;
    if (!flush) {
      while (far < 60 && still(far)) far += .5;
      let less = far - .5;
      for (let i = 0; i < 12; i++) { const m = (less + far) / 2; if (still(m)) less = m; else far = m; }
    }
    const made: Made = { line, on: su * sv < 0, top: { u, way: -su as 1 | -1, side: sv }, ...(flush ? { foot: { v, way: sv } } : { from: by(line[0], back, far) }) };
    return { made, C, R, u, v };
  };
  /** A right turn with nothing to go around. */
  const quarter = (su: 1 | -1, sv: 1 | -1) => longer(more => { const f = start(su, sv, 62 + more), h = top(su, sv, 56 + more); return { line: bend(f.p, f.way, h.p, h.way), on: su * sv > 0, from: f.from, foot: f.foot, top: h.top }; });
  /** From straight off the street, to the side. */
  const across = (su: 1 | -1, v: number) => { const from = L(0, v), way = out(v, su); return { p: by(from, way, low.width / 2 + SIDEWALK_WIDTH + 1.2), way, from, foot: undefined }; };
  const diamond = (su: 1 | -1, sv: 1 | -1) => longer(more => { const f = across(su, sv * (high.row.width / 2 + 19)), h = top(su, sv, 56 + more); return { line: bend(f.p, f.way, h.p, h.way), on: su * sv > 0, from: f.from, top: h.top }; });
  /** A right turn around the loop in the same corner. */
  const around = (su: 1 | -1, sv: 1 | -1, inner: ReturnType<typeof loop>, square: boolean) => longer(more => {
    const { C, R } = inner, u = Math.abs(inner.u), v = Math.abs(inner.v), way = unit(C.x - X.x, C.z - X.z), middle = by(C, way, R + WIDE + CLEAR);
    const f = square ? across(su, sv * (v + R + WIDE + 5)) : start(su, sv, v + R + 38 + more), h = top(su, sv, u + R + 38 + more);
    const past = h.way.x * way.z - h.way.z * way.x > 0 ? { x: way.z, z: -way.x } : { x: -way.z, z: way.x };
    return { line: [...bend(f.p, f.way, middle, past), ...bend(middle, past, h.p, h.way).slice(1)], on: su * sv > 0, from: f.from, foot: f.foot, top: h.top };
  });

  const made: Made[] = [], more: [Spot, Spot, number][] = [], corners = [[1, 1], [-1, -1], [1, -1], [-1, 1]] as const;
  if (shape === 'DIAMOND') made.push(...corners.map(([u, v]) => diamond(u, v)));
  if (shape === 'CLOVERLEAF') for (const [u, v] of corners) { const inner = loop(u, v); made.push(inner.made, around(u, v, inner, false)); }
  if (shape === 'TWO LOOPS') for (const [u, v] of corners) {
    if (u * v > 0) { made.push(quarter(u, v)); continue; }
    const inner = loop(u, v);
    made.push(inner.made, around(u, v, inner, true));
  }
  if (shape === 'NEAR SIDE' || shape === 'TRUMPET') made.push(quarter(1, 1), quarter(-1, 1));
  if (shape === 'TRUMPET') {
    // The street goes on under the highway, then up around to the far side. The loop comes back down inside of that.
    const { made: inner, C, R, v } = loop(-1, -1, WIDE + CLEAR - lead + LOOP * (1 - Math.cos(LEAN)) + 2.6), from = inner.from!, e = L(0, v), r = gap(C, e), first = Math.atan2(e.z - C.z, e.x - C.x);
    const before = lWay(v, -1), hand = Math.sign((e.x - C.x) * before.z - (e.z - C.z) * before.x), angle = (i: number) => first + hand * Math.PI * .62 * i / 30;
    const ring = Array.from({ length: 31 }, (_, i) => ({ x: C.x + r * Math.cos(angle(i)), z: C.z + r * Math.sin(angle(i)) })), q = ring[30], leaves = { x: -hand * Math.sin(angle(30)), z: hand * Math.cos(angle(30)) };
    made.push(inner, longer(extra => { const h = top(-1, -1, r * 1.5 + 58 + R - LOOP + extra); return { line: [...ring, ...bend(q, leaves, h.p, h.way).slice(1)], on: true, from, top: h.top }; }));
    const end = low.course.at(comes > 0 ? 0 : low.course.length, 0), at = low.course.seen(from.x, from.z).s, last = comes > 0 ? 0 : low.course.length;
    if ((last - at) * comes > .5) more.push([end, from, low.width]);
  }
  return { made, more, H, b, turn, k };
}

export const inWater = (water: Polygon[], a: Spot, b: Spot, width: number) => {
  const w = unit(b.x - a.x, b.z - a.z);
  return [-1, 0, 1].some(side => submergedSpans(water, { x1: a.x - w.z * side * width / 2, z1: a.z + w.x * side * width / 2, x2: b.x - w.z * side * width / 2, z2: b.z + w.x * side * width / 2 }).length > 0);
};

/** How far a place is from the ground a building stands on. */
function away(b: Building, p: Spot) {
  const turn = Number(b.rotation) || 0, c = Math.cos(turn), n = Math.sin(turn), x = p.x - b.x, z = p.z - b.z;
  return Math.hypot(Math.max(0, Math.abs(x * c - z * n) - (Number(b.width) || 0) / 2), Math.max(0, Math.abs(x * n + z * c) - (Number(b.depth) || 0) / 2));
}

/** The buildings, by id, that raised roads would run into and streets would run over, sidewalks and all. */
export function inTheWayOf(buildings: Building[], decks: { path: Station[]; width: number }[], streets: { path: Station[]; width: number }[]): number[] {
  const all = [...decks, ...streets].flatMap(d => d.path), hits = new Set<number>();
  if (!all.length) return [];
  const [x, z] = (['x', 'z'] as const).map(axis => all.reduce(([least, most], p) => [Math.min(least, p[axis]), Math.max(most, p[axis])], [Infinity, -Infinity]));
  for (const o of buildings) {
    const wide = Math.hypot(Number(o.width) || 0, Number(o.depth) || 0) / 2 + 12;
    if (isTokenShape(o.shape ?? '') || o.battle_map_id != null || o.x < x[0] - wide || o.x > x[1] + wide || o.z < z[0] - wide || o.z > z[1] + wide) continue;
    const roof = (Number(o.y) || 0) + (Number(o.height) || 0);
    if (decks.some(d => d.path.some(p => p.y - .5 < roof && away(o, p) < d.width / 2 + .8)) || streets.some(s => s.path.some(p => away(o, p) < s.width / 2 + SIDEWALK_WIDTH))) hits.add(o.parent_id ?? o.id);
  }
  return [...hits];
}

/** Where a shape would go at a crossing, with what is in its way, and what is wrong with it, in words. The map is the one without the shape that stands there. */
export function planShape(c: Crossing, shape: Shape, { roads, overpasses, buildings = [], water = [] }: ShapeMap): Plan {
  const { high, low, kind } = c, { made, more, H, b, turn, k } = rampsOf(c, shape), rise: [number, number] = [low.y, high.row.height];
  const mark = { name: shape, x: cents(c.at.x), z: cents(c.at.z) };
  const paths = made.map(({ line, on }) => { const up = sloped(line, ...rise); return on ? up : [...up].reverse(); });
  const rows = paths.map((path, i): ShapeRow => {
    const points = path.map((p): OverpassPoint => ({ x: cents(p.x), z: cents(p.z), y: cents(p.y) })), long = cents(courseOf(path).length), ground = made[i].from ? long : 0;
    points[0] = { ...points[0], eased: true, shape: mark, look: { style: 'plain', sky: 0, banks: [0, long], walk: false, lanes: 1 } };
    return { id: 0, points, width: WIDE, height: high.row.height, ramp_length: 0, ramp_length_start: made[i].on ? ground : 0, ramp_length_end: made[i].on ? 0 : ground, pillar_spacing: 20 };
  });
  const street = (p: Spot, q: Spot, width: number): ShapeRoad => ({ x1: cents(p.x), z1: cents(p.z), x2: cents(q.x), z2: cents(q.z), width, ...(low.joined ? { joined: 1 } : {}) });
  const links = [...more.map(([p, q, width]) => street(p, q, width)), ...made.flatMap(({ from, on }, i) => { const p = rows[i].points[on ? 0 : rows[i].points.length - 1]; return from ? [street(from, p, WIDE)] : []; })];

  // What is wrong with it.
  /** What is missing of a highway at each end for its ramps, if it is level in between. */
  const lacks = (course: Course, y: number, row: OverpassRow, list: { at: number; way: number }[]) => {
    const count = Math.ceil(course.length), rises = Array.from({ length: count + 1 }, (_, i) => course.on(course.length * i / count).y), level = rises.map(r => Math.abs(r - y) < .02);
    const first = level.indexOf(true), last = level.lastIndexOf(true);
    if (level.slice(first, last).includes(false)) return [];
    const all = list.flatMap(({ at, way }) => [at, at + way * RAMP_TAPER]), step = course.length / count, least = Math.min(...all), most = Math.max(...all);
    // One that only goes up and down again has no level part. Its slopes get as long as they were asked for first.
    const slope = Math.max(row.ramp_length_start ?? row.ramp_length, row.ramp_length_end ?? row.ramp_length), [from, till] = first < 0 ? [slope, course.length - slope] : [first * step, last * step];
    return [[least, from, -1], [most, till, 1]].filter(([to, end, way]) => (to - end) * way > 0).map(([to, end, way]) => {
      const far = Math.abs(to - end) + 2, from = way < 0 ? 0 : course.length;
      return { far, path: [from, from + way * far].map(s => ({ ...course.at(s, 0), y })) };
    });
  };
  const spans = (course: Course, y: number, row: OverpassRow, list: { at: number; way: number }[]) => {
    const all = list.map(({ at, way }) => [Math.min(at, at + way * RAMP_TAPER), Math.max(at, at + way * RAMP_TAPER)] as const), busy = taken({ row, course, path: [] }, overpasses);
    if (!all.every(([from, to]) => from > 1 && to < course.length - 1 && Array.from({ length: 16 }, (_, i) => course.on(from + (to - from) * i / 15)).every(p => Math.abs(p.y - y) < .02))) return 'level';
    return all.every(([from, to]) => busy.every(([p, q]) => p > to + .5 || q < from - .5)) ? null : 'busy';
  };
  const above = made.map(({ top }) => ({ at: c.s + turn * top.u, way: turn * top.way })), below = low.row ? made.map(({ foot }) => ({ at: c.t + k * foot!.v, way: -k * foot!.way })) : [];
  const tops = spans(high.course, high.row.height, high.row, above);
  // At its foot a ramp leaves the road the other way.
  const feet = low.row ? spans(low.course, low.row.height, low.row, below) : null;
  const missing = [...(tops === 'level' ? lacks(high.course, high.row.height, high.row, above) : []), ...(feet === 'level' ? lacks(low.course, low.y, low.row!, below) : [])];
  // Every link leaves its street before that ends. Past where it ends at the highway, TRUMPET makes more of it.
  const short = made.some(({ from }) => { const s = from ? low.course.seen(from.x, from.z).s : 9; return (kind !== 'end' || (s - c.t) * k > 0) && (s < 2 || s > low.course.length - 2) && !!from; });
  const mine = new Set([...piecesOf(high, overpasses), ...(low.row ? piecesOf({ row: low.row, course: low.course }, overpasses) : [])]);
  const third = overpasses.filter(row => !mine.has(row.id)).map(row => ({ path: raisedPath(row), width: row.width || 4 })).filter(({ path }) => path.length > 1), decks = paths.map(path => ({ path, width: WIDE }));
  const bound = decks.some((d, i) => decks.slice(i + 1).some(o => clash(d, o, true)) || clash(d, { path: high.path, width: high.row.width }));
  const lower = (path: Station[]) => path.filter(p => p.y < HEADROOM), wet = !low.row && water.length > 0 && (links.some(l => inWater(water, ...ends(l), l.width ?? WIDE)) || paths.some(path => path.slice(1).some((p, i) => p.y < 1.5 && inWater(water, path[i], p, WIDE))));
  // Its own street, where that bends back into them.
  const own = !low.row && paths.some((path, i) => lower(path).some(p => { const { s, side } = low.course.seen(p.x, p.z), foot = path[made[i].on ? 0 : path.length - 1]; return gap(p, foot) > 14 && s > 0 && s < low.course.length && Math.abs(side) < low.width / 2 + KEEP - 1; }));
  const tooShort = missing.length ? `${Math.ceil(Math.max(...missing.map(m => m.far)) / 5) * 5} MORE AT ${missing.length > 1 ? 'EACH END' : 'ONE END'}` : null;
  const problem = tooShort ? `NO ROOM FOR ${shape}: THE HIGHWAY IS TOO SHORT. IT NEEDS ABOUT ${tooShort}, AS THE MAP SHOWS, OR A SHORTER RAMP_LENGTH.`
    : tops === 'level' || feet === 'level' ? `NO ROOM FOR ${shape}: THE ${kind === 'highway' ? 'HIGHWAYS HAVE' : 'HIGHWAY HAS'} TO BE LEVEL ON BOTH SIDES OF THE CROSSING.`
    : tops || feet ? `NO ROOM FOR ${shape}: OTHER RAMPS, A JUNCTION OR A BRIDGE ARE IN THE WAY ON THE HIGHWAY.`
    : short ? `NO ROOM FOR ${shape}: THE STREET IS TOO SHORT. DRAW IT LONGER.`
    : third.some(row => decks.some(d => clash(d, row, true))) ? `NO ROOM FOR ${shape}: IT WOULD RUN INTO ANOTHER RAISED ROAD.`
    : wet ? `NO ROOM FOR ${shape}: ITS RAMPS WOULD COME DOWN IN THE WATER.`
    : bound || own || Math.min(...paths.map(tightest)) < TIGHT || Math.max(...paths.map(steepest)) > .2 ? `NO ROOM FOR ${shape}: THE TWO CROSS AT TOO SHARP A SLANT OR BEND TOO MUCH THERE.` : null;

  // What is in its way: streets where it is too low to pass over them, and buildings that are as high as it is.
  const ground = [...paths.flatMap(lower), ...links.slice(more.length).flatMap(l => raised(ends(l), () => 0))], all = [...paths.flat(), ...ground];
  const box = (['x', 'z'] as const).map(axis => [Math.min(...all.map(p => p[axis])), Math.max(...all.map(p => p[axis]))]);
  const near = (x: number, z: number, room: number) => x > box[0][0] - room && x < box[0][1] + room && z > box[1][0] - room && z < box[1][1] + room;
  const cut: ShapeRoad[] = [], left: ShapeRoad[] = [];
  for (const road of roads) {
    const long = lengthOf(road);
    if (low.roads.includes(road) || long < .3 || !near((road.x1 + road.x2) / 2, (road.z1 + road.z2) / 2, long / 2 + 12)) continue;
    const parts = cutRoad(road, ground);
    if (parts.length === 1 && parts[0] === road) continue;
    cut.push(road);
    left.push(...parts);
  }
  /** Where they widen beside the highway. */
  const wider = made.flatMap(({ top }) => Array.from({ length: 11 }, (_, i) => ({ ...H(top.u + top.way * RAMP_TAPER * i / 10, top.side * b), y: high.row.height })));
  const hits = inTheWayOf(buildings, [{ path: [...paths.flat(), ...wider], width: WIDE }], [{ path: links.flatMap(l => raised(ends(l), () => 0)), width: WIDE }]);
  return { shape, rows, roads: [...links, ...left], cut, hits, problem, short: tooShort, tried: problem ? { ramps: paths, reach: missing.map(m => m.path) } : { ramps: [], reach: [] } };
}

/** What is left of a street that something low goes across: the pieces before and after it, or the street itself where nothing does. */
export function cutRoad(road: ShapeRoad, low: Spot[]): ShapeRoad[] {
  const long = lengthOf(road), [a] = ends(road), w = unit(road.x2 - road.x1, road.z2 - road.z1), half = (road.width ?? 4) / 2, count = Math.max(1, Math.ceil(long / .5));
  const close = low.filter(p => { const x = p.x - a.x, z = p.z - a.z, s = x * w.x + z * w.z; return s > -KEEP && s < long + KEEP && Math.abs(z * w.x - x * w.z) < half + KEEP; });
  if (!close.length) return [road];
  const free = Array.from({ length: count + 1 }, (_, i) => [-half, 0, half].every(side => { const p = { x: a.x + w.x * long * i / count - w.z * side, z: a.z + w.z * long * i / count + w.x * side }; return close.every(q => gap(p, q) >= KEEP); }));
  if (!free.includes(false)) return [road];
  const parts: ShapeRoad[] = [];
  for (let i = 0; i <= count; i++) {
    if (!free[i]) continue;
    let k = i;
    while (free[k + 1]) k++;
    const at = (n: number) => ({ x: cents(a.x + w.x * long * n / count), z: cents(a.z + w.z * long * n / count) }), p = i ? at(i) : a, q = k === count ? ends(road)[1] : at(k);
    if (gap(p, q) >= (i && k < count ? BETWEEN : STUB)) parts.push({ x1: p.x, z1: p.z, x2: q.x, z2: q.z, width: road.width, ...(road.joined ? { joined: 1 } : {}) });
    i = k;
  }
  return parts;
}

// ---- all of them ---------------------------------------------------------------------------------------------------------------------------------

export interface Shaped {
  /** The new ramps, each with an id of its own under zero, and the new streets. */
  rows: ShapeRow[];
  roads: ShapeRoad[];
  /** What goes: ramps by id, and streets. */
  goneRamps: number[];
  goneRoads: ShapeRoad[];
  hits: number[];
  /** How many of those have a name someone gave them, and how many streets are cut. */
  named: number;
  cut: number;
  /** The raised roads that the new ramps leave, or that lose theirs. */
  meets: number[];
  /** Those there is no room for, drawn as what they would take. */
  tried: Tried;
  /** What stands at each crossing that was asked about, in words, by its key. */
  at: Record<string, { shape: Shape | 'NONE'; says: string; problem: string | null }>;
  problem: string | null;
}

/** AUTO: the most there is room for. */
export function autoShape(c: Crossing, map: ShapeMap): Plan | null {
  for (const shape of c.shapes) {
    const plan = planShape(c, shape, map);
    if (!plan.problem && !plan.hits.length && !plan.cut.length) return plan;
  }
  return null;
}

/** How much longer the highway at a crossing has to be for any ramps at all, in words. Null if it is long enough. */
export const shortBy = (c: Crossing, map: ShapeMap) => planShape(c, c.shapes[c.shapes.length - 1], { ...map, buildings: [], water: [] }).short;

/** How many of these buildings have a name someone gave them. */
export const namedIn = (buildings: Building[], ids: number[]) => buildings.filter(b => ids.includes(b.id) && isUserDefinedName(b.name ?? '')).length;

/** Nothing new and nothing gone. */
export const unshaped = (): Shaped => ({ rows: [], roads: [], goneRamps: [], goneRoads: [], hits: [], named: 0, cut: 0, meets: [], tried: { ramps: [], reach: [] }, at: {}, problem: null });

/** The map with the shapes the GM asks for, by the key of their crossing: what is new, what goes, and what is in the way. */
export function shapeUp(map: ShapeMap, wanted: Record<string, Wanted>, crossings = shapeCrossings(map)): Shaped {
  const out = unshaped();
  const placed = placedShapes(map.overpasses), asked = Object.keys(wanted).flatMap(key => {
    const c = crossings.find(o => o.key === key), old = shapeAt(placed, c?.at ?? placed.find(p => p.key === key)?.at ?? { x: NaN, z: NaN });
    return (c || old) && wanted[key] !== (old?.shape ?? 'NONE') ? [{ key, c, old, want: wanted[key] }] : [];
  });
  const gone = asked.flatMap(({ old }) => old?.ramps ?? []);
  let { roads, overpasses } = map;
  if (gone.length) {
    out.goneRamps = gone.map(r => r.id);
    out.goneRoads = linksOf(gone, roads);
    overpasses = overpasses.filter(r => !gone.includes(r));
    roads = roads.filter(r => !out.goneRoads.includes(r));
  }
  const hits = new Set<number>(), meets = new Set<number>(), tryOut = ({ tried }: Plan) => { out.tried.ramps.push(...tried.ramps); out.tried.reach.push(...tried.reach); };
  for (const { key, c, want } of asked) {
    if (c) for (const id of [...piecesOf(c.high, overpasses), ...(c.low.row ? piecesOf({ row: c.low.row, course: c.low.course }, overpasses) : [])]) meets.add(id);
    if (!c || want === 'NONE') { out.at[key] = { shape: 'NONE', says: '', problem: null }; continue; }
    if (want !== 'AUTO' && !c.shapes.includes(want)) {
      out.at[key] = { shape: 'NONE', says: '', problem: `${want} IS FOR ${NEEDS[want]}. HERE IT CAN BE ${c.shapes.join(' OR ')}.` };
      out.problem ??= out.at[key].problem;
      continue;
    }
    const now = { ...map, roads, overpasses }, plan = want === 'AUTO' ? autoShape(c, now) : planShape(c, want, now);
    if (!plan) {
      // The one that takes the least room, where even that has none.
      const least = planShape(c, c.shapes[c.shapes.length - 1], now);
      out.at[key] = { shape: 'NONE', says: '', problem: least.problem ?? 'AUTO: NO ROOM FOR RAMPS HERE. PICK A SHAPE TO SEE WHAT IS IN ITS WAY.' };
      out.problem ??= out.at[key].problem;
      tryOut(least);
      continue;
    }
    out.at[key] = { shape: plan.shape, says: `${want === 'AUTO' ? `AUTO: ${plan.shape} FITS HERE. ` : ''}${SHAPE_HINT[plan.shape]}`, problem: plan.problem };
    out.problem ??= plan.problem;
    if (plan.problem) { tryOut(plan); continue; }
    const rows = plan.rows.map((row, i) => ({ ...row, id: -1000 - out.rows.length - i }));
    out.rows.push(...rows);
    overpasses = [...overpasses, ...rows];
    out.cut += plan.cut.length;
    // One this shape cuts can be what is left of one another shape cut.
    out.goneRoads.push(...plan.cut.filter(r => map.roads.includes(r)));
    out.roads = [...out.roads.filter(r => !plan.cut.includes(r)), ...plan.roads];
    roads = [...roads.filter(r => !plan.cut.includes(r)), ...plan.roads];
    plan.hits.forEach(id => hits.add(id));
  }
  out.meets = [...meets];
  out.hits = [...hits];
  out.named = namedIn(map.buildings ?? [], out.hits);
  return out;
}
