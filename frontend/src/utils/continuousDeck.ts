import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import type { ThemeColors } from '../theme/themes';
import { SIDEWALK_WIDTH } from './junctions';

type Station = { x: number; y: number; z: number };

/** A color and how much of it shows. */
type Paint = [red: number, green: number, blue: number, opacity: number];
const paint = (color: string, opacity = 1): Paint => {
  const { r, g, b } = new Color(color);
  return [r, g, b, opacity];
};

/** Strips along a straight deck. Offsets are across it and heights are from the middle of its thickness. */
function strips(path: Station[]) {
  const vertices: number[] = [], colors: number[] = [], indices: number[] = [];
  const a = path[0], b = path[path.length - 1], length = Math.hypot(b.x - a.x, b.z - a.z);
  const dx = (b.x - a.x) / length, dz = (b.z - a.z) / length;
  return {
    dx, dz,
    // Two shared vertices at each station, so the deck has no steps where its grade changes.
    strip(left: number, low: number, right: number, high: number, color: Paint, stations = path, taper = false) {
      stations.forEach((p, i) => {
        const k = vertices.length / 3, scale = taper ? Math.min(1, i, stations.length - 1 - i) : 1;
        for (const [offset, height] of [[left, low], [right, high]]) {
          vertices.push(p.x - dz * offset, p.y + .25 + (height - .25) * scale, p.z + dx * offset);
          colors.push(...color);
        }
        if (i) indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
      });
    },
    geometry() {
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
      geometry.setAttribute('color', new Float32BufferAttribute(colors, 4));
      geometry.setIndex(indices);
      return geometry;
    },
  };
}

/** One smooth deck with curbs, rails and, if the street has one, a sidewalk on each side. The traffic follows
 * the same stations, so a car never leaves the road. Its colors are the streets' own, partly see-through as
 * theirs are, to be painted over the same shape in the color of the ground. `mark` is for the edges alone. */
export function continuousDeck(path: Station[], width: number, sidewalks: boolean, theme: ThemeColors, mark?: string) {
  const { dx, dz, strip, geometry } = strips(path);
  const pavement = paint(theme.border, .7), concrete = paint(theme.border, .28), shadow = paint(theme.border, .15);
  // As lit as the edges of the buildings.
  const edge = paint(mark ?? theme.primary);

  function girder(left: number, right: number, bottom: number, top: number, color: Paint, stations = path, taper = false) {
    strip(left, top, right, top, color, stations, taper);
    strip(left, bottom, right, bottom, shadow, stations, taper);
    for (const x of [left, right]) strip(x, bottom, x, top, color, stations, taper);
  }

  // Flush with the street's sidewalk at each end.
  const walk = path.map((p, i) => i === 0 || i === path.length - 1 ? { ...p, y: p.y - .09 } : p);
  const half = width / 2, outer = half + (sidewalks ? SIDEWALK_WIDTH : 0);
  girder(-half, half, -.06, .25, pavement);
  for (const sign of [-1, 1]) {
    const curb = sign * half, rim = sign * outer;
    strip(curb - sign * .16, .265, curb - sign * .1, .265, edge);
    if (sidewalks) {
      girder(curb, rim, -.06, .32, concrete, walk);
      girder(curb, curb + sign * .1, .31, .52, concrete, path, true);
    }
    girder(rim, rim - sign * .24, -.25, -.05, concrete);
    strip(rim + sign * .002, -.23, rim + sign * .002, -.16, edge);
    girder(rim, rim - sign * .08, sidewalks ? .31 : .24, .43, concrete, path, true);
    for (const p of path.slice(1, -1)) {
      const post = [-.05, .05].map(s => ({ x: p.x + dx * s, z: p.z + dz * s, y: p.y }));
      girder(rim, rim - sign * .08, .42, .88, edge, post);
    }
    girder(rim, rim - sign * .08, .86, .93, edge, path, true);
  }
  return geometry();
}

/** The line down the middle of the road, as wide as the streets' own. */
export function deckLine(path: Station[], width: number) {
  const { strip, geometry } = strips(path);
  strip(-width * .04, .265, width * .04, .265, paint('#ffffff'));
  return geometry();
}

/** The edges of the sidewalks and the seams between their slabs, as along the streets. */
export function deckSeams(path: Station[], width: number) {
  const a = path[0], b = path[path.length - 1], length = Math.hypot(b.x - a.x, b.z - a.z);
  const dx = (b.x - a.x) / length, dz = (b.z - a.z) / length, half = width / 2, points: number[] = [];
  const put = (p: Station, side: number, end: boolean) => points.push(p.x - dz * side, p.y + (end ? .24 : .33), p.z + dx * side);
  path.forEach((p, i) => {
    const last = i === path.length - 1;
    for (const sign of [-1, 1]) {
      const edges = [sign * half, sign * (half + SIDEWALK_WIDTH)];
      if (i && !last) for (const side of edges) put(p, side, false);
      if (i) for (const side of edges) { put(path[i - 1], side, i === 1); put(p, side, last); }
    }
  });
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3));
}
