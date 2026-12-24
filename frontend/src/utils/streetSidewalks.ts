import * as THREE from 'three';
import { curbLines, fillLoops, type Streets } from './joinedStreets';
import { SIDEWALK_WIDTH, type CurbPair } from './junctions';

const SEAM_SPACING = 3;

function walkSidewalks({ chains, patches }: Streets,
  append: (strip: CurbPair[], centerline?: CurbPair['inner'][]) => void) {
  const miterLimit = 3;
  for (const chain of chains) {
    const cps = chain.points;
    if (cps.length < 2) continue;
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
        const halfRoad = (chain.widths?.[i] ?? chain.width) / 2;
        strip.push({ inner: offset(halfRoad), outer: offset(halfRoad + SIDEWALK_WIDTH) });
      }
      append(strip, cps);
    }
  }
  for (const patch of patches) {
    for (const strip of patch.sidewalks) append(strip);
  }
}

/** The outside of the walk is the boundary for service pavement. */
export function sidewalkEdges(streets: Streets) {
  const edges: { x1: number; z1: number; x2: number; z2: number }[] = [];
  walkSidewalks(streets, strip => {
    for (let i = 1; i < strip.length; i++) {
      const a = strip[i - 1].outer, b = strip[i].outer;
      edges.push({ x1: a.x, z1: a.z, x2: b.x, z2: b.z });
    }
  });
  for (const { points, open } of streets.joined?.walks ?? []) points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    if (!open[i]) edges.push({ x1: a.x, z1: a.z, x2: b.x, z2: b.z });
  });
  return edges;
}

/** Fill, outlines and slab seams all use the same pairs of curb vertices.
 * Each strip ends at a road mouth. Only the curved patches connect strips. */
export function streetSidewalks(streets: Streets) {
  const positions: number[] = [], indices: number[] = [], lines: number[] = [];
  function append(strip: CurbPair[], centerline?: CurbPair['inner'][]) {
    let nextSeam = SEAM_SPACING / 2;
    for (const [i, { inner, outer }] of strip.entries()) {
      const c = positions.length / 3;
      positions.push(inner.x, 0, inner.z, outer.x, 0, outer.z);
      if (!i) continue;
      const prev = strip[i - 1];
      indices.push(c - 2, c - 1, c, c - 1, c + 1, c);
      lines.push(prev.inner.x, 0, prev.inner.z, inner.x, 0, inner.z,
        prev.outer.x, 0, prev.outer.z, outer.x, 0, outer.z);
      if (centerline) {
        // Mitered edges have unequal lengths. Cut both at the same distance
        // along the street, skipping stations outside either finite edge.
        const from = centerline[i - 1], to = centerline[i];
        const dx = to.x - from.x, dz = to.z - from.z;
        const run = Math.hypot(dx, dz);
        if (!run) continue;
        const station = (p: CurbPair['inner']) =>
          ((p.x - from.x) * dx + (p.z - from.z) * dz) / run;
        const a = station(prev.inner), b = station(inner);
        const c0 = station(prev.outer), c1 = station(outer);
        const start = Math.max(a, c0), end = Math.min(b, c1);
        for (; nextSeam < run; nextSeam += SEAM_SPACING) {
          if (nextSeam <= start || nextSeam >= end) continue;
          const t = (nextSeam - a) / (b - a);
          const u = (nextSeam - c0) / (c1 - c0);
          lines.push(
            prev.inner.x + t * (inner.x - prev.inner.x), 0, prev.inner.z + t * (inner.z - prev.inner.z),
            prev.outer.x + u * (outer.x - prev.outer.x), 0, prev.outer.z + u * (outer.z - prev.outer.z),
          );
        }
        nextSeam -= run;
        continue;
      }

      // A rounded junction has no single street axis. Follow its paired samples.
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

  walkSidewalks(streets, append);
  if (streets.joined) {
    const base = positions.length / 3, strips = fillLoops(streets.joined.strips);
    for (const v of strips.positions) positions.push(v);
    for (const i of strips.indices) indices.push(base + i);
    for (const [a, b] of curbLines(streets.joined, SEAM_SPACING)) lines.push(a.x, 0, a.z, b.x, 0, b.z);
  }
  const fill = new THREE.BufferGeometry(), curbs = new THREE.BufferGeometry();
  fill.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  fill.setIndex(indices);
  curbs.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  return { fill, curbs };
}
