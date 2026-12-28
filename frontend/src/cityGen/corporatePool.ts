import { corporateTower, type TowerDesign } from './corporate';
import { headquarters, headquartersStyles } from './headquarters';
import type { StyleSelector } from './stylePool';
import { seededRng } from './rng';
import type { Block } from './types';

export const ORIGINAL_CORPORATE_COUNT = 11;
export const towerStyles = ['linked', 'stepped', 'podium', ...headquartersStyles] as const;
type Style = number | typeof towerStyles[number];
export type TowerSelector = StyleSelector<typeof towerStyles[number]>;

function designFor(style: Exclude<Style, number>): TowerDesign {
  return style === 'linked' || style === 'stepped' || style === 'podium'
    ? corporateTower(style) : headquarters(style);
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
