import { architectureParts } from './architecture';
import { architectureCatalog } from './architectureCatalog';
import { envelope, faceStreet } from './frontage';
import { seedFrom, stageRng } from './rng';
import type { Block, RawBuilding, RoadSegment, ServiceAlley } from './types';
import type { planAlley } from './alleys';

type Plan = NonNullable<ReturnType<typeof planAlley>>;
const shops = ['Market Row', 'South Arcade', 'The Foundry Lofts', 'Junction Books', 'Radius House'];
const residentialFront = ['Canal Walk', 'Junction Books', 'Alley Row', 'Garden Court'];
const homes = ['Cedar Terrace', 'Garden Court', 'Juniper Flats', 'Railhouse', 'Eastbank'];

/** Use local land value only within ordinary urban neighborhoods. */
export function rowProfile(value: number) {
  return value < .36
    ? { open: true, lane: 12, front: 27, rear: 36, gap: 6, scale: .72 }
    : { open: false, lane: 10, front: 22, rear: 27, gap: 4, scale: .79 };
}

/** The side streets still have to be continuous alongside the whole block.
 * Use the shallow end for planning, then fit the front row to the true curb. */
export function boulevardEdge(site: Block, side: number, roads: RoadSegment[]) {
  const left = site.x - site.w / 2, right = site.x + site.w / 2;
  for (const road of roads) {
    if (road.x1 === road.x2 || road.z1 === road.z2 ||
        Math.min(road.x1, road.x2) > left || Math.max(road.x1, road.x2) < right) continue;
    const slope = (road.z2 - road.z1) / (road.x2 - road.x1);
    const z = road.z1 + ((side * slope > 0 ? left : right) - road.x1) * slope;
    const gap = side * (z - site.z) - site.d / 2;
    if (gap >= 5 && gap <= 8) return { road, projected: { ...road, z1: z, z2: z } };
  }
}

export function streetRow(site: Block, plan: Plan, value: number, first: number,
  front: number, boulevard?: RoadSegment) {
  const { alongX, halfLot } = plan;
  const profile = rowProfile(value);
  const seed = seedFrom([site.x, site.z, site.w, site.d].join('/'));
  const rng = stageRng(seed, 'street-row');
  const parts: RawBuilding[] = [];
  const lots: ServiceAlley['lots'] = [];
  const axis = alongX ? 'x' : 'z', cross = alongX ? 'z' : 'x';
  const width = alongX ? 'w' : 'd', depth = alongX ? 'd' : 'w';
  const id = () => 'gen_row_' + first + '_' + lots.length;

  for (const side of [front, -front]) {
    const street = side === front;
    const row = halfLot(site, side);
    const count = Math.max(1, Math.round(row[width] / (street ? profile.front : profile.rear)));
    const pitch = row[width] / count;
    const list = street ? (profile.open ? residentialFront : shops) : homes;
    const offset = Math.floor(rng() * list.length);
    const face = alongX ? (side > 0 ? 'south' : 'north') : (side > 0 ? 'east' : 'west');
    function place(lot: Block, name: string) {
      const room = Math.min(lot[depth] - 1, street ? 17 : 25 + rng() * 6);
      if (room < 10 || lot[width] < 10) return;
      const footprint = { ...lot, [depth]: room, [cross]: lot[cross] + side * ((lot[depth] - room) / 2 - .5) };
      const model = architectureCatalog.find(p => p.name === name)!;
      const original = architectureParts(model, footprint, face);
      const group = street && boulevard ? faceStreet(original, lot, boulevard, side) : original;
      if (!group) return;
      const plotId = id();
      const scale = Math.min(profile.scale, Math.sqrt(footprint.w * footprint.d / (model.width * model.depth)));
      for (const p of group) {
        const box = envelope(p);
        const clearance = side * (box[cross] - site[cross]) - (alongX ? box.depth : box.width) / 2;
        if (clearance < profile.lane / 2) return;
        parts.push({ ...p, name: shops.includes(name) ? 'MARKETS' : 'URBAN', y: p.y * scale,
          height: p.height * scale, temp_block_id: plotId });
      }
      lots.push({ ...lot, plotId });
      return true;
    }
    for (let i = 0; i < count; i++) {
      const lot = { ...row, [width]: pitch - profile.gap,
        [axis]: row[axis] - row[width] / 2 + (i + .5) * pitch };
      // Reserve a separate service building only on a deep balanced corner.
      if (!street && !profile.open && i === count - 1 && lot[depth] >= 32) {
        const service = { ...lot, [depth]: 12, [cross]: lot[cross] - side * (lot[depth] - 12) / 2 };
        if (!place(service, 'East Viaduct')) return;
        lot[depth] -= 15;
        lot[cross] += side * 7.5;
      }
      if (!place(lot, list[(offset + i) % list.length])) return;
    }
  }
  return { parts, lots };
}
