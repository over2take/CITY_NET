import { describe, it, expect, vi, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import type * as THREE from 'three';
import { LogoScene } from '../LogoScene';
import { logoSwing } from '../../utils/logoSwing';

// No WebGL here, so the renderer only keeps what it was last asked to draw.
const drawn = vi.hoisted(() => ({ scene: null as THREE.Scene | null }));
vi.mock('three', async (load) => ({
  ...(await load<typeof THREE>()),
  WebGLRenderer: class {
    domElement = document.createElement('canvas');
    setSize() {}
    setPixelRatio() {}
    setClearColor() {}
    dispose() {}
    render(scene: THREE.Scene) { drawn.scene = scene; }
  },
}));

afterEach(() => vi.restoreAllMocks());

describe('LogoScene', () => {
  it('rocks to one side and to the other, and is never turned round to its back', () => {
    let now = 0;
    let next: FrameRequestCallback = () => {};
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((f) => { next = f; return 1; });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    render(<LogoScene />);
    const ways: number[] = [];
    for (now = 0; now <= 30_000; now += 500) {
      next(now);
      const badge = drawn.scene!.children.find((o) => o.type === 'Group')!;
      expect(badge.rotation.y).toBeCloseTo(logoSwing(now / 1000));
      ways.push(badge.rotation.y);
    }
    expect(Math.max(...ways)).toBeGreaterThan(0.4);
    expect(Math.min(...ways)).toBeLessThan(-0.4);
    expect(Math.max(...ways.map(Math.abs))).toBeLessThan(Math.PI / 4);
  });
});
