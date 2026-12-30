import { ALLEY_PAVEMENT_WIDTH } from '../../types';
import type { BuildingModel } from '../../buildingSelection';
import { chooseCourt, planOpenCourt } from '../sites/openCourts';
import { boulevardEdge, frontReach, laneBounds, streetRow } from './streetRows';
import { createIsBlocked, footprintOnRoad, SpatialGrid } from '../../collision';
import { commercialPool } from '../buildings/commercial';
import { envelope, polygonEdges } from '../../frontage';
import type { SiteGroup, StreetsAround } from './plazas';
import { residentialPool } from '../buildings/residential';
import { seededRng, seedFrom } from '../../rng';
import { streetFront } from '../../streetBuilding';
import type { Block, Obstacle, OpenCourt, OpenCourtKind, RawBuilding, Rng, RoadSegment, ServiceAlley } from '../../types';
import type { Polygon } from '../../water';
import { heightScaleFor } from '../../zoning';

const ALLEY_CLEARANCE = 6;
const SIDEWALK = 2.5;
const MIN_DEPTH = 12;

interface AlleyInput {
  rowModels?: BuildingModel[];
  alleysEnabled?: boolean;
  courts?: { choices: OpenCourtKind[]; placed: OpenCourt[]; models?: BuildingModel[] };
  urbanPlots?: ReadonlySet<string>;
  groups: SiteGroup[];
  blocks: readonly Block[];
  buildings: RawBuilding[];
  values: number[];
  roads: StreetsAround;
  decks: RoadSegment[];
  water: Polygon[];
  existing: Obstacle[];
  plazas: Block[];
  boundary?: Polygon;
}

/** Require four continuous street edges. A cut-off street or a roundabout
 * should never strand the service lane at a dead end. */
function curb(site: Block, roads: RoadSegment[], alongX: boolean, side: number) {
  const axis = alongX ? site.x : site.z;
  const half = (alongX ? site.w : site.d) / 2;
  const edge = alongX ? site.z : site.x;
  const depth = (alongX ? site.d : site.w) / 2;
  for (const road of roads) {
    const { x1, x2, z1, z2 } = road;
    const [a, b, c, d] = alongX ? [x1, x2, z1, z2] : [z1, z2, x1, x2];
    if (c !== d || Math.min(a, b) > axis - half || Math.max(a, b) < axis + half) continue;
    const distance = (c - edge) * side;
    if (distance < depth || distance > depth + frontReach(road)) continue;
    const limit = Math.min(depth, distance - (road.width ?? 0) / 2 - SIDEWALK);
    return { road, distance, limit };
  }
}

export function planAlley(site: Block, roads: RoadSegment[], laneWidth = ALLEY_CLEARANCE, alongX = site.w >= site.d) {
  const low = curb(site, roads, alongX, -1);
  const high = curb(site, roads, alongX, 1);
  const left = curb(site, roads, !alongX, -1);
  const right = curb(site, roads, !alongX, 1);
  if (!low || !high || !left || !right ||
      Math.min(low.limit, high.limit) - laneWidth / 2 < MIN_DEPTH) return;
  const shift = (right.distance - left.distance) / 2;
  const length = right.distance + left.distance;
  const lane = alongX
    ? { x: site.x + shift, z: site.z, w: length, d: laneWidth }
    : { x: site.x, z: site.z + shift, w: laneWidth, d: length };
  const halfLot = (lot: Block, side: number) => {
    const front = side < 0 ? low.limit : high.limit;
    const depth = front - laneWidth / 2;
    const offset = side * (laneWidth + depth) / 2;
    const center = alongX ? site.x : site.z;
    const pos = alongX ? lot.x : lot.z;
    const half = (alongX ? lot.w : lot.d) / 2;
    const start = Math.max(pos - half, center - left.limit);
    const end = Math.min(pos + half, center + right.limit);
    const mid = (start + end) / 2;
    return alongX
      ? { x: mid, z: site.z + offset, w: end - start, d: depth, lot: true }
      : { x: site.x + offset, z: mid, w: depth, d: end - start, lot: true };
  };
  return { alongX, low: low.road, high: high.road, lane, halfLot };
}

/** Shift shared lot lines while preserving each gap and the outer corners. */
function stagger(lots: Block[], alongX: boolean, rng: Rng) {
  const size = alongX ? 'w' : 'd';
  const center = alongX ? 'x' : 'z';
  for (let i = 1; i < lots.length; i++) {
    const a = lots[i - 1], b = lots[i];
    const shift = Math.max(8 - a[size], Math.min(b[size] - 8, (rng() - .5) * 7));
    a[size] += shift;
    b[size] -= shift;
    a[center] += shift / 2;
    b[center] += shift / 2;
  }
}

