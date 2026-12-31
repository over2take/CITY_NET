import { courseOf, type Course } from './deckCourse';
import type { Station } from './deckParts';
import { parseOverpassPoints, raisedPath, RAMP_TAPER, wholeDecks, type OverpassPoint, type OverpassRow } from './overpassHelpers';
import { raisedJunctions } from './raisedJunctions';
import { isRamp, rampJoins } from './ramps';

// The ramps of a HIGHWAY drawn by hand (docs/mockups/street-highway.html, 2026-12-30). Nothing joins a highway flat. A road that ends at one stops short
// of it and goes on as two one-way ramps, on and off, that lie flush beside it: traffic keeps right, so both are for its near side. With ALL WAYS it also
// goes over it on a bridge, to a ramp around to the far side and a loop back up from there. What only crosses a highway climbs over it by itself and
// comes back down.

export interface Spot { x: number; z: number }
/** A raised road that ramps can meet: all of a highway as one. */
export interface Meets { row: OverpassRow; path: Station[]; course: Course }
export interface NewRamp { points: OverpassPoint[]; width: number; height: number }

/** From the top of one road to that of the one going over it, at least. */
export const OVER = 5;
/** A line that ends this near to the edge of a road ends at it. */
const REACH = 6;
/** ITS RAMPS. AUTO is ALL WAYS where that fits, or else NEAR SIDE. */
export const RAMP_WAYS = ['AUTO', 'NEAR SIDE', 'ALL WAYS'] as const;
export type RampWays = typeof RAMP_WAYS[number];
export type Ways = Exclude<RampWays, 'AUTO'>;
/** What each is, for the panel. */
export const RAMP_HINT: Record<RampWays, string> = {
  AUTO: 'ALL WAYS WHERE IT FITS, OR ELSE NEAR SIDE, AT THE CLOSEST PLACE WITH ROOM. IT CAN MOVE THE END A LITTLE ALONG THE OTHER ROAD.',
  'NEAR SIDE': 'TWO RAMPS, ON AND OFF, FOR THE SIDE THE ROAD COMES TO.',
  'ALL WAYS': 'FOUR RAMPS, ON AND OFF BOTH WAYS, WITH A BRIDGE AND A LOOP. IT NEEDS ROOM ON BOTH SIDES.',
};
/** How far before that road the near ramps part, and how far along it each goes. */
const PART: Record<Ways, { back: number; run: number }> = { 'NEAR SIDE': { back: 34, run: 42 }, 'ALL WAYS': { back: 64, run: 52 } };
/** How far a road needs its own height, at least, before its ramps widen beside it. */
const SETTLE = 10;
/** The radius of a loop, how far before the road below its bridge runs straight, how much of a turn the ramp beside the loop makes with it, and how far it then goes. */
const LOOP = 18, STRAIGHT = 14, ROUND = Math.PI * .66, AWAY = 62;
/** The steepest a ramp may be and its tightest bend. */
const STEEP = .2, TIGHT = 9;
/** How far before and after a road the climb over it is, how steep, and how much room it leaves over the least. */
const CLIMB = 48, STEEPEST = .3, SPARE = .5;

export const ease = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
export const gap = (a: Spot, b: Spot) => Math.hypot(b.x - a.x, b.z - a.z);
export const cents = (n: number) => Math.round(n * 100) / 100;
/** Up to the next half, as the HEIGHT slider goes. */
export const halves = (n: number) => Math.ceil(n * 2 - .01) / 2;
const fives = (n: number) => Math.ceil(n / 5) * 5;

/** The raised roads ramps can meet: with the look of 2.0 and without a sidewalk, which has no way across a ramp. */
export const rampable = (rows: OverpassRow[]): Meets[] => wholeDecks(rows.filter(row => !isRamp(row))).flatMap(row => {
  const path = raisedPath(row), look = parseOverpassPoints(row.points)[0]?.look;
  return path.length > 1 && look && !look.walk ? [{ row, path, course: courseOf(path) }] : [];
});

