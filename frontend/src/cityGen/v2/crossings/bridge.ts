import { pointToSegmentDist, type OverpassPoint } from '../../../utils/overpassHelpers';
import type { GenerateCityContext, OverpassSpec, RoadSegment } from '../../types';
import { clipSegmentToBoundary, pointAt, pointInWater, segmentCrossing, submergedSpans, type Polygon } from '../../water';
import { clipsStreet, hitsStructure } from './clearance';
import { overlaps } from './flyover';
import type { Ramp } from './ramp';

interface Candidate {
  axis: RoadSegment & { width: number };
  length: number;
  start: OverpassPoint;
  end: OverpassPoint;
}

type Bridge = { deck: OverpassSpec; links: RoadSegment[] };

/** Both links point from the surface junction toward the deck. Only the
 * surface mouths participate in street fitting. The ramps are reserved. */
export function bridgeAccess(bridges: (Bridge | { links: [RoadSegment, RoadSegment]; low: RoadSegment[] })[], ramps: Pick<Ramp, 'link' | 'low'>[] = []) {
  const links = [...bridges.flatMap(({ links: [a, b] }) => [a,
    { ...b, x1: b.x2, z1: b.z2, x2: b.x1, z2: b.z1 }]), ...ramps.map(r => r.link)];
  const mouths = links.map(({ x1: x, z1: z }) => ({ x, z }));
  // Streets pass under a raised road where it is high enough, and it says where it isn't. A bridge keeps all of its ground.
  const reserved = [...links, ...bridges.flatMap(b => 'low' in b ? b.low : b.deck.points.slice(1).map((p, i) => ({
    x1: b.deck.points[i].x, z1: b.deck.points[i].z, x2: p.x, z2: p.z, width: b.deck.width,
  }))), ...ramps.map(r => r.low)];
  return { links, mouths, reserved };
}

interface BridgeProfile extends Dimensions {
  maxSpan: number;
  /** A shorter deck only cuts the corner of a road that goes around the water. */
  minSpan?: number;
  /** Water that nothing longer crosses still gets one way over it. The shortest deck for that. */
  shortest?: number;
  /** The least a bridge saves on the way around, along the bank. Less only cuts off the tip of a lake. */
  minSaving?: number;
  bankReach: number;
  spacing: number;
  /** Whether a point is this far in from the edge of the map. A deck never hangs off it. */
  inside?: (p: { x: number; z: number }, margin: number) => boolean;
}

interface Dimensions {
  /** How far an approach may reach into water whose bank gives way to it afterward. */
  give?: number;
  sidewalk: number;
  maxGrade: number;
  rise: number;
  pillarSpacing: number;
}

// Only a dry street end on transverse pavement can anchor a bridge.
// The approach direction points out of the junction toward the water.
function junctions(roads: RoadSegment[], water: Polygon[]) {
  return roads.flatMap(road => {
    const { x1, x2, z1, z2, width } = road;
    const length = Math.hypot(x2 - x1, z2 - z1);
    if (!width || length < width) return [];
    const dx = (x2 - x1) / length, dz = (z2 - z1) / length;
    return [{ x: x1, z: z1, dx: -dx, dz: -dz, width },
      { x: x2, z: z2, dx, dz, width }].flatMap(p => {
      if (pointInWater(water, p.x, p.z)) return [];
      const streets = roads.filter(r => {
        if (r === road || pointToSegmentDist(p.x, p.z, r.x1, r.z1, r.x2, r.z2) > 0.01) return false;
        const x = r.x2 - r.x1, z = r.z2 - r.z1;
        return Math.abs(x * dz - z * dx) > 0.45 * Math.hypot(x, z);
      });
      return streets.length ? [{ ...p, streets }] : [];
    });
  });
}

type Anchor = ReturnType<typeof junctions>[number];

