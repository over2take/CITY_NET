import * as THREE from 'three';
import { outlineRoads } from '../cityGen/v2/roads/outline';
import { combine, type Loop } from '../cityGen/v2/roads/regions';
import { segmentCrossing } from '../cityGen/water';
import { SIDEWALK_WIDTH, streetSurfaces } from './junctions';
import { aroundLinks } from './linkStreets';
import { pointToSegmentDist } from './overpassHelpers';
import { chainRoadPolylines, type RoadSegment, type StreetChain } from './roadHelpers';

type Point = { x: number; z: number };
/** The end of a bridge, and whether the sidewalk carries on over it. */
type Landing = Point & { walk?: boolean };

/** City Gen 2.0's streets: one outline around them all, however many meet and at any angle. */
export type JoinedStreets = {
  /** Around the pavement, with it on the left. */
  curbs: Loop[];
  /** Around the pavement and its sidewalks. */
  walks: Loop[];
  /** Around the sidewalks alone. */
  strips: Loop[];
  /** Center lines, which stop at each junction. */
  lanes: StreetChain[];
};
export type Streets = ReturnType<typeof streetSurfaces> & { joined?: JoinedStreets };

/** Ends this close meet. */
const TOUCH = .5;
/** Two streets this close in direction run along each other rather than cross. */
const ALONG = Math.cos(Math.PI / 9);
/** A shorter piece of center line reads as a stray mark. */
const SHORTEST = 2;

const ends = (r: RoadSegment): [Point, Point] => [{ x: r.x1, z: r.z1 }, { x: r.x2, z: r.z2 }];
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const halfOf = (r: RoadSegment) => (r.width ?? 4) / 2;
const lengthOf = (r: RoadSegment) => Math.hypot(r.x2 - r.x1, r.z2 - r.z1);

/** The stretch of a street that lies within `reach` of another, as distances from its start. */
function covered(r: RoadSegment, by: RoadSegment, reach: number): [number, number] | undefined {
  const length = lengthOf(r), other = lengthOf(by);
  const ux = (by.x2 - by.x1) / other, uz = (by.z2 - by.z1) / other;
  const dx = (r.x2 - r.x1) / length, dz = (r.z2 - r.z1) / length;
  // Measured along the other street, and across it.
  const along = (r.x1 - by.x1) * ux + (r.z1 - by.z1) * uz, across = (r.z1 - by.z1) * ux - (r.x1 - by.x1) * uz;
  const du = dx * ux + dz * uz, dv = dz * ux - dx * uz;
  let from = Infinity, to = -Infinity;
  const add = (a: number, b: number) => {
    const lo = Math.max(0, Math.min(a, b)), hi = Math.min(length, Math.max(a, b));
    if (lo < hi) [from, to] = [Math.min(from, lo), Math.max(to, hi)];
  };
  // Its full width beside the street, then the round space past each end.
  const within = (at: number, step: number, lo: number, hi: number) =>
    [Math.min((lo - at) / step, (hi - at) / step), Math.max((lo - at) / step, (hi - at) / step)];
  const [a, b] = within(along, du, 0, other), [c, d] = within(across, dv, -reach, reach);
  if (Math.max(a, c) < Math.min(b, d)) add(Math.max(a, c), Math.min(b, d));
  for (const end of [0, other]) {
    const near = -((along - end) * du + across * dv), gap = (along - end) ** 2 + across ** 2 - near ** 2;
    if (gap < reach ** 2) add(near - Math.sqrt(reach ** 2 - gap), near + Math.sqrt(reach ** 2 - gap));
  }
  return from < to ? [from, to] : undefined;
}

