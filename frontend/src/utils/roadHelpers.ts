import { ALLEY_PAVEMENT_WIDTH } from '../cityGen/types';
import { segmentCrossing } from '../cityGen/water';
import * as THREE from 'three';

export interface RoadSegment {
  x1: number; z1: number;
  x2: number; z2: number;
  width?: number;
  [key: string]: any;
}

export interface StreetChain {
  points: { x: number; z: number }[];
  width: number;
  widths?: number[];
}

/**
 * Chain individual road segments into continuous polylines by walking shared
 * endpoints. Cars can then travel whole streets instead of fading at every
 * consolidated segment. Junctions (3+ ways) and dead ends break chains.
 */
export const chainRoadPolylines = (
  segments: RoadSegment[],
  tol = 0.5,
  fitWidths?: (r: RoadSegment) => boolean,
): StreetChain[] => {
  const key = (x: number, z: number) => `${Math.round(x / tol)},${Math.round(z / tol)}`;
  const nodeMap = new Map<string, Array<{ seg: number; end: 0 | 1 }>>();
  segments.forEach((s, i) => {
    const k0 = key(s.x1, s.z1), k1 = key(s.x2, s.z2);
    if (!nodeMap.has(k0)) nodeMap.set(k0, []);
    if (!nodeMap.has(k1)) nodeMap.set(k1, []);
    nodeMap.get(k0)!.push({ seg: i, end: 0 });
    nodeMap.get(k1)!.push({ seg: i, end: 1 });
  });

  const visited = new Set<number>();
  const routes: StreetChain[] = [];

  // Follow the chain from segment `segIdx` leaving through endpoint `exitEnd`.
  const walk = (segIdx: number, exitEnd: 0 | 1, parts: RoadSegment[]) => {
    const pts: { x: number; z: number }[] = [];
    let cur = segIdx, exit = exitEnd;
    for (;;) {
      const s = segments[cur];
      const px = exit === 1 ? s.x2 : s.x1;
      const pz = exit === 1 ? s.z2 : s.z1;
      pts.push({ x: px, z: pz });
      const conns = (nodeMap.get(key(px, pz)) || []).filter(c => c.seg !== cur && !visited.has(c.seg));
      const degree = (nodeMap.get(key(px, pz)) || []).length;
      if (degree !== 2 || conns.length !== 1) break; // junction, dead end, or already consumed
      cur = conns[0].seg;
      visited.add(cur);
      parts.push(segments[cur]);
      exit = conns[0].end === 0 ? 1 : 0; // entered via one end, leave via the other
    }
    return pts;
  };

  segments.forEach((s, i) => {
    if (visited.has(i)) return;
    visited.add(i);
    const parts: RoadSegment[] = [];
    const backward = walk(i, 0, parts).reverse();
    parts.reverse().push(s);
    const forward = walk(i, 1, parts);
    const route: StreetChain = { points: [...backward, ...forward], width: s.width ?? 4 };
    if (fitWidths && parts.some(p => (p.width ?? 4) !== route.width) && parts.some(fitWidths)) {
      // Taper the wider side into the bend without widening the narrow leg.
      const widths = parts.map(p => p.width ?? 4);
      route.widths = route.points.map((_, k) =>
        Math.min(widths[k - 1] ?? Infinity, widths[k] ?? Infinity));
    }
    routes.push(route);
  });

  return routes.filter(r => r.points.length >= 2);
};

/**
 * Build a single flat ribbon geometry (in the xz plane, y=0) from chained road
 * polylines, using mitered joints so bends render as one continuous surface
 * instead of overlapping per-segment quads.
 */
