import type { OverpassPoint } from '../../utils/overpassHelpers';

/** The streets that lead straight up to an eased crossing at both of its ends, through the junction there if that is close, for the tests of where
 * crossings are put. The path of each, away from the crossing or up to it, and the pieces of road that are in them. */
export function approachTraffic<T extends { x1: number; z1: number; x2: number; z2: number }>(points: OverpassPoint[], roads: T[]) {
  const used: T[] = [];
  type Sample = { x: number; y: number; z: number };
  function tail(foot: OverpassPoint, inside: OverpassPoint, extend = true): Sample[] {
    const dx = foot.x - inside.x, dz = foot.z - inside.z;
    const length = Math.hypot(dx, dz);
    for (const r of roads) {
      if (used.includes(r)) continue;
      for (const [x, z, bx, bz] of [[r.x1, r.z1, r.x2, r.z2], [r.x2, r.z2, r.x1, r.z1]]) {
        if (Math.hypot(bx - foot.x, bz - foot.z) > 0.001) continue;
        // At a waterfront junction the opposing approach can turn slightly.
        if ((x - foot.x) * dx + (z - foot.z) * dz < 0.94 * length * Math.hypot(x - foot.x, z - foot.z)) continue;
        used.push(r);
        const next = { x, y: 0.18, z };
        // Follow the short, flat sidewalk link through the junction.
        return extend && Math.hypot(x - foot.x, z - foot.z) < 18
          ? [next, ...tail(next, foot, false)] : [next];
      }
    }
    return [];
  }
  if (!points[0]?.eased || points.length !== 2) return { used, start: [], end: [] };
  return { start: tail(points[0], points[1]).reverse(), end: tail(points[1], points[0]), used };
}
