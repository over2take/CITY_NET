import type { Point } from './network';

/** Joins and cuts flat shapes. Points are held on a fine whole-number grid, so every
 * side test is exact and each outline closes, however the shapes overlap. */

/** A closed path with its area on the left. A hole runs the other way around.
 * `open[i]` marks the edge that leaves point i. */
export type Loop = { points: Point[]; open: boolean[] };
/** `cut` takes the shape away from the others instead of adding it. */
export type Shape = { points: Point[]; open?: boolean[]; cut?: boolean };

/** One edge from a to b, always left to right, or upward when vertical.
 * `add` and `cut` count the shapes entered on its left, less those left there. */
type Edge = { ax: number; az: number; bx: number; bz: number; add: number; cut: number; open: boolean; fresh: boolean };
type Spot = [x: number, z: number];

const GRID = 1000;
const SLICE = 2 * GRID;
const HALF = 2 ** 25;
const spot = (x: number, z: number) => (x + HALF) * 2 * HALF + z + HALF;
/** Above zero when the point is on the left of the edge. */
const side = (e: Edge, x: number, z: number) => (e.bx - e.ax) * (z - e.az) - (e.bz - e.az) * (x - e.ax);

const sliceOf = (v: number) => Math.floor(v / SLICE);
/** List each edge under every slice of the map it runs through. */
function slices(edges: Edge[], range: (e: Edge) => Spot) {
  const map = new Map<number, Edge[]>();
  for (const e of edges) {
    const [from, to] = range(e);
    for (let k = sliceOf(from); k <= sliceOf(to); k++) {
      const list = map.get(k);
      if (list) list.push(e); else map.set(k, [e]);
    }
  }
  return map;
}

/** Edges that share both ends become one. An edge that changes nothing is dropped. */
function merge(edges: Edge[]) {
  const from = new Map<number, Edge[]>();
  for (const e of edges) {
    if (e.ax === e.bx && e.az === e.bz) continue;
    if (e.ax > e.bx || (e.ax === e.bx && e.az > e.bz)) {
      [e.ax, e.az, e.bx, e.bz] = [e.bx, e.bz, e.ax, e.az];
      e.add = -e.add;
      e.cut = -e.cut;
    }
    const key = spot(e.ax, e.az), list = from.get(key);
    const twin = list?.find(o => o.bx === e.bx && o.bz === e.bz);
    if (twin) {
      twin.add += e.add;
      twin.cut += e.cut;
      twin.open &&= e.open;
      twin.fresh ||= e.fresh;
    } else if (list) list.push(e);
    else from.set(key, [e]);
  }
  return [...from.values()].flat().filter(e => e.add || e.cut);
}

