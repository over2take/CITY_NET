import { stageRng } from '../../rng';
import type { RoadSegment } from '../../types';
import { distance, ends, gap, segment, streetGraph, type Point } from './network';

/** A roundabout. The radius is to the middle of the road around it. */
export type Ring = Point & { radius: number; width: number };

interface Profile {
  /** The part of the junctions that could be one that become one. */
  share: number;
  /** A street this wide or wider counts, and three of them have to meet. */
  minRoad: number;
  /** The road around is as wide as the widest street that meets there, up to this. */
  maxWidth: number;
  /** The radius for each unit of that street's width, and its limits. */
  scale: number;
  minRadius: number;
  maxRadius: number;
  /** Two roundabouts stay this many radii apart. */
  spacing: number;
  sidewalk: number;
  /** Straight street between a roundabout and the next junction. */
  room: number;
  /** A street that passes overhead. */
  elevated?: RoadSegment;
  /** Whether nothing else stands within `reach` of the middle. */
  clear: (center: Point, reach: number) => boolean;
}

/** The road around may be this far off a true circle. */
const FLAT = .05;
/** A street points at the middle to within this, as a cosine. */
const HEAD_ON = Math.cos(Math.PI / 5);
/** Curb kept between two streets where they meet the ring, past both sidewalks. */
const CURB = 2;

type Graph = ReturnType<typeof streetGraph>;
const widthOf = (r: RoadSegment) => r.width ?? 4;
const between = (a: Point, b: Point, t: number) => ({ x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z) });

/** Where a line crosses the ring, as parts of its length. */
function crossings(a: Point, b: Point, { x, z, radius }: Ring): number[] {
  const dx = b.x - a.x, dz = b.z - a.z, size = dx * dx + dz * dz;
  const middle = ((x - a.x) * dx + (z - a.z) * dz) / size;
  const half = (radius ** 2 - (a.x + middle * dx - x) ** 2 - (a.z + middle * dz - z) ** 2) / size;
  return half <= 0 ? [] : [middle - Math.sqrt(half), middle + Math.sqrt(half)].filter(t => t > 0 && t < 1);
}

/** Whether every street near the ring leads straight into it, with room between them and
 * a stretch of street before the next junction. */
function fits(ring: Ring, { edges }: Graph, { sidewalk, room }: Profile): boolean {
  const inside = (p: Point) => distance(p, ring) <= ring.radius;
  /** How far out a street's middle has to be to leave the room. */
  const reach = (r: RoadSegment) => ring.radius + ring.width / 2 + 2 * sidewalk + room + widthOf(r) / 2;
  const near = edges.filter(e => gap(ring, segment(e.a, e.b, 0)) < reach(e.road));
  const known = new Set(near.filter(e => inside(e.a) && inside(e.b)));
  const arms: { angle: number; half: number }[] = [];
  for (const edge of near) {
    if (inside(edge.a) === inside(edge.b)) continue;
    const [tip, far] = inside(edge.a) ? [edge.a, edge.b] : [edge.b, edge.a];
    const p = between(tip, far, crossings(tip, far, ring)[0] ?? 0), out = distance(p, far);
    if ((far.x - p.x) * (p.x - ring.x) + (far.z - p.z) * (p.z - ring.z) < HEAD_ON * out * ring.radius) return false;
    arms.push({ angle: Math.atan2(p.z - ring.z, p.x - ring.x), half: widthOf(edge.road) / 2 });
    // On through any bends, to the next junction.
    known.add(edge);
    for (let at = far, last = edge; distance(at, ring) < reach(edge.road);) {
      const [next, ...more] = at.arms.map(id => edges[id]).filter(e => e !== last);
      if (!next || more.length || known.has(next)) return false;
      known.add(next);
      last = next;
      at = next.a === at ? next.b : next.a;
    }
  }
  arms.sort((a, b) => a.angle - b.angle);
  return arms.length > 2 && near.every(e => known.has(e)) && arms.every(({ angle, half }, i) => {
    const next = arms[(i + 1) % arms.length], turn = (next.angle - angle + 2 * Math.PI) % (2 * Math.PI);
    return turn * ring.radius >= half + next.half + 2 * sidewalk + CURB;
  });
}

