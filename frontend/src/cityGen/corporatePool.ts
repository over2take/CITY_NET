import { corporateTower, type TowerDesign } from './corporate';
import { headquarters, headquartersStyles } from './headquarters';
import { stylePool, type StyleSelector } from './stylePool';
import { seededRng } from './rng';
import type { Block } from './types';

export const ORIGINAL_CORPORATE_COUNT = 11;
export const towerStyles = ['linked', 'stepped', 'podium', ...headquartersStyles] as const;
type Style = number | typeof towerStyles[number];
type Site = { value: number; campus: boolean };
export type TowerSelector = StyleSelector<typeof towerStyles[number]>;

function designFor(style: Exclude<Style, number>): TowerDesign {
  return style === 'linked' || style === 'stepped' || style === 'podium'
    ? corporateTower(style) : headquarters(style);
}

function weight(style: Style, site: Block, { value, campus }: Site): number {
  if (typeof style === 'number') return campus ? .45 : 1;
  const short = Math.min(site.w, site.d);
  const long = Math.max(site.w, site.d);
  const broad = short >= 14 && long >= 20;
  switch (style) {
    case 'northGate': return broad ? .35 + value * .4 : 0;
    case 'linked':
    case 'westAnnex': return broad ? 1.4 : 0;
    case 'capitol':
    case 'exchange': return long > short * 1.65 ? 0 : 1;
    case 'meridian':
    case 'congress': return 1 + value;
    case 'coldStorage': return 1.5 - value;
    default: return 1;
  }
}

/** Keep the cleared podium intact. Reflect the upper floors together and
 * vary their setback without shifting any joins or consuming more city rolls. */
export function fitTower(style: Exclude<Style, number>, site: Block, height: number, roll: number) {
  const rng = seededRng(Math.floor(roll * 4294967296) ^ 0x434f5250);
  const mirror = rng() < .5 ? -1 : 1;
  const inset = .88 + .12 * rng();
  const parts = designFor(style)(site, height);
  const sx = site.w >= site.d ? mirror : inset;
  const sz = site.w >= site.d ? inset : mirror;
  for (const p of parts.slice(1)) {
    p.x = site.x + (p.x - site.x) * sx;
    p.z = site.z + (p.z - site.z) * sz;
    p.width *= Math.abs(sx);
    p.depth *= Math.abs(sz);
  }
  return parts;
}

/** A fresh history per city. Reuse the existing corporate style roll so
 * changing the catalog cannot advance the random stream for other plots. */
export function corporatePool() {
  return stylePool(towerStyles, weight, 55, context => context.campus);
}
