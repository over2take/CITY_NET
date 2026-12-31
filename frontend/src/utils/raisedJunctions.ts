import { bridgeFrame } from '../cityGen/v2/crossings/styles';
import { courseOf, type Course } from './deckCourse';
import { SIDEWALK_WIDTH } from './junctions';
import { comesDown, parseOverpassPoints, pointToSegmentDist, raisedPath, savedOverpasses, type BridgeLook, type OverpassRow } from './overpassHelpers';
import { isRamp, openings, rampJoins, type Opening } from './ramps';

// Where raised roads meet up in the air. HEIGHT decides (the owner, 2026-12-30): two that cross at the same height join, and at different heights one
// goes over the other. One of them goes through, and the other stops at a mouth on its side, or on both sides where it goes on, with rounded corners.
// Nothing of it is saved but `joins` on a road drawn by hand: those of a saved city that cross at the same height stay as they were. One that ends
// at the side of another has no such mark, as its end up in the air there says it all. One drawn as a HIGHWAY never joins (drawnRamps.ts).

interface Spot { x: number; z: number }

/** The end of one raised road on the side of another. */
export interface Mouth {
  /** The middle of the thickness of both decks there. */
  y: number;
  /** The road between the two, in rows across it, from the edge of the road that goes through to where the other has its own width again. */
  rows: Spot[][];
  /** Its two edges, from the road that goes through on, and on which side of each the road is: 1 is to its right. */
  edges: { line: Spot[]; inward: 1 | -1 }[];
  /** All of it, with a little of the road that goes through. */
  shape: Spot[];
  /** Walls stand along its edges, and rails if not. */
  walls: boolean;
}

export interface RaisedJunction {
  /** Where the middles of the two roads meet. */
  at: Spot;
  /** The road that goes through, by its id, and the stretch of it where the two meet. */
  through: number;
  from: number;
  to: number;
  /** The road that stops there. Its deck is left out from `off` to `on`: past one of its ends where that end stops here. */
  side: number;
  off: number;
  on: number;
  /** `s` is how far along the road that stops there it goes on by itself, and `out` the way it leaves by. */
  mouths: { mouth: Mouth; from: number; to: number; hand: 1 | -1; s: number; out: 1 | -1 }[];
}

/** How far the deck of an end that stops at a road may be from its edge. */
const SHORT = .8;
/** The least slant two roads can join at, as a sine: 30 degrees. */
const SLANT = .5;
/** Rows of a mouth, and places in each. */
const ROWS = 14, ACROSS = 6;

interface Raised { row: OverpassRow; look: BridgeLook; course: Course; ramps: Opening[]; fixed: boolean }

const gap = (a: Spot, b: Spot) => Math.hypot(b.x - a.x, b.z - a.z);
const mix = (a: Spot, b: Spot, t: number): Spot => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });

/** A line in `count` places as far from each other. */
function spread(line: Spot[], count: number): Spot[] {
  const cum = [0];
  line.slice(1).forEach((p, i) => cum.push(cum[i] + gap(line[i], p)));
  let i = 0;
  return Array.from({ length: count }, (_, k) => {
    const s = cum[cum.length - 1] * k / (count - 1);
    while (i < line.length - 2 && cum[i + 1] < s) i++;
    return mix(line[i], line[i + 1], Math.max(0, Math.min(1, (s - cum[i]) / (cum[i + 1] - cum[i] || 1))));
  });
}

/** Whether a road is at its full height all the way between two places, and has them well inside its ends. */
const levelIn = ({ row, course }: Pick<Raised, 'row' | 'course'>, from: number, to: number) =>
  from > 1 && to < course.length - 1 && [from, to].every(s => Math.abs(course.on(s).y - row.height) < .02);

