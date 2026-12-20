import { seededRng } from '../../rng';
import { localLot, streetBuilding, streetFront, type Face, type UrbanSelector } from '../../streetBuilding';
import { stylePool } from '../../stylePool';
import type { Block, RoadSegment } from '../../types';

export const commercialStyles = ['shops', 'cinema', 'arcade', 'diner', 'hall', 'hotel'] as const;
type Shop = typeof commercialStyles[number];

function weight(style: Shop | number, lot: Block, value: number) {
  switch (style) {
    case 'shops': return lot.w >= 15 ? 2 : 0;
    case 'arcade': return lot.w >= 20 && lot.d >= 12 ? 2 : 0;
    case 'cinema': return lot.w >= 13 && lot.d >= 13 ? 1 : 0;
    case 'hall': return lot.w >= 18 ? 1.5 : 0;
    case 'hotel': return value >= .35 ? 1.5 : 0;
    default: return 1;
  }
}

/** Add storefronts to an existing urban selector. The original style draw
 * seeds an independent stream, leaving the next plot's draws untouched. */
export function commercialPool(roads: RoadSegment[], fallback: (value: number, face: Face) => UrbanSelector) {
  const choose = stylePool(commercialStyles, weight, 32);
  return (value: number): UrbanSelector => (site, height, roll, count) => {
    const { face, gap, width } = streetFront(site, roads);
    const rng = seededRng(Math.floor(roll * 4294967296) ^ 0x53484f50);
    const chance = width >= 7 ? .55 : width >= 5 ? .32 : .12;
    if (gap < 0 || gap > 10 || rng() >= chance) {
      return fallback(value, face)(site, height, roll, count);
    }
    // No numeric editor slots here. The manual market catalog stays separate.
    const style = choose(value)(localLot(site, face), rng(), 0) as Shop;
    return storefront(style, site, height, face);
  };
}

export function storefront(style: Shop, site: Block, height: number, face: Face) {
  const { box, parts } = streetBuilding(site, height, face, 'MARKETS');
  switch (style) {
    case 'shops': {
      const bays = Math.min(5, Math.floor(localLot(site, face).w / 5));
      box(0, -.08, .96, .76, 0, .45);
      for (let i = 0; i < bays; i++) {
        const u = (i + .5) * .96 / bays - .48;
        box(u, .39, .88 / bays, .18, .22, .26);
        box(u, .27, .76 / bays, .06, .45, i % 2 ? .52 : .58);
      }
      break;
    }
    case 'cinema':
      box(0, -.12, .9, .7, 0, .63);
      box(0, .3, .72, .14, 0, .48);
      box(0, .35, .84, .28, .26, .35);
      box(-.26, .29, .12, .12, .48, 1.05);
      box(-.26, .29, .18, .16, 1.05, 1.1);
      break;
    case 'arcade':
      // Two rows of shops flank an open, ground-level pedestrian lane.
      for (const side of [-1, 1]) {
        box(.335 * side, -.04, .29, .84, 0, .58);
        box(.335 * side, .44, .29, .12, .22, .26);
      }
      box(0, -.33, .38, .26, .34, .58);
      break;
    case 'diner':
      box(0, -.05, .82, .68, 0, .28);
      box(0, .02, .96, .86, .28, .33);
      box(-.2, -.08, .28, .3, .33, .41);
      box(.3, .34, .06, .06, .33, .61);
      box(.3, .34, .27, .08, .61, .73);
      break;
    case 'hall':
      box(0, -.05, .94, .8, 0, .47);
      for (const u of [-.3, 0, .3]) {
        box(u, -.05, .24, .7, .47, .56);
        box(u, -.05, .1, .64, .56, .63);
      }
      box(0, .42, .82, .14, .29, .33);
      break;
    case 'hotel':
      box(0, -.04, .94, .8, 0, .32);
      box(0, .42, .46, .12, .19, .23);
      box(-.1, -.16, .64, .5, .32, 1.55);
      box(.29, -.16, .14, .44, .32, 1.68);
      box(-.1, -.16, .64, .54, 1.55, 1.62);
      break;
  }
  return parts;
}
