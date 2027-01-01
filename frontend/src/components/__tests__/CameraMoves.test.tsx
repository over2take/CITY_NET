import type React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, cleanup, fireEvent } from '@testing-library/react';
import * as THREE from 'three';
import { makeView as makeOne, type View } from '../../test/cameraView';
import { fiber } from '../../test/fakeFiber';

/** The city's camera on the real controls, frame by frame (the user, 2026-12-24: "There is a bug somewhere in that camera"). */

vi.mock('@react-three/fiber', () => import('../../test/fakeFiber'));

import { RenderDistanceLimit } from '../RenderDistance';
import type { TokenPath } from '../../utils/tokenMoves';
import { AboveGround, CameraController, CameraOnFoot, CursorPivotControls, KeepView, KeyboardPan, type KeptView } from '../Camera';

let view: View;
const makeView = (...of: Parameters<typeof makeOne>) => (fiber.current = makeOne(...of));

afterEach(() => { cleanup(); document.body.innerHTML = ''; });

const press = (type: string, x: number, y: number, init: object = {}, on: Element | Window = view.canvas) =>
  fireEvent(on, new PointerEvent(type, { clientX: x, clientY: y, button: 0, buttons: 1, pointerType: 'mouse', bubbles: true, cancelable: true, ...init }));
const off = ([x, y]: number[]) => Math.hypot(x, y);

describe('a nearer RENDER DISTANCE', () => {
  const limit = (zoomOut: number) => <RenderDistanceLimit reach={{ see: 700, zoomOut, grid: 700 }} background="#000000" />;

  it('brings a camera farther out back to where the map still shows, still looking at the same place', () => {
    view = makeView();
    view.controls.setLookAt(100, 900, 900, 100, 0, 0, false);
    view.run(0.1);
    render(limit(400));
    view.run(3);
    expect(view.controls.distance).toBeCloseTo(400, 0);
    expect(off(view.seen([100, 0, 0]))).toBeLessThan(1);
  });

  it('leaves one near enough where it is', () => {
    view = makeView();
    view.run(0.1);
    const from = view.camera.position.clone();
    render(limit(400));
    view.run(1);
    expect(view.camera.position.distanceTo(from)).toBeLessThan(0.001);
  });

  it('turns around what is clicked only within how far the zoom goes, or the camera would jump', () => {
    view = makeView();
    view.controls.setLookAt(0, 30, 300, 0, 30, 0, false);
    view.controls.maxDistance = 400;
    view.run(0.1);
    render(<CursorPivotControls />);
    const turnsAround = (y: number) => { press('pointerdown', 800, y, { button: 2, buttons: 2 }); return view.controls.distance; };
    // The ground there is some 1100 away, then 60.
    expect(view.camera.position.distanceTo(view.under(800, 475))).toBeGreaterThan(400);
    expect(turnsAround(475)).toBeCloseTo(300, 3);
    expect(turnsAround(890)).toBeCloseTo(view.camera.position.distanceTo(view.under(800, 890)), 3);
  });
});

describe('ZOOM TO and RETURN_TO_ORIGIN', () => {
  const fly = (target: { pos: [number, number, number]; size: number }) => {
    const done = vi.fn();
    render(<CameraController target={target} onComplete={done} />);
    view.run(2.2);
    expect(done).toHaveBeenCalledTimes(1);
  };

  it.each([['the middle of the map', [0, 0, 0], 80], ['a building', [60, 5, -40], 10]] as const)('end on %s, after the map was clicked and turned', (_, pos, size) => {
    view = makeView();
    render(<CursorPivotControls />);
    press('pointerdown', 150, 300, { button: 2, buttons: 2 });
    view.controls.rotate(0.6, -0.2, true);
    view.run(1);
    // The camera now stands off to the side of what it turns around, which is what threw the zoom off.
    expect(view.controls.getFocalOffset(new THREE.Vector3()).length()).toBeGreaterThan(50);
    fly({ pos: [...pos], size });
    expect(off(view.seen([...pos]))).toBeLessThan(1);
    view.run(1);
    expect(off(view.seen([...pos]))).toBeLessThan(1);
  });

  it('set off from where the camera is, without a jump', () => {
    view = makeView();
    render(<CursorPivotControls />);
    press('pointerdown', 1300, 700, { button: 2, buttons: 2 });
    view.run(0.1);
    const from = view.camera.position.clone(), at = view.seen([20, 0, 20]);
    render(<CameraController target={{ pos: [60, 5, -40], size: 10 }} onComplete={vi.fn()} />);
    view.run(1 / 60);
    expect(view.camera.position.distanceTo(from)).toBeLessThan(0.5);
    const now = view.seen([20, 0, 20]);
    expect(Math.hypot(now[0] - at[0], now[1] - at[1])).toBeLessThan(2);
  });
});

