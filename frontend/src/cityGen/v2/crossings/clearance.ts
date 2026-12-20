import { buildOverpassGeometry, type DeckTile, type OverpassPillar } from '../../../utils/overpassHelpers';
import type { OverpassSpec, RoadSegment } from '../../types';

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
function separated(a: Box, b: Box) {
  return a.axes.some(({ x, z, radius }) => {
    const distance = Math.abs((a.x - b.x) * x + (a.z - b.z) * z);
    const extent = b.axes.reduce((sum, axis) =>
      sum + axis.radius * Math.abs(axis.x * x + axis.z * z), 0);
    return distance > radius + extent;
  });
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

// Generated bridges have explicit end runs. Other spans can only suppress
// supports, so testing pairs independently is conservative. Preserve rank.
export function clearCrossings(spans: OverpassSpec[], roads: RoadSegment[], headroom: number) {
  const kept: OverpassSpec[] = [];
  for (const span of spans) {
    const conflict = kept.some(previous => {
      const a = geometry(span, roads, [previous]);
      const b = geometry(previous, roads, [span]);
      return a.boxes.some(t => b.boxes.some(u =>
        t.low <= u.high + headroom && u.low <= t.high + headroom &&
        !separated(t, u) && !separated(u, t))) ||
        a.pillars.some(p => b.boxes.some(t => blocksPier(t, p, headroom))) ||
        b.pillars.some(p => a.boxes.some(t => blocksPier(t, p, headroom)));
    });
    if (!conflict) kept.push(span);
  }
  return kept;
}
