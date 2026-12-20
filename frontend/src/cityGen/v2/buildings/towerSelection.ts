import { towerStyles } from '../../corporatePool';
import { stylePool } from '../../stylePool';
import type { Block } from '../../types';

type Style = number | typeof towerStyles[number];
type Site = { value: number; campus: boolean };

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

/** A fresh history per city. Reuse the existing corporate style roll so
 * changing the catalog cannot advance the random stream for other plots. */
export function corporatePool() {
  return stylePool(towerStyles, weight, 55, context => context.campus);
}