/** Roundabouts for streets that are final. The same streets always get the same ones. */
export function planRoundabouts(roads: RoadSegment[], profile: Profile): Ring[] {
  const { share, minRoad, maxWidth, scale, minRadius, maxRadius, spacing, sidewalk, elevated, clear } = profile;
  if (share <= 0) return [];
  const graph = streetGraph(roads, elevated ? [elevated] : []);
  // Where wide streets meet, and halfway between two such places that are too close together for one each.
  const wide = new Map([...new Set(graph.edges.flatMap(({ a, b }) => [a, b]))].flatMap(p => {
    const widths = p.arms.map(id => widthOf(graph.edges[id].road)).filter(w => w >= minRoad);
    return widths.length < 3 ? [] : [[p, Math.max(...widths)] as const];
  }));
  const pairs = graph.edges.flatMap(({ a, b }) => {
    const u = wide.get(a), v = wide.get(b);
    return u && v && distance(a, b) < 2 * maxRadius ? [[between(a, b, .5), Math.max(u, v)] as const] : [];
  });
  const found = [...wide, ...pairs].flatMap(([{ x, z }, width]) => {
    // Streets that meet at a sharp angle need a larger one.
    const ring = [1, 1.2, 1.4].map(more => ({ x, z, width: Math.min(maxWidth, width),
      radius: Math.min(maxRadius, Math.max(minRadius, width * scale * more)) }))
      .find(r => clear(r, r.radius + r.width / 2 + sidewalk) && fits(r, graph, profile));
    return ring ? [{ ring, roll: stageRng(Math.round(x * 8) * 65537 + Math.round(z * 8), 'roundabouts')() }] : [];
  });
  const placed: Ring[] = [], limit = Math.max(1, Math.round(found.length * share));
  for (const { ring } of found.sort((a, b) => a.roll - b.roll)) {
    if (placed.length < limit && placed.every(r => distance(r, ring) >= Math.max(r.radius, ring.radius) * spacing)) placed.push(ring);
  }
  return placed;
}

/** Straight pieces around a circle, with a joint at each stop. */
function around({ x, z, radius, width }: Ring, stops: number[], step: number): RoadSegment[] {
  const at = (angle: number) => ({ x: x + radius * Math.cos(angle), z: z + radius * Math.sin(angle) });
  const angles = [...new Set(stops)].sort((a, b) => a - b);
  return angles.flatMap((start, i) => {
    const sweep = (angles[i + 1] ?? angles[0] + 2 * Math.PI) - start, count = Math.ceil(sweep / step - 1e-6);
    return Array.from({ length: count }, (_, k) =>
      segment(at(start + sweep * k / count), at(start + sweep * (k + 1) / count), width));
  });
}

/** Stop the streets at each roundabout, and lay the road around it. Any other street is left as it is.
 * A `solid` one takes up all of its ground, with the island, so nothing else is built there. */
export function layRoundabouts(roads: RoadSegment[], rings: Ring[], solid = false): RoadSegment[] {
  if (!rings.length) return roads;
  let streets = roads;
  const laid = rings.flatMap(ring => {
    const stops: number[] = [];
    streets = streets.flatMap(road => {
      const [a, b] = ends(road), cuts = crossings(a, b, ring);
      if (!cuts.length) return distance(a, ring) < ring.radius && distance(b, ring) < ring.radius ? [] : road;
      const points = [a, ...cuts.map(t => between(a, b, t)), b];
      for (const p of points.slice(1, -1)) stops.push(Math.atan2(p.z - ring.z, p.x - ring.x));
      return points.slice(1).flatMap((q, i) => distance(between(points[i], q, .5), ring) < ring.radius ? []
        : { ...road, x1: points[i].x, z1: points[i].z, x2: q.x, z2: q.z });
    });
    const outer = ring.radius + ring.width / 2;
    return solid ? around({ ...ring, radius: outer / 2, width: outer }, [0], Math.PI / 8)
      : around(ring, stops, 2 * Math.acos(1 - FLAT / ring.radius));
  });
  return [...streets, ...laid];
}
