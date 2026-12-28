import React, { useRef, useEffect } from 'react';
import * as THREE from 'three';
import { battleSpeed, CITY_CAMERA, citySpeed, EYES, grabHeight, groundUnder, keyMove, LOOK, lookPoint, LOWEST, mapControls, MOVE_KEYS, NEAREST, onFoot, RUN, WALK, type Around, type Foot } from '../utils/cameraMoves';
import { deckAt, type Spot } from '../utils/decks';
import type { TokenPath } from '../utils/tokenMoves';
import { useFrame, useThree } from '@react-three/fiber';
import { typingIn } from '../utils/keyboardPan';

import type { CameraTarget } from '../types';

/** Which of the keys that move the camera are held down, and Shift, while `active`. */
function useHeldKeys(active: boolean, onTakeOver?: () => void) {
  const keys = useRef<Set<string>>(new Set());
  const takeOver = useRef(onTakeOver);
  useEffect(() => { takeOver.current = onTakeOver; });

  useEffect(() => {
    const held = keys.current;
    if (!active) { held.clear(); return; }
    const isTyping = () => typingIn(document.activeElement);
    // With Ctrl, Alt or the Windows key it is the browser's: Ctrl+S, Ctrl+D.
    const down = (e: KeyboardEvent) => { if (e.key === 'Shift') held.add('Shift'); if (MOVE_KEYS[e.code] && !e.ctrlKey && !e.altKey && !e.metaKey && !isTyping()) { e.preventDefault(); if (!held.has(e.code)) takeOver.current?.(); held.add(e.code); } };
    const up    = (e: KeyboardEvent) => held.delete(e.key === 'Shift' ? 'Shift' : e.code);
    const blur  = () => held.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('focusin', blur);
    // A key let go in another window is never told here, and moved the map for good.
    window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('focusin', blur); window.removeEventListener('blur', blur); held.clear(); };
  }, [active]);
  return keys;
}

/** WASD and the arrow keys: across the ground of the city, or of a battle map. `onTakeOver` when a key takes the camera from a ZOOM TO. */
export function KeyboardPan({ active, onTakeOver }: { active: boolean; onTakeOver?: () => void }) {
  const keys = useHeldKeys(active, onTakeOver);

  useFrame(({ camera, size, controls }, delta) => {
    const c = mapControls(controls);
    if (!active || !c) return;
    const move = keyMove(keys.current);
    if (!move) return;
    // By the time that passed, not by the frame, or a faster screen moves faster.
    const time = Math.min(delta, 0.1);
    if ((camera as THREE.OrthographicCamera).isOrthographicCamera) {
      const step = battleSpeed(size, camera.zoom) * time;
      c.truck(move.right * step, -move.forward * step, true);
    } else {
      const step = citySpeed(camera.position.y) * time;
      if (move.right) c.truck(move.right * step, 0, true);
      if (move.forward) c.forward(move.forward * step, true);
    }
  });

  return null;
}

export const GlobalCameraCapture = () => {
  const { camera } = useThree();
  useEffect(() => {
    (window as any).globalCamera = camera;
  }, [camera]);
  return null;
};

const GROUND = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
/** How long the map glides on once let go, as the time its speed takes to fall to about a third. */
const GLIDE = 0.12;

/**
 * The mouse on the city map. What is under it is what a drag moves, a turn turns around and the wheel goes toward.
 *
 * Only a press on the map itself: a button or a window in front of it is not the map (until 2026-12-24 it was, so pressing ◎ made the camera
 * turn around whatever was behind the button, and the zoom then missed by the width of the screen or more).
 */
