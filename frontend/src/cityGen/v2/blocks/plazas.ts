import type { IsBlocked } from '../../collision';
import type { DistrictSite } from './districts';
import type { Block, RoadSegment } from '../../types';
import { ZONE } from '../../zoning';

/** Range of lots cut from one intact block, end exclusive. */
export interface SiteGroup {
  site: Block;
  first: number;
  end: number;
  /** Direction along Z toward an adjacent diagonal street, if present. */
  frontage?: number;
  /** The street it faces there, if it isn't the one next to it: a ramp in between keeps it farther back. */
  facing?: RoadSegment;
}

/** The streets a block has around it. */
export type StreetsAround = (group: SiteGroup) => RoadSegment[];

export interface Campus {
  group: SiteGroup;
  anchor: number;
  tower: Block;
  plaza: Block;
}

interface CampusInput {
  groups: SiteGroup[];
  districts: DistrictSite[];
  roads: RoadSegment[];
  isBlocked: IsBlocked;
  // The plaza connects to the pavement, so check the approach without roads.
  obstructed: IsBlocked;
  limit: number;
}

/** Leave an open court facing the widest usable side street. Both sides
 * of a METROPOLIS block have a five-unit verge to the street centerline.
 * Check the actual road after clipping, snapping and roundabout placement. */
function frontage(site: Block, roads: RoadSegment[], obstructed: IsBlocked, isBlocked: IsBlocked) {
  const { x, z, w, d } = site;
  const depth = Math.min(24, d - 6);
  const width = Math.min(24, Math.max(14, w * .28));
  let bestWidth = 0;
  let result: Pick<Campus, 'tower' | 'plaza'> | undefined;
  for (const road of roads) {
    const rank = road.width ?? 0;
    if (rank <= bestWidth) continue;
    if (Math.min(road.z1, road.z2) > z - depth / 2 ||
        Math.max(road.z1, road.z2) < z + depth / 2) continue;
    // Shoreline snapping can move one endpoint. Interpolate the road at
    // this address and require the full court to open onto the pavement.
    const slope = (road.x2 - road.x1) / (road.z2 - road.z1);
    if (Math.abs(slope) * depth > rank) continue;
    const streetX = road.x1 + slope * (z - road.z1);
    const side = Math.sign(streetX - x);
    const gap = Math.abs(streetX - x) - w / 2;
    if (gap < rank / 2 || gap > 8) continue;
    const plaza = { x: streetX - side * (width + gap) / 2, z, w: width + gap, d: depth };
    if (obstructed(plaza.x, z, plaza.w, depth, 0)) continue;
    if (isBlocked(plaza.x - side * gap / 2, z, width - 1, depth, 0)) continue;
    const towerWidth = w - width - 6;
    const tower = { x: x - side * width / 2, z, w: towerWidth, d: Math.min(d - 6, towerWidth * 1.4) };
    // A roundabout can trim the corner of a block. Fit a smaller footprint
    // before giving up the site, without narrowing its approach.
    if (isBlocked(tower.x, z, tower.w, tower.d, 0)) {
      tower.w *= .75;
      tower.d *= .75;
      if (isBlocked(tower.x, z, tower.w, tower.d, 0)) continue;
    }
    // Corporate crowns and skybridges can project beyond their base.
    // Keep a margin inside the envelope validated against the street.
    tower.w *= .9;
    tower.d *= .9;
    bestWidth = rank;
    result = { tower, plaza };
  }
  return result;
}

/** Those on the most valuable lots of all the ground a city is built on. */
export const bestCampuses = (all: { campuses: Campus[]; districts?: DistrictSite[] }[], limit: number) => new Set(all
  .flatMap(({ campuses, districts }) => campuses.map(campus => ({ campus, value: districts?.[campus.anchor].value ?? 0 })))
  .sort((a, b) => b.value - a.value).slice(0, limit).map(({ campus }) => campus));

/** Choose the most valuable corporate lot as the address of each campus.
 * Keep the original lots for fallback whenever the whole site isn't clear. */
export function planCampuses({ groups, districts, roads, isBlocked, obstructed, limit }: CampusInput): Campus[] {
  const ranked: { group: SiteGroup; anchor: number }[] = [];
  for (const group of groups) {
    const { w, d } = group.site;
    if (w < 44 || d < 36) continue;
    let anchor = -1;
    let count = 0;
    for (let i = group.first; i < group.end; i++) {
      if (districts[i].zone !== ZONE.CORPO) continue;
      count++;
      if (anchor < 0 || districts[i].value > districts[anchor].value) anchor = i;
    }
    if (anchor >= 0 && count * 4 >= group.end - group.first) ranked.push({ group, anchor });
  }
  ranked.sort((a, b) => districts[b.anchor].value - districts[a.anchor].value);
  const campuses: Campus[] = [];
  for (const { group, anchor } of ranked) {
    if (campuses.length >= limit) break;
    const { x, z, w, d } = group.site;
    if (obstructed(x, z, w, d, 0)) continue;
    const space = frontage(group.site, roads, obstructed, isBlocked);
    if (space) campuses.push({ group, anchor, ...space });
  }
  return campuses;
}
