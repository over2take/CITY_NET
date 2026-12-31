import { render } from '@testing-library/react';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import * as handLine from '../../utils/handLine';
import { HandLines } from '../HandLines';

vi.mock('../../utils/handLine', { spy: true });
const { flatLines } = handLine;
const frames = vi.hoisted(() => ({ run: () => {} }));
vi.mock('@react-three/fiber', () => ({ useFrame: (run: () => void) => { frames.run = run; } }));

const spots = (shape: THREE.BufferGeometry) => { const p = shape.getAttribute('position'); return Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i), p.getZ(i)].map(n => Math.round(n * 100) / 100 + 0)); };
const box = (shape: THREE.BufferGeometry) => { shape.computeBoundingBox(); const { min, max } = shape.boundingBox!; return [min.x, min.z, max.x, max.z]; };

describe('roads drawn by hand', () => {
  it('are flat, as wide as they are asked for, and seen from above', () => {
    const shape = flatLines([[{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10.01, z: 0 }], [{ x: 0, z: 20 }, { x: 0, z: 30 }]], 4);
    // Two stretches of two triangles: one shorter than a tenth is left out.
    expect(spots(shape)).toHaveLength(12);
    expect(box(shape)).toEqual([-2, -2, 10, 30]);
    expect(spots(shape).every(([, y]) => y === 0)).toBe(true);
    expect(spots(flatLines([[]], 4))).toEqual([]);
  });

  it('are one shape, but for the one under the hand, which is looked at in every frame', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {}); // the tags of the 3D scene, which the page doesn't know
    const drawing: { current: { x: number; z: number }[] | null } = { current: null }, one = [{ x: 0, z: 0 }, { x: 10, z: 0 }], two = [{ x: 0, z: 50 }, { x: 10, z: 50 }], given: THREE.BufferGeometry[] = [];
    const make = flatLines([one], 2), { container, rerender } = render(<HandLines lines={[one, two]} width={2} drawing={drawing} isDrawing={false} />);
    const mesh = container.querySelector<HTMLElement & { geometry?: THREE.BufferGeometry }>('[name="hand-line"]')!, dispose = vi.spyOn(make, 'dispose');
    Object.defineProperty(mesh, 'geometry', { get: () => given[given.length - 1] ?? make, set: (shape: THREE.BufferGeometry) => { given.push(shape); } });
    frames.run();
    expect(given).toHaveLength(0);
    expect(vi.mocked(flatLines)).toHaveBeenLastCalledWith([one, two], 2);
    drawing.current = two;
    rerender(<HandLines lines={[one, two]} width={2} drawing={drawing} isDrawing />);
    expect(vi.mocked(flatLines)).toHaveBeenLastCalledWith([one], 2);
    frames.run();
    frames.run();
    expect([given.length, box(given[0]), dispose.mock.calls.length]).toEqual([1, [0, 49, 10, 51], 1]);
    // Ahead of the page.
    drawing.current = [...two, { x: 30, z: 50 }];
    frames.run();
    expect(box(given[1])).toEqual([0, 49, 30, 51]);
    drawing.current = null;
    frames.run();
    expect(spots(given[2])).toEqual([]);
    vi.restoreAllMocks();
  });
});
