import { pointToSegmentDist } from '../../../utils/overpassHelpers';
import type { RoadSegment } from '../../types';
import { segmentCrossing } from '../../water';

type Point = { x: number; z: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const ends = (r: RoadSegment) => [{ x: r.x1, z: r.z1 }, { x: r.x2, z: r.z2 }];
const gap = (p: Point, r: RoadSegment) => pointToSegmentDist(p.x, p.z, r.x1, r.z1, r.x2, r.z2);

interface JunctionProfile {
  maxLocalWidth: number;
  minSpacing: number;
  sidewalk: number;
}

/** When two streets and a waterfront bend enclose a triangle too narrow
 * for both sidewalks, keep the wider approach and end the other at it.
 * Process by rank so a connection never depends on another pending trim. */
export function fitBankJunctions(roads: RoadSegment[], bank: RoadSegment[], profile: JunctionProfile, protectedEnds: Point[] = []) {
  if (!bank.length) return roads;
  const fitted = new Map<RoadSegment, RoadSegment>();
  const retained: { road: RoadSegment; mouth: Point; shore: RoadSegment }[] = [];
  const reserved = (p: Point) => protectedEnds.some(q => distance(p, q) < 0.001);
  const priority = (r: RoadSegment) => ends(r).some(reserved) ? Infinity : r.width ?? 0;
  const ranked = [...roads].sort((a, b) => priority(b) - priority(a));
  for (const road of ranked) {
    const [a, b] = ends(road);
    const width = road.width ?? 0;
    const trim = (mouth: Point, inland: Point) => {
      if (!width || width > profile.maxLocalWidth || reserved(mouth)) return mouth;
      const shore = bank.find(r => gap(mouth, r) < 0.001);
      if (!shore) return mouth;
      let nearest: Point | undefined;
      for (const other of retained) {
        if (other.shore !== shore && !ends(other.shore).some(p => gap(p, shore) < 0.001)) continue;
        const hit = segmentCrossing(road, other.road);
        if (!hit || distance(hit, inland) < profile.minSpacing) continue;
        const run = distance(hit, mouth);
        if (run < 0.001 || run > profile.minSpacing * 2 ||
          distance(hit, other.mouth) > profile.minSpacing * 2) continue;
        const room = ((shore.width ?? 0) + width) / 2 + 2 * profile.sidewalk;
        if (gap(hit, shore) >= room && distance(mouth, other.mouth) >= profile.minSpacing) continue;
        if (!nearest || run < distance(nearest, mouth)) nearest = hit;
      }
      if (!nearest) return mouth;
      // Never strand another side street between the proposed cut and the bank.
      const run = distance(nearest, mouth);
      const skipped = roads.some(r => {
        if (r === road) return false;
        const crossing = segmentCrossing(road, r);
        return crossing && distance(crossing, mouth) < run - 0.001;
      });
      return skipped ? mouth : nearest;
    };
    const start = trim(a, b), end = trim(b, a);
    const remaining = distance(a, b) - distance(a, start) - distance(b, end);
    const result = (start === a && end === b) || remaining < profile.minSpacing
      ? road : { ...road, x1: start.x, z1: start.z, x2: end.x, z2: end.z };
    fitted.set(road, result);
    for (const mouth of ends(result)) {
      const shore = bank.find(r => gap(mouth, r) < 0.001);
      if (shore) retained.push({ road: result, mouth, shore });
    }
  }
  return roads.map(r => fitted.get(r)!);
}
