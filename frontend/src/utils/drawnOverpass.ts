import { deckAt, mapDecks } from './decks';
import { courseOf } from './deckCourse';
import { clash, climbing, fartherAway, halves, nearSide, OVER, partsAt, rampable, targetOf, type Climb, type NewRamp } from './drawnRamps';
import { crossings, raisedJunctions } from './raisedJunctions';
import { isRamp } from './ramps';
import { isHighway, pointToSegmentDist, raisedPath, snapToOverpassEdge, DECK_THICKNESS, parseOverpassPoints, type OverpassPoint, type OverpassRow } from './overpassHelpers';

// An overpass drawn by hand with the look of City Gen 2.0: the line the hand made, smoothed into bends that a road this wide can take, on one eased
// slope at each end. LEGACY is what a drawn one always was, and is made in AdminPanel as before.

export const DRAWN_LOOKS = ['2.0', 'LEGACY'] as const;
export type DrawnLook = typeof DRAWN_LOOKS[number];
/** What it is to the others: a STREET joins them flat, and a HIGHWAY never does. */
export const DRAWN_KINDS = ['STREET', 'HIGHWAY'] as const;
export type DrawnKind = typeof DRAWN_KINDS[number];
/** RAMP_LENGTH until someone moves the slider. An eased slope is steeper halfway up than a straight one as long. */
export const FIRST_RAMP: Record<DrawnLook, number> = { '2.0': 50, LEGACY: 20 };

/** Two raised roads this near in height are the same height: the drawn one takes that of the other. */
const SAME = .5;

interface Spot { x: number; z: number }

/** From one point of the line to the next. */
const STEP = 2;
/** How much of a hand's shake is taken out, in rounds. */
const ROUNDS = 12;
/** An end this near to the end of a street starts there. */
const REACH = 5;

const gap = (a: Spot, b: Spot) => Math.hypot(b.x - a.x, b.z - a.z);
const long = (line: Spot[]) => line.slice(1).reduce((sum, p, i) => sum + gap(line[i], p), 0);
const cents = (n: number) => Math.round(n * 100) / 100;

/** The same line in even steps. */
function even(line: Spot[], step: number): Spot[] {
  const along = [0];
  line.slice(1).forEach((p, i) => along.push(along[i] + gap(line[i], p)));
  const length = along[along.length - 1], count = Math.max(1, Math.round(length / step));
  let i = 0;
  return Array.from({ length: count + 1 }, (_, k) => {
    const s = length * k / count;
    while (i < line.length - 2 && along[i + 1] < s) i++;
    const t = (s - along[i]) / (along[i + 1] - along[i] || 1), a = line[i], b = line[i + 1];
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
  });
}

/** A hand's line made smooth, with no bend tighter than `radius`. Its two ends stay where they are. */
export function smoothLine(line: Spot[], radius: number): Spot[] {
  let points = even(line, STEP);
  const last = points.length - 1;
  const relax = (which: (i: number) => boolean) => {
    points = points.map((p, i) => i && i < last && which(i)
      ? { x: (2 * p.x + points[i - 1].x + points[i + 1].x) / 4, z: (2 * p.z + points[i - 1].z + points[i + 1].z) / 4 } : p);
  };
  for (let k = 0; k < ROUNDS; k++) relax(() => true);
  // Then only around each place that is still too tight, so a wide loop keeps its size.
  const tight = (i: number) => {
    if (i < 1 || i >= last) return false;
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
    const turn = Math.abs(Math.atan2((b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x), (b.x - a.x) * (c.x - b.x) + (b.z - a.z) * (c.z - b.z)));
    return turn > (gap(a, b) + gap(b, c)) / 2 / radius;
  };
  // A hairpin with no room to turn stays one, a little shorter.
  for (let k = 0; k < 300; k++) {
    const all = points.map((_, i) => tight(i));
    if (!all.includes(true)) break;
    relax(i => all.slice(Math.max(0, i - 4), i + 5).includes(true));
    // Pulled together they would never open out again.
    if (k % 10 === 9) points = even(points, long(points) / last);
  }
  return even(points, STEP);
}

/** Wide enough for walls and lamps, and for two lanes each way. */
const TWO_LANES = 5, FOUR_LANES = 8.5;
export const lanesFor = (width: number) => (width >= FOUR_LANES ? 4 : width >= TWO_LANES ? 2 : undefined);

export interface DrawnSettings {
  height: number;
  width: number;
  ramp: number;
  /** With SPLIT, each end's own. */
  split?: [start: number, end: number];
  kind?: DrawnKind;
}
interface DrawnMap { roads: { x1: number; z1: number; x2: number; z2: number }[]; overpasses: OverpassRow[] }

