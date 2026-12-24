import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import * as THREE from 'three';

const canvas = vi.hoisted(() => ({ addEventListener: vi.fn(), removeEventListener: vi.fn() }));

vi.mock('@react-three/fiber', () => ({
  useFrame: vi.fn(),
  useThree: () => ({
    camera: { position: new THREE.Vector3(0, 100, 0), lookAt: vi.fn(), fov: 60 },
    controls: {
      enabled: true,
      setOrbitPoint: vi.fn(),
      getTarget: vi.fn((v: THREE.Vector3) => v),
      target: new THREE.Vector3(),
      update: vi.fn(),
    },
    raycaster: { setFromCamera: vi.fn(), intersectObjects: vi.fn(() => []) },
    pointer: new THREE.Vector2(),
    scene: { children: [] },
    size: { width: 800, height: 600 },
    gl: { domElement: canvas },
  }),
}));

vi.mock('three', async () => {
  const actual = await vi.importActual('three') as any;
  return { ...actual };
});

import { GlobalCameraCapture, CursorPivotControls, CameraController } from '../Camera';

beforeEach(() => vi.clearAllMocks());

// ─── GlobalCameraCapture ──────────────────────────────────────────────────────

describe('GlobalCameraCapture', () => {
  it('renders null (no DOM output)', () => {
    const { container } = render(<GlobalCameraCapture />);
    expect(container.firstChild).toBeNull();
  });

  it('assigns globalCamera on mount', () => {
    delete (window as any).globalCamera;
    render(<GlobalCameraCapture />);
    expect((window as any).globalCamera).toBeDefined();
  });
});

// ─── CursorPivotControls ─────────────────────────────────────────────────────

describe('CursorPivotControls', () => {
  it('renders null (no DOM output)', () => {
    const { container } = render(<CursorPivotControls />);
    expect(container.firstChild).toBeNull();
  });

  it('listens for a press on the map alone, and stops when it goes (its moves: CameraMoves.test.tsx)', () => {
    const addSpy = vi.spyOn(window, 'addEventListener');
    const removeSpy = vi.spyOn(window, 'removeEventListener');
    const { unmount } = render(<CursorPivotControls />);
    expect(canvas.addEventListener).toHaveBeenCalledWith('pointerdown', expect.any(Function));
    expect(addSpy).not.toHaveBeenCalledWith('pointerdown', expect.any(Function));
    unmount();
    // Every listener it put on, it takes off.
    for (const [on, off] of [[canvas.addEventListener, canvas.removeEventListener], [addSpy, removeSpy]]) {
      const names = (calls: unknown[][]) => calls.map((c) => String(c[0])).filter((n) => /pointer|wheel|blur/.test(n)).sort();
      expect(names(off.mock.calls as unknown[][])).toEqual(names(on.mock.calls as unknown[][]));
    }
    addSpy.mockRestore();
    removeSpy.mockRestore();
  });
});

// ─── CameraController ────────────────────────────────────────────────────────

describe('CameraController', () => {
  it('renders null when target is null', () => {
    const { container } = render(<CameraController target={null} onComplete={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders null when target is provided', () => {
    const { container } = render(
      <CameraController target={{ pos: [10, 0, 20], size: 5 }} onComplete={vi.fn()} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('does not call onComplete on initial mount without frame tick', () => {
    const onComplete = vi.fn();
    render(<CameraController target={{ pos: [0, 0, 0], size: 10 }} onComplete={onComplete} />);
    expect(onComplete).not.toHaveBeenCalled();
  });
});