/** Keep the existing assembly and its heights. Fit the entire footprint,
 * including awnings, inside the shallower lot without moving parts apart. */
function refit(parts: RawBuilding[], lot: Block) {
  const x0 = Math.min(...parts.map(p => p.x - p.width / 2));
  const x1 = Math.max(...parts.map(p => p.x + p.width / 2));
  const z0 = Math.min(...parts.map(p => p.z - p.depth / 2));
  const z1 = Math.max(...parts.map(p => p.z + p.depth / 2));
  const sx = Math.min(1, lot.w / (x1 - x0)), sz = Math.min(1, lot.d / (z1 - z0));
  for (const p of parts) {
    p.x = lot.x + (p.x - (x0 + x1) / 2) * sx;
    p.z = lot.z + (p.z - (z0 + z1) / 2) * sz;
    p.width *= sx;
    p.depth *= sz;
  }
}

/** Only split complete rows of through lots. Working after the normal fill
 * preserves parks, landmark choices and the seed stream outside the row. */
export function addAlleys(input: AlleyInput): ServiceAlley[] {
  const { groups, blocks, buildings, values, decks, water, existing, plazas, boundary } = input;
  const lanes: ServiceAlley[] = [];
  const rows = new Map<string, RawBuilding[]>();
  for (const p of buildings) {
    if (!p.temp_block_id) continue;
    const row = rows.get(p.temp_block_id) ?? [];
    row.push(p);
    rows.set(p.temp_block_id, row);
  }
  const grid = new SpatialGrid(existing.map(envelope));
  for (const p of plazas) grid.add({ x: p.x, z: p.z, width: p.w, depth: p.d });
  const boxes = new Map<RawBuilding, Obstacle>();
  for (const p of buildings) {
    const box = envelope(p);
    boxes.set(p, box);
    grid.add(box);
  }
  const blocked = createIsBlocked(new SpatialGrid(), [...decks, ...polygonEdges(water, boundary)], true, water, boundary);
  const replaced = new Set<string>();
  let recent = new Set<string>();
  function tryUrbanBlock({ site, first, end, frontage }: SiteGroup, roads: RoadSegment[]) {
    const { urbanPlots } = input;
    if (!urbanPlots || end - first < 2) return;
    const ids = Array.from({ length: end - first }, (_, i) => 'gen_' + (first + i));
    if (!ids.every(id => urbanPlots.has(id) && rows.has(id))) return;
    const edge = frontage ? boulevardEdge(site, frontage, roads) : undefined;
    if (frontage && !edge) return;
    const value = values.slice(first, end).reduce((sum, v) => sum + v, 0) / ids.length;
    const plan = planAlley(site, edge ? [...roads, edge.projected] : roads,
      ALLEY_CLEARANCE, edge ? true : site.w >= site.d);
    if (!plan || footprintOnRoad(roads, site.x, site.z, site.w, site.d)) return;
    const own = new Set(ids.flatMap(id => rows.get(id)!.map(p => boxes.get(p)!)));
    const clear = (b: Block) => !grid.overlapsBlock(b, own) && !blocked(b.x, b.z, b.w, b.d, 0);
    if (!clear(site)) return;
    const front = frontage ?? ((plan.high.width ?? 0) > (plan.low.width ?? 0) ? 1 : -1);
    const kind = input.courts && chooseCourt(site, value, input.courts.choices);
    const court = kind && planOpenCourt(site, plan, front, first, kind, edge?.road, input.courts?.models, recent);
    const row = !court && input.alleysEnabled !== false
      ? streetRow(site, plan, value, first, front, edge?.road, input.rowModels, recent) : undefined;
    const parts = court?.parts ?? row?.parts;
    const access = court?.court.passage ?? (row && laneBounds(row.lane));
    if (!parts || !access || !clear(access)) return;
    // faceStreet checks the sloping curb in its local frame.
    const others = edge ? roads.filter(r => r !== edge.road) : roads;
    const bounds = parts.map(envelope);
    if (bounds.some(({ x, z, width, depth }) => !clear({ x, z, w: width, d: depth }) ||
      footprintOnRoad(others, x, z, width, depth))) return;

    ids.forEach(id => replaced.add(id));
    for (const box of bounds) grid.add(box);
    buildings.push(...parts);
    if (court) {
      recent = court.used;
      input.courts?.placed.push(court.court);
    }
    if (row) {
      recent = row.used;
      lanes.push({ ...row.lane, value, lots: row.lots });
    }
    return true;
  }

  for (const group of groups) {
    const roads = input.roads(group);
    if (tryUrbanBlock(group, roads) || input.alleysEnabled === false) continue;
    const { site, first, end, frontage } = group;
    if (frontage || end - first < 2) continue;
    const plan = planAlley(site, roads);
    if (!plan) continue;
    const { alongX, low, high, lane, halfLot } = plan;
    const lots = blocks.slice(first, end);
    if (!lots.every(l => l.lot && (alongX ? l.d === site.d : l.w === site.w))) continue;
    const ids = lots.map((_, i) => 'gen_' + (first + i));
    if (!ids.every(id => {
      const row = rows.get(id);
      return row && ['URBAN', 'MARKETS'].includes(row[0].name) &&
        row.every(p => !p.rotation && p.parent_name !== 'CORP_ROOT');
    })) continue;
    const own = new Set(ids.flatMap(id => rows.get(id)!.map(p => boxes.get(p)!)));
    if (footprintOnRoad(roads, site.x, site.z, site.w, site.d)) continue;
    if ([site, lane].some(p => grid.overlapsBlock(p, own) || blocked(p.x, p.z, p.w, p.d, 0))) continue;

    const rng = seededRng(seedFrom('alley:' + site.x + ',' + site.z + ',' + site.w + ',' + site.d));
    const fronts = [low, high];
    const choose = commercialPool(fronts, residentialPool(fronts));
    const face = streetFront(site, fronts).face;
    const side = face === 'north' || face === 'west' ? -1 : 1;
    const originals = lots.map(lot => halfLot(lot, side));
    if (originals.some(p => Math.min(p.w, p.d) < 8)) continue;
    const oppositeRow = lots.map(lot => halfLot(lot, -side));
    stagger(oppositeRow, alongX, rng);
    const pairs = oppositeRow.map((opposite, i) => {
      const original = originals[i];
      const value = values[first + i];
      const height = (10 + rng() * 18) * heightScaleFor(1 - value);
      // Zero manual slots selects only assemblies authored in the street frame.
      const extra = choose(value)(opposite, height, rng(), 0);
      return { original, opposite, extra, index: first + i };
    });
    if (pairs.some(p => typeof p.extra === 'number')) continue;
    const parcels: ServiceAlley['lots'] = [];
    for (const { original, opposite, extra, index } of pairs) {
      if (typeof extra === 'number') continue;
      refit(rows.get('gen_' + index)!, original);
      const id = 'gen_alley_' + index;
      parcels.push({ ...original, plotId: 'gen_' + index }, { ...opposite, plotId: id });
      for (const part of extra) {
        part.temp_block_id = id;
        if (!part.name) part.name = 'URBAN';
        buildings.push(part);
      }
    }
    lanes.push({ ...lane, value: values[first], lots: parcels });
  }
  if (replaced.size) {
    let next = 0;
    for (const part of buildings) {
      if (!part.temp_block_id || !replaced.has(part.temp_block_id)) buildings[next++] = part;
    }
    buildings.length = next;
  }
  return lanes;
}

/** Save as generated ground detail so region regeneration removes it alongside
 * the lots. Keep it out of traffic, junction and ordinary sidewalk generation. */
export function alleyPavement(lane: ServiceAlley, index: number) {
  return pavedPassage(lane, index, lane.marked ? 'alley_marked' : 'alley');
}

export function pavedPassage(lane: Block & { slope?: number }, index: number, shape: 'alley' | 'alley_marked' | 'court_walk') {
  const horizontal = lane.w >= lane.d;
  const slope = lane.slope ?? 0;
  return {
    name: 'URBAN', shape, color: '', has_signage: 0,
    temp_block_id: (shape.startsWith('alley') ? 'gen_alley_' : 'gen_walk_') + index,
    x: lane.x, z: lane.z, y: 0, height: .04,
    width: horizontal ? lane.w * Math.hypot(1, slope) : Math.min(ALLEY_PAVEMENT_WIDTH, lane.w),
    depth: horizontal ? Math.min(ALLEY_PAVEMENT_WIDTH, lane.d) : lane.d, rotation: (lane.rotation ?? 0) - Math.atan(slope),
  };
}
