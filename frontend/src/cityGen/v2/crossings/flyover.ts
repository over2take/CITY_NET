import { footprintOnRoad } from '../../collision';
import { pointToSegmentDist } from '../../../utils/overpassHelpers';
import type { Obstacle, OverpassSpec, RoadSegment } from '../../types';
import { segmentCrossing } from '../../water';

interface FlyoverProfile {
  sidewalk?: number;
  halfSpan: number;
  ramp: number;
  height: number;
  minimumHeight: number;
  pillarSpacing: number;
}

// The closest pair on two disjoint segments includes at least one endpoint.
// Round end caps also protect the pavement where a ramp touches down.
export function overlaps(a: RoadSegment, b: RoadSegment) {
  if (!a.width || !b.width || segmentCrossing(a, b)) return true;
  const distance = (x: number, z: number, r: RoadSegment) =>
    pointToSegmentDist(x, z, r.x1, r.z1, r.x2, r.z2);
  return Math.min(distance(a.x1, a.z1, b), distance(a.x2, a.z2, b),
    distance(b.x1, b.z1, a), distance(b.x2, b.z2, a)) <= (a.width + b.width) / 2;
}

/** Keep the through street in the placement footprint until the surface
 * network is final. Only the selected route loses its elevated section. */
export function surfaceTails(roads: readonly RoadSegment[], route: RoadSegment, [start, end]: OverpassSpec['points']) {
  return roads.flatMap(r => r === route ? [
    { ...route, x2: start.x, z2: start.z },
    { ...route, x1: end.x, z1: end.z },
  ] : [r]);
}

/** Replace the middle of a straight road only when all crossing pavement
 * fits under the level deck. Keep surface tails for both connections. */
export function planFlyover(
  roads: readonly RoadSegment[], route: RoadSegment, crossing: RoadSegment,
  { sidewalk = 0, halfSpan, ramp, height, minimumHeight, pillarSpacing }: FlyoverProfile,
  existing?: { roads: RoadSegment[]; locations: Obstacle[] },
): { roads: RoadSegment[]; deck: OverpassSpec } | undefined {
  const center = segmentCrossing(route, crossing);
  const { width, x1, z1, x2, z2 } = route;
  if (!center || !width || ramp <= 0 || ramp >= halfSpan || height < minimumHeight) return;
  const length = Math.hypot(x2 - x1, z2 - z1);
  const approach = Math.hypot(center.x - x1, center.z - z1);
  if (Math.min(approach, length - approach) <= halfSpan) return;

  const at = (s: number) => ({
    x: center.x + (x2 - x1) * s / length,
    z: center.z + (z2 - z1) * s / length,
  });
  const start = at(-halfSpan), end = at(halfSpan);
  // Existing map objects must stay clear of the complete deck, including supports.
  const span = { x1: start.x, z1: start.z, x2: end.x, z2: end.z, width: width + 2 * sidewalk };
  if (existing?.roads.some(r => overlaps(span, { ...r, width: r.width ?? width }))) return;
  if (existing?.locations.some(o => footprintOnRoad([span], o.x, o.z,
    Number(o.width) || 0, Number(o.depth) || 0))) return;
  for (const sign of [-1, 1]) {
    const foot = at(sign * halfSpan), crest = at(sign * (halfSpan - ramp));
    const slope = { x1: foot.x, z1: foot.z, x2: crest.x, z2: crest.z, width: span.width };
    if (roads.some(r => r !== route && overlaps(slope, r))) return;
  }
  return {
    roads: surfaceTails(roads, route, [start, end]),
    deck: {
      points: [start, end], width, height, pillar_spacing: pillarSpacing,
      ramp_length: ramp, ramp_length_start: ramp, ramp_length_end: ramp,
    },
  };
}
