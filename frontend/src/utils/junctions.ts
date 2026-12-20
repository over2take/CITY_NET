import { pointToSegmentDist } from './overpassHelpers';
import { segmentCrossing } from '../cityGen/water';
import { chainRoadPolylines, type RoadSegment } from './roadHelpers';

type Point = { x: number; z: number };
export const SIDEWALK_WIDTH = 1.5;
export type CurbPair = { inner: Point; outer: Point };
type Patch = { center: Point; points: Point[]; sidewalks: CurbPair[][] };
type Cut = { distance: number; trim: number; available: number; landing?: number };
type Arm = Point & { angle: number; half: number; cut: Cut };
type Node = Point & { arms: Arm[] };

const EPS = 1e-5;
const cross = (a: Point, b: Point) => a.x * b.z - a.z * b.x;

function side(node: Point, arm: Arm, sign: number, distance: number): Point {
  return {
    x: node.x + distance * arm.x - sign * arm.half * arm.z,
    z: node.z + distance * arm.z + sign * arm.half * arm.x,
  };
}

/** Walk around the mouths in angular order. Each quadratic uses the intersection
 * of the two curb lines as its control, so it meets both streets tangentially. */
function outline(node: Node): Patch | undefined {
  const arms = node.arms.sort((a, b) => a.angle - b.angle);
  if (arms.length < 3 || arms.length > 4) return;
  const corners: (CurbPair | null)[] = [];
  let outsideTrim = 0;
  let trim = 0;
  for (const [i, a] of arms.entries()) {
    const b = arms[(i + 1) % arms.length];
    const gap = (b.angle - a.angle + 2 * Math.PI) % (2 * Math.PI);
    if (Math.abs(gap - Math.PI) < EPS) {
      corners.push(null); // straight back of a T
      continue;
    }
    if (gap < Math.PI / 3 || gap > 2 * Math.PI / 3) return;
    const cosine = a.x * b.x + a.z * b.z;
    const alongA = (b.half + a.half * cosine) / cross(a, b);
    const alongB = (a.half + b.half * cosine) / cross(a, b);
    if (Math.min(alongA, alongB) < 0) return;
    trim = Math.max(trim, alongA, alongB);
    // The parallel outer curbs intersect farther along both approaches.
    // Reserve enough run for their curve even at a narrow, skewed corner.
    const extra = SIDEWALK_WIDTH / Math.tan(gap / 2);
    outsideTrim = Math.max(outsideTrim, Math.max(alongA, alongB) + extra);
    corners.push({
      inner: side(node, a, 1, alongA),
      outer: side(node, { ...a, half: a.half + SIDEWALK_WIDTH }, 1, alongA + extra),
    });
  }
  trim = Math.max(trim + Math.min(...arms.map(a => a.half)), outsideTrim + .15);
  // Every approach owns less than half the distance to the next crossing.
  // Keep the existing ribbons on short roundabout segments and clipped stubs.
  const bridge = arms.some(a => a.cut.landing);
  if (arms.some(a => !a.cut.landing && (bridge ? outsideTrim > a.cut.available : trim > a.cut.trim))) return;
  // A flat link ends at the bridge mouth. Let its curved curb meet the
  // full end of that link while keeping the other arms within their cuts.
  const reach = (arm: Arm) => arm.cut.landing ?? (bridge ? Math.min(trim, arm.cut.available) : trim);

  const edge = (arm: Arm, sign: number): CurbPair => ({
    inner: side(node, arm, sign, reach(arm)),
    outer: side(node, { ...arm, half: arm.half + SIDEWALK_WIDTH }, sign, reach(arm)),
  });
  const sidewalks = arms.map((a, i) => {
    a.cut.trim = reach(a);
    const start = edge(a, 1);
    const end = edge(arms[(i + 1) % arms.length], -1);
    const corner = corners[i];
    if (!corner) return [start, end];
    const strip = [start];
    for (let step = 1; step < 6; step++) {
      const t = step / 6, u = 1 - t;
      const sample = (key: keyof CurbPair) => ({
        x: u * u * start[key].x + 2 * u * t * corner[key].x + t * t * end[key].x,
        z: u * u * start[key].z + 2 * u * t * corner[key].z + t * t * end[key].z,
      });
      strip.push({ inner: sample('inner'), outer: sample('outer') });
    }
    strip.push(end);
    return strip;
  });
  const points = sidewalks.flatMap(strip => strip.map(pair => pair.inner));
  return { center: { x: node.x, z: node.z }, points, sidewalks };
}

/** Render-only. Split long streets at interior crossings as well as shared
 * endpoints. Sweep by X to avoid testing every pair on large local grids. */
