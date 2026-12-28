import type { Obstacle, RoadSegment } from './types';
import type { Polygon } from './water';

/** Axis-aligned envelope of a part, including any native architectural yaw. */
export function envelope(part: Obstacle & { rotation?: number }): Obstacle {
  const c = Math.abs(Math.cos(part.rotation ?? 0)), s = Math.abs(Math.sin(part.rotation ?? 0));
  return { x: part.x, z: part.z, width: c * part.width + s * part.depth,
    depth: s * part.width + c * part.depth };
}

export function polygonEdges(water: Polygon[], boundary?: Polygon): RoadSegment[] {
  // Also check edges, since a thin inlet or a concave boundary can pass
  // between the corner samples used by the normal placement checks.
  return (boundary ? [...water, boundary] : water).flatMap(({ points }) =>
    points.map((p, i) => {
      const q = points[(i + 1) % points.length];
      return { x1: p.x, z1: p.z, x2: q.x, z2: q.z, width: 0 };
    }));
}
