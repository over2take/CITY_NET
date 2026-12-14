import * as THREE from 'three';

/** One line draw per shape. Reuse the fill's CPU arrays through separate
 * attributes so disposing the lines never releases the fill's GPU buffers. */
export function syncBuildingEdges(lines: THREE.InstancedBufferGeometry, fill: THREE.InstancedMesh) {
  if (!fill.instanceColor) return;
  if (!lines.getAttribute('position')) {
    const edges = new THREE.EdgesGeometry(fill.geometry);
    lines.setAttribute('position', edges.getAttribute('position'));
  }
  for (const [name, source] of [['instanceMatrix', fill.instanceMatrix], ['color', fill.instanceColor]] as const) {
    const current = lines.getAttribute(name);
    if (current?.array === source.array) current.needsUpdate = true;
    else lines.setAttribute(name, new THREE.InstancedBufferAttribute(source.array, source.itemSize));
  }
  lines.instanceCount = fill.count;
}
