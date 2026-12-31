import type { Station } from './deckParts';
import { bend, cents, clash, gap, OVER, raised, tightest, type Spot } from './drawnRamps';
import { drawnOverpass, type DrawnRoads } from './drawnOverpass';
import { asOne, openEnds, type OpenEnd } from './openEnds';
import { isHighway, parseOverpassPoints, pointToSegmentDist, raisedPath, RAMP_TAPER, type OverpassPoint, type OverpassRow } from './overpassHelpers';
import { isRamp } from './ramps';
import { cutRoad, inTheWayOf, inWater, keyOf, linksOf, PAST, placedShapes, planShape, shapeAt, shapeCrossings, STREET, type Shape, type ShapeMap, type ShapeRoad } from './rampShapes';
import { deadEnds } from './streetSides';

// A shape of ramps put down where nothing crosses yet (2026-12-30). It brings a highway and a street of its own, or two highways, just long enough for
// its ramps, and from there on it is a shape like any other (rampShapes.ts). Roads that end close by and point its way are joined to it. Until something
// goes on from its highway it is one thing, that moves and goes as a whole: the first point of that highway says what came with it.

export type Low = 'street' | 'highway';
export interface Stamp {
  shape: Shape;
  at: Spot;
  /** The way its highway runs, in degrees. */
  turn: number;
  /** What passes under it. Two highways can only have a CLOVERLEAF. */
  low: Low;
  /** One that was on the map keeps its own height and width. Others are as the panel says. */
  height?: number;
  width?: number;
}
/** One that stands on the map as a whole. */
export interface Whole extends Omit<Stamp, 'shape'> {
  key: string;
  /** NONE once its ramps were taken away. */
  shape: Shape | 'NONE';
  /** Its highways, the one on top first, its ramps, and its streets. */
  highways: OverpassRow[];
  ramps: OverpassRow[];
  roads: ShapeRoad[];
}
/** Something the GM did to one: put it down, moved it, or took it away. */
export interface Entry { id: number; whole?: Whole; put: Stamp | null }
/** The id of a highway that comes with one, until it is saved: the first or the second. */
export const rowIdOf = (entry: number, k: number) => -100 - entry * 2 - k;
export interface Sizes { height: number; width: number; ramp: number }

/** A street that comes with a shape, and a highway where ROAD_THICKNESS is too little for one. */
const STREET_WIDTH = 6, HIGHWAY_WIDTH = 9, LEAST = 5;
/** How far past its last ramp a road goes on. */
const SPARE = 10;
/** A road that ends this near and points this way is joined to it, around bends no tighter than this. */
const NEAR = 40, BEND = 8;
/** How far before it a street that ran along its own is cut. */
const ROOM = 22;
/** The least height a street passes under. */
export const LOWEST = OVER + STREET;

type Row = DrawnRoads['rows'][number];
interface Road { y: number; width: number }
interface Pieces {
  problem: string | null;
  high: [number, number];
  low: [number, number];
  /** How far TRUMPET takes a street that ends at the highway on past that. */
  past: number;
  paths: { path: Station[]; width: number }[];
}

const rowOf = (line: Spot[], { y, width }: Road, ramp: number) => drawnOverpass(line, { height: y, width, ramp, kind: 'HIGHWAY' }, { roads: [], overpasses: [] }, [true, true])!;
const straight = (a: Spot, b: Spot) => raised([a, b], () => 0).map(({ x, z }) => ({ x, z }));
/** A street that ends at the highway stops this far from its middle. */
const stops = (high: Road) => high.width / 2 + 2;
const isEnd = (shape: Shape) => shape === 'TRUMPET' || shape === 'NEAR SIDE';

