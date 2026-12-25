import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { NPC_TOKEN, spotAt } from '../mapDrop';
import { viewCenterOf } from '../viewCenter';
import { mapDecks } from '../decks';

/** Where an NPC dragged from the library is let go on the map (Phase 9): the ground under the pointer, and the token there. */

const BOX = { left: 100, top: 50, width: 800, height: 600 };
/** Looking at 0, 0 from above and to one side, as the map's camera does. */
const from = (x: number, y: number, z: number) => {
  const camera = new THREE.PerspectiveCamera(50, BOX.width / BOX.height, 0.1, 1000);
  camera.position.set(x, y, z);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return camera;
};
const scene = (...tokens: { id?: number; at: [number, number, number]; size?: number; hidden?: boolean }[]) => {
  const all = new THREE.Scene();
  for (const t of tokens) {
    const g = new THREE.Group();
    if (t.id !== undefined) g.userData[NPC_TOKEN] = t.id;
    g.position.set(...t.at);
    g.visible = !t.hidden;
    const inner = new THREE.Group();
    inner.add(new THREE.Mesh(new THREE.BoxGeometry(t.size ?? 2, t.size ?? 2, t.size ?? 2), new THREE.MeshBasicMaterial()));
    g.add(inner);
    all.add(g);
  }
  all.updateMatrixWorld(true);
  return all;
};
/** Where on the screen a point of the world is. */
const seen = (camera: THREE.Camera, x: number, y: number, z: number) => {
  const p = new THREE.Vector3(x, y, z).project(camera);
  return [BOX.left + ((p.x + 1) / 2) * BOX.width, BOX.top + ((1 - p.y) / 2) * BOX.height] as const;
};

describe('spotAt', () => {
  it('the ground under the pointer, anywhere in the map', () => {
    const camera = from(20, 40, 30);
    for (const [x, z] of [[0, 0], [7, -4], [-11, 9]]) {
      const spot = spotAt({ camera, scene: scene() }, BOX, ...seen(camera, x, 0, z))!;
      expect(spot.at.tx).toBeCloseTo(x, 4);
      expect(spot.at.tz).toBeCloseTo(z, 4);
      expect(spot.token).toBeNull();
    }
  });

  it('the top of a raised road before the street behind it, for an NPC let go and for one placed in the middle of the view', () => {
    const decks = mapDecks([{ id: 1, points: [{ x: -40, z: 0 }, { x: 40, z: 0 }], height: 8, width: 6, ramp_length: 20, pillar_spacing: 12 }]);
    const camera = from(0, 40, 30);
    const { at } = spotAt({ camera, scene: scene(), decks }, BOX, ...seen(camera, 7, 8.25, -1))!;
    expect([at.tx, at.tz]).toEqual([expect.closeTo(7, 4), expect.closeTo(-1, 4)]);
    // The middle of the view: 0, 0 on the ground, and on the road the view meets on the way there.
    expect(viewCenterOf({ camera })).toEqual({ tx: expect.closeTo(0, 4), tz: expect.closeTo(0, 4) });
    camera.position.z -= 6;
    camera.updateMatrixWorld();
    expect(viewCenterOf({ camera }).tz).toBeCloseTo(-6, 4);
    expect(viewCenterOf({ camera }, decks).tz).toBeCloseTo(-6 + 8.25 * 30 / 40, 4);
    // Looking up at the sky there is no such place.
    camera.lookAt(0, 90, 0);
    camera.updateMatrixWorld();
    expect(viewCenterOf({ camera }, decks)).toEqual({ tx: 0, tz: 0 });
    expect(viewCenterOf(null, decks)).toEqual({ tx: 0, tz: 0 });
  });

  it('the token let go on, the nearest of two; not one hidden, nor anything else', () => {
    const camera = from(0, 10, 40);
    const all = scene({ id: 7, at: [0, 2, 0] }, { id: 8, at: [0, 2, 8] }, { id: 9, at: [12, 1, 0], hidden: true }, { at: [-12, 1, 0] });
    const on = (x: number, y: number, z: number) => spotAt({ camera, scene: all }, BOX, ...seen(camera, x, y, z))!.token;
    expect(on(0, 2, 8)).toBe(8);
    expect(on(0.9, 2.9, 0)).toBe(7);
    expect(on(12, 1, 0)).toBeNull();
    expect(on(-12, 1, 0)).toBeNull();
    // What is drawn first counts, whichever was made first.
    const line = scene({ id: 7, at: [0, 0, 0] }, { id: 8, at: [0, 2.5, 10] });
    expect(spotAt({ camera, scene: line }, BOX, ...seen(camera, 0, 0, 0))!.token).toBe(8);
  });

  it('from far off, near enough a token a few pixels wide is on it, the nearer of two', () => {
    const camera = from(0, 400, 1);
    const all = scene({ id: 7, at: [0, 0, 0] }, { id: 8, at: [12, 0, 0] });
    const [x, y] = seen(camera, 0, 0, 0);
    const [x8] = seen(camera, 12, 0, 0);
    expect(x8 - x).toBeGreaterThan(17);
    const on = (dx: number, dy: number) => spotAt({ camera, scene: all }, BOX, x + dx, y + dy)!.token;
    expect([on(-15, 0), on(0, 15), on(-18, 0), on(0, 18), on(x8 - x - 4, 0), on(5, 0)]).toEqual([7, 7, null, null, 8, 7]);
    // Behind the camera is nowhere on the screen.
    const back = from(0, 2, 40);
    expect(spotAt({ camera: back, scene: scene({ id: 7, at: [0, 4, 80] }) }, BOX, BOX.left + 400, BOX.top + 300)!.token).toBeNull();
  });

  it('let go on one, another\'s middle being nearer changes nothing', () => {
    const camera = from(0, 60, 0.1);
    const all = scene({ id: 7, at: [0, 0, 0], size: 6 }, { id: 8, at: [3.6, 0, 0], size: 0.2 });
    expect(spotAt({ camera, scene: all }, BOX, ...seen(camera, 2.6, 3, 0))!.token).toBe(7);
    expect(spotAt({ camera, scene: all }, BOX, ...seen(camera, 3.6, 0, 0))!.token).toBe(8);
  });

  it('above the horizon there is no ground: nowhere, but for a token there', () => {
    const camera = from(0, 2, 40);
    const all = scene({ id: 7, at: [0, 30, -40] });
    expect(spotAt({ camera, scene: all }, BOX, BOX.left + 5, BOX.top + 1)).toBeNull();
    expect(spotAt({ camera, scene: scene({ id: 9, at: [30, 0, 0] }, { id: 7, at: [3, 8, -2] }) }, BOX, ...seen(camera, 3, 8, -2))).toEqual({ at: { tx: 3, tz: -2 }, token: 7 });
  });
});
