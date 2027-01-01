import * as THREE from 'three';
import { healthArc } from './healthArc';
import { discOf } from './photoDisc';

// Where what is said of a token on the map (its conditions, its vehicle, its name) is drawn: on the screen, right above the token's edge,
// however far out the camera is and whatever it looks from. A height above the token in the map's own units left them well clear of it,
// a token's width away or more, so in a crowd nobody could tell whose they were (the user, 2026-12-22).

const at = new THREE.Vector3();
const up = new THREE.Vector3();

/** For drei's Html, in the group that grows with the token: the middle of a token's top edge on the screen, it reaching `reach` from its middle. */
export const aboveToken = (reach: number) => (el: THREE.Object3D, camera: THREE.Camera, size: { width: number; height: number }): [number, number] => {
  const token = (el.parent ?? el).matrixWorld;
  at.setFromMatrixPosition(token);
  up.setFromMatrixColumn(camera.matrixWorld, 1).multiplyScalar(reach * token.getMaxScaleOnAxis());
  at.add(up).project(camera);
  return [((at.x + 1) / 2) * size.width, ((1 - at.y) / 2) * size.height];
};

/** The key in every token's group's userData. */
export const TOKEN = 'token';

/**
 * What can be in front of a token's labels, for drei's Html: everything in `scene` but the tokens. A building hides them; another token
 * doesn't, or a large one on the same spot hid the GM's ! and the icons of the small one under it.
 */
export const allButTokens = (scene: THREE.Object3D) => {
  const front = new THREE.Object3D();
  front.raycast = (raycaster, hits) => {
    const look = (o: THREE.Object3D) => {
      if (o.userData[TOKEN]) return;
      raycaster.intersectObject(o, false, hits);
      o.children.forEach(look);
    };
    look(scene);
  };
  return front;
};

/** How far a token is drawn from its middle, before it grows with the distance. On a battle map with its health
 * around it (`ring`), as far as that does. `photo`: how far a photo token does (utils/photoDisc.ts). */
export const reachOf = (kind: 'enemy' | 'friendly' | 'player', sides: { width: number; height: number; depth: number; hp_temp?: number }, isBattleMap: boolean, ring: boolean, photo?: number) => {
  const shape = kind === 'player' ? (Math.max(sides.width, sides.height, sides.depth) / 2) * (isBattleMap ? 2.8 : 1) : (kind === 'enemy' ? 0.94 : 1.2) * (isBattleMap ? 4 : 1);
  if (!isBattleMap || !ring) return photo ?? shape;
  const { health, temp } = healthArc(isBattleMap, photo === undefined ? shape : discOf(isBattleMap));
  return Math.max(photo ?? shape, ((sides.hp_temp ?? 0) > 0 ? temp : health)[1]);
};
