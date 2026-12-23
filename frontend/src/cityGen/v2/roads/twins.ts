import { distance, gap, segment, streetGraph, type Point } from './network';
import type { RoadSegment } from '../../types';

type Graph = ReturnType<typeof streetGraph>;
type Edge = Graph['edges'][number];
type Node = Edge['a'];

interface TwinRules {
  sidewalk: number;
  /** Streets wider than this are avenues. They always stay. */
  bankWidth: number;
  /** Land left between the sidewalks that is too small to use. */
  scrap: number;
  reserved: RoadSegment[];
  inside: (p: Point, margin: number) => boolean;
  blocked: (part: RoadSegment) => boolean;
}

const width = (e: Edge) => e.road.width ?? 4;
const length = (e: Edge) => distance(e.a, e.b);
const far = (p: Node, e: Edge) => (e.a === p ? e.b : e.a);
const nodes = ({ edges }: Graph) => new Set(edges.flatMap(e => [e.a, e.b]));
const total = (side: Edge[]) => side.reduce((sum, e) => sum + length(e), 0);
const widest = (side: Edge[]) => Math.max(...side.map(width));

/** The closest point of a street, and how far away it is. */
function foot(p: Point, { a, b }: Edge) {
  const x = b.x - a.x, z = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z)));
  const at = { x: a.x + x * t, z: a.z + z * t };
  return { at, away: distance(p, at) };
}

// Cities settle in six rounds or less. Never keep a page waiting for one that doesn't.
const ROUNDS = 30;
// A gap this thin between two sidewalks is no use to anybody.
const crack = 1;

/** The closest street whose sidewalk reaches this point's own. */
function neighbor(p: Node, graph: Graph, own: number, sidewalk: number, skip: (e: Edge, at: Point, away: number) => boolean) {
  let best: { at: Point; away: number; edge: Edge } | undefined;
  for (const edge of graph.edges) {
    if (edge.a === p || edge.b === p) continue;
    const reach = Math.min((own + width(edge)) / 2 + 2 * sidewalk + crack, best?.away ?? Infinity);
    if (p.x < Math.min(edge.a.x, edge.b.x) - reach || p.x > Math.max(edge.a.x, edge.b.x) + reach ||
      p.z < Math.min(edge.a.z, edge.b.z) - reach || p.z > Math.max(edge.a.z, edge.b.z) + reach) continue;
    const { at, away } = foot(p, edge);
    if (away < reach && !skip(edge, at, away)) best = { at, away, edge };
  }
  return best;
}

/** Carry a street that stops just short of another one on to meet it. It keeps
 * its own line, since other streets may end along it. */
export function meetEnds(roads: RoadSegment[], links: RoadSegment[], rules: TwinRules) {
  const { sidewalk, blocked } = rules;
  const reserved = rules.reserved.filter(r => !links.includes(r));
  const graph = streetGraph([...roads, ...links], reserved);
  const added: RoadSegment[] = [];
  for (const p of nodes(graph)) {
    if (p.arms.length !== 1) continue;
    const own = graph.edges[p.arms[0]], from = far(p, own), size = length(own);
    if (links.includes(own.road) || added.some(r => distance(p, { x: r.x2, z: r.z2 }) < .001)) continue;
    const x = (p.x - from.x) / size, z = (p.z - from.z) / size;
    const hit = neighbor(p, graph, width(own), sidewalk, (e, at, away) => links.includes(e.road) || e.a === from || e.b === from ||
      // A street beside it is a twin, not the one it was heading for.
      (away >= 1 && (at.x - p.x) * x + (at.z - p.z) * z < .7 * away));
    if (!hit) continue;
    const { a, b } = hit.edge;
    const run = ((a.x - p.x) * (b.z - a.z) - (a.z - p.z) * (b.x - a.x)) / (x * (b.z - a.z) - z * (b.x - a.x));
    const ahead = { x: p.x + x * run, z: p.z + z * run };
    const straight = Math.abs(run) < 2 * hit.away && gap(ahead, segment(a, b, 0)) < .001;
    const part = segment(p, straight ? ahead : hit.at, width(own));
    if (!blocked(part)) added.push(part);
  }
  return { roads: added.length ? [...roads, ...added] : roads, added };
}

/** Bends whose sidewalk runs into another street without meeting it, as short
 * streets across the gap. Going around by road has to be a real detour, or the
 * two are only on their way to the junction they already share. */
