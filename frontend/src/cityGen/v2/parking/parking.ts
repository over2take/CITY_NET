import { seedFrom, stageRng } from '../../rng';
import type { RawBuilding, ServiceAlley } from '../../types';

/** The alley planner already checked the whole site for streets, decks,
 * water and other structures. Stay inside the rear setback of each parcel. */
export function alleyParking(lanes: readonly ServiceAlley[], buildings: readonly RawBuilding[]) {
  const parts = new Map<string, RawBuilding[]>();
  for (const part of buildings) {
    const id = part.temp_block_id;
    if (!id) continue;
    const row = parts.get(id) ?? [];
    row.push(part);
    parts.set(id, row);
  }
  const details: RawBuilding[] = [];
  for (const lane of lanes) {
    const horizontal = lane.w > lane.d;
    const axis = horizontal ? 'z' : 'x';
    const size = horizontal ? 'depth' : 'width';
    for (const lot of lane.lots) {
      const row = parts.get(lot.plotId);
      const root = row?.find(p => !p.parent_name);
      if (!row || !root || row.some(p => p.rotation)) continue;
      const side = Math.sign(lot[axis] - lane[axis]);
      const edge = lot[axis] - side * (horizontal ? lot.d : lot.w) / 2;
      const gap = Math.min(...row.map(p => side * (p[axis] - edge) - p[size] / 2));
      if (gap < 2.2) continue;
      const parallel = gap < 3.6;
      const pitch = parallel ? 4 : 2.2;
      const depth = parallel ? 1.6 : 3;
      const span = horizontal ? lot.w : lot.d;
      const count = Math.min(parallel ? 3 : 6, Math.floor((span - 1) / pitch));
      if (count < 2) continue;
      const half = count * pitch / 2;
      const rng = stageRng(seedFrom([lot.plotId, lot.x, lot.z].join(':')), 'parking');
      const name = root.name;
      const strip: RawBuilding[] = [];
      function box(u: number, v: number, w: number, d: number, height = .04) {
        const across = edge + side * (.2 + v);
        strip.push({
          name, temp_block_id: lot.plotId, parent_name: 'ROOT',
          color: '', shape: 'box', y: .03, height,
          x: horizontal ? lot.x + u : across, z: horizontal ? across : lot.z + u,
          width: horizontal ? w : d, depth: horizontal ? d : w,
        });
      }
      // Open mouths face the lane. Leave at least one empty bay for access.
      box(0, depth, half * 2 + .1, .1);
      const free = Math.floor(rng() * count);
      for (let i = 0; i <= count; i++) {
        const u = i * pitch - half;
        box(u, depth / 2, .1, depth);
        if (i < count && i !== free && rng() < .55) {
          box(u + pitch / 2, depth / 2, parallel ? 2.4 : 1.2, parallel ? 1 : 2.1, .65);
        }
      }
      // The editor links children through the root's neighboring grid cells.
      if (strip.every(p => Math.hypot(p.x - root.x, p.z - root.z) < 20)) details.push(...strip);
    }
  }
  return details;
}