/** Split edges wherever two of them touch. Undefined once none do. */
function split(edges: Edge[]) {
  const hits = new Map<Edge, Spot[]>();
  const hit = (e: Edge, x: number, z: number) => {
    if ((x === e.ax && z === e.az) || (x === e.bx && z === e.bz)) return;
    const list = hits.get(e);
    if (list) list.push([x, z]); else hits.set(e, [[x, z]]);
  };
  // An end that sits on another edge, to within the grid.
  const rests = (e: Edge, x: number, z: number) => {
    const dx = e.bx - e.ax, dz = e.bz - e.az, along = (x - e.ax) * dx + (z - e.az) * dz, length = dx * dx + dz * dz;
    if (along <= 0 || along >= length || side(e, x, z) ** 2 > length / 2) return false;
    hit(e, x, z);
    return true;
  };
  for (const [slice, all] of slices(edges, e => [e.ax, e.bx + 1])) {
    if (!all.some(e => e.fresh)) continue;
    all.sort((a, b) => Math.min(a.az, a.bz) - Math.min(b.az, b.bz));
    const low = all.map(e => Math.min(e.az, e.bz)), high = all.map(e => Math.max(e.az, e.bz));
    const reach = all.map(e => Math.hypot(e.bx - e.ax, e.bz - e.az));
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length && low[j] <= high[i] + 1; j++) {
      const e = all[i], f = all[j];
      // Two long edges share many slices. Compare them in the first one only.
      if (e.ax > f.bx + 1 || f.ax > e.bx + 1 || sliceOf(Math.max(e.ax, f.ax)) !== slice || !(e.fresh || f.fresh)) continue;
      // Most pairs are clear of each other, with one wholly on one side.
      const a = side(e, f.ax, f.az), b = side(e, f.bx, f.bz);
      if (a * b > 0 && Math.min(Math.abs(a), Math.abs(b)) > reach[i]) continue;
      const c = side(f, e.ax, e.az), d = side(f, e.bx, e.bz);
      if (c * d > 0 && Math.min(Math.abs(c), Math.abs(d)) > reach[j]) continue;
      const touch = [rests(e, f.ax, f.az), rests(e, f.bx, f.bz), rests(f, e.ax, e.az), rests(f, e.bx, e.bz)];
      if (touch.includes(true) || a * b >= 0 || c * d >= 0) continue;
      const t = a / (a - b), x = Math.round(f.ax + t * (f.bx - f.ax)), z = Math.round(f.az + t * (f.bz - f.az));
      hit(e, x, z);
      hit(f, x, z);
    }
  }
  if (!hits.size) return;
  return merge(edges.flatMap(e => {
    const list = hits.get(e);
    e.fresh = false;
    if (!list) return [e];
    const along = ([x, z]: Spot) => (x - e.ax) * (e.bx - e.ax) + (z - e.az) * (e.bz - e.az);
    const stops: Spot[] = [[e.ax, e.az], ...list.sort((p, q) => along(p) - along(q)), [e.bx, e.bz]];
    return stops.slice(1).map(([bx, bz], i) => ({ ...e, ax: stops[i][0], az: stops[i][1], bx, bz, fresh: true }));
  }));
}

/** How many shapes, and how many cuts, cover the left side of each edge. */
function sides(edges: Edge[]) {
  let columns: Map<number, Edge[]> | undefined, rows: typeof columns;
  // Count every shape between here and the outside, from the middle of the edge.
  // Positions are doubled to keep that middle on the grid.
  const count = (e: Edge): Spot => {
    const x = e.ax + e.bx, z = e.az + e.bz, upright = e.ax === e.bx;
    const near = upright ? (rows ??= slices(edges, f => [Math.min(f.az, f.bz), Math.max(f.az, f.bz)])).get(sliceOf(z / 2))
      : (columns ??= slices(edges, f => [f.ax, f.bx])).get(sliceOf(x / 2));
    // The ray arrives on the right of a flat edge and on the left of an upright one.
    let add = upright ? 0 : e.add, cut = upright ? 0 : e.cut;
    for (const f of near ?? []) {
      const [from, to, at] = upright ? [f.az, f.bz, z] : [f.ax, f.bx, x];
      if (2 * Math.min(from, to) > at || at >= 2 * Math.max(from, to)) continue;
      const left = (f.bx - f.ax) * (z - 2 * f.az) - (f.bz - f.az) * (x - 2 * f.ax);
      // Rays run up from below, or in from the left where an edge going up is left behind.
      const step = upright ? (to > from ? -1 : 1) : 1;
      if (left * step <= 0) continue;
      add += step * f.add;
      cut += step * f.cut;
    }
    return [add, cut];
  };
  const around = new Map<number, Edge[]>();
  for (const e of edges) for (const key of [spot(e.ax, e.az), spot(e.bx, e.bz)]) {
    const list = around.get(key);
    if (list) list.push(e); else around.set(key, [e]);
  }
  const known = new Map<Edge, Spot>();
  for (const first of edges) {
    if (known.has(first)) continue;
    // One count for each connected group. From there, step around every point the edges share.
    known.set(first, count(first));
    const next = [first];
    for (let e = next.pop(); e; e = next.pop()) for (const [x, z] of [[e.ax, e.az], [e.bx, e.bz]]) {
      const key = spot(x, z), list = around.get(key);
      if (!list) continue;
      around.delete(key);
      const leaves = (f: Edge) => f.ax === x && f.az === z;
      const out = list.map(f => (leaves(f) ? { f, dx: f.bx - x, dz: f.bz - z } : { f, dx: f.ax - x, dz: f.az - z }));
      const upper = (o: (typeof out)[number]) => o.dz > 0 || (o.dz === 0 && o.dx > 0);
      out.sort((a, b) => Number(upper(b)) - Number(upper(a)) || b.dx * a.dz - a.dx * b.dz);
      const start = out.findIndex(o => o.f === e);
      let [add, cut] = known.get(e)!;
      if (!leaves(e)) [add, cut] = [add - e.add, cut - e.cut];
      for (let k = 1; k < out.length; k++) {
        const { f } = out[(start + k) % out.length], ahead = leaves(f);
        if (ahead) [add, cut] = [add + f.add, cut + f.cut];
        if (!known.has(f)) {
          known.set(f, [add, cut]);
          next.push(f);
        }
        if (!ahead) [add, cut] = [add - f.add, cut - f.cut];
      }
    }
  }
  return known;
}