describe('the mouse', () => {
  const start = (onTakeOver = vi.fn()) => { view = makeView(); render(<><CursorPivotControls onTakeOver={onTakeOver} /><AboveGround /></>); return onTakeOver; };

  it('is the map\'s only on the map: a press on a button in front of it changes nothing', () => {
    const took = start();
    const button = document.createElement('button');
    document.body.append(button);
    press('pointerdown', 150, 300, {}, button);
    fireEvent.wheel(button, { clientX: 150, clientY: 300, deltaY: 100 });
    view.run(0.2);
    expect(view.controls.getFocalOffset(new THREE.Vector3()).length()).toBe(0);
    expect(view.controls.getTarget(new THREE.Vector3()).toArray()).toEqual([0, 0, 0]);
    expect(took).not.toHaveBeenCalled();
  });

  it('drags the map with it: the ground stays under it, the camera at its height', () => {
    start();
    const ground = view.under(500, 600), height = view.camera.position.y;
    press('pointerdown', 500, 600);
    for (let i = 1; i <= 20; i++) { press('pointermove', 500 + i * 10, 600 - i * 12, {}, window); view.run(1 / 60); }
    const [x, y] = view.seen(ground);
    expect([Math.round(x + 800), Math.round(y + 450)]).toEqual([700, 360]);
    expect(view.camera.position.y).toBeCloseTo(height, 6);
  });

  it('lets the map glide on a little when let go in motion, and not when it was held still', () => {
    const throwIt = (rest: number) => {
      start();
      press('pointerdown', 800, 450);
      for (let i = 1; i <= 10; i++) { press('pointermove', 800 + i * 10, 450, {}, window); view.run(1 / 60); }
      view.run(rest);
      const at = view.camera.position.clone();
      press('pointerup', 900, 450, { buttons: 0 }, window);
      view.run(2);
      const far = view.camera.position.distanceTo(at);
      cleanup();
      return far;
    };
    expect(throwIt(0)).toBeGreaterThan(5);
    expect(throwIt(0)).toBeLessThan(60);
    expect(throwIt(0.5)).toBeLessThan(0.1);
  });

  it('stops dragging when the button was let go outside the window, or a token takes it', () => {
    start();
    press('pointerdown', 800, 450);
    press('pointermove', 900, 450, { buttons: 0 }, window);
    view.run(0.5);
    expect(view.camera.position.x).toBeCloseTo(0, 6);
    press('pointerdown', 800, 450);
    view.controls.enabled = false;
    press('pointermove', 1200, 450, {}, window);
    view.run(0.2);
    view.controls.enabled = true;
    press('pointermove', 1300, 450, {}, window);
    view.run(0.5);
    expect(view.camera.position.x).toBeCloseTo(0, 6);
  });

  it('does nothing while the map is not to be moved (measuring, drawing)', () => {
    const took = start();
    view.controls.enabled = false;
    press('pointerdown', 150, 300);
    fireEvent.wheel(view.canvas, { clientX: 150, clientY: 300, deltaY: 100 });
    view.run(0.1);
    expect([took.mock.calls.length, view.controls.getFocalOffset(new THREE.Vector3()).length()]).toEqual([0, 0]);
  });

  const wheel = (deltaY: number, times: number, x = 1200, y = 600, more: object = {}) => {
    for (let i = 0; i < times; i++) { fireEvent(view.canvas, new WheelEvent('wheel', { clientX: x, clientY: y, deltaY, bubbles: true, cancelable: true, ...more })); view.run(0.04); }
    view.run(1.5);
  };

  it('zooms toward what is under it, whatever was clicked before', () => {
    start();
    // Something close by was clicked last: the wheel went by the way to that, and crept.
    view.controls.setOrbitPoint(0, 185, 231);
    const ground = view.under(1200, 600), far = view.camera.position.distanceTo(ground), was = view.seen(ground);
    wheel(-100, 10);
    const now = view.seen(ground);
    expect(Math.hypot(now[0] - was[0], now[1] - was[1])).toBeLessThan(2);
    expect(view.camera.position.distanceTo(ground) / far).toBeLessThan(0.35);
  });

  it('zooms the same way with the middle button held, down for closer', () => {
    start();
    view.controls.setOrbitPoint(0, 185, 231);
    view.run(0.1);
    const ground = view.under(1200, 500), far = view.camera.position.distanceTo(ground), was = view.seen(ground);
    press('pointerdown', 1200, 500, { button: 1, buttons: 4 });
    press('pointermove', 1200, 540, { button: -1, buttons: 4 }, document as unknown as Window);
    press('pointerup', 1200, 540, { button: 1, buttons: 0 }, document as unknown as Window);
    view.run(1.5);
    const now = view.seen(ground);
    expect(Math.hypot(now[0] - was[0], now[1] - was[1])).toBeLessThan(2);
    const closer = view.camera.position.distanceTo(ground) / far;
    expect(closer).toBeLessThan(0.9);
    expect(closer).toBeGreaterThan(0.5);
  });

  it('turns around the building under it, not rain in front of it nor a shape that isn\'t drawn', () => {
    start();
    const box = (hidden: boolean, at: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(30, 30, 30)); m.position.lerpVectors(view.camera.position, new THREE.Vector3(), at); m.visible = !hidden; return m; };
    const rain = new THREE.Points(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 160, 200)]));
    view.scene.add(rain, box(true, 0.4), box(false, 0.7));
    view.scene.updateMatrixWorld(true);
    press('pointerdown', 800, 450, { button: 2, buttons: 2 });
    const pivot = view.controls.getTarget(new THREE.Vector3());
    expect(pivot.distanceTo(new THREE.Vector3(0, 60, 75))).toBeLessThan(25);
  });

  it('never scrolls into the ground, nor out to where the map is gone', () => {
    start();
    wheel(-100, 120);
    expect(view.camera.position.y).toBeGreaterThanOrEqual(2 - 1e-6);
    expect(view.camera.position.y).toBeLessThan(4);
    wheel(100, 200);
    expect(view.camera.position.length()).toBeLessThan(2600);
  });

  it('a pinch on a trackpad comes nearer too, and the lens is left alone', () => {
    start();
    const height = view.camera.position.y;
    wheel(-8, 10, 800, 450, { ctrlKey: true });
    expect(view.camera.position.y).toBeLessThan(height * 0.7);
    expect(view.camera.zoom).toBe(1);
  });

  it('takes the camera from a zoom under way', () => {
    const took = start();
    press('pointerdown', 800, 450);
    fireEvent.wheel(view.canvas, { clientX: 800, clientY: 450, deltaY: 100 });
    expect(took).toHaveBeenCalledTimes(2);
  });
});

