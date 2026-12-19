import { useLayoutEffect } from 'react';
import { act } from '@testing-library/react';
import { createRoot, extend, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { InstancedBuildings } from '../Buildings';

vi.mock('@react-three/drei', () => ({ Bvh: ({ children }: React.PropsWithChildren) => children }));

it('positions every shared mesh before a frame can draw when a token enters or leaves a building', async () => {
  extend(THREE);
  const canvas = document.createElement('canvas');
  const root = createRoot(canvas);
  const gl = { render: vi.fn(), setSize: vi.fn(), setPixelRatio: vi.fn(), domElement: canvas };
  await root.configure({ frameloop: 'never', gl: gl as unknown as THREE.WebGLRenderer });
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