/** The raised roads that make up one of these, by id: a highway over water is saved in pieces. */
export const piecesOf = ({ row, course }: Pick<Meets, 'row' | 'course'>, rows: OverpassRow[]) => rows.filter(r => r.id === row.id || (r.height === row.height && !isRamp(r)
  && raisedPath(r).length > 1 && raisedPath(r).every(p => Math.abs(course.seen(p.x, p.z).side) < .1))).map(r => r.id);

/** A smooth bend from one place and way to another. */
export function bend(p: Spot, a: Spot, q: Spot, b: Spot): Spot[] {
  const k = gap(p, q) * .42, c = { x: p.x + a.x * k, z: p.z + a.z * k }, d = { x: q.x - b.x * k, z: q.z - b.z * k };
  return Array.from({ length: 41 }, (_, i) => {
    const t = i / 40, u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    return { x: w[0] * p.x + w[1] * c.x + w[2] * d.x + w[3] * q.x, z: w[0] * p.z + w[1] * c.z + w[2] * d.z + w[3] * q.z };
  });
}
/** A line in even steps of about 2, each as high as it should be that far along. */
export function raised(line: Spot[], y: (s: number, length: number) => number): Station[] {
  const places = [0];
  line.slice(1).forEach((p, i) => places.push(places[i] + gap(line[i], p)));
  const length = places[places.length - 1], count = Math.max(2, Math.round(length / 2));
  let i = 0;
  return Array.from({ length: count + 1 }, (_, k) => {
    const s = length * k / count;
    while (i < line.length - 2 && places[i + 1] < s) i++;
    const t = (s - places[i]) / (places[i + 1] - places[i] || 1), a = line[i], b = line[i + 1];
    return { x: a.x + (b.x - a.x) * t, y: y(s, length), z: a.z + (b.z - a.z) * t };
  });
}
/** On one slope from one height to another, and level on its last stretch. */
export const sloped = (line: Spot[], from: number, to: number) => raised(line, (s, length) => from + (to - from) * ease(s / length / .94));
export const steepest = (path: Station[]) => Math.max(0, ...path.slice(1).map((p, i) => Math.abs(p.y - path[i].y) / (gap(p, path[i]) || 1)));
export const tightest = (path: Station[]) => Math.min(Infinity, ...path.slice(2).map((r, i) => {
  const p = path[i], q = path[i + 1], turn = Math.atan2(q.z - p.z, q.x - p.x) - Math.atan2(r.z - q.z, r.x - q.x), t = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
  return t < 1e-4 ? Infinity : gap(p, q) / t;
}));

/** Where one end of a line is at a raised road: how far along that is, on which side of it the line comes from, and its last point clear of it. */
export interface Target { to: Meets; s: number; side: 1 | -1; clear: number }
export function targetOf(line: Spot[], end: 0 | 1, roads: Meets[]): Target | null {
  const last = end ? line.length - 1 : 0, step = end ? -1 : 1;
  let best: Target | null = null, least = REACH;
  for (const to of roads) {
    const off = (p: Spot) => { const { s, side } = to.course.seen(p.x, p.z); return s > 0 && s < to.course.length ? Math.abs(side) - to.row.width / 2 : Infinity; };
    if (off(line[last]) >= least) continue;
    let clear = last;
    while (line[clear] && off(line[clear]) < REACH) clear += step;
    // One that runs along it all the way doesn't come to it.
    if (!line[clear]) continue;
    least = off(line[last]);
    best = { to, s: to.course.seen(line[last].x, line[last].z).s, side: to.course.seen(line[clear].x, line[clear].z).side < 0 ? -1 : 1, clear };
  }
  return best;
}

