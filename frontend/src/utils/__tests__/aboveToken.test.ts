import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { aboveToken, allButTokens, reachOf, TOKEN } from '../aboveToken';

/** A token's icons, vehicle and name right above its edge on the screen, at any distance and angle (the user, 2026-12-22). */

const SIZE = { width: 1000, height: 700 };
const from = (x: number, y: number, z: number) => {
  const camera = new THREE.PerspectiveCamera(50, SIZE.width / SIZE.height, 0.1, 5000);
  camera.position.set(x, y, z);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return camera;
};
/** What is around a token at 0, 0, grown by `grown`, and a label in it wherever it is put. */
const label = (grown: number, y: number) => {
  const around = new THREE.Group();
  around.scale.setScalar(grown);
  const el = new THREE.Group();
  el.position.set(0, y, 0);
  around.add(el);
  around.updateMatrixWorld(true);
  return el;
};
/** How many pixels one of the map's units is, at 0, 0. */
const unit = (far: number) => SIZE.height / 2 / (far * Math.tan((25 * Math.PI) / 180));

describe('aboveToken', () => {
  it('its edge, over its middle, from the side, from above and from anywhere between, whatever height the label itself is at', () => {
    for (const [x, y, z] of [[0, 1, 60], [0, 60, 0.1], [30, 40, 33]] as const) {
      const camera = from(x, y, z);
      const far = Math.hypot(x, y, z);
      for (const at of [0.1, 5]) {
        const [px, py] = aboveToken(2)(label(1, at), camera, SIZE);
        expect(px).toBeCloseTo(500, 0);
        expect(350 - py).toBeCloseTo(2 * unit(far), 0);
      }
    }
  });

  it('further out, as far as the token has grown', () => {
    const [, py] = aboveToken(2)(label(3, 2), from(0, 300, 200), SIZE);
    expect(350 - py).toBeCloseTo(6 * unit(Math.hypot(300, 200)), 0);
  });
});

describe('reachOf', () => {
  const sides = { width: 2, height: 3.75, depth: 1 };
  it('a player\'s by its longest side; larger on a battle map, and its health ring\'s there while it shows', () => {
    expect(reachOf('player', sides, false, true)).toBe(1.875);
    expect(reachOf('player', sides, true, false)).toBeCloseTo(5.25);
    expect([reachOf('enemy', sides, false, true), reachOf('friendly', sides, false, false)]).toEqual([0.94, 1.2]);
    expect([reachOf('enemy', sides, true, false), reachOf('friendly', sides, true, false)]).toEqual([3.76, 4.8]);
    // With its health round it on a battle map, over that; and over a head that comes out higher still.
    const over = (temp: number, photo?: number) => (['enemy', 'friendly', 'player'] as const).map((k) => reachOf(k, { ...sides, hp_temp: temp }, true, true, photo));
    [5.508, 6.548, 6.998].forEach((edge, i) => expect(over(0)[i]).toBeCloseTo(edge));
    [6.496, 7.536, 7.986].forEach((edge, i) => expect(over(5)[i]).toBeCloseTo(edge));
    expect([over(0, 8.36)[2], over(5, 8.36)[2], over(5, 10.488)[2], reachOf('player', sides, true, false, 8.36), reachOf('player', sides, false, true, 2.64)].map((n) => n.toFixed(3))).toEqual(['9.348', '10.336', '10.488', '8.360', '2.640']);
  });
});

describe('allButTokens: what can hide a token\'s labels', () => {
  const box = (z: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4)); m.position.z = z; return m; };
  /** What is in front of 0, 0, seen from the side, nearest first, as drei asks. */
  const inFront = (scene: THREE.Object3D) => {
    scene.updateMatrixWorld(true);
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(0, 0), from(0, 0, 60));
    return rc.intersectObjects([allButTokens(scene)], true).map((h) => h.object);
  };

  it('a building does, however deep in the map it is; a token, and anything drawn in one, never', () => {
    const scene = new THREE.Scene();
    const token = new THREE.Group();
    token.userData[TOKEN] = true;
    const inner = new THREE.Group();
    inner.add(box(20));
    token.add(box(30), inner);
    scene.add(token);
    expect(inFront(scene)).toEqual([]);
    const city = new THREE.Group();
    const building = box(10);
    city.add(building);
    scene.add(city);
    expect(new Set(inFront(scene))).toEqual(new Set([building]));
  });
});
