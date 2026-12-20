import { planGarageSites, type GarageDesign, type GaragePlan } from './garageSites';
import { laneBounds } from '../blocks/streetRows';
import { alleyParking } from './parking';
import { surfaceParking, type ParkingInput } from './surfaceParking';
import { seedFrom, stageRng } from '../../rng';
import type { Block, ServiceAlley } from '../../types';

export interface ParkingOptions {
  bays: boolean;
  streetDensity: number;
  garages: boolean;
  garageDensity: number;
  designs: readonly GarageDesign[];
}

function siteKey(site: Block) {
  return [site.x, site.z, site.w, site.d].join(':');
}

export function garageRandom(site: Block) {
  return stageRng(seedFrom(siteKey(site)), 'standalone-garage');
}

/** Keep bay children before street roots and preserve street IDs across skipped sites.
 * A caller opts into standalone reservations by supplying its available models. */
export function planParking(input: Omit<ParkingInput, 'density'> & { alleys: ServiceAlley[]; preplanned?: GaragePlan[] },
  options: ParkingOptions, garageRng = garageRandom) {
  const strips = options.bays && input.alleys.length ? alleyParking(input.alleys, input.buildings) : [];
  const buildings = strips.length ? input.buildings.concat(strips) : input.buildings;
  const reserved = input.reserved.concat(input.alleys.map(laneBounds));
  const space = { ...input, buildings, reserved };
  // Multiple plot records can describe the same parcel. Keep the original
  // street indices but claim every copy when the garage takes that parcel.
  let garages: GaragePlan[] = [];
  if (options.garages && options.garageDensity > 0) {
    garages = input.preplanned ?? planGarageSites({
      ...space, density: options.garageDensity,
      sites: [...new Map(input.sites.map(site => [siteKey(site), site])).values()],
    }, options.designs, garageRng);
  }
  const keys = new Set(garages.map(plan => siteKey(plan.site)));
  const claimed = new Set(input.sites.filter(site => keys.has(siteKey(site))));
  for (const plan of garages) reserved.push(plan.reservation);
  const lots = surfaceParking({ ...space, density: options.streetDensity }, claimed);
  const counts = {
    garages: garages.length,
    street: lots.filter(p => !p.parent_name).length,
    alley: new Set(strips.map(p => p.temp_block_id)).size,
  };
  return { strips, garages, lots, counts };
}
