import * as THREE from 'three';
import { SIDEWALK_WIDTH, type CurbPair, type streetSurfaces } from './junctions';

const SEAM_SPACING = 3;

/** Fill, outlines and slab seams all use the same pairs of curb vertices.
 * Each strip ends at a road mouth. Only the curved patches connect strips. */
export function streetSidewalks({ chains, patches }: ReturnType<typeof streetSurfaces>) {
  const positions: number[] = [], indices: number[] = [], lines: number[] = [];
  function append(strip: CurbPair[]) {
    let nextSeam = SEAM_SPACING / 2;
    for (const [i, { inner, outer }] of strip.entries()) {
      const c = positions.length / 3;
      positions.push(inner.x, 0, inner.z, outer.x, 0, outer.z);
      if (!i) continue;
      const prev = strip[i - 1];
      indices.push(c - 2, c - 1, c, c - 1, c + 1, c);
      lines.push(prev.inner.x, 0, prev.inner.z, inner.x, 0, inner.z,
        prev.outer.x, 0, prev.outer.z, outer.x, 0, outer.z);
      const length = Math.hypot(inner.x - prev.inner.x, inner.z - prev.inner.z);
      for (; nextSeam < length; nextSeam += SEAM_SPACING) {
        const t = nextSeam / length;
        for (const key of ['inner', 'outer'] as const) {
          const a = prev[key], b = strip[i][key];
          lines.push(a.x + t * (b.x - a.x), 0, a.z + t * (b.z - a.z));
        }
      }
      nextSeam -= length;
    }
  }

  const miterLimit = 3;
  for (const chain of chains) {
    const cps = chain.points;
    if (cps.length < 2) continue;
    const halfRoad = chain.width / 2;
    const dirs: { x: number; z: number }[] = [];
    for (let i = 0; i < cps.length - 1; i++) {
      const dx = cps[i + 1].x - cps[i].x;
      const dz = cps[i + 1].z - cps[i].z;
      const len = Math.hypot(dx, dz) || 1;
      dirs.push({ x: dx / len, z: dz / len });
    }

    for (const side of [1, -1]) {
      const strip: CurbPair[] = [];
      for (let i = 0; i < cps.length; i++) {
        const dPrev = dirs[Math.max(0, i - 1)];
        const dNext = dirs[Math.min(dirs.length - 1, i)];
        let mx = dPrev.x + dNext.x, mz = dPrev.z + dNext.z;
        const mLen = Math.hypot(mx, mz);
        if (mLen < 1e-6) { mx = dNext.x; mz = dNext.z; } else { mx /= mLen; mz /= mLen; }
        const nx = -mz * side, nz = mx * side;
        const cosHalf = mx * dNext.x + mz * dNext.z;
        const miter = Math.min(miterLimit, 1 / Math.max(0.2, Math.abs(cosHalf)));
        const offset = (distance: number) => ({
          x: cps[i].x + nx * distance * miter, z: cps[i].z + nz * distance * miter,
        });
        strip.push({ inner: offset(halfRoad), outer: offset(halfRoad + SIDEWALK_WIDTH) });
      }
      append(strip);
    }
  }
  for (const patch of patches) {
    for (const strip of patch.sidewalks) append(strip);
  }

  const fill = new THREE.BufferGeometry(), curbs = new THREE.BufferGeometry();
  fill.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  fill.setIndex(indices);
  curbs.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  return { fill, curbs };
}
