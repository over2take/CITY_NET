import * as THREE from 'three';

/** Lines on the ground, each `width` wide, as one shape. */
export function flatLines(lines: { x: number; z: number }[][], width: number): THREE.BufferGeometry {
  const at: number[] = [];
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], long = Math.hypot(b.x - a.x, b.z - a.z);
      if (long < .1) continue;
      const x = (b.z - a.z) / long * width / 2, z = (a.x - b.x) / long * width / 2;
      at.push(a.x + x, 0, a.z + z, b.x + x, 0, b.z + z, b.x - x, 0, b.z - z, a.x + x, 0, a.z + z, b.x - x, 0, b.z - z, a.x - x, 0, a.z - z);
    }
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
}
