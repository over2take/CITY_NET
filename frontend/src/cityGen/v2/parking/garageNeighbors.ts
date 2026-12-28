import { orient, selectBuilding } from '../buildings/modelSelection';
import { type BuildingModel, type BuildingRole } from '../../buildingSelection';
import { footprintOnRoad } from '../../collision';
import type { GaragePlan } from './garageSites';
import { seedFrom, stageRng } from '../../rng';
import { streetEdges } from '../../streetBuilding';
import { frontageOffsets, parkingSpace, type ParkingInput } from './surfaceParking';
import type { Block, Obstacle, RawBuilding } from '../../types';

/** Reclaim unused frontage after ordinary plots settle. Reserve the entire
 * curb approach for each neighbor, including the gap in front of its doors. */
export function garageNeighbors(plans: GaragePlan[], models: BuildingModel[],
  input: Omit<ParkingInput, 'sites' | 'density'>) {
  const { grid, blocked } = parkingSpace({ ...input, reserved: input.reserved.concat(plans.map(p => p.reservation)) });
  const ignore = new Set<Obstacle>();
  const parts: RawBuilding[] = [];
  const approaches: Block[] = [];
  for (const { site } of plans) {
    const edges = streetEdges(site, input.streets, 14);
    const rng = stageRng(seedFrom([site.x, site.z].join(':')), 'garage-neighbors');
    const used = new Set<string>();
    const roles: BuildingRole[] = ['storefront', 'residential', 'workshop'];
    for (const [span, depth] of [[32, 28], [24, 20], [18, 15], [14, 12]]) {
      for (const { horizontal, start, end, curb, sign, inset } of edges) {
        if (end - start < span) continue;
        const far = sign * ((horizontal ? site.z : site.x) - curb) + (horizontal ? site.d : site.w) / 2;
        if (inset + depth + 2 > far) continue;
        for (const offset of frontageOffsets(end - start - span)) {
          const u = (start + end) / 2 + offset;
          function rect(length: number) {
            const v = curb + sign * (inset + depth - length / 2);
            return horizontal ? { x: u, z: v, w: span, d: length } : { x: v, z: u, w: length, d: span };
          }
          const area = rect(inset + depth);
          const lot = rect(depth);
          if (grid.overlapsBlock({ ...area, w: area.w + 6, d: area.d + 6 }, ignore) ||
            blocked(area.x, area.z, area.w, area.d, 3) ||
            footprintOnRoad(input.streets, lot.x, lot.z, lot.w, lot.d)) continue;
          const local = { x: 0, z: 0, w: span, d: depth };
          for (let i = 0; i < roles.length; i++) {
            const role = roles[(used.size + i) % roles.length];
            const model = selectBuilding(models, role, local, rng, used, new Set(), .8);
            if (!model) continue;
            const id = 'gen_neighbor_' + approaches.length;
            for (const p of orient(model.parts, lot, horizontal, -sign)) {
              parts.push({ ...p, design: model.key, name: role === 'storefront' ? 'MARKETS' : 'URBAN', temp_block_id: id });
            }
            used.add(model.key);
            approaches.push(area);
            grid.add({ ...area, width: area.w, depth: area.d });
            break;
          }
        }
      }
    }
  }
  return { parts, approaches };
}
