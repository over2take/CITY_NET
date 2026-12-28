import { parseOverpassPoints, sampleOverpassPath } from '../../../utils/overpassHelpers';
import { LEG, overpassLegs } from '../../../utils/overpassLook';
import { createIsBlocked, SpatialGrid } from '../../collision';
import { envelope, polygonEdges } from '../../frontage';
import { seedFrom, stageRng } from '../../rng';
import type { Block, Obstacle, OverpassSpec, RawBuilding, RoadSegment } from '../../types';
import type { Polygon } from '../../water';
import { apart, footprintOf, standingOn } from '../crossings/clearance';
import type { Ramp } from '../crossings/ramp';

/** A stall and how far its awning leans out over the front, which is where its counter stands. */
const STALL = { wide: 3.6, deep: 2, tall: 2, taller: .7 };
const AWNING = { wide: 3.8, out: 1.1, drop: .5, thick: .1 };
const COUNTER = { wide: 2.8, deep: .5, tall: .8, out: .6 };
const COUNTERS = .5;

interface MarketProfile {
  /** Along the raised road, from the middle of the street to its first stall and at most its last, and from one to the next. */
  from: number;
  to: number;
  pitch: number;
  /** From the middle of the raised road to the middle of a row, the first where it's best. */
  rows: number[];
  /** The part of its places that have a stall. */
  share: number;
  /** Fewer than this are no market. */
  least: number;
  sidewalk: number;
  /** A stall stands under a ramp only where that is at least this high. */
  headroom: number;
}

/** What is already there. */
interface MarketSurroundings {
  streets: RoadSegment[];
  /** Raised roads with the lanes they have on the map, as their legs depend on those. */
  decks: OverpassSpec[];
  buildings: Obstacle[];
  /** Ground that is kept open. */
  reserved: Block[];
  water: Polygon[];
  boundary?: Polygon;
}

/** The middle of a raised road, evenly spaced. */
const pathOf = ({ points, height, ramp_length, ramp_length_start, ramp_length_end }: OverpassSpec) =>
  sampleOverpassPath(points, { height, rampLength: ramp_length, rampLengthStart: ramp_length_start, rampLengthEnd: ramp_length_end });

/** The ground under the low end of a ramp, up to where it is high enough. */
function lowEnd({ deck }: Ramp, headroom: number): RoadSegment {
  const path = pathOf(deck), foot = path[path.length - 1], clear = path[path.findIndex(p => p.y < headroom) - 1];
  return { x1: foot.x, z1: foot.z, x2: clear.x, z2: clear.z, width: deck.width };
}

/** The ground under every leg, each where the map draws it. */
function legsOf(decks: OverpassSpec[], streets: RoadSegment[]) {
  const rows = decks.map((deck, id) => ({ id, ...deck }));
  return rows.flatMap(row => {
    const { width } = row, lanes = parseOverpassPoints(row.points)[0]?.look?.lanes;
    if (!lanes) return [];
    const path = pathOf(row), a = path[0], b = path[path.length - 1], length = Math.hypot(b.x - a.x, b.z - a.z), x = (b.x - a.x) / length, z = (b.z - a.z) / length;
    const { side, at } = overpassLegs(path, width, streets, rows.filter(o => o !== row), lanes);
    return at.flatMap(s => (side ? [-side, side] : [0]).map(out => standingOn({
      x: a.x + x * s - z * out, z: a.z + z * s + x * out, width: LEG.size, depth: LEG.size, rotation: Math.atan2(-z, x),
    })));
  });
}

/** A market between a raised road and each of its ramps: one straight row of stalls that face the street below. Each stall is a building of its own.
 * A place where something else stands has none, and a ramp with too few places has no market. */
export function rampMarkets(ramps: Ramp[], strip: RoadSegment, { from, to, pitch, rows, share, least, sidewalk, headroom }: MarketProfile,
  { streets, decks, buildings, reserved, water, boundary }: MarketSurroundings): RawBuilding[][] {
  const long = Math.hypot(strip.x2 - strip.x1, strip.z2 - strip.z1), way = { x: (strip.x2 - strip.x1) / long, z: (strip.z2 - strip.z1) / long };
  const taken = new SpatialGrid(buildings.map(envelope));
  for (const { x, z, w, d } of reserved) taken.add({ x, z, width: w, depth: d });
  const blocked = createIsBlocked(taken, polygonEdges(water, boundary), true, water, boundary);
  // Its low end is closed down to the ground. Where that is higher there is room under it.
  const solid = [...legsOf(decks, streets), ...streets.map(r => footprintOf(r, sidewalk)), ...ramps.map(r => footprintOf(lowEnd(r, headroom), .2))];

  return ramps.flatMap(({ link, ground }, i) => {
    const s = (link.x1 - strip.x1) * way.x + (link.z1 - strip.z1) * way.z, side = Math.sign((link.z1 - strip.z1) * way.x - (link.x1 - strip.x1) * way.z);
    const along = Math.sign((ground.x2 - ground.x1) * way.x + (ground.z2 - ground.z1) * way.z), away = { x: -side * way.z, z: side * way.x };
    // Its front is toward the raised road.
    const yaw = Math.atan2(-away.x, -away.z);
    const at = (u: number, v: number) => ({ x: strip.x1 + way.x * (s + along * u) + away.x * v, z: strip.z1 + way.z * (s + along * u) + away.z * v });
    const places = Array.from({ length: Math.floor((to - from) / pitch) + 1 }, (_, k) => from + pitch * k);
    const fits = (u: number, v: number) => {
      // With its awning.
      const area = { ...at(u, v - AWNING.out / 2), width: AWNING.wide, depth: STALL.deep + AWNING.out, rotation: yaw }, box = envelope(area), print = standingOn(area);
      return !blocked(box.x, box.z, box.width, box.depth, .3) && solid.every(o => apart(print, o));
    };
    const free = rows.map(v => places.map(u => fits(u, v))), count = (row: boolean[]) => row.filter(Boolean).length;
    const most = Math.max(...free.map(count)), row = free.findIndex(r => count(r) === most);

    const rng = stageRng(seedFrom([link.x1, link.z1, link.x2, link.z2].join('/')), 'ramp-market');
    const stalls = places.flatMap((u, k) => {
      const wanted = rng() < share, tall = STALL.tall + STALL.taller * rng(), counter = rng() < COUNTERS;
      return wanted && free[row][k] ? [{ u, k, tall, counter }] : [];
    });
    if (stalls.length < least) return [];
    return [stalls.flatMap(({ u, k, tall, counter }) => {
      const part = (z: number, y: number, width: number, depth: number, height: number, more = {}): RawBuilding => {
        const { x: px, z: pz } = at(u, rows[row] - z);
        return { x: px, z: pz, y, width, depth, height, rotation: yaw, name: 'MARKETS', temp_block_id: 'gen_stall_' + i + '_' + k, shape: 'box', color: '', has_signage: 0, ...more };
      };
      const front = STALL.deep / 2, slope = Math.atan2(AWNING.drop, AWNING.out);
      return [
        part(0, 0, STALL.wide, STALL.deep, tall),
        part(front + AWNING.out / 2, tall - AWNING.drop / 2 - AWNING.thick / 2, AWNING.wide, Math.hypot(AWNING.out, AWNING.drop), AWNING.thick, { rotation_x: slope, parent_name: 'ROOT' }),
        ...counter ? [part(front + COUNTER.out, 0, COUNTER.wide, COUNTER.deep, COUNTER.tall, { parent_name: 'ROOT' })] : [],
      ];
    })];
  });
}
