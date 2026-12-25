import * as THREE from 'three';
import { landing, type Decks } from './decks';

// Where the middle of the screen meets the ground, for things made "here": a pasted structure, a new token, an NPC placed
// from the library. Moved out of AdminPanel so the NPC library can place at the same spot.

/** As much of the camera controls as this reads. */
export interface ViewControls {
  _camera?: THREE.Camera;
  camera?: THREE.Camera;
  getTarget?: (out: THREE.Vector3) => void;
}

/** The ground point under the middle of the view, { tx, tz }; 0, 0 with no controls. With `decks`, for a token, a raised road counts as ground. */
export const viewCenterOf = (controls: ViewControls | null | undefined, decks: Decks = null): { tx: number; tz: number } => {
  let tx = 0;
  let tz = 0;
  if (controls) {
    const camera = controls._camera || controls.camera;
    if (camera) {
      const rc = new THREE.Raycaster();
      rc.setFromCamera(new THREE.Vector2(0, 0), camera);
      const spot = landing(decks, rc.ray);
      tx = spot?.x ?? 0;
      tz = spot?.z ?? 0;
    } else if (controls.getTarget) {
      const t = new THREE.Vector3();
      controls.getTarget(t);
      tx = t.x;
      tz = t.z;
    }
  }
  return { tx, tz };
};
