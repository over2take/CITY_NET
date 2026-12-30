import { pointToSegmentDist } from '../../../utils/overpassHelpers';
import { seedFrom, stageRng } from '../../rng';
import type { Block, Obstacle, RawBuilding, RoadSegment, Rng } from '../../types';
import type { Polygon } from '../../water';
import { apart, standingOn, type Footprint } from '../crossings/clearance';
import type { Loop } from '../roads/regions';
import { areaOf, edgesOf, frame, gap, heart, holoTree, inside, openGround, sidesOf, type Point } from './blockGround';

/** A wing of a corner building: how long and deep at most and at least, and how far from the sidewalk. */
const WING = { long: [34, 28, 22, 16, 12, 9], deep: [14, 11, 8, 6], margin: 2, most: 4 };
/** How high each is, the longest side first. Never the same, so no two roofs run into each other. */
const HEIGHTS = [1, .72, .52, .38];
/** This many times something is put on one block. */
const MOST = 3;
const BENCH = { wide: 2.4, deep: .7, tall: .55 };
const LAMP = { post: .2, tall: 4.4, head: { wide: 1.1, deep: .4, tall: .22 } };
const BOX = { wide: 7.6, deep: 2.1, tall: 2.1 };
/** The quay and the ship beside it, half as long as the quay, and how far out all of it reaches from the shore. */
const QUAY = { half: 24, out: 11, top: 1, ship: 5.6, beam: 8, reach: 21 };

interface WatersideProfile {
  /** A block is by the water when it comes at least this close. */
  near: number;
  /** An open part smaller than this gets no building. */
  small: number;
  /** A block that has something on it needs an open place this far from everything. */
  room: number;
  /** The roomiest bare block that gets no dock is left for a plaza, with this much from its middle to its edge. */
  plaza: number;
  dock: { area: number; across: number; bend: number; bridge: number };
}

/** What is already there. */
interface WatersideSurroundings {
  buildings: RawBuilding[];
  /** Raised roads, as the ground below them. */
  decks: RoadSegment[];
  /** Ground that is kept open. */
  reserved: Block[];
  water: Polygon[];
  /** The area the city is made in. */
  within: (p: Point) => boolean;
}

type Ground = ReturnType<typeof openGround>;
type Site = { ring: Point[]; ground: Ground; rng: Rng; id: string; bare: boolean };
export type WatersideKind = 'dock' | 'corner' | 'overlook';

/** One structure, so a click finds all of it: the first part is what the others hang on. */
function structure(name: string, id: string) {
  const parts: RawBuilding[] = [];
  return {
    parts,
    put: (o: Obstacle, y: number, height: number, more: Partial<RawBuilding> = {}) => {
      parts.push({ ...o, y, height, name, temp_block_id: id, shape: 'box', color: '', has_signage: 0, ...parts.length ? { parent_name: 'ROOT' } : {}, ...more });
    },
  };
}

/** The nearest place on the shore. */
function shoreAt(water: Point[][], p: Point) {
  let best = { x: p.x, z: p.z, far: Infinity, body: 0, edge: 0 };
  water.forEach((points, body) => edgesOf(points).forEach(([a, b], edge) => {
    const dx = b.x - a.x, dz = b.z - a.z, k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    const x = a.x + dx * k, z = a.z + dz * k, far = Math.hypot(p.x - x, p.z - z);
    if (far < best.far) best = { x, z, far, body, edge };
  }));
  return best;
}

