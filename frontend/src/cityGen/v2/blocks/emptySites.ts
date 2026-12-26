import { envelope } from '../../frontage';
import { perimeterLots } from '../../lots';
import { seedFrom, stageRng } from '../../rng';
import type { Block, RawBuilding, Rng } from '../../types';
import type { SiteGroup } from './plazas';

/** A site's own stream. The rest of the city draws the same numbers with it or without. */
export const siteRng = ({ x, z, w, d }: Block, stage: string): Rng => stageRng(seedFrom([x, z, w, d].join('/')), 'empty-' + stage);

/** The lots of a site that can't be used whole, always the same for the same site. */
export const siteLots = (site: Block): Block[] => perimeterLots(site, siteRng(site, 'lots'));

/** With less of a whole block built on, a small building stands alone there: what is left when the large one didn't fit. */
const FILLS = .2;

/** Whether what stands on a plot makes use of it. A park and a landmark are meant to have room around them, and any building will do for a lot. */
export function fillsPlot(parts: readonly RawBuilding[], plot: Block): boolean {
  if (!parts.length || plot.lot || parts.some(p => p.name === 'PARK' || p.name === 'LANDMARK')) return parts.length > 0;
  const boxes = parts.map(envelope);
  const w = Math.max(...boxes.map(b => b.x + b.width / 2)) - Math.min(...boxes.map(b => b.x - b.width / 2));
  const d = Math.max(...boxes.map(b => b.z + b.depth / 2)) - Math.min(...boxes.map(b => b.z - b.depth / 2));
  return w * d >= plot.w * plot.d * FILLS;
}

export interface EmptySite {
  group: SiteGroup;
  /** The block that says what its land is worth. */
  from: number;
  lots: Block[];
}

/** Blocks meant for one large complex or a campus where nothing came to stand, or next to nothing: a single part of it too close
 * to a street takes all of it down. Each with the lots to fill instead. Ordinary lots that stayed empty are left, they had their chance. */
export function emptySites(groups: readonly SiteGroup[], blocks: readonly Block[], stands: (index: number) => boolean, kept: ReadonlySet<number>): EmptySite[] {
  return groups.flatMap(group => {
    const { site, first, end } = group, own = Array.from({ length: end - first }, (_, i) => first + i);
    if (own.some(stands)) return [];
    if (!blocks[first].lot) return [{ group, from: first, lots: siteLots(site) }];
    return own.some(i => kept.has(i)) ? [{ group, from: first, lots: blocks.slice(first, end) }] : [];
  });
}
