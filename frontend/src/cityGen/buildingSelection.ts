import { architectureCatalog } from './architectureCatalog';
import { architectureParts } from './architecture';
import { fitTower, towerStyles } from './corporatePool';
import { envelope } from './frontage';
import { seededRng } from './rng';
import type { Block, RawBuilding, Rng } from './types';
import type { GenerateCityDeps } from './index';

export const roleLabels = {
  civic: 'Civic', residential: 'Residential', workshop: 'Workshop',
  headquarters: 'Headquarters', office: 'Office', storefront: 'Storefront', service: 'Service building',
};
export type BuildingRole = keyof typeof roleLabels;
export const rowRoles = new Set<BuildingRole>(['residential', 'storefront', 'workshop']);
export const campusRoles = new Set<BuildingRole>(['headquarters', 'office', 'storefront', 'service']);
export type ModelRoles = Record<string, BuildingRole | undefined>;
export interface LibraryModel extends RawBuilding { id: number; parts: RawBuilding[] }

export interface BuildingModel {
  key: string;
  role: BuildingRole;
  custom?: boolean;
  fits: (lot: Block) => boolean;
  draw: (lot: Block, seed: number, heightCap?: number) => RawBuilding[];
}

const families: Record<string, BuildingRole> = {
  Institutions: 'civic', 'High-density housing': 'residential', 'Low-cost housing': 'residential',
  Megastructures: 'headquarters', 'Mixed use': 'office', 'Corner lots': 'storefront', Infrastructure: 'service',
};

function extents(parts: RawBuilding[]) {
  const boxes = parts.map(envelope);
  const l = Math.min(...boxes.map(b => b.x - b.width / 2));
  const r = Math.max(...boxes.map(b => b.x + b.width / 2));
  const b = Math.min(...boxes.map(p => p.z - p.depth / 2));
  const f = Math.max(...boxes.map(p => p.z + p.depth / 2));
  return { x: (l + r) / 2, z: (b + f) / 2, w: r - l, d: f - b };
}

/** Uniform fit keeps offsets, rotations and multi-part silhouettes together. */
function fit(parts: RawBuilding[], lot: Block, maxScale: number) {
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

export function catalogModels(): BuildingModel[] {
  const models: BuildingModel[] = [];
  for (const plan of architectureCatalog) {
    const role = plan.name === 'East Viaduct' ? 'workshop' : families[plan.family];
    if (!role) continue;
    models.push({ key: plan.name, role,
      fits: lot => {
        const x = lot.w / plan.width, z = lot.d / plan.depth;
        return Math.min(x, z) >= .3 && Math.max(x, z) <= 2.5 * Math.min(x, z);
      },
      draw: (lot, seed, heightCap = 1) => {
        const scale = Math.min(heightCap, Math.sqrt(lot.w * lot.d / (plan.width * plan.depth)));
        return architectureParts(plan, lot, 'south', seed).map(p => ({ ...p, y: p.y * scale, height: p.height * scale }));
      } });
  }
  return models;
}

/** Mixed-use shops can occupy retail frontage as well as campus office lots. */
export function neighborhoodModels(roles: ReadonlySet<BuildingRole>) {
  return catalogModels().map((model): BuildingModel =>
    ['Market Row', 'South Arcade', 'The Foundry Lofts'].includes(model.key)
      ? { ...model, role: 'storefront' } : model).filter(m => roles.has(m.role));
}

/** Rotate local south-facing assemblies together. Keep axis-aligned boxes
 * unrotated so their rear setbacks still accept alley parking. */
export function orient(parts: RawBuilding[], footprint: Block, alongX: boolean, side: number) {
  const yaw = alongX ? (side > 0 ? 0 : Math.PI) : side * Math.PI / 2;
  return parts.map(p => {
    const x = footprint.x + side * (alongX ? p.x : p.z);
    const z = footprint.z + side * (alongX ? p.z : -p.x);
    if (!p.rotation && (p.shape === 'box' || p.shape === 'sphere' || p.polyCount === 8)) {
      return { ...p, x, z, width: alongX ? p.width : p.depth, depth: alongX ? p.depth : p.width };
    }
    return { ...p, x, z, rotation: (p.rotation ?? 0) + yaw };
  });
}

export function buildingModels(fill: GenerateCityDeps['fillPlot'], originals: number): BuildingModel[] {
  const models = catalogModels();
  for (const style of [...towerStyles, ...Array.from({ length: originals }, (_, i) => i)]) {
    models.push({ key: typeof style === 'number' ? 'original-' + style : style, role: 'headquarters',
      fits: lot => Math.min(lot.w, lot.d) >= 14 && Math.max(lot.w, lot.d) <= 2.5 * Math.min(lot.w, lot.d),
      draw: (lot, seed) => {
        const rng = seededRng(seed);
        const height = Math.min(155, Math.sqrt(lot.w * lot.d) * (2.3 + rng()));
        if (typeof style !== 'number') return fitTower(style, lot, height, rng());
        const parts: RawBuilding[] = [];
        fill(lot.x, lot.z, lot.w, lot.d, 1, () => false, () => 'lot', {}, parts, [], undefined, height, style, rng);
        return parts;
      } });
  }
  return models;
}

/** The caller commits model keys only after the entire layout clears collision checks. */
export function selectBuilding(models: BuildingModel[], role: BuildingRole, lot: Block, rng: Rng,
  used: ReadonlySet<string>, recent: ReadonlySet<string>, heightCap = 1) {
  const available = models.filter(m => m.role === role && !used.has(m.key) && m.fits(lot));
  const fresh = available.filter(m => !recent.has(m.key));
  const pool = fresh.length ? fresh : available;
  const custom = pool.filter(m => m.custom);
  const choices = custom.length && rng() < .5 ? custom : pool;
  if (!choices.length) return;
  const model = choices[Math.floor(rng() * choices.length)];
  const parts = model.draw(lot, Math.floor(rng() * 4294967296), heightCap);
  if (!parts.length) return;
  return { key: model.key, parts: fit(parts, lot, 1) };
}
