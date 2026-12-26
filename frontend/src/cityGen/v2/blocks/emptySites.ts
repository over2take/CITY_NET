import { perimeterLots } from '../../lots';
import { seedFrom, stageRng } from '../../rng';
import type { Block, Rng } from '../../types';
import type { SiteGroup } from './plazas';

/** A site's own stream. The rest of the city draws the same numbers with it or without. */
export const siteRng = ({ x, z, w, d }: Block, stage: string): Rng => stageRng(seedFrom([x, z, w, d].join('/')), 'empty-' + stage);

/** The lots of a site that can't be used whole, always the same for the same site. */
export const siteLots = (site: Block): Block[] => perimeterLots(site, siteRng(site, 'lots'));

export interface EmptySite {
  group: SiteGroup;
  /** The block that says what its land is worth. */
  from: number;
  lots: Block[];
}

/** Blocks meant for one large complex or a campus where nothing came to stand: a single part of it too close to a street takes
 * all of it down. Each with the lots to fill instead. Ordinary lots that stayed empty are left, they had their chance. */
export function emptySites(groups: readonly SiteGroup[], blocks: readonly Block[], stands: (index: number) => boolean, kept: ReadonlySet<number>): EmptySite[] {
  return groups.flatMap(group => {
    const { site, first, end } = group, own = Array.from({ length: end - first }, (_, i) => first + i);
    if (own.some(stands)) return [];
    if (!blocks[first].lot) return [{ group, from: first, lots: siteLots(site) }];
    return own.some(i => kept.has(i)) ? [{ group, from: first, lots: blocks.slice(first, end) }] : [];
  });
}
