import type { Station } from './deckParts';

/** A flat band along a path, a little above it, as corners of triangles. */
export function ribbon(path: Station[], width: number): number[] {
  const sides = path.map((p, i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], long = Math.hypot(b.x - a.x, b.z - a.z) || 1, x = -(b.z - a.z) / long * width / 2, z = (b.x - a.x) / long * width / 2;
    return [[p.x - x, p.y + .4, p.z - z], [p.x + x, p.y + .4, p.z + z]];
  });
  return sides.slice(1).flatMap(([c, d], i) => { const [a, b] = sides[i]; return [a, b, c, b, d, c].flat(); });
}
