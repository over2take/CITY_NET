import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import * as THREE from 'three';
import { makeView, type View } from '../../test/cameraView';
import { fiber } from '../../test/fakeFiber';
import type { DirectorState } from '../../types';

/** The stream's camera beside the GM's, both on the real controls (the user, 2026-12-24: "making sure we are 1:1 the GM cam"). */

vi.mock('@react-three/fiber', () => import('../../test/fakeFiber'));

import { AdminBattleMapBroadcaster, AdminCameraBroadcaster, SpectatorBattleMapRig, SpectatorCameraRig } from '../Streamer';

/** A socket from the GM's window to the feed's. */
const wire = () => {
  const on = new Map<string, Set<(m: unknown) => void>>();
  const sent: { event: string; at: number }[] = [];
  return {
    sent,
    on: (e: string, f: (m: unknown) => void) => { on.set(e, (on.get(e) ?? new Set()).add(f)); },
    off: (e: string, f: (m: unknown) => void) => { on.get(e)?.delete(f); },
    emit: (event: string, m: unknown) => { sent.push({ event, at: performance.now() }); const over = JSON.parse(JSON.stringify(m)); on.get(event)?.forEach((f) => f(over)); },
  };
};
type Wire = ReturnType<typeof wire>;

let gm: View, feed: View, socket: Wire;
const run = (seconds: number, each?: () => void) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) { vi.advanceTimersByTime(1000 / 60); gm.run(1 / 60); feed.run(1 / 60); each?.(); }
};
const director = (more: Partial<DirectorState> = {}) => ({ cameraMode: 'mirror', letterbox: false, target: null, ...more }) as DirectorState;

beforeEach(() => { vi.useFakeTimers({ toFake: ['performance'] }); socket = wire(); });
afterEach(() => { cleanup(); vi.useRealTimers(); document.body.innerHTML = ''; });

