import { createIsBlocked, footprintOnRoad, SpatialGrid } from './collision';
import type { SiteGroup } from './plazas';
import type { Block, Obstacle, RawBuilding, RoadSegment } from './types';
import type { Polygon } from './water';

/** Axis-aligned envelope of a part, including any native architectural yaw. */
export function envelope(part: Obstacle & { rotation?: number }): Obstacle {
  const c = Math.abs(Math.cos(part.rotation ?? 0)), s = Math.abs(Math.sin(part.rotation ?? 0));
  return { x: part.x, z: part.z, width: c * part.width + s * part.depth,
    depth: s * part.width + c * part.depth };
}

/** Fit a whole assembly to a straight road segment. In XZ a positive slope
 * needs negative Three.js yaw. Keep the assembly inside the lot's X interval.
 * Uniform plan scaling keeps wings and rooftop parts attached. */
export function faceStreet(parts: RawBuilding[], lot: Block, road: RoadSegment, side: number) {
  const dx = road.x2 - road.x1;
  if (!dx || !parts.length) return;
  const slope = (road.z2 - road.z1) / dx;
  const angle = Math.atan(slope);
  const c = Math.cos(angle), s = Math.sin(angle);
  const boxes = parts.map(envelope);
  const left = Math.min(...boxes.map(b => b.x - b.width / 2));
  const right = Math.max(...boxes.map(b => b.x + b.width / 2));
  const top = Math.min(...boxes.map(b => b.z - b.depth / 2));
  const bottom = Math.max(...boxes.map(b => b.z + b.depth / 2));
  const w = right - left, d = bottom - top;
  const projected = w * c + d * Math.abs(s);
  const scale = Math.min(1, lot.w / projected);
  if (scale < .6 || !Number.isFinite(scale)) return;
  const half = projected * scale / 2;
  if (lot.x - half < Math.min(road.x1, road.x2) || lot.x + half > Math.max(road.x1, road.x2)) return;
  const streetZ = road.z1 + (lot.x - road.x1) * slope;
  if ((streetZ - lot.z) * side < lot.d / 2) return;
  // Measure the sidewalk perpendicular to the road, even on steep grades.
  const setback = (road.width ?? 0) / 2 + 2.5;
  const z = streetZ - side * (setback + d * scale / 2) / c;
  const moved = parts.map(part => {
    const u = (part.x - (left + right) / 2) * scale;
    const v = (part.z - (top + bottom) / 2) * scale;
    return { ...part, x: lot.x + c * u - s * v, z: z + s * u + c * v,
      width: part.width * scale, depth: part.depth * scale, rotation: (part.rotation ?? 0) - angle };
  });
  return moved;
}

export function polygonEdges(water: Polygon[], boundary?: Polygon): RoadSegment[] {
  // Also check edges, since a thin inlet or a concave boundary can pass
  // between the corner samples used by the normal placement checks.
  return (boundary ? [...water, boundary] : water).flatMap(({ points }) =>
    points.map((p, i) => {
      const q = points[(i + 1) % points.length];
      return { x1: p.x, z1: p.z, x2: q.x, z2: q.z, width: 0 };
    }));
}

interface FrontageInput {
  groups: SiteGroup[];
  blocks: Block[];
  buildings: RawBuilding[];
  towers: Map<number, Block>;
  streets: RoadSegment[];
  roads: RoadSegment[];
  decks: RoadSegment[];
  plazas: Block[];
  existing: Obstacle[];
  water: Polygon[];
  boundary?: Polygon;
}

/** Final placement pass. A clipped boulevard can have several pieces. Never
 * rotate a partial group or change the original generator's random sequence. */
export function alignFrontages(input: FrontageInput): void {
  const { groups, buildings, blocks, towers, roads, decks, plazas, existing, water, boundary } = input;
  const streets = input.streets.filter(r => r.x1 !== r.x2 && r.z1 !== r.z2);
  if (!streets.length) return;
  const lots = new Map<string, { lot: Block; side: number }>();
  for (const { site, first, end, frontage } of groups) {
    if (!frontage) continue;
    for (let i = first; i < end; i++) {
      const lot = blocks[i];
      if (towers.has(i)) continue;
      const gap = (site.z - lot.z) * frontage + (site.d - lot.d) / 2;
      if (Math.abs(gap) < 1) lots.set('gen_' + i, { lot, side: frontage });
    }
  }
  if (!lots.size) return;

  const grid = new SpatialGrid(existing.map(envelope));
  for (const p of plazas) grid.add({ x: p.x, z: p.z, width: p.w, depth: p.d });
  const rows = new Map<string, RawBuilding[]>();
  for (const part of buildings) {
    const id = part.temp_block_id;
    if (!id || !lots.has(id)) grid.add(envelope(part));
    else {
      const row = rows.get(id) ?? [];
      row.push(part);
      rows.set(id, row);
    }
  }
  // Leave room for failed fits and parks in neighboring lots too.
  const originals = Array.from(rows, ([id, parts]) => ({ id, boxes: parts.map(envelope) }));
  const blocked = createIsBlocked(grid, [...decks, ...polygonEdges(water, boundary)], true, water, boundary);
  // faceStreet guarantees the perpendicular setback on its own segment.
  // A world-axis box would falsely clip it. Check all other roads as usual.
  const segments = streets.map(road => ({ road, others: roads.filter(r => r !== road) }));
  for (const [id, parts] of rows) {
    const { lot, side } = lots.get(id)!;
    if (parts.some(b => b.name === 'PARK' || b.name === 'HOLOTREE_CANOPY')) continue;
    for (const { road, others } of segments) {
      const moved = faceStreet(parts, lot, road, side);
      if (!moved) continue;
      const boxes = moved.map(envelope);
      if (boxes.some(b => footprintOnRoad(others, b.x, b.z, b.width, b.depth) ||
          blocked(b.x, b.z, b.width, b.depth, 0) ||
          originals.some(o => o.id !== id && o.boxes.some(q =>
            2 * Math.abs(q.x - b.x) < q.width + b.width &&
            2 * Math.abs(q.z - b.z) < q.depth + b.depth)))) continue;
      moved.forEach((part, i) => Object.assign(parts[i], part));
      boxes.forEach(grid.add);
      break;
    }
  }
}
