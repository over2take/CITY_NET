import { useLayoutEffect } from 'react';
import { act } from '@testing-library/react';
import { createRoot, extend, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { THEMES } from '../../theme/themes';
import { Building, InstancedBuildings } from '../Buildings';

vi.mock('@react-three/drei', () => ({ Bvh: ({ children }: React.PropsWithChildren) => children }));

async function setupScene() {
  extend(THREE);
  const canvas = document.createElement('canvas');
  const root = createRoot(canvas);
  const gl = { render: vi.fn(), setSize: vi.fn(), setPixelRatio: vi.fn(), domElement: canvas };
  const scene = new THREE.Scene();
  await root.configure({ scene, frameloop: 'never', gl: gl as unknown as THREE.WebGLRenderer });
  return { root, scene };
}

it('tints an occupied building without selecting it or hiding the token, then restores its fill', async () => {
  const { root, scene } = await setupScene();
  const location = { id: 1, x: 0, y: 0, z: 5, width: 3, height: 5, depth: 4, name: '' };
  try {
    for (const inside of [false, true, false]) {
      await act(async () => { root.render(<Building location={location} isOverlapped={inside} />); });
      const fills: THREE.MeshBasicMaterial[] = [];
      scene.traverse(obj => {
        if (obj instanceof THREE.Mesh && obj.material.transparent && obj.material.opacity !== 0.01) {
          fills.push(obj.material);
        }
      });
      expect(fills).toHaveLength(1);
      expect(new THREE.Color(fills[0].color)).toEqual(new THREE.Color(THEMES.classic.primary));
      expect(fills[0].opacity).toBe(inside ? 0.3 : 0.05);
      expect(fills[0].depthTest).toBe(!inside);
      expect(fills[0].depthWrite).toBe(!inside);
    }
  } finally {
    await act(async () => { root.unmount(); });
  }
});

it('never draws the boxes that are clicked, and a click still finds the right building', async () => {
  const { root, scene } = await setupScene();
  const boxes = [11, 22, 33].map((x, id) => ({ id, x, y: 0, z: 5, width: 3, height: 5, depth: 4, name: '', rootLoc: { id } }));
  try {
    await act(async () => { root.render(<InstancedBuildings buildings={boxes} onSelect={() => {}} />); });
    const unseen: THREE.InstancedMesh[] = [];
    scene.traverse(obj => { if (obj instanceof THREE.InstancedMesh && !(obj.material as THREE.Material).visible) unseen.push(obj); });
    expect(unseen).toHaveLength(1);
    scene.updateMatrixWorld();
    const down = new THREE.Raycaster(new THREE.Vector3(22, 50, 5), new THREE.Vector3(0, -1, 0));
    expect(down.intersectObject(unseen[0]).map(hit => hit.instanceId)).toContain(1);
  } finally {
    await act(async () => { root.unmount(); });
  }
});

it('positions every shared mesh before a frame can draw when a token enters or leaves a building', async () => {
  const { root } = await setupScene();
  const snapshots: number[][][] = [];
  const boxes = [11, 22, 33].map(x => ({ x, y: 0, z: 5, width: 3, height: 5, depth: 4, name: '' }));

  // Child layout effects have run at this point. A passive effect can miss this frame.
  function City({ inside }: { inside: boolean }) {
    const scene = useThree(state => state.scene);
    useLayoutEffect(() => {
      const positions: number[][] = [];
      scene.traverse(obj => {
        if (obj instanceof THREE.InstancedMesh) {
          positions.push(Array.from({ length: obj.count }, (_, i) => obj.instanceMatrix.array[i * 16 + 12]));
        }
      });
      snapshots.push(positions);
    }, [scene, inside]);
    return <InstancedBuildings buildings={inside ? boxes.slice(1) : boxes} onSelect={() => {}} />;
  }

  try {
    for (const inside of [false, true, false]) {
      await act(async () => { root.render(<City inside={inside} />); });
    }
    // Wireframe, fill and hit targets all switch together.
    expect(snapshots.slice(1)).toEqual([Array(3).fill([22, 33]), Array(3).fill([11, 22, 33])]);
  } finally {
    await act(async () => { root.unmount(); });
  }
});

it('draws a red crate of an old building in the theme\'s color, in a city and on its own (2026-12-26)', async () => {
  const { root, scene } = await setupScene();
  const crate = { id: 7, x: 0, y: 0, z: 5, width: 1, height: 1, depth: 1, name: '', color: '#cc3333' };
  const primary = new THREE.Color(THEMES.classic.primary);
  try {
    await act(async () => { root.render(<InstancedBuildings buildings={[{ ...crate, rootLoc: { id: 7 } }]} onSelect={() => {}} />); });
    const seen: THREE.Color[] = [];
    scene.traverse(obj => { if (obj instanceof THREE.InstancedMesh && obj.instanceColor) { const c = new THREE.Color(); obj.getColorAt(0, c); seen.push(c); } });
    expect(seen.length).toBeGreaterThan(0);
    for (const c of seen) expect(c.getHexString()).toBe(primary.getHexString());
    await act(async () => { root.render(<Building location={crate} />); });
    const own: string[] = [];
    scene.traverse(obj => { if (obj instanceof THREE.Mesh && !(obj instanceof THREE.InstancedMesh) && obj.material.opacity !== 0.01) own.push(new THREE.Color(obj.material.color).getHexString()); });
    expect(own.length).toBeGreaterThan(0);
    expect(new Set(own)).toEqual(new Set([primary.getHexString()]));
  } finally {
    await act(async () => { root.unmount(); });
  }
});