const flat = (line: Spot[]) => line.map(p => ({ ...p, y: 0 }));
const meetsAt = (a: Spot[], b: Spot[]) => crossings(courseOf(flat(a)), a, courseOf(flat(b)), b).length > 0;

type Drawn = Pick<OverpassRow, 'points' | 'height' | 'width' | 'ramp_length' | 'ramp_length_start' | 'ramp_length_end' | 'pillar_spacing'> & { points: OverpassPoint[] };

/** The overpass a drawn line makes, as it is saved; null for a line too short to be one. An end near the end of a street starts there. One
 * that comes to another raised road as high as this one stops at its edge and stays up, and the two join. `high` are the ends that stay up where they are. */
export function drawnOverpass(line: Spot[], { height, width, ramp, split, kind }: DrawnSettings, map: DrawnMap, high = [false, false]): Drawn | null {
  if (line.length < 2) return null;
  const ends = map.roads.flatMap(r => [{ x: r.x1, z: r.z1 }, { x: r.x2, z: r.z2 }]);
  const others = map.overpasses.map(row => ({ row, points: parseOverpassPoints(row.points), width: row.width || 4 }));
  const start = (p: Spot): { at: Spot; joins?: typeof others[number] } => {
    for (const other of others) {
      const on = snapToOverpassEdge(p, [other]), top = on && deckAt(mapDecks([other.row]), on.x, on.z);
      if (on && top != null && Math.abs(top - DECK_THICKNESS / 2 - height) < SAME) return { at: on, joins: other };
    }
    const near = ends.reduce<Spot | null>((best, e) => (gap(e, p) < REACH && (!best || gap(e, p) < gap(best, p)) ? e : best), null);
    return { at: near ?? p };
  };
  const [from, to] = [line[0], line[line.length - 1]].map((p, i) => (high[i] ? { at: p, joins: undefined } : start(p)));
  let points = smoothLine([from.at, ...line.slice(1, -1), to.at], Math.max(8, width));
  // Off the other road, up to its edge.
  const off = (other: typeof others[number]) => (p: Spot) => other.points.slice(1).every((q, i) =>
    pointToSegmentDist(p.x, p.z, other.points[i].x, other.points[i].z, q.x, q.z) >= other.width / 2);
  const fine = even(points, .25);
  const first = from.joins ? fine.findIndex(off(from.joins)) : 0;
  const left = to.joins ? [...fine].reverse().findIndex(off(to.joins)) : 0;
  if (first < 0 || left < 0) return null;
  if (first || left) points = even(fine.slice(first, fine.length - left), STEP);
  if (points.length < 2 || long(points) < 4) return null;
  const lanes = lanesFor(width), length = cents(long(points)), [a, b] = split ?? [null, null];
  const saved = points.map((p): OverpassPoint => ({ x: cents(p.x), z: cents(p.z) }));
  // As high as what it joins, so there is no step between them.
  const meets = from.joins ?? to.joins ?? others.find(o => o.points[0]?.look && Math.abs(o.row.height - height) < SAME && meetsAt(o.points, points));
  saved[0] = { ...saved[0], eased: true, ...(kind === 'HIGHWAY' ? { highway: true } : { joins: true }), look: { style: 'plain', sky: 0, banks: [0, length], walk: false, ...(lanes ? { lanes } : {}) } };
  return { points: saved, height: meets ? meets.row.height : height, width, ramp_length: ramp, ramp_length_start: from.joins || high[0] ? 0 : a ?? ramp, ramp_length_end: to.joins || high[1] ? 0 : b ?? ramp, pillar_spacing: 12 };
}

export interface DrawnRoads {
  /** As they are saved, with an id of their own under zero until then. */
  rows: (Drawn & { id: number })[];
  /** Those already on the map that a drawn one joins. */
  joined: number[];
  /** What is wrong with where one crosses another, in words; null if nothing is. */
  problem: string | null;
  /** What it does by itself where it meets a highway, in words. */
  says: string | null;
}

/** The narrowest that has lanes and walls, which a highway needs, and a road that goes on as ramps. */
const LEAST = TWO_LANES;

type Row = DrawnRoads['rows'][number];
interface Made { rows: Omit<Row, 'id'>[]; meets: number[]; problem: string | null; says: string | null }

