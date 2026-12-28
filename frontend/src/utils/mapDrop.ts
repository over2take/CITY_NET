import * as THREE from 'three';
import { landing, type Decks } from './decks';

// An NPC dragged from NPC_LIBRARY.EXE onto the map (Phase 9; approved mockup docs/mockups/dead-characters.html, 2026-12-22): where on the
// ground or a raised road it was let go, and the enemy or friendly token it was let go on, if any. Each such token's group says which it is (Rhombuses.tsx).

/** As much of what draws the map as this reads. */
export interface MapDrawn { camera: THREE.Camera; scene: THREE.Object3D; decks?: Decks }
export interface MapSpot { at: { tx: number; tz: number }; token: number | null }

/** The key in a token's group's userData. */
export const NPC_TOKEN = 'npcToken';
/** Within so many pixels of a token's middle is on it: seen from far off, one is a few pixels wide. */
const NEAR_PX = 16;

const tokensIn = (scene: THREE.Object3D) => {
  const out: THREE.Object3D[] = [];
  scene.traverseVisible((o) => { if (typeof o.userData[NPC_TOKEN] === 'number') out.push(o); });
  return out;
};
const tokenOf = (o: THREE.Object3D | null): number | null => (!o ? null : typeof o.userData[NPC_TOKEN] === 'number' ? o.userData[NPC_TOKEN] as number : tokenOf(o.parent));

/** Where `x`, `y` on the screen is, the map drawn in `box`; null where the ground isn't under it, as above the horizon. */
export const spotAt = ({ camera, scene, decks = null }: MapDrawn, box: { left: number; top: number; width: number; height: number }, x: number, y: number): MapSpot | null => {
  const rc = new THREE.Raycaster();
  rc.setFromCamera(new THREE.Vector2(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2), camera);
  const tokens = tokensIn(scene);
  const hit = tokens.length ? rc.intersectObjects(tokens, true)[0] : undefined;
  let token = tokenOf(hit?.object ?? null);
  if (token === null) {
    let best = NEAR_PX;
    for (const o of tokens) {
      const p = o.getWorldPosition(new THREE.Vector3()).project(camera);
      const far = Math.hypot(box.left + ((p.x + 1) / 2) * box.width - x, box.top + ((1 - p.y) / 2) * box.height - y);
      if (p.z < 1 && far <= best) { best = far; token = tokenOf(o); }
    }
  }
  const ground = landing(decks, rc.ray);
  // On a token with no ground behind it, where the token stands.
  const at = ground ?? tokens.find((o) => tokenOf(o) === token)?.getWorldPosition(new THREE.Vector3());
  return at ? { at: { tx: at.x, tz: at.z }, token } : null;
};