const known = new Map<string, Pieces>();
/** How long the two roads of a shape are to each side of where they cross, and the whole of it drawn around that place, its highway along x. */
export function piecesFor(shape: Shape, low: Low, high: Road, under: Road): Pieces {
  const key = JSON.stringify([shape, low, high, under]), had = known.get(key);
  if (had) return had;
  const far = 400, top = { ...rowOf(straight({ x: -far, z: 0 }, { x: far, z: 0 }), high, 50), id: 1 };
  const lane: ShapeRoad = { x1: 0, z1: far, x2: 0, z2: isEnd(shape) ? stops(high) : -far, width: under.width, joined: 1 };
  const map: ShapeMap = low === 'highway' ? { roads: [], overpasses: [top, { ...rowOf(straight({ x: 0, z: far }, { x: 0, z: -far }), under, 50), id: 2 }] } : { roads: [lane], overpasses: [top] };
  const c = shapeCrossings(map).find(o => o.shapes.includes(shape)), plan = c && planShape(c, shape, map);
  const u = [0, 0], v = [0, 0], out = (k: number[], n: number) => { k[0] = Math.max(k[0], -n); k[1] = Math.max(k[1], n); };
  for (const { points } of plan?.rows ?? []) for (const p of [points[0], points[points.length - 1]]) { if (Math.abs(p.y! - high.y) < .02) out(u, p.x); else if (low === 'highway') out(v, p.z); }
  if (low === 'street') for (const r of plan?.roads ?? []) for (const [x, z] of [[r.x1, r.z1], [r.x2, r.z2]]) if (Math.abs(x) < .1) out(v, z);
  const more = low === 'highway' ? RAMP_TAPER + SPARE : SPARE, made: Pieces = {
    problem: !c ? `SET HEIGHT TO ${LOWEST} OR MORE FOR A STREET TO PASS UNDER IT.` : plan!.problem, high: [u[0] + RAMP_TAPER + SPARE, u[1] + RAMP_TAPER + SPARE],
    low: [isEnd(shape) ? -stops(high) : v[0] + more, v[1] + more], past: isEnd(shape) ? v[0] : 0, paths: [],
  };
  const line = (a: number[], b: number[], y: number, width: number) => ({ path: raised([{ x: a[0], z: a[1] }, { x: b[0], z: b[1] }], () => y), width });
  made.paths = [line([-made.high[0], 0], [made.high[1], 0], high.y, high.width), line([0, -made.low[0]], [0, made.low[1]], low === 'highway' ? under.y : 0, under.width), ...(plan?.rows ?? []).map(row => ({ path: raisedPath(row), width: row.width }))];
  if (known.size > 40) known.clear();
  known.set(key, made);
  return made;
}

/** The two roads of a stamp, before it knows what it is joined to. */
function roadsOf({ low, height, width }: Pick<Stamp, 'low' | 'height' | 'width'>, sizes: Sizes): [Road, Road] {
  const y = height ?? sizes.height, wide = width ?? (sizes.width < LEAST ? HIGHWAY_WIDTH : sizes.width);
  return low === 'highway' ? [{ y: y + OVER, width: wide }, { y, width: wide }] : [{ y, width: wide }, { y: STREET, width: STREET_WIDTH }];
}
/** A stamp around the middle of the map, its highway along x: what follows the pointer. */
export const outline = (stamp: Pick<Stamp, 'shape' | 'low' | 'height' | 'width'>, sizes: Sizes) => piecesFor(stamp.shape, stamp.low, ...roadsOf(stamp, sizes)).paths;

// ---- the roads that end close by -----------------------------------------------------------------------------------------------------------------

/** The way from one end to another that faces it. Null if they don't, or if it would be too tight. */
function between(a: Spot, out: Spot, b: Spot, back: Spot, radius: number): Spot[] | null {
  const far = gap(a, b);
  if (far > NEAR) return null;
  if (far < 1) return out.x * back.x + out.z * back.z < -.7 ? [a, b] : null;
  const x = (b.x - a.x) / far, z = (b.z - a.z) / far;
  if (out.x * x + out.z * z < .5 || back.x * x + back.z * z > -.5) return null;
  const line = bend(a, out, b, { x: -back.x, z: -back.z });
  return tightest(line.map(p => ({ ...p, y: 0 }))) >= radius ? line : null;
}

interface StreetEnd { at: Spot; way: Spot; road: ShapeRoad }
/** The ends of streets that go nowhere: not down from a raised road, and not up a ramp. */
function streetEnds(roads: ShapeRoad[], overpasses: OverpassRow[]): StreetEnd[] {
  const landed = overpasses.flatMap(row => { const p = parseOverpassPoints(row.points); return p.length ? [p[0], p[p.length - 1]] : []; });
  const free = deadEnds(roads).filter(p => !landed.some(l => gap(l, p) < 3));
  return roads.flatMap(road => {
    const ends = [{ x: road.x1, z: road.z1 }, { x: road.x2, z: road.z2 }], long = gap(ends[0], ends[1]);
    return long < .3 ? [] : ends.flatMap((at, i) => { const o = ends[1 - i]; return free.some(p => gap(p, at) < .05) ? [{ at, road, way: { x: (at.x - o.x) / long, z: (at.z - o.z) / long } }] : []; });
  });
}

