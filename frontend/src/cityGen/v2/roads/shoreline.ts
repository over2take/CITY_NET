import type { RoadSegment } from '../../types';
import type { Polygon } from '../../water';
import { distance, type Point } from './network';
import { outlineRoads } from './outline';
import { combine, smooth, type Loop, type Shape } from './regions';

/** Streets farther than this from the shore can't change the outline beside it. */
const REACH = 30;
/** Points that move the shore less than this are left out. */
const SLACK = .1;
/** A corner with a side this short is a step in the shore. */
const STEP = 6;
/** The most a curve turns from one point to the next. */
const TURN = Math.PI / 18;

const areaOf = (points: Point[]) => points.reduce((sum, p, i) => {
  const q = points[(i + 1) % points.length];
  return sum + p.x * q.z - q.x * p.z;
}, 0) / 2;
/** From a toward b, by a distance. */
const toward = (a: Point, b: Point, by: number) => {
  const t = by / distance(a, b);
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
};
/** Each corner of the shore, with the corners before and after it. A bend above zero is to
 * the left, where the water is. Corners on an open edge, off the map, have to stay. */
function corners({ points, open }: Loop) {
  return points.map((p, i) => {
    const n = points.length, a = points[(i + n - 1) % n], b = points[(i + 1) % n];
    const ux = p.x - a.x, uz = p.z - a.z, vx = b.x - p.x, vz = b.z - p.z;
    return { a, p, b, back: Math.hypot(ux, uz), ahead: Math.hypot(vx, vz), open: open[i],
      stays: open[i] || open[(i + n - 1) % n], bend: Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz) };
  });
}

/** The streets that run near an edge of the water. */
function beside(roads: RoadSegment[], points: Point[]) {
  const near = (a: number, b: number, c: number, d: number) =>
    Math.min(a, b) <= Math.max(c, d) + REACH && Math.min(c, d) <= Math.max(a, b) + REACH;
  return roads.filter(r => points.some((p, i) => {
    const q = points[(i + 1) % points.length];
    return near(r.x1, r.x2, p.x, q.x) && near(r.z1, r.z2, p.z, q.z);
  }));
}

/** Land all along the inside of the shore. It gives a curve room to cut a corner of the
 * land without the water going past where it was. The notch it leaves at such a corner is
 * a step like any other, for a slope to fill. */
function strip(shore: Loop, depth: number): Shape[] {
  return corners(shore).flatMap(({ p, b, ahead, stays, open }, i, all) => {
    if (open) return [];
    // Run on past the edge of the map, where the strip may meet it at a slant.
    const from = stays ? toward(p, b, -3 * depth) : p, to = all[(i + 1) % all.length].stays ? toward(b, p, -3 * depth) : b;
    const n = { x: -(b.z - p.z) / ahead * depth, z: (b.x - p.x) / ahead * depth };
    return [{ cut: true, points: [from, to, { x: to.x + n.x, z: to.z + n.z }, { x: from.x + n.x, z: from.z + n.z }] }];
  });
}

/** Land that turns a step in the shore into a slope. At a corner of the land it's land already. */
function slopes(shore: Loop, radius: number): Shape[] {
  return corners(shore).flatMap(({ a, p, b, back, ahead, stays }) =>
    stays || Math.min(back, ahead) > STEP ? [] :
      [{ cut: true, points: [toward(p, a, Math.min(back, radius)), p, toward(p, b, Math.min(ahead, radius))] }]);
}

/** Curve every corner of the shore. Where that adds water, it adds no more than `give`.
 * `step` is the shortest piece worth having in a curve of more than two. */
export function curved(shore: Loop, radius: number, give: number, step = 0): Point[] {
  return corners(shore).flatMap(({ a, p, b, back, ahead, bend, stays }) => {
    if (stays) return [p];
    const run = Math.min(radius, back / 2, ahead / 2, bend < 0 ? 2 * give / Math.sin(-bend / 2) : Infinity);
    const from = toward(p, a, run), to = toward(p, b, run), fine = Math.ceil(Math.abs(bend) / TURN);
    // One piece alone would cut the corner by twice as much.
    const count = step ? Math.max(2, Math.min(fine, Math.floor(2 * run / step))) : Math.max(1, fine);
    return Array.from({ length: count + 1 }, (_, k) => {
      const t = k / count, s = 1 - t;
      return { x: s * s * from.x + 2 * s * t * p.x + t * t * to.x, z: s * s * from.z + 2 * s * t * p.z + t * t * to.z };
    });
    // Two curves that meet halfway share a point.
  }).filter((p, i, all) => distance(p, all[(i + 1) % all.length]) > .001);
}

/** Pull water back from streets that are already final, sidewalks included, and leave a
 * bank between them, or hardly any at a `landing`, where a bridge goes on over the water. The water never grows, so whatever stood clear of it still does. */
export function fitShore(water: Polygon[], roads: RoadSegment[], { sidewalk, bank, give, radius, puddle, edge, landings = [] }: {
  sidewalk: number; bank: number;
  /** Land added all along the shore, which the curves can take back. */
  give: number;
  /** How far from a corner its curve may start. */
  radius: number;
  /** Water smaller than this is filled in, unless it's all there is. */
  puddle: number;
  /** Whether a point is on the edge of the map, where the water runs on. */
  edge: (p: Point) => boolean;
  landings?: RoadSegment[];
}): Polygon[] {
  return water.flatMap(body => {
    const streets = beside(roads, body.points);
    const decks = beside(landings, body.points);
    if (!streets.length && !decks.length) return [body];
    const points = areaOf(body.points) < 0 ? [...body.points].reverse() : body.points;
    const whole: Loop = { points, open: points.map((p, i) => {
      // A bank can run from one side of the map to the other, so look at its middle.
      const q = points[(i + 1) % points.length];
      return edge({ x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 });
    }) };
    const outline = (parts: RoadSegment[], by: number) => outlineRoads(parts, { sidewalk: by }).walks.map(({ points }) => ({ points, cut: true }));
    const land = [...outline(streets, sidewalk + bank + give), ...outline(decks, sidewalk + give / 2)];
    const without = (shore: Loop[], cuts: Shape[]) => combine([...shore, ...cuts]).flatMap(loop => smooth(loop, SLACK) ?? []);
    let shore = without([whole], [...strip(whole, give), ...land]);
    // A slope can end in another step.
    for (let i = 0; i < 3; i++) shore = without(shore, shore.flatMap(loop => slopes(loop, radius)));
    const parts = shore.map(loop => curved(loop, radius, give / 2)).map(points => ({ points, area: areaOf(points) }));
    const most = Math.max(...parts.map(p => p.area));
    return parts.filter(p => p.area >= puddle || p.area === most).map(({ points }) => ({ points }));
  });
}
