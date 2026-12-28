import { BufferGeometry, Color, Float32BufferAttribute, SRGBColorSpace } from 'three';
import type { ThemeColors } from '../theme/themes';

export type Station = { x: number; y: number; z: number };
type Way = { x: number; z: number };
/** How lit a raised road is, with all that belongs to it, as the sidewalks along the streets are (Sidewalks.tsx). Only towers stand out as buildings do. */
export const FAINT = .55;
/** Corners, and the color of each. */
interface Pieces { at: number[]; in: number[] }

const geometryOf = (positions: number[], colors: number[], parts: 3 | 4) => new BufferGeometry()
  .setAttribute('position', new Float32BufferAttribute(positions, 3))
  .setAttribute('color', new Float32BufferAttribute(colors, parts));

/** What the things that stand on or under a straight deck are made of: straight pieces only, to sit with the buildings.
 * A place is `s` along the deck and `side` out from its middle. `mark` colors the edges in place of the theme, and the lit
 * strips stay as they are. With `onto` its pieces are added to those of another deck. */
export function deckParts(path: Station[], theme: ThemeColors, mark?: string, { onto, road = false }: { onto?: { solid: Pieces; lines: Pieces }; road?: boolean } = {}) {
  const a = path[0], b = path[path.length - 1], length = Math.hypot(b.x - a.x, b.z - a.z);
  const along: Way = { x: (b.x - a.x) / length, z: (b.z - a.z) / length }, across: Way = { x: -along.z, z: along.x };
  // The shades of the buildings: InstancedShape in Buildings.tsx tints the ground color with the color of the edges.
  const edge = new Color(mark ?? theme.primary), faint = mark ? 1 : FAINT;
  const dark = new Color(theme.background).multiply(edge);
  const { solid, lines } = onto ?? { solid: { at: [], in: [] }, lines: { at: [], in: [] } };

  const put = (to: Pieces, color: Color, ...points: number[][]) => {
    for (const p of points) { to.at.push(...p); to.in.push(color.r, color.g, color.b); }
  };
  const quad = (color: Color, p: number[], q: number[], r: number[], s: number[]) => put(solid, color, p, q, r, p, r, s);
  // The lit strips. On a road they are mixed with the ground, as the screen mixes a see-through line with what is behind it.
  const [glow, ground] = [theme.highlight, theme.background].map(c => new Color(c).getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace)), lit = road ? FAINT : 1;
  const [red, green, blue] = (['r', 'g', 'b'] as const).map(k => ground[k] + (glow[k] - ground[k]) * lit), light = new Color().setRGB(red, green, blue, SRGBColorSpace);
  const rimLine = (p: number[], q: number[], opacity = road ? faint : 1) => { lines.at.push(...p, ...q); for (let i = 0; i < 2; i++) lines.in.push(edge.r, edge.g, edge.b, opacity); };
  const wire = (p: Station, q: Station) => rimLine([p.x, p.y, p.z], [q.x, q.y, q.z], faint);

  const deckAt = (s: number) => {
    const f = Math.max(0, Math.min(1, s / length)) * (path.length - 1), i = Math.min(path.length - 2, Math.floor(f));
    return path[i].y + (path[i + 1].y - path[i].y) * (f - i);
  };
  const at = (s: number, side: number, y: number): Station =>
    ({ x: a.x + along.x * s + across.x * side, y, z: a.z + along.z * s + across.z * side });
  const onDeck = (s: number, side: number, up: number) => at(s, side, deckAt(s) + up);

  /** Join two rings of corners into a closed piece, with its edges lit. */
  const join = (rings: number[][][], color: Color, rim: boolean) => {
    const n = rings[0].length;
    for (const [i, ring] of rings.entries()) for (let k = 0; k < n; k++) {
      const next = (k + 1) % n, last = i === rings.length - 1;
      if (i) quad(color, rings[i - 1][k], rings[i - 1][next], ring[next], ring[k]);
      if (rim && i) rimLine(rings[i - 1][k], ring[k]);
      if (rim && (!i || last)) rimLine(ring[k], ring[next]);
      if ((!i || last) && k > 1) put(solid, color, ring[0], ring[k - 1], ring[k]);
    }
  };
  /** A square bar through the points. `way` is a level direction square to it. */
  const bar = (points: Station[], thick: number, deep: number, way: Way, size: number[] = [], color = dark) => {
    join(points.map((p, i) => {
      const from = points[Math.max(0, i - 1)], to = points[Math.min(points.length - 1, i + 1)];
      const run = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z), k = (size[i] ?? 1) / 2;
      const d = { x: (to.x - from.x) / run, y: (to.y - from.y) / run, z: (to.z - from.z) / run };
      const up = { x: d.y * way.z, y: d.z * way.x - d.x * way.z, z: -d.y * way.x };
      return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [
        p.x + (way.x * u * thick + up.x * v * deep) * k,
        p.y + up.y * v * deep * k,
        p.z + (way.z * u * thick + up.z * v * deep) * k,
      ]);
    }), color, color === dark);
  };
  const neon = (from: Station, to: Station, way: Way, thick: number) => bar([from, to], thick, thick, way, [], light);
  /** An upright block, `wide` across the road and `long` along it, that may narrow toward its top. */
  const block = (s: number, side: number, low: number, high: number, wide: number, long: number, topWide = wide, topLong = long) =>
    join([[low, wide, long], [high, topWide, topLong]].map(([y, w, l]) =>
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => {
        const p = at(s + v * l / 2, side + u * w / 2, y);
        return [p.x, p.y, p.z];
      })), dark, true);
  /** A wall along the deck between two offsets, with its foot and its top at each of the places given. */
  const wall = (places: { s: number; low: number; high: number }[], from: number, to: number, color = dark) =>
    join(places.map(({ s, low, high }) => [[from, low], [to, low], [to, high], [from, high]].map(([side, y]) => {
      const p = at(s, side, y);
      return [p.x, p.y, p.z];
    })), color, color === dark);

  return {
    length, along, across, dark, light, solid, lines, deckAt, at, onDeck, wire, join, bar, neon, block, wall,
    /** `solid` is the dark structure with its lit strips, and `lines` its edges and cables. */
    geometry: () => ({ solid: geometryOf(solid.at, solid.in, 3), lines: geometryOf(lines.at, lines.in, 4) }),
  };
}
