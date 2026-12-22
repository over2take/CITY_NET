import { useRef, useState, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { DASH, startDash } from '../utils/tokenDash';
import { flightMs, flown, scaleToSee } from '../utils/attackSight';

// ─── Attack animations ────────────────────────────────────────────────────────
// Rendered inside the Canvas. App.tsx pushes entries into the queue from
// attackResult socket events; each entry plays once and removes itself.
//
// Hit (melee):  the attacker's token dashes in (utils/tokenDash.ts), a red arc sweeps across the target, which wiggles, and it goes back.
// Hit (ranged): amber projectile flies attacker → target, then wiggle.
// Miss:         taunt text floats up from the target and fades.

export interface AttackAnimationEntry {
  id: string;
  hit: boolean;
  attackType: 'melee' | 'ranged';
  attackerPos: { x: number; z: number } | null;
  /** The attacker's token, where they have one on the target's map. */
  attackerToken?: number | null;
  targetPos: { x: number; z: number };
  targetId: number;
  isBattleMap: boolean;
}

const MISS_STRINGS = [
  'MISS!', 'DODGED!', 'BLOCKED!', 'DEFLECTED!', 'PARRIED!', 'EVADED!',
  'RESISTED!', 'ABSORBED!', 'GLANCING BLOW!', 'TOO SLOW!', 'NOT A SCRATCH!', 'CLOSE ONE!',
];

// Prefer the live on-screen position (rhombuses lerp toward their server
// position, so the registry is where the mesh actually is right now).
const liveTargetPos = (targetId: number, fallback: { x: number; z: number }) => {
  const live = (window as any).activeRhombuses?.[targetId];
  return live ? { x: live.x, z: live.z } : fallback;
};

/** Whether a token is on this screen now. */
const isDrawn = (id: number | null | undefined): id is number => typeof id === 'number' && !!(window as unknown as { activeRhombuses?: Record<number, { x: number; z: number }> }).activeRhombuses?.[id];

const triggerWiggle = (targetId: number) => {
  if (!(window as any).rhombusWiggles) (window as any).rhombusWiggles = {};
  (window as any).rhombusWiggles[targetId] = Date.now();
};

// ─── Melee swipe ──────────────────────────────────────────────────────────────
// The attacker's token, where it is on this screen, runs up first; then a flat red arc sweeps ~200° across the target over 350ms while
// fading. With no token to run, the arc comes at once.

/** The least of the way to the eye the arc and the shot are drawn, so both show zoomed out (utils/attackSight.ts). */
const ARC_SEEN = 0.025;
const SHOT_SEEN = 0.008;

function MeleeSwipe({ entry, onDone }: { entry: AttackAnimationEntry; onDone: () => void }) {
  const groupRef = useRef<THREE.Group>(null);
  const matRef = useRef<THREE.MeshBasicMaterial>(null);
  const start = useRef<number | null>(null);
  const done = useRef(false);

  useFrame(({ camera }) => {
    if (done.current) return;
    const pos = liveTargetPos(entry.targetId, entry.targetPos);
    if (start.current === null) {
      start.current = performance.now();
      if (isDrawn(entry.attackerToken)) {
        startDash(entry.attackerToken, pos, entry.isBattleMap, Date.now());
        start.current += DASH.out;
      }
    }
    const t = (performance.now() - start.current) / DASH.strike;
    if (groupRef.current) groupRef.current.visible = t >= 0;
    if (t < 0) return;

    if (groupRef.current) {
      groupRef.current.position.set(pos.x, 4, pos.z);
      groupRef.current.scale.setScalar(scaleToSee(5.5, camera.position.distanceTo(groupRef.current.position), ARC_SEEN));
      // Sweep: fast-out easing across the target
      const ease = 1 - Math.pow(1 - Math.min(1, t), 3);
      groupRef.current.rotation.y = -1.2 + ease * 3.5;
    }
    if (matRef.current) {
      matRef.current.opacity = t < 0.6 ? 0.9 : 0.9 * Math.max(0, 1 - (t - 0.6) / 0.4);
    }
    if (t >= 1) {
      done.current = true;
      triggerWiggle(entry.targetId);
      onDone();
    }
  });

  return (
    <group ref={groupRef}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.5, 5.5, 24, 1, 0, Math.PI * 0.65]} />
        <meshBasicMaterial ref={matRef} color="#ff4444" transparent opacity={0.9} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
    </group>
  );
}

