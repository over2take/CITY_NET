import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const setLookAt = vi.hoisted(() => vi.fn());
const canvas = vi.hoisted(() => ({ addEventListener: vi.fn(), removeEventListener: vi.fn() }));

vi.mock('@react-three/fiber', () => ({
  useFrame: vi.fn(),
  useThree: () => ({
    camera: { position: new THREE.Vector3(0, 100, 0), quaternion: new THREE.Quaternion(), lookAt: vi.fn(), fov: 60 },
    controls: {
      enabled: true,
      setLookAt,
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
  it.each([true, false])('frames a city site overhead only when requested (%s)', overhead => {
    render(<CameraController target={{ pos: [10, 0, 20], size: 24, overhead }} onComplete={vi.fn()} />);
    const tick = vi.mocked(useFrame).mock.calls.at(-1)![0];
    for (const elapsedTime of [0, 2]) tick({ clock: { elapsedTime } } as Parameters<typeof tick>[0], 0);
    const [x, y, z, ...target] = setLookAt.mock.calls.at(-1)!;
    expect(target).toEqual([10, 0, 20, false]);
    expect(y).toBeGreaterThan(0);
    expect(Math.hypot(x - 10, z - 20) < 0.1).toBe(overhead);
  });

  it('goes right where it is told to look from (SIGN_ART, 2026-12-26)', () => {
    render(<CameraController target={{ pos: [10, 5, 20], size: 1, from: [12, 3, 40] }} onComplete={vi.fn()} />);
    const tick = vi.mocked(useFrame).mock.calls.at(-1)![0];
    for (const elapsedTime of [0, 2]) tick({ clock: { elapsedTime } } as Parameters<typeof tick>[0], 0);
    expect(setLookAt.mock.calls.at(-1)!.slice(0, 6).map((v: number) => Math.round(v * 1000) / 1000)).toEqual([12, 3, 40, 10, 5, 20]);
  });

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
