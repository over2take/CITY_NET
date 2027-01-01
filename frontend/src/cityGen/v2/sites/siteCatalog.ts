import { architectureCatalog } from '../../architectureCatalog';
import { seededRng } from '../../rng';
import type { RawBuilding } from '../../types';
import { areaOf, openGround, type Point } from './blockGround';
import { filler, FILLERS, type FillerKind } from './fillers';
import { boundsOf } from './partSizes';
import { plazas } from './plaza';
import { cornerBuilding, dock, overlook, quayside } from './waterside';

/** What the generator puts on whole blocks, to place by hand. Kept apart from the architecture catalog, which it picks from for ordinary lots. */
export interface SiteDesign {
  family: string;
  name: string;
  /** Which kind of structure it counts as: what the generator calls it. */
  type: string;
  parts: () => RawBuilding[];
}

const block = (...points: [number, number][]): Point[] => {
  const ring = points.map(([x, z]) => ({ x, z }));
  return areaOf(ring) < 0 ? ring : ring.reverse();
};
/** Water south of a street that runs along a block. */
const WATER = [{ points: block([-120, 34], [120, 34], [120, 134], [-120, 134]) }];
const site = (ring: Point[], seed: number) => ({ ring, ground: openGround(ring, []), rng: seededRng(seed), id: '', bare: true });

/** How large each filler is by hand. */
const BY_HAND: Record<FillerKind, [number, number]> = { pad: [30, 20], court: [30, 24], tower: [30, 21], tanks: [42, 28], homes: [38, 24], hoops: [30, 22], globe: [24, 24] };

/** Around the middle, on one root, and turned a quarter only where that matters: a design is stretched along its own axes. */
function standalone(parts: RawBuilding[]): RawBuilding[] {
  const straight = parts.filter(p => p.shape !== 'court_walk').map(p => {
    const turns = (p.rotation ?? 0) / (Math.PI / 2), quarter = p.shape === 'box' && Math.abs(turns - Math.round(turns)) < 1e-6;
    return quarter ? { ...p, rotation: 0, ...Math.round(turns) % 2 ? { width: p.depth, depth: p.width } : {} } : p;
  });
  const { x: { middle: x }, z: { middle: z } } = boundsOf(straight);
  return straight.map((p, i) => ({ ...p, x: p.x - x, z: p.z - z, temp_block_id: undefined, parent_name: i ? 'ROOT' : undefined }));
}

export const siteCatalog: SiteDesign[] = [
  { family: 'Waterside', name: 'Corner Building', type: 'URBAN', parts: () => cornerBuilding(site(block([-26, -20], [26, -20], [26, 0], [-6, 20], [-26, 20]), 3), 24) },
  { family: 'Waterside', name: 'Overlook', type: 'PARK', parts: () => overlook(site(block([-26, -9], [26, -9], [26, 15], [-26, 15]), 4), WATER.map(w => w.points)) },
  { family: 'Waterside', name: 'Shipping Dock', type: 'INDUSTRIAL', parts: () => {
    const ring = block([-34, -18], [34, -18], [34, 15], [-34, 15]), quay = quayside({ x: 0, z: 0 }, WATER.map(w => w.points));
    return quay ? dock(site(ring, 5), quay) : [];
  } },
  { family: 'Open spots', name: 'Plaza', type: 'PARK', parts: () => plazas([{ points: block([-30, -26], [30, -26], [30, 26], [-30, 26]) }], { room: 14, margin: 2 }, { buildings: [], decks: [], reserved: [], water: [], within: () => true }).flat() },
  ...(Object.keys(FILLERS) as FillerKind[]).flatMap(kind => FILLERS[kind].looks.map(({ name }, look) => ({ family: 'Open spots', name, type: FILLERS[kind].name, parts: () => {
    const [w, d] = BY_HAND[kind];
    return filler(kind, look, { w, d, rng: seededRng(7), tall: 40, ends: [0, 0], swing: () => ({ turn: .4, reach: 22 }) }, { x: 0, z: 0 }, { x: 1, z: 0 }, '');
  } }))),
].map(d => ({ ...d, parts: () => standalone(d.parts()) }));

/** The kind of structure each family of designs counts as; the rest are URBAN. The generator goes by the block it builds on. */
const FAMILY_TYPES: Record<string, string> = { Megastructures: 'CORPO', Infrastructure: 'INDUSTRIAL', 'Low-cost housing': 'SLUMS', Entertainment: 'MARKETS' };

/** The kind of structure a design placed by hand is, by its place in the ARCHITECTURE 2.0 list: the architecture catalog, then this one. */
export function designType(index: number): string {
  const plan = architectureCatalog[index];
  return plan ? FAMILY_TYPES[plan.family] ?? 'URBAN' : siteCatalog[index - architectureCatalog.length]?.type ?? 'URBAN';
}