/** How far along a road coming to another it is still far enough from it for its ramps, going from the end that is there. */
export function partsAt(course: Course, end: 0 | 1, { to }: Target, ways: Ways): number {
  const near = (s: number) => { const p = course.on(s); return Math.abs(to.course.seen(p.x, p.z).side) < to.row.width / 2 + PART[ways].back; };
  let s = end ? course.length : 0;
  while (s >= 0 && s <= course.length && near(s)) s += end ? -.5 : .5;
  return s;
}

/** How much of a road its ramps need before they part from it: with ALL WAYS they widen beside it first. */
export const needs = (ramp: number, ways?: Ways) => Math.max(ramp + 2, ways === 'ALL WAYS' ? RAMP_TAPER + SETTLE : 0);

const busyOn = new WeakMap<OverpassRow[], Map<number, [number, number][]>>();
/** The stretches of a raised road where something else is already: ramps, junctions, and the gates and towers of a bridge. */
export function taken(meets: Meets, rows: OverpassRow[]): [number, number][] {
  const known = busyOn.get(rows) ?? new Map<number, [number, number][]>(), found = known.get(meets.row.id) ?? findTaken(meets, rows);
  busyOn.set(rows, known.set(meets.row.id, found));
  return found;
}
function findTaken({ row, course }: Meets, rows: OverpassRow[]): [number, number][] {
  const s = (p: Spot) => course.seen(p.x, p.z).s, beside = (p: Spot) => Math.abs(course.seen(p.x, p.z).side);
  const ramps = rampJoins(rows).filter(j => j.road.id === row.id).map(({ tip, inner }) => [s(tip), s(inner)]);
  const junctions = raisedJunctions(rows).filter(({ at, mouths }) => beside(at) < 1 && mouths[0]?.mouth.y === row.height).map(({ at, from, to }) => [s(at) - (to - from) / 2, s(at) + (to - from) / 2]);
  const bridges = rows.filter(r => { const p = parseOverpassPoints(r.points); return !isRamp(r) && p[0]?.look && p[0].look.style !== 'plain' && r.height === row.height && [p[0], p[p.length - 1]].every(q => beside(q) < .1); })
    .map(r => { const p = parseOverpassPoints(r.points); return [s(p[0]), s(p[p.length - 1])]; });
  return [...ramps, ...junctions, ...bridges].map(([a, b]) => [Math.min(a, b), Math.max(a, b)]);
}

/** What a road that comes to another gets there. */
export interface Arrival {
  ramps: NewRamp[];
  /** With ALL WAYS, how the road goes on from where its ramps part: over the other one, to where it ends in two more. */
  over: Station[];
  problem: string | null;
}
/** The ramps of a road that comes to another, from `split`, where they part from it, each the way its traffic goes: on and off for the near side, and with
 * ALL WAYS on and off for the far side as well. With what is wrong with them, in words. */
