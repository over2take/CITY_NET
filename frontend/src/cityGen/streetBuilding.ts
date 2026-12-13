import type { Block, RawBuilding, RoadSegment } from './types';

export type Face = 'north' | 'south' | 'east' | 'west';
export type UrbanSelector = (site: Block, height: number, roll: number, originalCount: number) => number | RawBuilding[];

/** Distance from the lot edge to a street crossing its center line.
 * This also handles the diagonal before the final frontage rotation. */
export function streetFront(site: Block, roads: RoadSegment[]) {
  let face: Face = site.w >= site.d ? 'south' : 'west';
  let streetWidth = 0;
  let nearest = Infinity;
  for (const { x1, x2, z1, z2, width } of roads) {
    const dx = x2 - x1, dz = z2 - z1;
    const horizontal = Math.abs(dx) >= Math.abs(dz);
    if (!dx && !dz) continue;
    const t = horizontal ? (site.x - x1) / dx : (site.z - z1) / dz;
    if (t < 0 || t > 1) continue;
    const offset = horizontal ? z1 + dz * t - site.z : x1 + dx * t - site.x;
    const gap = Math.abs(offset) - ((horizontal ? site.d : site.w) + (width ?? 0)) / 2;
    if (gap < nearest) {
      nearest = gap;
      streetWidth = width ?? 0;
      face = horizontal ? (offset < 0 ? 'north' : 'south') : (offset < 0 ? 'west' : 'east');
    }
  }
  return { face, gap: nearest, width: streetWidth };
}

/** Width is frontage in this frame. Keep world centers for neighborhood spacing. */
export function localLot(site: Block, face: Face) {
  return face === 'east' || face === 'west' ? { ...site, w: site.d, d: site.w } : site;
}

/** Boxes use fractions of frontage, depth and height. Positive v faces
 * the road. The first box is the root for editing and persistence. */
export function streetBuilding(site: Block, height: number, face: Face, name = '') {
  const { x, z, w, d } = site;
  const alongX = face === 'north' || face === 'south';
  const sign = face === 'north' || face === 'east' ? -1 : 1;
  const parts: RawBuilding[] = [];
  function box(u: number, v: number, span: number, depth: number, bottom: number, top: number, shape = 'box') {
    parts.push({
      name, color: '', shape, polyCount: shape === 'box' ? 5 : 8,
      x: x + sign * w * (alongX ? u : -v), z: z + sign * d * (alongX ? v : u),
      width: w * (alongX ? span : depth), depth: d * (alongX ? depth : span),
      y: bottom * height, height: (top - bottom) * height,
      ...(parts.length ? { parent_name: 'ROOT' } : {}),
    });
  }

  return { parts, box };
}

/** Continuous straight curb spans alongside a block, trimmed at both ends.
 * The sign points inward from the street. Respect clipped street ends. */
export function streetEdges(site: Block, streets: RoadSegment[], minSpan: number) {
  return streets.flatMap(road => {
    const { x1, x2, z1, z2 } = road;
    const horizontal = z1 === z2;
    if (!horizontal && x1 !== x2) return [];
    const [a, b, cross] = horizontal ? [x1, x2, z1] : [z1, z2, x1];
    const offset = (horizontal ? site.z : site.x) - cross;
    const depth = horizontal ? site.d : site.w;
    const gap = Math.abs(offset) - depth / 2;
    if (gap < 0 || gap > 8) return [];
    const center = horizontal ? site.x : site.z;
    const span = horizontal ? site.w : site.d;
    const start = Math.max(Math.min(a, b), center - span / 2) + 1;
    const end = Math.min(Math.max(a, b), center + span / 2) - 1;
    if (end - start < minSpan) return [];
    const sign = Math.sign(offset);
    const curb = cross + sign * ((road.width ?? 0) / 2);
    const inset = Math.max(2.5, gap - (road.width ?? 0) / 2);
    return [{ horizontal, start, end, sign, curb, inset, depth }];
  });
}