/** Where a street drawn by hand can go on from one with ramps: the ends of that street, but not one at the highway itself. */
export function streetDots(overpasses: OverpassRow[], roads: ShapeRoad[]): Spot[] {
  const links = linksOf(overpasses, roads);
  if (!links.length) return [];
  const highways = overpasses.filter(row => isHighway(row) && !isRamp(row)).map(row => ({ path: raisedPath(row), width: row.width || 4 }));
  return streetEnds(roads, overpasses).filter(({ at, road }) => links.some(l => [[l.x1, l.z1], [l.x2, l.z2]].some(([x, z]) => pointToSegmentDist(x, z, road.x1, road.z1, road.x2, road.z2) < .3))
    && !highways.some(h => h.path.some(p => gap(p, at) < h.width / 2 + PAST))).map(e => e.at);
}

// ---- those on the map ----------------------------------------------------------------------------------------------------------------------------

/** The shapes that came with roads of their own and still are one thing. */
export function wholes(overpasses: OverpassRow[], roads: ShapeRoad[]): Whole[] {
  const found = new Map<string, OverpassRow[]>();
  for (const row of overpasses) { const mark = parseOverpassPoints(row.points)[0]?.piece; if (mark) found.set(keyOf(mark), [...found.get(keyOf(mark)) ?? [], row]); }
  if (!found.size) return [];
  const placed = placedShapes(overpasses);
  return [...found].flatMap(([key, rows]): Whole[] => {
    const { x, z, turn, low, roads: own } = parseOverpassPoints(rows[0].points)[0].piece!, highways = [...rows].sort((a, b) => b.height - a.height), at = { x, z }, stands = shapeAt(placed, at);
    // One of two highways is part of a longer one now.
    if (highways.length !== (low === 'highway' ? 2 : 1)) return [];
    const links = linksOf(stands?.ramps ?? [], roads), mine = (r: ShapeRoad) => own.some(([x1, z1, x2, z2]) => pointToSegmentDist(r.x1, r.z1, x1, z1, x2, z2) < .1 && pointToSegmentDist(r.x2, r.z2, x1, z1, x2, z2) < .1);
    return [{ key, at, turn, low, shape: stands?.shape ?? 'NONE', height: highways[highways.length - 1].height, width: highways[0].width, highways, ramps: stands?.ramps ?? [], roads: roads.filter(r => links.includes(r) || mine(r)) }];
  });
}

// ---- putting them down ---------------------------------------------------------------------------------------------------------------------------

export interface Stamped {
  /** Its highways, as drawn ones: with an id under zero until they are saved, or that of the highway on the map each is part of or was. */
  rows: Row[];
  /** Highways on the map that are part of one of those, are moved, or go. */
  gone: number[];
  goneRamps: number[];
  roads: ShapeRoad[];
  goneRoads: ShapeRoad[];
  hits: number[];
  cut: number;
  problem: string | null;
  /** What each was joined to, in words, by the id of its entry. */
  says: Record<number, string>;
  /** The map with all of it, but for the ramps. */
  roadsNow: ShapeRoad[];
  overpassesNow: OverpassRow[];
}

