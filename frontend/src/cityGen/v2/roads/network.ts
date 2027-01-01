import { pointToSegmentDist } from '../../../utils/overpassHelpers';
import { LOCAL_STREET_WIDTH, type RoadSegment } from '../../types';
import { segmentCrossing } from '../../water';

export type Point = { x: number; z: number };
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
export const ends = (r: RoadSegment) => [{ x: r.x1, z: r.z1 }, { x: r.x2, z: r.z2 }];
export const gap = (p: Point, r: RoadSegment) => pointToSegmentDist(p.x, p.z, r.x1, r.z1, r.x2, r.z2);

export const segment = (a: Point, b: Point, width: number) => ({ x1: a.x, z1: a.z, x2: b.x, z2: b.z, width });

export function overlaps(a: RoadSegment, b: RoadSegment, sidewalk: number) {
  const clearance = ((a.width ?? 4) + (b.width ?? 4)) / 2 + 2 * sidewalk;
  return !!segmentCrossing(a, b) || ends(a).some(p => gap(p, b) < clearance) ||
    ends(b).some(p => gap(p, a) < clearance);
}

const epsilon = .001;
type Node = Point & { arms: number[] };
type Edge = { id: number; road: RoadSegment; a: Node; b: Node };

/** IDs are local to one surface plan. Never serialize cuts, or let
 * render tessellation, input order or an elevated crossing define a turn. */
export function streetGraph(roads: RoadSegment[], reserved: RoadSegment[] = []) {
  const cells = new Map<string, Node[]>();
  const node = (p: Point): Node => {
    const x = Math.floor(p.x / epsilon), z = Math.floor(p.z / epsilon);
    for (let i = x - 1; i <= x + 1; i++) for (let j = z - 1; j <= z + 1; j++) {
      const found = cells.get(i + ',' + j)?.find(q => distance(p, q) < epsilon);
      if (found) return found;
    }
    const q = { x: p.x, z: p.z, arms: [] };
    const key = x + ',' + z;
    cells.set(key, [...cells.get(key) ?? [], q]);
    return q;
  };
  const cuts = new Map<RoadSegment, Set<Node>>();
  for (const road of roads) {
    if (reserved.includes(road)) continue;
    const points = new Set(ends(road).map(node));
    for (const [other, prior] of cuts) {
      if (Math.min(road.x1, road.x2) > Math.max(other.x1, other.x2) + epsilon ||
        Math.min(other.x1, other.x2) > Math.max(road.x1, road.x2) + epsilon ||
        Math.min(road.z1, road.z2) > Math.max(other.z1, other.z2) + epsilon ||
        Math.min(other.z1, other.z2) > Math.max(road.z1, road.z2) + epsilon) continue;
      const hit = segmentCrossing(road, other);
      if (hit) {
        const p = node(hit);
        points.add(p);
        prior.add(p);
      } else {
        // Collinear ends and T contacts rounded just short of a host.
        for (const p of ends(road)) if (gap(p, other) < epsilon) prior.add(node(p));
        for (const p of ends(other)) if (gap(p, road) < epsilon) points.add(node(p));
      }
    }
    cuts.set(road, points);
  }
  const edges: Edge[] = [];
  const runs = new Map<RoadSegment, Edge[]>();
  for (const [road, points] of cuts) {
    const [start] = ends(road);
    const sorted = [...points].sort((a, b) => distance(a, start) - distance(b, start));
    runs.set(road, sorted.slice(1).map((b, i) => {
      const a = sorted[i], id = edges.length;
      a.arms.push(id);
      b.arms.push(id);
      const edge = { a, b, id, road };
      edges.push(edge);
      return edge;
    }));
  }

  // Follow the same street through cuts, and either direction around
  // bends. Never walk down every side street of a connected city.
  function recent(road: RoadSegment, tip: Point, limit: number) {
    const seen = new Set<number>();
    const run = runs.get(road);
    const start = distance(tip, ends(road)[0]) < epsilon;
    let edge = start ? run?.[0] : run?.at(-1);
    let from = start ? edge?.a : edge?.b;
    while (edge && seen.size < limit && !seen.has(edge.id)) {
      seen.add(edge.id);
      const end: Node = from === edge.a ? edge.b : edge.a;
      const current: Edge = edge;
      const next = end.arms.find(id => id !== current.id &&
        (end.arms.length === 2 || edges[id].road === current.road));
      edge = next === undefined ? undefined : edges[next];
      from = end;
    }
    return (host: RoadSegment, point: Point) => runs.get(host)?.some(e =>
      seen.has(e.id) && gap(point, segment(e.a, e.b, 0)) < epsilon) ?? false;
  }
  return { edges, runs, recent };
}

