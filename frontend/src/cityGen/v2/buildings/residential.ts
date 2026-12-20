import { localLot, streetBuilding, streetFront, type Face, type UrbanSelector } from '../../streetBuilding';
import { stylePool } from '../../stylePool';
import type { Block, RawBuilding, RoadSegment } from '../../types';

export const residentialStyles = ['stoops', 'terraces', 'balconies', 'garden', 'split', 'lofts'] as const;
type Home = typeof residentialStyles[number];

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
  return (value: number, frontage?: Face): UrbanSelector => (site, height, roll, count) => {
    const face = frontage ?? streetFront(site, roads).face;
    const local = localLot(site, face);
    const style = pool(value)(local, roll, count);
    return typeof style === 'number' ? style : residence(style, site, height, face);
  };
}

/** Fractions along the frontage and depth. The first occupied volume is
 * the editable root. Open space stays empty, including the garden entrance. */
export function residence(style: Home, site: Block, height: number, face: Face): RawBuilding[] {
  const { box, parts } = streetBuilding(site, height, face);
  switch (style) {
    case 'stoops': {
      const count = Math.min(6, Math.max(3, Math.floor(localLot(site, face).w / 6)));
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
