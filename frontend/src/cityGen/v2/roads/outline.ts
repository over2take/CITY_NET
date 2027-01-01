import type { RoadSegment } from '../../types';
import { distance, type Point } from './network';
import { combine, smooth, type Loop, type Shape } from './regions';

/** Space kept past the sidewalk. Land between two roads that is narrower than two
 * sidewalks and this becomes street. */
const SPARE = .4;
/** Ends this close are one junction. */
const TOUCH = .5;
/** How much more a curb is rounded where both of its sides have room. */
const CORNER = 1.6;
/** A change of width takes this many times the difference. */
const TAPER = 4;
/** Streets that leave a junction this close in direction lie on top of each other. */
const SAME = .05;
/** How far a bridge is cut into its street, so the edge between them is the bridge's own. */
const BITE = .004;
const STEP = Math.PI / 12;

type Arm = Point & { half: number };
type Strip = { a: Point; b: Point; half: number };

const turn = (u: Point, v: Point) => Math.atan2(u.x * v.z - u.z * v.x, u.x * v.x + u.z * v.z);
const heading = (a: Point, b: Point) => {
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  return { x: (b.x - a.x) / length, z: (b.z - a.z) / length, length };
};
/** From p, `along` a direction and `left` of it. */
const from = (p: Point, d: Point, along: number, left: number) =>
  ({ x: p.x + along * d.x - left * d.z, z: p.z + along * d.z + left * d.x });
const rotate = (d: Point, t: number) =>
  ({ x: d.x * Math.cos(t) - d.z * Math.sin(t), z: d.x * Math.sin(t) + d.z * Math.cos(t) });

/** The other streets at p, for one that leaves along `out`. A street that passes through
 * leaves in both directions. One that lies on top of this one doesn't count. */
function armsAt(p: Point, out: Point, own: Strip, all: Strip[]): Arm[] {
  return all.flatMap(s => {
    if (s === own) return [];
    const d = heading(s.a, s.b);
    const along = (p.x - s.a.x) * d.x + (p.z - s.a.z) * d.z, off = (p.z - s.a.z) * d.x - (p.x - s.a.x) * d.z;
    if (Math.abs(off) >= TOUCH || along <= -TOUCH || along >= d.length + TOUCH) return [];
    return [
      ...along >= TOUCH ? [{ x: -d.x, z: -d.z, half: s.half }] : [],
      ...along <= d.length - TOUCH ? [{ x: d.x, z: d.z, half: s.half }] : [],
    ].filter(arm => Math.abs(turn(out, arm)) > SAME);
  });
}

/** How far the street goes on from p in a straight line, piece by piece. */
function onward(p: Point, d: Point, all: Strip[]): number {
  let far = 0, step = Infinity;
  while (step >= TOUCH) {
    const q = from(p, d, far, 0);
    step = Math.max(0, ...all.flatMap(s => [[s.a, s.b], [s.b, s.a]]).map(([a, b]) => {
      const h = heading(a, b), along = (q.x - a.x) * h.x + (q.z - a.z) * h.z, off = (q.z - a.z) * h.x - (q.x - a.x) * h.z;
      return Math.abs(turn(d, h)) < SAME && Math.abs(off) < TOUCH && along > -TOUCH ? h.length - along : 0;
    }));
    far += step;
  }
  return far;
}

/** Keep the part of a shape on the left of a line. */
function trim(points: Point[], p: Point, d: Point): Point[] {
  const left = (q: Point) => d.x * (q.z - p.z) - d.z * (q.x - p.x);
  return points.flatMap((a, i) => {
    const b = points[(i + 1) % points.length], u = left(a), v = left(b), t = u / (u - v);
    return [...u >= 0 ? [a] : [], ...u * v < 0 ? [{ x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z) }] : []];
  });
}

const strips = (roads: RoadSegment[], margin: number): Strip[] =>
  roads.map(r => ({ a: { x: r.x1, z: r.z1 }, b: { x: r.x2, z: r.z2 }, half: (r.width ?? 4) / 2 + margin }))
    .filter(({ a, b }) => distance(a, b) >= TOUCH);

/** What a bridge takes away where its street ends: its own width, and nothing beside it. The
 * sidewalk goes around the end as it does at any other, and stops at the side of the bridge.
 * If the bridge has a sidewalk, the street's own ends square against it. */
function mouths(roads: RoadSegment[], margin: number, open: (p: Point) => boolean | 'walk'): Shape[] {
  const all = strips(roads, 0);
  return all.flatMap(s => {
    const d = heading(s.a, s.b), back = { x: -d.x, z: -d.z };
    return ([[s.a, d], [s.b, back]] as const).filter(([p, out]) => open(p) && !armsAt(p, out, s, all).length).map(([p, out]) => {
      const half = open(p) === 'walk' ? s.half + margin - SPARE : s.half;
      return { points: [from(p, out, BITE, half), from(p, out, -margin, half), from(p, out, -margin, -half), from(p, out, BITE, -half)],
        open: [false, false, false, true], cut: true };
    });
  });
}

