import { pointToSegmentDist, sampleOverpassPath, type OverpassPoint } from '../../../utils/overpassHelpers';
import { overpassLegs } from '../../../utils/overpassLook';
import type { Obstacle, OverpassSpec, RoadSegment } from '../../types';
import { segmentCrossing, submergedSpans, type Polygon } from '../../water';
import { apart, footprintOf, standingOn } from './clearance';
import { descent } from './ramp';

type Point = { x: number; z: number };

interface HighwayProfile {
  width: number;
  height: number;
  /** Room along it on each side of the street it passes over, for the ramps there. */
  reach: number;
  /** The farthest it may go from one pair of legs to the next. */
  maxSpan: number;
  /** Whether a place is at the edge of the city. */
  atEdge: (p: Point) => boolean;
  water: Polygon[];
  /** How far onto the land its bridges reach on both banks. */
  bank: number;
  /** A shorter piece of land between two waters is part of the bridge. */
  island: number;
  /** This far from where it crosses a bank it keeps clear of any, on land with this much room for it and the street below. */
  turn: number;
  room: number;
  /** Whether there is no bank in a strip of ground. */
  clear: (strip: RoadSegment) => boolean;
  /** The steepest it comes down to the street at its two ends. */
  maxGrade: number;
  /** A street passes under it only where it is at least this high. */
  headroom: number;
  /** The least there is from the middle of the street along the edge of the city to where it leaves the ground, and the most. */
  foot: [number, number];
  /** The streets along the edge of an area drawn by hand or a bank. */
  rim: RoadSegment[];
  sidewalk: number;
}

/** A road of its own high above a street, from one edge of the city to the other. It comes down to the street along the edge at both ends.
 * Between them the street stays open under it. */
export interface Highway {
  /** Where it passes over the other wide street, or halfway along it if that one ends at the water. */
  center: Point;
  /** From one end to the other: on land, and over each water a bridge that is one of its own. */
  decks: OverpassSpec[];
  /** The ground under it, as a street that wide. */
  strip: RoadSegment;
  /** Between the street at each edge of the city and where it leaves the ground, the first toward it and the second away. */
  links: [RoadSegment, RoadSegment];
  /** The ground under its two ends, from there to where a street can pass below. */
  low: [RoadSegment, RoadSegment];
  /** Along the strip, each stretch of it over land. */
  land: [number, number][];
  /** Along the strip, the part between its two ends that is at its full height. */
  level: [number, number];
}

/** How far along a straight road a place is. */
const along = ({ x1, z1, x2, z2 }: RoadSegment, p: Point) =>
  ((p.x - x1) * (x2 - x1) + (p.z - z1) * (z2 - z1)) / Math.hypot(x2 - x1, z2 - z1);

/** The street under a highway. It stops at the last street that passes below on each side, and its two ends, now under the ramps, are `gone`. */
export function underHighway(roads: readonly RoadSegment[], { strip, low }: Pick<Highway, 'strip' | 'low'>, width: number) {
  // Where a street was fitted to another one it can end a little beside the line.
  const { x1, z1, x2, z2 } = strip, on = (x: number, z: number) => pointToSegmentDist(x, z, x1, z1, x2, z2) < 1;
  const route = roads.filter(r => r.width === width && on(r.x1, r.z1) && on(r.x2, r.z2)), others = roads.filter(r => !route.includes(r));
  const first = along(strip, { x: low[0].x2, z: low[0].z2 }), last = along(strip, { x: low[1].x1, z: low[1].z1 });
  const met = others.flatMap(r => {
    const ends = [{ x: r.x1, z: r.z1 }, { x: r.x2, z: r.z2 }].filter(p => on(p.x, p.z)), hit = segmentCrossing(strip, r);
    return [...ends, ...hit ? [hit] : []].map(p => along(strip, p));
  }).filter(s => s > first && s < last);
  const from = Math.min(...met), to = Math.max(...met);
  const under: RoadSegment[] = [], gone: RoadSegment[] = [];
  for (const r of route) {
    const a = along(strip, { x: r.x1, z: r.z1 }), b = along(strip, { x: r.x2, z: r.z2 }), at = (s: number) => {
      const t = (s - a) / (b - a);
      return t <= 0 ? { x: r.x1, z: r.z1 } : t >= 1 ? { x: r.x2, z: r.z2 } : { x: r.x1 + (r.x2 - r.x1) * t, z: r.z1 + (r.z2 - r.z1) * t };
    };
    const piece = (s: number, e: number, to: RoadSegment[]) => { const p = at(s), q = at(e); if (e - s > .001) to.push({ ...r, x1: p.x, z1: p.z, x2: q.x, z2: q.z }); };
    const cut = [a, Math.max(a, Math.min(b, from)), Math.max(a, Math.min(b, to)), b];
    piece(cut[0], cut[1], gone); piece(cut[1], cut[2], under); piece(Math.max(cut[1], cut[2]), cut[3], gone);
  }
  return { roads: [...others, ...under], gone };
}

