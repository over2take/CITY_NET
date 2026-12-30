import { pointToSegmentDist } from '../../../utils/overpassHelpers';
import { normalizeBounds } from '../../bsp';
import { stageRng } from '../../rng';
import type { Bounds, RoadSegment, Rng } from '../../types';
import { clipSegmentToBoundary, pointInPolygon } from '../../water';
import type { Neighborhood } from './plan';
import { distance, middleOf, sidesOf, turn, type Point } from './shapes';

interface StreetsInput {
  bounds: Bounds;
  neighborhoods: Neighborhood[];
  /** Where the wide streets come to the river. */
  landings: Point[];
  seed: number;
  /** Streets along the way a neighborhood runs, and those across. */
  widths: { row: number; column: number };
  /** How far apart they are: the larger blocks stand in the middle of the city. */
  blocks: Record<'central' | 'outer', { w: number; d: number }>;
}

/** A block between four corners of a grid, in the frame turned with its neighborhood. */
export interface Cell {
  /** Its neighborhood, and its place in the grid there. */
  owner: number; column: number; row: number;
  x0: number; x1: number; z0: number; z1: number;
  /** Streets on all four sides. */
  whole: boolean;
  /** For one large building or a campus. */
  large: boolean;
}

/** How near the middle counts as central, as a share of the way to the edge. The nearest neighborhood always does. */
const CENTRAL = .45;
/** From a corner of the grid to the wide streets, and to the other sides from one that is on a wide street itself. */
const CLEAR = 24, ON_SIDE = 16;
/** Along a wide street: from its corners, between two streets on the same side, and how near one across the street
 * has to be to meet it there. Any other keeps farther away. */
const CORNER = 26, BETWEEN = 27, MEET = 15, APART = 22;
/** From where a wide street comes to the river, for the road along the bank and a bridge: to a street that meets it, and to one that
 * comes to the river itself. */
const LANDING = 40, BESIDE = 30;
/** A street nearer to the bank than this all along would only run beside the road that is there already. */
const SHORE = 24;
/** How squarely a street meets a wide one, as the sine of the corner. */
const SQUARE = .55;
/** The last block before a wide street may be this much longer than the others. */
const LONGER = 1.45;
const HERE = .02;

/** Evenly from one side, each moved a little and never past its neighbor. The last one is past the end. */
function linesFrom(at: number, low: number, high: number, step: number, rng: Rng) {
  const way = at - low < high - at ? 1 : -1, reach = way > 0 ? high - at : at - low, found = [at];
  for (let run = 0; run < reach; run += step) found.push(at + way * (run + step * (1 + (rng() - .5) * .3)));
  return found.sort((a, b) => a - b);
}
function linesBetween(low: number, high: number, step: number, rng: Rng) {
  const count = Math.max(1, Math.round((high - low) / step)), size = (high - low) / count;
  return Array.from({ length: count + 1 }, (_, i) => low + size * i + (i && i < count ? (rng() - .5) * size * .3 : 0));
}

/** The streets inside each neighborhood, on a grid that runs its own way. Those that reach a wide street meet the ones
 * across it where they nearly do already, and those beside a river end at its bank. Pure, with a stream of its own for each. Other water
 * is still to be cut out. The blocks between them come along. */
