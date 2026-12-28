import type { Block, RawBuilding } from './types';

export type TowerDesign = (site: Block, height: number) => RawBuilding[];

/** Local coordinates run along the long side of the podium. Each part
 * spans a fraction of the site and a pair of elevations, so shared floors
 * stay flush when district height scaling is applied. */
export function corporateTower(style: 'linked' | 'stepped' | 'podium'): TowerDesign {
  return ({ x, z, w, d }, height) => {
    const parts: RawBuilding[] = [];
    const alongX = w >= d;
    function box(offset: number, span: number, depth: number, bottom: number, top: number) {
      parts.push({
        name: '', color: '', shape: 'box', polyCount: 5,
        x: alongX ? x + offset * w : x, z: alongX ? z : z + offset * d,
        width: w * (alongX ? span : depth), depth: d * (alongX ? depth : span),
        y: bottom * height, height: (top - bottom) * height,
        ...(parts.length ? { parent_name: 'ROOT' } : {}),
      });
    }

    box(0, 1, 1, 0, .08);
    if (style === 'linked') {
      box(-.28, .34, .76, .08, .94);
      box(.28, .34, .76, .08, .78);
      box(0, .22, .32, .57, .61);
      box(-.28, .22, .54, .94, 1);
      box(.28, .22, .54, .78, .84);
    } else if (style === 'stepped') {
      box(0, .86, .84, .08, .41);
      box(-.09, .68, .68, .41, .68);
      box(-.18, .50, .52, .68, .9);
      box(-.27, .32, .36, .9, 1);
    } else {
      // A low annex and recessed mechanical floor under a broad crown.
      box(-.32, .26, .7, .08, .24);
      box(.13, .52, .64, .08, .83);
      box(.13, .38, .48, .83, .88);
      box(.13, .64, .76, .88, .95);
      box(.13, .22, .34, .95, 1);
    }
    return parts;
  };
}