/** The edges with area on one side only, turned to keep it on their left. */
function boundary(edges: Edge[]) {
  const known = sides(edges);
  const filled = (add: number, cut: number) => add > 0 && cut <= 0;
  return edges.flatMap(e => {
    const [add, cut] = known.get(e)!, left = filled(add, cut);
    if (left === filled(add - e.add, cut - e.cut)) return [];
    const { ax, az, bx, bz, open } = e;
    return [left ? { ax, az, bx, bz, open } : { ax: bx, az: bz, bx: ax, bz: az, open }];
  });
}

/** Follow the edges around. Where areas meet at a point, stay with the same one. */
function walk(edges: ReturnType<typeof boundary>) {
  const from = new Map<number, typeof edges>();
  for (const e of edges) {
    const key = spot(e.ax, e.az), list = from.get(key);
    if (list) list.push(e); else from.set(key, [e]);
  }
  const loops: Loop[] = [];
  const used = new Set<(typeof edges)[number]>();
  for (const start of edges) {
    if (used.has(start)) continue;
    const loop: typeof edges = [];
    let e: typeof start | undefined = start;
    while (e && !used.has(e)) {
      used.add(e);
      loop.push(e);
      const { ax, az, bx, bz }: typeof start = e;
      const turn = (n: typeof start) => {
        const dx = bx - ax, dz = bz - az, nx = n.bx - n.ax, nz = n.bz - n.az;
        return Math.atan2(dx * nz - dz * nx, dx * nx + dz * nz);
      };
      e = from.get(spot(bx, bz))?.filter(n => n === start || !used.has(n)).sort((a, b) => turn(b) - turn(a))[0];
    }
    loops.push({ points: loop.map(p => ({ x: p.ax / GRID, z: p.az / GRID })), open: loop.map(p => p.open) });
  }
  return loops;
}

/** Drop points that hardly bend the path, and spikes with no width. A flat loop disappears. */
export function smooth({ points, open }: Loop, slack: number): Loop | undefined {
  const kept = points.map((p, i) => ({ ...p, open: open[i] }));
  for (let i = 0, still = 0; still < kept.length && kept.length > 2;) {
    const n = kept.length, a = kept[(i + n - 1) % n], p = kept[i % n], b = kept[(i + 1) % n];
    const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
    const off = length > slack ? Math.abs(dx * (p.z - a.z) - dz * (p.x - a.x)) / length : 0;
    if (off <= slack && a.open === p.open) {
      kept.splice(i % n, 1);
      i = (i % n + n - 2) % (n - 1);
      still = 0;
    } else {
      i = (i + 1) % n;
      still++;
    }
  }
  if (kept.length < 3) return;
  return { points: kept.map(({ x, z }) => ({ x, z })), open: kept.map(p => p.open) };
}

/** The outline of everything added and not cut away. Shapes run with their area on the left. */
export function combine(shapes: Shape[]): Loop[] {
  let edges = merge(shapes.flatMap(({ points, open, cut }) => points.map((p, i): Edge => {
    const q = points[(i + 1) % points.length];
    return {
      ax: Math.round(p.x * GRID), az: Math.round(p.z * GRID), bx: Math.round(q.x * GRID), bz: Math.round(q.z * GRID),
      add: cut ? 0 : 1, cut: cut ? 1 : 0, open: open?.[i] ?? false, fresh: true,
    };
  })));
  // Rounding a crossing to the grid can bring on another. It settles in a few rounds.
  for (let round = 0; round < 40; round++) {
    const next = split(edges);
    if (!next) break;
    edges = next;
  }
  return walk(boundary(edges));
}
