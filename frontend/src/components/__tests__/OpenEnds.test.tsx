import { render } from '@testing-library/react';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { drawnOverpasses } from '../../utils/drawnOverpass';
import type { OverpassRow } from '../../utils/overpassHelpers';
import { OpenEnds } from '../OpenEnds';

const canvas = vi.hoisted(() => ({ style: null as HTMLElement | null }));
vi.mock('@react-three/fiber', () => ({ useThree: () => ({ gl: { domElement: canvas.style, getPixelRatio: () => 2 } }) }));
const shown = vi.hoisted(() => ({ last: null as { geometry: unknown; material: unknown } | null }));
vi.mock('react/jsx-dev-runtime', async (original) => {
  const jsx = await original<typeof import('react/jsx-dev-runtime')>();
  // What is handed to the 3D scene, which the page can't draw here.
  return { ...jsx, jsxDEV: (...of: Parameters<typeof jsx.jsxDEV>) => { if (of[0] === 'points') shown.last = of[1] as typeof shown.last; return jsx.jsxDEV(...of); } };
});

const settings = { height: 8, width: 9, ramp: 0, kind: 'HIGHWAY' as const }, line = (from: number, to: number) => [{ x: from, z: 0 }, { x: to, z: 0 }];
const there = { ...drawnOverpasses([line(-200, 0)], settings, { roads: [], overpasses: [] }).rows[0], id: 7 } as OverpassRow;
const dots = () => Array.from((shown.last!.geometry as THREE.BufferGeometry).getAttribute('position').array);

describe('OpenEnds', () => {
  it('is a dot up at each end a highway can go on from, and at the ends of the longer one while that is drawn', () => {
    canvas.style = document.createElement('canvas');
    canvas.style.style.setProperty('--cyan', '#ff0000');
    document.body.appendChild(canvas.style);
    const { rerender, container } = render(<OpenEnds overpasses={[there]} drawn={null} roads={[]} />);
    expect(dots()).toEqual([-200, 8.5, 0, 0, 8.5, 0]);
    const { uniforms } = shown.last!.material as THREE.ShaderMaterial;
    expect([uniforms.color.value.getHexString(), uniforms.size.value]).toEqual(['ff0000', 32]);
    rerender(<OpenEnds overpasses={[there]} drawn={drawnOverpasses([line(0, 150)], settings, { roads: [], overpasses: [there] })} roads={[]} />);
    expect(dots()).toEqual([-200, 8.5, 0, 150, 8.5, 0]);
    // The ends of streets with ramps, on the ground, also where only streets can go on.
    rerender(<OpenEnds overpasses={[there]} drawn={null} roads={[]} streets={[{ x: 5, z: 90 }]} />);
    expect(dots()).toEqual([-200, 8.5, 0, 0, 8.5, 0, 5, .5, 90]);
    rerender(<OpenEnds overpasses={[there]} drawn={null} roads={[]} highways={false} streets={[{ x: 5, z: 90 }]} />);
    expect(dots()).toEqual([5, .5, 90]);
    rerender(<OpenEnds overpasses={[]} drawn={null} roads={[]} />);
    expect(container.querySelector('points')).toBeNull();
  });
});
