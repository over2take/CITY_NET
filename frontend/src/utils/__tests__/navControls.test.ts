import { describe, it, expect } from 'vitest';
import { CameraControlsImpl } from '@react-three/drei';
import { BATTLE_CONTROLS, CITY_CONTROLS, MOVE_KEYS } from '../cameraMoves';
import { navControls } from '../navControls';
import { makeView } from '../../test/cameraView';

/** NAV_CONTROLS says what the mouse, the keys and the fingers really do (the user, 2026-12-24). */

const ACTION = CameraControlsImpl.ACTION;
const how = (view: string, name: string) => navControls(view).find((c) => c.name === name)?.how.join(' / ') ?? '';

describe('NAV_CONTROLS', () => {
  it('names every key that moves the map, on both', () => {
    for (const view of ['map', 'battle_map']) {
      const said = how(view, 'PAN / MOVE VIEW');
      const letters = Object.keys(MOVE_KEYS).filter((k) => k.startsWith('Key')).map((k) => k.slice(3));
      expect(letters.length + Object.keys(MOVE_KEYS).filter((k) => k.startsWith('Arrow')).length).toBe(Object.keys(MOVE_KEYS).length);
      expect(said.match(/\b[A-Z]\b/g)?.sort()).toEqual(letters.sort());
      expect(said).toContain('ARROW KEYS');
      expect(said).toContain('LEFT-CLICK + DRAG');
      expect(how(view, 'SPOT / PING LOCATION')).toMatch(/^Q KEY/);
    }
  });

  it('says rotate only where the map turns', () => {
    expect([CITY_CONTROLS.mouseButtons.right, BATTLE_CONTROLS.mouseButtons.right]).toEqual([ACTION.ROTATE, ACTION.NONE]);
    expect(how('map', 'ROTATE / TILT VIEW')).toContain('RIGHT-CLICK + DRAG');
    expect(navControls('battle_map').some((c) => /ROTATE|TILT/.test(c.name))).toBe(false);
  });

  it('says what the wheel and the middle button do', () => {
    expect([CITY_CONTROLS.mouseButtons.wheel, CITY_CONTROLS.mouseButtons.middle]).toEqual([ACTION.DOLLY, ACTION.DOLLY]);
    expect([BATTLE_CONTROLS.mouseButtons.wheel, BATTLE_CONTROLS.mouseButtons.middle]).toEqual([ACTION.ZOOM, ACTION.ZOOM]);
    expect([CITY_CONTROLS.dollyToCursor, BATTLE_CONTROLS.dollyToCursor]).toEqual([true, true]);
    for (const flat of [false, true]) {
      const view = makeView({ flat });
      const close = () => (flat ? view.camera.zoom : -view.controls.distance);
      const was = close();
      const go = (type: string, y: number, on: EventTarget) => on.dispatchEvent(new PointerEvent(type, { clientX: 800, clientY: y, button: 1, buttons: 4, pointerType: 'mouse', bubbles: true }));
      go('pointerdown', 450, view.canvas);
      go('pointermove', 520, document);
      view.run(1);
      expect(close(), flat ? 'battle map' : 'city').toBeGreaterThan(was);
      expect(how(flat ? 'battle_map' : 'map', 'ZOOM IN/OUT')).toContain('MIDDLE-CLICK + DRAG: down is closer');
    }
  });

  it('at eye level says those of the walk, with every key of it', () => {
    const said = navControls('map', true).flatMap((c) => c.how).join(' / ');
    for (const key of Object.keys(MOVE_KEYS).filter((k) => k.startsWith('Key'))) expect(said).toMatch(new RegExp(`\\b${key.slice(3)}\\b`));
    for (const word of ['ARROW KEYS', 'SHIFT', 'MOVE THE MOUSE', 'RIGHT-CLICK', 'ESC']) expect(said).toContain(word);
    expect(navControls('map').some((c) => navControls('map', true).includes(c))).toBe(false);
  });

  it('says what fingers do', () => {
    const city = makeView().controls.touches;
    expect([city.one, city.two]).toEqual([ACTION.TOUCH_ROTATE, ACTION.TOUCH_DOLLY_TRUCK]);
    expect(how('map', 'TOUCH SCREEN')).toBe('ONE FINGER: rotate / TWO FINGERS: move, pinch to zoom');
    expect([BATTLE_CONTROLS.touches.one, BATTLE_CONTROLS.touches.two]).toEqual([ACTION.TOUCH_TRUCK, ACTION.TOUCH_ZOOM_TRUCK]);
    expect(how('battle_map', 'TOUCH SCREEN')).toBe('ONE FINGER: move / TWO FINGERS: move, pinch to zoom');
  });
});
