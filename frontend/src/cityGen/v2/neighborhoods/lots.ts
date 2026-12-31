import { pointToSegmentDist } from '../../../utils/overpassHelpers';
import { perimeterLots } from '../../lots';
import { stageRng } from '../../rng';
import type { Block, Obstacle, RoadSegment } from '../../types';
import { pointInPolygon, pointInWater, type Polygon } from '../../water';
import type { SiteGroup } from '../blocks/plazas';
import { apart, footprintOf, standingOn, type Footprint } from '../crossings/clearance';
import type { Neighborhood } from './plan';
import { distance, gridAngle, heading, middleOf, sidesOf, turn, type Point } from './shapes';
import type { Cell } from './streets';

/** Lots that stand the same way, in a frame turned with them so they are straight there. */
export interface LotFrame {
  angle: number;
  blocks: Block[];
  /** The blocks with a street on every side, which alleys, garages and campuses can use. */
  groups: SiteGroup[];
}

interface LotsInput {
  neighborhoods: Neighborhood[];
  cells: Cell[];
  /** Every street as it will be. */
  roads: RoadSegment[];
  sidewalk: number;
  /** What is on the map already, which lots go around. */
  existing: Obstacle[];
  water: Polygon[];
  boundary?: Polygon;
  seed: number;
  /** Ground that something raised takes, a highway above a street or a ramp. */
  reserved?: RoadSegment[];
}

/** From the middle of a street on each side to the lots of a block. */
const VERGE = { x: 5, z: 4.5 };
/** How much more a side gives up to a wide street that runs along it, and which sides do: none, or two that meet. */
const WIDER = 1.6;
const TRIMS = [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]];
/** The least a whole block is across. */
const LEAST = 12;
/** From a sidewalk to a lot, and between two lots that stand different ways. */
const STREET = .4, BETWEEN = .3;
/** How much farther back a row starts where something raised takes the ground beside the street, the least that does. */
const FARTHER = [0, 3.2, 5.5, 8, 11];
/** Along a wide street: from its corners, how wide lots are, how far back the second row starts, and on when none fits. */
const ROW = { from: 6, wide: [13, 11], back: 21, step: 2.5, gap: .6, least: 7 };
/** What is tried at each place there, as a share of the width and how deep. */
const FRONTS = [[1, 19], [1, 14], [.7, 17], [.7, 11], [.5, 10]];
/** What goes in the corners that are left, how finely they are searched, and how far from the middle of a street at most. */
const CORNERS = [[17, 15], [13, 12], [10, 9]], STEP = 3, NEAR = 24, AWAY = .8;

/** Building lots for neighborhoods, once the streets are final: whole blocks as in any city, a straight row along every wide
 * street, and what fits of the blocks a wide street or a bank cuts. No two touch, whichever way they stand. The first frame isn't turned. */
