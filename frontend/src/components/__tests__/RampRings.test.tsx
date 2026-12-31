import { act, fireEvent, render } from '@testing-library/react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RampShapes, Ring } from '../../hooks/useRampShapes';
import { outline } from '../../utils/freeShapes';
import { RampRings } from '../RampRings';

/** What the pointer does on the map while it holds a shape of ramps. */

const scene = vi.hoisted(() => ({ canvas: null as HTMLCanvasElement | null, camera: null as unknown, meshes: [] as { name?: string }[] }));
vi.mock('@react-three/fiber', () => ({ useThree: () => ({ camera: scene.camera, gl: { domElement: scene.canvas } }) }));
vi.mock('@react-three/drei', () => ({ Html: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

const sizes = { height: 8, width: 9, ramp: 50 }, held = { shape: 'DIAMOND' as const, turn: 0, low: 'street' as const };
const ring: Ring = { key: 'a', at: { x: 0, y: 8, z: 0 }, kind: 'street', shapes: ['DIAMOND'], stands: 'NONE', wants: 'NONE' };
/** Straight down on 800 by 800, a pixel for each unit, the middle of the map in the middle. */
const point = (type: string, x: number, z: number, more: object = {}) => act(() => { scene.canvas!.dispatchEvent(Object.assign(new MouseEvent(type, { clientX: 400 + x, clientY: 400 + z, bubbles: true, cancelable: true, button: 0, ...more }))); });
const show = (more: Partial<RampShapes> = {}) => {
  const shapes = { rings: [ring], shaped: null, short: null, climbing: false, picked: null, held, ghost: outline(held, sizes), changed: false, put: 0, choose: vi.fn(), press: vi.fn(), hover: vi.fn(), aim: vi.fn(), place: vi.fn(), turn: vi.fn(), cross: vi.fn(), move: vi.fn(), remove: vi.fn(), takeBack: vi.fn(), letGo: vi.fn(), clear: vi.fn(), ...more } as unknown as { [K in keyof RampShapes]: RampShapes[K] & ReturnType<typeof vi.fn> };
  const { rerender, unmount } = render(<RampRings shapes={shapes} buildings={[]} />);
  return { shapes, unmount, now: (next: object) => rerender(<RampRings shapes={{ ...shapes, ...next }} buildings={[]} />) };
};

describe('RampRings while a shape is held', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {}); // the tags of the 3D scene, which the page doesn't know
    const camera = new THREE.OrthographicCamera(-400, 400, 400, -400, 1, 1000);
    camera.position.set(0, 500, 0);
    camera.up.set(0, 0, -1);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    scene.camera = camera;
    scene.canvas = document.createElement('canvas');
    scene.canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 800 }) as DOMRect;
    document.body.appendChild(scene.canvas);
  });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); scene.canvas!.remove(); });
  const spot = (x: number, z: number) => ({ x: expect.closeTo(x, 3), z: expect.closeTo(z, 3) });
  /** The mesh the pointer carries is a plain tag here. */
  const move = (x: number, z: number) => { const tag = document.querySelector<HTMLElement & { position?: object }>('mesh'); if (tag) tag.position ??= new THREE.Vector3(); point('pointermove', x, z); };

  it('tries it on the ground only once the pointer rests, and puts it down where that is clicked', () => {
    const { shapes } = show();
    move(200, 100);
    move(210, 150);
    act(() => { vi.advanceTimersByTime(100); });
    expect(shapes.aim).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(100); });
    expect(shapes.aim.mock.calls).toEqual([[spot(210, 150)]]);
    point('pointerdown', 220, 160);
    expect([shapes.place.mock.calls, shapes.press.mock.calls]).toEqual([[[spot(220, 160)]], []]);
    // The other buttons turn and move the map.
    point('pointerdown', 220, 160, { button: 2 });
    expect(shapes.place).toHaveBeenCalledTimes(1);
  });

  it('snaps to a ring close by, and not to one of a shape with roads of its own', () => {
    const { shapes, now } = show();
    move(60, 40);
    expect([shapes.hover.mock.calls, shapes.aim.mock.calls]).toEqual([[['a']], [[null]]]);
    point('pointerdown', 60, 40);
    expect([shapes.press.mock.calls, shapes.place.mock.calls]).toEqual([[['a']], []]);
    move(80, 60);
    expect(shapes.hover).toHaveBeenLastCalledWith(null);
    now({ rings: [{ ...ring, entry: { id: 1, put: null } }] });
    move(20, 10);
    expect(shapes.hover).toHaveBeenLastCalledWith(null);
    now({ rings: [{ ...ring, whole: {} }] });
    point('pointerdown', 20, 10);
    expect(shapes.place).toHaveBeenCalledTimes(1);
  });

  it('puts what only goes on a ring nowhere else', () => {
    const { shapes } = show({ ghost: null });
    move(200, 200);
    point('pointerdown', 200, 200);
    act(() => { vi.advanceTimersByTime(500); });
    expect([shapes.place.mock.calls, shapes.press.mock.calls, shapes.aim.mock.calls]).toEqual([[], [], [[null]]]);
    fireEvent.keyDown(window, { key: 'r' });
    expect(shapes.turn).not.toHaveBeenCalled();
  });

  it('R turns it, back with SHIFT, but not while something is typed, and ESC lets go', () => {
    const { shapes, now } = show(), box = document.body.appendChild(document.createElement('input'));
    fireEvent.keyDown(window, { key: 'r' });
    fireEvent.keyDown(window, { key: 'R', shiftKey: true });
    fireEvent.keyDown(box, { key: 'r' });
    fireEvent.keyDown(window, { key: 'r', ctrlKey: true });
    expect(shapes.turn.mock.calls).toEqual([[15], [-15]]);
    // A slider takes no letters.
    box.type = 'range';
    fireEvent.keyDown(box, { key: 'r' });
    expect(shapes.turn).toHaveBeenCalledTimes(3);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(shapes.letGo).toHaveBeenCalledTimes(1);
    box.remove();
    now({ held: null, ghost: null });
    fireEvent.keyDown(window, { key: 'Escape' });
    move(200, 100);
    expect([shapes.letGo.mock.calls.length, shapes.hover.mock.calls.length]).toEqual([1, 0]);
  });
});
