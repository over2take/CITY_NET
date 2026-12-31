import { deckAt, mapDecks } from './decks';
import { courseOf } from './deckCourse';
import type { Station } from './deckParts';
import { arrive, clash, climbing, fartherAway, halves, moved, needs, OVER, partsAt, piecesOf, rampable, targetOf, tries, type Climb, type Meets, type NewRamp, type RampWays, type Ways } from './drawnRamps';
import { asOne, ledFrom, openEnds, SNAP, type OpenEnd } from './openEnds';
import { crossings, raisedJunctions } from './raisedJunctions';
import { deadEnds, isOff, toStreet, type Street } from './streetSides';
import { isRamp } from './ramps';
import { isHighway, pointToSegmentDist, raisedPath, RAMP_TAPER, snapToOverpassEdge, DECK_THICKNESS, parseOverpassPoints, type OverpassPoint, type OverpassRow } from './overpassHelpers';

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
  /** ITS RAMPS at a highway. NEAR SIDE where nothing is said. */
  ways?: RampWays;
}
interface DrawnMap { roads: Street[]; overpasses: OverpassRow[] }

const flat = (line: Spot[]) => line.map(p => ({ ...p, y: 0 }));
const meetsAt = (a: Spot[], b: Spot[]) => crossings(courseOf(flat(a)), a, courseOf(flat(b)), b).length > 0;

type Drawn = Pick<OverpassRow, 'points' | 'height' | 'width' | 'ramp_length' | 'ramp_length_start' | 'ramp_length_end' | 'pillar_spacing'> & { points: OverpassPoint[] };

/** The overpass a drawn line makes, as it is saved; null for a line too short to be one. An end near the end of a street starts there, and one
 * beside a street stops at its sidewalk and meets it there (streetSides.ts). One
 * that comes to another raised road as high as this one stops at its edge and stays up, and the two join. `high` are the ends that stay up where they are. */
export function drawnOverpass(line: Spot[], { height, width, ramp, split, kind }: DrawnSettings, map: DrawnMap, high = [false, false]): Drawn | null {
  if (line.length < 2) return null;
  const ends = deadEnds(map.roads);
  const others = map.overpasses.map(row => ({ row, points: parseOverpassPoints(row.points), width: row.width || 4 }));
  const start = (p: Spot): { at: Spot; joins?: typeof others[number]; up?: boolean } => {
    for (const other of others) {
      const on = snapToOverpassEdge(p, [other]), top = on && deckAt(mapDecks([other.row]), on.x, on.z);
      if (on && top != null && Math.abs(top - DECK_THICKNESS / 2 - height) < SAME) return { at: on, joins: other };
    }
    const near = ends.reduce<Spot | null>((best, e) => (gap(e, p) < REACH && (!best || gap(e, p) < gap(best, p)) ? e : best), null);
    return { at: near ?? p };
  };
  const [from, to] = [line[0], line[line.length - 1]].map((p, i) => (high[i] ? { at: p, joins: undefined, up: true } : start(p)));
  let led = [from.at, ...line.slice(1, -1), to.at];
  // Each end that comes down to the side of a street, or to its end from the side.
  const sides = [from, to].map(({ joins, up }, i) => {
    const on = joins || up ? null : toStreet(i ? led : [...led].reverse(), map.roads, REACH);
    if (on) led = i ? on : on.reverse();
    return !!on;
  });
  if (led.length < 2) return null;
  let points = smoothLine(led, Math.max(8, width));
  // Off the other road, up to its edge.
  const off = (other: typeof others[number]) => (p: Spot) => other.points.slice(1).every((q, i) =>
    pointToSegmentDist(p.x, p.z, other.points[i].x, other.points[i].z, q.x, q.z) >= other.width / 2);
  const fine = even(points, .25);
  const offStreets = (p: Spot, i: number, all: Spot[]) => {
    const q = all[i + 1], far = q && gap(p, q);
    return !far || isOff(p, { x: (q.x - p.x) / far, z: (q.z - p.z) / far }, width, map.roads.filter(r => pointToSegmentDist(p.x, p.z, r.x1, r.z1, r.x2, r.z2) < (r.width ?? 4) / 2 + width + REACH));
  };
  const first = from.joins ? fine.findIndex(off(from.joins)) : sides[0] ? fine.findIndex(offStreets) : 0;
  const left = to.joins ? [...fine].reverse().findIndex(off(to.joins)) : sides[1] ? [...fine].reverse().findIndex(offStreets) : 0;
  // All of it still lies on what it starts from.
  if (first < 0 || left < 0 || fine.length - first - left < 2) return null;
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
  /** As they are saved, with an id of their own under zero until then. One that makes a highway on the map longer has the id of that. */
  rows: (Drawn & { id: number })[];
  /** Those already on the map that a drawn one joins. */
  joined: number[];
  /** Highways on the map, or of a shape put down before it, that are part of a longer one now. */
  gone: number[];
  /** What is wrong with where one crosses another, in words; null if nothing is. */
  problem: string | null;
  /** What it does by itself where it meets a highway, in words. */
  says: string | null;
}