export const buildRoadRibbonGeometry = (
  chains: StreetChain[],
  widthScale = 1,
  miterLimit = 3,
  patches: { center: { x: number; z: number }; points: { x: number; z: number }[] }[] = []
): THREE.BufferGeometry => {
  const positions: number[] = [];
  const indices: number[] = [];

  chains.forEach(chain => {
    const pts = chain.points;
    if (pts.length < 2) return;

    const base = positions.length / 3;

    // Direction of each segment
    const dirs: { x: number; z: number }[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const dx = pts[i + 1].x - pts[i].x;
      const dz = pts[i + 1].z - pts[i].z;
      const len = Math.hypot(dx, dz) || 1;
      dirs.push({ x: dx / len, z: dz / len });
    }

    for (let i = 0; i < pts.length; i++) {
      // Average adjacent segment directions at interior points
      const dPrev = dirs[Math.max(0, i - 1)];
      const dNext = dirs[Math.min(dirs.length - 1, i)];
      let mx = dPrev.x + dNext.x, mz = dPrev.z + dNext.z;
      const mLen = Math.hypot(mx, mz);
      if (mLen < 1e-6) { mx = dNext.x; mz = dNext.z; } else { mx /= mLen; mz /= mLen; }
      // Perpendicular (left) of the miter direction
      const nx = -mz, nz = mx;
      // Widen the joint so the ribbon keeps constant width through the bend
      const cosHalf = mx * dNext.x + mz * dNext.z;
      const miter = Math.min(miterLimit, 1 / Math.max(0.2, Math.abs(cosHalf)));
      const w = (chain.widths?.[i] ?? chain.width) * widthScale / 2 * miter;
      positions.push(pts[i].x + nx * w, 0, pts[i].z + nz * w);
      positions.push(pts[i].x - nx * w, 0, pts[i].z - nz * w);
    }

    for (let i = 0; i < pts.length - 1; i++) {
      const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  });

  // Batch junctions with the asphalt. The neon stripe stops at each mouth.
  for (const { center, points } of patches) {
    const base = positions.length / 3;
    positions.push(center.x, 0, center.z);
    points.forEach((point, i) => {
      positions.push(point.x, 0, point.z);
      indices.push(base, base + 1 + (i + 1) % points.length, base + 1 + i);
    });
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
};

const _p1 = new THREE.Vector3();
const _p2 = new THREE.Vector3();
const _pt = new THREE.Vector3();
const _closest = new THREE.Vector3();
const _line = new THREE.Line3();

export const getClosestPointOnRoads = (x: number, z: number, roadsList: any[], maxSnapDistance = 15) => {
  if (!roadsList || roadsList.length === 0) return { x, z };
  _pt.set(x, 0, z);
  let minDistance = Infinity;
  let closestX = x, closestZ = z;
  for (let i = 0; i < roadsList.length; i++) {
    const r = roadsList[i];
    _p1.set(r.x1, 0, r.z1); _p2.set(r.x2, 0, r.z2);
    _line.set(_p1, _p2);
    _line.closestPointToPoint(_pt, true, _closest);
    const dist = _closest.distanceTo(_pt);
    if (dist < minDistance) { minDistance = dist; closestX = _closest.x; closestZ = _closest.z; }
  }
  return minDistance < maxSnapDistance ? { x: closestX, z: closestZ } : { x, z };
};

export const consolidateRoads = (newSegments: RoadSegment[], existingRoads: RoadSegment[], snapDist = 6): RoadSegment[] => {
  const points: THREE.Vector3[] = [];
  newSegments.forEach(s => { points.push(new THREE.Vector3(s.x1, 0, s.z1), new THREE.Vector3(s.x2, 0, s.z2)); });

  // Snap to existing nodes OR project onto existing segments
  points.forEach(p => {
    let bestDist = snapDist;
    let snapTarget: THREE.Vector3 | null = null;

    for (const r of existingRoads) {
      const p1 = new THREE.Vector3(r.x1, 0, r.z1);
      const p2 = new THREE.Vector3(r.x2, 0, r.z2);

      const d1 = p.distanceTo(p1);
      const d2 = p.distanceTo(p2);
      if (d1 < bestDist) { bestDist = d1; snapTarget = p1; }
      if (d2 < bestDist) { bestDist = d2; snapTarget = p2; }

      const line = new THREE.Line3(p1, p2);
      const closest = new THREE.Vector3();
      line.closestPointToPoint(p, true, closest);
      const dLine = p.distanceTo(closest);
      if (dLine < bestDist) { bestDist = dLine; snapTarget = closest; }
    }
    if (snapTarget) p.copy(snapTarget);
  });

  // Snap new points to each other
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      if (points[i].distanceTo(points[j]) < snapDist) points[j].copy(points[i]);
    }
  }

  return newSegments.map((s, i) => ({
    ...s,
    x1: points[i * 2].x, z1: points[i * 2].z,
    x2: points[i * 2 + 1].x, z2: points[i * 2 + 1].z,
  })).filter(s => new THREE.Vector3(s.x1, 0, s.z1).distanceTo(new THREE.Vector3(s.x2, 0, s.z2)) > 0.5);
};

export type PavedLane = { shape?: string; x: number; z: number; width: number; depth: number; rotation?: number };

type LanePatches = NonNullable<Parameters<typeof buildRoadRibbonGeometry>[3]>;
type LanePoint = { x: number; z: number };