function touches(graph: Graph, links: RoadSegment[], { sidewalk, blocked }: TwinRules) {
  const found: RoadSegment[] = [];
  for (const p of nodes(graph)) {
    if (p.arms.some(id => links.includes(graph.edges[id].road))) continue;
    const own = Math.max(...p.arms.map(id => width(graph.edges[id])));
    const steps = new Map([[p, 0]]);
    const limit = 6 * (own / 2 + 4.5 + 2 * sidewalk);
    let walked = false;
    const walk = () => {
      if (walked) return;
      walked = true;
      for (const [q, d] of steps) for (const id of q.arms) {
        const next = far(q, graph.edges[id]), sum = d + length(graph.edges[id]);
        if (sum < limit && sum < (steps.get(next) ?? Infinity)) {
          steps.delete(next);
          steps.set(next, sum);
        }
      }
    };
    const hit = neighbor(p, graph, own, sidewalk, (e, at, away) => {
      if (links.includes(e.road)) return true;
      walk();
      return Math.min((steps.get(e.a) ?? Infinity) + distance(e.a, at),
        (steps.get(e.b) ?? Infinity) + distance(e.b, at)) < 6 * away;
    });
    if (!hit || hit.away < .001) continue;
    const part = segment(p, hit.at, Math.min(own, width(hit.edge)));
    if (!blocked(part)) found.push(part);
  }
  return found;
}

/** Every piece of land closed in by streets, walked with the land on one side.
 * A dead end inside it is walked out and back. */
function loops({ edges }: Graph) {
  const seen = new Set<string>();
  const found: { at: Node[]; along: Edge[]; area: number }[] = [];
  for (const first of edges) for (const start of [first.a, first.b]) {
    const at: Node[] = [], along: Edge[] = [];
    let edge = first, from = start, area = 0;
    for (;;) {
      const key = edge.id + (from === edge.a ? 'a' : 'b');
      if (seen.has(key)) break;
      seen.add(key);
      at.push(from);
      along.push(edge);
      const to = far(from, edge);
      area += (to.x * from.z - from.x * to.z) / 2;
      const back = Math.atan2(from.z - to.z, from.x - to.x);
      let turn = Infinity, next = edge;
      for (const id of to.arms) {
        if (id === edge.id) continue;
        const e = edges[id], p = far(to, e);
        const angle = (Math.atan2(p.z - to.z, p.x - to.x) - back + 4 * Math.PI) % (2 * Math.PI);
        if (angle < turn) [turn, next] = [angle, e];
      }
      edge = next;
      from = to;
    }
    if (at.length) found.push({ at, along, area });
  }
  return found;
}

/** One street where two do the same job. Two streets that close in a scrap of
 * land too small to use become one: the shorter, straighter way stays, as wide
 * as the wider of the two. Avenues and the way onto a bridge always stay, and
 * the edge of the map does if anything else can go. Taking one side of a loop
 * never cuts a street off. */