export function CursorPivotControls({ onTakeOver }: { onTakeOver?: () => void }) {
  const { camera, controls, raycaster, scene, gl } = useThree();
  /** The place on the map being dragged, and where the mouse has it now. */
  const held = useRef<{ at: THREE.Vector3; x: number; y: number } | null>(null);
  const speed = useRef(new THREE.Vector3());
  const takeOver = useRef(onTakeOver);
  useEffect(() => { takeOver.current = onTakeOver; });

  useEffect(() => {
    const canvas = gl.domElement;
    const c = mapControls(controls);
    if (!c) return;
    let wheeled = -Infinity;

    const under = (e: MouseEvent) => {
      aim(raycaster, camera, canvas, e.clientX, e.clientY);
      const hit = raycaster.intersectObjects(scene.children, true).find(({ object }) => object.visible && (object as THREE.Mesh).isMesh);
      return hit?.point ?? raycaster.ray.intersectPlane(GROUND, new THREE.Vector3());
    };
    /** Too near or too far for the controls, which would jump. */
    const inReach = (far: number) => far > NEAREST && far < c.maxDistance;
    /** Turn around what is under the mouse. Nothing moves on the screen. */
    const pivot = (e: MouseEvent) => {
      const point = under(e);
      if (point && inReach(point.distanceTo(camera.position))) c.setOrbitPoint(point.x, point.y, point.z);
      return point;
    };
    /**
     * Zoom by the way to what is under the mouse, or the wheel crept beside something near clicked before. Set straight ahead of the
     * camera, as deep as that place: the wheel then comes to rest right over it, where a point off to the side let it by, under the ground.
     */
    const reach = (e: MouseEvent) => {
      const point = under(e);
      if (!point) return;
      const { x, y, z } = camera.position;
      const deep = point.sub(camera.position).dot(camera.getWorldDirection(new THREE.Vector3()));
      if (!inReach(deep)) return;
      const ahead = lookPoint(camera, deep);
      c.setFocalOffset(0, 0, 0, false);
      c.setLookAt(x, y, z, ahead.x, ahead.y, ahead.z, false);
      // Settled now, or the change of distance is taken for part of the zoom.
      c.update(0);
    };
    const down = (e: PointerEvent) => {
      if (!c.enabled) return;
      takeOver.current?.();
      speed.current.set(0, 0, 0);
      // The middle button zooms, as the wheel does.
      if (e.button === 1) { reach(e); return; }
      const point = pivot(e);
      if (e.button !== 0 || e.pointerType === 'touch') return;
      aim(raycaster, camera, canvas, e.clientX, e.clientY);
      held.current = { at: groundUnder(raycaster.ray, grabHeight(point?.y ?? 0, camera.position.y)), x: e.clientX, y: e.clientY };
    };
    const move = (e: PointerEvent) => {
      if (!held.current) return;
      if (e.buttons & 1) { held.current.x = e.clientX; held.current.y = e.clientY; } else held.current = null;
    };
    const up = (e: PointerEvent) => { if (e.button === 0) held.current = null; };
    const stop = () => { held.current = null; speed.current.set(0, 0, 0); };
    const wheel = (e: WheelEvent) => {
      if (!c.enabled) return;
      // A pinch on a trackpad comes as a scroll with Ctrl, which the controls take for a zoom of the lens: nothing could undo it, and neither
      // ZOOM TO nor the stream knew of it. Sent on as a scroll.
      if (e.ctrlKey) {
        e.preventDefault(); e.stopPropagation();
        const pinch = Math.abs(e.deltaY) < 50 ? 6 : 1;
        canvas.dispatchEvent(new WheelEvent('wheel', { clientX: e.clientX, clientY: e.clientY, deltaY: e.deltaY * pinch, deltaMode: e.deltaMode, bubbles: true, cancelable: true }));
        return;
      }
      takeOver.current?.();
      speed.current.set(0, 0, 0);
      const now = performance.now();
      if (now - wheeled > 250) reach(e);
      wheeled = now;
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('blur', stop);
    return () => {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('wheel', wheel);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', stop);
      window.removeEventListener('blur', stop);
      stop();
    };
  }, [camera, raycaster, scene, controls, gl]);

  // Before the controls work the camera out (they run at -1), so the map is under the mouse in the very next picture.
  useFrame(({ camera, controls, raycaster, gl }, delta) => {
    const c = mapControls(controls);
    const drag = held.current;
    if (!drag && speed.current.lengthSq() < 0.01) return;
    // A token, a gizmo or a street being drawn has the mouse.
    if (!c?.enabled) { held.current = null; speed.current.set(0, 0, 0); return; }
    const step = new THREE.Vector3();
    if (drag) {
      camera.updateMatrixWorld();
      aim(raycaster, camera, gl.domElement, drag.x, drag.y);
      step.subVectors(drag.at, groundUnder(raycaster.ray, drag.at.y));
      if (delta > 0) speed.current.lerp(step.clone().divideScalar(delta), 0.5);
    } else {
      step.copy(speed.current).multiplyScalar(delta);
      speed.current.multiplyScalar(Math.exp(-delta / GLIDE));
    }
    const target = c.getTarget(new THREE.Vector3());
    c.moveTo(target.x + step.x, target.y, target.z + step.z, false);
  }, -2);

  return null;
}

/** Point the raycaster at what is under a place in the window. */
const aim = (raycaster: THREE.Raycaster, camera: THREE.Camera, canvas: HTMLElement, x: number, y: number) => {
  const box = canvas.getBoundingClientRect();
  raycaster.setFromCamera(new THREE.Vector2(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2), camera);
};

/** Keeps the city's camera out of the ground, however it was turned, dragged or zoomed. */
export function AboveGround() {
  useFrame(({ camera, controls }) => {
    const c = mapControls(controls);
    const under = LOWEST - camera.position.y;
    if (under <= 0 || !c) return;
    const target = c.getTarget(new THREE.Vector3());
    c.moveTo(target.x, target.y + under, target.z, false);
    c.update(0);
  });
  return null;
}

/** Where the city's camera was: kept while on a battle map, whose own camera takes the city's away. */
export type KeptView = { from: THREE.Vector3; to: THREE.Vector3 } | null;

/** Back from a battle map, the city is seen from where it was left, not from the start. */
export function KeepView({ keptRef }: { keptRef: React.RefObject<KeptView> }) {
  /** The controls put back already. A camera of its own makes them anew. */
  const back = useRef<unknown>(null);
  useFrame(({ camera, controls }) => {
    const c = mapControls(controls);
    if (camera.name !== CITY_CAMERA || c?.camera !== camera) return;
    if (back.current !== c) {
      back.current = c;
      if (keptRef.current) { const { from, to } = keptRef.current; c.setLookAt(from.x, from.y, from.z, to.x, to.y, to.z, false); c.update(0); }
    }
    keptRef.current = { from: camera.position.clone(), to: lookPoint(camera, c.distance) };
  });
  return null;
}

/** How often a place on the way is noted, as far apart as they are played back (Rhombuses.tsx), and how often they are told. */
const NOTED = 0.08, TOLD = 0.4;

/**
 * The city at eye level, from `from`: the same keys walk, with Shift faster, the mouse looks around, Esc ends it. KeepView has the view from
 * before. A right-click frees the mouse, to click things on the map and open windows, and another on the map takes it back. While it is free, and
 * where the browser won't give it (a moment after Esc it doesn't), a drag looks around, but not with a token in hand (`dragging`).
 * `onMoved` with the way gone since the last time, a few times a second. `token` is the one they walk as: moved by someone else, they go along.
 */
export function CameraOnFoot({ from, onMoved, onEnd, token, socket, dragging, ...around }: Around & {
  from: Spot; onMoved?: (way: Spot[]) => void; onEnd: () => void; dragging?: boolean; token?: number; socket?: { on: (e: string, f: (p: TokenPath) => void) => unknown; off: (e: string, f: (p: TokenPath) => void) => unknown } | null;
}) {
  const { gl, pointer } = useThree();
  const keys = useHeldKeys(true);
  const at = useRef<(Foot & { eyes: number }) | null>(null);
  const decks = useRef(around.decks);
  useEffect(() => { decks.current = around.decks; });
  /** Which way they look: around, and up or down. Set from the camera the first time. */
  const look = useRef<{ yaw: number; pitch: number } | null>(null);
  const end = useRef(onEnd), tell = useRef(onMoved), inHand = useRef(dragging);
  useEffect(() => { end.current = onEnd; tell.current = onMoved; inHand.current = dragging; });
  /** The way since it was last told, and the time since the last place on it and since then. */
  const way = useRef<{ spots: Spot[]; last: Spot; noted: number; told: number }>({ spots: [], last: from, noted: 0, told: 0 });
  const tellWay = () => { const w = way.current; w.told = 0; if (w.spots.length) { const { spots } = w; w.spots = []; tell.current?.(spots); } };
  const note = ({ x, z }: Spot) => { const w = way.current; w.noted = 0; if (x !== w.last.x || z !== w.last.z) { w.last = { x, z }; w.spots.push(w.last); } };

  useEffect(() => {
    if (!socket) return;
    const moved = ({ id, waypoints }: TokenPath) => {
      const to = waypoints?.at(-1);
      if (id !== token || !to || !at.current) return;
      at.current = { ...at.current, x: to.x, z: to.z, floor: deckAt(decks.current, to.x, to.z) ?? 0 };
      way.current = { spots: [], last: { x: to.x, z: to.z }, noted: 0, told: 0 };
    };
    socket.on('rhombusPath', moved);
    return () => { socket.off('rhombusPath', moved); };
  }, [socket, token]);

  /** Still at eye level: the browser may take a moment to give the mouse. */
  const here = useRef(false);
  useEffect(() => {
    const canvas = gl.domElement;
    let held: { x: number; y: number } | null = null;
    let had = false;
    here.current = true;
    const ours = () => document.pointerLockElement === canvas;
    const take = async () => {
      try { await canvas.requestPointerLock?.(); } catch { /* A drag looks around then. */ }
      if (!here.current && ours()) document.exitPointerLock();
    };
    const turn = (yaw: number, pitch: number) => {
      if (look.current) look.current = { yaw: look.current.yaw + yaw, pitch: THREE.MathUtils.clamp(look.current.pitch + pitch, -1.4, 1.4) };
    };
    const leave = () => { if (at.current) note(at.current); tellWay(); end.current(); };
    // Esc gives the mouse back and is not told as a key. The browser may also say it is no one's just before it is ours.
    const changed = () => {
      // A ping (CursorPing.tsx) then goes to the middle of the view.
      if (ours()) { had = true; pointer.set(0, 0); } else if (had) leave();
    };
    const free = () => { had = false; document.exitPointerLock(); };
    // Heard before the map, which would take it for a click where the mouse was last seen. By the button: there is no `contextmenu` with the mouse taken.
    const locked = (e: MouseEvent) => {
      const right = e.type === 'pointerup' && e.button === 2;
      if (ours()) {
        e.preventDefault(); e.stopPropagation();
        if (e.type === 'pointermove') turn(-e.movementX * LOOK, -e.movementY * LOOK);
        if (right) free();
      } else if (e.target instanceof Node && canvas.parentElement?.contains(e.target)) {
        if (e.type === 'contextmenu') e.preventDefault();
        if (right) take();
      }
    };
    const down = (e: PointerEvent) => { if (e.button === 0) held = { x: e.clientX, y: e.clientY }; };
    const move = (e: PointerEvent) => {
      if (!held) return;
      if (!e.buttons || inHand.current) { held = null; return; }
      // The width of the map is a half turn.
      const each = Math.PI / (canvas.getBoundingClientRect().width || 1);
      turn((e.clientX - held.x) * each, (e.clientY - held.y) * each);
      held = { x: e.clientX, y: e.clientY };
    };
    const up = () => { held = null; };
    // Before the windows hear it, which close with it.
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !typingIn(document.activeElement)) { e.preventDefault(); leave(); } };
    const mouse = ['pointermove', 'pointerdown', 'pointerup', 'click', 'dblclick', 'contextmenu'] as const;
    mouse.forEach((type) => window.addEventListener(type, locked, true));
    document.addEventListener('pointerlockchange', changed);
    take();
    canvas.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('keydown', key, true);
    return () => {
      here.current = false;
      mouse.forEach((type) => window.removeEventListener(type, locked, true));
      document.removeEventListener('pointerlockchange', changed);
      if (ours()) document.exitPointerLock();
      canvas.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('keydown', key, true);
    };
  }, [gl, pointer]);

  // After the controls work the camera out (they run at -1), before anything reads it.
  useFrame(({ camera, controls }, delta) => {
    const c = mapControls(controls);
    if (!c) return;
    if (!at.current) { const floor = deckAt(around.decks, from.x, from.z) ?? 0; at.current = { x: from.x, z: from.z, floor, eyes: floor + EYES }; }
    if (!look.current) { const ahead = camera.getWorldDirection(new THREE.Vector3()); look.current = { yaw: Math.atan2(-ahead.x, -ahead.z), pitch: 0 }; }
    const { yaw, pitch } = look.current;
    const time = Math.min(delta, 0.1), move = keyMove(keys.current);
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    let foot: Foot = at.current;
    const pace = (keys.current.has('Shift') ? RUN : WALK) * time;
    if (move) foot = onFoot(foot, (move.right * cos - move.forward * sin) * pace, (-move.right * sin - move.forward * cos) * pace, around);
    const eyes = THREE.MathUtils.damp(at.current.eyes, foot.floor + EYES, 12, time);
    at.current = { ...foot, eyes };
    const w = way.current;
    if ((w.noted += delta) >= NOTED) note(foot);
    if ((w.told += delta) >= TOLD) tellWay();
    // As far ahead as the controls may be from what they look at.
    const [level, far] = [Math.cos(pitch) * 10, Math.sin(pitch) * 10];
    c.setFocalOffset(0, 0, 0, false);
    c.setLookAt(foot.x, eyes, foot.z, foot.x - sin * level, eyes + far, foot.z - cos * level, false);
    c.update(0);
  }, -0.5);

  return null;
}

