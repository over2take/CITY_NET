import type { Location } from '../../../types';
import { trafficType } from '../../../traffic/busy';
import { isUserDefinedName } from '../../../utils/locationHelpers';
import type { Part, SignedBuilding } from './placeSigns';

/** What a generated sign reads of a row of the map's locations. */
export type SignRow = Pick<Location, 'id' | 'x' | 'y' | 'z' | 'width' | 'height' | 'depth'> & Partial<Pick<Location,
  'parent_id' | 'name' | 'shape' | 'rotation' | 'rotation_x' | 'rotation_z' | 'has_signage' | 'is_hidden' | 'building_type' | 'structure_type' | 'classification'>>;

/** Tokens, and what lies flat on the ground. */
const NOT_BUILDINGS = /rhombus$|^none$|^alley|^court_walk$/, NO_WALLS = new Set(['cylinder', 'sphere', 'pyramid']);
const round = (v: number) => Math.round(v * 1000) / 1000;
/** Whether it leans, so its walls aren't upright. */
const leans = (v?: number | null) => Math.abs(Math.sin(v ?? 0)) > .01;

/** The map's buildings for the signs, each with its parts. A hidden one is left out for everyone, the GM too, so a sign never gives it away. */
export function signedBuildings(rows: SignRow[]): SignedBuilding[] {
  const whole = new Map<number, { root: SignRow; parts: Part[] }>(), roots = new Map(rows.filter(r => !r.parent_id).map(r => [r.id, r]));
  for (const row of rows) {
    const root = roots.get(row.parent_id || row.id);
    if (!root || root.is_hidden || NOT_BUILDINGS.test(row.shape ?? '') || !(row.width > 0 && row.height > 0 && row.depth > 0)) continue;
    const part = { x: round(row.x), y: round(row.y), z: round(row.z), width: round(row.width), height: round(row.height), depth: round(row.depth), rotation: round(row.rotation ?? 0),
      flat: !NO_WALLS.has(row.shape ?? '') && !leans(row.rotation_x) && !leans(row.rotation_z) };
    const one = whole.get(root.id);
    if (one) one.parts.push(part);
    else whole.set(root.id, { root, parts: [part] });
  }
  return [...whole.values()].map(({ root, parts }) => ({ parts, zone: trafficType(root), signs: (root.has_signage ?? 1) !== 0, ...(isUserDefinedName(root.name) ? { name: root.name!.trim() } : {}) }));
}
