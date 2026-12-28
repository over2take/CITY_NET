import { streetEdges } from '../../streetBuilding';
import { frontageOffsets, parkingSpace, type ParkingInput } from './surfaceParking';
import { footprintOnRoad } from '../../collision';
import type { Block, Obstacle, Rng } from '../../types';

type Family = 'downtown' | 'corporate' | 'industrial' | 'automated' | 'mega';
function design(family: Family, w: number, d: number, height: number, entry: 'front' | 'left' | 'right' = 'front') {
  return { family, w, d, height, entry };
}

// Approved study envelopes in local coordinates. Front faces +Z.
// These are planning dimensions, not meshes. Garage Court scales its own West Deck.
export const garageDesigns = {
  'West Deck': design('downtown', 40, 29, 14, 'left'),
  'Switchback': design('downtown', 34, 30, 20),
  'Orbit Plaza': design('downtown', 48, 32, 16, 'right'),
  'Meridian': design('corporate', 44, 30, 19),
  'Skybridge': design('corporate', 54, 32, 23),
  'Terrace House': design('corporate', 46, 34, 20),
  'Freight Hall': design('industrial', 54, 34, 17),
  'Dock Nine': design('industrial', 50, 32, 18),
  'Foundry Yard': design('industrial', 48, 36, 21),
  'Lift Bank': design('automated', 22, 22, 35),
  'Carousel': design('automated', 26, 26, 31),
  'Shuttle Pair': design('automated', 34, 22, 42),
  'Grand Terminal': design('mega', 100, 64, 34),
  'Helix Center': design('mega', 94, 60, 38),
  'Crown District': design('mega', 90, 80, 48),
};
export type GarageDesign = keyof typeof garageDesigns;

export interface GaragePlan {
  site: Block;
  design: GarageDesign;
  footprint: Block;
  reservation: Block;
  yaw: number;
}

/** One proposal per available parcel. Reserve the entire approach to the curb.
 * A design gets one vote regardless of how many street edges it fits. */
export function planGarageSites(input: ParkingInput, designs: readonly GarageDesign[], random: (site: Block) => Rng) {
  const plans: GaragePlan[] = [];
  if (!designs.length || input.density <= 0) return plans;
  const ignore = new Set<Obstacle>();
  const { grid, blocked } = parkingSpace(input);
  for (const site of input.sites) {
    const rng = random(site);
    if (rng() * 100 >= input.density) continue;
    const edges = streetEdges(site, input.streets, 6);
    const fits: GaragePlan[] = [];
    for (const key of designs) {
      const { w, d, entry } = garageDesigns[key];
      const span = entry === 'front' ? w : d;
      const depth = entry === 'front' ? d : w;
      frontage: for (const { horizontal, start, end, curb, sign, inset, depth: siteDepth } of edges) {
        if (end - start < span) continue;
        const centerDepth = sign * ((horizontal ? site.z : site.x) - curb);
        const setback = Math.max(inset, centerDepth - siteDepth / 2);
        if (setback + depth > centerDepth + siteDepth / 2) continue;
        for (const offset of frontageOffsets(end - start - span)) {
          const center = (start + end) / 2 + offset;
          function rect(offset: number, length: number): Block {
            const cross = curb + sign * offset;
            return horizontal ? { x: center, z: cross, w: span, d: length }
              : { x: cross, z: center, w: length, d: span };
          }
          const reservation = rect((setback + depth) / 2, setback + depth);
          const footprint = rect(setback + depth / 2, depth);
          // Mega decks extend beyond the center cell and its eight neighbors.
          const padded = { ...reservation, w: reservation.w + 1, d: reservation.d + 1 };
          if (grid.overlapsBlock(padded, ignore) ||
            blocked(reservation.x, reservation.z, reservation.w, reservation.d, .5) ||
            footprintOnRoad(input.streets, footprint.x, footprint.z, footprint.w, footprint.d)) continue;
          const facing = horizontal ? (sign > 0 ? Math.PI : 0) : -sign * Math.PI / 2;
          const yaw = facing + (entry === 'front' ? 0 : entry === 'left' ? Math.PI / 2 : -Math.PI / 2);
          fits.push({ site, design: key, footprint, reservation, yaw });
          break frontage;
        }
      }
    }
    if (!fits.length) continue;
    const plan = fits[Math.floor(rng() * fits.length)];
    const { x, z, w, d } = plan.reservation;
    grid.add({ x, z, width: w, depth: d });
    plans.push(plan);
  }
  return plans;
}
