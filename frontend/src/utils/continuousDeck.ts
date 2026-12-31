import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import type { ThemeColors } from '../theme/themes';
import { courseOf } from './deckCourse';
import { FAINT, type Station } from './deckParts';
import { SIDEWALK_WIDTH } from './junctions';
import { DECK_THICKNESS } from './overpassHelpers';
import { BARRIER, laneLines, risen } from './overpassLook';
import { closedParts, placesIn, type Opening, type RampJoin } from './ramps';
import type { Mouth } from './raisedJunctions';

/** A color and how much of it shows. */
type Paint = [red: number, green: number, blue: number, opacity: number];
const paint = (color: string, opacity = 1): Paint => {
  const { r, g, b } = new Color(color);
  return [r, g, b, opacity];
};

/** An offset or a height, the same all along or its own at each station. */
type Across = number | ((i: number) => number);

/** The dashes along the opening of a ramp, and from one arrow on it to the next. */
const DASH = 1.5, ARROWS = 18;

/** A station, with the way the deck runs there. */
type Bound = Station & { way: { x: number; z: number } };

/** How much of an overpass's walls stands at a station. */
const standing = (p: Station) => risen(p.y + DECK_THICKNESS / 2);

interface Mesh { vertices: number[]; colors: number[]; indices: number[] }

