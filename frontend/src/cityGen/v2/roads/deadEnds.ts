import { distance, gap, overlaps, segment, streetGraph, withoutStreets, type Point } from './network';
import type { RoadSegment } from '../../types';
import { segmentCrossing, submergedSpans, type Polygon } from '../../water';

type Graph = ReturnType<typeof streetGraph>;
type Edge = Graph['edges'][number];
type Node = Edge['a'];

interface EndRules {
  sidewalk: number;
  minSpacing: number;
  /** The farthest street a dead end is carried on to. */
  reach: number;
  reserved: RoadSegment[];
  water: Polygon[];
  /** Whether a street, sidewalks included, stays off the banks that can't give way to it. */
  offBanks?: (part: RoadSegment) => boolean;
  /** Whether a new street, sidewalks included, is clear of water and ramps. */
  clear: (part: RoadSegment) => boolean;
  /** Whether a building that was already on the map stands in its way. */
  blocked: (part: RoadSegment) => boolean;
  /** Whether an end meets a road that was already on the map. */
  met: (p: Point) => boolean;
}

/** One way a dead end could go on. */
interface Way {
  start: Point;
  node: Point;
  /** The two sidewalks meet already. */
  touching: boolean;
  cost: number;
}

/** How far apart the places are where a street may turn off or arrive. */
const STEP = 4;
/** How far before its end a street may turn off. */
const EARLY = 24;
const SQUARE = Math.PI / 2;

const width = (e: Edge) => e.road.width ?? 4;
const piece = (e: Edge) => segment(e.a, e.b, width(e));
const far = (p: Node, e: Edge) => (e.a === p ? e.b : e.a);
const heading = (a: Point, b: Point) => {
  const size = distance(a, b);
  return { x: (b.x - a.x) / size, z: (b.z - a.z) / size };
};
const dot = (a: Point, b: Point) => a.x * b.x + a.z * b.z;
const along = (p: Point, u: Point, run: number) => ({ x: p.x + u.x * run, z: p.z + u.z * run });

/** Take streets off the water. At a river's mouth the edge of the map is the water's own
 * edge, so a street that crosses it there looks dry to every other check. */
export function dryStreets(roads: RoadSegment[], water: Polygon[]) {
  const banks = water.flatMap(({ points }) => points.map((p, i) => [p, points[(i + 1) % points.length]]));
  return roads.flatMap(road => {
    const a = { x: road.x1, z: road.z1 }, b = { x: road.x2, z: road.z2 }, size = distance(a, b), u = heading(a, b);
    const run = (p: Point) => dot(u, { x: p.x - a.x, z: p.z - a.z });
    const wet = submergedSpans(water, road).map(({ t0, t1 }) => [t0 * size, t1 * size]);
    for (const bank of banks) {
      if (bank.some(p => distance(p, along(a, u, run(p))) > .01)) continue;
      const [lo, hi] = bank.map(p => Math.max(0, Math.min(size, run(p)))).sort((p, q) => p - q);
      if (hi - lo > .01) wet.push([lo, hi]);
    }
    return withoutStreets([road], wet.map(([lo, hi]) => segment(along(a, u, lo), along(a, u, hi), 0)));
  });
}

/** Take whole pieces out of the network. By place, a street a hair away would stay. */
const without = (roads: RoadSegment[], graph: Graph, cut: Edge[]) => !cut.length ? roads : roads.flatMap(road => {
  const run = graph.runs.get(road);
  return run?.some(e => cut.includes(e)) ? run.filter(e => !cut.includes(e)).map(piece) : road;
});

/** The pieces of street that lie on the end of another. The end counts as a corner where
 * two streets meet, but on the map it is a dead end. */
function onTop(p: Node, graph: Graph, links: RoadSegment[]) {
  const arms = p.arms.map(id => graph.edges[id]), size = (e: Edge) => distance(e.a, e.b);
  const [longest, ...others] = arms.sort((e, f) => size(f) - size(e) || width(f) - width(e));
  return !arms.some(e => links.includes(e.road)) && others.every(e => size(e) > 1 && dot(heading(p, far(p, e)), heading(p, far(p, longest))) > .9 &&
    gap(far(p, e), piece(longest)) < (width(e) + width(longest)) / 2) ? others : [];
}

/** Every way a dead end could go on, best first: short, straight ahead, and at no sharper
 * a corner with the street it meets than 60 degrees. */