describe('the ground', () => {
  it('is never gone through, however low the map is turned', () => {
    view = makeView();
    render(<><CursorPivotControls /><AboveGround /></>);
    press('pointerdown', 800, 150, { button: 2, buttons: 2 });
    for (let i = 0; i < 40; i++) { view.controls.rotate(0, 0.05, true); view.run(0.05); expect(view.camera.position.y).toBeGreaterThanOrEqual(2 - 1e-6); }
  });
});

describe('the keys', () => {
  const hold = (code: string, seconds: number, rate = 60) => {
    const took = vi.fn();
    render(<KeyboardPan active onTakeOver={took} />);
    const from = view.camera.position.clone();
    fireEvent.keyDown(window, { code });
    fireEvent.keyDown(window, { code });
    view.run(seconds, rate);
    fireEvent.keyUp(window, { code });
    view.run(2, rate);
    expect(took).toHaveBeenCalledTimes(1);
    cleanup();
    return view.camera.position.clone().sub(from);
  };

  it('go across the ground: W and the up arrow the same way, at the same height', () => {
    view = makeView();
    const w = hold('KeyW', 1);
    view = makeView();
    const up = hold('ArrowUp', 1);
    expect(w.distanceTo(up)).toBeLessThan(1e-6);
    expect([Math.abs(w.x) < 1e-6, Math.abs(w.y) < 1e-6, w.z < -90]).toEqual([true, true, true]);
    view = makeView();
    expect(hold('KeyD', 1).x).toBeGreaterThan(90);
  });

  it('as far in a second on a fast screen as on a slow one', () => {
    const far = [30, 60, 144].map((rate) => { view = makeView(); return hold('KeyD', 1, rate).x; });
    for (const x of far) expect(x).toBeCloseTo(far[0], 0);
  });

  it('leave the browser its own: Ctrl+S, Ctrl+D', () => {
    view = makeView();
    render(<KeyboardPan active />);
    fireEvent.keyDown(window, { code: 'KeyS', ctrlKey: true });
    view.run(0.5);
    expect(view.camera.position.distanceTo(new THREE.Vector3(0, 200, 250))).toBeLessThan(1e-6);
  });

  it('stop when the window is left with one held down', () => {
    view = makeView();
    render(<KeyboardPan active />);
    fireEvent.keyDown(window, { code: 'KeyD' });
    view.run(0.2);
    fireEvent.blur(window);
    view.run(3);
    const at = view.camera.position.x;
    view.run(1);
    expect(view.camera.position.x).toBeCloseTo(at, 6);
  });

  it('move a battle map too, by what is seen of it', () => {
    view = makeView({ flat: true });
    const right = hold('KeyD', 1);
    expect(right.x).toBeGreaterThan(200);
    expect(right.x).toBeLessThan(250);
    view = makeView({ flat: true });
    const up = hold('KeyW', 1);
    expect([Math.abs(up.x) < 1e-6, Math.abs(up.y) < 1e-6, up.z < -200]).toEqual([true, true, true]);
  });
});

