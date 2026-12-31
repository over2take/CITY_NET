import { bridgePoints, isHighway, pointToSegmentDist, sampleOverpassPath, type OverpassRow } from '../../../utils/overpassHelpers';
import { inWater } from '../../../utils/rampShapes';
import type { Obstacle, OverpassSpec, RoadSegment } from '../../types';
import { pointInPolygon, segmentCrossing, type Polygon } from '../../water';
import { apart, footprintOf, standingOn } from './clearance';
import { groundUnder } from './curvedHighway';
import { cutStreets, trimTails } from './cutStreets';

type Point = { x: number; z: number };

/** The raised roads that are on the map before a city is made around them. They stay as they are. */
export interface KeptRoads {
  decks: OverpassSpec[];
  /** The middle of each road in the city, and of the first highway, for RESULT. */
  centers: Point[];
  highway?: { center: Point };
  /** The ground under them, where nothing is built. */
  ground: RoadSegment[];
  /** Places all over what is too low for a street to pass under. */
  low: Point[];
  /** Where one comes down inside the city, and the way it is going there. */
  feet: { at: Point; way: Point; width: number }[];
  /** From there to the first street ahead, once the streets are where they stay. */
  links: RoadSegment[];
}

/** From a foot to a street at most, which is a long block, how much of a slant the two may meet at, and the turns it may take there, in degrees: the straightest that works. */
const LINK = { reach: 120, slant: .35, turns: [0, 15, -15, 30, -30, 45, -45, 60, -60] };
/** A street shorter than this in all, corners and all, leads nowhere. */
const NOWHERE = 40;
/** One that reaches in less than this belongs to the city next to this one. */
const IN = 20;
/** An end lower than this is on the ground. */
const DOWN = 1.5;

const pathOf = (row: OverpassRow) => sampleOverpassPath(bridgePoints(row), { height: row.height, rampLength: row.ramp_length, rampLengthStart: row.ramp_length_start ?? undefined, rampLengthEnd: row.ramp_length_end ?? undefined });

export const keptHighways = ({ decks }: KeptRoads) => decks.filter(isHighway);

/** Those that reach into the city, or nothing where there are none. A street passes under one where that is at least as high as the `headroom`. Without `links` nothing leads to them, for a city without streets. */
export function keptRoads(rows: readonly OverpassRow[], inside: (p: Point) => boolean, headroom: number, links = true): KeptRoads | undefined {
  const kept: KeptRoads = { decks: [], centers: [], ground: [], low: [], feet: [], links: [] };
  for (const row of rows) {
    const path = pathOf(row), points = bridgePoints(row), width = row.width || 4;
    const long = path.slice(1).reduce((sum, p, i) => sum + (inside(p) && inside(path[i]) ? Math.hypot(p.x - path[i].x, p.z - path[i].z) : 0), 0);
    if (long < IN) continue;
    kept.decks.push({ ...row, width, points, ramp_length_start: row.ramp_length_start ?? row.ramp_length, ramp_length_end: row.ramp_length_end ?? row.ramp_length } as OverpassSpec);
    kept.ground.push(...groundUnder(path, width));
    // A ramp has one lane, and is a part of its road.
    if (points[0].look?.lanes !== 1) {
      const own = path.filter(inside), { x, z } = own[own.length >> 1], center = { x, z };
      kept.centers.push(center);
      if (isHighway(row)) kept.highway ??= { center };
    }
    const aside = Math.max(0, width / 2 - 2);
    path.forEach((p, i) => {
      if (p.y >= headroom) return;
      const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], long = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      for (const side of aside ? [-1, 0, 1] : [0]) kept.low.push({ x: p.x - (b.z - a.z) / long * side * aside, z: p.z + (b.x - a.x) / long * side * aside });
    });
    for (const [at, on] of [path, [...path].reverse()]) {
      const long = Math.hypot(at.x - on.x, at.z - on.z);
      if (links && at.y < DOWN && long && inside(at)) kept.feet.push({ at: { x: at.x, z: at.z }, way: { x: (at.x - on.x) / long, z: (at.z - on.z) / long }, width });
    }
  }
  return kept.decks.length ? kept : undefined;
}