/** The narrowest that has lanes and walls, which a highway needs, and a road that goes on as ramps. */
const LEAST = TWO_LANES;

type Row = DrawnRoads['rows'][number];
interface Made { rows: Omit<Row, 'id'>[]; meets: number[]; problem: string | null; says: string | null;
  /** For each end, whether it has ramps and nothing is wrong with them there; and whether anything is wrong with the rest. */
  fits: [boolean, boolean]; sound: boolean }

const COUNT = ['', '', 'TWO', '', 'FOUR', '', 'SIX', '', 'EIGHT'];
/** What the ramps at a road's ends are, in words. */
const rampWords = (ways: Ways[]) => {
  const all = ways.filter(w => w === 'ALL WAYS').length, count = COUNT[ways.length * 2 + all * 2];
  if (!all) return `${count} ONE-WAY RAMPS, ON AND OFF, FOR THE SIDE IT COMES TO.`;
  return all === ways.length ? `${count} ONE-WAY RAMPS, EVERY WAY ON AND OFF, WITH A BRIDGE AND A LOOP${all > 1 ? ' AT EACH END' : ''}.`
    : `${count} ONE-WAY RAMPS: EVERY WAY ON AND OFF AT ONE END, AND FOR THE SIDE IT COMES TO AT THE OTHER.`;
};

/** The ends that go on as another highway, and so stay where they are. */
type Held = [boolean, boolean];

