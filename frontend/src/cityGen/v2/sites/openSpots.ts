import { seedFrom, stageRng } from '../../rng';
import type { Block, Obstacle, RawBuilding, RoadSegment } from '../../types';
import type { Polygon } from '../../water';
import type { Loop } from '../roads/regions';
import { areaOf, frame, gap, inside, sidesOf, toObstacle, type Point } from './blockGround';
import { filler, FILLERS, type FillerKind } from './fillers';

type Zone = 'corporate' | 'highend' | 'urban' | 'industrial' | 'slums';
/** What each type of block gets (owner, 2026-12-26). Landing pads and globes only where it is corporate or high end. */
const KINDS: Record<Zone, FillerKind[]> = {
  corporate: ['pad', 'globe', 'tower'],
  highend: ['pad', 'court', 'globe', 'tower'],
  urban: ['court', 'hoops', 'tower'],
  industrial: ['tanks', 'homes'],
  slums: ['homes', 'hoops'],
};
/** At most this many to a city. The others take turns. */
const RARE: Partial<Record<FillerKind, number>> = { tower: 2, globe: 2 };
const ZONES: Record<string, Zone> = { SLUMS: 'slums', INDUSTRIAL: 'industrial', CORPO: 'corporate', URBAN: 'urban', MARKETS: 'urban' };
/** A city block is high end with something this high on it, or a corporate tower this close. */
const HIGH_END = { tall: 60, tower: 20, near: 70 };

/** How finely a block is searched. */
const STEP = 2;
/** The least a spot is across and in all, how many a block has at most, and how much longer than deep one counts as. */
const SPOT = { across: 18, area: 420, most: 3, ratio: 3 };
/** Kept free around it, and along a raised road above. */
const CLEAR = 2.6;
const UNDER = 2.5;
/** No smaller block has the room. */
const BLOCK = 600;
/** How far a pipe goes to the building next door, how high that is at least, and how far in it ends. */
const PIPE = { far: 16, high: 4.5, wide: 1.2, into: 1.2 };
/** Between two that share a long spot. */
const APART = 2;
/** How high an unfinished tower is, by what stands on its block. */
const TOWER = { least: 24, most: 46 };
/** A crane's arm: how far it reaches at most, how far it stays from what is as high, and how low its load hangs. */
const CRANE = { far: 24, clear: 5, hangs: 13, back: .6, behind: 9 };

/** A free place in a block: its middle, the way its longer side runs, and its size. */
interface Spot { x: number; z: number; way: Point; w: number; d: number; ring: Point[] }

interface OpenSpotSurroundings {
  buildings: RawBuilding[];
  /** Raised roads, as the ground below them. */
  decks: RoadSegment[];
  /** Ground that is kept open. */
  reserved: Block[];
  /** The lots that are parks, which stay as they are. */
  parks: Block[];
  water: Polygon[];
  /** The area the city is made in. */
  within: (p: Point) => boolean;
}

const groundOf = ({ x, z, w, d, rotation }: Block): Obstacle => ({ x, z, width: w, depth: d, rotation });

/** The largest rectangle of free cells, long ones counted as less. */
function largest(free: boolean[][]) {
  const across = free[0]?.length ?? 0, high = new Array<number>(across).fill(0);
  let best = { score: 0, i: 0, j: 0, w: 0, d: 0 };
  for (let j = 0; j < free.length; j++) {
    for (let i = 0; i < across; i++) high[i] = free[j][i] ? high[i] + 1 : 0;
    for (let i = 0; i < across; i++) {
      let d = Infinity;
      for (let k = i; k < across && high[k]; k++) {
        d = Math.min(d, high[k]);
        const w = k - i + 1;
        if (Math.min(w, d) * STEP < SPOT.across) continue;
        const score = Math.min(w, d * SPOT.ratio) * Math.min(d, w * SPOT.ratio);
        if (score > best.score) best = { score, i, j: j - d + 1, w, d };
      }
    }
  }
  return best;
}

