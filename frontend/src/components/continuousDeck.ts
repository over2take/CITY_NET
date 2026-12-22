import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import type { ThemeColors } from '../theme/themes';
import type { OverpassPillar } from '../utils/overpassHelpers';
import { SIDEWALK_WIDTH } from '../utils/junctions';

type Station = { x: number; y: number; z: number };

/** Straight generated spans share stations with traffic. All heights are
 * relative to deck center. Keep structure inside the existing half-depth. */
export function continuousDeck(path: Station[], width: number, pillars: OverpassPillar[],
  sidewalks: boolean, theme: ThemeColors) {
  const vertices: number[] = [], colors: number[] = [], indices: number[] = [];
  const a = path[0], b = path[path.length - 1];
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  const dx = (b.x - a.x) / length, dz = (b.z - a.z) / length;
  const pavement = new Color(theme.background).lerp(new Color(theme.border), .68);
  const edge = new Color(theme.primary), paint = new Color(theme.highlight);
  const concrete = pavement.clone().lerp(edge, .07);
  const shadow = pavement.clone().multiplyScalar(.55);

  // A strip has two shared vertices per station, including at grade changes.
  function strip(left: number, low: number, right: number, high: number, color: Color,
    stations = path, taper = false) {
    stations.forEach((p, i) => {
      const k = vertices.length / 3;
      const scale = taper ? Math.min(1, i, stations.length - 1 - i) : 1;
      for (const [offset, height] of [[left, low], [right, high]]) {
        vertices.push(p.x - dz * offset, p.y + .25 + (height - .25) * scale, p.z + dx * offset);
        colors.push(color.r, color.g, color.b);
      }
      if (i) indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
    });
  }
  function girder(left: number, right: number, bottom: number, top: number, color: Color,
    stations = path, taper = false) {
    strip(left, top, right, top, color, stations, taper);
    strip(left, bottom, right, bottom, shadow, stations, taper);
    for (const x of [left, right]) strip(x, bottom, x, top, color, stations, taper);
    if (!taper) {
      for (const p of [stations[0], stations[stations.length - 1]]) {
        strip(left, bottom, right, bottom, color, [p, { ...p, y: p.y + top - bottom }]);
      }
    }
  }

  // Sink the walk flush with the street sidewalk at each landing.
  const walk = path.map((p, i) => i === 0 || i === path.length - 1 ? { ...p, y: p.y - .09 } : p);
  const half = width / 2;
  const outer = half + (sidewalks ? SIDEWALK_WIDTH : 0);
  girder(-half, half, -.06, .25, pavement);
  strip(-width * .04, .265, width * .04, .265, paint);
  for (const sign of [-1, 1]) {
    const curb = sign * half, rim = sign * outer;
    strip(curb - sign * .16, .265, curb - sign * .1, .265, edge);
    if (sidewalks) {
      girder(curb, rim, -.06, .32, concrete, walk);
      girder(curb, curb + sign * .1, .31, .52, concrete, path, true);
    }
    girder(rim, rim - sign * .24, -.25, -.05, concrete);
    strip(rim + sign * .002, -.23, rim + sign * .002, -.16, edge);
    const base = sidewalks ? .31 : .24;
    girder(rim, rim - sign * .08, base, .43, concrete, path, true);
    for (const p of path.slice(1, -1)) {
      const post = [-.05, .05].map(s => ({ x: p.x + dx * s, z: p.z + dz * s, y: p.y }));
      girder(rim, rim - sign * .08, .42, .88, edge, post);
    }
    girder(rim, rim - sign * .08, .86, .93, paint, path, true);
  }
  // Seat each cap against the same piecewise-linear underside as the road.
  for (const p of pillars) {
    const ends = [-.45, .45].map(s => {
      const at = (Math.hypot(p.x - a.x, p.z - a.z) + s) / length * (path.length - 1);
      const i = Math.max(0, Math.min(path.length - 2, Math.floor(at)));
      const y = path[i].y + (path[i + 1].y - path[i].y) * (at - i);
      return { x: p.x + dx * s, z: p.z + dz * s, y };
    });
    girder(-half * .84, half * .84, -.25, -.05, concrete, ends);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return geometry;
}
