import { describe, it, expect } from 'vitest';
import type { ReactElement } from 'react';
import * as THREE from 'three';
import { renderHook } from '@testing-library/react';
import { CityAreaOutline } from '../CityAreaOutline';

describe('CityAreaOutline', () => {
  it('goes through every point of the area, in order and just over the streets', () => {
    const points = [{ x: -10, z: 5 }, { x: 40, z: 5 }, { x: 40, z: 60 }];
    const { result } = renderHook(() => CityAreaOutline({ points }) as ReactElement<{ geometry: THREE.BufferGeometry }>);
    expect(result.current.type).toBe('lineLoop');
    const at = result.current.props.geometry.getAttribute('position');
    expect(Array.from({ length: at.count }, (_, i) => [at.getX(i), at.getZ(i)])).toEqual(points.map(({ x, z }) => [x, z]));
    for (let i = 0; i < at.count; i++) expect(at.getY(i)).toBeCloseTo(0.3);
  });
});
