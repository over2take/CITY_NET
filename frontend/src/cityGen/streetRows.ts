import { catalogModels, rowRoles, selectBuilding, type BuildingModel, type BuildingRole } from './buildingSelection';
import { envelope, faceStreet } from './frontage';
import { seedFrom, stageRng } from './rng';
import type { Block, RawBuilding, RoadSegment, ServiceAlley } from './types';
import type { planAlley } from './alleys';

type Plan = NonNullable<ReturnType<typeof planAlley>>;
const rowModels = catalogModels().flatMap((model): BuildingModel[] => {
  // Mixed-use shops can occupy retail frontage as well as campus office lots.
  if (['Market Row', 'South Arcade', 'The Foundry Lofts'].includes(model.key)) return [{ ...model, role: 'storefront' }];
  return rowRoles.has(model.role) ? [model] : [];
});

export function streetModels(custom: BuildingModel[]) {
  return [...rowModels, ...custom.filter(m => rowRoles.has(m.role))];
}

/** Rotate local south-facing assemblies together. Keep axis-aligned boxes
 * unrotated so their rear setbacks still accept alley parking. */
function orient(parts: RawBuilding[], footprint: Block, alongX: boolean, side: number) {
  const yaw = alongX ? (side > 0 ? 0 : Math.PI) : side * Math.PI / 2;
  return parts.map(p => {
    const x = footprint.x + side * (alongX ? p.x : p.z);
    const z = footprint.z + side * (alongX ? p.z : -p.x);
    if (!p.rotation && (p.shape === 'box' || p.shape === 'sphere' || p.polyCount === 8)) {
      return { ...p, x, z, width: alongX ? p.width : p.depth, depth: alongX ? p.depth : p.width };
    }
    return { ...p, x, z, rotation: (p.rotation ?? 0) + yaw };
  });
}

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

type Lane = Block & { slope?: number };

/** A boulevard and the opposite straight street define two buildable edges.
 * Interpolating their midpoints keeps both ends centered at the side streets. */
function bisect(plan: Plan, side: number, road: RoadSegment) {
  const { lane } = plan;
  const opposite = side > 0 ? plan.low : plan.high;
  const grade = (road.z2 - road.z1) / (road.x2 - road.x1);
  const curb = road.z1 + grade * (lane.x - road.x1) -
    side * ((road.width ?? 0) / 2 + 2.5) * Math.hypot(1, grade);
  const back = opposite.z1 + side * ((opposite.width ?? 0) / 2 + 2.5);
  return { ...lane, z: (curb + back) / 2, slope: grade / 2 };
}

/** Extreme edge toward a parcel over its entire X interval. */
function laneEdge(lane: Lane, x: number, width: number, side: number) {
  const slope = lane.slope ?? 0;
  return lane.z + slope * (x - lane.x) +
    side * (lane.d * Math.hypot(1, slope) + Math.abs(slope) * width) / 2;
}

export function laneBounds(lane: Lane): Block {
  return lane.slope ? { x: lane.x, z: lane.z, w: lane.w,
    d: lane.d * Math.hypot(1, lane.slope) + Math.abs(lane.slope) * lane.w } : lane;
}

export function streetRow(site: Block, plan: Plan, value: number, first: number,
  front: number, boulevard?: RoadSegment, models = rowModels, recent: ReadonlySet<string> = new Set()) {
  const { alongX, halfLot } = plan;
  const lane: Lane = boulevard ? bisect(plan, front, boulevard) : plan.lane;
  const profile = rowProfile(value);
  const seed = seedFrom([site.x, site.z, site.w, site.d].join('/'));
  const rng = stageRng(seed, 'street-row');
  const parts: RawBuilding[] = [];
  const used = new Set<string>();
  const lots: ServiceAlley['lots'] = [];
  const axis = alongX ? 'x' : 'z', cross = alongX ? 'z' : 'x';
  const width = alongX ? 'w' : 'd', depth = alongX ? 'd' : 'w';
  const id = () => 'gen_row_' + first + '_' + lots.length;

  for (const side of [front, -front]) {
    const street = side === front;
    const row = halfLot(site, side);
    const count = Math.max(boulevard && row[width] >= 44 ? 2 : 1, Math.round(row[width] / (street ? profile.front : profile.rear)));
    const pitch = row[width] / count;
    // One storefront per four front parcels in A3, all storefronts in A2.
    const offset = Math.floor(rng() * Math.min(4, count));
    function place(lot: Block, role: BuildingRole) {
      const room = Math.min(lot[depth] - 1, street ? (boulevard ? 34 : 17) : 25 + rng() * 6);
      if (room < 10 || lot[width] < 10) return;
      const footprint = { ...lot, [depth]: room, [cross]: lot[cross] + side * ((lot[depth] - room) / 2 - .5) };
      const local = { x: 0, z: 0, w: lot[width], d: room };
      const roll = stageRng(seed, 'model-' + lots.length);
      // A long row can exhaust a role. Prefer a repeat to discarding the entire block.
      const choice = selectBuilding(models, role, local, roll, used, recent, profile.scale)
        ?? selectBuilding(models, role, local, roll, new Set(), recent, profile.scale);
      if (!choice) return;
      const original = orient(choice.parts, footprint, alongX, side);
      const group = street && boulevard ? faceStreet(original, lot, boulevard, side) : original;
      if (!group) return;
      const plotId = id();
      used.add(choice.key);
      for (const p of group) {
        const box = envelope(p);
        if (lane.slope) {
          if (side * (box.z - laneEdge(lane, box.x, box.width, side)) < box.depth / 2) return;
        } else {
          const clearance = side * (box[cross] - site[cross]) - (alongX ? box.depth : box.width) / 2;
          if (clearance < profile.lane / 2) return;
        }
        parts.push({ ...p, design: choice.key, name: role === 'storefront' ? 'MARKETS' : 'URBAN', temp_block_id: plotId });
      }
      lots.push({ ...lot, plotId });
      return true;
    }
    for (let i = 0; i < count; i++) {
      const lot = { ...row, [width]: pitch - profile.gap,
        [axis]: row[axis] - row[width] / 2 + (i + .5) * pitch };
      if (lane.slope) {
        const inner = laneEdge(lane, lot.x, lot.w, side);
        const middle = lane.z + lane.slope * (lot.x - lane.x);
        // The opposite road is level. Reflect its curb about the local midpoint.
        const back = front > 0 ? plan.low : plan.high;
        const curb = back.z1 + front * ((back.width ?? 0) / 2 + 2.5);
        const edge = street ? 2 * middle - curb : curb;
        lot.z = (edge + inner) / 2;
        lot.d = side * (edge - inner);
      }
      // Reserve a separate service building only on a deep balanced corner.
      if (!street && !profile.open && i === count - 1 && lot[depth] >= 32) {
        const service = { ...lot, [depth]: 12, [cross]: lot[cross] - side * (lot[depth] - 12) / 2 };
        if (!place(service, 'workshop')) return;
        lot[depth] -= 15;
        lot[cross] += side * 7.5;
      }
      const shop = street && (!profile.open || (i + offset) % 4 === 0);
      if (!place(lot, shop ? 'storefront' : 'residential')) return;
    }
  }
  return { parts, lots, lane, used };
}
