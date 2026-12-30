import { normalizeBounds } from '../../bsp';
import { pointToSegmentDist } from '../../../utils/overpassHelpers';
import { stageRng } from '../../rng';
import type { Bounds, RoadSegment, Rng } from '../../types';
import { pointInPolygon, type Polygon } from '../../water';
import { beside, cutRing, distance, gridAngle, gridsApart, heading, lineAlong, middleOf, sidesOf, size, spread,
  type Line, type Point, type Side } from './shapes';

export type NeighborhoodAmount = 'few' | 'normal' | 'many';
export interface Neighborhood {
  sides: Side[];
  /** The way its streets run, within an eighth of a turn. */
  angle: number;
  /** The side its streets line up with, when it is one of its own. */
  anchor?: number;
}
export interface NeighborhoodPlan {
  neighborhoods: Neighborhood[];
  /** The wide streets between them and the street around the city, before water. The main street comes first. */
  streets: RoadSegment[];
}
interface NeighborhoodInput {
  bounds: Bounds;
  /** Everything wet. Streets run along it. */
  water: Polygon[];
  /** The water that divides the city, if any does. It is always between two neighborhoods, and the main street crosses it. */
  river?: Polygon;
  amount: NeighborhoodAmount;
  widths: { main: number; between: number; edge: number };
  seed: number;
}

/** About how much ground one takes. One is divided again while it has nearly half as much more. */
const AREA = { few: 125000, normal: 54000, many: 36000 };
const TOO_LARGE = 1.45;
/** Wide streets lean up to 20 degrees, and never less than half of that. */
const LEAN = 20 * Math.PI / 180;
/** Room for streets of its own: no short side, and no corner sharper than 50 degrees. */
const SHORTEST = 70, SHARPEST = 50 * Math.PI / 180;
const TRIES = 24;
/** Next door has streets that run at least this much another way, where one of its own sides or a turn allows it. */
const DIFFERENT = .1;
/** Enough of a bank to run streets along. */
const BANK = 90;

const roomy = (ring: Side[]) => ring.every((corner, i) => {
  const before = ring[(i || ring.length) - 1], after = ring[(i + 1) % ring.length];
  const between = Math.abs(heading(corner, before) - heading(corner, after));
  return distance(corner, after) > SHORTEST && Math.min(between, 2 * Math.PI - between) > SHARPEST;
});

/** Across the longer way of a ring, near its middle and leaning a little. */
function lineAcross(ring: Side[], rng: Rng, along?: Point): Line {
  const longer = along ?? sidesOf(ring).map(({ from, to }) => {
    const long = distance(from, to);
    return { x: (to.x - from.x) / long, z: (to.z - from.z) / long };
  }).reduce((best, way) => spread(ring, way) > spread(ring, best) ? way : best);
  const lean = (rng() < .5 ? -1 : 1) * (.5 + rng() * .5) * LEAN, shift = (rng() - .5) * .22 * Math.sqrt(size(ring));
  const middle = middleOf(ring), c = Math.cos(lean), s = Math.sin(lean);
  return {
    at: { x: middle.x + longer.x * shift, z: middle.z + longer.z * shift },
    along: { x: -longer.z * c - longer.x * s, z: longer.x * c - longer.z * s },
  };
}

/** How slanted a line meets the banks, all of them together. A line that never meets them has no slant to give. */
function slantAt(river: Polygon, line: Line) {
  const met = sidesOf(river.points).filter(({ from, to }) => beside(line, from) >= 0 !== beside(line, to) >= 0);
  return met.length ? met.reduce((sum, { from, to }) =>
    sum + Math.abs((to.x - from.x) * line.along.x + (to.z - from.z) * line.along.z) / distance(from, to), 0) : Infinity;
}