function ways(p: Node, graph: Graph, links: RoadSegment[], { reach, minSpacing, sidewalk }: EndRules) {
  const own = graph.edges[p.arms[0]], from = far(p, own), u = heading(from, p);
  const early = Math.min(EARLY, distance(p, from) - minSpacing / 2);
  const found: Way[] = [];
  for (const edge of graph.edges) {
    const { a, b } = edge;
    if (edge === own || links.includes(edge.road) || gap(p, piece(edge)) > reach) continue;
    const span = distance(a, b), v = heading(a, b), across = u.x * v.z - u.z * v.x;
    // Both ends, straight ahead, and all along it.
    const spots = [0, span, ((a.x - p.x) * u.z - (a.z - p.z) * u.x) / across];
    for (let spot = STEP; spot < span; spot += STEP) spots.push(spot);
    for (const spot of spots) {
      if (!(spot >= 0 && spot <= span)) continue;
      const end = spot < .001 ? a : spot > span - .001 ? b : undefined, node = end ?? along(a, v, spot);
      for (let back = 0; back === 0 || back <= early; back += STEP) {
        const start = along(p, u, -back), run = distance(start, node);
        if (run > reach) continue;
        const touching = !back && run < (width(own) + width(edge)) / 2 + 2 * sidewalk + 1;
        // Too close to a junction for one of its own. Another dead end is no junction.
        if (!end && !touching && [a, b].some(q => q.arms.length > 1 && distance(q, node) < minSpacing)) continue;
        const w = heading(start, node), turn = Math.acos(Math.min(1, dot(u, w)));
        if (turn > SQUARE + .1) continue;
        // How sharp the corner is with the street it meets. Two dead ends make a bend, so not back on itself.
        const sharp = end ? Math.max(...end.arms.map(id => -dot(w, heading(end, far(end, graph.edges[id]))))) : Math.abs(dot(w, v));
        if (sharp > (end?.arms.length === 1 ? .1 : .8)) continue;
        found.push({ start, node, touching, cost: back + run * (1 + turn) * (1 + Math.max(0, sharp - .5)) });
      }
    }
  }
  return found.sort((p, q) => p.cost - q.cost);
}

/** Every street leads somewhere. A dead end goes on to the street that makes the most
 * sense, and is cut back to its last junction only if there is no way to reach one. */
export function joinEnds(roads: RoadSegment[], links: RoadSegment[], rules: EndRules) {
  const { sidewalk, minSpacing, water, clear, blocked, met, offBanks = () => true } = rules;
  const reserved = rules.reserved.filter(r => !links.includes(r));
  const gone: RoadSegment[] = [], added: RoadSegment[] = [];
  const fits = (graph: Graph, own: Edge, { start, node, touching }: Way) => {
    const part = segment(start, node, width(own));
    // Two sidewalks that meet already only have to stay dry, and off the lead onto a bridge. A generated bank gives way to them.
    if (touching) return offBanks(part) && dryStreets([part], water)[0] === part && links.every(r => gap(node, r) < .001 || !overlaps(part, r, 0));
    // The room right at both ends belongs to the junctions there, with every bend beside them.
    const u = heading(start, node), room = Math.min(minSpacing / 2, distance(start, node) / 3);
    const open = segment(along(start, u, room), along(node, u, -room), width(own));
    return clear(part) && !blocked(part) && graph.edges.every(e =>
      e === own || gap(node, piece(e)) < .001 || !overlaps(open, piece(e), sidewalk));
  };
  /** The best way on for a dead end, with a street of this size behind it. */
  const wayOn = (graph: Graph, p: Node, size: number) => ways(p, graph, links, rules)
    .find(w => (w.touching || size >= minSpacing) && fits(graph, graph.edges[p.arms[0]], w));
  // An end gets a second turn if its join is gone again later, and never a third, so this always finishes.
  const done: Point[] = [];
  let network = roads;
  for (;;) {
    const graph = streetGraph([...network, ...links], reserved);
    const nodes = [...new Set(graph.edges.flatMap(e => [e.a, e.b]))];
    const laps = nodes.map(p => ({ p, scraps: onTop(p, graph, links) })).filter(({ scraps }) => scraps.length);
    // Where the one below has no way on, and the piece on top leads to other streets, it ends there instead.
    const [turned] = laps.flatMap(({ p, scraps }) => {
      const own = p.arms.map(id => graph.edges[id]).find(e => !scraps.includes(e))!;
      const on = scraps.map(e => far(p, e)).find(q => q.arms.length > 1 && distance(q, far(p, own)) > minSpacing);
      const part = on && segment(far(p, own), on, width(own));
      if (!part || !offBanks(part) || blocked(part) || dryStreets([part], water)[0] !== part ||
        reserved.some(r => overlaps(part, r, sidewalk))) return [];
      const bare = streetGraph([...without(network, graph, scraps), ...links], reserved);
      const tip = bare.edges.flatMap(e => [e.a, e.b]).find(q => distance(p, q) < .001);
      return tip && wayOn(bare, tip, distance(far(p, own), p)) ? [] : [{ own, scraps, part }];
    });
    if (laps.length) {
      network = without(network, graph, turned ? [turned.own, ...turned.scraps] : laps.flatMap(l => l.scraps));
      if (turned) {
        network = [...network, turned.part];
        gone.push(piece(turned.own));
        added.push(turned.part);
      }
      continue;
    }
    const tips = nodes.filter(p => p.arms.length === 1 &&
      !links.includes(graph.edges[p.arms[0]].road) && !met(p) && done.filter(q => distance(p, q) < .001).length < 2);
    if (!tips.length) return { roads: network, gone, added };
    const found = tips.map(p => {
      // The way back to the last junction, or to the foot of a bridge.
      const tail: Edge[] = [];
      let at = p, next: Edge | undefined = graph.edges[p.arms[0]];
      while (next && !links.includes(next.road)) {
        const last: Edge = next, on = far(at, last);
        tail.push(last);
        at = on;
        next = on.arms.length === 2 ? graph.edges[on.arms.find(id => id !== last.id)!] : undefined;
      }
      const size = tail.reduce((sum, e) => sum + distance(e.a, e.b), 0);
      // What is left of a street past its last junction is no street of its own.
      const way = size < minSpacing / 2 ? undefined : wayOn(graph, p, size);
      return { p, tail, size, way, bridge: !!next };
    });
    const [best] = found.filter(f => f.way).sort((p, q) => p.way!.cost - q.way!.cost);
    const [stub] = found.filter(f => !f.way && (f.size < minSpacing || !best)).sort((p, q) => p.size - q.size);
    const { p, tail, way, bridge } = stub ?? best, early = way && distance(p, way.start) > .001;
    done.push(p);
    // A bridge always comes down on a street, even one that leads nowhere.
    const cut = way ? early ? [tail[0]] : [] : bridge ? [] : tail;
    network = without(network, graph, cut);
    if (!way) gone.push(...cut.map(piece));
    else {
      const own = width(tail[0]), part = segment(way.start, way.node, own);
      if (early) {
        network = [...network, segment(far(p, tail[0]), way.start, own)];
        gone.push(segment(way.start, p, own));
      }
      network = [...network, part];
      added.push(part);
    }
  }
}

