import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';
import * as THREE from 'three';
import { makeView, type View } from '../../test/cameraView';
import { fiber } from '../../test/fakeFiber';
import type { Spot } from '../../utils/cityArea';

/** CITY_GENERATOR's mouse and camera on the real controls: held straight down to pick an area, let go of once a city is made (the user, 2026-12-25). */

vi.mock('@react-three/fiber', () => import('../../test/fakeFiber'));

import { CursorPivotControls } from '../Camera';
import { DistrictInteractions } from '../MapElements';

const AREA = [{ x: 100, z: 40 }, { x: 420, z: 40 }, { x: 420, z: 300 }, { x: 100, z: 300 }];
let view: View;
const picked = vi.fn(), setLine = vi.fn(), drawn = vi.fn();
const map = (more: object = {}) => <>
  <CursorPivotControls />
  <DistrictInteractions view="city_gen" cityGenDrawMode="rect" locations={[]} onSelectionChange={picked} genBoundaryTrail={[]} setGenBoundaryTrail={setLine}
    onBoundaryDrawEnd={drawn} setSelectedIds={vi.fn()} refreshLocations={vi.fn()} {...more} />
</>;
const open = (more?: object) => { fiber.current = view = makeView(); return render(map(more)); };
afterEach(() => { cleanup(); vi.clearAllMocks(); document.body.innerHTML = ''; });

const mouse = (type: string, x: number, y: number, init: object = {}, on: Element | Window = window) =>
  fireEvent(on, new PointerEvent(type, { clientX: x, clientY: y, button: 0, buttons: 1, pointerType: 'mouse', bubbles: true, cancelable: true, ...init }));
const drag = (from: number[], to: number[]) => {
  mouse('pointerdown', from[0], from[1], {}, view.canvas);
  for (let i = 1; i <= 6; i++) { mouse('pointermove', from[0] + (to[0] - from[0]) * i / 6, from[1] + (to[1] - from[1]) * i / 6); view.run(1 / 60); }
  mouse('pointerup', to[0], to[1], { buttons: 0 });
  view.run(0.1);
};
/** How far from straight down the camera looks. */
const lean = () => new THREE.Vector3(0, 0, -1).applyQuaternion(view.camera.quaternion).angleTo(new THREE.Vector3(0, -1, 0));

describe('picking an area', () => {
  it('looks straight down over the middle, and a drag is the area', () => {
    open();
    view.run(0.1);
    expect(view.camera.position.y).toBeCloseTo(100);
    view.controls.rotate(0, -1, false); view.run(0.1);
    expect(lean()).toBeLessThan(0.02);
    const [a, b] = [view.under(500, 300), view.under(900, 700)];
    drag([500, 300], [900, 700]);
    expect(picked).toHaveBeenCalledTimes(1);
    const { min, max } = picked.mock.calls[0][0];
    expect([min.x, min.z, max.x, max.z].map(Math.round)).toEqual([a.x, a.z, b.x, b.z].map(Math.round));
  });

  it('keeps the area there is at a click, and at a slip along one side', () => {
    open({ cityArea: AREA });
    drag([500, 300], [500, 300]);
    drag([500, 300], [900, 300]);
    drag([500, 300], [500, 700]);
    expect(picked).not.toHaveBeenCalled();
  });

  it('keeps the drawn line at a click, and leaves it alone when the mouse is let go of elsewhere', () => {
    const line = AREA.map(({ x, z }) => new THREE.Vector3(x, 0, z)), older = line.slice(0, 3);
    const more = { cityGenDrawMode: 'draw', genBoundaryTrail: older, cityArea: older };
    const { rerender } = open(more);
    drag([500, 300], [500, 300]);
    expect(setLine).toHaveBeenLastCalledWith(older);
    expect(drawn).not.toHaveBeenCalled();
    // A longer one drawn since, then a button of the panel pressed.
    rerender(map({ ...more, genBoundaryTrail: line, cityArea: line }));
    setLine.mockClear();
    mouse('pointerup', 20, 20, { buttons: 0 });
    expect(setLine).not.toHaveBeenCalled();
    drag([500, 300], [500, 300]);
    expect(setLine).toHaveBeenLastCalledWith(line);
  });

  it('takes a line that is really drawn', () => {
    open({ cityGenDrawMode: 'draw' });
    drag([500, 300], [900, 700]);
    expect(drawn).toHaveBeenCalledTimes(1);
    expect(drawn.mock.calls[0][0].length).toBeGreaterThan(2);
  });
});

describe.each(['rect', 'draw'])('looking around after a city is made (%s)', (cityGenDrawMode) => {
  const line = AREA.map(({ x, z }) => new THREE.Vector3(x, 0, z));
  const props = { cityGenDrawMode, cityArea: AREA, genBoundaryTrail: cityGenDrawMode === 'draw' ? line : [] };
  const look = () => { const shown = open(props); view.run(0.1); shown.rerender(map({ ...props, lookingAround: true })); return shown; };

  it('starts from where the camera is, and turns', () => {
    look();
    expect(view.camera.position.toArray().map(Math.round)).toEqual([0, 100, 0]);
    view.controls.rotate(0, 0.9, false); view.run(0.1);
    expect(lean()).toBeGreaterThan(0.8);
  });

  it('moves with a drag, and neither that nor a click touches the area', () => {
    look();
    const from = view.camera.position.clone();
    drag([800, 450], [500, 300]);
    expect(view.camera.position.distanceTo(from)).toBeGreaterThan(20);
    drag([800, 450], [800, 450]);
    expect(picked).not.toHaveBeenCalled();
    expect(setLine).not.toHaveBeenCalled();
    expect(drawn).not.toHaveBeenCalled();
  });

  it.each([['the same way', false], ['the other way, with no area of its own yet', true]])('looks straight down over the whole of the last area to pick again, %s', (_, other) => {
    const { rerender } = look();
    view.controls.rotate(0.7, 0.9, false);
    drag([800, 450], [500, 300]);
    rerender(map(other ? { cityGenDrawMode: cityGenDrawMode === 'rect' ? 'draw' : 'rect', cityArea: null, lookingAround: false } : { ...props, lookingAround: false }));
    view.run(0.1);
    expect(lean()).toBeLessThan(0.02);
    for (const { x, z } of AREA as Spot[]) {
      const [right, down] = view.seen([x, 0, z]);
      expect(Math.abs(right)).toBeLessThan(800 / 1.2);
      expect(Math.abs(down)).toBeLessThan(450 / 1.2);
    }
    drag([500, 300], [900, 700]);
    expect(picked.mock.calls.length + drawn.mock.calls.length).toBe(1);
  });

  it('is the map\'s own camera once the generator is closed, and the middle of the map when it is opened again', () => {
    const { rerender } = look();
    drag([800, 450], [500, 300]);
    // The map glides on a little once let go.
    view.run(2);
    const from = view.camera.position.clone();
    rerender(map({ ...props, view: 'list', lookingAround: true }));
    view.run(0.1);
    expect(view.camera.position.distanceTo(from)).toBeLessThan(0.5);
    rerender(map({ ...props, lookingAround: false }));
    view.run(0.1);
    expect(view.camera.position.toArray().map(Math.round)).toEqual([0, 100, 0]);
  });
});