/** A building with a wing along each side of the open ground, so it has the shape of its corner. */
export function cornerBuilding({ ring, ground, rng, id }: Site, height: number): RawBuilding[] {
  const { parts, put } = structure('URBAN', id), wings: { box: Obstacle; tall: number }[] = [], prints: Footprint[] = [];
  const sizes = WING.long.flatMap(long => WING.deep.map(deep => ({ long, deep }))).sort((p, q) => q.long * q.deep - p.long * p.deep);
  // Around once, and once more for what is left at a sharp corner.
  const sides = sidesOf(ring);
  for (const { a, long: side, way } of [...sides, ...sides]) {
    if (wings.length === WING.most || side < 10) continue;
    const seen = frame(a, way), find = () => {
      for (const { long, deep } of sizes) for (let u = long / 2; u <= side - long / 2; u += 2) for (const k of [1, -1]) {
        const box = seen.box(u, k * (WING.margin + .01 + deep / 2), long, deep);
        // A wing may run into another one, but mostly stands beside it.
        if (ground.fits(box, WING.margin) && prints.every(p => apart(p, standingOn({ ...box, width: long * .5, depth: deep * .5 })))) return box;
      }
    };
    const box = find();
    if (!box) continue;
    wings.push({ box, tall: Math.min(height * HEIGHTS[wings.length], box.depth * 5) });
    prints.push(standingOn(box));
  }
  wings.forEach(({ box, tall }, i) => {
    put(box, 0, tall);
    const top = i ? { size: .5, tall: 1.6 } : { size: .74, tall: Math.max(2.5, tall * .22) };
    put({ ...box, width: box.width * top.size, depth: box.depth * top.size }, tall, top.tall);
    if (!i) put({ ...box, width: box.width * .2, depth: box.depth * .3 }, tall + top.tall, 1.4 + rng());
  });
  return parts;
}

/** Benches and lamps along the side that looks out over the water, a stand or steps to sit on behind them, and at most three trees. */
export function overlook({ ring, ground, rng, id, bare }: Site, water: Point[][]): RawBuilding[] {
  const { parts, put } = structure('PARK', id), used: Footprint[] = [];
  const place = (box: Obstacle, y: number, tall: number) => { put(box, y, tall); used.push(standingOn(box)); };
  const clear = (box: Obstacle, margin: number) => ground.fits(box, margin) && used.every(o => apart(o, standingOn({ ...box, width: box.width + 1, depth: box.depth + 1 })));
  const lamp = (box: Obstacle) => {
    const { head } = LAMP;
    place({ ...box, width: LAMP.post, depth: LAMP.post }, 0, LAMP.tall);
    put({ ...box, width: head.wide, depth: head.deep }, LAMP.tall, head.tall);
  };
  // Along the block's own edge, a place every two units.
  const edge = edgesOf(ring).flatMap(([a, b]) => {
    const long = Math.hypot(b.x - a.x, b.z - a.z), n = Math.round(long / 2), way = { x: (b.x - a.x) / long, z: (b.z - a.z) / long };
    return Array.from({ length: n }, (_, i) => ({ x: a.x + (b.x - a.x) * (i + .5) / n, z: a.z + (b.z - a.z) * (i + .5) / n, way }));
  }).map(p => ({ ...p, shore: shoreAt(water, p) }));
  const nearest = Math.min(...edge.map(p => p.shore.far));
  // Only where the water is on the other side of the street, not of the block.
  const looks = edge.filter(({ x, z, shore }) => shore.far < nearest + 8 && !inside(ring, { x: x + (shore.x - x) / shore.far * 2.4, z: z + (shore.z - z) / shore.far * 2.4 }));
  let last: Point | undefined, n = 0;
  for (const p of looks) {
    if (last && Math.hypot(p.x - last.x, p.z - last.z) < 9) continue;
    const seen = frame(p, p.way), side = [1, -1].find(k => clear(seen.box(0, k * 2.6, BENCH.wide, BENCH.deep), 2));
    if (!side) continue;
    place(seen.box(0, side * 2.6, BENCH.wide, BENCH.deep), 0, BENCH.tall);
    const post = seen.box(4.5, side * 2.4, LAMP.head.wide, LAMP.head.wide);
    if (n++ % 2 === 0 && clear(post, 1.6)) lamp(post);
    last = p;
  }
  // Behind other buildings there is nothing to look at.
  if (n < 2 && !bare) return [];
  // In its roomiest place, facing the same way as the benches.
  const [middle] = ground.places;
  if (middle && middle.room > 5) {
    const seen = frame(middle, (looks[Math.floor(looks.length / 2)] ?? sidesOf(ring)[0]).way), wide = Math.min(16, middle.room * 1.2);
    if (middle.room > 7 && rng() < .5) {
      const shore = shoreAt(water, middle), away = Math.sign((middle.x - shore.x) * (seen.at(0, 1).x - middle.x) + (middle.z - shore.z) * (seen.at(0, 1).z - middle.z)) || 1;
      [0, 1, 2].forEach(i => place(seen.box(0, away * i * .8, wide, 4.8 - i * 1.6), i * .65, .65));
    } else {
      place(seen.box(0, 0, 4, 3), 0, 2.6);
      put(seen.box(0, 0, 5, 4), 2.6, .3);
    }
  }
  const trees = ground.area < 300 ? 1 : ground.area < 900 ? 2 : 3, spots = ground.places.filter(p => p.room > 2.6), planted: Point[] = [];
  for (let i = 0; i < 40 && planted.length < trees && spots.length; i++) {
    const p = spots[Math.floor(rng() * spots.length)], box = { x: p.x, z: p.z, width: 3, depth: 3 };
    if (planted.some(q => Math.hypot(p.x - q.x, p.z - q.z) < 7) || !clear(box, 1)) continue;
    planted.push(p);
    used.push(standingOn(box));
    for (const { y, width, depth, height, ...looks } of holoTree(0, 1, rng)) put({ x: p.x, z: p.z, width, depth }, y, height, looks);
  }
  return parts;
}