export function arrive(split: Station, way: Spot, width: number, target: Target, rows: OverpassRow[], ways: Ways): Arrival {
  const { to: { row, course }, side, to } = target, all = ways === 'ALL WAYS', { back, run } = PART[ways], or = all ? ', OR USE NEAR SIDE' : '';
  const wide = Math.max(3, Math.min(5, width / 2)), right = { x: -way.z, z: way.x }, there = course.seen(split.x, split.z).s, half = row.width / 2, level = row.height;
  /** The way to the right along that road, for someone who comes to it. */
  const along = (s: number) => { const w = course.way(s); return { x: w.x * side, z: w.z * side }; };
  const ends = [there + side * run, there - side * run], out = side * (row.width + wide) / 2;
  // Side by side at the end of the road, or beside it where it goes on.
  const [a, b] = [1, -1].map(k => { const far = k * (all ? width + wide : wide) / 2; return { x: split.x + right.x * far, z: split.z + right.z * far }; });
  const on = sloped(bend(a, way, course.at(ends[0], out), along(ends[0])), split.y, level), off = sloped(bend(course.at(ends[1], out), along(ends[1]), b, { x: -way.x, z: -way.z }), level, split.y);
  // Along that road each needs the place where it lies beside it, and where it widens.
  const span = (s: number, k: number) => { const far = s + k * side * RAMP_TAPER; return [Math.min(s, far), Math.max(s, far)]; }, spans = [span(ends[0], 1), span(ends[1], -1)];
  const paths = [on, off];
  let over: Station[] = [];
  if (all) {
    // Straight over it at the end, around a gentle bend from where its ramps leave it. So it meets it a little to one side of where the line did.
    const m = along(there), lean = (way.x * m.x + way.z * m.z) / Math.max(.3, way.x * m.z - way.z * m.x), s0 = there + side * lean * (back - STRAIGHT) / 2, w = along(s0);
    const high = Math.max(level + OVER + SPARE, split.y), far = half + wide / 2 + LOOP, mid = -wide / 2 - LOOP, turn = LOOP + wide;
    // Beside a bend it is farther along or less far than on that road itself.
    const longer = (gap(course.at(s0 - 4, -side * far), course.at(s0 + 4, -side * far)) / 8 - 1) / far, across = (u: number, v: number) => s0 + side * u / (1 + longer * v);
    /** So far to the right of where it crosses, and so far past the middle of that road. */
    const place = (u: number, v: number) => course.at(across(u, v), -side * v), beside = half + wide / 2;
    // All of the way up just before the edge of the road below.
    over = raised([...bend(split, way, place(0, -half - STRAIGHT), { x: w.z, z: -w.x }), place(0, 0), place(0, far)], (s, length) => split.y + (high - split.y) * ease((s - 4) / (length - far - half - 7)));
    const circle = (r: number, angle: number) => place(mid + r * Math.cos(angle), far + r * Math.sin(angle));
    const round = Array.from({ length: 31 }, (_, i) => circle(turn, ROUND * i / 30)), [p, q] = round.slice(-2), long = gap(p, q), land = mid - turn / 2 - AWAY, home = along(across(land, beside));
    const down = [...round, ...bend(q, { x: (q.x - p.x) / long, z: (q.z - p.z) / long }, place(land, beside), { x: -home.x, z: -home.z }).slice(1)];
    const loop = Array.from({ length: 49 }, (_, i) => circle(LOOP, -Math.PI / 2 - Math.PI * 1.5 * i / 48));
    paths.push(sloped(down, high, level), sloped(loop, level, high));
    spans.push(span(across(land, beside), -1), span(across(mid, beside), 1));
  }
  const isLevel = ([from, till]: number[]) => from > 1 && till < course.length - 1 && Array.from({ length: 16 }, (_, i) => course.on(from + (till - from) * i / 15)).every(p => Math.abs(p.y - level) < .02);
  const busy = taken(to, rows), free = ([from, till]: number[]) => busy.every(([a, b]) => a > till + .5 || b < from - .5);
  const problem = !spans.every(isLevel) ? `NO ROOM FOR ITS RAMPS THERE. END IT FARTHER FROM WHERE THE OTHER ONE COMES DOWN${or}.`
    : !spans.every(free) ? `NO ROOM FOR ITS RAMPS THERE: OTHER RAMPS, A JUNCTION OR A BRIDGE ARE IN THE WAY. END IT FARTHER ALONG${or}.`
    : Math.min(...[...paths, over].map(tightest)) < TIGHT ? `IT MEETS THE OTHER ONE AT TOO SHARP A SLANT FOR RAMPS. END IT MORE SQUARELY${or}.`
    : Math.max(...[...paths, over].map(steepest)) > STEEP ? `ITS RAMPS WOULD BE TOO STEEP. SET HEIGHT CLOSER TO ${level}${or}.` : null;
  const ramps = paths.map((path): NewRamp => {
    const points = path.map((p): OverpassPoint => ({ x: cents(p.x), z: cents(p.z), y: cents(p.y) }));
    points[0] = { ...points[0], eased: true, look: { style: 'plain', sky: 0, banks: [0, cents(courseOf(path).length)], walk: false, lanes: 1 } };
    return { points, width: wide, height: Math.max(...path.map(p => p.y)) };
  });
  return { ramps, over, problem };
}
/** What there is no room for before a road's ramps, by how much. */
export const fartherAway = (short: number, all: boolean) => `NO ROOM FOR ITS RAMPS. START IT ABOUT ${fives(Math.max(1, short))} FARTHER AWAY, OR USE A SHORTER RAMP_LENGTH${all ? ' OR NEAR SIDE' : ''}.`;

