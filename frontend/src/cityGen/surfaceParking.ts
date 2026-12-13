import { createIsBlocked, footprintOnRoad, SpatialGrid } from './collision';
import { envelope, polygonEdges } from './frontage';
import { seedFrom, stageRng } from './rng';
import type { Block, Obstacle, RawBuilding, Rng, RoadSegment } from './types';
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
const SINGLE = 13;
const DOUBLE = 28;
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
  // Proximity only counts buildings, never trees, lane reservations or water.
  const structures = new SpatialGrid(buildings.filter(p => !p.parent_name && p.name !== 'PARK').map(envelope));
  const ignore = new Set<Obstacle>();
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
      const start = Math.max(Math.min(a, b), center - span / 2) + 1;
      const end = Math.min(Math.max(a, b), center + span / 2) - 1;
      if (end - start < SINGLE) return [];
      const sign = Math.sign(offset);
      const curb = cross + sign * ((road.width ?? 0) / 2);
      const inset = Math.max(SETBACK, gap - (road.width ?? 0) / 2);
      return [{ horizontal, start, end, sign, curb, inset, depth }];
    });
    const first = Math.floor(rng() * edges.length);
    const sizes = [[SINGLE, 6], [SINGLE, 4], [SINGLE, 3]];
    if (site.w * site.d >= 2400) sizes.unshift([SINGLE, 10]);
    if (site.w * site.d >= 4800) sizes.unshift([DOUBLE, 10], [DOUBLE, 6]);
    for (const [width, count] of sizes) {
      let best: { score: number; place: () => void } | undefined;
      const length = PITCH * count + 1;
      for (let k = 0; k < edges.length; k++) {
        const { horizontal, start, end, sign, curb, inset, depth } = edges[(first + k) % edges.length];
        if (depth < length + inset) continue;
        const run = end - start - width;
        if (run < 0) continue;
        // Test the center first, then alternate toward the two ends.
        const steps = 2 * Math.ceil(run / 8);
        for (let j = 0; j <= steps; j++) {
          const offset = (j % 2 ? -1 : 1) * Math.ceil(j / 2) * run / (steps || 1);
          const u = (start + end) / 2 + offset;
          function rect(v: number, w: number, d: number) {
            const cross = curb + sign * v;
            return horizontal ? { x: u, z: cross, w, d } : { x: cross, z: u, w: d, d: w };
          }
          const area = rect((inset + length) / 2, width, inset + length);
          if (blocked(area.x, area.z, area.w, area.d, .5)) continue;
          const pad = rect(inset + length / 2, width, length);
          if (footprintOnRoad(streets, pad.x, pad.z, pad.w, pad.d)) continue;
          // Prefer a short walk to an existing building. Break ties toward
          // the center of the frontage, including when a block is empty.
          const near = structures.overlapsBlock({ ...pad, w: pad.w + 20, d: pad.d + 20 }, ignore);
          const score = (near ? 0 : 2) + Math.abs(offset) / (run || 1);
          if (best && score >= best.score) continue;
          best = {
            score,
            place() {
              grid.add({ x: area.x, z: area.z, width: area.w, depth: area.d });
              drawLot(out, 'gen_parking_' + index, rng, rect, horizontal, inset, width, count);
            },
          };
          if (score === 0) break;
        }
        if (best?.score === 0) break;
      }
      if (best) {
        best.place();
        break;
      }
    }
  }
  return out;
}

function drawLot(
  out: RawBuilding[], id: string, rng: Rng, rect: (v: number, w: number, d: number) => Block,
  horizontal: boolean, inset: number, width: number, count: number,
) {
  function box(dx: number, v: number, w: number, d: number, height = .04, root = false) {
    const p = rect(inset + .5 + v, w, d);
    out.push({
      x: p.x + (horizontal ? dx : 0), z: p.z + (horizontal ? 0 : dx),
      width: p.w, depth: p.d, y: .03, height, color: '', shape: 'box', name: 'URBAN',
      temp_block_id: id, ...(root ? {} : { parent_name: 'ROOT' }),
    });
  }
  const centers = width === DOUBLE ? [-7.5, 7.5] : [0];
  for (const center of centers) {
    // An inner stripe keeps every part within the editor's parent search.
    for (const side of [-1, 1]) {
      const root = center === 0 ? side < 0 : center < 0 && side > 0;
      box(center + side * 6, count * PITCH / 2, .1, count * PITCH, .04, root);
      const free = Math.floor(rng() * count);
      for (let i = 0; i <= count; i++) {
        box(center + side * 4.55, i * PITCH, 3, .1);
        if (i < count && i !== free && rng() < .7) box(center + side * 4.55, (i + .5) * PITCH, 2.2, 1.15, .65);
      }
    }
  }
}