/** The shore across the street from a block: its line as far as a quay is long, seen from the middle of it with the water ahead. */
export function quayside(middle: Point, water: Point[][]) {
  const start = shoreAt(water, middle);
  if (start.far === Infinity) return;
  const points = water[start.body], count = points.length;
  const walk = (dir: 1 | -1) => {
    const line: Point[] = [];
    let from: Point = start, left = QUAY.half;
    for (let i = dir > 0 ? start.edge + 1 : start.edge, steps = 0; steps < count; i += dir, steps++) {
      const to = points[(i % count + count) % count], long = Math.hypot(to.x - from.x, to.z - from.z);
      if (long >= left) return [...line, { x: from.x + (to.x - from.x) * left / long, z: from.z + (to.z - from.z) * left / long }];
      if (long > .01) line.push(to);
      left -= long;
      from = to;
    }
    return line;
  };
  let line = [...walk(-1).reverse(), { x: start.x, z: start.z }, ...walk(1)];
  const ends = [line[0], line[line.length - 1]], long = Math.hypot(ends[1].x - ends[0].x, ends[1].z - ends[0].z);
  if (long < QUAY.half) return;
  let way = { x: (ends[1].x - ends[0].x) / long, z: (ends[1].z - ends[0].z) / long };
  const ahead = frame(start, way).at(0, 6);
  if (!inside(points, ahead)) { way = { x: -way.x, z: -way.z }; line = line.reverse(); }
  const seen = frame(start, way), outs = line.map(p => ({ u: (p.x - start.x) * way.x + (p.z - start.z) * way.z, v: (p.z - start.z) * way.x - (p.x - start.x) * way.z }));
  let across = 0;
  while (across < 200 && inside(points, seen.at(0, across + 2))) across++;
  const vs = outs.map(p => p.v);
  return { ...start, way, line: outs, across, bend: Math.max(...vs) - Math.min(...vs), front: Math.max(...vs), points };
}
type Quayside = NonNullable<ReturnType<typeof quayside>>;

/** The ground a quay with its ship takes up on the water. */
const berth = (q: Quayside): Obstacle => frame(q, q.way).box(0, q.front + QUAY.reach / 2, QUAY.half * 2, QUAY.reach);