/** Center lines that stop where another street's sidewalk would begin. The one-way links to ramps have none. */
function centerLines(roads: RoadSegment[], links: RoadSegment[]): StreetChain[] {
  const streets = roads.filter(r => lengthOf(r) >= TOUCH);
  const meeting = (p: Point) => streets.filter(s => pointToSegmentDist(p.x, p.z, s.x1, s.z1, s.x2, s.z2) < TOUCH);
  // Pieces that carry on from each other, with nothing else there, are one street. A curve is many.
  const street = new Map(streets.map(r => [r, r]));
  const whole = (r: RoadSegment): RoadSegment => {
    const up = street.get(r)!;
    return up === r ? r : whole(up);
  };
  const ahead = new Map(streets.map(r => {
    const length = lengthOf(r), dx = (r.x2 - r.x1) / length, dz = (r.z2 - r.z1) / length;
    return [r, ends(r).flatMap((p, k) => {
      const here = meeting(p), out = k ? -1 : 1;
      return here.filter(s => {
        const [a, b] = ends(s), end = apart(a, p) < TOUCH ? 1 : apart(b, p) < TOUCH ? -1 : 0;
        if (s === r || !end) return false;
        if (here.length === 2) street.set(whole(s), whole(r));
        return out * end * ((s.x2 - s.x1) * dx + (s.z2 - s.z1) * dz) / lengthOf(s) < -ALONG;
      });
    })];
  }));
  const pieces: RoadSegment[] = [];
  for (const [i, r] of streets.entries()) {
    if (links.includes(r)) continue;
    const length = lengthOf(r), dx = (r.x2 - r.x1) / length, dz = (r.z2 - r.z1) / length;
    const gaps: [number, number][] = [];
    for (const [j, s] of streets.entries()) {
      if (whole(s) === whole(r) || ahead.get(r)!.includes(s)) continue;
      const reach = halfOf(s) + SIDEWALK_WIDTH;
      if (Math.min(r.x1, r.x2) - reach > Math.max(s.x1, s.x2) || Math.max(r.x1, r.x2) + reach < Math.min(s.x1, s.x2)
        || Math.min(r.z1, r.z2) - reach > Math.max(s.z1, s.z2) || Math.max(r.z1, r.z2) + reach < Math.min(s.z1, s.z2)) continue;
      // Of two that run along each other, the wider keeps its line.
      const beside = Math.abs((s.x2 - s.x1) * dx + (s.z2 - s.z1) * dz) / lengthOf(s) > ALONG;
      if (beside && (halfOf(r) - halfOf(s) || j - i) > 0) continue;
      const gap = covered(r, s, reach);
      if (gap) gaps.push(gap);
    }
    let from = 0;
    const keep = (to: number) => {
      if (to - from > 1e-6) pieces.push({
        x1: r.x1 + from * dx, z1: r.z1 + from * dz, x2: r.x1 + to * dx, z2: r.z1 + to * dz, width: r.width ?? 4,
      });
    };
    for (const [start, end] of gaps.sort((a, b) => a[0] - b[0])) {
      keep(start);
      from = Math.max(from, end);
    }
    keep(length);
  }
  return chainRoadPolylines(pieces, TOUCH, () => true)
    .filter(({ points }) => points.slice(1).reduce((sum, p, i) => sum + apart(points[i], p), 0) >= SHORTEST);
}

/** `landings` are the ends of bridges, where a street runs on without a curb across it. */
export function joinStreets(roads: RoadSegment[], landings: Landing[] = [], links: RoadSegment[] = []): JoinedStreets {
  const { curbs, walks } = outlineRoads(roads, {
    sidewalk: SIDEWALK_WIDTH,
    open: p => {
      const landing = landings.find(l => apart(l, p) < .01);
      return landing?.walk ? 'walk' : !!landing;
    },
  });
  return { curbs, walks, strips: combine([...walks, ...curbs.map(l => ({ ...l, cut: true }))]), lanes: centerLines(roads, links) };
}

/** Everything the map draws as streets. Roads without the 2.0 mark are drawn as they always were, but for the part where the `links` of ramps meet them. */
export function mapStreets(roads: RoadSegment[], landings: Landing[] = [], links: RoadSegment[] = []): Streets {
  const joined = roads.filter(r => r.joined && !links.includes(r)), older = roads.filter(r => !r.joined);
  if (!links.length) return joined.length ? { ...streetSurfaces(older, landings), joined: joinStreets(joined, landings) } : streetSurfaces(roads, landings);
  const { rest, joined: near, seams } = aroundLinks(older, links, covered, SIDEWALK_WIDTH);
  return { ...streetSurfaces(rest, landings), joined: joinStreets([...joined, ...near], [...landings, ...seams], links) };
}

