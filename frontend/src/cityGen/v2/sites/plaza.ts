import { pointToSegmentDist } from '../../../utils/overpassHelpers';
import { createIsBlocked, SpatialGrid } from '../../collision';
import { envelope, polygonEdges } from '../../frontage';
import { generateMonument } from '../../monuments';
import { seedFrom, stageRng } from '../../rng';
import { ALLEY_PAVEMENT_WIDTH, type Block, type Obstacle, type RawBuilding, type RoadSegment } from '../../types';
import { pointInPolygon, type Polygon } from '../../water';
import { apart, standingOn, type Footprint } from '../crossings/clearance';
import type { Loop } from '../roads/regions';

type Point = { x: number; z: number };

/** Half the width of a path, the same as a court's, and where its benches and lamps stand beside it. */
const half = ALLEY_PAVEMENT_WIDTH / 2;
const PATH = { bench: half + .9, lamp: half + .7, first: 5, pitch: 9 };
/** At most this many paths, and planters. */
const MOST = 4;
/** A path stays this far from the ends of a side, and reaches this far onto the sidewalk. */
const CORNER = 6;
const ONTO = 1.4;
/** Two paths point at least 55 degrees apart, and meet a side at 45 or more. */
const SPREAD = Math.cos(55 * Math.PI / 180);
const SQUARE = Math.SQRT1_2;
/** A side may bend this little, in radians, and still be one. */
const STRAIGHT = .05;
const BENCH = { wide: 2.4, deep: .7, tall: .55 };
const LAMP = { post: .2, tall: 4.4, head: { wide: 1.1, deep: .4, tall: .22 } };
/** Up to this size, from the middle. */
const PLANTER = { wide: 7, deep: 3.2, tall: .7 };
const STAND = { wide: 6, deep: 3.4, tall: 2.7, roof: .3, over: .7 };
/** The generator's own holo tree. */
const TREE = { color: '#00ff66', trunk: .4 };
/** The step the monument stands on. */
const STEP = .3;

interface PlazaProfile {
  /** From the middle of a block to its nearest edge. With less there is no plaza. */
  room: number;
  /** Kept free along the edge of the block. */
  margin: number;
}

/** What is already there. */
interface PlazaSurroundings {
  buildings: Obstacle[];
  /** Raised roads, as the ground below them. */
  decks: RoadSegment[];
  /** Ground that is kept open. */
  reserved: Block[];
  water: Polygon[];
  /** The area the city is made in. */
  within: (p: Point) => boolean;
  boundary?: Polygon;
}

const inside = (points: Point[], p: Point) => pointInPolygon({ points }, p.x, p.z);
const edgesOf = (ring: Point[]) => ring.map((a, i) => [a, ring[(i + 1) % ring.length]]);
const gap = (ring: Point[], p: Point) => Math.min(...edgesOf(ring).map(([a, b]) => pointToSegmentDist(p.x, p.z, a.x, a.z, b.x, b.z)));

/** The place in a block farthest from its edge, and how far that is. */
function heart(ring: Point[]) {
  const xs = ring.map(p => p.x), zs = ring.map(p => p.z), x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0, d = Math.max(...zs) - z0, steps = 24;
  let best = { x: 0, z: 0, room: 0 };
  if (Math.min(w, d) <= 0) return best;
  for (let i = 1; i < steps; i++) for (let j = 1; j < steps; j++) {
    const p = { x: x0 + w * i / steps, z: z0 + d * j / steps };
    if (!inside(ring, p)) continue;
    const room = gap(ring, p);
    if (room > best.room) best = { ...p, room };
  }
  return best;
}

/** The straight sides of a block, longest first. The short pieces a corner is rounded with are none. */
function sidesOf(ring: Point[]) {
  const edges = edgesOf(ring).filter(([a, b]) => Math.hypot(b.x - a.x, b.z - a.z) > .01).map(([a, b]) => ({ a, b, way: Math.atan2(b.z - a.z, b.x - a.x) }));
  const bend = (p: number, q: number) => Math.abs(Math.atan2(Math.sin(p - q), Math.cos(p - q)));
  // From a corner on, so no side is counted as two.
  const first = Math.max(0, edges.findIndex((e, i) => bend(e.way, edges[(i + edges.length - 1) % edges.length].way) > STRAIGHT)), sides: typeof edges = [];
  for (let i = 0; i < edges.length; i++) {
    const e = edges[(first + i) % edges.length], last = sides[sides.length - 1];
    if (last && bend(last.way, e.way) <= STRAIGHT) last.b = e.b; else sides.push({ ...e });
  }
  return sides.map(({ a, b }) => {
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    return { a, long, way: { x: (b.x - a.x) / long, z: (b.z - a.z) / long } };
  }).sort((p, q) => q.long - p.long);
}

