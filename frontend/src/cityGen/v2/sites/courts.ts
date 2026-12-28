import type { IsBlocked } from '../../collision';
import { seedFrom, stageRng } from '../../rng';
import type { Block, RawBuilding } from '../../types';

/** Positive u runs from the tower toward the street. Both side terraces
 * stay outside the ten-unit clear approach, including roof overhangs. */
export function courtDetails(
  plaza: Block, streetSide: number, id: string, level: number, blocked: IsBlocked,
): RawBuilding[] {
  if (level < 1 || plaza.d < 22 || !streetSide) return [];
  const inside = plaza.x - streetSide * (plaza.w / 2 - 1);
  const parts: RawBuilding[] = [];
  const rng = stageRng(seedFrom([plaza.x, plaza.z].join(':')), 'corporate-court');
  const gate = rng() < .5 ? -1 : 1;
  for (const side of [-1, 1]) {
    const z = plaza.z + side * 8;
    // The reservation reaches the street center. Keep a sidewalk at the
    // curb and shorten the terrace for wide or slightly skewed roads.
    let length = Math.min(22, plaza.w - 6);
    while (length >= 10 && blocked(inside + streetSide * length / 2, z, length + 1, 6, 0)) length--;
    if (length < 10) continue;
    const group = id + '_' + side;
    function part(u: number, v: number, w: number, d: number, y: number, h: number, shape = 'box') {
      parts.push({
        name: 'CORPO', color: '', shape, temp_block_id: group,
        x: inside + streetSide * u, z: z + side * v, y, width: w, depth: d, height: h,
        ...(parts.at(-1)?.temp_block_id === group ? { parent_name: 'ROOT' } : {}),
      });
    }
    part(length / 2, 0, length, 5, 0, .18);
    part(length / 2, -2.25, length, .22, .18, .12);
    for (const u of [1, length - (level >= 3 ? .55 : 1)]) {
      part(u, -1.55, .36, .36, .18, 3.4);
      part(u, -1.55, .95, .95, 3.58, .24);
    }
    if (level < 2) continue;
    const trees = level === 2 ? Math.floor(length / 4) : Math.max(1, Math.floor((length - 7) / 4));
    const span = level === 2 ? length : length - 7;
    part(span / 2, .7, span - .8, 2.7, .18, .45);
    for (let i = 0; i < trees; i++) {
      const u = span * (i + .5) / trees;
      part(u, .7, .35, .35, .63, 1.8);
      part(u, .7, 2.4, 2.4, 2.43, 2.7, 'pyramid');
    }
    if (level < 3) continue;
    // A glazed gatehouse faces a sheltered waiting area across the entry.
    const center = length - 3.9;
    if (side === gate) {
      part(center, .5, 4.6, 3, .18, 1.2);
      part(center, .5, 4.2, 2.6, 1.38, 1.8);
    } else {
      for (const dx of [-2, 2]) part(center + dx, 1.55, .35, .35, .18, 3);
      part(center, .7, 3.4, .9, .18, .7);
    }
    part(center, 0, 5.6, 4.8, 3.18, .38);
    part(center, .4, 4.4, 3, 3.56, .3);
  }
  return parts;
}