/** Containers and a shed on the block. Across the street a quay with two cranes, and a ship alongside. */
export function dock({ ring, ground, rng, id }: Site, q: Quayside): RawBuilding[] {
  const { parts, put } = structure('INDUSTRIAL', id), seen = frame(q, q.way), edge = q.front + QUAY.out, half = QUAY.half;
  const spread = (axis: (p: Point) => number) => { const all = ring.map(axis); return [Math.min(...all), Math.max(...all)]; };
  const [u0, u1] = spread(p => (p.x - q.x) * q.way.x + (p.z - q.z) * q.way.z), [v0, v1] = spread(p => (p.z - q.z) * q.way.x - (p.x - q.x) * q.way.z);
  const stack = (box: Obstacle, y: number, high: number) => { for (let i = 0; i < high; i++) put(box, y + i * BOX.tall, BOX.tall); };
  // The quay goes first, all else hangs on it. Short pieces fill it up to a shore that bends.
  put(seen.box(0, q.front + QUAY.out / 2, half * 2, QUAY.out), 0, QUAY.top);
  const shoreV = (u: number) => {
    for (let i = 1; i < q.line.length; i++) { const a = q.line[i - 1], b = q.line[i]; if ((a.u - u) * (b.u - u) <= 0 && a.u !== b.u) return a.v + (b.v - a.v) * (u - a.u) / (b.u - a.u); }
    return q.line[u < q.line[0].u ? 0 : q.line.length - 1].v;
  };
  for (let u = -half + 1.5; u < half; u += 3) { const v = Math.min(shoreV(u - 1.5), shoreV(u + 1.5)); if (q.front - v > .01) put(seen.box(u, (v + q.front) / 2, 3, q.front - v), 0, QUAY.top); }
  for (let u = -half + 3; u < half; u += 6) put(seen.box(u, edge - .7, .7, .7), QUAY.top, .8, { shape: 'cylinder', polyCount: 5 });

  const shed = (() => {
    for (let v = v0; v < v1; v += 2) for (let u = u0; u < u1; u += 2) { const box = seen.box(u, v, 20, 11); if (ground.fits(box, 2)) return { u, v, box }; }
  })();
  if (shed) {
    put(shed.box, 0, 6.5);
    put(seen.box(shed.u, shed.v, 20, 3.4), 6.5, 1.4);
  }
  // Rows of containers with a lane after every third.
  for (let v = v1 - 2.6, row = 0; v > v0; v -= row++ % 3 === 2 ? 6 : 2.7) for (let u = u0 + 4; u < u1; u += 8.2) {
    const box = seen.box(u, v, BOX.wide, BOX.deep);
    if (ground.fits(box, 2) && !(shed && Math.abs(u - shed.u) < 16 && Math.abs(v - shed.v) < 9.5) && rng() < .86) stack(box, 0, 1 + Math.floor(rng() * 3.4));
  }

  // The hull with a bow, containers on deck and the wheelhouse aft.
  const s = edge + QUAY.ship, deck = 3;
  put(seen.box(-3.5, s, 35, QUAY.beam), 0, deck);
  // Three-sided, so its back is a quarter of its length behind its middle.
  put({ ...seen.box(17, s, QUAY.beam / .866, 12), rotation: seen.turn + Math.PI / 2 }, 0, deck, { shape: 'cylinder', polyCount: 3 });
  for (let u = -10; u < 13; u += 8.2) for (const v of [-2.4, 0, 2.4]) stack(seen.box(u, s + v, BOX.wide, BOX.deep), deck, 1 + Math.floor(rng() * 2.6));
  put(seen.box(-17.6, s, 4, 6.4), deck, 7);
  put(seen.box(-17.6, s, 5, 7.6), deck + 7, 1.6);
  for (const u of [-9, 10]) {
    const top = 15;
    for (const du of [-2.6, 2.6]) for (const v of [edge - 9, edge - 1.6]) put(seen.box(u + du, v, .6, .6), QUAY.top, top);
    put(seen.box(u, edge - 5.3, 6.4, 8.6), top + QUAY.top, .9);
    put(seen.box(u, edge + .5, 1.5, 21), top + QUAY.top + .9, 1.1);
    put(seen.box(u, edge - 5.4, 4, 4.4), top + QUAY.top + 2, 2.6);
  }
  return parts;
}

/** What stands on the blocks by the water that are bare, or have a wide open part: docks on a few, buildings shaped to the corner,
 * and overlooks. One list for each, all from the block as the map draws it. */
