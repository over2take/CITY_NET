import { garageDesigns, type GarageDesign, type GaragePlan } from './garageSites';
import type { RawBuilding } from './types';

/** Local parcel edges. The caller handles site eligibility, yaw and block IDs. */
type GarageSite = { left: number; right: number; back: number; front: number };

export const garageCatalog = { westDeck };

/** Four open decks with alternating ramps and a clear side-street entrance. */
function westDeck({ left: l, right: r, back: b, front: f }: GarageSite) {
  const parts: RawBuilding[] = [];
  const sx = (r - l) / 40, sz = (f - b) / 29;
  function box(u: number, v: number, w: number, d: number, y: number, h: number, tilt = 0) {
    parts.push({ x: l + u * sx, z: b + v * sz, width: w * sx, depth: d * sz, y, height: h,
      rotation_z: tilt, color: '', shape: 'box', name: '', design: 'West Deck',
      ...(parts.length ? { parent_name: 'ROOT' } : {}) });
  }
  for (let i = 0; i < 4; i++) {
    const y = i * 3.5;
    box(20, 18.5, 40, 21, y, .55);
    for (const u of [5, 35]) box(u, 4, 10, 8, y, .55);
    if (i < 3) box(20, 4, Math.hypot(20, 3.5 / sx), 6.8, y + 1.75, .55,
      (i % 2 ? -1 : 1) * Math.atan2(3.5, 20 * sx));
    box(20, 28.6, 40, .7, y + .55, 1);
    box(20, .4, 40, .7, y + .55, 1);
  }
  for (const u of [1, 13, 26, 39]) for (const v of [1, 16, 28]) box(u, v, 1, 1, 0, 11);
  box(36, 13, 6, 7, 0, 14);
  for (let u = 3; u <= 36; u += 3) box(u, 24, .12, 5, 11.06, .06);
  for (const u of [4.5, 10.5, 13.5, 28.5, 31.5]) box(u, 24, 1.8, 4, 11.1, 1);
  return parts;
}

const models: Partial<Record<GarageDesign, typeof westDeck>> = { 'West Deck': garageCatalog.westDeck };
export const standaloneDesigns = Object.keys(models) as GarageDesign[];

/** Turn the local entrance toward the approved curb. Keep one editable root per garage. */
export function standaloneGarage(plan: GaragePlan, index: number): RawBuilding[] {
  const { design, footprint, yaw } = plan;
  const { w, d } = garageDesigns[design];
  const build = models[design];
  if (!build) throw new Error('Missing garage model: ' + design);
  const parts = build({ left: -w / 2, right: w / 2, back: -d / 2, front: d / 2 });
  const c = Math.round(Math.cos(yaw)), s = Math.round(Math.sin(yaw));
  return parts.map(p => ({
    ...p, name: 'URBAN', temp_block_id: 'gen_garage_' + index, rotation: yaw,
    x: footprint.x + c * p.x + s * p.z, z: footprint.z - s * p.x + c * p.z,
  }));
}
