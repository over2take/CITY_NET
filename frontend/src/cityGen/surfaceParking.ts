import { createIsBlocked, footprintOnRoad, SpatialGrid } from './collision';
import { envelope, polygonEdges } from './frontage';
import { seedFrom, stageRng } from './rng';
import type { Block, Obstacle, RawBuilding, RoadSegment } from './types';
import type { Polygon } from './water';

interface ParkingInput {
  sites: Block[];
  streets: RoadSegment[];
  decks: RoadSegment[];
  existing: Obstacle[];
  buildings: RawBuilding[];
  reserved: Block[];
  water: Polygon[];
  boundary?: Polygon;
  density: number;
}

const PITCH = 2.3;
const WIDTH = 13;
const SETBACK = 2.5;

/** Find one continuous street approach per block. Prefer a longer pair of rows
 * over several disconnected pockets. The six-unit central aisle stays clear. */
export function surfaceParking(input: ParkingInput): RawBuilding[] {
  const { sites, streets, decks, existing, buildings, reserved, water, boundary, density } = input;
  if (density <= 0) return [];
  const grid = new SpatialGrid(existing.map(envelope));
  for (const part of buildings) grid.add(envelope(part));
  for (const b of reserved) grid.add({ x: b.x, z: b.z, width: b.w, depth: b.d });
  const blocked = createIsBlocked(grid, [...decks, ...polygonEdges(water, boundary)], true, water, boundary);
  const out: RawBuilding[] = [];
  for (const [index, site] of sites.entries()) {
    const rng = stageRng(seedFrom([site.x, site.z, site.w, site.d].join(':')), 'surface-parking');
    if (rng() * 100 >= density) continue;
    const edges = streets.flatMap(road => {
      const { x1, x2, z1, z2 } = road;
      const horizontal = z1 === z2;
      if (!horizontal && x1 !== x2) return [];
      const [a, b, cross] = horizontal ? [x1, x2, z1] : [z1, z2, x1];
      const offset = (horizontal ? site.z : site.x) - cross;
      const depth = horizontal ? site.d : site.w;
      const gap = Math.abs(offset) - depth / 2;
      if (gap < 0 || gap > 8) return [];
      const center = horizontal ? site.x : site.z;
      const span = horizontal ? site.w : site.d;
      const start = Math.max(Math.min(a, b), center - span / 2) + WIDTH / 2 + 1;
      const end = Math.min(Math.max(a, b), center + span / 2) - WIDTH / 2 - 1;
      if (end < start) return [];
      const sign = Math.sign(offset);
      const curb = cross + sign * ((road.width ?? 0) / 2);
      const inset = Math.max(SETBACK, gap - (road.width ?? 0) / 2);
      return [{ horizontal, start, end, sign, curb, inset, depth }];
    });
    const first = Math.floor(rng() * edges.length);
    search: for (const count of [6, 4, 3]) {
      const length = PITCH * count + 1;
      for (let k = 0; k < edges.length; k++) {
        const { horizontal, start, end, sign, curb, inset, depth } = edges[(first + k) % edges.length];
        if (depth < length + inset) continue;
        const steps = Math.ceil((end - start) / 4);
        for (let j = 0; j <= steps; j++) {
          const u = start + (end - start) * j / (steps || 1);
          function rect(v: number, w: number, d: number) {
            const cross = curb + sign * v;
            return horizontal ? { x: u, z: cross, w, d } : { x: cross, z: u, w: d, d: w };
          }
          const area = rect((inset + length) / 2, WIDTH, inset + length);
          if (blocked(area.x, area.z, area.w, area.d, .5)) continue;
          const pad = rect(inset + length / 2, WIDTH, length);
          if (footprintOnRoad(streets, pad.x, pad.z, pad.w, pad.d)) continue;
          grid.add({ x: area.x, z: area.z, width: area.w, depth: area.d });
          const id = 'gen_parking_' + index;
          function box(dx: number, v: number, w: number, d: number, height = .04, root = false) {
            const p = rect(inset + .5 + v, w, d);
            out.push({
              x: p.x + (horizontal ? dx : 0), z: p.z + (horizontal ? 0 : dx),
              width: p.w, depth: p.d, y: .03, height, color: '', shape: 'box', name: 'URBAN',
              temp_block_id: id, ...(root ? {} : { parent_name: 'ROOT' }),
            });
          }
          // The first side stripe is the editing root. No slab across the driveway.
          for (const side of [-1, 1]) {
            box(side * 6, count * PITCH / 2, .1, count * PITCH, .04, side < 0);
            const free = Math.floor(rng() * count);
            for (let i = 0; i <= count; i++) {
              box(side * 4.55, i * PITCH, 3, .1);
              if (i < count && i !== free && rng() < .7) box(side * 4.55, (i + .5) * PITCH, 2.2, 1.15, .65);
            }
          }
          break search;
        }
      }
    }
  }
  return out;
}