describe('back from a battle map', () => {
  it('the city is seen from where it was left', () => {
    const kept: { current: KeptView } = { current: null };
    view = makeView();
    const city = render(<><CursorPivotControls /><KeepView keptRef={kept} /></>);
    press('pointerdown', 300, 700, { button: 2, buttons: 2 });
    view.controls.rotate(0.8, -0.3, true);
    view.run(1);
    const from = view.camera.position.clone(), seen = view.seen([30, 0, -20]);
    city.unmount();
    // A battle map, which has a camera of its own, and then the city's made anew.
    view = makeView({ flat: true, name: '' });
    const battle = render(<KeepView keptRef={kept} />);
    view.run(0.2);
    battle.unmount();
    view = makeView();
    render(<KeepView keptRef={kept} />);
    view.run(0.2);
    expect(view.camera.position.distanceTo(from)).toBeLessThan(1e-3);
    const now = view.seen([30, 0, -20]);
    expect(Math.hypot(now[0] - seen[0], now[1] - seen[1])).toBeLessThan(0.1);
  });

  it('and a first look at it is from the start, whatever camera the canvas had before', () => {
    const kept: { current: KeptView } = { current: null };
    view = makeView({ name: '' });
    view.controls.setLookAt(0, 0, 5, 0, 0, 0, false);
    const before = render(<KeepView keptRef={kept} />);
    view.run(0.1);
    before.unmount();
    expect(kept.current).toBeNull();
    view = makeView();
    render(<KeepView keptRef={kept} />);
    view.run(0.1);
    expect(view.camera.position.distanceTo(new THREE.Vector3(0, 200, 250))).toBeLessThan(1e-6);
  });
});