/** What one line makes where a highway is about, itself or one it comes to: the road, up to its ramps and with its climbs over others, and the ramps. */
function withHighways(line: Spot[], settings: DrawnSettings, { roads, overpasses }: DrawnMap): Made | null {
  const { width, kind } = settings, own = kind === 'HIGHWAY', main = rampable(overpasses).filter(({ row }) => own || isHighway(row));
  const targets = ([0, 1] as const).map(end => targetOf(line, end, main)), [a, b] = targets, high = targets.map(t => !!t);
  // Those it still joins or stops at, as any other road does.
  const others = overpasses.filter(row => !own && !isHighway(row) && !isRamp(row));
  const spot = (t: typeof a) => (t ? [t.to.course.at(t.s, 0)] : []);
  const made = drawnOverpass([...spot(a), ...line.slice(a ? a.clear : 0, b ? b.clear + 1 : line.length), ...spot(b)], settings, { roads, overpasses: others }, high);
  if (!made) return null;
  const head: OverpassPoint = made.points[0];
  const out: Made = { rows: [], meets: [], problem: null, says: null }, say = (text: string | null) => { out.problem ??= text; };
  if (width < LEAST && (own || a || b)) say(`${own ? 'A HIGHWAY' : 'A ROAD WITH RAMPS'} IS ${LEAST} WIDE OR MORE. SET ROAD_THICKNESS TO ${LEAST} OR MORE.`);
  let ramps: NewRamp[] = [], road = made;
  const whole = raisedPath({ ...made, id: 0 }), course = courseOf(whole);
  if (a || b) {
    const from = a ? partsAt(course, 0, a) : 0, to = b ? partsAt(course, 1, b) : course.length;
    // Level where its ramps part, and a little road between the two ends.
    const short = Math.max(b ? (made.ramp_length_start ?? 0) + 2 - to : 0, a ? from - (course.length - (made.ramp_length_end ?? 0) - 2) : 0, from + 6 - to);
    if (short > 0) say(fartherAway(short));
    else {
      const count = Math.max(2, Math.round((to - from) / STEP)), points = Array.from({ length: count + 1 }, (_, i): OverpassPoint => { const p = course.on(from + (to - from) * i / count); return { x: cents(p.x), z: cents(p.z) }; });
      points[0] = { ...head, ...points[0], look: { ...head.look!, banks: [0, cents(to - from)] } };
      road = { ...made, points };
      targets.forEach((target, end) => {
        if (!target) return;
        const s = end ? to : from, way = course.way(s), sides = nearSide(course.on(s), end ? way : { x: -way.x, z: -way.z }, width, target, overpasses);
        ramps = [...ramps, ...sides.ramps];
        say(sides.problem);
        out.meets.push(...overpasses.filter(row => row.id === target.to.row.id || (row.height === target.to.row.height && raisedPath(row).length > 1 && raisedPath(row).every(p => Math.abs(target.to.course.seen(p.x, p.z).side) < .1))).map(row => row.id));
      });
      out.says = `${ramps.length === 2 ? 'TWO' : 'FOUR'} ONE-WAY RAMPS, ON AND OFF, FOR THE SIDE IT COMES TO.`;
    }
  }
  const path = raisedPath({ ...road, id: 0 }), along = courseOf(path), half = width / 2;
  const climbs = overpasses.filter(row => own || isHighway(row) || isRamp(row)).flatMap((row): Climb[] => {
    const points = parseOverpassPoints(row.points), top = mapDecks([row]), other = points.length > 1 ? courseOf(flat(points)) : null;
    const found = other ? crossings(along, path, other, points).flatMap(({ a: at, b: there, at: p }): Climb[] => {
      const y = deckAt(top, p.x, p.z), over = (y ?? -Infinity) - DECK_THICKNESS / 2, u = along.way(at), v = other.way(there), sin = Math.abs(u.x * v.z - u.z * v.x), cos = Math.abs(u.x * v.x + u.z * v.z);
      return Math.abs(over - along.on(at).y) < OVER - .01 ? [{ at, over, half: ((row.width || 4) / 2 + half * cos) / Math.max(.35, sin) + 1 }] : [];
    }) : [];
    if (found.length && points[0].look) out.meets.push(row.id);
    return found;
  });
  if (climbs.length) {
    const up = climbing(path, climbs), points = up.path.map((p): OverpassPoint => ({ x: cents(p.x), z: cents(p.z), y: cents(p.y) }));
    points[0] = { ...head, look: road.points[0].look, ...points[0] };
    say(up.problem);
    if (!up.problem) { road = { ...road, points }; out.says = [out.says, 'IT CLIMBS OVER WHAT IT MEETS AT ITS OWN HEIGHT AND COMES BACK DOWN.'].filter(Boolean).join(' '); }
  }
  out.rows = [road, ...ramps.map(({ points, width, height }) => ({ points, height, width, ramp_length: 0, ramp_length_start: 0, ramp_length_end: 0, pillar_spacing: 12 }))];
  const decks = out.rows.map(row => ({ path: raisedPath({ ...row, id: 0 }), width: row.width }));
  if (decks.some((deck, i) => decks.slice(i + 1).some(other => clash(deck, other)))) say('ITS RAMPS WOULD RUN INTO EACH OTHER OR INTO IT. END IT MORE SQUARELY.');
  const third = overpasses.filter(row => !out.meets.includes(row.id) && raisedPath(row).length > 1);
  if (decks.slice(1).some(deck => third.some(row => clash(deck, { path: raisedPath(row), width: row.width }, true)))) say('ITS RAMPS WOULD RUN INTO ANOTHER ROAD. END IT SOMEWHERE ELSE.');
  return out;
}