describe('the city', () => {
  const start = (window: { width: number; height: number }, state = director()) => {
    gm = makeView();
    feed = makeView(window);
    fiber.current = gm;
    render(<AdminCameraBroadcaster socket={socket} enabled />);
    fiber.current = feed;
    return render(<SpectatorCameraRig socket={socket} controlsRef={{ current: feed.controls }} directorState={state} />);
  };
  const places = [[0, 0, 0], [60, 0, -40], [-90, 12, 30], [20, 40, 80]];

  it('is where the GM has it, pixel for pixel, after they clicked and turned', () => {
    start({ width: 1600, height: 900 });
    gm.controls.setOrbitPoint(-150, 0, 60);
    gm.controls.rotate(0.7, -0.25, true);
    run(3);
    // Their camera stands off to the side of what it turns around, which the feed was never told.
    expect(gm.controls.getFocalOffset(new THREE.Vector3()).length()).toBeGreaterThan(30);
    expect(feed.camera.position.distanceTo(gm.camera.position)).toBeLessThan(0.05);
    for (const p of places) {
      const [a, b] = [gm.seen(p), feed.seen(p)];
      expect(Math.hypot(a[0] - b[0], a[1] - b[1]), String(p)).toBeLessThan(1);
    }
  });

  it('shows all they see in a window of another shape', () => {
    start({ width: 1000, height: 1000 });
    run(2);
    for (const [x, y] of [[0, 0], [1600, 0], [0, 900], [1600, 900]]) {
      const ray = new THREE.Vector3((x / 1600) * 2 - 1, 1 - (y / 900) * 2, 0.5).unproject(gm.camera);
      const [sx, sy] = feed.seen(ray);
      expect([Math.abs(sx) < 501, Math.abs(sy) < 501]).toEqual([true, true]);
      // As wide as the window: nothing smaller than it need be.
      expect(Math.abs(sx)).toBeGreaterThan(499);
    }
  });

  it('keeps up: a tenth of a second or two behind while they move', () => {
    start({ width: 1600, height: 900 });
    run(1);
    let behind = 0;
    const speed = 100;
    for (let i = 0; i < 90; i++) { gm.controls.truck(speed / 60, 0, false); run(1 / 60); if (i > 60) behind = Math.max(behind, gm.camera.position.distanceTo(feed.camera.position) / speed); }
    expect(behind).toBeLessThan(0.2);
  });

  it('turns the short way when they turn past the back of the map', () => {
    start({ width: 1600, height: 900 });
    gm.controls.setLookAt(...at(177), 0, 0, 0, false);
    run(2);
    let turned = 0, was = angle(feed);
    gm.controls.setLookAt(...at(183), 0, 0, 0, false);
    run(2, () => { const now = angle(feed); turned += Math.abs(Math.atan2(Math.sin(now - was), Math.cos(now - was))); was = now; });
    expect(THREE.MathUtils.radToDeg(turned)).toBeLessThan(8);
    expect(feed.camera.position.distanceTo(gm.camera.position)).toBeLessThan(0.1);
  });

  it('is told of a move at once, some 30 times a second at most, and once a second when nothing moves', () => {
    start({ width: 1600, height: 900 });
    run(5);
    expect(socket.sent.length).toBeGreaterThanOrEqual(5);
    expect(socket.sent.length).toBeLessThanOrEqual(6);
    const before = socket.sent.length;
    for (let i = 0; i < 60; i++) { gm.controls.truck(1, 0, false); run(1 / 60); }
    expect(socket.sent.length - before).toBeGreaterThanOrEqual(20);
    expect(socket.sent.length - before).toBeLessThanOrEqual(31);
  });

  it('stays where it is when the GM locks it, and goes where they send it, with its own lens', () => {
    const { rerender } = start({ width: 1000, height: 1000 });
    run(1);
    expect((feed.camera as THREE.PerspectiveCamera).fov).toBeGreaterThan(60);
    const show = (state: DirectorState) => { fiber.current = feed; rerender(<SpectatorCameraRig socket={socket} controlsRef={{ current: feed.controls }} directorState={state} />); };
    show(director({ cameraMode: 'locked' }));
    const held = feed.camera.position.clone(), lens = (feed.camera as THREE.PerspectiveCamera).fov;
    gm.controls.truck(200, 0, false);
    run(1);
    expect(feed.camera.position.distanceTo(held)).toBeLessThan(0.01);
    expect((feed.camera as THREE.PerspectiveCamera).fov).toBe(lens);
    show(director({ cameraMode: 'director', target: { pos: [40, 30, 60], lookAt: [10, 0, 5] } as DirectorState['target'] }));
    run(3);
    expect(feed.camera.position.distanceTo(new THREE.Vector3(40, 30, 60))).toBeLessThan(0.1);
    expect((feed.camera as THREE.PerspectiveCamera).fov).toBeCloseTo(50, 6);
  });

  const at = (degrees: number): [number, number, number] => { const a = THREE.MathUtils.degToRad(degrees); return [250 * Math.sin(a), 200, 250 * Math.cos(a)]; };
  const angle = (v: View) => Math.atan2(v.camera.position.x, v.camera.position.z);
});

describe('a battle map', () => {
  const start = (window: { width: number; height: number }, mode = 'mirror') => {
    gm = makeView({ flat: true });
    feed = makeView({ flat: true, ...window });
    fiber.current = gm;
    render(<AdminBattleMapBroadcaster socket={socket} enabled />);
    fiber.current = feed;
    render(<SpectatorBattleMapRig socket={socket} cameraMode={mode} letterbox={false} />);
    gm.controls.moveTo(35, 0, -20, true);
    gm.controls.zoomTo(6, true);
    run(3);
  };

  it('is seen as the GM sees it, in a window of any size', () => {
    start({ width: 800, height: 450 });
    for (const p of [[35, 0, -20], [80, 0, 10], [0, 0, -60]]) {
      const [a, b] = [gm.seen(p), feed.seen(p)];
      // Half the window, everything at half the size: until 2026-12-24 it showed a quarter of the map they saw.
      expect(Math.hypot(a[0] / 2 - b[0], a[1] / 2 - b[1]), String(p)).toBeLessThan(0.5);
    }
  });

  it('is left alone when the GM locks the feed', () => {
    start({ width: 800, height: 450 }, 'locked');
    expect([feed.camera.position.x, feed.camera.position.z, feed.camera.zoom].map((n) => n.toFixed(3).replace('-0.000', '0.000'))).toEqual(['0.000', '0.000', '2.000']);
  });
});
