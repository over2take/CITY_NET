import type { DistrictSite } from '../blocks/districts';
import { planGarageSites, type GaragePlan } from './garageSites';
import { garageRandom, type ParkingOptions } from './parkingPlanner';
import type { SiteGroup } from '../blocks/plazas';
import type { ParkingInput } from './surfaceParking';
import { envelope } from '../../frontage';
import type { Block, RawBuilding } from '../../types';
import { ZONE } from '../../zoning';

type ReservationInput = Omit<ParkingInput, 'sites' | 'buildings' | 'density'> & {
  groups: SiteGroup[];
  districts: DistrictSite[];
  area: number;
};

function demand(group: SiteGroup, districts: DistrictSite[]) {
  let total = 0;
  for (let i = group.first; i < group.end; i++) {
    const { zone, value } = districts[i];
    // High-value urban parcels draw storefronts, corporate parcels draw offices.
    total += value + (zone === ZONE.CORPO || zone === ZONE.URBAN ? .4 : 0);
  }
  return total / (group.end - group.first);
}

/** One garage per 45,000 square units at full density, capped for sparse
 * or clipped layouts. Rank once so higher densities retain earlier picks. */
export function reserveGarages(input: ReservationInput, options: ParkingOptions): GaragePlan[] {
  if (!options.garages || !options.designs.length || options.garageDensity <= 0) return [];
  const { groups, districts, area } = input;
  const sites = groups.map(g => g.site);
  const candidates = planGarageSites({ ...input, sites, buildings: [], density: 100 }, options.designs, garageRandom);
  // Avoid devoting more than about one in five eligible blocks to garages.
  const capacity = Math.min(area / 45000, candidates.length / 5);
  const target = Math.round(Math.max(1, capacity) * Math.min(options.garageDensity, 100) / 100);
  const scores = new Map(groups.map(g => [g.site, demand(g, districts)]));
  const remaining = candidates.map(plan => ({ plan, demand: scores.get(plan.site)!, distance: Infinity }));
  const selected: GaragePlan[] = [];
  // Beyond 300 units, favor demand. Inside that range, prefer underserved blocks.
  function score(candidate: typeof remaining[number]) {
    return candidate.demand + Math.min(candidate.distance, 300) / 150;
  }
  while (selected.length < target && remaining.length) {
    const best = remaining.reduce((a, b) => score(b) > score(a) ? b : a);
    selected.push(best.plan);
    const { x, z } = best.plan.footprint;
    for (let i = remaining.length - 1; i >= 0; i--) {
      const item = remaining[i];
      const other = item.plan.footprint;
      item.distance = Math.min(item.distance, Math.hypot(x - other.x, z - other.z));
      if (item.distance < 100) remaining.splice(i, 1);
    }
  }
  return selected;
}

export function overlapsReservation(part: Block | RawBuilding, reservations: Block[]) {
  if (!reservations.length) return false;
  const { width, depth } = 'width' in part ? envelope(part) : { width: part.w, depth: part.d };
  return reservations.some(r => Math.abs(r.x - part.x) * 2 < r.w + width &&
    Math.abs(r.z - part.z) * 2 < r.d + depth);
}