export function planJunctions(roads: RoadSegment[], landings: Point[] = []) {
  const spans = roads.map(road => ({
    road, left: Math.min(road.x1, road.x2), right: Math.max(road.x1, road.x2),
    bottom: Math.min(road.z1, road.z2), top: Math.max(road.z1, road.z2),
    hits: new Set<Node>(),
  })).sort((a, b) => a.left - b.left);
  const nodes = new Map<string, Node>();
  for (const [i, a] of spans.entries()) {
    for (let j = i + 1; j < spans.length && spans[j].left <= a.right; j++) {
      const b = spans[j];
      if (a.top < b.bottom || a.bottom > b.top) continue;
      const hit = segmentCrossing(a.road, b.road);
      if (!hit) continue;
      const key = Math.round(hit.x / EPS) + ',' + Math.round(hit.z / EPS);
      const node = nodes.get(key) ?? { ...hit, arms: [] };
      nodes.set(key, node);
      a.hits.add(node);
      b.hits.add(node);
    }
  }

  // A snapped waterfront end can miss the transverse segment by a few
  // floating-point units. Rejoin all arms at this explicit bridge node.
  for (const { road } of spans) {
    const { x1, z1, x2, z2 } = road;
    if (!landings.length || Math.hypot(x2 - x1, z2 - z1) >= 18) continue;
    const atStart = landings.some(p => Math.hypot(p.x - x1, p.z - z1) < EPS);
    if (!atStart && !landings.some(p => Math.hypot(p.x - x2, p.z - z2) < EPS)) continue;
    const x = atStart ? x2 : x1, z = atStart ? z2 : z1;
    const key = Math.round(x / EPS) + ',' + Math.round(z / EPS);
    const node = nodes.get(key) ?? { x, z, arms: [] };
    nodes.set(key, node);
    for (const span of spans) {
      const r = span.road;
      if (pointToSegmentDist(node.x, node.z, r.x1, r.z1, r.x2, r.z2) < EPS) span.hits.add(node);
    }
  }
  const limits: { cut: Cut; room: number; neighbor?: Node }[] = [];
  const cuts = new Map<RoadSegment, Cut[]>();
  for (const { road, hits } of spans) {
    if (!hits.size) continue;
    const { x1, z1, x2, z2 } = road;
    const length = Math.hypot(x2 - x1, z2 - z1);
    const ordered = Array.from(hits, node => ({ node, distance: Math.hypot(node.x - x1, node.z - z1) }))
      .sort((a, b) => a.distance - b.distance);
    cuts.set(road, ordered.map(({ node, distance }, i) => {
      const cut: Cut = { distance, trim: Infinity, available: Infinity };
      const add = (sign: number, room: number) => {
        if (room <= EPS) return;
        const x = sign * (x2 - x1) / length, z = sign * (z2 - z1) / length;
        cut.trim = Math.min(cut.trim, room * .45);
        const neighbor = ordered[i + sign];
        if (landings.length) limits.push({ cut, room, neighbor: neighbor?.node });
        if (!neighbor && room < 18 && landings.some(p => Math.hypot(
          p.x - node.x - room * x, p.z - node.z - room * z) < EPS)) cut.landing = room;
        node.arms.push({ x, z, angle: Math.atan2(z, x), half: (road.width ?? 4) / 2, cut });
      };
      add(-1, distance - (ordered[i - 1]?.distance ?? 0));
      add(1, (ordered[i + 1]?.distance ?? length) - distance);
      return cut;
    }));
  }

  for (const { cut, room, neighbor } of limits) {
    cut.available = Math.min(cut.available, neighbor && neighbor.arms.length > 2 ? room * .45 : room);
  }
  const patches: Patch[] = [];
  for (const node of nodes.values()) {
    const patch = outline(node);
    if (patch) patches.push(patch);
    else for (const arm of node.arms) arm.cut.trim = 0;
  }
  const segments: RoadSegment[] = [];
  for (const road of roads) {
    const { x1, z1, x2, z2, width } = road;
    const length = Math.hypot(x2 - x1, z2 - z1);
    let start = 0;
    function append(end: number) {
      if (end - start <= EPS) return;
      const dx = (x2 - x1) / length, dz = (z2 - z1) / length;
      segments.push({ x1: x1 + dx * start, z1: z1 + dz * start,
        x2: x1 + dx * end, z2: z1 + dz * end, width });
    }
    for (const { distance, trim } of cuts.get(road) ?? []) {
      if (!trim) continue;
      append(distance - trim);
      start = distance + trim;
    }
    append(length);
  }
  return { segments, patches };
}

/** Preserve the ribbon width through existing mitered bends before trimming. */
export function streetSurfaces(roads: RoadSegment[], landings: Point[] = []) {
  const chains = chainRoadPolylines(roads);
  const spans = chains.flatMap(({ points, width }) => points.slice(1).map((p, i) => ({
    x1: points[i].x, z1: points[i].z, x2: p.x, z2: p.z, width,
  })));
  const { segments, patches } = planJunctions(spans, landings);
  return { chains: patches.length ? chainRoadPolylines(segments, EPS) : chains, patches };
}