/** A path from the middle straight to a side, as one of a few well apart. It meets the sidewalk square, or nearly, and never at a corner. */
function pathsOf(ring: Point[], sides: ReturnType<typeof sidesOf>, middle: Point, round: number) {
  const paths: { way: Point; long: number }[] = [];
  for (const { a, long, way } of sides) {
    if (paths.length === MOST || long < CORNER * 2) continue;
    const along = Math.max(CORNER, Math.min(long - CORNER, (middle.x - a.x) * way.x + (middle.z - a.z) * way.z));
    const x = a.x + way.x * along - middle.x, z = a.z + way.z * along - middle.z, reach = Math.hypot(x, z), to = { x: x / reach, z: z / reach };
    if (reach < round + 2 || Math.abs(to.x * way.z - to.z * way.x) < SQUARE || paths.some(p => p.way.x * to.x + p.way.z * to.z > SPREAD)) continue;
    let clear = true;
    for (let s = round; s < reach - half * 1.5; s++) for (const k of [-half, half]) clear &&= inside(ring, { x: middle.x + to.x * s - to.z * k, z: middle.z + to.z * s + to.x * k });
    if (clear) paths.push({ way: to, long: reach });
  }
  return paths;
}

/** One square: a monument, a path to each side with benches and lamps, planters with holo trees between them, and a stand or two.
 * No fences, and no more trees than the planters hold. */
function plaza(ring: Point[], middle: ReturnType<typeof heart>, margin: number, id: string, free: (o: Obstacle) => boolean): RawBuilding[] {
  const rng = stageRng(seedFrom([middle.x, middle.z].map(v => v.toFixed(2)).join('/')), 'plaza');
  const sides = sidesOf(ring), round = Math.min(10, middle.room * .3), parts: RawBuilding[] = [], walks: RawBuilding[] = [];
  /** The ground the square's own things take up. */
  const used: Footprint[] = [];
  /** Places as seen from one, looking along a direction. */
  const from = (o: Point, way: Point) => {
    const turn = Math.atan2(-way.z, way.x), at = (u: number, v: number) => ({ x: o.x + way.x * u - way.z * v, z: o.z + way.z * u + way.x * v });
    return {
      turn, at,
      /** All of it but the monument is one structure, so a click finds the whole square. */
      put: (u: number, v: number, width: number, depth: number, y: number, height: number, more: Partial<RawBuilding> = {}) => {
        if (!y) used.push(standingOn({ ...at(u, v), width, depth, rotation: turn }));
        parts.push({ ...at(u, v), y, width, depth, height, rotation: turn, name: 'PARK', temp_block_id: id, shape: 'box', color: '', has_signage: 0, ...parts.length ? { parent_name: 'ROOT' } : {}, ...more });
      },
      fits: (u: number, v: number, width: number, depth: number) => {
        const place = { ...at(u, v), width, depth, rotation: turn }, print = standingOn(place);
        return [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([i, j]) => {
          const p = at(u + i * width / 2, v + j * depth / 2);
          return inside(ring, p) && gap(ring, p) >= margin;
        }) && used.every(o => apart(print, o)) && free(place);
      },
    };
  };
  const center = from(middle, sides[0].way);
  if (!center.fits(0, 0, round * 2, round * 2)) return [];
  center.put(0, 0, round * 2, round * 2, 0, STEP);

  const paths = pathsOf(ring, sides, middle, round).filter(({ way, long }) => {
    const { at, turn } = from(middle, way);
    return free({ ...at((round + long) / 2, 0), width: long - round, depth: half * 2, rotation: turn });
  });
  // From under the step to a little onto the sidewalk, where the map cuts it off along the edge.
  paths.forEach(({ way, long }, n) => {
    const { at, turn } = from(middle, way);
    walks.push({ ...at((long + ONTO) / 2, 0), y: 0, width: long + ONTO, depth: half * 2, height: .04, rotation: turn, name: 'URBAN', shape: 'court_walk', color: '', has_signage: 0, temp_block_id: id + '_walk_' + n });
  });
  for (const { way, long } of paths) {
    const { put, fits } = from(middle, way);
    for (let s = round + PATH.first, i = 0; s < long - 2; s += PATH.pitch, i++) {
      for (const k of [-1, 1]) if (fits(s, k * PATH.bench, BENCH.wide, BENCH.deep)) put(s, k * PATH.bench, BENCH.wide, BENCH.deep, 0, BENCH.tall);
      const u = s + PATH.pitch / 2, v = (i % 2 ? 1 : -1) * PATH.lamp, { head } = LAMP;
      if (!fits(u, v, head.wide, head.wide)) continue;
      put(u, v, LAMP.post, LAMP.post, 0, LAMP.tall);
      put(u, v, head.deep, head.wide, LAMP.tall, head.tall);
    }
  }

  // The roomiest places between the paths, one after another.
  const spots: (Point & { room: number })[] = [], xs = ring.map(p => p.x), zs = ring.map(p => p.z), places: typeof spots = [];
  for (let x = Math.min(...xs) + 2; x < Math.max(...xs); x += 2) for (let z = Math.min(...zs) + 2; z < Math.max(...zs); z += 2) {
    if (!inside(ring, { x, z })) continue;
    const beside = paths.map(({ way, long }) => pointToSegmentDist(x, z, middle.x, middle.z, middle.x + way.x * long, middle.z + way.z * long) - half - 2.4);
    const room = Math.min(gap(ring, { x, z }) - margin, Math.hypot(x - middle.x, z - middle.z) - round * 1.42 - 2, ...beside);
    if (room >= 2) places.push({ x, z, room });
  }
  while (spots.length < MOST) {
    const best = places.reduce<typeof places[0] | undefined>((m, p) => {
      const room = Math.min(p.room, ...spots.map(s => (Math.hypot(p.x - s.x, p.z - s.z) - 4) / 2));
      return room >= Math.max(2, (m?.room ?? 0) + 1e-9) ? { ...p, room } : m;
    }, undefined);
    if (!best) break;
    spots.push(best);
  }
  spots.forEach((spot, n) => {
    const { put, fits } = from(spot, sides[0].way), { room } = spot, w = Math.min(PLANTER.wide, room * .75), d = Math.min(PLANTER.deep, room * .4);
    if (!fits(0, 0, w * 2, d * 2)) return;
    put(0, 0, w * 2, d * 2, 0, PLANTER.tall);
    for (const [k, size] of w > 3 ? [[-.5, 1.5], [.5, 1.3]] : [[0, 1.3]]) {
      const tall = (2 + rng() * 2.5) * size, wide = (1.5 + rng()) * size, crown = (2 + rng() * 1.5) * size, shape = rng() > .5 ? 'pyramid' : 'box';
      put(k * w, 0, TREE.trunk, TREE.trunk, PLANTER.tall, tall, { shape: 'cylinder', color: TREE.color });
      put(k * w, 0, wide, wide, PLANTER.tall + tall, crown, { shape, color: TREE.color, name: 'HOLOTREE_CANOPY' });
    }
    const { wide, deep, tall, roof, over } = STAND, back = d + over + deep / 2 + 1.5, stand = n < 2 && room > 7 && [1, -1].find(k => fits(0, k * back, wide + over * 2, deep + over * 2));
    if (stand) {
      put(0, stand * back, wide, deep, 0, tall);
      put(0, stand * back, wide + over * 2, deep + over * 2, tall, roof);
    }
    if (room > 5) for (const k of [-1, 1]) if (fits(0, k * (d + 1.2), BENCH.wide, BENCH.deep)) put(0, k * (d + 1.2), BENCH.wide, BENCH.deep, 0, BENCH.tall);
  });

  const monument: RawBuilding[] = [];
  generateMonument({ x: middle.x, z: middle.z, w: round * 2, d: round * 2 }, round * 1.6, monument, rng);
  return [...parts, ...walks, ...monument.map(p => ({ ...p, y: p.y + STEP, name: 'LANDMARK', temp_block_id: id + '_monument', has_signage: 0 }))];
}