export function dropTwins(roads: RoadSegment[], links: RoadSegment[], rules: TwinRules) {
  const { sidewalk, bankWidth, scrap, inside } = rules;
  const reserved = rules.reserved.filter(r => !links.includes(r));
  const gone: RoadSegment[] = [], added: RoadSegment[] = [];
  const laid = new Set<RoadSegment>();
  let network = roads;
  for (let round = 1; ; round++) {
    const joints = touches(streetGraph([...network, ...links], reserved), links, rules);
    const graph = streetGraph([...network, ...links, ...joints], reserved);
    const joint = (e: Edge) => joints.includes(e.road);
    const planned = (e: Edge) => !joint(e) && !laid.has(e.road);
    // A landing keeps the street that leads onto the bridge and one across it.
    const holds = (p: Node, e: Edge) => p.arms.some(id => {
      if (!links.includes(graph.edges[id].road)) return false;
      const deck = far(p, graph.edges[id]), end = far(p, e);
      return p.arms.length < 4 || (deck.x - p.x) * (end.x - p.x) + (deck.z - p.z) * (end.z - p.z) <
        -.9 * distance(deck, p) * length(e);
    });
    const free = (e: Edge) => width(e) <= bankWidth && !holds(e.a, e) && !holds(e.b, e);
    const edge = (side: Edge[]) => side.some(({ a, b }) => !inside({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, 4)) ? 1 : 0;
    const small = loops(graph).map(l => ({ ...l,
      land: l.area - l.along.reduce((sum, e) => sum + length(e) * (width(e) / 2 + sidewalk), 0),
      // Anything smaller is one junction already, unless a street added here closed it.
      // Streets that close nothing in come out at zero, give or take the rounding.
    })).filter(l => l.area > 1 && l.land < scrap && (total(l.along) > 3 * (bankWidth + 2 * sidewalk) ||
      l.along.some(e => added.includes(e.road))));
    const touched = new Set<Node>();
    const cut = new Set<Edge>(), wide = new Map<Edge, number>(), keep = new Set<RoadSegment>();
    for (const { at, along } of small) {
      if (at.some(p => touched.has(p))) continue;
      const first = at.findIndex(p => p.arms.length > 2);
      if (first < 0) continue;
      const sides: Edge[][] = [];
      along.forEach((_, i) => {
        const k = (first + i) % along.length;
        if (at[k].arms.length > 2) sides.push([]);
        sides[sides.length - 1].push(along[k]);
      });
      if (sides.length < 2) continue;
      // Take a side with a street of the plan in it. Short streets alone could stand in
      // for each other forever. This way there is less of the plan every time around.
      const [drop] = sides.filter(side => side.every(free) && side.some(planned)).sort((p, q) =>
        edge(p) - edge(q) || (sides.length > 2 ? widest(p) - widest(q) : 0) || total(q) - total(p));
      if (!drop) continue;
      for (const p of at) touched.add(p);
      for (const e of drop) cut.add(e);
      for (const e of along) if (joint(e) && !drop.includes(e)) keep.add(e.road);
      if (sides.length > 2) continue;
      const [stay] = sides.filter(side => side !== drop);
      for (const e of stay) if (width(e) < widest(drop) &&
        !rules.blocked(segment(e.a, e.b, widest(drop)))) wide.set(e, widest(drop));
    }
    if (!cut.size || round === ROUNDS) return { roads: network, gone, added };
    network = network.flatMap(road => {
      const run = graph.runs.get(road);
      if (!run?.some(e => cut.has(e) || wide.has(e))) return road;
      const parts: RoadSegment[] = [];
      for (const e of run) {
        const part = segment(e.a, e.b, wide.get(e) ?? width(e));
        if (cut.has(e)) gone.push(part);
        else {
          if (wide.has(e)) added.push(part);
          parts.push(part);
          if (laid.has(road)) laid.add(part);
        }
      }
      return parts;
    });
    network.push(...keep);
    for (const road of keep) laid.add(road);
    added.push(...keep);
  }
}

/** The whole step: streets meet what they were heading for, then twins become
 * one. `gone` and `added` say what changed, for a plan that keeps more road
 * than it paves. */
export function oneStreet(roads: RoadSegment[], links: RoadSegment[], rules: TwinRules) {
  const met = meetEnds(roads, links, rules);
  const { roads: kept, gone, added } = dropTwins(met.roads, links, rules);
  return { roads: kept, gone, added: [...met.added, ...added] };
}

/** Take the pieces that went out of a plan whose streets may run on past them. */
export function withoutStreets(roads: RoadSegment[], gone: RoadSegment[]) {
  if (!gone.length) return roads;
  return roads.flatMap(road => {
    const a = { x: road.x1, z: road.z1 }, b = { x: road.x2, z: road.z2 }, size = distance(a, b);
    const at = (t: number) => ({ x: a.x + (b.x - a.x) * t / size, z: a.z + (b.z - a.z) * t / size });
    const holes = gone.filter(g => gap({ x: g.x1, z: g.z1 }, road) < .001 && gap({ x: g.x2, z: g.z2 }, road) < .001)
      .map(g => [distance(a, { x: g.x1, z: g.z1 }), distance(a, { x: g.x2, z: g.z2 })].sort((p, q) => p - q))
      .sort((p, q) => p[0] - q[0]);
    if (!holes.length) return road;
    const parts: RoadSegment[] = [];
    let from = 0;
    for (const [start, end] of [...holes, [size, size]]) {
      if (start - from > .001) parts.push({ ...road, ...segment(at(from), at(start), road.width!) });
      from = Math.max(from, end);
    }
    return parts;
  });
}
