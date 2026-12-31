import { pointToSegmentDist } from '../../../utils/overpassHelpers';
import { stageRng } from '../../rng';
import type { Obstacle, RawBuilding, RoadSegment, Rng } from '../../types';
import { pointInPolygon, type Polygon } from '../../water';
import type { Loop } from '../crossings/interchanges';
import { edgesOf, frame, holoTree, toObstacle, type Point } from './blockGround';
import { kit, standing, type Kit, type Part } from './fillers';

/** What stands inside the loops of a highway's ramps. */
export type YardKind = 'trees' | 'works' | 'storage';
export interface Yard { kind: YardKind; parts: RawBuilding[] }

interface YardSurroundings {
  streets: RoadSegment[];
  /** The ground under the raised roads. */
  decks: RoadSegment[];
  buildings: Obstacle[];
  water: Polygon[];
  sidewalk: number;
}

/** What a part of one is called on the map, as the generator's other buildings are. */
const NAMES: Record<YardKind, string> = { trees: 'PARK', works: 'INDUSTRIAL', storage: 'INDUSTRIAL' };
const KINDS = Object.keys(NAMES) as YardKind[];
/** From one tree to the next at least, to what is around them, and how many times a place is tried. */
const TREES = { apart: 4.2, clear: 1.8, tries: 120, size: 1 };
/** Loops farther out than this have their things farther apart, up to so many times. */
const LAID_OUT = { room: 10.5, most: 1.4 };
/** From a raised road or a building to anything here. */
const CLEAR = .4;

/** All three in an order of the city's own. They take turns, so two loops beside each other never have the same and a cloverleaf has every one. */
export function yardKinds(count: number, rng: Rng): YardKind[] {
  const left = [...KINDS], order = KINDS.map(() => left.splice(Math.floor(rng() * left.length), 1)[0]);
  return Array.from({ length: count }, (_, i) => order[i % order.length]);
}

/** One thing in a yard: its middle, the room it takes around that, how it faces and what it is made of. */
type Place = (u: number, v: number, room: number, turn: number, draw: (k: Kit) => void) => void;

const crate = (place: Place, u: number, v: number, high: number, turn: number) => place(u, v, 1, turn, ({ box }) => {
  box(0, 0, 0, 1.3, high, 1.3);
  if (high > 1.5) box(0, high / 2 - .05, 0, 1.4, .1, 1.4);
});

/** Concrete pipes in stacks, gravel, a digger, cable spools, a row of barriers and a few crates. What is farthest out needs a wide loop. */
function works(place: Place, rng: Rng) {
  for (const [u, v, rows, turn] of [[-4.2, .5, 3, 0], [-4.4, 5.8, 2, .5]]) place(u, v, 3.6, turn, ({ pipe }) => {
    // One inside the other and a little longer, so each shows a ring at its ends.
    for (let i = 0; i < rows; i++) for (let j = 0; j < rows - i; j++) for (const [radius, half] of [[.85, 2.5], [.62, 2.53]]) pipe('u', -half, half, .85 + i * 1.48, (j - (rows - 1 - i) / 2) * 1.75, radius, 12);
  });
  for (const [u, v, turn] of [[2.8, -4.2, .4], [-7.2, -3.7, 2]]) place(u, v, 3.2, turn, ({ box }) => {
    box(-.6, 0, -.4, 4.4, 2.1, 4.4, { shape: 'pyramid', sides: 4 });
    box(1.3, 0, .9, 2.8, 1.3, 2.8, { shape: 'pyramid', sides: 4 });
  });
  place(4.4, 1.4, 3.6, rng() * 2, ({ box }) => {
    for (const v of [-1, 1]) box(-1.5, 0, v, 3.2, .8, .6);
    box(-1.8, .8, 0, 2.8, 1, 2);
    box(-1.4, 1.8, -.4, 1.3, 1.2, 1.1);
    box(.5, 2, .5, 3, .35, .4, { tilt: .6 });
    box(2.4, 1.5, .5, 2.4, .3, .35, { tilt: -1 });
    box(2.9, .1, .5, .9, .8, 1.1);
  });
  for (const [u, v] of [[-.4, 5.6], [1.6, 6.4]]) place(u, v, 1.1, rng() * 3, ({ pipe }) => {
    for (const x of [-.55, .55]) pipe('u', x - .075, x + .075, .85, 0, .85, 12);
    pipe('u', -.5, .5, .85, 0, .4);
  });
  for (let i = -2; i <= 2; i++) place(-1 + i * 1.9, -8, 1, 0, ({ box }) => {
    box(0, 0, 0, 1.7, .3, .6);
    box(0, .3, 0, 1.7, .6, .22);
  });
  for (const [u, v, high] of [[-1, -3.2, 1.3], [-.2, 2.6, 1.8], [6.6, -5, 1.8], [7.6, -4, 1.3], [5, 6.4, 1.3]]) crate(place, u, v, high, rng() * .8);
}

