import { envelope } from '../../frontage';
import type { Block, CampusLayout, GenerateCityResult, Obstacle, OpenCourt, OverpassSpec, RawBuilding, RoadSegment, ServiceAlley } from '../../types';
import type { Polygon } from '../../water';
import type { planAlleyDetails } from '../blocks/alleyDetails';
import { turn } from './shapes';

/** What turning there and back can be off by. */
const SLIGHT = 1e-6;

/** Everything the building stages read and make, turned around the middle of the map the way `turn` does. They only know streets that run
 * straight, so a neighborhood is turned until its streets do, built, and turned back. Nothing changes when the angle is 0. */
export function turnRoad(road: RoadSegment, angle: number): RoadSegment {
  if (!angle) return road;
  const a = turn({ x: road.x1, z: road.z1 }, angle), b = turn({ x: road.x2, z: road.z2 }, angle);
  // Straight means exactly straight to the stages that look for a street beside a block.
  if (Math.abs(a.x - b.x) < SLIGHT) b.x = a.x;
  if (Math.abs(a.z - b.z) < SLIGHT) b.z = a.z;
  return { ...road, x1: a.x, z1: a.z, x2: b.x, z2: b.z };
}
export const turnPolygon = (polygon: Polygon, angle: number): Polygon =>
  angle ? { ...polygon, points: polygon.points.map(p => turn(p, angle)) } : polygon;
export const turnSpan = (span: OverpassSpec, angle: number): OverpassSpec =>
  angle ? { ...span, points: span.points.map(p => ({ ...p, ...turn(p, angle) })) } : span;
/** Something that is on the map already, as the straight ground it takes up. */
export const turnObstacle = (o: Obstacle, angle: number): Obstacle => angle
  ? envelope({ ...o, ...turn(o, angle), width: Number(o.width) || 0, depth: Number(o.depth) || 0, rotation: (Number(o.rotation) || 0) + angle }) : o;
export const turnBlock = <T extends Block>(block: T, angle: number): T =>
  angle ? { ...block, ...turn(block, angle), rotation: (block.rotation ?? 0) + angle } : block;

/** A part with a tilt of its own is turned as a whole. Any other only turns on the spot. */
export function turnPart(part: RawBuilding, angle: number): RawBuilding {
  if (!angle) return part;
  const rx = Number(part.rotation_x) || 0, ry = Number(part.rotation) || 0, rz = Number(part.rotation_z) || 0;
  const place = { ...part, ...turn(part, angle) };
  if (!rx && !rz) return { ...place, rotation: ry + angle };
  // Where its own directions point, and from that the three turns the map makes one after the other.
  const [cx, sx, cy, sy, cz, sz, c, s] = [rx, ry, rz, angle].flatMap(a => [Math.cos(a), Math.sin(a)]);
  const top = [cy * cz, -cy * sz, sy], middle = [cx * sz + sx * sy * cz, cx * cz - sx * sy * sz, -sx * cy], low = [sx * sz - cx * sy * cz, sx * cz + cx * sy * sz, cx * cy];
  const [ax, ay, az] = top.map((v, i) => c * v + s * low[i]), [, by, bz] = top.map((v, i) => c * low[i] - s * v);
  return Math.abs(az) < 1 - 1e-9
    ? { ...place, rotation_x: Math.atan2(-middle[2], bz), rotation: Math.asin(az), rotation_z: Math.atan2(-ay, ax) }
    : { ...place, rotation_x: Math.atan2(by, middle[1]), rotation: Math.sign(az) * Math.PI / 2, rotation_z: 0 };
}

/** What was built on one piece of ground. */
export interface Built {
  blocks: Block[];
  buildings: RawBuilding[];
  plazas: Block[];
  openCourts: OpenCourt[];
  campusLayouts: CampusLayout[];
  /** Ground that is kept open: courts, garages and the ways into them. */
  reservedSites: Block[];
  alleys: ServiceAlley[];
  /** The ground those take up. */
  lanes: Block[];
  /** The lots that are parks. */
  parks: Block[];
  pondPolys: Polygon[];
  strips: RawBuilding[];
  parkingAreas?: GenerateCityResult['parkingAreas'];
  service?: Pick<ReturnType<typeof planAlleyDetails>, 'lanes' | 'counts' | 'sites'>;
}

/** Back into the city. Every piece of ground numbers its own plots, so all but the first add which one they are from. */
export function turnBuilt(built: Built, angle: number, index: number): Built {
  if (!index) return built;
  const blocks = <T extends Block>(list: T[]) => list.map(b => turnBlock(b, angle)), name = (id: string) => id + '-' + index;
  const parts = (list: RawBuilding[]) => list.map(p => ({ ...turnPart(p, angle), ...p.temp_block_id ? { temp_block_id: name(p.temp_block_id) } : {} }));
  const places = <T extends { site: Block; passage: Block }>(list: T[]) => list.map(p => ({ ...p, site: turnBlock(p.site, angle), passage: turnBlock(p.passage, angle) }));
  const lanes = (list: ServiceAlley[]) => blocks(list).map(lane => ({ ...lane, lots: blocks(lane.lots).map(lot => ({ ...lot, plotId: name(lot.plotId) })) }));
  return {
    ...built, blocks: blocks(built.blocks), buildings: parts(built.buildings), plazas: blocks(built.plazas), openCourts: places(built.openCourts),
    campusLayouts: places(built.campusLayouts), reservedSites: blocks(built.reservedSites), alleys: lanes(built.alleys), lanes: blocks(built.lanes),
    parks: blocks(built.parks), pondPolys: built.pondPolys.map(p => turnPolygon(p, angle)), strips: parts(built.strips),
    service: built.service && { ...built.service, lanes: lanes(built.service.lanes), sites: built.service.sites.map(s => ({ ...s, ...turn(s, angle) })) },
  };
}

const total = <T extends Record<string, number>>(counts: (T | undefined)[]) => counts.reduce((sum, next) =>
  sum && next ? Object.fromEntries(Object.keys(sum).map(k => [k, sum[k] + next[k]])) as T : sum ?? next);
/** All of it as one. */
export function joinBuilt(parts: Built[]): Built {
  if (parts.length === 1) return parts[0];
  const all = <K extends keyof Built>(key: K) => parts.flatMap(p => p[key] as never[]) as unknown as Built[K];
  const services = parts.flatMap(p => p.service ?? []), alleys = parts.flatMap(p => p.service?.lanes ?? p.alleys);
  return {
    blocks: all('blocks'), buildings: all('buildings'), plazas: all('plazas'), openCourts: all('openCourts'), campusLayouts: all('campusLayouts'),
    reservedSites: all('reservedSites'), alleys, lanes: all('lanes'), parks: all('parks'), pondPolys: all('pondPolys'), strips: all('strips'),
    parkingAreas: total(parts.map(p => p.parkingAreas)),
    service: services.length ? { lanes: alleys, counts: total(services.map(s => s.counts))!, sites: services.flatMap(s => s.sites) } : undefined,
  };
}
