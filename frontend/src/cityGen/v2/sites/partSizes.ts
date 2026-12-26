/** How large parts really are once they are turned: a pipe that lies down is saved as an upright cylinder on its side. */

interface Part { x: number; y: number; z: number; width: number; height: number; depth: number; shape: string; rotation?: number; rotation_x?: number; rotation_z?: number }
type Axes = [number, number, number];

/** Where a part's own width, height and depth point, as the map turns it (its Euler order is YXZ). */
function axesOf({ rotation, rotation_x, rotation_z }: Part): [Axes, Axes, Axes] {
  const [y, x, z] = [rotation || 0, rotation_x || 0, rotation_z || 0], [sy, cy, sx, cx, sz, cz] = [Math.sin(y), Math.cos(y), Math.sin(x), Math.cos(x), Math.sin(z), Math.cos(z)];
  return [[cy * cz + sy * sx * sz, cx * sz, cy * sx * sz - sy * cz], [sy * sx * cz - cy * sz, cx * cz, sy * sz + cy * sx * cz], [sy * cx, -sx, cy * cx]];
}

/** The room all of them take, from one side to the other along each direction. */
export function boundsOf(parts: Part[]) {
  const along = (i: 0 | 1 | 2) => {
    let min = Infinity, max = -Infinity;
    for (const p of parts) {
      const [w, h, d] = axesOf(p).map((axis, k) => Math.abs(axis[i]) * [p.width, p.height, p.depth][k] / 2);
      const half = p.shape === 'sphere' ? Math.hypot(w, h, d) : p.shape === 'cylinder' ? Math.hypot(w, d) + h : w + h + d, at = [p.x, p.y + p.height / 2, p.z][i];
      min = Math.min(min, at - half);
      max = Math.max(max, at + half);
    }
    return { min, max, size: max - min, middle: (min + max) / 2 };
  };
  return { x: along(0), y: along(1), z: along(2) };
}

/** Where the foot of a part is and how large it is in something that is stretched, so what lies down gets longer with it and not thicker. */
export function stretched(part: Part, scale: { x: number; y: number; z: number }) {
  const [width, height, depth] = axesOf(part).map((axis, k) => Math.hypot(axis[0] * scale.x, axis[1] * scale.y, axis[2] * scale.z) * [part.width, part.height, part.depth][k]);
  return { y: (part.y + part.height / 2) * scale.y - height / 2, width, height, depth };
}
