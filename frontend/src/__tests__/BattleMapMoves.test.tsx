import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';
import * as THREE from 'three';
import { makeView, type View } from '../test/cameraView';
import { fiber } from '../test/fakeFiber';

/** Moving around a battle map, on the real controls (the user, 2026-12-24: "What happens when on a battle map"). */

const picture = vi.hoisted(() => ({ width: 400, height: 200 }));
vi.mock('@react-three/fiber', async () => ({ ...(await import('../test/fakeFiber')), useLoader: () => ({ image: picture }) }));
const given = vi.hoisted(() => ({ props: {} as Record<string, unknown> }));
vi.mock('@react-three/drei', async (actual) => ({
  ...(await actual<object>()),
  OrthographicCamera: () => null,
  CameraControls: (props: Record<string, unknown>) => { given.props = props; return null; },
}));
vi.mock('../streamerMode', () => ({ IS_SPECTATOR: false }));

import { BattleMapScene } from '../BattleMapScene';

let view: View;
afterEach(() => { cleanup(); document.body.innerHTML = ''; picture.width = 400; });
const enter = (props: object = {}) => {
  view = fiber.current = makeView({ flat: true });
  return render(<BattleMapScene mapUrl="/uploads/battle_maps/a.png" {...props} />);
};
/** How much of the window the map takes, across and down. */
const taken = () => { const [x, y] = view.seen([200 * picture.width / picture.height / 2, 0, 100]); return [x / 800, y / 450]; };
const mouse = (type: string, x: number, y: number, on: Element | Document = view.canvas, buttons = 1) =>
  fireEvent(on, new PointerEvent(type, { clientX: x, clientY: y, button: 0, buttons, pointerType: 'mouse', bubbles: true, cancelable: true }));

describe('a battle map', () => {
  it.each([400, 100, 1600])('is entered with all of it in view (a picture %s wide)', (width) => {
    picture.width = width;
    enter();
    view.run(1 / 60);
    expect(Math.max(...taken())).toBeCloseTo(0.92, 2);
    expect(Math.hypot(...view.seen([0, 0, 0]))).toBeLessThan(0.5);
  });

  it('is dragged with the mouse on it, and scrolled toward it', () => {
    enter();
    view.run(0.1);
    const ground = view.under(500, 600);
    mouse('pointerdown', 500, 600);
    for (let i = 1; i <= 10; i++) { mouse('pointermove', 500 + i * 20, 600 - i * 15, document); view.run(1 / 60); }
    mouse('pointerup', 700, 450, document, 0);
    view.run(1);
    const [right, down] = view.seen(ground);
    expect(Math.hypot(right + 100, down)).toBeLessThan(0.5);
    const zoom = view.camera.zoom;
    for (let i = 0; i < 6; i++) { fireEvent(view.canvas, new WheelEvent('wheel', { clientX: 700, clientY: 450, deltaY: -100, bubbles: true, cancelable: true })); view.run(0.04); }
    view.run(1);
    expect(view.camera.zoom).toBeGreaterThan(zoom * 1.5);
    const [x, y] = view.seen(ground);
    expect(Math.hypot(x + 100, y)).toBeLessThan(1.5);
  });

  it('keeps the view on a change of floor, and shows it all again when asked', () => {
    const done = vi.fn();
    const { rerender } = enter({ onWholeMap: done });
    view.run(0.1);
    view.controls.moveTo(50, 0, 30, false);
    view.controls.zoomTo(9, false);
    picture.width = 300;
    rerender(<BattleMapScene mapUrl="/uploads/battle_maps/b.png" onWholeMap={done} />);
    view.run(1);
    expect([view.camera.position.x, view.camera.position.z, view.camera.zoom].map((n) => +n.toFixed(4))).toEqual([50, 30, 9]);
    expect(done).not.toHaveBeenCalled();
    rerender(<BattleMapScene mapUrl="/uploads/battle_maps/b.png" onWholeMap={done} wholeMap={{ pos: [0, 0, 0], size: 80 }} />);
    view.run(2);
    expect(done).toHaveBeenCalledTimes(1);
    expect(Math.max(...taken())).toBeCloseTo(0.92, 2);
  });

  it('is moved with the keys, and held still while measuring', () => {
    enter();
    view.run(0.1);
    const from = view.camera.position.clone();
    fireEvent.keyDown(window, { code: 'KeyD' });
    view.run(0.5);
    fireEvent.keyUp(window, { code: 'KeyD' });
    view.run(1);
    expect(view.camera.position.clone().sub(from).x).toBeGreaterThan(30);
    expect(given.props.enabled).toBe(true);
    cleanup();
    enter({ measureMode: true });
    expect(given.props.enabled).toBe(false);
  });

  it('is not turned', () => {
    enter();
    view.run(0.1);
    const was = view.camera.quaternion.clone();
    fireEvent(view.canvas, new PointerEvent('pointerdown', { clientX: 500, clientY: 600, button: 2, buttons: 2, pointerType: 'mouse', bubbles: true }));
    for (let i = 1; i <= 10; i++) { fireEvent(document, new PointerEvent('pointermove', { clientX: 500 + i * 20, clientY: 600, buttons: 2, pointerType: 'mouse', bubbles: true })); view.run(1 / 60); }
    expect(view.camera.quaternion.angleTo(was)).toBeLessThan(1e-6);
    expect(view.camera.position.distanceTo(new THREE.Vector3(0, view.camera.position.y, 0))).toBeLessThan(1e-6);
  });
});