/** The free places in a block, the largest first, set out along its longest side. */
function spotsIn(ring: Point[], obstacles: Obstacle[], within: (p: Point) => boolean): Spot[] {
  const { way } = sidesOf(ring)[0], { at } = frame({ x: 0, z: 0 }, way), us = ring.map(p => p.x * way.x + p.z * way.z), vs = ring.map(p => p.z * way.x - p.x * way.z);
  const u0 = Math.min(...us), v0 = Math.min(...vs), w = Math.max(...us) - u0, d = Math.max(...vs) - v0, middle = at(u0 + w / 2, v0 + d / 2), reach = Math.hypot(w, d) / 2 + CLEAR;
  const near = obstacles.filter(o => Math.hypot(o.x - middle.x, o.z - middle.z) < reach + Math.hypot(o.width, o.depth) / 2).map(toObstacle);
  const free = Array.from({ length: Math.floor(d / STEP) }, (_, j) => Array.from({ length: Math.floor(w / STEP) }, (_, i) => {
    const p = at(u0 + (i + .5) * STEP, v0 + (j + .5) * STEP);
    return inside(ring, p) && gap(ring, p) > CLEAR && within(p) && near.every(far => far(p.x, p.z) >= CLEAR);
  }));
  const spots: Spot[] = [];
  while (spots.length < SPOT.most) {
    const best = largest(free);
    if (best.score * STEP * STEP < SPOT.area) break;
    spots.push({ ...at(u0 + (best.i + best.w / 2) * STEP, v0 + (best.j + best.d / 2) * STEP), way, w: best.w * STEP, d: best.d * STEP, ring });
    for (let j = best.j - 1; j <= best.j + best.d; j++) for (let i = best.i - 1; i <= best.i + best.w; i++) if (free[j]) free[j][i] = false;
  }
  return spots;
}

/** Never deeper than wide, whichever way the block runs. */
const lengthwise = (s: Spot): Spot => s.w >= s.d ? s : { ...s, way: { x: -s.way.z, z: s.way.x }, w: s.d, d: s.w };
/** Two for one that is far longer than what goes there. */
function shared(s: Spot, long: number): Spot[] {
  if (s.w <= long * 1.35) return [s];
  const { at } = frame(s, s.way);
  return [-1, 1].map(k => lengthwise({ ...s, ...at(k * s.w / 4, 0), w: s.w / 2 - APART }));
}

/** How far it is past each end to a building on the same block that a pipe can run to, with nothing in between. */
function pipeEnds(s: Spot, buildings: RawBuilding[], reserved: Block[]): [number, number] {
  const { at } = frame(s, s.way), reach = s.w / 2 + PIPE.far;
  const near = buildings.filter(b => Math.hypot(b.x - s.x, b.z - s.z) < reach + Math.hypot(b.width, b.depth) / 2).map(b => ({ b, far: toObstacle(b) }));
  const kept = reserved.map(groundOf).map(toObstacle);
  // The pipes run along the middle, or along one side of a spot with a single row of tanks.
  const line = s.d > 20 ? 0 : -s.d / 2 + 2.4;
  const end = (k: number) => {
    for (let i = 0; i < PIPE.far; i++) {
      const across = [-PIPE.wide, 0, PIPE.wide].map(v => at(k * (s.w / 2 + i), line + v));
      if (across.some(p => !inside(s.ring, p) || kept.some(far => far(p.x, p.z) === 0))) return 0;
      const hit = near.filter(({ far }) => across.some(p => far(p.x, p.z) === 0));
      if (!hit.length) continue;
      const [{ b, far }] = hit;
      if (hit.length > 1 || b.y > 0 || b.height < PIPE.high || b.shape === 'sphere' || b.rotation_x || b.rotation_z) return 0;
      if (across.every(p => far(p.x, p.z) === 0)) return i + PIPE.into;
    }
    return 0;
  };
  return [end(-1), end(1)];
}

/** Which way a crane has the most room, and how much, before and behind it. */
function swingFrom(hub: Point, top: number, turn: number, high: RawBuilding[], decks: Obstacle[]) {
  const near = [...high.filter(b => b.y + b.height > top - CRANE.hangs), ...decks].map(b => ({ x: b.x - hub.x, z: b.z - hub.z, r: Math.hypot(b.width, b.depth) / 2 + CRANE.clear })).filter(b => Math.hypot(b.x, b.z) < CRANE.far + b.r);
  let best = { turn: 0, reach: 0 };
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8 + .2, x = Math.cos(a), z = -Math.sin(a);
    let ahead = CRANE.far, behind = CRANE.behind;
    for (const b of near) {
      const along = b.x * x + b.z * z;
      if (Math.abs(b.x * z - b.z * x) >= b.r) continue;
      ahead = Math.min(ahead, along + b.r <= 0 ? CRANE.far : along - b.r);
      behind = Math.min(behind, along - b.r >= 0 ? CRANE.behind : -along - b.r);
    }
    const reach = behind < CRANE.behind ? Math.min(ahead, behind / CRANE.back) : ahead;
    if (reach > best.reach + .5) best = { turn: a - turn, reach };
  }
  return best;
}