const touches = (r: RoadSegment, p: Point) => pointToSegmentDist(p.x, p.z, r.x1, r.z1, r.x2, r.z2) < 1.2;
/** A deck ends at the sidewalk of the street it lands on. */
const lands = (r: RoadSegment, p: Point) => pointToSegmentDist(p.x, p.z, r.x1, r.z1, r.x2, r.z2) < (r.width ?? 4) / 2 + 4;
const endsOf = (r: RoadSegment) => [{ x: r.x1, z: r.z1 }, { x: r.x2, z: r.z2 }];

/** The bridges that still have streets to go on in at both ends, and the streets without what is left of the way to the others. */
export function bridgesThatLead<T extends { deck: OverpassSpec }>(bridges: T[], streets: RoadSegment[], existing: RoadSegment[]): { bridges: T[]; streets: RoadSegment[] } {
  const all = [...existing, ...streets];
  /** Whether more than a stub can be reached from an end. */
  const leads = (p: Point) => {
    const own = new Set(all.filter(r => lands(r, p)));
    let long = 0;
    for (const r of own) {
      long += Math.hypot(r.x2 - r.x1, r.z2 - r.z1);
      if (long > NOWHERE) return true;
      for (const o of all) if (!own.has(o) && (endsOf(o).some(q => touches(r, q)) || endsOf(r).some(q => touches(o, q)))) own.add(o);
    }
    return false;
  };
  const off: Point[] = [];
  const left = bridges.filter(({ deck: { points } }) => {
    const ends = [points[0], points[points.length - 1]];
    if (ends.every(leads)) return true;
    off.push(...ends);
    return false;
  });
  if (!off.length) return { bridges, streets };
  // An end at one of those bridges led somewhere before.
  const before = [...streets, ...off.map(({ x, z }) => ({ x1: x, z1: z, x2: x, z2: z }))];
  return { bridges: left, streets: trimTails(streets, before) };
}

interface Around {
  /** What else is there already. */
  existing: { roads: RoadSegment[]; locations: Obstacle[] };
  water: Polygon[];
  boundary?: Polygon;
  sidewalk: number;
}

/** The streets of a city around them: none runs into one, and each that comes down has a street to go on in. */
export function streetsAround(kept: KeptRoads, streets: RoadSegment[], { existing, water, boundary, sidewalk }: Around): { kept: KeptRoads; streets: RoadSegment[] } {
  const left = cutStreets(streets, kept.low), all = [...existing.roads, ...left], standing = existing.locations.map(standingOn), links: RoadSegment[] = [];
  /** The road from a foot to the first street that way, or nothing where it can't go. */
  const link = ({ at, width }: KeptRoads['feet'][number], way: Point): RoadSegment | undefined => {
    const ahead = { x1: at.x, z1: at.z, x2: at.x + way.x * LINK.reach, z2: at.z + way.z * LINK.reach };
    const met = all.flatMap(r => {
      const hit = segmentCrossing(ahead, r), long = Math.hypot(r.x2 - r.x1, r.z2 - r.z1);
      return hit ? [{ hit, far: Math.hypot(hit.x - at.x, hit.z - at.z), square: Math.abs((r.x2 - r.x1) * way.z - (r.z2 - r.z1) * way.x) > LINK.slant * long }] : [];
    }).sort((a, b) => a.far - b.far)[0];
    if (!met?.square) return;
    // Another one comes down there.
    if (kept.low.some(p => { const x = p.x - at.x, z = p.z - at.z, s = x * way.x + z * way.z; return s > width && s < met.far && Math.abs(z * way.x - x * way.z) < width; })) return;
    const road: RoadSegment = { x1: at.x, z1: at.z, x2: met.hit.x, z2: met.hit.z, width }, own = footprintOf(road, sidewalk);
    if (standing.some(o => !apart(own, o)) || inWater(water, at, met.hit, width + 2 * sidewalk)) return;
    return boundary && ![at, met.hit].every(p => pointInPolygon(boundary, p.x, p.z)) ? undefined : road;
  };
  for (const foot of kept.feet) {
    const { at, way } = foot;
    // The street it was drawn from is there already.
    if (all.some(r => pointToSegmentDist(at.x, at.z, r.x1, r.z1, r.x2, r.z2) < (r.width ?? 4) / 2 + 1)) continue;
    for (const turn of LINK.turns) {
      const c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180), road = link(foot, { x: way.x * c - way.z * s, z: way.x * s + way.z * c });
      if (!road) continue;
      links.push(road);
      break;
    }
  }
  return { kept: { ...kept, links }, streets: left };
}
