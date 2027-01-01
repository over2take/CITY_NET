import * as THREE from 'three';
import { CameraControlsImpl } from '@react-three/drei';
import { BATTLE_CONTROLS, CITY_CONTROLS } from '../utils/cameraMoves';

// The canvas as Camera.tsx and Streamer.tsx see it, without a screen to draw on: a real camera and the real controls, and the frames run by
// hand, in the order the canvas runs them.

type Frame = (state: object, delta: number) => void;

export const makeView = ({ flat = false, width = 1600, height = 900, name = 'city-camera' } = {}) => {
  const canvas = document.createElement('canvas');
  const box = document.createElement('div');
  box.append(canvas);
  document.body.append(box);
  const rect = { left: 0, top: 0, x: 0, y: 0, right: width, bottom: height, width, height, toJSON: () => '' };
  for (const el of [canvas, box]) el.getBoundingClientRect = () => rect as DOMRect;
  const scene = new THREE.Scene();
  let camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  if (flat) {
    camera = new THREE.OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 0.1, 1000);
    camera.up.set(0, 0, -1);
    camera.position.set(0, 100, 0);
    camera.zoom = 2;
    camera.updateProjectionMatrix();
  } else {
    camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 2000);
    camera.position.set(0, 200, 250);
  }
  camera.name = name;
  CameraControlsImpl.install({ THREE });
  const controls = new CameraControlsImpl(camera, box);
  Object.assign(controls, flat ? BATTLE_CONTROLS : CITY_CONTROLS);
  controls.update(0);
  const frames: { run: Frame; order: number }[] = [];
  const state = { camera, controls, scene, size: { width, height }, gl: { domElement: canvas }, raycaster: new THREE.Raycaster(), pointer: new THREE.Vector2(), clock: { elapsedTime: 0 } };
  return {
    ...state, state, frames, canvas,
    /** So many seconds of the canvas running, at so many frames a second. */
    run: (seconds: number, rate = 60) => {
      for (let i = 0; i < Math.round(seconds * rate); i++) {
        state.clock.elapsedTime += 1 / rate;
        const order = [...frames, { run: (_: object, d: number) => { controls.update(d); }, order: -1 }].sort((a, b) => a.order - b.order);
        for (const f of order) f.run(state, 1 / rate);
        camera.updateMatrixWorld();
      }
    },
    /** Where a place on the map is on the screen, in pixels right of and below its middle. */
    seen: (p: THREE.Vector3 | number[]) => {
      camera.updateMatrixWorld();
      const at = (Array.isArray(p) ? new THREE.Vector3().fromArray(p) : p.clone()).project(camera);
      return [at.x * width / 2, -at.y * height / 2];
    },
    /** The ground under a place on the screen. */
    under: (x: number, y: number) => {
      camera.updateMatrixWorld();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2((x / width) * 2 - 1, 1 - (y / height) * 2), camera);
      return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3())!;
    },
  };
};
export type View = ReturnType<typeof makeView>;
