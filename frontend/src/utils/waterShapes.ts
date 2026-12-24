import { pointInPolygon } from '../cityGen/water';
import { joinShores, wound } from '../cityGen/v2/roads/waterfront';

type Point = { x: number; z: number };
export interface WaterShape { points: Point[]; holes: Point[][] }

/** What to fill in for a drawn water body. A line that crosses itself can't be filled as it
 * is: half of a figure eight stays empty. So fill each part it goes around. */
export function waterShapes(points: Point[]): WaterShape[] {
  const loops = joinShores(wound({ points }));
  if (loops.length < 2) return [{ points, holes: [] }];
  const area = (loop: Point[]) => loop.reduce((sum, p, i) => sum + p.x * loop[(i + 1) % loop.length].z - loop[(i + 1) % loop.length].x * p.z, 0);
  const holes = loops.filter(loop => area(loop) < 0);
  return loops.filter(loop => area(loop) > 0)
    .map(outer => ({ points: outer, holes: holes.filter(([p]) => pointInPolygon({ points: outer }, p.x, p.z)) }));
}
