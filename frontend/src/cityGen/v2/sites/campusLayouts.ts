import { planAlley } from '../blocks/alleys';
import { selectBuilding } from '../buildings/modelSelection';
import { type BuildingModel, type BuildingRole } from '../../buildingSelection';
import { createIsBlocked, footprintOnRoad, SpatialGrid } from '../../collision';
import { courtDetails } from './courts';
import { faceStreet } from '../blocks/alignFrontages';
import { envelope, polygonEdges } from '../../frontage';
import type { Campus, StreetsAround } from '../blocks/plazas';
import { seedFrom, stageRng } from '../../rng';
import { boulevardEdge } from '../blocks/streetRows';
import type { CampusKind, CampusLayout, Block, Obstacle, RawBuilding, RoadSegment } from '../../types';
import type { Polygon } from '../../water';
export type { CampusKind, CampusLayout } from '../../types';

export const campusLabels = { twin: 'Twin Rivers', union: 'Union Square', cascade: 'Cascade Works' } satisfies Record<CampusKind, string>;

type Input = {
  campuses: Campus[];
  models: BuildingModel[];
  choices: CampusKind[];
  buildings: RawBuilding[];
  existing: Obstacle[];
  roads: StreetsAround;
  decks: RoadSegment[];
  water: Polygon[];
  boundary?: Polygon;
  level: number;
};

/** Plan in a street-facing frame, then rotate complete assemblies back to map space. */
export function designCampus(campus: Campus, kind: CampusKind, roads: RoadSegment[], models: BuildingModel[],
  recent: ReadonlySet<string>, level: number) {
  const { group: { site, frontage }, anchor } = campus;
  const edge = frontage ? boulevardEdge(site, frontage, roads) : undefined;
  if (frontage && !edge) return;
  const alongX = !!edge || site.w >= site.d;
  const plan = planAlley(site, edge ? [edge.projected, ...roads] : roads, 6, alongX);
  if (!plan) return;
  const front = frontage ?? ((plan.high.width ?? 0) >= (plan.low.width ?? 0) ? 1 : -1);
  const half = plan.halfLot(site, front), rear = plan.halfLot(site, -front);
  const w = (alongX ? half.w : half.d) / 2;
  const d = Math.min(alongX ? half.d : half.w, alongX ? rear.d : rear.w) + 3;
  if (w < 30 || d < 20) return;
  const x = alongX ? half.x : site.x, z = alongX ? site.z : half.z;
  const yaw = alongX ? (front > 0 ? 0 : Math.PI) : front * Math.PI / 2;
  const c = Math.round(Math.cos(yaw)), s = Math.round(Math.sin(yaw));
  const world = (u: number, v: number) => ({ x: x + c * u + s * v, z: z - s * u + c * v });
  const road = edge?.road;
  const local = road && { ...road, x1: front * (road.x1 - x), x2: front * (road.x2 - x),
    z1: front * (road.z1 - z), z2: front * (road.z2 - z) };
  const axis = w * (kind === 'union' ? -.23 : kind === 'twin' ? .21 : .1);
  const gap = w >= 46 ? 11.5 : 6;
  const a = axis - gap, b = axis + gap;
  const parts: RawBuilding[] = [];
  const used = new Set<string>();
  const seed = seedFrom([site.x, site.z, anchor, kind].join('/'));
  const add = (role: BuildingRole, left: number, right: number, back: number, end: number) => {
    const lot = { x: (left + right) / 2, z: (back + end) / 2, w: right - left, d: end - back };
    const chosen = selectBuilding(models, role, lot, stageRng(seed, role + used.size), used, recent);
    if (!chosen) return false;
    const shop = role === 'storefront';
    const group = shop && local ? faceStreet(chosen.parts, lot, local, 1) : chosen.parts;
    if (!group) return false;
    const id = role === 'headquarters' ? 'gen_' + anchor : 'gen_campus_' + anchor + '_' + used.size;
    for (const part of group) {
      const box = envelope(part);
      if (box.z - box.depth / 2 < back - .01 || Math.abs(box.x - axis) - box.width / 2 < 3) return false;
      parts.push({ ...part, ...world(part.x, part.z), rotation: (part.rotation ?? 0) + yaw,
        temp_block_id: id, name: shop ? 'MARKETS' : 'CORPO', design: chosen.key });
    }
    used.add(chosen.key);
    return true;
  };

  const north = 1 - d;
  const split = Math.min(3, d * .12);
  if (kind === 'union') {
    if (!add('headquarters', b, w - 1, north, split) ||
        !add('office', 1 - w, a, north, -d * .2)) return;
  } else {
    if (!add('headquarters', 1 - w, a, north, split)) return;
    if (kind === 'twin') {
      if (!add('office', b, w - 1, north, -d * .12)) return;
    } else if (!add('service', b, w - 1, north, -d * .4) ||
        !add('service', b + 1, w - 1, 2 - d * .4, split + 1)) return;
  }
  const shops = (left: number, right: number, count: number) => {
    const pitch = (right - left) / count;
    for (let i = 0; i < count; i++) {
      if (!add('storefront', left + pitch * i + 1, left + pitch * (i + 1) - 1, d * .56, d - .6)) return false;
    }
    return true;
  };
  const inset = kind === 'union' ? Math.min(w * .42, w - 12) : -w;
  if (!shops(-w, Math.min(a, -inset), kind === 'union' ? 1 : kind === 'twin' && w >= 40 ? 3 : 2) ||
      !shops(Math.max(b, inset), w, 1)) return;

  // Rotate the shared terrace planner so its entrance follows the through walk.
  if (gap >= 11 && level) {
    const terrace = { x: d / 2, z: axis, w: d, d: 22 };
    for (const p of courtDetails(terrace, 1, 'gen_court_' + anchor, level, () => false)) {
      parts.push({ ...p, ...world(p.z, p.x), width: p.depth, depth: p.width, rotation: yaw });
    }
  }
  const center = world(axis, 0);
  const coordinate = (r: RoadSegment) => alongX ? r.z1 : r.x1;
  const diagonal = road && road.z1 + (center.x - road.x1) * (road.z2 - road.z1) / (road.x2 - road.x1);
  const from = diagonal !== undefined && front < 0 ? diagonal : coordinate(plan.low);
  const to = diagonal !== undefined && front > 0 ? diagonal : coordinate(plan.high);
  const passage = alongX ? { x: center.x, z: (from + to) / 2, w: 6, d: to - from }
    : { x: (from + to) / 2, z: center.z, w: to - from, d: 6 };
  return { parts, layout: { site, kind, passage, anchor, designs: [...used] }, road };
}

