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

/** Every block a garage would fit on, and how much one is wanted there. */
export function garageCandidates(input: ReservationInput, options: ParkingOptions) {
  if (!options.garages || !options.designs.length || options.garageDensity <= 0) return [];
  const { groups, districts } = input;
  const scores = new Map(groups.map(g => [g.site, demand(g, districts)]));
  return planGarageSites({ ...input, sites: groups.map(g => g.site), buildings: [], density: 100 }, options.designs, garageRandom)
    .map(plan => ({ plan, demand: scores.get(plan.site)! }));
}

/** One garage per 45,000 square units at full density, capped for sparse
 * or clipped layouts. Rank once so higher densities retain earlier picks.
 * A city built on several pieces of ground has a list for each and gets one back for each. `place` says where in the city a block is. */
export function chooseGarages(lists: ReturnType<typeof garageCandidates>[], area: number, options: Pick<ParkingOptions, 'garageDensity'>,
  place: (site: Block, list: number) => { x: number; z: number } = site => site): GaragePlan[][] {
  const chosen: GaragePlan[][] = lists.map(() => []);
  const candidates = lists.flatMap((list, i) => list.map(c => ({ ...c, list: i, at: place(c.plan.footprint, i) })));
  if (!candidates.length) return chosen;
  // Avoid devoting more than about one in five eligible blocks to garages.
  const capacity = Math.min(area / 45000, candidates.length / 5);
  const target = Math.round(Math.max(1, capacity) * Math.min(options.garageDensity, 100) / 100);
  const remaining = candidates.map(c => ({ ...c, distance: Infinity }));
  // Beyond 300 units, favor demand. Inside that range, prefer underserved blocks.
  function score(candidate: typeof remaining[number]) {
    return candidate.demand + Math.min(candidate.distance, 300) / 150;
  }
  for (let count = 0; count < target && remaining.length; count++) {
    const best = remaining.reduce((a, b) => score(b) > score(a) ? b : a);
    chosen[best.list].push(best.plan);
    const { x, z } = best.at;
    for (let i = remaining.length - 1; i >= 0; i--) {
      const item = remaining[i];
      item.distance = Math.min(item.distance, Math.hypot(x - item.at.x, z - item.at.z));
      if (item.distance < 100) remaining.splice(i, 1);
    }
  }
  return chosen;
}

export function overlapsReservation(part: Block | RawBuilding, reservations: Block[]) {
  if (!reservations.length) return false;
  const { width, depth } = 'width' in part ? envelope(part) : { width: part.w, depth: part.d };
  return reservations.some(r => Math.abs(r.x - part.x) * 2 < r.w + width &&
    Math.abs(r.z - part.z) * 2 < r.d + depth);
}