export function CameraController({ target, onComplete }: { target: CameraTarget | null, onComplete: () => void }) {
    const { camera, controls, size } = useThree();
    const startTime = useRef<number | null>(null);
    const initialPos = useRef<THREE.Vector3>(new THREE.Vector3());
    const initialTarget = useRef<THREE.Vector3>(new THREE.Vector3());
    const destPos = useRef<THREE.Vector3>(new THREE.Vector3());
    const destTarget = useRef<THREE.Vector3>(new THREE.Vector3());
    const currentPos = useRef<THREE.Vector3>(new THREE.Vector3());
    const currentTarget = useRef<THREE.Vector3>(new THREE.Vector3());
    const moveDir = useRef<THREE.Vector3>(new THREE.Vector3());
    const panAxis = useRef<THREE.Vector3>(new THREE.Vector3());
    const upVec = useRef<THREE.Vector3>(new THREE.Vector3(0, 1, 0));
    const distanceRef = useRef<number>(0);
    const isSetup = useRef<boolean>(false);

    useEffect(() => {
        isSetup.current = false;
        startTime.current = null;
    }, [target]);

    useFrame((state) => {
        if (!target || !controls || !(camera as any).fov) return;
        
        if (!isSetup.current) {
            isSetup.current = true;
            startTime.current = state.clock.elapsedTime;
            
            // 1. Store initial state
            initialPos.current.copy(camera.position);
            initialTarget.current.copy(lookPoint(camera, (controls as any).distance ?? 100));
            // After a click on the map the camera stands off to the side of what it turns around. Kept, the flight ended that far off the place.
            (controls as any).setFocalOffset?.(0, 0, 0, false);

            // 2. Compute exact mathematical framing distance
            const [tx, ty, tz] = target.pos;
            destTarget.current.set(tx, ty, tz);
            
            // Radius of the object's bounding sphere
            const radius = Math.max(15, target.size * 1.5);
            
            // Calculate distance needed to fit radius in FOV
            const fov = (camera as any).fov * (Math.PI / 180);
            const aspect = size.width / size.height;
            let fitDistance = radius / Math.sin(fov / 2);
            
            // If window is tall and narrow, increase distance to prevent cropping sides
            if (aspect < 1) {
                fitDistance = fitDistance / aspect;
            }

            // A slight offset keeps the overhead direction distinct from camera up.
            const direction = target.overhead
                ? new THREE.Vector3(0, 1, 0.001).normalize()
                : new THREE.Vector3(0.5, 0.7071, 0.5).normalize();
            
            // Dest position is exactly the target center + offset direction * fitDistance
            destPos.current.copy(destTarget.current).add(direction.multiplyScalar(fitDistance));
            if (target.from) destPos.current.set(...target.from);

            distanceRef.current = initialPos.current.distanceTo(destPos.current);
        }

        if (startTime.current === null) return;

        const duration = 2.0; 
        const elapsed = state.clock.elapsedTime - startTime.current;
        const progress = Math.min(1, elapsed / duration);
        
        // Smooth easing
        const t = progress < 0.5 ? 4 * progress * progress * progress : 1 - Math.pow(-2 * progress + 2, 3) / 2;

        // 1. Linear interpolation for basic path
        currentPos.current.lerpVectors(initialPos.current, destPos.current, t);
        
        // 2. Add an "Arc" (Swoop up in the middle)
        const arcHeight = distanceRef.current * 0.25;
        const swoop = Math.sin(t * Math.PI) * arcHeight;
        currentPos.current.y += swoop;

        // 3. Add a "Pan" (Horizontal curve)
        moveDir.current.subVectors(destPos.current, initialPos.current).normalize();
        if (moveDir.current.lengthSq() > 0.001) {
            panAxis.current.copy(upVec.current).cross(moveDir.current).normalize();
            const panAmount = Math.sin(t * Math.PI) * (distanceRef.current * 0.4);
            currentPos.current.add(panAxis.current.multiplyScalar(panAmount));
        }

        // Apply to camera and controls
        currentTarget.current.lerpVectors(initialTarget.current, destTarget.current, t);
        
        if (typeof (controls as any).setLookAt === 'function') {
            (controls as any).setLookAt(
                currentPos.current.x, currentPos.current.y, currentPos.current.z, 
                currentTarget.current.x, currentTarget.current.y, currentTarget.current.z, 
                false
            );
        } else {
            camera.position.copy(currentPos.current);
            camera.lookAt(currentTarget.current);
            if ((controls as any).target) (controls as any).target.copy(currentTarget.current);
        }
        
        // Force sync controls to prevent internal tweening conflicts
        (controls as any).update(0);

        if (progress >= 1) {
            isSetup.current = false;
            startTime.current = null;
            onComplete();
        }
    });

    return null;
  }