/** Work inside the shortest clipped edge. Even a skew entrance keeps its sidewalk clear. */
function pavingDetails(point: (u: number, v: number) => LanePoint, start: number, end: number,
  width: number, walk: boolean, marked: boolean, joints: LanePatches, accents: LanePatches) {
  const length = end - start;
  if (length < 8 || width < 2) return;
  function line(batch: LanePatches, a: number, b: number, x: number, y: number, thickness: number) {
    const k = thickness * Math.min(1, width / 3.5) / (2 * Math.hypot(x - a, y - b));
    const du = (y - b) * k, dv = (a - x) * k;
    batch.push({ center: point((a + x) / 2, (b + y) / 2), points: [
      point(a + du, b + dv), point(x + du, y + dv), point(x - du, y - dv), point(a - du, b - dv),
    ] });
  }
  const outer = width / 2 - .15;
  const inset = outer - Math.min(width * .12, 1.25);
  const panels = Math.min(64, Math.max(2, Math.round(length / (walk ? 4 : 12))));
  const pitch = length / panels;
  for (let i = 1; i < panels; i++) {
    const u = start + pitch * i;
    line(joints, u, -inset, u, inset, .09);
  }
  for (const side of [-1, 1]) {
    const v = side * inset;
    const taper = walk ? .3 : Math.min(3, length / 5);
    line(joints, start + taper, v, end - taper, v, .12);
    if (walk) continue;
    for (const dir of [-1, 1]) {
      const u = dir < 0 ? start : end;
      line(accents, u - dir * .15, side * outer, u - dir * taper, v, .13);
    }
    if (length < 16) continue;
    // Offset the two grates to opposite ends of the service lane.
    const drain = side < 0 ? start + pitch / 2 : end - pitch / 2;
    for (let i = -2; i <= 2; i++) {
      const u = drain + i * .39;
      line(accents, u, v, u, side * outer, .15);
    }
  }
  // Option C uses only the shoulders of the six-unit service corridor.
  // The shorter clipped end plus a setback keeps paint off angled sidewalks.
  if (marked && !walk && length >= 26) {
    for (const side of [-1, 1]) {
      const mid = (start + end) / 2;
      const zone = mid + side * length * .23;
      const hatch = mid - side * length * .18;
      const box = (u: number, span: number, pad: number) => {
        const a = u - span / 2, b = u + span / 2;
        const low = side * (1.65 + pad), high = side * (2.65 - pad);
        line(accents, a, low, b, low, .1);
        line(accents, a, high, b, high, .1);
        line(accents, a, low, a, high, .1);
        line(accents, b, low, b, high, .1);
      };
      box(zone, 5, 0);
      for (let j = -3; j <= 3; j++) {
        const u = zone + j * .68;
        line(joints, u - .28, side * 1.74, u + .28, side * 2.56, .13);
      }
      box(hatch, 1.8, 0);
      box(hatch, 1.36, .2);
      box(hatch + 1.65, .9, 0);
    }
  }
  if (walk || length < 30) return;
  // Octagonal inspection cover between slab joints, off the vehicle centerline.
  const u = start + (Math.floor(panels / 2) + .5) * pitch, v = -inset * .4;
  const radius = Math.min(1.25, inset * .48);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, b = a + Math.PI / 4;
    line(accents, u + radius * Math.cos(a), v + radius * Math.sin(a),
      u + radius * Math.cos(b), v + radius * Math.sin(b), .12);
  }
  line(joints, u - radius * .65, v, u + radius * .65, v, .15);
}

/** Batch details across all lanes without adding selectable map objects. */
export function alleyRibbons(lanes: PavedLane[], boundaries: RoadSegment[]) {
  const surfaces: LanePatches = [], edges: LanePatches = [], joints: LanePatches = [], accents: LanePatches = [];
  for (const lane of lanes) {
    const horizontal = lane.width >= lane.depth;
    const angle = (horizontal ? 0 : Math.PI / 2) - (lane.rotation ?? 0);
    const c = Math.cos(angle), s = Math.sin(angle);
    const half = Math.max(lane.width, lane.depth) / 2;
    // Older saves used the full reserved corridor for both service and pedestrian paving.
    const generated = lane.shape === 'court_walk' || lane.shape === 'alley' || lane.shape === 'alley_marked';
    const width = Math.min(lane.width, lane.depth, generated ? ALLEY_PAVEMENT_WIDTH : Infinity);
    const point = (u: number, v: number) => ({
      x: lane.x + u * c - v * s, z: lane.z + u * s + v * c,
    });
    // Intersect each corner independently. A square cap on an oblique
    // entrance would either cross the sidewalk or leave a triangular gap.
    function corner(u: number, v: number) {
      const start = point(0, v);
      let end = point(u, v);
      const ray = { x1: start.x, z1: start.z, x2: end.x, z2: end.z };
      for (const edge of boundaries) {
        const hit = segmentCrossing(ray, edge);
        if (!hit) continue;
        end = hit;
        ray.x2 = hit.x;
        ray.z2 = hit.z;
      }
      return end;
    }
    function strip(v: number, w: number) {
      const lo = v - w / 2, hi = v + w / 2;
      const points = [corner(-half, lo), corner(half, lo), corner(half, hi), corner(-half, hi)];
      return { center: point(0, v), points };
    }
    const surface = strip(0, width);
    surfaces.push(surface);
    const trim = Math.min(.14, width * .035);
    for (const side of [-1, 1]) edges.push(strip(side * (width - trim) / 2, trim));
    const [a, b, right, left] = surface.points.map(p => (p.x - lane.x) * c + (p.z - lane.z) * s);
    pavingDetails(point, Math.max(a, left), Math.min(b, right), width, lane.shape === 'court_walk', lane.shape === 'alley_marked', joints, accents);
  }
  return { surfaces, edges, joints, accents };
}
