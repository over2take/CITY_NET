import { seededRng } from './rng';
import { streetBuilding, type Face } from './streetBuilding';
import type { Block, RawBuilding } from './types';

type Part = (left: number, back: number, right: number, front: number, bottom: number,
  top: number, shape?: 'box' | 'cylinder' | 'pyramid' | 'sphere', sides?: number) => void;

export interface Architecture {
  family: string;
  name: string;
  width: number;
  depth: number;
  draw: (part: Part) => void;
}

/** Plans use a 20 by 20 local grid, with the street at z=20. Vertical
 * coordinates are in map units. A separate seed keeps detail rolls local. */
export function architectureParts(plan: Architecture, site: Block, face: Face, variant?: number) {
  const { parts, box } = streetBuilding(site, 1, face, plan.name);
  const rng = seededRng(variant ?? 0);
  const mirror = variant !== undefined && rng() < .5;
  const part: Part = (left, back, right, front, bottom, top, shape = 'box', sides) => {
    const u = (left + right) / 40 - .5;
    box(mirror ? -u : u, (back + front) / 40 - .5,
      (right - left) / 20, (front - back) / 20, bottom, top, shape);
    const p = parts[parts.length - 1];
    if (sides) p.polyCount = sides;
    if (sides === 3) {
      p.rotation = { south: 0, north: Math.PI, east: Math.PI / 2, west: -Math.PI / 2 }[face];
      if (face === 'east' || face === 'west') [p.width, p.depth] = [p.depth, p.width];
    }
  };
  plan.draw(part);
  if (variant !== undefined) addRoof(parts, rng());
  return parts;
}

// Only dress a clear, flat crown. Leave domes, antennas and narrow spires intact.
function addRoof(parts: RawBuilding[], roll: number) {
  const roof = parts.reduce((a, b) => a.y + a.height >= b.y + b.height ? a : b);
  const size = Math.min(roof.width, roof.depth);
  if (roof.shape !== 'box' || size < 4) return;
  const base = roof.y + roof.height;
  const height = Math.min(3, size * .2);
  const add = (width: number, depth: number, y: number, h: number, x = roof.x) =>
    parts.push({ ...roof, parent_name: 'ROOT', x, width, depth, y, height: h });
  if (roll < .33) {
    for (const sign of [-1, 1]) add(size * .24, size * .55, base, height, roof.x + sign * size * .22);
  } else if (roll < .66) {
    add(size * .36, size * .36, base, height);
    add(size * .045, size * .045, base + height, height * 3);
  } else {
    add(roof.width * .76, roof.depth * .76, base, height);
    add(roof.width * .5, roof.depth * .5, base + height, height * .65);
  }
}