/** Roads drawn onto a 2.0 street join it, so they are 2.0 roads too. Any others are left as they are. */
export function joinDrawn(drawn: RoadSegment[], roads: RoadSegment[]): RoadSegment[] {
  const meets = (r: RoadSegment, s: RoadSegment) => segmentCrossing(r, s) !== null
    || ends(r).some(p => pointToSegmentDist(p.x, p.z, s.x1, s.z1, s.x2, s.z2) < halfOf(r) + halfOf(s))
    || ends(s).some(p => pointToSegmentDist(p.x, p.z, r.x1, r.z1, r.x2, r.z2) < halfOf(r) + halfOf(s));
  return roads.some(s => s.joined && drawn.some(r => meets(r, s))) ? drawn.map(r => ({ ...r, joined: 1 })) : drawn;
}

const areaOf = (points: Point[]) => points.reduce((sum, p, i) => {
  const q = points[(i + 1) % points.length];
  return sum + p.x * q.z - q.x * p.z;
}, 0) / 2;
const inside = (points: Point[], p: Point) => points.reduce((odd, a, i) => {
  const b = points[(i + 1) % points.length];
  return (a.z > p.z) !== (b.z > p.z) && p.x < a.x + (p.z - a.z) / (b.z - a.z) * (b.x - a.x) ? !odd : odd;
}, false);

/** Triangles that fill the loops, holes left out. */
export function fillLoops(loops: Loop[]): { positions: number[]; indices: number[] } {
  const shapes = loops.map(({ points }) => ({ points, area: areaOf(points) }));
  const outer = shapes.filter(s => s.area > 0).sort((a, b) => a.area - b.area).map(({ points }) => ({ points, holes: [] as Point[][] }));
  for (const { points, area } of shapes) {
    if (area >= 0) continue;
    // The smallest area around it. A hole can touch its edge, so ask most of its points.
    outer.find(o => points.filter(p => inside(o.points, p)).length > points.length / 2)?.holes.push(points);
  }
  const positions: number[] = [], indices: number[] = [];
  const flat = (points: Point[]) => points.map(p => new THREE.Vector2(p.x, p.z));
  for (const { points, holes } of outer) {
    const base = positions.length / 3;
    for (const p of [points, ...holes].flat()) positions.push(p.x, 0, p.z);
    for (const face of THREE.ShapeUtils.triangulateShape(flat(points), holes.map(flat))) indices.push(...face.map(i => base + i));
  }
  return { positions, indices };
}

/** The curbs' own lines, and the seams between the slabs of the sidewalk. */
export function curbLines({ curbs, walks }: JoinedStreets, spacing: number): [Point, Point][] {
  const lines: [Point, Point][] = [];
  const asRoad = (a: Point, b: Point) => ({ x1: a.x, z1: a.z, x2: b.x, z2: b.z });
  const mouths = walks.flatMap(({ points, open }) => points.flatMap((p, i) => open[i] ? [asRoad(p, points[(i + 1) % points.length])] : []));
  for (const { points, open } of [...curbs, ...walks]) {
    points.forEach((p, i) => { if (!open[i]) lines.push([p, points[(i + 1) % points.length]]); });
  }
  for (const { points, open } of curbs) {
    let next = spacing / 2;
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length], length = apart(p, q), dx = (q.x - p.x) / length, dz = (q.z - p.z) / length;
      for (; next < length; next += spacing) {
        const x = p.x + next * dx, z = p.z + next * dz;
        if (open[i]) continue;
        // The sidewalk is on the right, the same width all along. A seam stops short of a bridge's own.
        const outside = { x: x + SIDEWALK_WIDTH * dz, z: z - SIDEWALK_WIDTH * dx };
        if (!mouths.some(m => segmentCrossing(asRoad({ x, z }, outside), m))) lines.push([{ x, z }, outside]);
      }
      next -= length;
    });
  }
  return lines;
}