/** Containers, some of them stacked, crates and barrels. */
function storage(place: Place, rng: Rng) {
  const long = 6, high = 2.6;
  for (const [u, v, stack, turn] of [[-2.6, -3.6, 2, 0], [-2.4, -.9, 1, .06], [-2.6, 4.2, 1 + Math.floor(rng() * 2), -.12], [2.6, -7.4, 1 + Math.floor(rng() * 2), .1], [-7.6, .8, 2, 1.5]]) place(u, v, 3.2, turn, ({ box }) => {
    for (let i = 0; i < stack; i++) {
      box(0, i * high, 0, long, high, 2.4);
      for (const x of [-1.5, 0, 1.5]) box(x, i * high + .25, 0, .12, 2.1, 2.46);
    }
  });
  for (const [u, v] of [[4, -4], [5.4, -2.6], [4.2, -.8], [5.6, 1], [2.6, 6], [7.2, -1.2], [7.4, 2.6], [1.2, 7.4]]) crate(place, u, v, rng() > .5 ? 1.9 : 1.2, rng() * .8);
  for (const [u, v] of [[3.4, 2.8], [4.3, 3.2], [3.6, 3.9], [4.6, 4.3]]) place(u, v, .5, 0, ({ drum }) => drum(0, 0, 0, .4, 1.15));
}

/** Trees over all of it, none close to another. */
function trees(place: Place, rng: Rng, reach: number) {
  const planted: Point[] = [];
  for (let i = 0; i < TREES.tries; i++) {
    const a = rng() * 2 * Math.PI, far = Math.sqrt(rng()) * reach, x = Math.cos(a) * far, z = Math.sin(a) * far;
    if (planted.some(p => Math.hypot(p.x - x, p.z - z) < TREES.apart)) continue;
    place(x, z, TREES.clear, a, ({ parts }) => {
      planted.push({ x, z });
      for (const { y, width, height, depth, shape, color, name } of holoTree(0, TREES.size, rng)) parts.push({ u: 0, v: 0, y, w: width, h: height, d: depth, shape: shape === 'box' ? undefined : shape as Part['shape'], color, name });
    });
  }
}

/** Trees, a works yard or a storage yard for the ground inside each loop, by the seed. A thing with no room is left out and the others of its yard stay where they are, but a tree may stand somewhere else.
 * One yard is one structure, so a click finds the whole. */
export function loopYards(loops: readonly Loop[], seed: number, { streets, decks, buildings, water, sidewalk }: YardSurroundings): Yard[] {
  const kinds = yardKinds(loops.length, stageRng(seed, 'loop-yards'));
  return loops.flatMap((loop, i): Yard[] => {
    const kind = kinds[i], rng = stageRng(seed, 'loop-yard-' + i), turn = rng() * Math.PI, way = { x: Math.cos(turn), z: -Math.sin(turn) }, { at } = frame(loop, way);
    const near = buildings.filter(b => Math.hypot(b.x - loop.x, b.z - loop.z) < loop.r + Math.hypot(b.width, b.depth) / 2 + 1).map(toObstacle);
    const roads = [...decks.map(r => ({ r, half: (r.width ?? 4) / 2 + CLEAR })), ...streets.map(r => ({ r, half: (r.width ?? 4) / 2 + sidewalk + CLEAR }))];
    const shores = water.flatMap(w => edgesOf(w.points));
    const clear = (p: Point, room: number) => Math.hypot(p.x - loop.x, p.z - loop.z) + room <= loop.r
      && !roads.some(({ r, half }) => pointToSegmentDist(p.x, p.z, r.x1, r.z1, r.x2, r.z2) < half + room)
      && !near.some(far => far(p.x, p.z) < room + CLEAR)
      && !water.some(w => pointInPolygon(w, p.x, p.z)) && !shores.some(([a, b]) => pointToSegmentDist(p.x, p.z, a.x, a.z, b.x, b.z) < room);
    const parts: Part[] = [], apart = kind === 'trees' ? 1 : Math.max(1, Math.min(LAID_OUT.most, loop.r / LAID_OUT.room));
    const place: Place = (u0, v0, room, by, draw) => {
      const u = u0 * apart, v = v0 * apart;
      if (!clear(at(u, v), room)) return;
      const k = kit(), c = Math.cos(by), s = Math.sin(by);
      draw(k);
      for (const p of k.parts) parts.push({ ...p, u: u + p.u * c + p.v * s, v: v - p.u * s + p.v * c, turn: by + (p.turn ?? 0) });
    };
    if (kind === 'works') works(place, rng); else if (kind === 'storage') storage(place, rng); else trees(place, rng, loop.r);
    return parts.length ? [{ kind, parts: standing(parts, NAMES[kind], loop, way, 'gen_loop_' + i) }] : [];
  });
}
