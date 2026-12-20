import { SpatialGrid, createIsBlocked } from '../../collision';
import { envelope, polygonEdges } from '../../frontage';
import { seedFrom, stageRng } from '../../rng';
import type { AlleyKind, AlleyOptions, Block, Obstacle, RawBuilding, RoadSegment, ServiceAlley } from '../../types';
import type { Polygon } from '../../water';
export type { AlleyKind, AlleyOptions } from '../../types';

export const alleyLabels = {
  markings: 'Service markings', utility: 'Utility equipment', bins: 'Dumpsters & crates',
  loading: 'Loading areas', vehicles: 'Delivery vehicles',
} satisfies Record<AlleyKind, string>;

export const alleyDefaults: AlleyOptions = {
  density: 65, markings: true, utility: true, bins: true, loading: true, vehicles: false,
};

type Prop = Exclude<AlleyKind, 'markings'>;
// Local X follows the alley. Local Z points into the rear of the parcel.
type Box = [x: number, z: number, width: number, depth: number, y: number, height: number];
const designs: Record<Prop, { w: number; d: number; boxes: Box[] }> = {
  utility: { w: 1.8, d: 1, boxes: [
    [0, 0, 1.8, 1, 0, .15], [-.32, 0, .9, .8, .15, 1.55], [.48, 0, .55, .7, .15, 1],
  ] },
  bins: { w: 3, d: 1.3, boxes: [
    [-.55, 0, 1.8, 1.2, 0, .95], [-.55, 0, 1.9, 1.3, .95, .12], [.95, 0, 1, 1, 0, .85],
  ] },
  loading: { w: 4, d: 1.8, boxes: [
    [0, 0, 4, 1.8, 0, .35], [-1.25, 0, 1.2, 1.25, .35, 1], [.05, 0, 1.2, 1.25, .35, .6],
    [1.65, 0, .45, 1.7, .35, .18],
  ] },
  vehicles: { w: 4.6, d: 1.8, boxes: [
    [0, 0, 4.6, 1.8, 0, .45], [-.8, 0, 3, 1.8, .45, 1.65], [1.35, 0, 1.2, 1.7, .45, 1.12],
    [2.1, 0, .4, 1.7, .45, .55],
  ] },
};

interface Sites {
  lanes: ServiceAlley[];
  buildings: RawBuilding[];
  existing: Obstacle[];
  reserved: Block[];
  streets: RoadSegment[];
  water: Polygon[];
  boundary?: Polygon;
}

/** Last placement pass. Paint is part of the saved ribbon. Solid details occupy
 * rear parcels only, outside the clear corridor and after parking is reserved. */
export function planAlleyDetails(sites: Sites, options: AlleyOptions) {
  const { lanes, buildings, existing, reserved, streets, water, boundary } = sites;
  const occupied = new SpatialGrid(existing.map(envelope));
  for (const part of buildings) occupied.add(envelope(part));
  for (const b of reserved) occupied.add({ x: b.x, z: b.z, width: b.w, depth: b.d });
  const blocked = createIsBlocked(occupied, [...streets, ...polygonEdges(water, boundary)], true, water, boundary);
  const parts: RawBuilding[] = [];
  const propSites: { kind: Prop; x: number; z: number }[] = [];
  const counts = { markings: 0, utility: 0, bins: 0, loading: 0, vehicles: 0 };
  const decorated = lanes.map((lane, i) => {
    const seed = seedFrom([lane.x, lane.z, lane.w, lane.d].join('/'));
    const chance = Math.min(1, Math.max(0, options.density / 100));
    const marked = options.markings && stageRng(seed, 'paint')() < chance;
    if (marked) counts.markings++;
    const horizontal = lane.w > lane.d;
    const rich = (lane.value ?? .5) >= .5;
    const pool: Prop[] = rich ? ['utility', 'utility', 'loading', 'bins', 'vehicles']
      : ['bins', 'bins', 'loading', 'utility', 'vehicles'];
    const choices = pool.filter(k => options[k]);
    if (choices.length) for (const [j, lot] of lane.lots.entries()) {
      const roll = stageRng(seed, 'service-' + j);
      if (roll() >= chance) continue;
      const along = horizontal ? lot.w : lot.d, across = horizontal ? lot.d : lot.w;
      const slope = lane.slope ?? 0;
      const distance = horizontal ? lot.z - lane.z - slope * (lot.x - lane.x) : lot.x - lane.x;
      const side = Math.sign(distance);
      const clearance = horizontal ? lane.d * Math.hypot(1, slope) + Math.abs(slope) * along : lane.w;
      // A split workshop lot can separate the home behind it from the alley.
      if (Math.abs(Math.abs(distance) * 2 - across - clearance) > .01) continue;
      const first = Math.floor(roll() * choices.length);
      const direction = roll() < .5 ? 1 : -1;
      // Keep the central approach to each building open.
      outer: for (let n = 0; n < choices.length; n++) {
        const kind = choices[(first + n) % choices.length];
        const model = designs[kind];
        if (along < model.w * 2 + 4 || across < model.d + 1) continue;
        for (const sign of [direction, -direction]) {
          const u = sign * ((along - model.w) / 2 - .65);
          const v = side * ((model.d - across) / 2 + .4);
          const x = lot.x + (horizontal ? u : v), z = lot.z + (horizontal ? v : u);
          const width = horizontal ? model.w : model.d, depth = horizontal ? model.d : model.w;
          if (blocked(x, z, width, depth, .25)) continue;
          occupied.add({ x, z, width, depth });
          counts[kind]++;
          propSites.push({ kind, x, z });
          model.boxes.forEach(([a, b, w, d, y, height], k) => parts.push({
            x: x + (horizontal ? a : side * b), z: z + (horizontal ? side * b : a),
            width: horizontal ? w : d, depth: horizontal ? d : w, y, height,
            temp_block_id: 'gen_service_' + i + '_' + j, shape: 'box', name: 'URBAN', color: '',
            has_signage: 0, ...(k ? { parent_name: 'ROOT' } : {}),
          }));
          break outer;
        }
      }
    }
    return marked ? { ...lane, marked: true } : lane;
  });
  return { lanes: decorated, parts, counts, sites: propSites };
}