function setbacks(a: Anchor, b: Anchor, width: number, profile: Dimensions) {
  const x = b.x - a.x, z = b.z - a.z;
  const length = Math.hypot(x, z);
  // A skew deck must clear the river-facing sidewalk across its whole
  // width. Project the near corner and the curb onto the street normal.
  const setback = (p: Anchor, sign: number) => Math.max(...p.streets.map(r => {
    const u = r.x2 - r.x1, v = r.z2 - r.z1, scale = length * Math.hypot(u, v);
    const sin = Math.abs(x * v - z * u) / scale;
    const cos = Math.abs(x * u + z * v) / scale;
    // Snapped endpoints can be a fraction of a unit off the street axis.
    // Measure from the real centerline so that small errors do not cost
    // a valid crossing or put its near corner inside the sidewalk.
    const shift = sign * length * ((r.x1 - p.x) * v - (r.z1 - p.z) * u) / (x * v - z * u);
    return ((r.width ?? 4) / 2 + profile.sidewalk + width / 2 * cos) / sin +
      (Math.abs(shift) > 1e-6 ? shift : 0);
  }));
  return [setback(a, 1), setback(b, -1)];
}

function buildBridge({ axis, start, end, length }: Candidate, profile: Dimensions): Bridge | undefined {
  const { x1, z1, x2, z2, width } = axis;
  const ramp = length * 0.4;
  if (ramp * profile.maxGrade <= 0.3) return;
  const links = [
    { x1, z1, x2: start.x, z2: start.z, width },
    { x1: end.x, z1: end.z, x2, z2, width },
  ];
  const deck = { points: [start, end], width,
    height: Math.min(profile.rise, ramp * profile.maxGrade / 1.5 - 0.2), pillar_spacing: profile.pillarSpacing,
    ramp_length: ramp, ramp_length_start: ramp, ramp_length_end: ramp };
  return { deck, links };
}

/** Whether both approaches end on land, give or take. */
const dry = (near: number, far: number, wet: { t0: number; t1: number }, length: number, give = 0) =>
  near <= wet.t0 * length + give && far <= (1 - wet.t1) * length + give;

/** Bank fitting can change a sidewalk's angle. Hold both junctions and the
 * selected route fixed, then size the flat links and ramps on the final streets.
 * Never emit an orphan approach when a crossing no longer fits. */
export function fitBridges(bridges: Bridge[], roads: RoadSegment[], water: Polygon[], profile: Dimensions) {
  if (!bridges.length) return bridges;
  const anchors = junctions(roads, water);
  return bridges.flatMap(({ deck, links: [first, last] }) => {
    const { x1, z1 } = first, { x2, z2 } = last;
    const { width } = deck;
    const axis = { x1, z1, x2, z2, width };
    const length = Math.hypot(x2 - x1, z2 - z1);
    const dx = (x2 - x1) / length, dz = (z2 - z1) / length;
    const a = anchors.find(p => Math.hypot(p.x - x1, p.z - z1) < .001 && p.dx * dx + p.dz * dz >= .94);
    const b = anchors.find(p => Math.hypot(p.x - x2, p.z - z2) < .001 && p.dx * dx + p.dz * dz <= -.94);
    if (!a || !b) return [];
    const [near, far] = setbacks(a, b, width, profile);
    const [wet] = submergedSpans(water, axis);
    if (!wet || !dry(near, far, wet, length, profile.give)) return [];
    const start = { x: x1 + (x2 - x1) * near / length, z: z1 + (z2 - z1) * near / length, eased: true };
    const end = { x: x2 - (x2 - x1) * far / length, z: z2 - (z2 - z1) * far / length };
    if (clipsStreet({ x1: start.x, z1: start.z, x2: end.x, z2: end.z, width }, roads, profile.sidewalk)) return [];
    return buildBridge({ axis, start, end, length: length - near - far }, profile) ?? [];
  });
}

/** The shorter way along the bank from one point on it to another. */
export function wayAround(water: Polygon[], a: { x: number; z: number }, b: { x: number; z: number }): number {
  return Math.min(...water.map(({ points }) => {
    let run = 0;
    const at = [a, b].map(() => NaN);
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length];
      [a, b].forEach((s, k) => {
        if (Number.isNaN(at[k]) && pointToSegmentDist(s.x, s.z, p.x, p.z, q.x, q.z) < .01) at[k] = run + Math.hypot(s.x - p.x, s.z - p.z);
      });
      run += Math.hypot(q.x - p.x, q.z - p.z);
    });
    const apart = Math.abs(at[0] - at[1]);
    return Number.isNaN(apart) ? Infinity : Math.min(apart, run - apart);
  }));
}

