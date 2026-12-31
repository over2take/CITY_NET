import { drawnOverpasses } from './drawnOverpass';
import { raisedPath, type OverpassRow } from './overpassHelpers';
import { planShape, shapeCrossings, type Shape, type ShapeMap } from './rampShapes';

/** A small picture of a shape from above: its ramps as lines, and whether its street ends at the highway. The highway runs from side to side at 0. */
export interface RampPicture { ends: boolean; ramps: string[] }
const drawn = new Map<Shape, RampPicture>();

/** Made by the planner that puts it on the map, so it always looks like what comes. */
export function rampPicture(shape: Shape): RampPicture {
  const known = drawn.get(shape);
  if (known) return known;
  const ends = shape === 'NEAR SIDE' || shape === 'TRUMPET';
  const { rows } = drawnOverpasses([[{ x: -330, z: 0 }, { x: 330, z: 0 }]], { height: 9, width: 14.8, ramp: 50, kind: 'HIGHWAY' }, { roads: [], overpasses: [] });
  const map: ShapeMap = { roads: [{ x1: 0, z1: -260, x2: 0, z2: 260, width: 7 }], overpasses: rows as OverpassRow[] };
  const picture = { ends, ramps: planShape(shapeCrossings(map)[0], shape, map).rows.map(row => raisedPath(row).map(p => `${p.x.toFixed(1)},${p.z.toFixed(1)}`).join(' ')) };
  drawn.set(shape, picture);
  return picture;
}
