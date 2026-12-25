import { BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Object3D } from 'three';
import { DECK_THICKNESS, type DeckTile, type OverpassPillar } from './overpassHelpers';

// What marks a bridge drawn as tiles and pillars, as a hand-drawn or older one is: lines along its edges, and the glow of one that's picked.

/** The pillars' own shape: a radius at the top and at the foot, one unit tall, and its sides. */
export const PILLAR_SHAPE: [number, number, number, number] = [0.5, 0.8, 1, 8];

type Built = { tiles: DeckTile[]; pillars: OverpassPillar[]; width: number };

/** A line along each side of the road, at its top, and one across each end. */
export function deckEdges({ tiles, width }: Built): BufferGeometry {
  const lines: number[] = [];
  const corner = (t: DeckTile, end: -1 | 1, side: -1 | 1) => {
    const run = Math.cos(t.pitch) * t.length / 2 * end, out = side * width / 2;
    return [t.x + Math.cos(t.yaw) * run + Math.sin(t.yaw) * out, t.y + Math.sin(t.pitch) * t.length / 2 * end + DECK_THICKNESS / 2,
      t.z - Math.sin(t.yaw) * run + Math.cos(t.yaw) * out];
  };
  for (const t of tiles) for (const side of [-1, 1] as const) lines.push(...corner(t, -1, side), ...corner(t, 1, side));
  if (tiles.length) for (const [t, end] of [[tiles[0], -1], [tiles[tiles.length - 1], 1]] as const) lines.push(...corner(t, end, -1), ...corner(t, end, 1));
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(lines, 3));
}

/** The whole bridge as one shape, to be filled with its color. */
export function deckFill({ tiles, pillars, width }: Built): BufferGeometry {
  const faces: number[] = [], at = new Object3D();
  at.rotation.order = 'YZX';
  const add = (shape: BufferGeometry, x: number, y: number, z: number, yaw: number, pitch: number, size: [number, number, number]) => {
    at.position.set(x, y, z);
    at.rotation.set(0, yaw, pitch);
    at.scale.set(...size);
    at.updateMatrix();
    const flat = shape.toNonIndexed().applyMatrix4(at.matrix);
    faces.push(...flat.getAttribute('position').array);
    flat.dispose();
  };
  const box = new BoxGeometry(1, 1, 1), column = new CylinderGeometry(...PILLAR_SHAPE);
  // A hair larger than the bridge itself, or the two would flicker through each other.
  for (const t of tiles) add(box, t.x, t.y, t.z, t.yaw, t.pitch, [t.length, DECK_THICKNESS + 0.04, width + 0.04]);
  for (const p of pillars) add(column, p.x, p.height / 2, p.z, 0, 0, [1.04, p.height, 1.04]);
  box.dispose();
  column.dispose();
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(faces, 3));
}
