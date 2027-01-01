import { pointToSegmentDist } from '../../../utils/overpassHelpers';
import { normalizeBounds } from '../../bsp';
import type { Block, Bounds, RoadSegment } from '../../types';
import { pointInWater, type Polygon } from '../../water';
import { normalizedDistance, ZONE, type SectorLayout } from '../../zoning';

interface DistrictInput {
  bounds: Bounds;
  blocks: Block[];
  roads: RoadSegment[];
  water: Polygon[];
  sectors: SectorLayout;
}

interface Site {
  centrality: number;
  access: number;
  waterfront: number;
  industry: number;
}

/** All influences run from zero to one. A good view helps offices, but
 * freight frontage is worth less than a quiet waterfront. */
export function landValue({ centrality, access, waterfront, industry }: Site): number {
  const score = .76 * centrality + .24 * access + .14 * waterfront - .38 * industry;
  return Math.max(0, Math.min(1, score));
}

export interface DistrictSite {
  zone: typeof ZONE[keyof typeof ZONE];
  value: number;
}

/** Plan all sites before filling any of them. An optional park or a rejected
 * building cannot change its neighbors' zones. Output follows block order. */
export function planDistricts({ bounds, blocks, roads, water, sectors }: DistrictInput): DistrictSite[] {
  const { centerX, centerZ, width, depth } = normalizeBounds(bounds);
  const radius = Math.max(1, Math.max(width, depth) / 2);
  const main = roads.filter(road => (road.width ?? 0) >= 5);
  const reach = Math.min(80, radius * .35);
  const influence = (distance: number) => Math.max(0, 1 - distance / reach);
  const sites = blocks.map(({ x, z }) => {
    let access = 0;
    for (const road of main) {
      const distance = pointToSegmentDist(x, z, road.x1, road.z1, road.x2, road.z2);
      // Use the strongest approach so splitting a road into segments never
      // makes sites at the seam more valuable.
      access = Math.max(access, influence(distance) * Math.min(1, (road.width ?? 0) / 8));
    }
    let waterfront = 0;
    for (const { points } of water) {
      for (let i = 0; i < points.length; i++) {
        const a = points[i], b = points[(i + 1) % points.length];
        waterfront = Math.max(waterfront, influence(pointToSegmentDist(x, z, a.x, a.z, b.x, b.z)));
      }
    }
    const centrality = 1 - normalizedDistance(x, z, centerX, centerZ, radius);
    return { x, z, access, waterfront, centrality };
  });

  // Pick one dry freight hub on the fringe, preferring a navigable edge
  // with road access. The seeded sector supplies direction on dry maps.
  let hub: Pick<Block, 'x' | 'z'> | undefined;
  let best = -Infinity;
  for (const site of sites) {
    const { x, z, centrality, waterfront, access } = site;
    if (centrality > .36 || pointInWater(water, x, z)) continue;
    const angle = Math.atan2(z - centerZ, x - centerX);
    const score = waterfront + .26 * access + .35 * Math.cos(angle - sectors.industrialAngle)
      - Math.abs(centrality - .18);
    if (score > best) {
      best = score;
      hub = site;
    }
  }

  return sites.map(site => {
    const { x, z, centrality } = site;
    const industry = hub ? Math.max(0, 1 - Math.hypot(x - hub.x, z - hub.z) / (radius * .56)) : 0;
    const value = landValue({ ...site, industry });
    const angle = Math.atan2(z - centerZ, x - centerX);
    const fringe = Math.cos(angle - sectors.slumAngle) > .35;
    let zone: DistrictSite['zone'] = ZONE.URBAN;
    if (industry > .34 && centrality < .48) zone = ZONE.INDUSTRIAL;
    else if (value >= .61) zone = ZONE.CORPO;
    else if (fringe && value < .24) zone = ZONE.SLUMS;
    return { zone, value };
  });
}
