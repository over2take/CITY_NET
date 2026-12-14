import { expect, it } from 'vitest';
import * as THREE from 'three';
import { syncBuildingEdges } from '../buildingEdges';

it('draws twelve structural edges per box and follows edits and theme changes', () => {
  const fill = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 2);
  const lines = new THREE.InstancedBufferGeometry();
  fill.setColorAt(1, new THREE.Color('red'));
  fill.setMatrixAt(1, new THREE.Matrix4().makeTranslation(1, 2, 3));
  syncBuildingEdges(lines, fill);
  expect(lines.instanceCount).toBe(2);
  expect(lines.getAttribute('position').count).toBe(24);
  const matrix = lines.getAttribute('instanceMatrix') as THREE.InstancedBufferAttribute;
  const color = lines.getAttribute('color') as THREE.InstancedBufferAttribute;
  expect(matrix).not.toBe(fill.instanceMatrix);
  expect(color).not.toBe(fill.instanceColor);
  expect(matrix.array[28]).toBe(1);
  expect(color.getX(1)).toBe(1);
  const version = color.version;
  fill.setColorAt(1, new THREE.Color('blue'));
  fill.setMatrixAt(1, new THREE.Matrix4().makeTranslation(8, 2, 3));
  syncBuildingEdges(lines, fill);
  expect(matrix.array[28]).toBe(8);
  expect(color.getZ(1)).toBe(1);
  expect(color.version).toBeGreaterThan(version);
});