/** Cut the city into neighborhoods with a wide street wherever two meet. */
function divide({ bounds, river, amount, widths }: NeighborhoodInput, rng: Rng) {
  const { minX, maxX, minZ, maxZ } = normalizeBounds(bounds);
  const city: Side[] = [[minX, minZ], [maxX, minZ], [maxX, maxZ], [minX, maxZ]].map(([x, z]) => ({ x, z, width: widths.edge }));
  const wide: RoadSegment[] = [];
  let rings = [city], seam = 0;
  /** Cut those the line is for. All of them, or none. */
  const tryCut = (those: Side[][], line: Line, width: number) => {
    const cuts = those.map(ring => ({ ring, cut: cutRing(ring, line, { width, seam }) }));
    return cuts.every(({ cut }) => cut?.parts.every(roomy)) ? cuts.map(({ ring, cut }) => ({ ring, ...cut! })) : undefined;
  };
  const apply = (cuts: NonNullable<ReturnType<typeof tryCut>>, width: number) => {
    seam++;
    rings = rings.flatMap(ring => cuts.find(cut => cut.ring === ring)?.parts ?? [ring]);
    if (width) for (const { ends: [a, b] } of cuts) wide.push({ x1: a.x, z1: a.z, x2: b.x, z2: b.z, width });
  };

  const course = river && lineAlong(river.points), banks = course && tryCut(rings, course, 0);
  if (banks) {
    apply(banks, 0);
    // One street runs through the whole city, over the river too. It goes where it meets the banks most squarely.
    const lines = Array.from({ length: TRIES }, () => lineAcross(city, rng, course.along));
    const best = lines.map(line => ({ cuts: tryCut(rings, line, widths.main), slant: slantAt(river, line) }))
      .filter(({ cuts }) => cuts).sort((a, b) => a.slant - b.slant)[0];
    if (best?.cuts) apply(best.cuts, widths.main);
  }
  // The largest first. One that can't be cut stays as it is.
  const whole = new Set<Side[]>();
  for (;;) {
    const ring = rings.filter(r => !whole.has(r) && size(r) >= AREA[amount] * TOO_LARGE).sort((a, b) => size(b) - size(a))[0];
    if (!ring) break;
    const width = wide.length ? widths.between : widths.main;
    let cuts: ReturnType<typeof tryCut>;
    for (let i = 0; i < TRIES && !cuts; i++) cuts = tryCut([ring], lineAcross(ring, rng), width);
    if (cuts) apply(cuts, width);
    else whole.add(ring);
  }
  const edge = sidesOf(city).map(({ from, to }) => ({ x1: from.x, z1: from.z, x2: to.x, z2: to.z, width: widths.edge }));
  return { rings, streets: [...wide, ...edge] };
}

/** Both have a stretch of the same cut. */
const nextDoor = (a: Neighborhood, b: Neighborhood) => sidesOf(a.sides).some(p => sidesOf(b.sides).some(q => {
  if (p.from.seam === undefined || p.from.seam !== q.from.seam) return false;
  const long = distance(p.from, p.to), along = { x: (p.to.x - p.from.x) / long, z: (p.to.z - p.from.z) / long };
  const [from, to] = [q.from, q.to].map(o => (o.x - p.from.x) * along.x + (o.z - p.from.z) * along.z).sort((m, n) => m - n);
  return Math.min(long, to) - Math.max(0, from) > 1;
}));

/** The way its water runs, when it has enough of a bank. Where water runs off the map, the map's edge is no bank. */
function alongWater(water: Polygon[], sides: Side[]) {
  const edge = sidesOf(sides).filter(({ from }) => from.seam === undefined);
  const bank = water.flatMap(({ points }) => sidesOf(points).flatMap(({ from, to }) => {
    const steps = Math.max(1, Math.ceil(distance(from, to) / 8));
    return Array.from({ length: steps }, (_, i) => ({ x: from.x + (to.x - from.x) * i / steps, z: from.z + (to.z - from.z) * i / steps }));
  })).filter(p => pointInPolygon({ points: sides }, p.x, p.z)
    && edge.every(({ from, to }) => pointToSegmentDist(p.x, p.z, from.x, from.z, to.x, to.z) > 1));
  const { along } = lineAlong(bank);
  return spread(bank, along) > BANK ? gridAngle(heading({ x: 0, z: 0 }, along)) : undefined;
}

/** Its streets run along its water, or line up with one of its own wide streets, and another way than next door's. */
function direct(all: Neighborhood[], water: Polygon[]) {
  const done: Neighborhood[] = [];
  for (const one of [...all].sort((a, b) => size(b.sides) - size(a.sides))) {
    const wet = alongWater(water, one.sides), near = done.filter(other => nextDoor(one, other));
    const apart = (angle: number) => Math.min(LEAN * .8, ...near.map(other => gridsApart(other.angle, angle)));
    done.push(one);
    if (wet !== undefined) { one.angle = wet; continue; }
    const own = sidesOf(one.sides).flatMap(({ from, to }, anchor) => {
      if (!from.width) return [];
      const angle = gridAngle(heading(from, to));
      return [{ anchor, angle, score: apart(angle) * 200 + distance(from, to) * .06 + (from.seam === undefined ? 0 : 18) }];
    }).sort((a, b) => b.score - a.score)[0];
    if (own && apart(own.angle) >= DIFFERENT) { one.angle = own.angle; one.anchor = own.anchor; continue; }
    // Each of its sides runs the way next door's streets do, so it turns away from all of them.
    one.angle = near.flatMap(other => [1, -1, .6, -.6].map(k => gridAngle(other.angle + k * LEAN)))
      .reduce((best, angle) => apart(angle) > apart(best) ? angle : best, one.angle);
  }
}

/** Where the neighborhoods of a city are and which way the streets of each run. Pure, with a random stream of its own,
 * so turning them on changes no other stage's draws. */
export function planNeighborhoods(input: NeighborhoodInput): NeighborhoodPlan {
  const { width, depth } = normalizeBounds(input.bounds);
  if (!width || !depth) return { neighborhoods: [], streets: [] };
  const { rings, streets } = divide(input, stageRng(input.seed, 'neighborhoods'));
  const neighborhoods = rings.map(sides => ({ sides, angle: 0 }));
  direct(neighborhoods, input.water);
  return { neighborhoods, streets };
}
