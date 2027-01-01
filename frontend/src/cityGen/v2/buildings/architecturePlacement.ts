import { architectureParts, type Architecture } from '../../architecture';
import { architectureCatalog } from '../../architectureCatalog';
import { createIsBlocked, SpatialGrid } from '../../collision';
import { envelope } from '../../frontage';
import { seedFrom, stageRng } from '../../rng';
import { localLot, streetFront } from '../../streetBuilding';
import type { Block, Obstacle, RawBuilding, RoadSegment } from '../../types';
import type { Polygon } from '../../water';
import { ZONE, zonePrefixFor } from '../../zoning';

export interface ArchitectureSite extends Block {
  zone: number;
  value: number;
  campus: boolean;
  heightScale: number;
}

interface Placement {
  sites: Map<string, ArchitectureSite>;
  buildings: RawBuilding[];
  existing: Obstacle[];
  streets: RoadSegment[];
  decks: RoadSegment[];
  plazas: Block[];
  water: Polygon[];
  boundary?: Polygon;
}

function families(site: ArchitectureSite, corner: boolean) {
  if (site.campus) return ['Megastructures'];
  if (site.zone === ZONE.SLUMS) return ['Low-cost housing'];
  if (site.zone === ZONE.INDUSTRIAL) return ['Infrastructure'];
  const choices = site.zone === ZONE.CORPO
    ? ['Megastructures', 'Mixed use', 'Institutions']
    : ['High-density housing', 'Mixed use', 'Entertainment', 'Institutions'];
  if (site.zone === ZONE.CORPO && site.w * site.d >= 900) choices.push('Entertainment');
  if (corner) choices.push('Corner lots', 'Corner lots', 'Corner lots');
  return choices;
}

function fits(plan: Architecture, lot: Block) {
  const sx = lot.w / plan.width, sz = lot.d / plan.depth;
  const minimum = plan.family === 'Megastructures' ? .38 : .4;
  return Math.min(sx, sz) >= minimum && Math.max(sx, sz) <= Math.min(sx, sz) * 2;
}

/** Replace only whole, successfully placed plots. Keep the original clearance
 * grid conservative and reserve new footprints too, so order cannot create
 * overlapping neighbors. No draws from the layout or district random streams. */
export function placeArchitecture(input: Placement) {
  const { sites, buildings, existing, streets, decks, plazas, water, boundary } = input;
  if (!streets.length || !sites.size) return buildings;
  const occupied = new SpatialGrid(existing.map(envelope));
  const own = new Map<string, Set<Obstacle>>();
  for (const b of buildings) {
    const box = envelope(b);
    occupied.add(box);
    const id = b.temp_block_id;
    if (!id || !sites.has(id)) continue;
    const row = own.get(id) ?? new Set<Obstacle>();
    row.add(box);
    own.set(id, row);
  }
  for (const p of plazas) occupied.add({ ...p, width: p.w, depth: p.d });
  const blocked = createIsBlocked(new SpatialGrid(), [...streets, ...decks], true, water, boundary);
  const replacements = new Map<string, RawBuilding[]>();
  const recent = new Map<string, Block>();
  const horizontal = streets.filter(s => Math.abs(s.x1 - s.x2) >= Math.abs(s.z1 - s.z2));
  const vertical = streets.filter(s => Math.abs(s.x1 - s.x2) < Math.abs(s.z1 - s.z2));

  for (const [id, site] of sites) {
    const ignore = own.get(id);
    if (!ignore) continue;
    const seed = seedFrom([id, site.x, site.z, site.w, site.d].join('/'));
    const roll = stageRng(seed, 'architecture-ii');
    if (roll() >= (site.campus ? .55 : .24 + site.value * .15)) continue;
    const { face, gap } = streetFront(site, streets);
    if (!site.campus && gap > 10) continue;
    const corner = streetFront(site, horizontal).gap <= 8 && streetFront(site, vertical).gap <= 8;
    const lot = { x: site.x, z: site.z, w: site.w * .94, d: site.d * .94 };
    if (occupied.overlapsBlock(lot, ignore) || blocked(lot.x, lot.z, lot.w, lot.d, 0)) continue;

    const local = localLot(lot, face);
    const pool = architectureCatalog.filter(plan => {
      const last = recent.get(plan.name);
      return fits(plan, local) && (!last || Math.hypot(site.x - last.x, site.z - last.z) > 55);
    });
    const groups = families(site, corner).filter(f => pool.some(plan => plan.family === f));
    if (!groups.length) continue;
    const family = groups[Math.floor(roll() * groups.length)];
    const choices = pool.filter(plan => plan.family === family);
    const plan = choices[Math.floor(roll() * choices.length)];
    const parts = architectureParts(plan, lot, face, seed);
    // Reserve display names for the editor. Purge and regenerate recognize zone names.
    const name = zonePrefixFor(site.zone);
    for (const part of parts) {
      part.name = name;
      part.temp_block_id = id;
      part.height *= site.heightScale;
      part.y *= site.heightScale;
    }
    replacements.set(id, parts);
    recent.set(plan.name, lot);
    occupied.add({ ...lot, width: lot.w, depth: lot.d });
  }

  if (!replacements.size) return buildings;
  const result: RawBuilding[] = [];
  for (const part of buildings) {
    const id = part.temp_block_id;
    const replacement = id ? replacements.get(id) : undefined;
    if (!replacement) result.push(part);
    else if (replacement.length) {
      result.push(...replacement);
      replacement.length = 0; // Emit once, skip the remaining original parts.
    }
  }
  return result;
}
