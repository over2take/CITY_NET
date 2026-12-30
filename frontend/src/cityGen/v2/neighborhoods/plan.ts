import { normalizeBounds } from '../../bsp';
import { pointToSegmentDist } from '../../../utils/overpassHelpers';
import { stageRng } from '../../rng';
import type { Bounds, RoadSegment, Rng } from '../../types';
import { clipSegmentToBoundary, pointInPolygon, type Polygon } from '../../water';
import { beside, cutRing, distance, gridAngle, gridsApart, heading, lineAlong, middleOf, sidesOf, size, spread,
  type Line, type Point, type Side } from './shapes';

export type NeighborhoodAmount = 'few' | 'normal' | 'many';
export interface Neighborhood {
  sides: Side[];
  /** The way its streets run, within an eighth of a turn. */
  angle: number;
  /** The side its streets line up with, when it is one of its own. */
  anchor?: number;
  /** Beside a river that divides the city: the shore, the land on its own side of it, and its sides carried on past the middle of the river. The water winds,
   * and its streets run up to it wherever it is. */
  bank?: { shore: Point[]; land: Polygon; sides: Side[] };
}
export interface NeighborhoodPlan {
  neighborhoods: Neighborhood[];
  /** The wide streets between them and the street around the city, before water. The main street comes first. */
  streets: RoadSegment[];
  /** Where the wide streets come to the river. Each may go on across from there. */
  landings: Point[];
}
interface NeighborhoodInput {
  bounds: Bounds;
  /** Everything wet. Streets run along it. */
  water: Polygon[];
  /** The water that divides the city, if any does. It is always between two neighborhoods, and the main street crosses it. */
  river?: Polygon;
  /** Whether the main street gets its bridge there. It takes the next best place where it doesn't. */
  bridged?: (main: RoadSegment) => boolean;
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

/** An area with room for two of them, as long and as deep as that takes. In a smaller one there is nothing to tell apart, and a river there would lose its bridge. */
export function roomFor(amount: NeighborhoodAmount, area: Point[]) {
  const across = (of: (p: Point) => number) => Math.max(...area.map(of)) - Math.min(...area.map(of));
  return size(area) >= AREA[amount] * TOO_LARGE && Math.min(across(p => p.x), across(p => p.z)) >= 2 * SHORTEST;
}
/** How long each side of a square one is, to the next ten. */
export const roomNeeded = (amount: NeighborhoodAmount) => Math.ceil(Math.sqrt(AREA[amount] * TOO_LARGE) / 10) * 10;

const roomy = (ring: Side[]) => ring.every((corner, i) => {
  const before = ring[(i || ring.length) - 1], after = ring[(i + 1) % ring.length];
  const between = Math.abs(heading(corner, before) - heading(corner, after));
  return distance(corner, after) > SHORTEST && Math.min(between, 2 * Math.PI - between) > SHARPEST;
});

/** Across the longer way of a ring, near its middle and leaning a little. Farther out it may also stand straight. */
function lineAcross(ring: Side[], rng: Rng, along?: Point, far = 1): Line {
  const longer = along ?? sidesOf(ring).map(({ from, to }) => {
    const long = distance(from, to);
    return { x: (to.x - from.x) / long, z: (to.z - from.z) / long };
  }).reduce((best, way) => spread(ring, way) > spread(ring, best) ? way : best);
  const lean = (rng() < .5 ? -1 : 1) * (far > 1 ? rng() : .5 + rng() * .5) * LEAN, shift = (rng() - .5) * .22 * far * Math.sqrt(size(ring));
  const middle = middleOf(ring), c = Math.cos(lean), s = Math.sin(lean);
  return {
    at: { x: middle.x + longer.x * shift, z: middle.z + longer.z * shift },
    along: { x: -longer.z * c - longer.x * s, z: longer.x * c - longer.z * s },
  };
}

/** The banks of a body of water, from one place where it reaches the edge of the map to the next. */
function banksOf(bounds: Bounds, { points }: Polygon) {
  const { minX, maxX, minZ, maxZ } = normalizeBounds(bounds);
  const out = ({ x, z }: Point) => x < minX + .5 || x > maxX - .5 || z < minZ + .5 || z > maxZ - .5;
  return sidesOf(points).flatMap(({ from, to }, i) => {
    if (!out(from) || out(to)) return [];
    const bank = [from];
    for (let k = i + 1; bank.length === 1 || !out(bank[bank.length - 1]); k++) bank.push(points[k % points.length]);
    return [bank];
  });
}
/** The water that divides a city: the first that reaches the edge of the map in two places. A coast has one bank. */
export const dividingWater = (bounds: Bounds, water: Polygon[]) => water.find(body => banksOf(bounds, body).length > 1);

/** The land on each side of a river, for the parts of the city its middle line makes. */
function landBeside(bounds: Bounds, river: Polygon, middle: Line, rings: readonly Side[][]) {
  const banks = banksOf(bounds, river), off = (bank: Point[]) => bank.reduce((sum, p) => sum + beside(middle, p), 0) / bank.length;
  return rings.map(ring => {
    const at = ring.findIndex(side => !side.width), [start, end, ...corners] = [...ring.slice(at), ...ring.slice(0, at)];
    const way = Math.sign(beside(middle, middleOf(ring))), [bank] = [...banks].sort((a, b) => way * (off(b) - off(a)));
    const along = distance(bank[0], start) < distance(bank[0], end) ? bank : [...bank].reverse();
    return { ring, shore: along, land: { points: [...along, ...corners] } };
  });
}

/** Its sides past the middle of the river, by no more than where they would meet. */
function pastMiddle(sides: Side[], by: number): Side[] {
  const at = sides.findIndex(side => !side.width), count = sides.length, side = (i: number) => sides[(at + i + count) % count];
  const [before, start, end, after] = [side(-1), side(0), side(1), side(2)];
  const on = (from: Point, to: Point, run: number) => { const long = distance(from, to); return { x: to.x + (to.x - from.x) * run / long, z: to.z + (to.z - from.z) * run / long }; };
  const a = on(before, start, 1), b = on(after, end, 1), closing = distance(start, end) - distance(a, b);
  const run = closing > 0 ? Math.min(by, .8 * distance(start, end) / closing) : by;
  return sides.map(s => s === start ? { ...s, ...on(before, start, run) } : s === end ? { ...s, ...on(after, end, run) } : s);
}

/** How slanted a line meets the banks, all of them together. A line that never meets them has no slant to give. */
function slantAt(river: Polygon, line: Line) {
  const met = sidesOf(river.points).filter(({ from, to }) => beside(line, from) >= 0 !== beside(line, to) >= 0);
  return met.length ? met.reduce((sum, { from, to }) =>
    sum + Math.abs((to.x - from.x) * line.along.x + (to.z - from.z) * line.along.z) / distance(from, to), 0) : Infinity;
}

/** Cut the city into neighborhoods with a wide street wherever two meet. */
function divide({ bounds, river, amount, widths, bridged = () => true }: NeighborhoodInput, rng: Rng) {
  const { minX, maxX, minZ, maxZ } = normalizeBounds(bounds);
  const city: Side[] = [[minX, minZ], [maxX, minZ], [maxX, maxZ], [minX, maxZ]].map(([x, z]) => ({ x, z, width: widths.edge }));
  const wide: RoadSegment[] = [];
  let rings = [city], seam = 0, lands: ReturnType<typeof landBeside> = [];
  /** Cut those the line is for. All of them, or none. */
  const tryCut = (those: Side[][], line: Line, width: number) => {
    const cuts = those.map(ring => ({ ring, cut: cutRing(ring, line, { width, seam }) }));
    return cuts.every(({ cut }) => cut?.parts.every(roomy)) ? cuts.map(({ ring, cut }) => ({ ring, ...cut! })) : undefined;
  };
  type Cuts = NonNullable<ReturnType<typeof tryCut>>;
  /** One street along all of a cut. */
  const along = (cuts: Cuts, width: number): RoadSegment => {
    const ends = cuts.flatMap(cut => cut.ends), [a, b] = ends.flatMap(p => ends.map(q => [p, q])).reduce((most, pair) => distance(pair[0], pair[1]) > distance(most[0], most[1]) ? pair : most);
    return { x1: a.x, z1: a.z, x2: b.x, z2: b.z, width };
  };
  const apply = (cuts: Cuts, width: number) => {
    seam++;
    rings = rings.flatMap(ring => cuts.find(cut => cut.ring === ring)?.parts ?? [ring]);
    if (width) wide.push(along(cuts, width));
  };

  const course = river && lineAlong(river.points), banks = course && tryCut(rings, course, 0);
  if (river && banks) {
    apply(banks, 0);
    lands = landBeside(bounds, river, course, rings);
    // One street runs through the whole city, over the river too. It goes where it meets the banks most squarely, near the middle if it
    // gets its bridge there.
    const lines = (far: number) => Array.from({ length: TRIES }, () => lineAcross(city, rng, course.along, far));
    const places = [1, 3].flatMap(far => lines(far).sort((a, b) => slantAt(river, a) - slantAt(river, b)).flatMap(line => { const cuts = tryCut(rings, line, widths.main); return cuts ? [cuts] : []; }));
    const best = places.find(cuts => bridged(along(cuts, widths.main))) ?? places[0];
    if (best) apply(best, widths.main);
  }
  // The largest first. One that can't be cut stays as it is.
  const whole = new Set<Side[]>();
  for (;;) {
    const ring = rings.filter(r => !whole.has(r) && size(r) >= AREA[amount] * TOO_LARGE).sort((a, b) => size(b) - size(a))[0];
    if (!ring) break;
    const width = wide.length ? widths.between : widths.main;
    let cuts: ReturnType<typeof tryCut>;
    // A river that only cuts a corner off has no middle line to divide the city at, but the main street still goes where it gets its bridge.
    for (let i = 0; i < TRIES && !(cuts && (wide.length || !river || bridged(along(cuts, width)))); i++) cuts = tryCut([ring], lineAcross(ring, rng), width) ?? cuts;
    if (cuts) apply(cuts, width);
    else whole.add(ring);
  }
  // The water winds, so those that end at the river go on to its bank.
  const reach = river && course ? Math.max(...river.points.map(p => Math.abs(beside(course, p)))) + 10 : 0;
  const land = (ring: Side[]) => ring.some(s => !s.width) ? lands.find(l => beside(course!, middleOf(l.ring)) > 0 === beside(course!, middleOf(ring)) > 0) : undefined;
  const sides = rings.map(ring => { const own = land(ring); return { ring, bank: own && { shore: own.shore, land: own.land, sides: pastMiddle(ring, reach) } }; });
  const streets = wide.flatMap(street => {
    const ends = [{ x: street.x1, z: street.z1 }, { x: street.x2, z: street.z2 }], at = course ? ends.findIndex(p => Math.abs(beside(course, p)) < .01) : -1;
    if (at < 0 || !lands.length || street.width === widths.main) return [street];
    const tip = ends[at], from = ends[1 - at], long = distance(from, tip), on = { x: tip.x + (tip.x - from.x) * reach / long, z: tip.z + (tip.z - from.z) * reach / long };
    const own = lands.find(l => beside(course!, middleOf(l.ring)) > 0 === beside(course!, from) > 0)!;
    return clipSegmentToBoundary({ x1: from.x, z1: from.z, x2: on.x, z2: on.z, width: street.width }, own.land);
  });
  const landings = lands.flatMap(({ land }) => streets.flatMap(street => clipSegmentToBoundary(street, land)))
    .flatMap(r => [{ x: r.x1, z: r.z1 }, { x: r.x2, z: r.z2 }]).filter(p => sidesOf(river!.points).some(({ from, to }) => pointToSegmentDist(p.x, p.z, from.x, from.z, to.x, to.z) < .1));
  const edge = sidesOf(city).map(({ from, to }) => ({ x1: from.x, z1: from.z, x2: to.x, z2: to.z, width: widths.edge }));
  return { rings: sides, streets: [...streets, ...edge], landings };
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
  if (!width || !depth) return { neighborhoods: [], streets: [], landings: [] };
  const { rings, streets, landings } = divide(input, stageRng(input.seed, 'neighborhoods'));
  const neighborhoods = rings.map(({ ring, bank }) => ({ sides: ring, angle: 0, ...bank && { bank } }));
  direct(neighborhoods, input.water);
  return { neighborhoods, streets, landings };
}
