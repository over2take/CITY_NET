import { pointInPolygon } from '../cityGen/water';
import { smooth } from '../cityGen/v2/roads/regions';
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

/** The line without the shakes of the hand that drew it, for DRAW_WATER's SMOOTH. Every point
 * moves to the middle of the line around it, over a longer stretch the larger the water is.
 * That way it does the same to a pond drawn close up as to a lake drawn from high above. The
 * most it takes in is for rivers, which are long but narrow. */
export function smoothWater(points: Point[]): Point[] {
  const lengths = points.map((p, i) => Math.hypot(points[(i + 1) % points.length].x - p.x, points[(i + 1) % points.length].z - p.z));
  const around = lengths.reduce((sum, l) => sum + l, 0);
  const reach = Math.min(12, around / 60), count = Math.ceil(2 * around / reach);
  // The same distance apart all the way around, or a slow stretch of the hand would count for more.
  const even: Point[] = [];
  for (let i = 0, k = 0, past = 0; k < count; k++) {
    const at = k / count * around;
    while (i < points.length - 1 && past + lengths[i] <= at) past += lengths[i++];
    const p = points[i], q = points[(i + 1) % points.length], part = lengths[i] ? (at - past) / lengths[i] : 0;
    even.push({ x: p.x + (q.x - p.x) * part, z: p.z + (q.z - p.z) * part });
  }
  const weights = Array.from({ length: 13 }, (_, k) => Math.exp(-(((k - 6) / 2) ** 2) / 2)), total = weights.reduce((sum, w) => sum + w, 0);
  const calm = even.map((_, i) => weights.reduce((sum, w, k) => {
    const p = even[(i + k) % count];
    return { x: sum.x + p.x * w / total, z: sum.z + p.z * w / total };
  }, { x: 0, z: 0 }));
  // A line that goes around nothing has no outline to give, so it stays as it is.
  return smooth({ points: calm, open: calm.map(() => false) }, reach / 40)?.points ?? points;
}
