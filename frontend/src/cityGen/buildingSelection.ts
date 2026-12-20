import { envelope } from './frontage';
import type { Block, RawBuilding } from './types';

export const roleLabels = {
  civic: 'Civic', residential: 'Residential', workshop: 'Workshop',
  headquarters: 'Headquarters', office: 'Office', storefront: 'Storefront', service: 'Service building',
};
export type BuildingRole = keyof typeof roleLabels;
export type ModelRoles = Record<string, BuildingRole | undefined>;
export interface LibraryModel extends RawBuilding { id: number; parts: RawBuilding[] }

export interface BuildingModel {
  key: string;
  role: BuildingRole;
  custom?: boolean;
  fits: (lot: Block) => boolean;
  draw: (lot: Block, seed: number, heightCap?: number) => RawBuilding[];
}

function extents(parts: RawBuilding[]) {
  const boxes = parts.map(envelope);
  const l = Math.min(...boxes.map(b => b.x - b.width / 2));
  const r = Math.max(...boxes.map(b => b.x + b.width / 2));
  const b = Math.min(...boxes.map(p => p.z - p.depth / 2));
  const f = Math.max(...boxes.map(p => p.z + p.depth / 2));
  return { x: (l + r) / 2, z: (b + f) / 2, w: r - l, d: f - b };
}

/** Uniform fit keeps offsets, rotations and multi-part silhouettes together. */
export function fit(parts: RawBuilding[], lot: Block, maxScale: number) {
  const bounds = extents(parts);
  const scale = Math.min(maxScale, lot.w / bounds.w, lot.d / bounds.d);
  const ground = Math.min(...parts.map(p => p.y));
  return parts.map((p, i) => ({
    x: lot.x + (p.x - bounds.x) * scale, z: lot.z + (p.z - bounds.z) * scale,
    y: (p.y - ground) * scale, width: p.width * scale, depth: p.depth * scale, height: p.height * scale,
    shape: p.shape, polyCount: p.polyCount, rotation: p.rotation ?? 0,
    name: '', color: '', ...(i ? { parent_name: 'ROOT' } : {}),
  }));
}

export function isModelPart(p: RawBuilding) {
  return ['box', 'sphere', 'cylinder', 'pyramid'].includes(p.shape) &&
    !p.rotation_x && !p.rotation_z && [p.x, p.z, p.y, p.rotation ?? 0].every(Number.isFinite) &&
    [p.width, p.depth, p.height].every(n => Number.isFinite(n) && n > 0);
}

/** Only copy geometry from an explicitly assigned prefab. Keep gameplay metadata on the source. */
export function libraryModels(library: LibraryModel[], roles: ModelRoles): BuildingModel[] {
  const models: BuildingModel[] = [];
  for (const root of library) {
    const role = roles[root.id];
    if (!role || !Object.hasOwn(roleLabels, role)) continue;
    const parts = [root, ...root.parts];
    if (!parts.every(isModelPart)) continue;
    const bounds = extents(parts);
    models.push({ key: 'custom-' + root.id, role, custom: true,
      fits: lot => Math.min(lot.w / bounds.w, lot.d / bounds.d) >= .35 &&
        Math.max(lot.w / bounds.w, lot.d / bounds.d) <= 3 * Math.min(lot.w / bounds.w, lot.d / bounds.d),
      draw: lot => fit(parts, lot, 2) });
  }
  return models.sort((a, b) => a.key.localeCompare(b.key));
}