/** How far along the other road AUTO looks for a place with room, and in what steps. */
const FAR: Record<Ways, number> = { 'ALL WAYS': 40, 'NEAR SIDE': 80 }, LOOK = 8;
/** What AUTO tries for one end of a road, the best first: ALL WAYS, or else NEAR SIDE, each as near as it can be to where the line ended. */
export const tries = (['ALL WAYS', 'NEAR SIDE'] as const).flatMap(ways => Array.from({ length: FAR[ways] / LOOK + 1 }, (_, i) => i * LOOK).flatMap(far => (far ? [far, -far] : [0]).map(by => ({ ways, by }))));
/** A line with one end moved along the road it comes to. The other end stays where it is, and what is between goes along with it. */
export function moved(line: Spot[], end: 0 | 1, { to: { course }, s }: Target, by: number): Spot[] {
  if (!by) return line;
  const p = course.at(s, 0), q = course.at(s + by, 0), places = [0];
  line.slice(1).forEach((r, i) => places.push(places[i] + gap(line[i], r)));
  const total = places[places.length - 1] || 1;
  return line.map((r, i) => { const k = ease(end ? places[i] / total : 1 - places[i] / total); return { x: r.x + (q.x - p.x) * k, z: r.z + (q.z - p.z) * k }; });
}

/** A road over another it would run into: where along it they cross, how high the other is there, and half of the stretch it stays up over it. */
export interface Climb { at: number; over: number; half: number }
/** The path of a road that climbs over others by itself and comes back down to its own height, with what is wrong with it, in words. `room` is the part of
 * it that may: not where ramps widen beside it, nor past that. */
export function climbing(path: Station[], climbs: Climb[], room = [0, courseOf(path).length]): { path: Station[]; problem: string | null } {
  const { places } = courseOf(path), before = steepest(path);
  const up = path.map((p, i) => climbs.reduce((q, { at, over, half }) => {
    const high = over + OVER + SPARE;
    return { ...q, y: q.y + Math.max(0, high - q.y) * (1 - ease((Math.abs(places[i] - at) - half) / CLIMB)) };
  }, p));
  const least = halves(Math.max(...climbs.map(c => c.over)) + OVER);
  const fits = climbs.every(({ at, half }) => at - half - CLIMB >= room[0] && at + half + CLIMB <= room[1]) && steepest(up) <= Math.max(STEEPEST, before + .01);
  return { path: up, problem: fits ? null : `NO ROOM TO CLIMB OVER THE ONE IT CROSSES. DRAW IT LONGER ON BOTH SIDES, OR SET HEIGHT TO ${least} OR MORE.` };
}

/** Whether two raised roads run into each other: not as high as each other there, and too near for cars below. Or, with `touch`, at the same height too. */
export function clash(a: { path: Station[]; width: number }, b: { path: Station[]; width: number }, touch = false) {
  const reach = (a.width + b.width) / 2 - .6, box = (path: Station[], k: 'x' | 'z') => [Math.min(...path.map(p => p[k])), Math.max(...path.map(p => p[k]))];
  for (const k of ['x', 'z'] as const) { const [p, q] = [box(a.path, k), box(b.path, k)]; if (p[0] > q[1] + reach || q[0] > p[1] + reach) return false; }
  return a.path.some(p => b.path.some(q => { const up = Math.abs(p.y - q.y); return up < OVER - .3 && (touch || up > 1.6) && gap(p, q) < reach; }));
}
