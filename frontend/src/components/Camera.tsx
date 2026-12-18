import React, { useRef, useEffect } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';

import type { CameraTarget } from '../types';

const PAN_SPEED = 1.6;
const FORWARD_SPEED = 2.0;

const PAN_KEYS: Record<string, [number, number]> = {
  KeyW: [0, -1],
  KeyS: [0,  1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1,  0], ArrowRight: [1,  0],
};

const FORWARD_KEYS: Record<string, number> = {
  ArrowUp: -1,
  ArrowDown: 1,
};

const ALL_HANDLED = new Set([...Object.keys(PAN_KEYS), ...Object.keys(FORWARD_KEYS)]);

export function KeyboardPan({ active }: { active: boolean }) {
  const { controls } = useThree();
  const keys = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!active) { keys.current.clear(); return; }
    const isTyping = () => { const t = document.activeElement?.tagName; return t === 'INPUT' || t === 'TEXTAREA' || (document.activeElement as HTMLElement)?.isContentEditable; };
    const down = (e: KeyboardEvent) => { if (ALL_HANDLED.has(e.code) && !isTyping()) { e.preventDefault(); keys.current.add(e.code); } };
    const up    = (e: KeyboardEvent) => keys.current.delete(e.code);
    const blur  = () => keys.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('focusin', blur);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('focusin', blur); keys.current.clear(); };
  }, [active]);

  useFrame(() => {
    if (!active || !controls || keys.current.size === 0) return;

    let dx = 0, dy = 0, fwd = 0;
    keys.current.forEach(code => {
      const p = PAN_KEYS[code]; if (p) { dx += p[0]; dy += p[1]; }
      const f = FORWARD_KEYS[code]; if (f) fwd += f;
    });

    const len = Math.hypot(dx, dy);
    if (len > 0) (controls as any).truck((dx / len) * PAN_SPEED, (dy / len) * PAN_SPEED, true);
    if (fwd !== 0) (controls as any).forward(-(fwd / Math.abs(fwd)) * FORWARD_SPEED, true);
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

export function CursorPivotControls() {
  const { camera, controls, raycaster, pointer, scene } = useThree();

  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      // Rotate on left or right click
      if ((e.button === 0 || e.button === 2) && controls && (controls as any).setOrbitPoint) {
        const x = (e.clientX / window.innerWidth) * 2 - 1;
        const y = -(e.clientY / window.innerHeight) * 2 + 1;
        const mouse = new THREE.Vector2(x, y);
        raycaster.setFromCamera(mouse, camera);
        const intersects = raycaster.intersectObjects(scene.children, true);
        if (intersects.length > 0) {
          const point = intersects[0].point;
          (controls as any).setOrbitPoint(point.x, point.y, point.z);
        }
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [camera, pointer, raycaster, scene, controls]);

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
            if (typeof (controls as any).getTarget === 'function') {
                (controls as any).getTarget(initialTarget.current);
            } else if ((controls as any).target) {
                initialTarget.current.copy((controls as any).target);
            }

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
