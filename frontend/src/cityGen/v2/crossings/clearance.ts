import { buildOverpassGeometry, type DeckTile, type OverpassPillar } from '../../../utils/overpassHelpers';
import { footprintOnRoad } from '../../collision';
import type { Obstacle, OverpassSpec, RoadSegment } from '../../types';

// Match the box and tapered support dimensions in Overpasses.tsx.
const halfDepth = 0.25;
const pierRadius = 0.8;

function envelope(tile: DeckTile, width: number) {
  const sin = Math.abs(Math.sin(tile.pitch)), cos = Math.cos(tile.pitch);
  const reach = tile.length / 2 * cos + halfDepth * sin;
  const rise = tile.length / 2 * sin + halfDepth * cos;
  const x = Math.cos(tile.yaw), z = -Math.sin(tile.yaw);
  return { x: tile.x, z: tile.z, low: tile.y - rise, high: tile.y + rise,
    axes: [{ x, z, radius: reach }, { x: -z, z: x, radius: width / 2 }] };
}

type Box = ReturnType<typeof envelope>;

// Separating axes of both projected rectangles. Bound elevation over the
// whole tile so even a corner crossing on a ramp has to clear traffic.
export type Footprint = Pick<Box, 'x' | 'z' | 'axes'>;
function separated(a: Footprint, b: Footprint) {
  return a.axes.some(({ x, z, radius }) => {
    const distance = Math.abs((a.x - b.x) * x + (a.z - b.z) * z);
    const extent = b.axes.reduce((sum, axis) =>
      sum + axis.radius * Math.abs(axis.x * x + axis.z * z), 0);
    return distance > radius + extent;
  });
}

/** Whether two footprints on the ground leave each other alone. */
export const apart = (a: Footprint, b: Footprint) => separated(a, b) || separated(b, a);

/** The ground under a straight piece of road, square at both ends, with a margin along its sides. */
export function footprintOf({ x1, z1, x2, z2, width }: RoadSegment, margin: number): Footprint {
  const length = Math.hypot(x2 - x1, z2 - z1);
  const x = (x2 - x1) / length, z = (z2 - z1) / length;
  return { x: (x1 + x2) / 2, z: (z1 + z2) / 2,
    axes: [{ x, z, radius: length / 2 }, { x: -z, z: x, radius: (width ?? 4) / 2 + margin }] };
}

/** The four corners of a straight piece of road. */
export function cornersOf(road: RoadSegment) {
  const { x, z, axes: [u, v] } = footprintOf(road, 0);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({ x: x + a * u.x * u.radius + b * v.x * v.radius, z: z + a * u.z * u.radius + b * v.z * v.radius }));
}

/** The ground a building stands on, whichever way it is turned. */
export function standingOn(o: Obstacle): Footprint {
  const turn = Number(o.rotation) || 0, x = Math.cos(turn), z = -Math.sin(turn);
  return { x: o.x, z: o.z, axes: [{ x, z, radius: (Number(o.width) || 0) / 2 }, { x: -z, z: x, radius: (Number(o.depth) || 0) / 2 }] };
}

/** Whether a straight piece of road runs into something already on the map, whichever way that is turned.
 * It is seen from the building, so one that isn't turned gives the same answer as the shared check. */
export function hitsStructure({ x1, z1, x2, z2, width }: RoadSegment, o: Obstacle) {
  const turn = Number(o.rotation) || 0, c = Math.cos(turn), s = Math.sin(turn);
  const seen = (x: number, z: number) => turn ? { x: o.x + (x - o.x) * c - (z - o.z) * s, z: o.z + (x - o.x) * s + (z - o.z) * c } : { x, z };
  const a = seen(x1, z1), b = seen(x2, z2);
  return footprintOnRoad([{ x1: a.x, z1: a.z, x2: b.x, z2: b.z, width }], o.x, o.z, Number(o.width) || 0, Number(o.depth) || 0);
}

function blocksPier(box: Box, pier: OverpassPillar, headroom: number) {
  if (box.low > pier.height + headroom) return false;
  const [u, v] = box.axes.map(({ x, z, radius }) =>
    Math.max(0, Math.abs((pier.x - box.x) * x + (pier.z - box.z) * z) - radius));
  return Math.hypot(u, v) <= pierRadius;
}

function geometry(span: OverpassSpec, roads: RoadSegment[], other: OverpassSpec[]) {
  const { tiles, pillars } = buildOverpassGeometry(span.points, {
    width: span.width, height: span.height, rampLength: span.ramp_length,
    rampLengthStart: span.ramp_length_start, rampLengthEnd: span.ramp_length_end,
    pillarSpacing: span.pillar_spacing,
  }, roads, { otherOverpasses: other });
  return { boxes: tiles.map(t => envelope(t, span.width)), pillars };
}

// Compare the full, square-ended ramp footprint with each street and its
// sidewalks. Sharing a curb edge is legal, crossing it by any width is not.
export function clipsStreet(deck: RoadSegment, roads: RoadSegment[], sidewalk: number) {
  const span = footprintOf(deck, 0);
  // Ignore roundoff on the common edge at a fitted landing.
  span.axes[0].radius -= 1e-6;
  return roads.some(r => {
    if (r.x1 === r.x2 && r.z1 === r.z2) return false;
    return !apart(span, footprintOf(r, sidewalk));
  });
}

// Generated bridges have explicit end runs. Other spans can only suppress
// supports, so testing pairs independently is conservative. Preserve rank.
// What is `standing` already comes first, and isn't tested against itself.
export function clearCrossings(spans: OverpassSpec[], roads: RoadSegment[], headroom: number, standing: OverpassSpec[] = []) {
  const kept = [...standing];
  for (const span of spans) {
    const conflict = kept.some(previous => {
      const a = geometry(span, roads, [previous]);
      const b = geometry(previous, roads, [span]);
      return a.boxes.some(t => b.boxes.some(u =>
        t.low <= u.high + headroom && u.low <= t.high + headroom &&
        !apart(t, u))) ||
        a.pillars.some(p => b.boxes.some(t => blocksPier(t, p, headroom))) ||
        b.pillars.some(p => a.boxes.some(t => blocksPier(t, p, headroom)));
    });
    if (!conflict) kept.push(span);
  }
  return kept;
}