/** The roads of every shape that is put down, moved or taken away, on the map as it is then. */
export function stampUp(entries: Entry[], { roads, overpasses, buildings = [], water = [] }: ShapeMap, sizes: Sizes): Stamped {
  const out: Stamped = { rows: [], gone: [], goneRamps: [], roads: [], goneRoads: [], hits: [], cut: 0, problem: null, says: {}, roadsNow: roads, overpassesNow: overpasses };
  const hits = new Set<number>();
  for (const { whole } of entries) {
    if (!whole) continue;
    out.gone.push(...whole.highways.map(r => r.id));
    out.goneRamps.push(...whole.ramps.map(r => r.id));
    out.goneRoads.push(...whole.roads);
  }
  let ground = roads.filter(r => !out.goneRoads.includes(r)), high = overpasses.filter(r => !out.gone.includes(r.id) && !out.goneRamps.includes(r.id));
  for (const { id, whole, put } of entries) {
    if (!put) continue;
    const { shape, at, low } = put, angle = put.turn * Math.PI / 180, c = Math.cos(angle), n = Math.sin(angle), place = (u: number, v: number) => ({ x: at.x + u * c - v * n, z: at.z + u * n + v * c });
    const say = (text: string | null) => { out.problem ??= text; };
    const open = openEnds(high, ground);
    let [top, under] = roadsOf(put, sizes), pieces = piecesFor(shape, low, top, under);
    const ends = () => ({ top: [place(-pieces.high[0], 0), place(pieces.high[1], 0)], under: [place(0, -pieces.low[0]), place(0, pieces.low[1])] });
    const out0 = { top: [{ x: -c, z: -n }, { x: c, z: n }], under: [{ x: n, z: -c }, { x: -n, z: c }] };
    /** The nearest highway for each end of one of its own, that this one can go on as. */
    const meet = (which: 'top' | 'under', road: Road, fits: (row: OverpassRow) => boolean) => ends()[which].map((e, i) => open.flatMap(o => {
      const line = fits(o.row) ? between(o.at, o.way, e, out0[which][i], Math.max(BEND, road.width)) : null;
      return line ? [{ open: o, line, far: gap(o.at, e) }] : [];
    }).sort((a, b) => a.far - b.far)[0] ?? null);
    /** It is as high and as wide as the nearest one it goes on from. That can make it longer, so it is asked again whether it still does. */
    const like = (which: 'top' | 'under') => {
      const now = { top, under, pieces };
      let best: (typeof now & { far: number }) | null = null;
      for (const row of new Set(open.filter(o => ends()[which].some(e => gap(o.at, e) < 2 * NEAR)).map(o => o.row))) {
        const as: Road = { y: row.height, width: row.width }, low2 = which === 'under' ? as : now.under, top2 = which === 'top' ? as : { ...now.top, y: Math.max(now.top.y, as.y + OVER) };
        if (top2.y < (low === 'highway' ? low2.y + OVER : LOWEST) - .01) continue;
        pieces = piecesFor(shape, low, top2, low2);
        const far = Math.min(...meet(which, as, r => r === row).map(f => f?.far ?? Infinity));
        if (!pieces.problem && far < (best?.far ?? Infinity)) best = { top: top2, under: low2, pieces, far };
      }
      ({ top, under, pieces } = best ?? now);
    };
    if (low === 'highway') like('under');
    like('top');
    say(pieces.problem);
    const same = (road: Road) => (row: OverpassRow) => Math.abs(row.height - road.y) < .01 && row.width === road.width;
    const joins: string[] = [], [a, b] = ends().under, bits: ShapeRoad[] = [];
    if (low === 'street') {
      const lane: ShapeRoad = { x1: cents(a.x), z1: cents(a.z), x2: cents(b.x), z2: cents(b.z), width: under.width, joined: 1 }, long = gap(a, b);
      // What runs along its street makes way for it, with room for a bend between the two.
      const own = straight(place(0, pieces.past ? -pieces.past - ROOM : isEnd(shape) ? stops(top) : -pieces.low[0] - ROOM), place(0, pieces.low[1] + ROOM));
      const along = (r: ShapeRoad) => Math.abs((r.x2 - r.x1) * (b.z - a.z) - (r.z2 - r.z1) * (b.x - a.x)) < .5 * long * Math.hypot(r.x2 - r.x1, r.z2 - r.z1);
      const cut = ground.filter(r => along(r) && pointToSegmentDist((r.x1 + r.x2) / 2, (r.z1 + r.z2) / 2, a.x, a.z, b.x, b.z) < Math.hypot(r.x2 - r.x1, r.z2 - r.z1) / 2 + 12).flatMap(road => { const parts = cutRoad(road, own); return parts.length === 1 && parts[0] === road ? [] : [{ road, parts }]; });
      const goes = cut.map(k => k.road);
      out.cut += cut.length;
      out.goneRoads.push(...goes.filter(r => roads.includes(r)));
      out.roads = [...out.roads.filter(r => !goes.includes(r)), ...cut.flatMap(k => k.parts)];
      ground = [...ground.filter(r => !goes.includes(r)), ...cut.flatMap(k => k.parts)];
      bits.push(lane);
      const others = streetEnds(ground, high);
      // The end at the highway, of a street that goes no farther, meets nothing.
      [a, b].forEach((e, i) => {
        if (!i && isEnd(shape)) return;
        const best = others.flatMap(o => { const line = between(e, out0.under[i], o.at, o.way, BEND); return line ? [{ o, line }] : []; }).sort((p, q) => gap(p.o.at, e) - gap(q.o.at, e))[0];
        if (!best) return;
        joins.push('A STREET');
        const spots = best.line.length > 2 ? raised(best.line, () => 0).filter((_, k, all) => k % 2 === 0 || k === all.length - 1) : best.line;
        spots.slice(1).forEach((q, k) => { const p = spots[k]; if (gap(p, q) > .05) bits.push({ x1: cents(p.x), z1: cents(p.z), x2: cents(q.x), z2: cents(q.z), width: best.o.road.width ?? STREET_WIDTH, joined: 1 }); });
      });
      if (bits.some(r => inWater(water, { x: r.x1, z: r.z1 }, { x: r.x2, z: r.z2 }, r.width ?? STREET_WIDTH))) say('ITS STREET WOULD BE IN THE WATER. PUT IT SOMEWHERE ELSE, OR TURN IT.');
      out.roads.push(...bits);
      ground = [...ground, ...bits];
    }
    const roadsHere: (readonly ['top' | 'under', Road])[] = low === 'highway' ? [['top', top], ['under', under]] : [['top', top]], decks: { path: Station[]; width: number }[] = [];
    const mark = { x: cents(at.x), z: cents(at.z), turn: put.turn, low, roads: [...bits, ...(pieces.past ? [{ x1: a.x, z1: a.z, x2: place(0, -pieces.past).x, z2: place(0, -pieces.past).z }] : [])].map((r): [number, number, number, number] => [cents(r.x1), cents(r.z1), cents(r.x2), cents(r.z2)]) };
    const own: Row[] = [];
    roadsHere.forEach(([which, road], k) => {
      const [from, to] = ends()[which], [first, last] = meet(which, road, same(road)), two = last && last.open.row !== first?.open.row ? last : null;
      const line = [...(first ? first.line.slice(0, -1) : []), ...straight(from, to), ...(two ? [...two.line].reverse().slice(1) : [])], part = rowOf(line, road, sizes.ramp), met: [OpenEnd | null, OpenEnd | null] = [first?.open ?? null, two?.open ?? null];
      const olds = met.flatMap(e => e?.row ?? []);
      let row: Row;
      if (olds.length) {
        const one = asOne(part, met);
        say(one.problem);
        row = { ...one.row, height: olds[0].height, width: olds[0].width };
        out.gone.push(...olds.map(r => r.id).filter(old => old > 0));
        out.rows = out.rows.filter(r => !olds.some(old => old.id === r.id));
        high = high.filter(r => !olds.includes(r));
        joins.push(...olds.map(() => 'A HIGHWAY'));
      } else {
        const points: OverpassPoint[] = [...part.points];
        points[0] = { ...points[0], piece: mark };
        row = { ...part, points, id: whole?.highways[k]?.id ?? rowIdOf(id, k) };
      }
      own.push(row);
      decks.push({ path: raisedPath(row), width: row.width });
    });
    if (high.some(row => { const path = raisedPath(row); return path.length > 1 && decks.some(d => clash(d, { path, width: row.width || 4 }, true)); })) say('NO ROOM HERE: ITS HIGHWAY WOULD RUN INTO ANOTHER RAISED ROAD. PUT IT SOMEWHERE ELSE, OR TURN IT.');
    out.rows.push(...own);
    high = [...high, ...own];
    // Of a highway that goes on only the new part can be in the way of anything.
    const reach = Math.max(...pieces.high, ...pieces.low) + NEAR + 5, course = decks.map(d => ({ ...d, path: d.path.filter(p => gap(p, at) < reach) }));
    for (const hit of inTheWayOf(buildings, course, bits.map(r => ({ path: raised([{ x: r.x1, z: r.z1 }, { x: r.x2, z: r.z2 }], () => 0), width: r.width ?? STREET_WIDTH })))) hits.add(hit);
    const count = (what: string) => { const k = joins.filter(j => j === what).length; return k > 1 ? `${k} ${what.slice(2)}S` : k ? what : ''; };
    if (joins.length) out.says[id] = `JOINED TO ${[count('A HIGHWAY'), count('A STREET')].filter(Boolean).join(' AND ')} CLOSE BY.`;
  }
  return { ...out, gone: [...new Set(out.gone)], hits: [...hits], roadsNow: ground, overpassesNow: high };
}

/** What is drawn by hand together with the highways of these: all that is new, and which of those on the map are something else now or gone. */
export function withDrawn({ rows, gone }: Pick<Stamped, 'rows' | 'gone'>, lines: DrawnRoads | null): DrawnRoads {
  const drawn = lines ?? { rows: [], joined: [], gone: [], problem: null, says: null };
  return { ...drawn, rows: [...rows.filter(row => !drawn.gone.includes(row.id)), ...drawn.rows], gone: [...new Set([...gone, ...drawn.gone])].filter(id => id > 0) };
}