/** A square on every block that is still empty and has the room, one list for each. From the edge of the block as the map draws
 * it, which is a loop of the sidewalks: on a bent block a shape made from its corners would cut across the street. */
export function plazas(walks: Loop[], { room, margin }: PlazaProfile, { buildings, decks, reserved, water, within, boundary }: PlazaSurroundings): RawBuilding[][] {
  const taken = new SpatialGrid(buildings.map(envelope));
  for (const { x, z, w, d } of reserved) taken.add({ x, z, width: w, depth: d });
  const blocked = createIsBlocked(taken, [...decks, ...polygonEdges(water, boundary)], true, water, boundary);
  const free = (o: Obstacle) => {
    const box = envelope(o);
    return !blocked(box.x, box.z, box.width, box.depth, .3);
  };
  const area = (ring: Point[]) => edgesOf(ring).reduce((sum, [a, b]) => sum + a.x * b.z - b.x * a.z, 0) / 2;
  return walks.map(l => l.points).filter(ring => {
    // Around a block the streets are on the outside. No smaller one has the room, however it is shaped.
    if (area(ring) > -Math.PI * room ** 2) return false;
    const xs = ring.map(p => p.x), zs = ring.map(p => p.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    return !buildings.some(b => b.x > x0 && b.x < x1 && b.z > z0 && b.z < z1 && inside(ring, b));
  }).flatMap((ring, i) => {
    const middle = heart(ring);
    if (middle.room < room || !within(middle)) return [];
    const parts = plaza(ring, middle, margin, 'gen_plaza_' + i, free);
    return parts.length ? [parts] : [];
  });
}