/** Where a road is over water, from the first bank to the last across its whole width, in order. */
function overWater({ x1, z1, x2, z2 }: RoadSegment, { width, water, bank, island }: HighwayProfile) {
  const length = Math.hypot(x2 - x1, z2 - z1), x = (z1 - z2) / length, z = (x2 - x1) / length;
  const wet = [-width / 2, 0, width / 2].flatMap(side =>
    submergedSpans(water, { x1: x1 + x * side, z1: z1 + z * side, x2: x2 + x * side, z2: z2 + z * side, width }))
    .map(({ t0, t1 }) => ({ from: t0 * length - bank, to: t1 * length + bank })).sort((a, b) => a.from - b.from);
  return wet.reduce<typeof wet>((all, next) => {
    const last = all[all.length - 1];
    if (last && next.from - last.to < island) last.to = Math.max(last.to, next.to);
    else all.push({ ...next });
    return all;
  }, []);
}

/** A highway above a straight street from edge to edge, with nothing in its way. The street may stop at water, and the highway goes on over it. */
export function planHighway(
  route: RoadSegment, crossing: RoadSegment | undefined,
  profile: HighwayProfile, existing: { roads: RoadSegment[]; locations: Obstacle[] },
): Highway | undefined {
  const { width, height, reach, maxSpan, atEdge, bank, island, turn, room, clear, maxGrade, headroom, foot, rim, sidewalk } = profile;
  const { x1, z1, x2, z2 } = route, length = Math.hypot(x2 - x1, z2 - z1), ends = [{ x: x1, z: z1 }, { x: x2, z: z2 }];
  const at = (s: number) => s === length ? ends[1] : { x: x1 + (x2 - x1) * s / length, z: z1 + (z2 - z1) * s / length };
  const center = crossing ? segmentCrossing(route, crossing) : at(length / 2);
  if (!center || !ends.every(p => atEdge(p) && Math.hypot(p.x - center.x, p.z - center.z) >= reach)) return;
  // What stands past its ends, in the city next to this one, is no hindrance.
  const strip = { ...route, width }, ground = footprintOf(strip, 1);
  if (existing.locations.some(o => !apart(ground, standingOn(o)))) return;

  // Down on one eased slope. Its foot stands clear of the street it comes down to, however that one runs.
  const { ramp, climb } = descent(height, maxGrade, headroom);
  const around = [...rim, ...existing.roads].map(r => footprintOf(r, sidewalk));
  const down = [0, 1].map(i => {
    const back = (s: number) => at(i ? length - s : s);
    for (let s = foot[0]; s <= foot[1]; s++) {
      const p = back(s), q = back(s + climb), low = i ? { x1: q.x, z1: q.z, x2: p.x, z2: p.z, width } : { x1: p.x, z1: p.z, x2: q.x, z2: q.z, width };
      if (around.every(o => apart(footprintOf(low, 0), o))) return { s, low, link: i ? { x1: p.x, z1: p.z, x2: ends[1].x, z2: ends[1].z, width } : { x1: ends[0].x, z1: ends[0].z, x2: p.x, z2: p.z, width } };
    }
  });
  const [up, off] = down;
  if (!up || !off) return;

  const wet = overWater(route, profile), cuts = [0, ...wet.flatMap(({ from, to }) => [from, to]), length];
  const decks: OverpassSpec[] = [];
  for (let i = 1; i < cuts.length; i++) {
    const first = i === 1, last = i === cuts.length - 1, from = first ? up.s : cuts[i - 1], to = last ? length - off.s : cuts[i];
    // It starts and ends on land, with room there to come down. Over less water than that it would be no bridge.
    if (to - from < Math.max(island, (first ? ramp : 0) + (last ? ramp : 0))) return;
    const start = first ? 0 : from + turn, end = last ? length : to - turn;
    if (end > start && !clear({ x1: at(start).x, z1: at(start).z, x2: at(end).x, z2: at(end).z, width: i % 2 ? room : width + 2 * bank })) return;
    // Streets that are already there may pass under it, if its legs still find room between them.
    const points: OverpassPoint[] = [{ ...at(from), ...first || last ? { eased: true } : {} }, at(to)], ramps = [first ? ramp : 0, last ? ramp : 0];
    const path = sampleOverpassPath(points, { height, rampLength: 0, rampLengthStart: ramps[0], rampLengthEnd: ramps[1] });
    const legs = [first ? climb : 0, ...overpassLegs(path, width, [route, ...existing.roads], []).at, to - from - (last ? climb : 0)];
    if (legs.some((s, k) => k && s - legs[k - 1] > maxSpan)) return;
    // Without a ramp length of its own it is known as a highway.
    decks.push({ points, width, height, pillar_spacing: 20, ramp_length: 0, ramp_length_start: ramps[0], ramp_length_end: ramps[1] });
  }
  const land = cuts.flatMap((s, i): [number, number][] => i % 2 ? [[cuts[i - 1], s]] : []);
  return { center, strip, decks, links: [up.link, off.link], low: [up.low, off.low], land, level: [up.s + ramp, length - off.s - ramp] };
}
