import { drawnOverpass } from '../../../utils/drawnOverpass';
import { pointToSegmentDist, raisedPath, type OverpassRow } from '../../../utils/overpassHelpers';
import type { Obstacle, OverpassSpec, RoadSegment } from '../../types';
import { pointInPolygon, type Polygon } from '../../water';
import { inWater } from '../../../utils/rampShapes';
import { apart, footprintOf, standingOn } from './clearance';
import { cutStreets } from './cutStreets';
import { rounded, waysAcross } from './wayAcross';

type Point = { x: number; z: number };

interface CurvedProfile {
  width: number;
  height: number;
  /** How long it takes to come down at each end. */
  ramp: number;
  /** The radius of its bends, where there is room. */
  radius: number;
  /** The narrowest street it follows. */
  least: number;
  /** The least there is between its two ends. */
  span: number;
  atEdge: (p: Point) => boolean;
  /** A street passes under it only where it is at least this high. */
  headroom: number;
  /** The least there is from the street along the edge of the city to where it leaves the ground, and the most. */
  foot: [number, number];
  sidewalk: number;
}

/** A highway that follows the wide streets of a city from one edge to another, and bends with them. */
export interface CurvedHighway {
  center: Point;
  /** One piece from end to end, over water too. */
  deck: OverpassSpec;
  /** Between the street at each edge of the city and where it leaves the ground. */
  links: RoadSegment[];
  /** The ground under it. */
  ground: RoadSegment[];
  /** The streets as they are with it: none in the way of its two ends. */
  streets: RoadSegment[];
}

interface Surroundings {
  /** What is there already. */
  existing: { roads: RoadSegment[]; locations: Obstacle[] };
  water: Polygon[];
  /** An area drawn by hand, which it can't leave. */
  boundary?: Polygon;
}

const gap = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z);
const piece = (p: Point, q: Point, width: number): RoadSegment => ({ x1: p.x, z1: p.z, x2: q.x, z2: q.z, width });

/** How far the middle of a raised road may be from the straight piece of ground that stands for it. */
const NEAR = .3;

/** The ground under a raised road that bends, in as few straight pieces as follow it. */
export function groundUnder(path: readonly Point[], width: number): RoadSegment[] {
  const pieces: RoadSegment[] = [];
  for (let from = 0; from < path.length - 1;) {
    let to = from + 1;
    while (to + 1 < path.length && path.slice(from + 1, to + 1).every(p => pointToSegmentDist(p.x, p.z, path[from].x, path[from].z, path[to + 1].x, path[to + 1].z) < NEAR)) to++;
    if (gap(path[from], path[to]) > .01) pieces.push(piece(path[from], path[to], width));
    from = to;
  }
  return pieces;
}

/** A line from a place this far along it. */
function lineFrom(line: readonly Point[], s: number): Point[] {
  let left = s;
  for (let i = 1; i < line.length; i++) {
    const long = gap(line[i - 1], line[i]);
    if (left < long) {
      const t = left / long, p = line[i - 1], q = line[i];
      return [{ x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t }, ...line.slice(i)];
    }
    left -= long;
  }
  return [];
}

/** The best way across the city that has room for one, or nothing. It may run above the `ways` among its `streets`, and where their `bridges` are. */
export function planCurvedHighway(streets: RoadSegment[], ways: RoadSegment[], bridges: RoadSegment[],
  { width, height, ramp, radius, least, span, atEdge, headroom, foot, sidewalk }: CurvedProfile, { existing, water, boundary }: Surroundings): CurvedHighway | undefined {
  const there = existing.roads.map(r => footprintOf(r, sidewalk)), standing = existing.locations.map(standingOn);
  for (const way of waysAcross([...ways, ...bridges], { least, atEdge, span })) {
    const whole = rounded(way, radius);
    // Its foot stands clear of the street along the edge, whichever way that runs.
    const rims = [way[0], way[way.length - 1]].map((end, i) => {
      const on = i ? way[way.length - 2] : way[1], w = { x: (on.x - end.x) / gap(end, on), z: (on.z - end.z) / gap(end, on) };
      return streets.filter(r => [[r.x1, r.z1, r.x2, r.z2], [r.x2, r.z2, r.x1, r.z1]].some(([x, z, ox, oz]) => gap({ x, z }, end) < 1.5 && ((ox - x) * w.x + (oz - z) * w.z) / Math.hypot(ox - x, oz - z) < .9));
    });
    const start = (line: Point[], streetsThere: RoadSegment[]) => {
      const rim = streetsThere.filter(r => Math.hypot(r.x2 - r.x1, r.z2 - r.z1) > .01).map(r => footprintOf(r, sidewalk));
      for (let s = foot[0]; s <= foot[1]; s++) {
        const led = lineFrom(line, s), on = lineFrom(led, 4)[0];
        if (on && rim.every(o => apart(footprintOf(piece(led[0], on, width), 0), o))) return led;
      }
    };
    const one = start(whole, rims[0]), both = one && start([...one].reverse(), rims[1]);
    if (!both) continue;
    const line = both.reverse(), made = drawnOverpass(line, { height, width, ramp, kind: 'HIGHWAY' }, { roads: [], overpasses: [] });
    if (!made) continue;
    const deck: OverpassSpec = { ...made, ramp_length_start: ramp, ramp_length_end: ramp }, path = raisedPath({ ...deck, id: 1 } as OverpassRow);
    const ground = groundUnder(path, width), high = path.map(p => p.y >= headroom), first = high.indexOf(true), last = high.lastIndexOf(true);
    if (first < 0 || (boundary && path.some(p => !pointInPolygon(boundary, p.x, p.z)))) continue;
    // Both its ends stand on land, and nothing that is there already is in its way.
    const low = [path.slice(0, first + 1), path.slice(last)], under = low.flatMap(end => groundUnder(end, width));
    if (low.some(end => end.slice(1).some((p, i) => inWater(water, end[i], p, width + 2 * sidewalk)))) continue;
    if (ground.some(r => { const own = footprintOf(r, 1); return standing.some(o => !apart(own, o)); })) continue;
    if (under.some(r => { const own = footprintOf(r, 0); return there.some(o => !apart(own, o)); })) continue;
    // All over them, as wide as they are.
    const across = low.flatMap(end => end.flatMap((p, i) => {
      const a = end[Math.max(0, i - 1)], b = end[Math.min(end.length - 1, i + 1)], far = gap(a, b), x = (a.z - b.z) / far, z = (b.x - a.x) / far;
      return [-1, 0, 1].map(side => ({ x: p.x + x * side * (width / 2 - 2), z: p.z + z * side * (width / 2 - 2) }));
    }));
    // The street under it stops at the last one that passes below on each side.
    const below = (r: RoadSegment) => path.some(p => gap(p, { x: (r.x1 + r.x2) / 2, z: (r.z1 + r.z2) / 2 }) < width / 2);
    const from = path[0], to = path[path.length - 1], { x, z } = path[Math.floor(path.length / 2)];
    return { center: { x, z }, deck, ground, streets: cutStreets(streets, across, { whole: below, keep: r => rims.flat().includes(r) }),
      links: [piece(way[0], from, width), piece(to, way[way.length - 1], width)] };
  }
}