/** Commit an entire campus or leave its original tower and forecourt intact. */
export function placeCampusLayouts(input: Input) {
  const { buildings, campuses, choices, decks, water, boundary, models, level } = input;
  const placed: CampusLayout[] = [];
  const recent = new Set<string>();
  const occupied = new SpatialGrid(input.existing.map(envelope));
  const own = new Map<string, Set<Obstacle>>();
  for (const part of buildings) {
    const box = envelope(part);
    occupied.add(box);
    const id = part.temp_block_id;
    if (!id) continue;
    if (!own.has(id)) own.set(id, new Set());
    own.get(id)!.add(box);
  }
  const blocked = createIsBlocked(new SpatialGrid(), [...decks, ...polygonEdges(water, boundary)], true, water, boundary);
  const replaced = new Set<string>();
  const additions: RawBuilding[] = [];
  for (const campus of campuses) {
    const id = 'gen_' + campus.anchor;
    const ignore = own.get(id);
    if (!ignore) continue;
    const { site } = campus.group, roads = input.roads(campus.group);
    const clear = (b: Block) => !occupied.overlapsBlock(b, ignore) && !blocked(b.x, b.z, b.w, b.d, 0);
    if (!clear(site) || footprintOnRoad(roads, site.x, site.z, site.w, site.d)) continue;
    const roll = stageRng(seedFrom([site.x, site.z].join('/')), 'campus-layout');
    const order = choices.map(kind => ({ kind, score: roll() + placed.filter(c => c.kind === kind).length }));
    for (const { kind } of order.sort((a, b) => a.score - b.score)) {
      const result = designCampus(campus, kind, roads, models, recent, level);
      if (!result || !clear(result.layout.passage)) continue;
      const others = roads.filter(r => r !== result.road);
      const bounds = result.parts.map(envelope);
      if (bounds.some(({ x, z, width, depth }) => !clear({ x, z, w: width, d: depth }) ||
        footprintOnRoad(others, x, z, width, depth) ||
        footprintOnRoad(decks, x, z, Math.max(width, depth), Math.max(width, depth)))) continue;
      replaced.add(id);
      for (const key of result.layout.designs) recent.add(key);
      for (const box of bounds) occupied.add(box);
      additions.push(...result.parts);
      placed.push(result.layout);
      break;
    }
  }
  return { buildings: buildings.filter(p => !replaced.has(p.temp_block_id ?? '')).concat(additions), placed };
}
