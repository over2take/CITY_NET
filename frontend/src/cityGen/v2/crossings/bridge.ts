import { footprintOnRoad } from '../../collision';
import { pointToSegmentDist, type OverpassPoint } from '../../../utils/overpassHelpers';
import type { GenerateCityContext, OverpassSpec, RoadSegment } from '../../types';
import { clipSegmentToBoundary, pointInWater, segmentCrossing, submergedSpans, type Polygon } from '../../water';
import { overlaps } from './flyover';

interface Candidate {
  axis: RoadSegment & { width: number };
  length: number;
  alignment: number;
  start: OverpassPoint;
  end: OverpassPoint;
}

type Bridge = { deck: OverpassSpec; links: RoadSegment[] };

/** Both links point from the surface junction toward the deck. Only the
 * surface mouths participate in street fitting. The ramps are reserved. */
export function bridgeAccess(bridges: Bridge[]) {
  const links = bridges.flatMap(({ links: [a, b] }) => [a,
    { ...b, x1: b.x2, z1: b.z2, x2: b.x1, z2: b.z1 }]);
  const mouths = links.map(({ x1: x, z1: z }) => ({ x, z }));
  const reserved = [...links, ...bridges.flatMap(({ deck }) => deck.points.slice(1).map((p, i) => ({
    x1: deck.points[i].x, z1: deck.points[i].z, x2: p.x, z2: p.z, width: deck.width,
  })))];
  return { links, mouths, reserved };
}

interface BridgeProfile {
  sidewalk: number;
  maxSpan: number;
  bankReach: number;
  spacing: number;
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

/** Rank direct bank connections. The grade fits inside the span, never on
 * the inland streets. No random draws or legacy bridge candidates. */
export function planBridges(roads: RoadSegment[], water: Polygon[], profile: BridgeProfile,
  boundary?: Polygon, existing?: GenerateCityContext): Bridge[] {
  if (!water.length || profile.maxSpan <= 0) return [];
  const ends = junctions(roads, water);
  const candidates: Candidate[] = [];
  for (const [i, a] of ends.entries()) for (let j = i + 1; j < ends.length; j++) {
    const b = ends[j], x = b.x - a.x, z = b.z - a.z;
    const length = Math.hypot(x, z), width = Math.min(a.width, b.width);
    if (length > profile.maxSpan || length < 3 * width) continue;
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
    // A skew deck must clear the river-facing sidewalk across its whole
    // width. Project the near corner and the curb onto the street normal.
    const setback = (streets: RoadSegment[]) => Math.max(...streets.map(r => {
      const u = r.x2 - r.x1, v = r.z2 - r.z1, scale = length * Math.hypot(u, v);
      const sin = Math.abs(x * v - z * u) / scale;
      const cos = Math.abs(x * u + z * v) / scale;
      return ((r.width ?? 4) / 2 + profile.sidewalk + width / 2 * cos) / sin;
    }));
    const near = setback(a.streets), far = setback(b.streets);
    if (near > wet.t0 * length || far > (1 - wet.t1) * length) continue;
    // A low bridge may never skip a nearer road. That requires a flyover.
    if (roads.some(r => {
      const hit = segmentCrossing(axis, r);
      return hit && Math.hypot(hit.x - a.x, hit.z - a.z) > 0.01 &&
        Math.hypot(hit.x - b.x, hit.z - b.z) > 0.01;
    })) continue;
    if (existing?.roads.some(r => overlaps(axis, { ...r, width: r.width ?? 4 })) ||
      existing?.locations.some(o => footprintOnRoad([axis], o.x, o.z, Number(o.width) || 0, Number(o.depth) || 0))) continue;
    const start: OverpassPoint = { x: a.x + x * near / length, z: a.z + z * near / length, eased: true };
    const end = { x: b.x - x * far / length, z: b.z - z * far / length };
    candidates.push({ axis, length: length - near - far, alignment, start, end });
  }
  candidates.sort((a, b) => b.axis.width - a.axis.width || b.alignment - a.alignment || a.length - b.length);
  const selected: RoadSegment[] = [];
  const spans: Bridge[] = [];
  for (const { axis, length, start, end } of candidates) {
    if (selected.some(s => overlaps({ ...s, width: profile.spacing }, { ...axis, width: profile.spacing }))) continue;

    const { x1, z1, x2, z2, width } = axis;
    const ramp = length * 0.4;
    if (ramp * profile.maxGrade <= 0.3) continue;
    selected.push(axis);
    const links = [
      { x1, z1, x2: start.x, z2: start.z, width },
      { x1: end.x, z1: end.z, x2, z2, width },
    ];
    const deck = { points: [start, end], width,
      height: Math.min(profile.rise, ramp * profile.maxGrade / 1.5 - 0.2), pillar_spacing: profile.pillarSpacing,
      ramp_length: ramp, ramp_length_start: ramp, ramp_length_end: ramp };
    spans.push({ deck, links });
  }
  return spans;
}
