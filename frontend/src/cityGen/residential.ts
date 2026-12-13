import { stylePool } from './stylePool';
import type { Block, RawBuilding, RoadSegment } from './types';

export const residentialStyles = ['stoops', 'terraces', 'balconies', 'garden', 'split', 'lofts'] as const;
type Home = typeof residentialStyles[number];
type Face = 'north' | 'south' | 'east' | 'west';
export type HomeSelector = (site: Block, height: number, roll: number, originalCount: number) => number | RawBuilding[];

/** Distance from the lot edge to a street crossing its center line.
 * This also handles the diagonal before the final frontage rotation. */
export function streetFace(site: Block, roads: RoadSegment[]): Face {
  let face: Face = site.w >= site.d ? 'south' : 'west';
  let nearest = Infinity;
  for (const { x1, x2, z1, z2, width } of roads) {
    const dx = x2 - x1, dz = z2 - z1;
    const horizontal = Math.abs(dx) >= Math.abs(dz);
    if (!dx && !dz) continue;
    const t = horizontal ? (site.x - x1) / dx : (site.z - z1) / dz;
    if (t < 0 || t > 1) continue;
    const offset = horizontal ? z1 + dz * t - site.z : x1 + dx * t - site.x;
    const gap = Math.abs(offset) - ((horizontal ? site.d : site.w) + (width ?? 0)) / 2;
    if (gap < nearest) {
      nearest = gap;
      face = horizontal ? (offset < 0 ? 'north' : 'south') : (offset < 0 ? 'west' : 'east');
    }
  }
  return face;
}

function weight(style: number | Home, site: Block, value: number) {
  const length = site.w;
  const depth = site.d;
  switch (style) {
    case 'stoops': return length >= 16 ? 2 - value : 0;
    case 'garden': return length >= 24 && depth >= 14 ? 2 : 0;
    case 'split': return length >= 16 ? 1 + value : 0;
    case 'balconies': return value >= .35 ? 1 + value * 2 : 0;
    case 'terraces': return 1.5;
    case 'lofts': return 1.5 - value;
    default: return 1;
  }
}

export function residentialPool(roads: RoadSegment[]) {
  const pool = stylePool(residentialStyles, weight, 36);
  return (value: number): HomeSelector => (site, height, roll, count) => {
    const face = streetFace(site, roads);
    const local = face === 'east' || face === 'west' ? { ...site, w: site.d, d: site.w } : site;
    const style = pool(value)(local, roll, count);
    return typeof style === 'number' ? style : residence(style, site, height, face);
  };
}

/** Fractions along the frontage and depth. The first occupied volume is
 * the editable root. Open space stays empty, including the garden entrance. */
export function residence(style: Home, site: Block, height: number, face: Face): RawBuilding[] {
  const { x, z, w, d } = site;
  const alongX = face === 'north' || face === 'south';
  const sign = face === 'north' || face === 'east' ? -1 : 1;
  const parts: RawBuilding[] = [];
  function box(u: number, v: number, span: number, depth: number, bottom: number, top: number) {
    parts.push({
      name: '', color: '', shape: 'box', polyCount: 5,
      x: x + sign * w * (alongX ? u : -v), z: z + sign * d * (alongX ? v : u),
      width: w * (alongX ? span : depth), depth: d * (alongX ? depth : span),
      y: bottom * height, height: (top - bottom) * height,
      ...(parts.length ? { parent_name: 'ROOT' } : {}),
    });
  }

  switch (style) {
    case 'stoops': {
      const count = Math.min(6, Math.max(3, Math.floor((alongX ? w : d) / 6)));
      for (let i = 0; i < count; i++) {
        const u = (i + .5) / count - .5;
        box(u, -.07, 1 / count, .76, 0, i % 2 ? .48 : .56);
        box(u, .39, .48 / count, .16, 0, .08);
      }
      break;
    }
    case 'terraces':
      for (let i = 0; i < 4; i++) {
        box(0, -.08 * i, .94, .92 - .16 * i, .26 * i, .26 * (i + 1));
      }
      box(-.24, -.26, .26, .25, 1.04, 1.15);
      break;
    case 'balconies':
      box(0, -.05, .68, .7, 0, 1.9);
      for (let i = 1; i <= 6; i++) {
        box(i % 2 ? -.08 : .08, .37, .7, .14, i * .27, i * .27 + .04);
      }
      box(.19, -.04, .18, .4, 1.9, 2.05);
      break;
    case 'garden':
      box(0, -.32, .96, .3, 0, .88);
      for (const side of [-1, 1]) {
        box(.37 * side, .15, .22, .64, 0, .64);
        box(.37 * side, -.06, .22, .22, .64, .72);
      }
      // The central stair stops short of the open end of the court.
      box(0, -.08, .16, .18, 0, .92);
      break;
    case 'split':
      box(-.24, -.1, .44, .74, 0, 1.42);
      box(.24, .1, .44, .74, 0, 1.03);
      box(0, 0, .04, .42, 0, .95);
      box(-.26, -.24, .22, .32, 1.42, 1.52);
      break;
    case 'lofts':
      box(0, 0, .94, .88, 0, .52);
      for (const u of [-.3, 0, .3]) box(u, -.08, .24, .62, .52, .69);
      box(0, .47, .72, .06, .18, .22);
      break;
  }
  return parts;
}