/** The mouth of `side` on `through`, on the way out from where their middles cross; null if there is no room for one. */
function mouthAt(through: Raised, side: Raised, cross: number, out: 1 | -1): RaisedJunction['mouths'][number] | null {
  const half = through.row.width / 2, wide = side.row.width / 2, reach = through.row.width + side.row.width;
  const past = side.course.at(cross + out * reach, 0), hand = through.course.seen(past.x, past.z).side > 0 ? 1 : -1;
  /** Where an edge of the side road leaves the other: how far along both. */
  const leaves = (edge: 1 | -1) => {
    const away = (d: number) => { const p = side.course.at(cross + out * d, edge * wide); return through.course.seen(p.x, p.z).side * hand - half; };
    let d = -reach;
    while (d < 2 * reach && away(d) < 0) d += .5;
    let low = d - .5, high = d;
    for (let k = 0; k < 12; k++) { const m = (low + high) / 2; if (away(m) < 0) low = m; else high = m; }
    const p = side.course.at(cross + out * high, edge * wide);
    return { s: cross + out * high, on: through.course.seen(p.x, p.z).s, p, edge };
  };
  const corners = ([-1, 1] as const).map(leaves), round = Math.max(1.5, Math.min(5, .6 * Math.min(through.row.width, side.row.width)));
  const turned = corners.map((c, i) => {
    // Away from the mouth along the one and along the other. The sharper the corner, the further out it starts.
    const way = Math.sign(c.on - corners[1 - i].on), a = through.course.way(c.on), b = side.course.way(c.s);
    const cos = way * out * (a.x * b.x + a.z * b.z), far = Math.max(1.5, Math.min(14, round / Math.sqrt((1 - cos) / (1 + cos))));
    return { ...c, start: c.on + way * far, end: c.s + out * far };
  });
  const s = out * Math.max(...turned.map(c => out * c.end)) + out * .5;
  const edges = turned.map(c => {
    const p = through.course.at(c.start, hand * half), q = side.course.at(c.end, c.edge * wide);
    const bend = Array.from({ length: 11 }, (_, i) => mix(mix(p, c.p, i / 10), mix(c.p, q, i / 10), i / 10));
    const on = Array.from({ length: 5 }, (_, i) => side.course.at(c.end + (s - c.end) * (i + 1) / 5, c.edge * wide));
    return { line: spread([...bend, ...on], ROWS), inward: (-c.edge * out) as 1 | -1 };
  });
  const [left, right] = edges.map(e => e.line);
  const rows = left.map((_, i) => Array.from({ length: ACROSS + 1 }, (_, k) => {
    const u = k / ACROSS, p = mix(left[i], right[i], u), flat = mix(left[0], right[0], u);
    // The first row lies on the edge of the road that goes through, which may bend there.
    const edge = through.course.at(turned[0].start + (turned[1].start - turned[0].start) * u, hand * half), v = 1 - i / (ROWS - 1);
    return { x: p.x + (edge.x - flat.x) * v, z: p.z + (edge.z - flat.z) * v };
  }));
  const [from, to] = turned.map(c => c.start).sort((a, b) => a - b), middle = side.course.at(cross, 0);
  const mouth: Mouth = { y: through.row.height, rows, edges, shape: [middle, ...left, ...[...right].reverse()], walls: !!(through.look.lanes || side.look.lanes) };
  return { mouth, from, to, hand, s, out };
}

/** Where the middles of two raised roads cross, by how far along each. */
export function crossings(a: Course, pathA: Spot[], b: Course, pathB: Spot[]) {
  const found: { a: number; b: number; at: Spot }[] = [];
  // The box around the other one: most pieces are nowhere near it.
  const xs = pathB.map(p => p.x), zs = pathB.map(p => p.z), [x0, x1, z0, z1] = [Math.min(...xs) - .1, Math.max(...xs) + .1, Math.min(...zs) - .1, Math.max(...zs) + .1];
  const away = (p: Spot, q: Spot) => Math.max(p.x, q.x) < x0 || Math.min(p.x, q.x) > x1 || Math.max(p.z, q.z) < z0 || Math.min(p.z, q.z) > z1;
  for (let i = 1; i < pathA.length; i++) if (!away(pathA[i - 1], pathA[i])) for (let k = 1; k < pathB.length; k++) {
    const [p, q, r, s] = [pathA[i - 1], pathA[i], pathB[k - 1], pathB[k]];
    const ax = q.x - p.x, az = q.z - p.z, bx = s.x - r.x, bz = s.z - r.z, det = ax * bz - az * bx;
    if (Math.abs(det) < 1e-9) continue;
    const t = ((r.x - p.x) * bz - (r.z - p.z) * bx) / det, u = ((r.x - p.x) * az - (r.z - p.z) * ax) / det;
    if (Math.min(t, u) < -1e-6 || Math.max(t, u) > 1 + 1e-6) continue;
    const one = { a: a.places[i - 1] + t * (a.places[i] - a.places[i - 1]), b: b.places[k - 1] + u * (b.places[k] - b.places[k - 1]), at: mix(p, q, t) };
    // One right on a station is on the pieces before and after it.
    if (!found.some(f => Math.abs(f.a - one.a) < .01 && Math.abs(f.b - one.b) < .01)) found.push(one);
  }
  return found;
}

