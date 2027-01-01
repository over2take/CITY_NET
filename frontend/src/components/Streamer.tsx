import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { feedFov, feedZoom, lookPoint, mapControls, type Size } from '../utils/cameraMoves';
import type { DirectorState } from '../types';

/** The GM's city camera: where it is, a point it looks at, its angle of view and the size of the window it is seen in. */
interface CityPose { pos: number[]; lookAt: number[]; fov?: number; size?: Size }
/** And their battle map's: the middle of what is seen, its zoom, and that window. */
interface BattlePose { x: number; z: number; zoom: number; size?: Size }

/** How long the feed's camera takes over a move, in seconds: long enough to even out the steps poses come in, short enough to keep up. */
const FOLLOW = 0.1;
const GLIDE = 0.25;

// ─── Spectator side ───────────────────────────────────────────────────────────
// Drives the spectator camera from director state. The camera is always
// *animated toward* a goal via setLookAt(..., true), never snapped.

export function SpectatorCameraRig({ socket, controlsRef, directorState }: {
  socket: any;
  controlsRef: React.MutableRefObject<any>;
  directorState: DirectorState;
}) {
  const { cameraMode, target, letterbox } = directorState;
  const latest = useRef<CityPose | null>(null);
  /** The angle of view the feed has when it isn't the GM's. */
  const own = useRef<number | null>(null);

  // Mirror poses come some 30 times a second; handled outside React state, straight to the controls.
  useEffect(() => {
    latest.current = null;
    if (!socket || cameraMode !== 'mirror') return;
    const onPose = (msg: CityPose) => { if (msg?.pos && msg?.lookAt) latest.current = msg; };
    socket.on('streamerCamera', onPose);
    return () => { socket.off('streamerCamera', onPose); };
  }, [socket, cameraMode]);

  /** Go to a pose the short way round: without this, a turn past the back went all the way about, 354 degrees for 6. */
  const goTo = (pos: number[], lookAt: number[], time: number) => {
    const c = controlsRef.current;
    if (!c) return;
    c.smoothTime = time;
    c.setLookAt(pos[0], pos[1], pos[2], lookAt[0], lookAt[1], lookAt[2], true);
    c.normalizeRotations?.();
  };

  useFrame(({ camera, size }) => {
    const pose = latest.current;
    const lens = camera as THREE.PerspectiveCamera;
    own.current ??= lens.fov;
    if (cameraMode === 'locked' || (cameraMode === 'mirror' && !pose)) return;
    if (pose) goTo(pose.pos, pose.lookAt, FOLLOW);
    // All the GM sees, whatever the shape of the feed's window.
    const fov = pose?.fov && pose.size ? feedFov(pose.fov, pose.size, size, letterbox) : own.current;
    if (Math.abs(lens.fov - fov) > 0.001) { lens.fov = fov; lens.updateProjectionMatrix(); }
  });

  // Director target: glide there and hold.
  useEffect(() => {
    if (cameraMode !== 'director' || !target) return;
    goTo(target.pos, target.lookAt, GLIDE);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraMode, target, controlsRef]);

  return null;
}

// ─── Admin side ───────────────────────────────────────────────────────────────

/** At most this often, in milliseconds, while the camera moves. */
const EVERY = 33;
/** And this often while it doesn't, for a feed that has only just opened. */
const STILL = 1000;

/** Sends `pose` as it changes. Rounded, as a camera easing to a stop changes its last digits for a long while. */
const useSending = (socket: any, event: string, enabled: boolean, pose: (state: { camera: THREE.Camera; size: Size }) => object | null) => {
  const sent = useRef({ at: -Infinity, was: '' });
  useEffect(() => { sent.current = { at: -Infinity, was: '' }; }, [enabled, socket]);
  useFrame((state) => {
    if (!enabled || !socket) return;
    const now = performance.now(), since = now - sent.current.at;
    if (since < EVERY) return;
    const is = pose(state);
    if (!is) return;
    const words = JSON.stringify(is, (_, v) => (typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v));
    if (words === sent.current.was && since < STILL) return;
    sent.current = { at: now, was: words };
    socket.emit(event, is);
  });
};

const sizeOf = ({ width, height }: Size): Size => ({ width, height });

/**
 * In mirror mode, sends the admin's camera as it is on their screen. From the camera itself, never from the controls: after a click on the
 * map they turn around the place clicked, with the camera off to the side of it, and their own position leaves that out (until 2026-12-24
 * the feed was off by as much).
 */
export function AdminCameraBroadcaster({ socket, enabled }: { socket: any; enabled: boolean }) {
  useSending(socket, 'streamerCamera', enabled, ({ camera, size }) => {
    const lens = camera as THREE.PerspectiveCamera;
    if (!lens.isPerspectiveCamera) return null;
    return { pos: lens.position.toArray(), lookAt: lookPoint(lens, 200).toArray(), fov: lens.fov, size: sizeOf(size) } satisfies CityPose;
  });
  return null;
}

// ─── Battle map camera sync ───────────────────────────────────────────────────
// A battle map is seen from straight above, so its camera is only the middle of what is seen and a zoom.

export function AdminBattleMapBroadcaster({ socket, enabled }: { socket: any; enabled: boolean }) {
  useSending(socket, 'streamerBattleCamera', enabled, ({ camera, size }) => {
    const flat = camera as THREE.OrthographicCamera;
    if (!flat.isOrthographicCamera) return null;
    return { x: flat.position.x, z: flat.position.z, zoom: flat.zoom, size: sizeOf(size) } satisfies BattlePose;
  });
  return null;
}

export function SpectatorBattleMapRig({ socket, cameraMode, letterbox }: { socket: any; cameraMode: string; letterbox: boolean }) {
  const latest = useRef<BattlePose | null>(null);

  useEffect(() => {
    if (!socket) return;
    const onPose = (msg: BattlePose) => { latest.current = msg; };
    socket.on('streamerBattleCamera', onPose);
    return () => { socket.off('streamerBattleCamera', onPose); };
  }, [socket]);

  useFrame(({ controls, size }) => {
    const c = mapControls(controls);
    const pose = latest.current;
    if (cameraMode === 'locked' || !pose || !c || !(c.camera as THREE.OrthographicCamera).isOrthographicCamera) return;
    c.smoothTime = FOLLOW;
    c.moveTo(pose.x, 0, pose.z, true);
    c.zoomTo(pose.size ? feedZoom(pose.zoom, pose.size, size, letterbox) : pose.zoom, true);
  });

  return null;
}

// Computes a pleasant framing for an object: camera pulled back and up
// proportional to the object's size, looking at its center.
export function computeBroadcastFraming(loc: { x: number; y?: number; z: number; width: number; height: number; depth: number }) {
  const size = Math.max(loc.width, loc.height, loc.depth, 4);
  const dist = size * 6;
  const cy = (loc.y || 0) + loc.height / 2;
  return {
    pos: [loc.x + dist * 0.5, cy + dist * 0.75, loc.z + dist] as [number, number, number],
    lookAt: [loc.x, cy, loc.z] as [number, number, number],
  };
}
