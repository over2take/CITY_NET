import type { RawBuilding, RoadSegment } from '../../types';
import { outlineRoads } from '../roads/outline';
import type { Loop } from '../roads/regions';

type Point = { x: number; z: number };
type Edge = [Point, Point];

/** Less than this over the line can't be seen. */
const SLIGHT = .01;
/** Pavement, markings and other parts flat on the ground may lie across a sidewalk. */
const FLAT = .5;

const turnOf = (b: RawBuilding) => Number(b.rotation) || 0;
/** Two parts that share ground belong to one building, whatever their height. */
const reach = (b: RawBuilding) => {
  const c = Math.abs(Math.cos(turnOf(b))), s = Math.abs(Math.sin(turnOf(b)));
  return { x: (b.width * c + b.depth * s) / 2, z: (b.width * s + b.depth * c) / 2 };
};

/** The parts of a plot, one list for each building on it. */
function buildingsOf(parts: RawBuilding[]): RawBuilding[][] {
  const left = new Set(parts), found: RawBuilding[][] = [];
  for (const first of parts) {
    if (!left.delete(first)) continue;
    const building = [first];
    for (const a of building) for (const b of left) {
      const p = reach(a), q = reach(b);
      if (Math.abs(a.x - b.x) >= p.x + q.x - SLIGHT || Math.abs(a.z - b.z) >= p.z + q.z - SLIGHT) continue;
      left.delete(b);
      building.push(b);
    }
    found.push(building);
  }
  return found;
}

/** How far an edge of the sidewalk runs into a part, and the wall it takes the least to pull back:
 * across its width or its depth, on the near (-1) or far (1) side. */
function overlap(b: RawBuilding, [p, q]: Edge, most: number) {
  const c = Math.cos(turnOf(b)), s = Math.sin(turnOf(b)), half = [b.width / 2, b.depth / 2];
  const seen = ({ x, z }: Point) => [(x - b.x) * c - (z - b.z) * s, (x - b.x) * s + (z - b.z) * c];
  const from = seen(p), to = seen(q);
  let enter = 0, leave = 1;
  for (const i of [0, 1]) {
    const step = to[i] - from[i];
    if (Math.abs(step) < 1e-9) continue;
    const [t, u] = [(-half[i] - from[i]) / step, (half[i] - from[i]) / step];
    enter = Math.max(enter, Math.min(t, u));
    leave = Math.min(leave, Math.max(t, u));
  }
  // An edge that misses the part leaves nothing to cut, or less than nothing.
  const at = (t: number, i: number) => from[i] + (to[i] - from[i]) * t;
  const walls = [0, 1].flatMap(axis => [-1, 1].map(side =>
    ({ axis, side, cut: half[axis] - Math.min(side * at(enter, axis), side * at(leave, axis)) })));
  const least = walls.reduce((a, w) => w.cut < a.cut ? w : a);
  return least.cut > SLIGHT && least.cut <= most ? least : undefined;
}

/** Press a building together along one direction, so that this wall moves back and the far side stays.
 * Everything on it keeps its place, inside the outline it had. */
function press(building: RawBuilding[], b: RawBuilding, { axis, side, cut }: NonNullable<ReturnType<typeof overlap>>) {
  const turn = turnOf(b), c = Math.cos(turn), s = Math.sin(turn);
  const d = axis ? { x: side * s, z: side * c } : { x: side * c, z: -side * s };
  const along = (p: Point) => p.x * d.x + p.z * d.z;
  // A part turned another way than the wall is only moved.
  const sizes = building.map(part => {
    const off = turnOf(part) - turn, width = Math.abs(axis ? Math.sin(off) : Math.cos(off));
    return width > .999 ? 'width' : width < .001 ? 'depth' : undefined;
  });
  const back = Math.min(...building.map((part, i) => {
    const r = sizes[i] ? part[sizes[i]] / 2 : Math.hypot(part.width, part.depth) / 2;
    return along(part) - r;
  }));
  const room = along(b) + (axis ? b.depth : b.width) / 2 - back, scale = (room - cut) / room;
  building.forEach((part, i) => {
    const move = (along(part) - back) * (scale - 1), size = sizes[i];
    part.x += move * d.x;
    part.z += move * d.z;
    if (size) part[size] *= scale;
  });
}

/** Pull back the walls that stand on a sidewalk. Lots keep a little less than a sidewalk's width from the street, and
 * a rounded corner takes some more. The rest of the city stays as it was planned.
 * `walks` is the outline of these sidewalks, where that is known already. */
export function clearSidewalks(parts: RawBuilding[], roads: RoadSegment[], sidewalk: number, walks?: Loop[]): RawBuilding[] {
  if (!parts.length || !roads.length) return parts;
  const edges = (walks ?? outlineRoads(roads, { sidewalk }).walks).flatMap(({ points }: Loop) =>
    points.map((p, i): Edge => [p, points[(i + 1) % points.length]]));
  // Look up edges by the ground they cross. A long one is in every cell on its way.
  const cell = 20, cells = new Map<string, Edge[]>();
  const over = (x: [number, number], z: [number, number], visit: (key: string) => void) => {
    for (let i = Math.floor(x[0] / cell); i <= Math.floor(x[1] / cell); i++)
      for (let j = Math.floor(z[0] / cell); j <= Math.floor(z[1] / cell); j++) visit(i + ',' + j);
  };
  for (const edge of edges) {
    const [p, q] = edge;
    over([Math.min(p.x, q.x), Math.max(p.x, q.x)], [Math.min(p.z, q.z), Math.max(p.z, q.z)], key => {
      const list = cells.get(key);
      if (list) list.push(edge); else cells.set(key, [edge]);
    });
  }
  const worst = (b: RawBuilding) => {
    if (b.height < FLAT) return;
    const near = new Set<Edge>(), r = reach(b);
    over([b.x - r.x, b.x + r.x], [b.z - r.z, b.z + r.z], key => cells.get(key)?.forEach(e => near.add(e)));
    let most: ReturnType<typeof overlap>;
    for (const edge of near) {
      // Any deeper and it isn't a wall at the street's edge. Leave it whole.
      const found = overlap(b, edge, sidewalk);
      if (found && found.cut > (most?.cut ?? 0)) most = found;
    }
    return most;
  };
  const plots = new Set(parts.filter(worst).map(b => b.temp_block_id));
  if (!plots.size) return parts;
  const placed = parts.map(b => plots.has(b.temp_block_id) ? { ...b } : b);
  for (const plot of plots) {
    for (const building of buildingsOf(placed.filter(b => b.temp_block_id === plot))) {
      // A corner has two streets, and a rounded curb between them.
      for (let round = 0; round < 8; round++) {
        const wall = building.map(b => ({ b, found: worst(b) })).reduce((a, w) => (w.found?.cut ?? 0) > (a.found?.cut ?? 0) ? w : a);
        if (!wall.found) break;
        press(building, wall.b, wall.found);
      }
    }
  }
  return placed;
}
