import type { Block, RoadSegment } from '../../types';
import { apart, footprintOf, standingOn } from '../crossings/clearance';
import { siteLots } from './emptySites';
import type { SiteGroup } from './plazas';

/** Blocks after something took ground from them. One that lost any is no whole block any more: what is left of it is built up in lots. */
export function clearLots(blocks: readonly Block[], groups: readonly SiteGroup[], ground: readonly RoadSegment[]): { blocks: Block[]; groups: SiteGroup[] } {
  const taken = ground.map(r => footprintOf(r, 0));
  const free = ({ x, z, w, d }: Block) => { const own = standingOn({ x, z, width: w, depth: d }); return taken.every(o => apart(own, o)); };
  const out: { blocks: Block[]; groups: SiteGroup[] } = { blocks: [], groups: [] };
  let at = 0;
  const alone = (to: number) => { out.blocks.push(...blocks.slice(at, to).filter(free)); at = to; };
  for (const group of [...groups].sort((a, b) => a.first - b.first)) {
    alone(group.first);
    const own = blocks.slice(group.first, group.end), first = out.blocks.length, whole = free(group.site);
    out.blocks.push(...whole ? own : (own[0].lot ? own : siteLots(group.site)).filter(free));
    if (whole) out.groups.push({ ...group, first, end: out.blocks.length });
    at = group.end;
  }
  alone(blocks.length);
  return out;
}
