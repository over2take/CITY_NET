import { architectureCatalog } from '../../architectureCatalog';
import { architectureParts } from '../../architecture';
import { fitTower, towerStyles } from '../../corporatePool';
import { fit, type BuildingModel, type BuildingRole } from '../../buildingSelection';
import { seededRng } from '../../rng';
import type { Block, RawBuilding, Rng } from '../../types';
import type { GenerateCityDeps } from '../../index';

export const rowRoles = new Set<BuildingRole>(['residential', 'storefront', 'workshop']);
export const campusRoles = new Set<BuildingRole>(['headquarters', 'office', 'storefront', 'service']);

const families: Record<string, BuildingRole> = {
  Institutions: 'civic', 'High-density housing': 'residential', 'Low-cost housing': 'residential',
  Megastructures: 'headquarters', 'Mixed use': 'office', 'Corner lots': 'storefront', Infrastructure: 'service',
};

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