/** Rank direct bank connections. The grade fits inside the span, never on
 * the inland streets. No random draws or legacy bridge candidates. */
export function planBridges(roads: RoadSegment[], water: Polygon[], profile: BridgeProfile,
  boundary?: Polygon, existing?: GenerateCityContext): Bridge[] {
  if (!water.length || profile.maxSpan <= 0) return [];
  const ends = junctions(roads, water);
  // `last` is only for water that nothing else crosses.
  const candidates: (Candidate & { alignment: number; last: boolean })[] = [];
  for (const [i, a] of ends.entries()) for (let j = i + 1; j < ends.length; j++) {
    const b = ends[j], x = b.x - a.x, z = b.z - a.z;
    const length = Math.hypot(x, z), width = Math.min(a.width, b.width);
    if (length > profile.maxSpan || length < 3 * width) continue;
    if (profile.inside && ![a, b].every(p => profile.inside!(p, width / 2 + profile.sidewalk))) continue;
    const alignment = Math.min(a.dx * x + a.dz * z, -b.dx * x - b.dz * z) / length;
    if (alignment < 0.94) continue;
    const axis = { x1: a.x, z1: a.z, x2: b.x, z2: b.z, width };
    const [wet, extra] = submergedSpans(water, axis);
    if (!wet || extra || Math.max(wet.t0, 1 - wet.t1) * length > profile.bankReach) continue;
    if (boundary) {
      const parts = clipSegmentToBoundary(axis, boundary);
      if (parts.length !== 1 || Math.hypot(parts[0].x2 - parts[0].x1,
        parts[0].z2 - parts[0].z1) < length - 0.001) continue;
    }
    const [near, far] = setbacks(a, b, width, profile);
    const last = !dry(near, far, wet, length) || length - near - far < (profile.minSpan ?? 0);
    if (last && (!profile.shortest || !dry(near, far, wet, length, profile.give) || length - near - far < profile.shortest)) continue;
    if (profile.minSaving && wayAround(water, pointAt(axis, wet.t0), pointAt(axis, wet.t1)) - (wet.t1 - wet.t0) * length < profile.minSaving) continue;
    // A low bridge may never skip a nearer road. That requires a flyover.
    if (roads.some(r => {
      const hit = segmentCrossing(axis, r);
      return hit && Math.hypot(hit.x - a.x, hit.z - a.z) > 0.01 &&
        Math.hypot(hit.x - b.x, hit.z - b.z) > 0.01;
    })) continue;
    if (existing?.roads.some(r => overlaps(axis, { ...r, width: r.width ?? 4 })) ||
      existing?.locations.some(o => hitsStructure(axis, o))) continue;
    const start: OverpassPoint = { x: a.x + x * near / length, z: a.z + z * near / length, eased: true };
    const end = { x: b.x - x * far / length, z: b.z - z * far / length };
    candidates.push({ axis, length: length - near - far, alignment, start, end, last });
  }
  candidates.sort((a, b) => b.axis.width - a.axis.width || b.alignment - a.alignment || a.length - b.length);
  const selected: RoadSegment[] = [];
  const spans: Bridge[] = [];
  for (const candidate of candidates) {
    const { axis } = candidate;
    if (candidate.last) continue;
    if (selected.some(s => overlaps({ ...s, width: profile.spacing }, { ...axis, width: profile.spacing }))) continue;
    const bridge = buildBridge(candidate, profile);
    if (!bridge) continue;
    selected.push(axis);
    spans.push(bridge);
  }
  if (spans.length) return spans;
  const only = candidates.find(c => c.last), bridge = only && buildBridge(only, profile);
  return bridge ? [bridge] : [];
}