export function waterside(walks: Pick<Loop, 'points'>[], profile: WatersideProfile, { buildings, decks, reserved, water, within }: WatersideSurroundings) {
  const bodies = water.map(w => w.points), roads = decks.map(({ x1, z1, x2, z2, width }) => ({ x: (x1 + x2) / 2, z: (z1 + z2) / 2, width: Math.hypot(x2 - x1, z2 - z1) + 2, depth: (width ?? 4) + 3, rotation: Math.atan2(z1 - z2, x2 - x1) }));
  const obstacles: Obstacle[] = [...buildings, ...roads, ...reserved.map(({ x, z, w, d, rotation }) => ({ x, z, width: w, depth: d, rotation }))], tall = buildings.filter(b => b.height > 5 && b.y < 1);
  const sites = walks.flatMap(({ points: ring }, i) => {
    const area = -areaOf(ring);
    if (area < 60 || bodies.some(w => ring.some(p => inside(w, p)) || w.some(p => inside(ring, p)))) return [];
    if (!ring.some(p => bodies.some(w => gap(w, p) < profile.near))) return [];
    const own = buildings.filter(b => inside(ring, b)), bare = !own.length;
    // A park and a monument are meant to have room around them.
    if (own.some(b => b.name === 'PARK' || b.name === 'LANDMARK')) return [];
    const middle = heart(ring);
    if (!within(middle)) return [];
    const ground = openGround(ring, obstacles);
    if (!bare && ground.room < profile.room) return [];
    return [{ ring, ground, middle, bare, id: 'gen_waterside_' + i, rng: stageRng(seedFrom([middle.x, middle.z].map(v => v.toFixed(2)).join('/')), 'waterside') }];
  });

  // Docks on one bare corner in three at most, where the shore is nearly straight and the water wide enough for a ship.
  const taken: Footprint[] = [], quays = new Map<typeof sites[0], Quayside>(), corners = sites.filter(s => s.bare);
  for (const site of corners) {
    if (quays.size >= Math.max(1, Math.floor(corners.length / 3)) || site.ground.area < profile.dock.area) continue;
    const q = quayside(site.middle, bodies);
    if (!q || q.across < profile.dock.across || q.bend > profile.dock.bend) continue;
    if (decks.some(d => pointToSegmentDist(q.x, q.z, d.x1, d.z1, d.x2, d.z2) < profile.dock.bridge)) continue;
    const place = berth(q), print = standingOn(place), { at } = frame(q, q.way);
    const wet = [-1, -.5, 0, .5, 1].every(k => [q.front + 1, q.front + QUAY.reach].every(v => { const p = at(k * QUAY.half, v); return within(p) && inside(q.points, p); }));
    if (!wet || taken.some(t => !apart(t, print)) || buildings.some(b => !apart(standingOn(b), print))) continue;
    taken.push(print);
    quays.set(site, q);
  }

  const roomy = corners.filter(s => !quays.has(s) && Math.min(s.middle.room, s.ground.room) >= profile.plaza).sort((a, b) => b.middle.room - a.middle.room);
  let turn = 0;
  return sites.filter(s => s !== roomy[0]).flatMap(site => {
    const { ring, middle, id } = site, q = quays.get(site), made: { kind: WatersideKind; ring: Point[]; parts: RawBuilding[] }[] = [];
    if (q) return [{ kind: 'dock' as const, ring, parts: dock(site, q) }];
    const near = tall.map(b => ({ far: Math.hypot(b.x - middle.x, b.z - middle.z), height: b.height })).sort((a, b) => a.far - b.far).slice(0, 14).map(b => b.height).sort((a, b) => a - b);
    const height = Math.max(9, (near[Math.floor(near.length / 2)] ?? 12) * 1.15);
    let kind: WatersideKind = site.ground.area < profile.small || turn++ % 2 ? 'overlook' : 'corner', open: Site = site;
    // A large block has room for more after the first. What doesn't fit gives way to the other kind.
    for (let n = 0; n < MOST; n++) {
      if (made.length) {
        const ground = openGround(ring, [...obstacles, ...made.flatMap(m => m.parts)]);
        if (ground.room < profile.room) break;
        open = { ...site, ground, id: id + '_' + n, bare: false };
      }
      const parts = kind === 'corner' ? cornerBuilding(open, height) : overlook(open, bodies);
      if (parts.length) made.push({ kind, ring, parts });
      kind = kind === 'corner' ? 'overlook' : 'corner';
    }
    return made;
  });
}