/** Strips along a deck, around its bends. Offsets are across it and heights are from the middle of its thickness. With `onto` they are added to another's. */
function strips(stations: Station[], onto?: Mesh) {
  const mesh = onto ?? { vertices: [], colors: [], indices: [] }, { vertices, colors, indices } = mesh;
  const { length, places, ways, way, on } = courseOf(stations), path: Bound[] = stations.map((p, i) => ({ ...p, way: ways[i] }));
  return {
    length, places, path, mesh,
    /** A place on the deck, as a station of its own. */
    at: (s: number): Bound => ({ ...on(s), way: way(s) }),
    /** A flat shape of three corners. */
    face(corners: Station[], up: number, color: Paint) {
      const k = vertices.length / 3;
      for (const p of corners) { vertices.push(p.x, p.y + up, p.z); colors.push(...color); }
      indices.push(k, k + 1, k + 2);
    },
    // Two shared vertices at each station, so the deck has no steps where its grade changes.
    strip(left: Across, low: Across, right: Across, high: Across, color: Paint, along = path, taper = false) {
      along.forEach((p, i) => {
        const k = vertices.length / 3, scale = taper ? Math.min(1, i, along.length - 1 - i) : 1;
        for (const [offset, height] of [[left, low], [right, high]].map(corner => corner.map(v => (typeof v === 'number' ? v : v(i))))) {
          vertices.push(p.x - p.way.z * offset, p.y + .25 + (height - .25) * scale, p.z + p.way.x * offset);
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
 * theirs are, to be painted over the same shape in the color of the ground. `mark` is for the edges alone.
 * With `lanes` it is an overpass: lines between them, and no rails, as walls stand along it (overpassStructure.ts). Where ramps leave it, its edge
 * is `open`: dashes, as between two lanes. Where another road joins it nothing is painted, and where it stops at one itself its `mouths` are part of it. One lane is a ramp, with arrows the way it goes, and it widens beside the roads it `joins`. */
export function continuousDeck(stations: Station[], width: number, sidewalks: boolean, theme: ThemeColors, mark?: string, lanes = 0,
  { open = [], joins = [], mouths = [] }: { open?: Opening[]; joins?: RampJoin[]; mouths?: Mouth[] } = {}) {
  const { path, length, places, mesh, strip, face, at, geometry } = strips(stations);
  const pavement = paint(theme.border, .7), concrete = paint(theme.border, .28), shadow = paint(theme.border, .15);
  // As dim as the edges of the sidewalks, but for a mark.
  const edge = paint(mark ?? theme.primary, mark ? 1 : FAINT), line = paint(theme.highlight, .75);

  function girder(left: number, right: number, bottom: number, top: number, color: Paint, along = path, taper = false, on = strip) {
    on(left, top, right, top, color, along, taper);
    on(left, bottom, right, bottom, shadow, along, taper);
    for (const x of [left, right]) on(x, bottom, x, top, color, along, taper);
  }

  /** A rail on posts along the edge at `rim`, which has the road to its left if `sign` is 1. */
  function rails(rim: number, sign: number, foot: number, along: Bound[], on = strip) {
    girder(rim, rim - sign * .08, foot, .43, concrete, along, true, on);
    for (const p of along.slice(1, -1)) {
      const post = [-.05, .05].map(s => ({ ...p, x: p.x + p.way.x * s, z: p.z + p.way.z * s }));
      girder(rim, rim - sign * .08, .42, .88, edge, post, false, on);
    }
    girder(rim, rim - sign * .08, .86, .93, edge, along, true, on);
  }

  for (const { y, rows, edges, walls } of mouths) {
    const up = (p: { x: number; z: number }): Station => ({ ...p, y });
    rows.slice(1).forEach((row, i) => row.slice(1).forEach((q, k) => {
      const [a, b, c, d] = [rows[i][k], rows[i][k + 1], q, row[k]].map(up);
      for (const [height, color] of [[.25, pavement], [-.06, shadow]] as const) { face([a, b, c], height, color); face([a, c, d], height, color); }
    }));
    for (const { line, inward } of edges) {
      const side = strips(line.map(up), mesh);
      side.strip(0, -.25, 0, .25, pavement);
      side.strip(inward * .16, .265, inward * .1, .265, edge);
      side.strip(0, -.25, inward * .24, -.25, shadow);
      side.strip(-inward * .002, -.23, -inward * .002, -.16, edge);
      if (!walls) rails(0, -inward, .24, side.path, side.strip);
    }
  }

  // Flush with the street's sidewalk at each end.
  const walk = path.map((p, i) => i === 0 || i === path.length - 1 ? { ...p, y: p.y - .09 } : p);
  const half = width / 2, outer = half + (sidewalks ? SIDEWALK_WIDTH : 0);
  girder(-half, half, -.06, .25, pavement);
  for (const sign of [-1, 1]) {
    const curb = sign * half, rim = sign * outer;
    for (const part of closedParts(length, open, sign)) strip(curb - sign * .16, .265, curb - sign * .1, .265, edge, placesIn(places, part).map(at));
    for (const { from, to } of open.filter(o => o.side === sign && !o.mouth)) {
      for (let s = from; s < to; s += 2 * DASH) strip(curb - .07, .265, curb + .07, .265, line, [s, Math.min(to, s + DASH)].map(at));
    }
    if (sidewalks) {
      girder(curb, rim, -.06, .32, concrete, walk);
      girder(curb, curb + sign * .1, .31, .52, concrete, path, true);
    }
    girder(rim, rim - sign * .24, -.25, -.05, concrete);
    strip(rim + sign * .002, -.23, rim + sign * .002, -.16, edge);
    if (lanes) {
      // Dashes, one stretch of the deck in two, between the walls.
      for (const middle of laneLines(width, lanes)) path.forEach((p, i) => {
        const next = path[i + 1];
        if (i % 2 && next && standing(p) === 1 && standing(next) === 1 && !open.some(o => !o.side && o.from < places[i + 1] && o.to > places[i])) strip(sign * middle - .07, .265, sign * middle + .07, .265, line, [p, next]);
      });
      continue;
    }
    if (!open.some(o => o.side === sign)) rails(rim, sign, sidewalks ? .31 : .24, path);
    else for (const part of closedParts(length, open, sign)) rails(rim, sign, .24, placesIn(places, part).map(at));
  }
  if (lanes !== 1) return geometry();

  // The way its traffic goes: onto it where it leaves a road, and off at its other end.
  const way = joins.some(j => j.off === (j.end === 1)) ? -1 : 1;
  for (let s = ARROWS / 2; s < length - ARROWS / 4; s += ARROWS) {
    const spot = (ahead: number, side: number): Station => { const p = at(s + way * ahead); return { x: p.x - p.way.z * side, y: p.y, z: p.z + p.way.x * side }; };
    face([spot(1.9, 0), spot(.3, .75), spot(.3, -.75)], .29, line);
    strip(-.14, .29, .14, .29, line, [at(s - way * 1.7), at(s + way * .3)]);
  }
  for (const { edge: beside, rim, off } of joins) {
    beside.slice(1).forEach((q, i) => {
      for (const [height, color] of [[.25, pavement], [-.06, shadow]] as const) {
        face([beside[i], q, rim[i + 1]], height, color);
        // It starts as a point, but for one that shares its lane with the next ramp.
        if (i || Math.hypot(rim[0].x - beside[0].x, rim[0].z - beside[0].z) > .01) face([beside[i], rim[i + 1], rim[i]], height, color);
      }
    });
    // Along its outer side. The road it leaves is on the other.
    const side = strips(rim, mesh), inward = off ? -1 : 1;
    side.strip(0, -.25, 0, .25, pavement);
    side.strip(inward * .16, .265, inward * .1, .265, edge);
    side.strip(0, -.25, inward * .24, -.25, shadow);
    side.strip(-inward * .002, -.23, -inward * .002, -.16, edge);
  }
  return geometry();
}

/** The line down the middle of the road, as wide as the streets' own. Where an overpass has a wall there, it runs on top of it. A ramp has none. */
export function deckLine(path: Station[], width: number, lanes = 0, open: Opening[] = []) {
  const { length, places, at, strip, geometry } = strips(path);
  // Not over a junction with another raised road.
  for (const part of open.some(o => !o.side) ? closedParts(length, open, 0) : [null]) line(part ? placesIn(places, part).map(at) : undefined);
  return geometry();

  function line(along: Bound[] | undefined) {
  const up = (along ?? path).map(p => (lanes ? standing(p) : 0));
  const half = up.map(u => width * .04 + (BARRIER.wide * .36 - width * .04) * u), high = up.map(u => .265 + BARRIER.tall * u);
  strip(i => -half[i], i => high[i], i => half[i], i => high[i], paint('#ffffff'), along);
  }
}

/** The edges of the sidewalks and the seams between their slabs, as along the streets. */
export function deckSeams(stations: Station[], width: number) {
  const { path } = strips(stations), half = width / 2, points: number[] = [];
  const put = (p: Bound, side: number, end: boolean) => points.push(p.x - p.way.z * side, p.y + (end ? .24 : .33), p.z + p.way.x * side);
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
