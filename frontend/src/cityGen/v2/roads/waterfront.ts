import type { RoadSegment } from '../../types';
import { pointInPolygon, type Polygon } from '../../water';
import { distance, gap, segment, withoutStreets, type Point } from './network';
import { combine } from './regions';
import { curved } from './shoreline';

/** Water smaller than this is only a slip of the hand where a line crosses itself. */
const SPECK = 4;

const cross = (o: Point, p: Point, q: Point) => (p.x - o.x) * (q.z - o.z) - (p.z - o.z) * (q.x - o.x);
const areaOf = (points: Point[]) => points.reduce((sum, p, i) => sum + cross({ x: 0, z: 0 }, p, points[(i + 1) % points.length]), 0) / 2;

/** A line drawn by hand can cross itself. Keep every part it goes around, whichever way, and
 * leave out the land inside a ring drawn in one go. */
export const wound = ({ points }: Polygon) => [points, [...points].reverse()]
  .flatMap(way => combine([{ points: way }])).map(loop => loop.points);

/** Where the lines a-b and d-c meet, past b and past c. */
function meeting(a: Point, b: Point, c: Point, d: Point): Point | undefined {
  const ux = b.x - a.x, uz = b.z - a.z, vx = c.x - d.x, vz = c.z - d.z, turn = ux * vz - uz * vx;
  if (!turn) return;
  const t = ((c.x - b.x) * vz - (c.z - b.z) * vx) / turn, s = ((c.x - b.x) * uz - (c.z - b.z) * ux) / turn;
  return t >= 0 && s >= 0 ? { x: b.x + t * ux, z: b.z + t * uz } : undefined;
}

/** `off` is how far the edge that leaves this point is from the line it stands for. */
type Bend = Point & { off: number };

/** The least change that takes a point out where i is and only adds water: how far off that
 * is, and the point that comes instead when it's the end of a short bank. */
function change(line: Bend[], i: number, { neck, edge }: CalmRules): { off: number; instead?: Bend } | undefined {
  const n = line.length, a = line[(i + n - 1) % n], b = line[i], c = line[(i + 1) % n], d = line[(i + 2) % n];
  if (edge?.(b)) return;
  const poke = -cross(a, b, c), wide = distance(a, c);
  // Land that pokes in goes under. The end of a tongue of land is short, and its sides run back the way they came.
  const tongue = distance(b, c) < neck && cross(b, c, d) < 0 &&
    (b.x - a.x) * (d.x - c.x) + (b.z - a.z) * (d.z - c.z) < -.8 * distance(a, b) * distance(c, d);
  if (poke >= 0) return { off: Math.max(a.off, b.off) + (wide < neck || tongue ? 0 : poke / wide) };
  // The banks on both sides of a short one run on until they meet.
  const p = cross(b, c, d) > 0 && !edge?.(c) && meeting(a, b, c, d);
  if (!p) return;
  const off = b.off + cross(b, p, c) / distance(b, c);
  return { off, instead: { ...p, off: Math.max(off, c.off) } };
}

interface CalmRules {
  slack: number;
  neck: number;
  /** Whether a point is on the edge of the map, where water runs on. It stays put. */
  edge?: (p: Point) => boolean;
}

/** Take points out of an outline that has its area on the left, one at a time, so it only
 * ever grows. It grows by no more than `slack`, or over land narrower than `neck`. Straight
 * banks and true corners stay. */
function ease(outline: Point[], rules: CalmRules): Point[] {
  const line: Bend[] = outline.map(p => ({ ...p, off: 0 })), changes = line.map((_, i) => change(line, i, rules));
  while (line.length > 3) {
    const n = line.length;
    let i = -1, best = { off: rules.slack } as { off: number; instead?: Bend };
    changes.forEach((c, k) => { if (c && c.off < best.off) [i, best] = [k, c]; });
    if (i < 0) break;
    const before = line[(i + n - 1) % n], gone = best.instead ? (i + 1) % n : i;
    before.off = Math.max(before.off, best.off);
    if (best.instead) line[i] = best.instead;
    line.splice(gone, 1);
    changes.splice(gone, 1);
    // Only the points beside it are changed by that.
    for (let k = gone + n - 5; k <= gone + n + 1; k++) changes[k % (n - 1)] = change(line, k % (n - 1), rules);
  }
  return line.map(({ x, z }) => ({ x, z }));
}

/** One outline around everything that touches, with the water on its left. An island is an
 * outline of its own, unless it's smaller than `island`. Specks are left out. */
export const joinShores = (shores: Point[][], island = SPECK): Point[][] =>
  combine(shores.map(points => ({ points }))).map(loop => loop.points)
    .filter(loop => areaOf(loop) > SPECK || areaOf(loop) < -island);

const calm = (shores: Point[][], { island, ...rules }: CalmRules & { island: number }): Point[][] =>
  joinShores(joinShores(shores, island).map(loop => ease(loop, rules)), island);

/** Outlines that hold all of the water, without its small waves or the shakes of the hand
 * that drew it. A road along one runs straight for longer. */
export const calmShores = (water: Polygon[], rules: CalmRules & { island: number }): Point[][] => calm(water.flatMap(wound), rules);