export function neighborhoodStreets({ bounds, neighborhoods, landings, seed, widths, blocks }: StreetsInput): { roads: RoadSegment[]; cells: Cell[] } {
  const { width, depth, centerX, centerZ } = normalizeBounds(bounds), radius = Math.max(width, depth) / 2;
  const roads: RoadSegment[] = [], cells: Cell[] = [];
  /** Where streets meet a wide one, from both sides of it. */
  const mouths: { street: number | string; at: Point; owner: number }[] = [];

  const off = neighborhoods.map(({ sides }) => { const { x, z } = middleOf(sides); return Math.hypot(x - centerX, z - centerZ) / radius; });
  const central = Math.max(CENTRAL, ...off.length ? [Math.min(...off)] : []);

  // Every grid that hangs from a wide street has its corners on it before any other street comes to meet them.
  const lay = neighborhoods.map(({ sides: own, bank, angle, anchor }, owner) => {
    const rng = stageRng(seed, 'neighborhood-streets-' + owner), sides = bank?.sides ?? own;
    const { w, d } = blocks[off[owner] <= central ? 'central' : 'outer'];
    // In a frame turned with its streets they run straight.
    const ring = sidesOf(sides.map(side => ({ ...side, ...turn(side, -angle) })));
    const outline = { points: ring.map(({ from }) => from) }, away = (p: Point, i: number) =>
      pointToSegmentDist(p.x, p.z, ring[i].from.x, ring[i].from.z, ring[i].to.x, ring[i].to.z);
    const streetOf = (i: number) => sides[i].seam ?? `edge-${owner}-${i}`;
    const mouthsOn = (street: number | string) => mouths.filter(m => m.street === street && m.owner === owner);
    const shore = bank ? sidesOf(bank.shore).slice(0, -1) : [];
    const offShore = (p: Point) => Math.min(...shore.map(({ from, to }) => pointToSegmentDist(p.x, p.z, from.x, from.z, to.x, to.z)));
    const put = (a: Point, b: Point, width: number) => {
      const p = turn(a, angle), q = turn(b, angle);
      roads.push(...clipSegmentToBoundary({ x1: p.x, z1: p.z, x2: q.x, z2: q.z, width }, bank?.land)
        .filter(r => {
          const ends = [{ x: r.x1, z: r.z1 }, { x: r.x2, z: r.z2 }];
          return ends.every(end => distance(end, p) < HERE || distance(end, q) < HERE || landings.every(l => distance(l, end) > BESIDE))
            && [...ends, { x: (r.x1 + r.x2) / 2, z: (r.z1 + r.z2) / 2 }].some(p => offShore(p) > SHORE);
        }));
    };

    const range = (axis: 'x' | 'z') => [Math.min(...outline.points.map(p => p[axis])), Math.max(...outline.points.map(p => p[axis]))] as const;
    const [left, right] = range('x'), [low, high] = range('z');
    // The grid hangs from the street it lines up with, so that one cuts no block.
    const line = anchor === undefined ? undefined : ring[anchor];
    const along = line && Math.abs(line.from.z - line.to.z) < Math.abs(line.from.x - line.to.x);
    const xs = line && !along ? linesFrom(line.from.x, left, right, w, rng) : linesBetween(left, right, w, rng);
    const zs = line && along ? linesFrom(line.from.z, low, high, d, rng) : linesBetween(low, high, d, rng);

    const sideAt = (p: Point) => ring.findIndex((_, i) => away(p, i) < HERE);
    const inside = (p: Point) => pointInPolygon(outline, p.x, p.z) && ring.every(({ from }, i) => away(p, i) > (from.width ? CLEAR : 4));
    /** 'in' among the blocks, or the side it is on. */
    const corners = xs.map(x => zs.map(z => {
      const p = { x, z };
      if (inside(p)) return 'in' as const;
      const side = sideAt(p);
      return side >= 0 && ring.every((_, i) => i === side || away(p, i) > ON_SIDE) && landings.every(l => distance(turn(l, -angle), p) > LANDING) ? side : undefined;
    }));
    corners.forEach((column, i) => column.forEach((side, j) => {
      if (typeof side === 'number') mouths.push({ street: streetOf(side), at: turn({ x: xs[i], z: zs[j] }, angle), owner });
    }));

    for (let i = 1; i < xs.length; i++) for (let j = 1; j < zs.length; j++) cells.push({
      owner, column: i, row: j, x0: xs[i - 1], x1: xs[i], z0: zs[j - 1], z1: zs[j],
      whole: [corners[i - 1][j - 1], corners[i][j - 1], corners[i - 1][j], corners[i][j]].every(c => c !== undefined), large: off[owner] <= central && (i + j) % 2 === 1,
    });

    /** On from the last corner to the wide street, where there is room for one more corner on it. */
    const reachOut = (p: Point, way: Point, width: number, most: number) => {
      const [hit] = ring.flatMap(({ from, to }, i) => {
        const x = to.x - from.x, z = to.z - from.z, cross = way.x * z - way.z * x;
        if (Math.abs(cross) < 1e-6) return [];
        const run = ((from.x - p.x) * z - (from.z - p.z) * x) / cross, share = ((from.x - p.x) * way.z - (from.z - p.z) * way.x) / cross;
        return run > 0 && share >= 0 && share <= 1 ? [{ i, run, square: Math.abs(cross) / Math.hypot(x, z) }] : [];
      }).sort((a, b) => a.run - b.run);
      if (!hit) return;
      const { from, to } = ring[hit.i], end = { x: p.x + way.x * hit.run, z: p.z + way.z * hit.run };
      // Over the river, and cut off at its bank.
      if (!from.width) { put(p, end, width); return; }
      if (hit.run > most || hit.square < SQUARE || Math.min(distance(end, from), distance(end, to)) < CORNER) return;
      const street = streetOf(hit.i), at = turn(end, angle), mine = mouthsOn(street);
      if (mine.some(m => distance(m.at, at) < BETWEEN)) return;
      const [across] = mouths.filter(m => m.street === street && m.owner !== owner).sort((a, b) => distance(a.at, at) - distance(b.at, at));
      const apart = across ? distance(across.at, at) : Infinity, joins = apart < MEET && mine.every(m => distance(m.at, across.at) >= BETWEEN);
      if (apart < APART && !joins || landings.some(l => distance(l, joins ? across.at : at) < LANDING)) return;
      mouths.push({ street, at: joins ? across.at : at, owner });
      put(p, joins ? turn(across.at, -angle) : end, width);
    };

    return () => corners.forEach((column, i) => column.forEach((here, j) => {
      if (here === undefined) return;
      const p = { x: xs[i], z: zs[j] };
      for (const [di, dj] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const next = corners[i + di]?.[j + dj], width = di ? widths.row : widths.column;
        if (next !== undefined) {
          // Two corners on the same wide street have that street between them.
          if (di + dj > 0 && (here === 'in' || here !== next)) put(p, { x: xs[i + di], z: zs[j + dj] }, width);
        } else if (here === 'in') reachOut(p, { x: di, z: dj }, width, (di ? w : d) * LONGER);
      }
    }));
  });
  lay.forEach(run => run());
  return { roads, cells };
}
