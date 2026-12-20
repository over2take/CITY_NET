import { footprintOnRoad, type IsBlocked } from '../../collision';
import { seedFrom, stageRng } from '../../rng';
import { streetBuilding, streetEdges, type Face } from '../../streetBuilding';
import type { Block, RawBuilding, RoadSegment } from '../../types';

export type Annex = 'office' | 'service' | 'studio';

/** A low silhouette keeps the campus tower dominant. Positive v is the street. */
export function campusBuilding(style: Annex, site: Block, face: Face) {
  const height = { office: 11, service: 5, studio: 7 }[style];
  const { box, parts } = streetBuilding(site, height, face, 'CORPO');
  if (style === 'office') {
    box(0, -.06, .94, .78, 0, .42);
    box(-.11, -.13, .68, .64, .42, .92);
    box(-.11, -.13, .73, .69, .92, 1);
    box(.31, -.17, .22, .48, .42, .65);
    box(-.12, .39, .46, .18, .31, .36);
    box(-.29, -.21, .21, .25, 1, 1.09);
  } else if (style === 'service') {
    box(0, -.15, .92, .61, 0, .80);
    box(0, -.15, .98, .66, .80, .88);
    for (const u of [-.24, .24]) {
      box(u, .18, .32, .05, 0, .58);
      box(u, .29, .36, .29, .58, .66);
      box(u, -.2, .19, .24, .88, 1);
    }
  } else {
    box(0, -.22, .94, .48, 0, .63);
    for (const u of [-.32, .32]) {
      box(u, .12, .30, .62, 0, .63);
      box(u, -.03, .26, .69, .63, .94);
      box(u, -.03, .30, .73, .94, 1);
    }
    box(0, .085, .34, .15, .37, .42);
  }
  return parts;
}

interface InfillInput {
  site: Block;
  id: string;
  limit: number;
  streets: RoadSegment[];
  blocked: IsBlocked;
  reserve: (area: Block) => void;
}

/** Each accepted site includes the full approach to the curb. Keep a clear
 * gap behind and beside it. Smaller levels are prefixes of larger ones. */
export function campusInfill({ site, id, limit, streets, blocked, reserve }: InfillInput) {
  const edges = streetEdges(site, streets, 12);
  const rng = stageRng(seedFrom([site.x, site.z].join(':')), 'campus-infill');
  const first = Math.floor(rng() * edges.length);
  const out: RawBuilding[] = [];
  const styles: Annex[] = ['office', 'service', 'studio'];
  for (const [index, style] of styles.entries()) {
    if (index >= limit) break;
    search: for (const [span, depth] of [[20, 14], [16, 11], [12, 9]]) {
      for (let k = 0; k < edges.length; k++) {
        const edge = edges[(first + index + k) % edges.length];
        const { horizontal, start, end, curb, sign } = edge;
        const run = end - start - span;
        const setback = Math.max(edge.inset, style === 'service' ? 6 : 3);
        if (run < 0 || depth + setback + 3 > edge.depth) continue;
        const steps = Math.ceil(run / 4);
        for (let i = 0; i <= steps; i++) {
          const u = start + span / 2 + run * i / (steps || 1);
          function rect(offset: number, length: number) {
            const v = curb + sign * (offset + length / 2);
            return horizontal ? { x: u, z: v, w: span, d: length } : { x: v, z: u, w: length, d: span };
          }
          const lot = rect(setback, depth);
          const area = rect(0, setback + depth);
          if (blocked(area.x, area.z, area.w, area.d, 3) ||
              footprintOnRoad(streets, lot.x, lot.z, lot.w, lot.d)) continue;
          const face = horizontal ? (sign > 0 ? 'north' : 'south') : (sign > 0 ? 'west' : 'east');
          const parts = campusBuilding(style, lot, face);
          for (const p of parts) p.temp_block_id = id + '_' + style;
          reserve(area);
          out.push(...parts);
          break search;
        }
      }
    }
  }
  return out;
}
