import { useEffect, useRef, useState, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { DASH, dashOffset, startDash } from '../utils/tokenDash';
import { stretchOver } from '../utils/attackSight';
import { drawAttack, type Spot } from '../utils/attackDraw';
import { animationOf, colorOf } from '../sheets/attackPlays';

// ─── Attack animations ────────────────────────────────────────────────────────
// Rendered inside the Canvas. App.tsx pushes entries into the queue from
// attackResult socket events; each entry plays once and removes itself.
//
// Hit:  the weapon's animation (sheets/attackPlays.ts), from the attacker to the target, which wiggles. A melee attacker's token dashes in
//       first and goes back after (utils/tokenDash.ts). Drawn flat over the map by what draws the builder's PREVIEW (utils/attackDraw.ts),
//       following both tokens, and never too small to see however far out the map is.
// Miss: taunt text floats up from the target and fades.

export interface AttackAnimationEntry {
  id: string;
  hit: boolean;
  attackType: 'melee' | 'ranged';
  /** Which animation, and the weapon's first damage type for its color; unsaid (a built-in game, a plain d20), as its way starts. */
  animation?: string | null;
  damageType?: string | null;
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

interface Place { x: number; y?: number; z: number }
const registry = window as unknown as { activeRhombuses?: Record<number, Place>; rhombusWiggles?: Record<number, number> };

/** Where a token is on this screen now, or undefined (tokens slide toward their server position, so this is where the mesh is). */
const drawnAt = (id: number | null | undefined): Place | undefined => (typeof id === 'number' ? registry.activeRhombuses?.[id] : undefined);
// Prefer the live on-screen position.
const liveTargetPos = (targetId: number, fallback: { x: number; z: number }): Place => drawnAt(targetId) ?? fallback;

const triggerWiggle = (targetId: number) => { (registry.rhombusWiggles ??= {})[targetId] = Date.now(); };

// ─── Hits ─────────────────────────────────────────────────────────────────────

/** A token's height off the map where it isn't drawn, and about its size, on the city map and on a battle map. */
const UP = 3;
const SIZE = { map: 5, battle: 8 };
/** The least and most a token's size counts as on screen, in pixels. */
const SEEN = { least: 14, most: 70 };

function HitLayer({ entries, onDone }: { entries: AttackAnimationEntry[]; onDone: (id: string) => void }) {
  const gl = useThree((s) => s.gl);
  const started = useRef(new Map<string, number>());
  const paper = useRef<HTMLCanvasElement | null>(null);
  const spot = useMemo(() => new THREE.Vector3(), []);

  // A clear sheet over the map, under every window; it takes no clicks.
  useEffect(() => {
    const over = document.createElement('canvas');
    over.dataset.testid = 'attack-layer';
    Object.assign(over.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none' });
    gl.domElement.parentElement?.appendChild(over);
    paper.current = over;
    return () => { over.remove(); paper.current = null; };
  }, [gl]);

  useFrame(({ camera, size, viewport }) => {
    const now = performance.now();
    const over = paper.current;
    const c = over?.getContext('2d') ?? null;
    if (over && c) {
      const [w, h] = [Math.round(size.width * viewport.dpr), Math.round(size.height * viewport.dpr)];
      if (over.width !== w || over.height !== h) { over.width = w; over.height = h; }
      c.setTransform(viewport.dpr, 0, 0, viewport.dpr, 0, 0);
      c.clearRect(0, 0, size.width, size.height);
    }
    /** Where a place on the map is on the screen; null behind the viewer. */
    const onScreen = (p: Place, aside = 0): Spot | null => {
      spot.set(p.x, p.y ?? UP, p.z);
      if (aside) spot.addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), aside);
      spot.project(camera);
      return spot.z > 1 ? null : { x: ((spot.x + 1) / 2) * size.width, y: ((1 - spot.y) / 2) * size.height };
    };

    for (const entry of entries) {
      const plays = animationOf(entry.animation, entry.attackType);
      const target = liveTargetPos(entry.targetId, entry.targetPos);
      const token = drawnAt(entry.attackerToken);
      // Missing attacker rhombus (no beacon placed): from a short way off.
      const home: Place = token ?? entry.attackerPos ?? { x: entry.targetPos.x, z: entry.targetPos.z - 30 };
      let start = started.current.get(entry.id);
      if (start === undefined) {
        start = now;
        if (entry.attackType === 'melee' && token) {
          startDash(entry.attackerToken!, target, entry.isBattleMap, Date.now(), plays.ms);
          start += DASH.out;
        }
        started.current.set(entry.id, start);
      }
      const dash = token ? dashOffset(entry.attackerToken!, home, Date.now()) : null;
      const from: Place = dash ? { ...home, x: home.x + dash.x, y: home.y, z: home.z + dash.z } : home;
      const ms = plays.ms * (plays.crosses && entry.attackType === 'ranged' ? stretchOver(Math.hypot(target.x - from.x, target.z - from.z)) : 1);
      const t = (now - start) / ms;
      if (t < 0) continue;
      if (t >= 1) {
        started.current.delete(entry.id);
        triggerWiggle(entry.targetId);
        onDone(entry.id);
        continue;
      }
      const a = onScreen(from);
      const b = onScreen(target);
      const edge = onScreen(target, entry.isBattleMap ? SIZE.battle : SIZE.map);
      if (!c || !a || !b || !edge) continue;
      const u = Math.min(SEEN.most, Math.max(SEEN.least, Math.hypot(edge.x - b.x, edge.y - b.y)));
      drawAttack(c, plays.id, t, a, b, u, colorOf(plays, entry.attackType, entry.damageType));
    }
  });

  return null;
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
  const hits = animations.filter((entry) => entry.hit);
  return (
    <>
      {hits.length > 0 && <HitLayer entries={hits} onDone={onComplete} />}
      {animations.filter((entry) => !entry.hit).map((entry) => <MissText key={entry.id} entry={entry} onDone={() => onComplete(entry.id)} />)}
    </>
  );
}