describe('at eye level', () => {
  const end = vi.fn();
  const walk = (over: Partial<React.ComponentProps<typeof CameraOnFoot>> = {}) =>
    <><CameraOnFoot from={{ x: 40, z: 10 }} onEnd={end} blocks={[]} decks={null} water={[]} {...over} /></>;
  const place = () => view.camera.position.toArray().map((n) => Math.round(n * 100) / 100);
  const ahead = () => view.camera.getWorldDirection(new THREE.Vector3());

  it('starts where they stand, level, looking the way the map was', () => {
    view = makeView();
    view.controls.setLookAt(100, 200, 0, 0, 0, 0, false);
    view.run(0.1);
    render(walk());
    view.run(0.2);
    expect(place()).toEqual([40, 1, 10]);
    expect(ahead().distanceTo(new THREE.Vector3(-1, 0, 0))).toBeLessThan(1e-6);
  });

  it('on the road above them, when they stand on one', () => {
    view = makeView();
    render(walk({ decks: [{ x: 40, y: 8, z: 10, ux: 1, uz: 0, grade: 0, back: 9, ahead: 9, half: 5 }] }));
    view.run(0.2);
    expect(place()).toEqual([40, 9, 10]);
  });

  it('the keys walk the way they look, by the time passed, and to each side', () => {
    const go = (code: string, rate: number) => {
      view = makeView();
      const { unmount } = render(walk());
      view.run(0.1);
      fireEvent.keyDown(window, { code });
      view.run(1, rate);
      fireEvent.keyUp(window, { code });
      view.run(1);
      const at = place();
      unmount();
      return at;
    };
    expect(go('KeyW', 60)).toEqual([40, 1, -4]);
    expect(go('KeyW', 30)).toEqual([40, 1, -4]);
    expect(go('ArrowDown', 60)).toEqual([40, 1, 24]);
    expect(go('KeyD', 60)).toEqual([54, 1, 10]);
    expect(go('KeyA', 60)).toEqual([26, 1, 10]);
  });

  it('a wall stops them, and a drag turns the walk with the look', () => {
    view = makeView();
    render(walk({ blocks: [{ shape: 'box', x: 40, y: 0, z: 0, width: 10, height: 20, depth: 10 }] }));
    view.run(0.1);
    fireEvent.keyDown(window, { code: 'KeyW' });
    view.run(1);
    expect(place()[2]).toBeGreaterThan(5.3);
    // Half the map's width to the left is a quarter turn to the right, the map held to the mouse.
    press('pointerdown', 1200, 400);
    press('pointermove', 400, 400, {}, window);
    press('pointerup', 400, 400, { buttons: 0 }, window);
    view.run(1);
    expect(ahead().x).toBeCloseTo(1, 6);
    expect(place()[0]).toBeGreaterThan(53);
    // Let go, the mouse turns nothing.
    press('pointermove', 900, 100, {}, window);
    view.run(0.1);
    expect(ahead().x).toBeCloseTo(1, 6);
  });

  describe('with the mouse taken', () => {
    let holder: Element | null = null;
    const change = (to: Element | null) => { holder = to; document.dispatchEvent(new Event('pointerlockchange')); };
    const ask = vi.fn(async () => change(view.canvas)), release = vi.fn(() => change(null));
    const mouse = (x: number, y: number) => press('pointermove', 800, 450, { buttons: 0, movementX: x, movementY: y });
    /** A whole right-click as the browser tells it: the menu last, and not with the mouse taken. True if the browser's own menu would open. */
    const rightClick = (on: Element = view.canvas) => {
      press('pointerdown', 800, 450, { button: 2, buttons: 2 }, on);
      const taken = !!holder;
      press('pointerup', 800, 450, { button: 2, buttons: 0 }, on);
      return !taken && press('contextmenu', 800, 450, { button: 2, buttons: 0 }, on);
    };
    const start = async (over = {}) => {
      view = makeView();
      Object.assign(view.canvas, { requestPointerLock: ask });
      const shown = render(walk(over));
      await act(async () => {});
      view.run(0.1);
      return shown;
    };
    beforeEach(() => {
      holder = null;
      [end, ask, release].forEach((f) => f.mockClear());
      Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => holder });
      Object.assign(document, { exitPointerLock: release });
    });
    afterEach(() => { Reflect.deleteProperty(document, 'pointerLockElement'); Reflect.deleteProperty(document, 'exitPointerLock'); });

    it('moving it looks around with no button held: right is right, up is up, never over the top', async () => {
      await start();
      expect(ask).toHaveBeenCalledTimes(1);
      mouse(250, 0);
      view.run(0.1);
      expect(ahead().x).toBeCloseTo(Math.sin(0.5), 5);
      mouse(-250, -100);
      view.run(0.1);
      expect(ahead().x).toBeCloseTo(0, 5);
      expect(ahead().y).toBeCloseTo(Math.sin(0.2), 5);
      mouse(0, -9000);
      view.run(0.1);
      expect(ahead().y).toBeCloseTo(Math.sin(1.4), 5);
    });

    it('nothing on the map is clicked or pointed at', async () => {
      await start();
      const heard = vi.fn(), types = ['pointermove', 'pointerdown', 'pointerup', 'click', 'dblclick', 'contextmenu'];
      types.forEach((type) => view.canvas.addEventListener(type, heard));
      types.forEach((type) => expect(press(type, 800, 450, { movementX: type === 'pointermove' ? 0 : 90, movementY: 0 })).toBe(false));
      expect(heard).not.toHaveBeenCalled();
      view.run(0.1);
      expect(ahead().x).toBeCloseTo(0, 6);
      expect(ask).toHaveBeenCalledTimes(1);
    });

    it('a right-click frees it for the map and its windows, and another on the map takes it back', async () => {
      await start();
      // As in the app: off, they leave the browser's own menu to it.
      view.controls.enabled = false;
      rightClick();
      expect(holder).toBeNull();
      expect(end).not.toHaveBeenCalled();
      const heard = vi.fn();
      view.canvas.addEventListener('click', heard);
      press('click', 400, 400);
      expect(heard).toHaveBeenCalledTimes(1);
      mouse(250, 0);
      view.run(0.1);
      expect(ahead().x).toBeCloseTo(0, 6);
      // On a window it is the window's.
      const away = document.body.appendChild(document.createElement('div'));
      expect(rightClick(away)).toBe(true);
      expect(ask).toHaveBeenCalledTimes(1);
      // What is written over the map, a name or a health bar, is the map.
      const label = view.canvas.parentElement!.appendChild(document.createElement('div'));
      expect(rightClick(label)).toBe(false);
      await act(async () => {});
      expect(holder).toBe(view.canvas);
      mouse(250, 0);
      view.run(0.1);
      expect(ahead().x).toBeCloseTo(Math.sin(0.5), 5);
      // Then Esc still ends it.
      change(null);
      expect(end).toHaveBeenCalledTimes(1);
    });

    it('a ping then goes to the middle of the view', async () => {
      view = makeView();
      view.state.pointer.set(0.7, -0.3);
      Object.assign(view.canvas, { requestPointerLock: ask });
      render(walk());
      await act(async () => {});
      expect(view.state.pointer.toArray()).toEqual([0, 0]);
    });

    it('Esc, which only the browser hears, ends it with the last of the way told', async () => {
      const moved = vi.fn();
      await start({ onMoved: moved });
      fireEvent.keyDown(window, { code: 'KeyW' });
      view.run(0.05);
      change(null);
      expect(end).toHaveBeenCalledTimes(1);
      expect(moved.mock.calls.at(-1)![0].at(-1).z).toBe(view.camera.position.z);
    });

    it('said to be no one\'s before it is ours, it goes on', async () => {
      ask.mockImplementationOnce(async () => { change(null); change(view.canvas); });
      await start();
      expect(end).not.toHaveBeenCalled();
      mouse(250, 0);
      view.run(0.1);
      expect(ahead().x).toBeCloseTo(Math.sin(0.5), 5);
    });

    it('is given back when it ends some other way, and the map is clicked again', async () => {
      const { unmount } = await start();
      unmount();
      expect(release).toHaveBeenCalledTimes(1);
      expect(holder).toBeNull();
      expect(end).not.toHaveBeenCalled();
      const heard = vi.fn();
      view.canvas.addEventListener('click', heard);
      press('click', 800, 450);
      expect(heard).toHaveBeenCalledTimes(1);
      expect(ask).toHaveBeenCalledTimes(1);
    });

    it('is given back too when it comes only after the end', async () => {
      let give = () => {};
      ask.mockImplementationOnce(() => new Promise<void>((done) => { give = () => { change(view.canvas); done(); }; }));
      const { unmount } = await start();
      unmount();
      await act(async () => give());
      expect(holder).toBeNull();
    });

    it('refused, a drag looks around, and a right-click on the map asks again', async () => {
      ask.mockRejectedValueOnce(new Error('too soon'));
      await start();
      expect(end).not.toHaveBeenCalled();
      press('pointerdown', 1200, 400);
      press('pointermove', 400, 400, {}, window);
      view.run(0.1);
      expect(ahead().x).toBeCloseTo(1, 6);
      // The browser takes a moment, and would open its own menu meanwhile.
      ask.mockImplementationOnce(async () => { await Promise.resolve(); change(view.canvas); });
      view.controls.enabled = false;
      expect(rightClick()).toBe(false);
      await act(async () => {});
      expect(ask).toHaveBeenCalledTimes(2);
      expect(holder).toBe(view.canvas);
    });
  });

  it('Shift held is faster, whichever key is let go first', () => {
    view = makeView();
    render(walk());
    view.run(0.1);
    fireEvent.keyDown(window, { code: 'ShiftLeft', key: 'Shift' });
    view.run(1);
    expect(place()).toEqual([40, 1, 10]);
    fireEvent.keyDown(window, { code: 'KeyW', key: 'W' });
    view.run(1);
    expect(place()).toEqual([40, 1, -25]);
    fireEvent.keyUp(window, { code: 'ShiftRight', key: 'Shift' });
    view.run(1);
    expect(place()).toEqual([40, 1, -39]);
  });

  it('tells the way it went a few times a second, only while it goes, and the rest of it at the end', () => {
    view = makeView();
    const moved = vi.fn();
    render(walk({ onMoved: moved }));
    view.run(1);
    expect(moved).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { code: 'KeyW' });
    view.run(2);
    fireEvent.keyUp(window, { code: 'KeyW' });
    // Played back 0.08 s apart: as many places as the time they took.
    expect(moved.mock.calls.length).toBeGreaterThanOrEqual(4);
    expect(moved.mock.calls.length).toBeLessThanOrEqual(5);
    const spots = moved.mock.calls.flatMap(([way]) => way as { x: number; z: number }[]);
    expect(spots.length).toBeGreaterThan(19);
    expect(spots.length).toBeLessThan(26);
    expect(spots.every((s, i) => s.x === 40 && s.z < (spots[i - 1]?.z ?? 10))).toBe(true);
    // One short step more, too short to have been noted on the way.
    view.run(0.5);
    fireEvent.keyDown(window, { code: 'KeyW' });
    view.run(0.05);
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.keyUp(window, { code: 'KeyW' });
    expect((moved.mock.calls.at(-1)![0] as { z: number }[]).at(-1)!.z).toBe(view.camera.position.z);
    expect(moved.mock.invocationCallOrder.at(-1)).toBeLessThan(end.mock.invocationCallOrder.at(-1)!);
  });

  it('goes along when the GM moves the token, and not with another', () => {
    view = makeView();
    const heard = new Set<(p: TokenPath) => void>(), moved = vi.fn();
    const socket = { on: (_: string, f: (p: TokenPath) => void) => heard.add(f), off: (_: string, f: (p: TokenPath) => void) => heard.delete(f) };
    const { unmount } = render(walk({ token: 7, socket, onMoved: moved, decks: [{ x: 90, y: 8, z: 10, ux: 1, uz: 0, grade: 0, back: 9, ahead: 9, half: 5 }] }));
    view.run(0.2);
    heard.forEach((f) => f({ id: 8, waypoints: [{ x: 90, z: 10 }] }));
    view.run(1);
    expect(place()).toEqual([40, 1, 10]);
    heard.forEach((f) => f({ id: 7, waypoints: [{ x: 60, z: 10 }, { x: 90, z: 10 }] }));
    view.run(3);
    expect(place()).toEqual([90, 9, 10]);
    expect(moved).not.toHaveBeenCalled();
    unmount();
    expect(heard.size).toBe(0);
  });

  it('looks up and down, never over the top', () => {
    view = makeView();
    render(walk());
    view.run(0.1);
    press('pointerdown', 800, 100);
    press('pointermove', 800, 300, {}, window);
    view.run(0.1);
    expect(ahead().y).toBeCloseTo(Math.sin(Math.PI / 8), 5);
    press('pointermove', 800, 9000, {}, window);
    view.run(0.1);
    expect(ahead().y).toBeCloseTo(Math.sin(1.4), 5);
    expect(ahead().z).toBeLessThan(0);
  });

  it('a drag turns nothing with a token in hand, nor with another button', () => {
    view = makeView();
    const { rerender } = render(walk());
    view.run(0.1);
    rerender(walk({ dragging: true }));
    press('pointerdown', 800, 400);
    press('pointermove', 1200, 400, {}, window);
    rerender(walk());
    press('pointermove', 1300, 400, {}, window);
    press('pointerdown', 800, 400, { button: 2, buttons: 2 });
    press('pointermove', 1200, 400, { buttons: 2 }, window);
    view.run(0.1);
    expect(ahead().z).toBeCloseTo(-1, 6);
  });

  it('a button let go off the map is let go', () => {
    view = makeView();
    render(walk());
    view.run(0.1);
    press('pointerdown', 800, 400);
    press('pointermove', 1200, 400, { buttons: 0 }, window);
    press('pointermove', 1300, 400, {}, window);
    view.run(0.1);
    expect(ahead().z).toBeCloseTo(-1, 6);
  });

  it('Esc ends it, before a window can close with it, and not while typing', () => {
    end.mockClear();
    view = makeView();
    render(walk());
    const field = document.createElement('input');
    document.body.append(field);
    field.focus();
    expect(fireEvent.keyDown(field, { key: 'Escape' })).toBe(true);
    expect(end).not.toHaveBeenCalled();
    field.blur();
    expect(fireEvent.keyDown(document.body, { key: 'Escape' })).toBe(false);
    expect(end).toHaveBeenCalledTimes(1);
  });

  it('then the map is seen as it was before', () => {
    const kept: { current: KeptView } = { current: null };
    view = makeView();
    view.controls.setLookAt(120, 90, 60, 10, 0, -30, false);
    const { rerender } = render(<KeepView keptRef={kept} />);
    view.run(0.2);
    const from = view.camera.position.clone(), way = ahead();
    rerender(walk());
    view.run(1);
    expect(view.camera.position.y).toBeCloseTo(1, 6);
    rerender(<KeepView keptRef={kept} />);
    view.run(0.2);
    expect(view.camera.position.distanceTo(from)).toBeLessThan(1e-3);
    expect(ahead().distanceTo(way)).toBeLessThan(1e-6);
  });
});