// ─── Ranged projectile ────────────────────────────────────────────────────────
// Amber sphere flies attacker → target with a slight arc, longer over a long way (utils/attackSight.ts), then wiggle.

/** The shot's color. A mesh can't read a theme's variable, as the swipe's red: it was drawn white. */
const AMBER = '#ffaa00';

function RangedProjectile({ entry, onDone }: { entry: AttackAnimationEntry; onDone: () => void }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const start = useRef<number | null>(null);
  const done = useRef(false);
  // Missing attacker rhombus (no beacon placed): fall back to a short drop from above.
  const [from] = useState(() => {
    const at = entry.attackerPos ?? { x: entry.targetPos.x, z: entry.targetPos.z - 30 };
    return isDrawn(entry.attackerToken) ? liveTargetPos(entry.attackerToken, at) : at;
  });

  const radius = entry.isBattleMap ? 1.2 : 0.6;

  useFrame(({ camera }) => {
    if (done.current) return;
    if (start.current === null) start.current = performance.now();
    const to = liveTargetPos(entry.targetId, entry.targetPos);
    const t = Math.min(1, (performance.now() - start.current) / flightMs(Math.hypot(to.x - from.x, to.z - from.z)));
    const way = flown(t);
    if (meshRef.current) {
      meshRef.current.position.x = THREE.MathUtils.lerp(from.x, to.x, way);
      meshRef.current.position.z = THREE.MathUtils.lerp(from.z, to.z, way);
      // Parabolic arc: up to ~8 units at midpoint, launch/land at rhombus height
      meshRef.current.position.y = 3 + Math.sin(way * Math.PI) * 8;
      meshRef.current.scale.setScalar(scaleToSee(radius, camera.position.distanceTo(meshRef.current.position), SHOT_SEEN));
    }
    if (t >= 1) {
      done.current = true;
      triggerWiggle(entry.targetId);
      onDone();
    }
  });

  return (
    <mesh ref={meshRef} position={[from.x, 3, from.z]}>
      <sphereGeometry args={[radius, 12, 12]} />
      <meshBasicMaterial color={AMBER} />
    </mesh>
  );
}

// ─── Miss text ────────────────────────────────────────────────────────────────
// A random taunt floats up from the target and fades over 1.2s.

function MissText({ entry, onDone }: { entry: AttackAnimationEntry; onDone: () => void }) {
  const groupRef = useRef<THREE.Group>(null);
  const start = useRef<number | null>(null);
  const done = useRef(false);
  const [opacity, setOpacity] = useState(1);
  const text = useMemo(() => MISS_STRINGS[Math.floor(Math.random() * MISS_STRINGS.length)], []);

  useFrame(() => {
    if (done.current) return;
    if (start.current === null) start.current = performance.now();
    const t = (performance.now() - start.current) / 1200;

    const pos = liveTargetPos(entry.targetId, entry.targetPos);
    if (groupRef.current) {
      groupRef.current.position.set(pos.x, 5 + t * 8, pos.z);
    }
    setOpacity(Math.max(0, 1 - t * t));
    if (t >= 1) {
      done.current = true;
      onDone();
    }
  });

  return (
    <group ref={groupRef} position={[entry.targetPos.x, 5, entry.targetPos.z]}>
      <Html center zIndexRange={[200, 0]} style={{ pointerEvents: 'none', userSelect: 'none' }}>
        <div style={{
          color: '#cccccc', fontFamily: 'monospace', fontWeight: 'bold', fontSize: '16px',
          letterSpacing: '2px', whiteSpace: 'nowrap', opacity,
          textShadow: '0 0 6px rgba(0,0,0,0.9), 1px 1px 2px #000',
        }}>
          {text}
        </div>
      </Html>
    </group>
  );
}

// ─── Queue renderer ───────────────────────────────────────────────────────────

export function AttackAnimations({ animations, onComplete }: {
  animations: AttackAnimationEntry[];
  onComplete: (id: string) => void;
}) {
  return (
    <>
      {animations.map(entry => {
        if (!entry.hit) return <MissText key={entry.id} entry={entry} onDone={() => onComplete(entry.id)} />;
        if (entry.attackType === 'ranged') return <RangedProjectile key={entry.id} entry={entry} onDone={() => onComplete(entry.id)} />;
        return <MeleeSwipe key={entry.id} entry={entry} onDone={() => onComplete(entry.id)} />;
      })}
    </>
  );
}