/** What stands on the open spots of a finished city, one list for each: of what suits its block, first what the block does not
 * have yet, then what the city has least of.
 * A smaller share leaves some out and changes nothing about the rest. */
export function openSpots(walks: Pick<Loop, 'points'>[], share: number, { buildings, decks, reserved, parks, water, within }: OpenSpotSurroundings) {
  if (share <= 0) return [];
  const roads = decks.map(({ x1, z1, x2, z2, width }): Obstacle => ({ x: (x1 + x2) / 2, z: (z1 + z2) / 2, width: Math.hypot(x2 - x1, z2 - z1) + 2 * UNDER, depth: (width ?? 4) + 2 * UNDER, rotation: Math.atan2(z1 - z2, x2 - x1) }));
  const obstacles: Obstacle[] = [...buildings, ...roads, ...[...reserved, ...parks].map(groundOf)];
  const lots = parks.map(groundOf).map(toObstacle);
  const towers = buildings.filter(b => b.name === 'CORPO' && b.height > HIGH_END.tower), standing = [...buildings], used: Partial<Record<FillerKind, number>> = {};
  const all = walks.flatMap(({ points: ring }, block) => {
    if (-areaOf(ring) < BLOCK || water.some(w => ring.some(p => inside(w.points, p)) || w.points.some(p => inside(ring, p)))) return [];
    const xs = ring.map(p => p.x), zs = ring.map(p => p.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const own = buildings.filter(b => b.x > x0 && b.x < x1 && b.z > z0 && b.z < z1 && inside(ring, b));
    // A monument is meant to have room around it, and so is a plaza or an overlook, which is a park without a lot of its own.
    if (own.some(b => b.name === 'LANDMARK' || b.name === 'PARK' && !lots.some(from => from(b.x, b.z) === 0))) return [];
    const built: Partial<Record<Zone, number>> = {};
    for (const b of own) if (ZONES[b.name]) built[ZONES[b.name]] = (built[ZONES[b.name]] ?? 0) + b.width * b.depth * b.height;
    const zone = (Object.keys(built) as Zone[]).sort((a, b) => built[b]! - built[a]!)[0] ?? 'urban', tall = Math.max(0, ...own.map(b => b.y + b.height));
    return spotsIn(ring, obstacles, within).flatMap(spot => {
      const rich = zone === 'urban' && (tall >= HIGH_END.tall || towers.some(b => Math.hypot(b.x - spot.x, b.z - spot.z) < HIGH_END.near)), kinds = KINDS[rich ? 'highend' : zone];
      return shared(lengthwise(spot), FILLERS[kinds[0]].long).map(s => ({ s, kinds, tall }));
    }).map((spot, n) => ({ ...spot, block, id: `gen_open_${block}_${n}` }));
  });
  const beside = new Map<number, FillerKind[]>();
  const placed = all.flatMap(({ s, kinds, tall, block, id }) => {
    const rng = stageRng(seedFrom([s.x, s.z].map(v => v.toFixed(2)).join('/')), 'open-spots'), rank = rng(), { at, turn } = frame(s, s.way);
    const same = beside.get(block) ?? [], times = (k: FillerKind) => same.filter(b => b === k).length;
    const left = kinds.filter(k => (used[k] ?? 0) < (RARE[k] ?? Infinity)).sort((a, b) => times(a) - times(b) || (used[a] ?? 0) - (used[b] ?? 0));
    for (const kind of left) {
      const parts = filler(kind, used[kind] ?? 0, {
        w: s.w, d: s.d, rng, tall: Math.max(TOWER.least, Math.min(TOWER.most, tall)), ends: kind === 'tanks' ? pipeEnds(s, buildings, [...reserved, ...parks]) : [0, 0],
        swing: (u, v, top) => swingFrom(at(u, v), top, turn, standing, roads),
      }, s, s.way, id);
      if (!parts.length) continue;
      used[kind] = (used[kind] ?? 0) + 1;
      beside.set(block, [...same, kind]);
      standing.push(...parts);
      return [{ kind, rank, parts }];
    }
    return [];
  });
  const kept = new Set([...placed].sort((a, b) => a.rank - b.rank).slice(0, Math.round(share * placed.length)));
  return placed.filter(p => kept.has(p)).map(({ kind, parts }) => ({ kind, parts }));
}