/** Carry width through two-arm nodes only. Preserve the original road
 * record unless its width actually changes at a junction. */
export function continuousWidths(roads: RoadSegment[], reserved: RoadSegment[], mouths: Point[],
  maxLocalWidth: number, fits: (parts: RoadSegment[]) => boolean = () => true) {
  const { edges, runs } = streetGraph(roads, reserved);
  const seen = new Set<number>();
  const changes: { ids: number[]; width: number }[] = [];
  for (const edge of edges) {
    if (seen.has(edge.id)) continue;
    const chain = [edge];
    seen.add(edge.id);
    for (const { a, b } of chain) for (const p of [a, b]) {
      if (p.arms.length !== 2 || mouths.some(q => distance(p, q) < epsilon)) continue;
      for (const id of p.arms) if (!seen.has(id)) {
        seen.add(id);
        chain.push(edges[id]);
      }
    }
    // Fit the whole local turn to its narrowest standard section.
    // Keep the original wider reservation for lots. Arterials, banks
    // and alleys retain their own dedicated approach rules.
    if (chain.some(e => !e.road.width || e.road.width > maxLocalWidth || e.road.width < LOCAL_STREET_WIDTH)) continue;
    const width = Math.min(...chain.map(e => e.road.width!));
    const ids = chain.filter(e => e.road.width !== width).map(e => e.id);
    if (ids.length) changes.push({ ids, width });
  }
  if (!changes.length) return roads;
  const widths = new Map<number, number>();
  const apply = () => roads.flatMap(road => {
    const run = runs.get(road);
    if (!run?.some(e => widths.has(e.id))) return road;
    const parts: RoadSegment[] = [];
    const [first, end] = ends(road);
    let start = first;
    for (const [i, e] of run.entries()) {
      const width = widths.get(e.id) ?? road.width!;
      if (i + 1 < run.length && width === (widths.get(run[i + 1].id) ?? road.width)) continue;
      const stop = i + 1 === run.length ? end : e.b;
      parts.push(segment(start, stop, width));
      start = stop;
    }
    return parts;
  });
  for (const { ids, width } of changes) for (const id of ids) widths.set(id, width);
  const batch = apply();
  if (fits(batch)) return batch;
  // A single tight intersection must not veto unrelated corners.
  widths.clear();
  let accepted = roads;
  for (const { ids, width } of changes) {
    for (const id of ids) widths.set(id, width);
    const trial = apply();
    if (fits(trial)) accepted = trial;
    else for (const id of ids) widths.delete(id);
  }
  return accepted;
}

/** Last chance for a short dead end without space for another bend.
 * Pivot only an unbroken final edge around its previous two-arm node.
 * A candidate must open a real junction without closing any existing one. */
export function pivotEnds(roads: RoadSegment[], mouths: Point[],
  profile: { history: number; minSpacing: number; maxGap: number; bankWidth: number; sidewalk: number;
    reserved: RoadSegment[]; inside: (p: Point, margin: number) => boolean },
  clear: (part: RoadSegment) => boolean, fits: (parts: RoadSegment[], center: Point) => boolean) {
  const { minSpacing, maxGap, reserved, sidewalk } = profile;
  let network = roads;
  let graph = streetGraph(network, reserved);
  for (const road of roads) {
    const run = graph.runs.get(road);
    if (!road.width || road.width > profile.bankWidth || run?.length !== 1) continue;
    const { a, b, id } = run[0];
    const start = a.arms.length === 1;
    const [tip, far] = start ? [a, b] : [b, a];
    if (tip.arms.length !== 1 || far.arms.length !== 2 || distance(tip, far) > 2 * minSpacing ||
      !profile.inside(tip, epsilon) || mouths.some(p => gap(p, road) < epsilon) ||
      reserved.some(r => overlaps(r, road, sidewalk))) continue;
    const prev = graph.edges[far.arms.find(i => i !== id)!];
    const back = prev.a === far ? prev.b : prev.a;
    const recent = graph.recent(road, tip, profile.history);
    const hosts = network.filter(r => r !== road && r !== prev.road && !reserved.includes(r) && gap(tip, r) <= maxGap)
      .sort((u, v) => gap(tip, u) - gap(tip, v));
    search: for (const host of hosts) {
      const [u, v] = ends(host);
      const length = distance(u, v);
      if (length < 2 * minSpacing) continue;
      const x = (v.x - u.x) / length, z = (v.z - u.z) / length;
      const along = (p: Point) => (p.x - u.x) * x + (p.z - u.z) * z;
      const depth = Math.abs((far.z - u.z) * x - (far.x - u.x) * z);
      if (depth < road.width) continue;
      // Start perpendicular, then relax toward the old heading by up to 29 degrees.
      for (const offset of [0, .3, .55]) {
        const pos = along(far) + Math.sign(along(tip) - along(far)) * offset * depth;
        if (pos < minSpacing || pos > length - minSpacing) continue;
        const center = { x: u.x + x * pos, z: u.z + z * pos };
        if (distance(tip, center) > maxGap || recent(host, center) || !profile.inside(center, 0) ||
          (far.x - back.x) * (center.x - far.x) + (far.z - back.z) * (center.z - far.z) <
            .45 * distance(far, back) * distance(far, center)) continue;
        const part = start ? segment(center, far, road.width) : segment(far, center, road.width);
        if (!clear(part) || network.some(r => r !== road && r !== host && r !== prev.road && overlaps(part, r, sidewalk))) continue;
        const candidate = network.map(r => r === road ? part : r);
        if (!fits(candidate, center)) continue;
        network = candidate;
        graph = streetGraph(network, reserved);
        break search;
      }
    }
  }
  return network;
}