/** The longest hop sideways that is only a hook at the end of a street. */
const HOOK = 10;

/** A street that runs beside another and then hops onto it merges with it at a slant
 * instead. One that turns to meet a street squarely stays as it is. */
export function mergeHooks(roads: RoadSegment[], links: RoadSegment[], rules: Pick<EndRules, 'sidewalk' | 'reserved' | 'water' | 'blocked' | 'offBanks'>) {
  const { sidewalk, water, blocked, offBanks = () => true } = rules, reserved = rules.reserved.filter(r => !links.includes(r));
  const graph = streetGraph([...roads, ...links], reserved);
  const cut: Edge[] = [], gone: RoadSegment[] = [], added: RoadSegment[] = [], kept: RoadSegment[] = [];
  for (const p of new Set(graph.edges.flatMap(e => [e.a, e.b]))) {
    if (p.arms.length !== 2) continue;
    const [hop, own] = p.arms.map(id => graph.edges[id]).sort((e, f) => distance(e.a, e.b) - distance(f.a, f.b));
    const node = far(p, hop), from = far(p, own), run = distance(p, node), u = heading(from, p);
    if (run > HOOK || node.arms.length < 3 || [hop, own].some(e => cut.includes(e) || links.includes(e.road))) continue;
    const beside = node.arms.some(id => id !== hop.id && Math.abs(dot(u, heading(node, far(node, graph.edges[id])))) > .77);
    const back = Math.min(2 * run + 2, distance(from, p) / 2);
    if (!beside || Math.abs(dot(u, heading(p, node))) > .5 || back < run) continue;
    const start = along(p, u, -back), part = segment(start, node, width(own));
    // The street it joins runs on beside it, bends and all, so close by it only may not cross one.
    const inTheWay = (e: Edge) => gap(node, piece(e)) < back ? !!segmentCrossing(part, piece(e)) : overlaps(part, piece(e), 0);
    if (blocked(part) || !offBanks(part) || dryStreets([part], water)[0] !== part || reserved.some(r => overlaps(part, r, sidewalk)) ||
      graph.edges.some(e => e !== own && ![e.a, e.b].includes(node) && inTheWay(e))) continue;
    cut.push(hop, own);
    gone.push(piece(hop), segment(start, p, width(own)));
    kept.push(segment(from, start, width(own)));
    added.push(part);
  }
  return { roads: [...without(roads, graph, cut), ...kept, ...added], gone, added };
}