export function neighborhoodLots({ neighborhoods, cells, roads, sidewalk, existing, water, boundary, seed, reserved = [] }: LotsInput): LotFrame[] {
  const frames: LotFrame[] = [{ angle: 0, blocks: [], groups: [] }];
  const frameAt = (angle: number) => {
    let found = frames.find(f => Math.abs(f.angle - angle) < 1e-6);
    if (!found) frames.push(found = { angle, blocks: [], groups: [] });
    return found;
  };
  const reaching = (own: Footprint) => ({ own, reach: Math.hypot(...own.axes.map(a => a.radius)) });
  type Taken = ReturnType<typeof reaching>;
  // Asked millions of times in a large city, so without a square root.
  const near = (o: Taken, p: Point, reach: number) => (o.own.x - p.x) ** 2 + (o.own.z - p.z) ** 2 < (o.reach + reach) ** 2;
  // Streets with their sidewalks, and the edges of the water and of an area drawn by hand.
  const paved = roads.filter(r => Math.hypot(r.x2 - r.x1, r.z2 - r.z1) > .01).map(r => reaching(footprintOf(r, sidewalk + STREET)));
  const rims = (boundary ? [...water, boundary] : water).flatMap(({ points }) => sidesOf(points).filter(({ from, to }) => distance(from, to) > .01)
    .map(({ from, to }) => reaching(footprintOf({ x1: from.x, z1: from.z, x2: to.x, z2: to.z, width: 0 }, STREET))));
  const things = existing.filter(o => Number(o.width) > 0 && Number(o.depth) > 0).map(o => reaching(standingOn(o)));
  const raised = reserved.map(r => reaching(footprintOf(r, 0)));
  const taken: Taken[] = [], fixed = [...paved, ...rims, ...things, ...raised];

  /** A lot as it stands in the city, a little larger all around. */
  const standing = ({ x, z, w, d }: Block, angle: number, more = 0) =>
    reaching(standingOn({ ...turn({ x, z }, angle), width: w + 2 * more, depth: d + 2 * more, rotation: angle }));
  const free = (lot: Block, angle: number, home: Neighborhood, more = BETWEEN, others = taken, around = fixed) => {
    const print = standing(lot, angle), wider = standing(lot, angle, more), { own } = print;
    return pointInPolygon({ points: home.bank?.sides ?? home.sides }, own.x, own.z) && (!home.bank || pointInPolygon(home.bank.land, own.x, own.z)) && !pointInWater(water, own.x, own.z) && (!boundary || pointInPolygon(boundary, own.x, own.z))
      && !around.some(o => near(o, own, print.reach) && !apart(own, o.own)) && !others.some(o => near(o, own, wider.reach) && !apart(wider.own, o.own));
  };
  const siteOf = ({ x0, x1, z0, z1 }: Cell): Block => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0 - 2 * VERGE.x, d: z1 - z0 - 2 * VERGE.z });
  const homeOf = (cell: Cell) => neighborhoods[cell.owner];

  // The street in front takes its own sidewalk off a lot there. A whole block has room for that already.
  const kerbs = [...roads.filter(r => Math.hypot(r.x2 - r.x1, r.z2 - r.z1) > .01).map(r => reaching(footprintOf(r, sidewalk))), ...rims, ...things, ...raised];
  const cut = cells.filter(cell => {
    const home = homeOf(cell), { angle } = home, { x, z, w, d } = siteOf(cell);
    const site = cell.whole && w >= LEAST && d >= LEAST && TRIMS.map(([i, j]): Block => ({
      x: x - i * WIDER / 2, z: z - j * WIDER / 2, w: w - Math.abs(i) * WIDER, d: d - Math.abs(j) * WIDER,
    })).find(option => free(option, angle, home, 0, [], kerbs));
    if (!site) return true;
    const frame = frameAt(angle), first = frame.blocks.length;
    frame.blocks.push(...cell.large ? [site] : perimeterLots(site, stageRng(seed, ['lots', cell.owner, cell.column, cell.row].join('-'))));
    frame.groups.push({ site, first, end: frame.blocks.length });
    taken.push(standing(site, angle));
    return false;
  });

  neighborhoods.forEach((home, owner) => {
    const sides = home.bank?.sides ?? home.sides, rng = stageRng(seed, 'rows-' + owner);
    for (const { from, to } of sidesOf(sides)) {
      if (!from.width) continue;
      // Straight along the street, or straight up and down beside it: the same grid either way.
      const way = heading(from, to), angle = gridAngle(way), frame = frameAt(angle), upright = Math.abs(Math.sin(way - angle)) > .5;
      const start = turn(from, -way), into = Math.sign(turn(middleOf(sides), -way).z - start.z), long = distance(from, to);
      // Only what is near this street can be in the way beside it.
      const [around, others] = [fixed, taken].map(list => list.filter(o => near(o, { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 }, long / 2 + 2 * ROW.back + NEAR)));
      for (const row of [0, 1]) for (let at = ROW.from; at < long - ROW.from;) {
        const wide = ROW.wide[0] + rng() * ROW.wide[1], back = from.width / 2 + sidewalk + STREET + .2 + row * ROW.back;
        const beside = turn({ x: start.x + at, z: start.z }, way);
        const lot = (raised.some(o => near(o, beside, NEAR)) ? FARTHER : [0]).flatMap(more => FRONTS.map(([share, d]): Block => {
          const w = wide * share - ROW.gap, middle = turn({ x: start.x + at + wide * share / 2, z: start.z + into * (back + more + d / 2) }, way - angle);
          return { ...middle, ...upright ? { w: d, d: w } : { w, d }, lot: true };
        })).find(option => Math.min(option.w, option.d) > ROW.least && free(option, angle, home, BETWEEN, others, around));
        if (!lot) { at += ROW.step; continue; }
        others.push(standing(lot, angle));
        taken.push(standing(lot, angle));
        frame.blocks.push(lot);
        at += (upright ? lot.d : lot.w) + ROW.gap + BETWEEN;
      }
    }
  });

  for (const cell of cut) {
    const home = homeOf(cell), { angle } = home, frame = frameAt(angle);
    for (const lot of perimeterLots(siteOf(cell), stageRng(seed, ['lots', cell.owner, cell.column, cell.row].join('-')))) if (free(lot, angle, home)) {
      taken.push(standing(lot, angle));
      frame.blocks.push(lot);
    }
  }
  // Smaller ones in the corners that are left, never far from a street.
  for (const cell of cut) {
    const home = homeOf(cell), { angle } = home, frame = frameAt(angle), { x0, x1, z0, z1 } = cell;
    const middle = turn({ x: (x0 + x1) / 2, z: (z0 + z1) / 2 }, angle), reach = Math.hypot(x1 - x0, z1 - z0) / 2 + NEAR;
    const beside = roads.filter(r => pointToSegmentDist(middle.x, middle.z, r.x1, r.z1, r.x2, r.z2) < reach);
    if (!beside.length) continue;
    const others = taken.filter(o => near(o, middle, reach)), around = fixed.filter(o => near(o, middle, reach));
    for (const [w, d] of CORNERS) for (let x = x0 + w / 2; x < x1 - w / 2; x += STEP) for (let z = z0 + d / 2; z < z1 - d / 2; z += STEP) {
      const lot: Block = { x, z, w, d, lot: true }, p = turn(lot, angle);
      if (!beside.some(r => pointToSegmentDist(p.x, p.z, r.x1, r.z1, r.x2, r.z2) < NEAR) || !free(lot, angle, home, AWAY, others, around)) continue;
      others.push(standing(lot, angle));
      taken.push(standing(lot, angle));
      frame.blocks.push(lot);
    }
  }
  return frames;
}