function widened(roads: RoadSegment[], margin: number): Shape[] {
  const all = strips(roads, margin);
  return all.flatMap(s => {
    const d = heading(s.a, s.b), back = { x: -d.x, z: -d.z };
    const atA = armsAt(s.a, d, s, all), atB = armsAt(s.b, back, s, all);
    const runA = atA.length ? 0 : margin, runB = atB.length ? 0 : margin;
    let strip = [from(s.a, d, -runA, -s.half), from(s.b, d, runB, -s.half), from(s.b, d, runB, s.half), from(s.a, d, -runA, s.half)];
    const fills: Shape[] = [];
    for (const [p, out, arms] of [[s.a, d, atA], [s.b, back, atB]] as const) {
      // Two ends that don't quite meet leave a slit right across the street.
      if (arms.length && all.some(o => [o.a, o.b].some(q => (q.x !== p.x || q.z !== p.z) && distance(p, q) < TOUCH))) {
        const radius = Math.min(s.half, ...arms.map(arm => arm.half));
        fills.push({ points: Array.from({ length: 24 }, (_, i) => from(p, rotate(out, i * STEP), radius, 0)) });
      }
      // A wide street that meets a narrower one at a slant stops at its far side.
      for (const arm of arms) {
        const bend = turn(out, arm), hand = Math.sign(bend), lean = Math.cos(bend);
        const past = s.half * lean - arm.half;
        if (past <= 0 || past > s.half * Math.abs(Math.sin(bend))) continue;
        strip = trim(strip, from(p, arm, 0, hand * arm.half), { x: -hand * arm.x, z: -hand * arm.z });
      }
      if (arms.length) for (const hand of [1, -1]) {
        // The next street around.
        const { arm, gap } = arms.map(arm => ({ arm, gap: (hand * turn(out, arm) + 2 * Math.PI) % (2 * Math.PI) })).sort((m, n) => m.gap - n.gap)[0];
        const corner = from(p, out, 0, hand * s.half);
        // Ease a wide street into a narrower one ahead, along its own edge if that soon meets the other.
        if (Math.cos(gap) < 0 && s.half > arm.half) {
          const run = gap < Math.PI ? (-s.half * Math.cos(gap) - arm.half) / Math.sin(gap) : Infinity;
          const meet = run <= s.half ? from(corner, out, -run, 0) : from(p, arm, Math.min(TAPER * (s.half - arm.half), onward(p, arm, all)), -hand * arm.half);
          if (run > 0) fills.push({ points: hand > 0 ? [p, corner, meet] : [p, meet, corner] });
        }
        // With no street in the half circle ahead, fill the outside of the bend.
        const sweep = gap - Math.PI;
        if (hand < 0 || sweep <= 0) continue;
        const steps = Math.ceil(sweep / STEP);
        fills.push({ points: [p, ...Array.from({ length: steps + 1 }, (_, i) => {
          const t = i / steps;
          return from(p, rotate(out, t * sweep), 0, s.half + t * (arm.half - s.half));
        })] });
      }
    }
    return [{ points: strip }, ...fills];
  });
}

/** Extra shapes that round the corners of the blocks, as far as their sides allow. */
function rounding({ points }: Loop): Shape[] {
  return points.flatMap((p, i) => {
    const n = points.length, u = heading(points[(i + n - 1) % n], p), v = heading(p, points[(i + 1) % n]);
    const bend = -turn(u, v);
    if (bend < .2) return [];
    const cut = Math.min(CORNER * Math.tan(bend / 2), .3 * u.length, .3 * v.length);
    const radius = cut / Math.tan(bend / 2), start = from(p, u, -cut, 0), center = from(start, u, 0, -radius);
    const steps = Math.ceil(bend / STEP);
    return [{ points: [p, ...Array.from({ length: steps + 1 }, (_, k) =>
      from(center, rotate(u, -bend * k / steps), 0, radius))] }];
  });
}

/** Pull an outline in on all sides, and take the bridges out of it. */
function inset(loops: Loop[], depth: number, bridges: Shape[]): Loop[] {
  const cuts = loops.flatMap(({ points }) => points.flatMap((a, i): Shape[] => {
    const n = points.length, b = points[(i + 1) % n], d = heading(a, b), bend = turn(heading(points[(i + n - 1) % n], a), d);
    const band = { points: [a, b, from(b, d, 0, depth), from(a, d, 0, depth)], cut: true };
    if (bend >= 0) return [band];
    const steps = Math.ceil(-bend / STEP);
    return [band, { cut: true, points: [a, ...Array.from({ length: steps + 1 }, (_, k) => from(a, rotate(d, -bend * k / steps), 0, depth))] }];
  }));
  return combine([...loops, ...cuts, ...bridges]).flatMap(loop => smooth(loop, .005) ?? []);
}

/** One outline around all the streets, however many meet and at any angle. `curbs` surrounds
 * the pavement and `walks` the sidewalks outside it. A bridge carries on from an `open` end,
 * with its own sidewalks if that says so. */
export function outlineRoads(roads: RoadSegment[], { sidewalk, open = () => false }: {
  sidewalk: number; open?: (p: Point) => boolean | 'walk';
}): { curbs: Loop[]; walks: Loop[] } {
  const margin = sidewalk + SPARE, bridges = mouths(roads, margin, open);
  const joined = combine(widened(roads, margin)).flatMap(loop => smooth(loop, .002) ?? []);
  const rounded = combine([...joined, ...joined.flatMap(rounding)]).flatMap(loop => smooth(loop, .002) ?? []);
  return { curbs: inset(rounded, margin, bridges), walks: inset(rounded, SPARE, bridges) };
}