/** All the overpasses drawn so far, each one with those before it on the map. Where two cross at the same height they join, and at others one goes over.
 * With a highway they never join: what ends at it gets ramps, and what crosses it climbs over. */
export function drawnOverpasses(lines: Spot[][], settings: DrawnSettings, { roads, overpasses }: DrawnMap): DrawnRoads {
  const rows: DrawnRoads['rows'] = [], joined = new Set<number>();
  let problem: string | null = null, says: string | null = null;
  /** A road or a ramp put on the map, with what it joins there and what it is too close to. */
  const put = (made: Omit<Row, 'id'>, before: OverpassRow[]) => {
    const row = { ...made, id: -1 - rows.length }, path = raisedPath(row), course = courseOf(path);
    const junctions = raisedJunctions([...before, row]).filter(j => j.side === row.id || j.through === row.id);
    rows.push(row);
    for (const j of junctions) joined.add(j.side === row.id ? j.through : j.side);
    for (const other of before) {
      const points = parseOverpassPoints(other.points), top = mapDecks([other]), same = Math.abs(other.height - row.height) < .01 && !!points[0]?.look;
      const mine = junctions.filter(j => j.side === other.id || j.through === other.id);
      /** Where one of its ends stops at the other but can't join it. */
      const stuck = same && [0, path.length - 1].some(k => (k ? made.ramp_length_end : made.ramp_length_start) === 0
        && points.slice(1).some((q, n) => pointToSegmentDist(path[k].x, path[k].z, points[n].x, points[n].z, q.x, q.z) < (other.width || 4) / 2 + 1) && !mine.some(j => gap(j.at, path[k]) < 2 * (other.width || 4)));
      const near = points.length > 1 ? crossings(course, path, courseOf(flat(points)), points).filter(({ at }) => !mine.some(j => gap(j.at, at) < 1)).flatMap(({ a, at }) => {
        const there = deckAt(top, at.x, at.z);
        return there !== null && Math.abs(there - course.on(a).y - DECK_THICKNESS / 2) < OVER - .01 ? [there - DECK_THICKNESS / 2] : [];
      }) : [];
      if (!near.length && !stuck) continue;
      const over = halves(Math.max(other.height, ...near) + OVER), meet = !row.points[0].highway && !isHighway(other) && !isRamp(other) && !isRamp(row);
      problem ??= same && meet
        ? `IT CAN'T JOIN THE OVERPASS IT MEETS THERE. CROSS IT MORE SQUARELY, WHERE BOTH ARE LEVEL AND AWAY FROM ENDS, RAMPS AND OTHER JUNCTIONS, OR SET HEIGHT TO ${over} OR MORE TO GO OVER IT.`
        : `TOO CLOSE TO THE OVERPASS IT CROSSES. SET HEIGHT TO ${over} OR MORE TO GO OVER IT${points[0]?.look && meet ? `, OR TO ${other.height} TO JOIN IT` : ''}. A SHORTER RAMP_LENGTH HELPS WHERE IT CROSSES ON A SLOPE.`;
    }
  };
  for (const line of lines) {
    const before = [...overpasses, ...rows], own = settings.kind === 'HIGHWAY';
    const made = line.length > 1 && (own || before.some(row => isHighway(row) || isRamp(row))) ? withHighways(line, settings, { roads, overpasses: before }) : null;
    if (made) {
      problem ??= made.problem;
      says = made.says ?? says;
      for (const id of made.meets) joined.add(id);
      for (const row of made.rows) put(row, before);
      continue;
    }
    const plain = drawnOverpass(line, settings, { roads, overpasses: before });
    if (plain) put(plain, before);
  }
  return { rows, joined: [...joined].filter(id => id >= 0), problem, says };
}