/** Drop an extra local arm only when it is a short unused tip or the
 * bank already carries the same traffic between the two junctions. */
export function pruneExtraArms(roads: RoadSegment[], links: RoadSegment[],
  profile: { reserved: RoadSegment[]; bankWidth: number; maxLocalWidth: number; minSpacing: number; sidewalk: number },
  fits: (candidate: RoadSegment[], bends: Point[]) => boolean) {
  const { bankWidth, maxLocalWidth, minSpacing, sidewalk } = profile;
  const reserved = profile.reserved.filter(r => !links.includes(r));
  let network = roads;
  // Each accepted cut removes an edge. Rebuild before considering the
  // next one so two shortcuts can never serve as each other's detour.
  for (;;) {
    const { edges } = streetGraph([...network, ...links], reserved);
    const other = (p: Node, id: number) => edges[id].a === p ? edges[id].b : edges[id].a;
    const removed = edges.some(({ a, b, id, road }) => {
      if (!road.width || road.width > maxLocalWidth || links.includes(road)) return false;
      const [joint, tip] = a.arms.length >= b.arms.length ? [a, b] : [b, a];
      const length = distance(a, b);
      if (length > (joint.arms.length >= 5 ? 8 : 4) * minSpacing || tip.arms.length === 2) return false;
      const cut = segment(a, b, road.width);
      if (reserved.some(r => segmentCrossing(cut, r))) return false;
      // A bridge's opposing lead is required even when very short.
      if ([joint, tip].some(p => p.arms.some(i => {
        if (!links.includes(edges[i].road)) return false;
        const foot = other(p, i), end = other(p, id);
        return (foot.x - p.x) * (end.x - p.x) + (foot.z - p.z) * (end.z - p.z) <
          -.9 * distance(foot, p) * length;
      }))) return false;
      if (tip.arms.length === 1) {
        if (length >= minSpacing || (joint.arms.length !== 1 && joint.arms.length < 4)) return false;
      } else {
        if (joint.arms.length < 3) return false;
        // Follow the bank within one street footprint, allowing one
        // existing transverse connection at the far end of the wedge.
        const reach = joint.arms.length >= 5 ? minSpacing : (bankWidth + road.width) / 2 + 2 * sidewalk;
        const connected = (from: Node, to: Node) => {
          const seen = new Set([from]);
          for (const p of seen) for (const i of p.arms) {
            if (i === id || links.includes(edges[i].road)) continue;
            const q = other(p, i);
            if (seen.has(q) || gap(q, cut) > reach) continue;
            const bank = edges[i].road.width === bankWidth;
            if (q === to && (bank || (p !== from && distance(p, q) <= reach))) return true;
            if (bank) seen.add(q);
          }
          return false;
        };
        if (!connected(a, b) && !connected(b, a)) return false;
      }
      const bends = [a, b].filter(p => p.arms.length === 3);
      for (const p of bends) {
        const [u, v] = p.arms.filter(i => i !== id).map(i => other(p, i));
        if ((u.x - p.x) * (v.x - p.x) + (u.z - p.z) * (v.z - p.z) >
          .5 * distance(p, u) * distance(p, v)) return false;
      }
      const [first, last] = ends(road);
      const keep: RoadSegment[] = [];
      if (distance(first, a) > epsilon) keep.push(segment(first, a, road.width));
      if (distance(last, b) > epsilon) keep.push(segment(b, last, road.width));
      const candidate = network.flatMap(r => r === road ? keep : r);
      if (!fits(candidate, bends)) return false;
      network = candidate;
      return true;
    });
    if (!removed) return network;
  }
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
