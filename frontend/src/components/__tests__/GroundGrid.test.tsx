import { act } from '@testing-library/react';
import { createRoot, extend } from '@react-three/fiber';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { GRID_NAME } from '../../hooks/useMapExport';
import { GroundGrid } from '../GroundGrid';

const drawn = async (...grids: React.ReactNode[]) => {
  extend(THREE);
  const canvas = document.createElement('canvas'), root = createRoot(canvas), scene = new THREE.Scene();
  await root.configure({ scene, frameloop: 'never', gl: { render: vi.fn(), setSize: vi.fn(), setPixelRatio: vi.fn(), domElement: canvas } as unknown as THREE.WebGLRenderer });
  const seen = [];
  for (const grid of grids) {
    await act(async () => { root.render(grid); });
    const mesh = scene.getObjectByName(GRID_NAME) as THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
    seen.push({ mesh, material: mesh.material, values: Object.fromEntries(Object.entries(mesh.material.uniforms).map(([k, u]) => [k, u.value instanceof THREE.Color ? `#${u.value.getHexString()}` : u.value])) });
  }
  return seen;
};

describe('GroundGrid', () => {
  it('is drawn before the water and the streets, never hides them, and is never what is clicked', async () => {
    const [{ mesh, material }] = await drawn(<GroundGrid sectionColor="#111111" cellColor="#222222" />);
    expect(mesh.renderOrder).toBeLessThan(0);
    expect([material.depthWrite, material.transparent]).toEqual([false, true]);
    // It is moved under the camera as it is drawn, so where it stands says nothing about whether it shows.
    expect(mesh.frustumCulled).toBe(false);
    mesh.rotation.x = -Math.PI / 2;
    mesh.updateMatrixWorld();
    expect(new THREE.Raycaster(new THREE.Vector3(0, 5, 0), new THREE.Vector3(0, -1, 0)).intersectObject(mesh)).toEqual([]);
  });

  it('keeps the theme colors, and the names the map export looks for', async () => {
    const [{ values }] = await drawn(<GroundGrid sectionColor="#111111" cellColor="#222222" fade={700} />);
    expect(values).toEqual({ sectionColor: '#111111', cellColor: '#222222', fadeDistance: 700 });
  });

  it('takes a new theme and a new distance at once, on a material of its own, as a used one keeps its old values', async () => {
    const [was, theme, far] = await drawn(<GroundGrid sectionColor="#111111" cellColor="#222222" fade={700} />, <GroundGrid sectionColor="#331111" cellColor="#222222" fade={700} />, <GroundGrid sectionColor="#331111" cellColor="#222222" fade={2000} />);
    expect([theme.values.sectionColor, far.values.fadeDistance]).toEqual(['#331111', 2000]);
    expect(new Set([was.material, theme.material, far.material]).size).toBe(3);
  });
});