/** What one line makes where a highway is about, itself or one it comes to: the road, up to its ramps and with its climbs over others, and the ramps. */
function withHighways(line: Spot[], settings: DrawnSettings, { roads, overpasses }: DrawnMap, main: Meets[], ways: [Ways, Ways], held: Held): Made | null {
  const { width, kind } = settings, own = kind === 'HIGHWAY';
  const targets = ([0, 1] as const).map(end => (held[end] ? null : targetOf(line, end, main))), [a, b] = targets, high = targets.map((t, end) => !!t || held[end]);
  // Those it still joins or stops at, as any other road does.
  const others = overpasses.filter(row => !own && !isHighway(row) && !isRamp(row));
  const spot = (t: typeof a) => (t ? [t.to.course.at(t.s, 0)] : []);
  const made = drawnOverpass([...spot(a), ...line.slice(a ? a.clear : 0, b ? b.clear + 1 : line.length), ...spot(b)], settings, { roads, overpasses: others }, high);
  if (!made) return null;
  const head: OverpassPoint = made.points[0];
  const out: Made = { rows: [], meets: [], problem: null, says: null, fits: [false, false], sound: true };
  const say = (text: string | null) => { out.problem ??= text; if (text) out.sound = false; };
  if (width < LEAST && (own || a || b)) say(`${own ? 'A HIGHWAY' : 'A ROAD WITH RAMPS'} IS ${LEAST} WIDE OR MORE. SET ROAD_THICKNESS TO ${LEAST} OR MORE.`);
  let ramps: NewRamp[] = [], road = made;
  const whole = raisedPath({ ...made, id: 0 }), course = courseOf(whole);
  /** Where on it another climb may be. */
  let room: [number, number] | undefined;
  if (a || b) {
    const from = a ? partsAt(course, 0, a, ways[0]) : 0, to = b ? partsAt(course, 1, b, ways[1]) : course.length, all = targets.map((t, end) => !!t && ways[end] === 'ALL WAYS');
    /** Where its ramps widen beside the road itself. */
    const beside = all.map(is => (is ? RAMP_TAPER : 0));
    // Level where its ramps part, and a little road between the two ends.
    const short = Math.max(b ? needs(made.ramp_length_start ?? 0, ways[1]) - to : 0, a ? from - (course.length - needs(made.ramp_length_end ?? 0, ways[0])) : 0, from + beside[0] + 6 + beside[1] - to);
    if (short > 0) say(fartherAway(short, all.includes(true)));
    else {
      const arrivals = targets.map((target, end) => {
        if (!target) return null;
        const s = end ? to : from, way = course.way(s), there = arrive(course.on(s), end ? way : { x: -way.x, z: -way.z }, width, target, overpasses, ways[end]);
        ramps = [...ramps, ...there.ramps];
        out.problem ??= there.problem;
        out.fits[end] = !there.problem;
        out.meets.push(...piecesOf(target.to, overpasses));
        return there;
      });
      const count = Math.max(2, Math.round((to - from) / STEP)), middle = Array.from({ length: count + 1 }, (_, i) => course.on(from + (to - from) * i / count));
      // With ALL WAYS it goes on over the other one, so it has heights of its own.
      const [first, last] = arrivals.map(there => there?.over ?? []), line = [...[...first].reverse().slice(0, -1), ...middle, ...last.slice(1)], up = first.length + last.length > 0;
      const points = line.map((p): OverpassPoint => ({ x: cents(p.x), z: cents(p.z), ...(up ? { y: cents(p.y) } : {}) })), length = long(line), before = long(first);
      points[0] = { ...head, ...points[0], look: { ...head.look!, banks: [0, cents(length)] } };
      road = { ...made, points };
      if (up) room = [before + beside[0], before + to - from - beside[1]];
      out.says = rampWords(ways.filter((_, end) => targets[end]));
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
    const up = climbing(path, climbs, room), points = up.path.map((p): OverpassPoint => ({ x: cents(p.x), z: cents(p.z), y: cents(p.y) }));
    points[0] = { ...head, look: road.points[0].look, ...points[0] };
    say(up.problem);
    if (!up.problem) { road = { ...road, points }; out.says = [out.says, 'IT CLIMBS OVER WHAT IT MEETS AT ITS OWN HEIGHT AND COMES BACK DOWN.'].filter(Boolean).join(' '); }
  }
  out.rows = [road, ...ramps.map(({ points, width, height }) => ({ points, height, width, ramp_length: 0, ramp_length_start: 0, ramp_length_end: 0, pillar_spacing: 12 }))];
  const decks = out.rows.map(row => ({ path: raisedPath({ ...row, id: 0 }), width: row.width }));
  // Not even at one height do two of them cross.
  const cross = (p: Station[], q: Station[]) => { const [m, n] = [courseOf(p), courseOf(q)]; return crossings(m, p, n, q).some(({ a, b }) => Math.abs(m.on(a).y - n.on(b).y) < OVER - .1); };
  if (decks.some((deck, i) => decks.slice(i + 1).some(other => clash(deck, other) || cross(deck.path, other.path)))) say(`ITS RAMPS WOULD RUN INTO EACH OTHER OR INTO IT. END IT MORE SQUARELY${room ? ', OR USE NEAR SIDE' : ''}.`);
  const third = overpasses.filter(row => !out.meets.includes(row.id) && raisedPath(row).length > 1);
  if (decks.slice(1).some(deck => third.some(row => clash(deck, { path: raisedPath(row), width: row.width }, true)))) say('ITS RAMPS WOULD RUN INTO ANOTHER ROAD. END IT SOMEWHERE ELSE.');
  return out;
}

/** A road or a ramp on the map: what it joins there, and what is wrong where it is too close to another, in words. */
function onMap(row: Row, before: OverpassRow[]): { joins: number[]; problem: string | null } {
  let problem: string | null = null;
  const path = raisedPath(row), course = courseOf(path), junctions = raisedJunctions([...before, row]).filter(j => j.side === row.id || j.through === row.id);
  for (const other of before) {
    const points = parseOverpassPoints(other.points), top = mapDecks([other]), same = Math.abs(other.height - row.height) < .01 && !!points[0]?.look;
    const mine = junctions.filter(j => j.side === other.id || j.through === other.id);
    /** Where one of its ends stops at the other but can't join it. */
    const stuck = same && [0, path.length - 1].some(k => (k ? row.ramp_length_end : row.ramp_length_start) === 0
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
  return { joins: junctions.map(j => (j.side === row.id ? j.through : j.side)), problem };
}

/** The same with ITS RAMPS on AUTO: for each end that comes to a highway the best that fits, the nearest to where the line ended. */
function atItsBest(line: Spot[], settings: DrawnSettings, map: DrawnMap, main: Meets[], held: Held): Made | null {
  const first = withHighways(line, settings, map, main, ['NEAR SIDE', 'NEAR SIDE'], held), targets = ([0, 1] as const).map(end => (held[end] ? null : targetOf(line, end, main))), ends = ([0, 1] as const).filter(end => targets[end]);
  if (!first || !ends.length) return first;
  const sound = (made: Made) => !made.problem && made.rows.every(row => !onMap({ ...row, id: 0 }, map.overpasses).problem);
  let best = { line, ways: ['NEAR SIDE', 'NEAR SIDE'] as [Ways, Ways], made: first, along: false };
  for (const end of ends) {
    const last = end === ends[ends.length - 1];
    let found: typeof best | null = null;
    for (const { ways, by } of tries) {
      const drawn = moved(best.line, end, targets[end]!, by), pick: [Ways, Ways] = end ? [best.ways[0], ways] : [ways, best.ways[1]], made = withHighways(drawn, settings, map, main, pick, held);
      // The first of two only has to fit where it is. The last has to leave nothing wrong.
      if (!made?.fits[end] || !(last ? sound(made) : made.sound)) continue;
      found = { line: drawn, ways: pick, made, along: best.along || by !== 0 };
      break;
    }
    if (!found) return first;
    best = found;
  }
  const picked = [...new Set(ends.map(end => best.ways[end]))];
  return { ...best.made, says: `AUTO: ${picked.join(' AND ')} ${picked.length > 1 ? 'FIT' : 'FITS'}${best.along ? ', A LITTLE ALONG FROM WHERE YOU ENDED IT' : ' HERE'}. ${best.made.says}` };
}

/** All the overpasses drawn so far, each one with those before it on the map. Where two cross at the same height they join, and at others one goes over.
 * With a highway they never join: what ends at it gets ramps, and what crosses it climbs over. Only another highway goes on from the end of one. */
export function drawnOverpasses(lines: Spot[][], settings: DrawnSettings, { roads, overpasses }: DrawnMap): DrawnRoads {
  let rows: DrawnRoads['rows'] = [], ids = 0;
  const joined = new Set<number>(), gone = new Set<number>();
  let problem: string | null = null, says: string | null = null;
  const put = (made: Omit<Row, 'id'> & { id?: number }, before: OverpassRow[]) => {
    const row = { ...made, id: made.id ?? -1 - ids++ }, there = onMap(row, before);
    rows.push(row);
    for (const id of there.joins) joined.add(id);
    problem ??= there.problem;
  };
  const { ways = 'NEAR SIDE' } = settings;
  /** A line that comes to the open end of a highway, or of one at each end, goes on from there. */
  const goesOn = (line: Spot[], before: OverpassRow[]) => {
    const open = openEnds(before, roads), radius = Math.max(8, settings.width);
    const nearest = (p: Spot, not?: OpenEnd) => open.filter(e => gap(e.at, p) < SNAP && e.row !== not?.row).sort((e, f) => gap(e.at, p) - gap(f.at, p))[0];
    let led = line, first: OpenEnd | null = nearest(line[0]) ?? null;
    if (first) { const from = ledFrom(led, first, Math.max(8, first.row.width)); if (from) led = from; else first = null; }
    let last: OpenEnd | null = nearest(line[line.length - 1], first ?? undefined) ?? null;
    if (last) { const back = ledFrom([...led].reverse(), last, first ? Math.max(8, first.row.width) : Math.max(radius, last.row.width)); if (back) led = back.reverse(); else last = null; }
    return first || last ? { line: led, ends: [first, last] as [OpenEnd | null, OpenEnd | null] } : null;
  };
  const highways = (line: Spot[], before: OverpassRow[], held: Held = [false, false], like = settings) => {
    const map = { roads, overpasses: before }, main = rampable(before).filter(({ row }) => settings.kind === 'HIGHWAY' || isHighway(row));
    return ways === 'AUTO' ? atItsBest(line, like, map, main, held) : withHighways(line, like, map, main, [ways, ways], held);
  };
  for (const line of lines) {
    const before = [...overpasses.filter(row => !gone.has(row.id)), ...rows], own = settings.kind === 'HIGHWAY', on = own && line.length > 1 ? goesOn(line, before) : null;
    if (on) {
      const { ends } = on, [from, other] = ends.flatMap(e => e?.row ?? []), rest = before.filter(row => row !== from && row !== other);
      const made = highways(on.line, rest, [!!ends[0], !!ends[1]], { ...settings, height: from.height, width: from.width }), one = made && asOne(made.rows[0], ends);
      if (made && one) {
        if (other && (Math.abs(other.height - from.height) > .01 || other.width !== from.width)) problem ??= 'THE TWO HIGHWAYS ARE NOT AS HIGH OR AS WIDE AS EACH OTHER, SO THEY CAN\'T BE ONE. END IT FARTHER FROM ONE OF THEM.';
        problem ??= made.problem ?? one.problem;
        says = [`${other ? 'IT MAKES ONE HIGHWAY OF THE TWO' : 'IT GOES ON FROM THE HIGHWAY THERE'}, ${from.height} HIGH AND ${from.width} WIDE.`, made.says].filter(Boolean).join(' ');
        for (const id of made.meets) joined.add(id);
        for (const { id } of [from, ...(other ? [other] : [])]) if (overpasses.some(row => row.id === id)) gone.add(id);
        rows = rows.filter(row => row.id !== from.id && row.id !== other?.id);
        put(one.row, rest);
        for (const row of made.rows.slice(1)) put(row, rest);
        continue;
      }
    }
    const made = line.length > 1 && (own || before.some(row => isHighway(row) || isRamp(row))) ? highways(line, before) : null;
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
  return { rows, joined: [...joined].filter(id => id >= 0 && !gone.has(id)), gone: [...gone], problem, says };
}