/** All that lies outside an area drawn by hand, as far as a frame around it. To a street it's
 * no different from water. Nothing when the area is too small for a city of its own. */
export function outsideOf(area: Polygon, frame: Point[], rules: CalmRules & { island: number }): Point[][] {
  const shores = calm([frame, ...wound(area).map(loop => [...loop].reverse())], rules);
  return shores.length > 1 ? shores : [];
}

/** Water that ends at the line of an area drawn by hand: what lies outside is taken off, and a part
 * left inside that is smaller than `puddle` goes too. */
export const endAt = (outside: Point[][], water: Polygon[], puddle: number): Polygon[] => !outside.length ? water :
  waterWithin(combine([...water, ...outside.map(points => ({ points, cut: true }))]).map(loop => loop.points).filter(loop => areaOf(loop) > puddle || areaOf(loop) < -SPECK));

/** Several outlines as one path, joined by cuts with no width. */
const onePath = ([first, ...rest]: Point[][]): Polygon =>
  ({ points: rest.length ? [...first, first[0], ...rest.flatMap(loop => [...loop, loop[0], first[0]])] : first ?? [] });

/** The land those outlines leave open. */
export const landWithin = (shores: Point[][]) => onePath(shores.filter(loop => areaOf(loop) < 0));

/** Everything a line drawn by hand goes around, also where it crosses itself. */
export const areaAround = (points: Point[]) => onePath(joinShores(wound({ points })));

/** The water inside those outlines. An island is joined to the bank by a cut with no width. */
export function waterWithin(shores: Point[][]): Polygon[] {
  const bodies = shores.filter(loop => areaOf(loop) > 0).map(points => ({ points }));
  for (const isle of shores.filter(loop => areaOf(loop) < 0)) {
    const body = bodies.find(b => pointInPolygon(b, isle[0].x, isle[0].z));
    if (!body) continue;
    let at = 0, to = 0, least = Infinity;
    body.points.forEach((p, i) => isle.forEach((q, k) => {
      if (distance(p, q) < least) [at, to, least] = [i, k, distance(p, q)];
    }));
    body.points = [...body.points.slice(0, at + 1), ...isle.slice(to), ...isle.slice(0, to + 1), ...body.points.slice(at)];
  }
  return bodies;
}

/** A road along each outline, on the land side, with its bends rounded. A bend can bring it
 * closer to the water than `offset`, by no more than `give`. A pond smaller than `least`
 * gets none and sits in its block. */
export function waterfront(shores: Point[][], { radius, give, step, offset, width, least }: {
  radius: number; give: number; step: number; offset: number; width: number; least: number;
}): RoadSegment[] {
  return shores.filter(shore => Math.abs(areaOf(shore)) >= least).flatMap(shore => {
    // `curved` limits what it takes from the area on the right. Here that's the water.
    const line = curved({ points: [...shore].reverse(), open: shore.map(() => false) }, radius, give, step), n = line.length;
    const road = line.map((p, i) => {
      const a = line[(i + n - 1) % n], b = line[(i + 1) % n], back = distance(a, p), ahead = distance(p, b);
      const x = (a.z - p.z) / back + (p.z - b.z) / ahead, z = (p.x - a.x) / back + (b.x - p.x) / ahead, size = Math.hypot(x, z);
      const out = offset / size * Math.min(1.4, 2 / size);
      return { x: p.x + x * out, z: p.z + z * out };
    });
    return line.flatMap((p, i) => {
      const q = line[(i + 1) % n], a = road[i], b = road[(i + 1) % n];
      // In a corner too tight for it the road would run backward.
      return (b.x - a.x) * (q.x - p.x) + (b.z - a.z) * (q.z - p.z) > 0 ? [segment(a, b, width)] : [];
    });
  });
}

/** Drawn water can't give way to a street, so take off every stretch that would have its
 * sidewalk over a bank. */
export function clearBanks(roads: RoadSegment[], water: Polygon[], sidewalk: number): RoadSegment[] {
  const banks = water.flatMap(({ points }) => points.map((p, i) => segment(p, points[(i + 1) % points.length], 0)));
  return roads.flatMap(road => {
    const a = { x: road.x1, z: road.z1 }, b = { x: road.x2, z: road.z2 }, reach = (road.width ?? 4) / 2 + sidewalk;
    const at = (t: number) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    const close = banks.filter(bank => gap(a, bank) < reach + distance(a, b)).flatMap(bank => {
      const over = (t: number) => gap(at(t), bank) < reach;
      // Along a straight street the distance to a straight bank only falls, then rises.
      let lo = 0, hi = 1;
      for (let i = 0; i < 40; i++) {
        const l = lo + (hi - lo) / 3, r = hi - (hi - lo) / 3;
        if (gap(at(l), bank) < gap(at(r), bank)) hi = r; else lo = l;
      }
      const nearest = (lo + hi) / 2;
      if (!over(nearest)) return [];
      const edge = (from: number) => {
        let out = from, inside = nearest;
        for (let i = 0; i < 30; i++) {
          const mid = (out + inside) / 2;
          if (over(mid)) inside = mid; else out = mid;
        }
        return out;
      };
      return [segment(at(edge(0)), at(edge(1)), 0)];
    });
    return close.length ? withoutStreets([road], close) : [road];
  });
}