/** Every place where raised roads of these join, those of the first rows first. */
export function raisedJunctions(rows: OverpassRow[]): RaisedJunction[] {
  const all = rows.map(row => ({ row, points: parseOverpassPoints(row.points) })).filter(({ row, points }) => points.length > 1 && points[0].look && !points[0].highway && !isRamp(row));
  const near = (p: Spot, points: Spot[]) => points.slice(1).reduce((least, q, i) => Math.min(least, pointToSegmentDist(p.x, p.z, points[i].x, points[i].z, q.x, q.z)), Infinity);
  const pairs: { one: OverpassRow; other: OverpassRow; end?: 0 | 1 }[] = [];
  for (const { row, points } of all) {
    const down = comesDown(row);
    for (const end of [0, 1] as const) {
      if (down[end]) continue;
      const p = points[end ? points.length - 1 : 0];
      const at = all.find(o => o.row !== row && Math.abs(o.row.height - row.height) < .01 && Math.abs(near(p, o.points) - o.row.width / 2 - SHORT / 2 + .1) < SHORT / 2 + .1);
      if (at) pairs.push({ one: row, other: at.row, end });
    }
  }
  all.forEach((a, i) => all.slice(i + 1).forEach(b => {
    if ((a.points[0].joins || b.points[0].joins) && Math.abs(a.row.height - b.row.height) < .01) pairs.push({ one: a.row, other: b.row });
  }));
  if (!pairs.length) return [];
  // A junction that was there first stays, and one there is no room for beside it is none.
  const since = ({ one, other }: typeof pairs[number]) => Math.max(rows.indexOf(one), rows.indexOf(other));
  pairs.sort((p, q) => since(p) - since(q));

  const joins = rampJoins(rows), known = new Map<OverpassRow, Raised | null>();
  const raised = (row: OverpassRow) => {
    if (!known.has(row)) {
      const path = raisedPath(row), look = path.length > 1 && savedOverpasses([row], [])[0].look, ramps = openings(row, joins);
      // A sidewalk has no way around a corner up there. Gates and towers only stand on a road in one piece, and so do ramps.
      known.set(row, look && !look.walk ? { row, look, course: courseOf(path), ramps, fixed: look.style !== 'plain' || ramps.length > 0 } : null);
    }
    return known.get(row)!;
  };
  const found: RaisedJunction[] = [], taken = new Map<number, [number, number][]>();
  const free = ({ row, course, look, ramps }: Raised, from: number, to: number) => {
    const { feet, depth } = bridgeFrame(look, course.length, row.width, SIDEWALK_WIDTH);
    return levelIn({ row, course }, from, to) && ![...taken.get(row.id) ?? [], ...ramps.map(o => [o.from, o.to])].some(([a, b]) => a < to + .5 && b > from - .5)
      && feet.every(s => s < from - depth || s > to + depth);
  };
  const add = (through: Raised, side: Raised, at: Spot, cross: number, outs: (1 | -1)[]) => {
    const on = through.course.seen(at.x, at.z).s, a = through.course.way(on), b = side.course.way(cross);
    if (side.fixed || Math.abs(a.x * b.z - a.z * b.x) < SLANT) return;
    const mouths = outs.flatMap(out => mouthAt(through, side, cross, out) ?? []), last = side.course.length;
    const from = Math.min(...mouths.map(m => m.from)), to = Math.max(...mouths.map(m => m.to));
    const off = mouths.find(m => m.out < 0)?.s ?? -Infinity, back = mouths.find(m => m.out > 0)?.s ?? Infinity;
    if (!free(through, from, to) || !free(side, outs.includes(-1) ? off : back, outs.includes(1) ? back : off)) return;
    for (const [{ row }, part] of [[through, [from, to]], [side, [Math.max(off, -1), Math.min(back, last + 1)]]] as const) taken.set(row.id, [...taken.get(row.id) ?? [], [part[0], part[1]]]);
    found.push({ at, through: through.row.id, from, to, side: side.row.id, off, on: back, mouths });
  };
  for (const { one, other, end } of pairs) {
    const a = raised(one), b = raised(other);
    if (!a || !b) continue;
    if (end === undefined) {
      const [through, side] = b.fixed || (!a.fixed && b.row.width > a.row.width) ? [b, a] : [a, b];
      for (const { at, b: cross } of crossings(through.course, raisedPath(through.row), side.course, raisedPath(side.row))) add(through, side, at, cross, [-1, 1]);
      continue;
    }
    // On the way it was going, up to the middle of the other road.
    const start = end ? a.course.length : 0, out = end ? 1 : -1, spot = (d: number) => a.course.at(start + out * d, 0);
    const hand = Math.sign(b.course.seen(spot(0).x, spot(0).z).side);
    const short = (d: number) => b.course.seen(spot(d).x, spot(d).z).side * hand > 0;
    let d = 0;
    while (d < 2 * b.row.width && short(d)) d += .5;
    let low = d - .5;
    for (let k = 0; k < 12; k++) { const m = (low + d) / 2; if (short(m)) low = m; else d = m; }
    if (d < 2 * b.row.width) add(b, a, spot(d), start + out * d, [end ? -1 : 1]);
  }
  return found;
}

/** A part of a raised road that is drawn in one piece, from one junction where it stops to the next. */
export interface DeckPiece {
  from: number;
  to: number;
  path: ReturnType<typeof raisedPath>;
  /** Where its edges are open and, on side 0, its middle. */
  open: Opening[];
  /** The mouths it ends at, and whether its start and its end are one. */
  mouths: Mouth[];
  joined: [boolean, boolean];
}

/** The pieces of a raised road. One without a junction is one piece, as it was. `ramps`: where ramps leave it. */
export function deckPieces(id: number, path: DeckPiece['path'], junctions: RaisedJunction[], ramps: Opening[] = []): DeckPiece[] {
  const mine = junctions.filter(j => j.through === id || j.side === id);
  if (!mine.length) return [{ from: 0, to: Infinity, path, open: ramps, mouths: [], joined: [false, false] }];
  const course = courseOf(path), stops = mine.filter(j => j.side === id).sort((p, q) => p.on - q.on);
  const open = [...ramps, ...mine.filter(j => j.through === id).flatMap(j => [
    { from: j.from, to: j.to, side: 0 }, ...j.mouths.map(({ from, to, hand }) => ({ from, to, side: hand, mouth: true })),
  ])];
  const spans: [number, number][] = [];
  let from = 0;
  for (const { off, on } of stops) {
    if (off > from) spans.push([from, off]);
    from = on;
  }
  if (from < course.length) spans.push([from, course.length]);
  return spans.map(([from, to]) => {
    const count = Math.max(2, Math.round((to - from) / 3));
    const at = [from, to].map((s, i) => stops.flatMap(j => j.mouths).filter(m => m.s === s && m.out === (i ? -1 : 1)).map(m => m.mouth));
    return {
      from, to, path: spans.length === 1 && !stops.length ? path : Array.from({ length: count + 1 }, (_, k) => course.on(from + (to - from) * k / count)),
      open: open.filter(o => o.to > from && o.from < to).map(o => ({ ...o, from: o.from - from, to: o.to - from })), mouths: at.flat(), joined: [at[0].length > 0, at[1].length > 0],
    };
  });
}

/** Whether a place along a raised road is clear of all its junctions, for a lamp in its middle. */
export const clearOf = (id: number, junctions: RaisedJunction[]) => (s: number) =>
  junctions.every(j => (j.through !== id || s < j.from - 1 || s > j.to + 1) && (j.side !== id || s < j.off - 1 || s > j.on + 1));
