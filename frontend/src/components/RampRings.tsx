import React, { useContext, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import type { RampShapes } from '../hooks/useRampShapes';
import { ThemeContext } from '../theme/themes';
import { ribbon } from '../utils/ribbon';
import type { Building } from '../utils/rampShapes';
import { ringName } from '../utils/ringName';

/** How near to a ring on the screen a shape snaps to it. */
const SNAP = 90;
/** For how long the pointer rests before what it holds is tried there, and how far R turns that. */
const REST = 150, TURN = 15;

/** In DRAW_ROADS, a ring on every place where a highway can have ramps to what it crosses, and the buildings a shape would take away. While a shape is held
 * the pointer carries it, a ring close by shows it, and a click puts it there, or on the ground with roads of its own. */
export const RampRings = React.memo(({ shapes, buildings }: { shapes: RampShapes; buildings: Building[] }) => {
  const { camera, gl } = useThree(), { rings, held, ghost, picked, hover, press, aim, place, turn, letGo, shaped } = shapes, theme = useContext(ThemeContext), carried = useRef<THREE.Mesh>(null);
  // Turned while it is held, it keeps its place.
  const now = useRef({ rings, ghost, hover, press, aim, place, turn, letGo });
  useEffect(() => { now.current = { rings, ghost, hover, press, aim, place, turn, letGo }; });
  // As the panel says it: the theme's own colors, which only the page has.
  const [warning, light] = useMemo(() => ['--warning', '--cyan'].map(name => getComputedStyle(gl.domElement).getPropertyValue(name).trim() || theme.highlight), [gl, theme]);
  const holding = !!held;
  useEffect(() => {
    if (!holding) return;
    const canvas = gl.domElement, spot = new THREE.Vector3(), ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    let rest: ReturnType<typeof setTimeout> | undefined;
    const nearest = (e: PointerEvent) => {
      const { left, top, width, height } = canvas.getBoundingClientRect();
      let best: string | null = null, least = SNAP;
      for (const { key, at, entry, whole } of now.current.rings) {
        // Those that came with their own roads take no other.
        if (entry || whole) continue;
        spot.set(at.x, at.y, at.z).project(camera);
        const far = Math.hypot(left + (spot.x + 1) / 2 * width - e.clientX, top + (1 - spot.y) / 2 * height - e.clientY);
        if (spot.z < 1 && far < least) { least = far; best = key; }
      }
      return best;
    };
    /** The ground under the pointer. */
    const under = (e: PointerEvent) => {
      const { left, top, width, height } = canvas.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2((e.clientX - left) / width * 2 - 1, 1 - (e.clientY - top) / height * 2), camera);
      const hit = ray.ray.intersectPlane(ground, spot);
      return hit && { x: hit.x, z: hit.z };
    };
    const move = (e: PointerEvent) => {
      const { ghost: has, hover: over, aim: at } = now.current, key = nearest(e), place = has && !key ? under(e) : null;
      over(key);
      if (carried.current) { carried.current.visible = !!place; if (place) carried.current.position.set(place.x, 0, place.z); }
      clearTimeout(rest);
      // A whole city takes a moment to look through, so not at every step.
      if (place) rest = setTimeout(() => now.current.aim(place), REST); else at(null);
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      // Neither a line nor a turn of the map begins here.
      e.stopImmediatePropagation();
      clearTimeout(rest);
      const key = nearest(e), at = now.current.ghost && !key ? under(e) : null;
      if (key) now.current.press(key); else if (at) now.current.place(at);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') now.current.letGo();
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(TEXTAREA|SELECT)$/.test(e.target.tagName) || (e.target instanceof HTMLInputElement && e.target.type !== 'range'));
      if (e.key.toLowerCase() === 'r' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && now.current.ghost) now.current.turn(e.shiftKey ? -TURN : TURN);
    };
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerdown', down, true);
    window.addEventListener('keydown', key);
    return () => {
      clearTimeout(rest);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerdown', down, true);
      window.removeEventListener('keydown', key);
    };
  }, [holding, camera, gl]);
  const shadow = useMemo(() => (ghost ? new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(ghost.flatMap(({ path, width }) => ribbon(path, width)), 3)) : null), [ghost]);
  useEffect(() => () => shadow?.dispose(), [shadow]);
  const box = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), []);
  useEffect(() => () => box.dispose(), [box]);
  const hit = useMemo(() => (shaped?.hits.length ? buildings.filter(b => shaped.hits.includes(b.id) || (b.parent_id != null && shaped.hits.includes(b.parent_id))) : []), [shaped, buildings]);
  const tried = shaped?.tried, room = useMemo(() => {
    if (!tried?.ramps.length) return null;
    const made = new THREE.BufferGeometry();
    made.setAttribute('position', new THREE.Float32BufferAttribute([...tried.ramps.flatMap(path => ribbon(path, 4)), ...tried.reach.flatMap(path => ribbon(path, 9))], 3));
    return made;
  }, [tried]);
  useEffect(() => () => room?.dispose(), [room]);
  return (
    <group>
      {held && shadow && <mesh ref={carried} name="held-shape" visible={false} geometry={shadow} rotation={[0, -held.turn * Math.PI / 180, 0]} raycast={() => null} renderOrder={8} frustumCulled={false}>
        <meshBasicMaterial color={light} transparent opacity={.35} side={THREE.DoubleSide} depthWrite={false} depthTest={false} />
      </mesh>}
      {room && <mesh geometry={room} raycast={() => null} renderOrder={9}><meshBasicMaterial color={warning} transparent opacity={.4} side={THREE.DoubleSide} depthWrite={false} /></mesh>}
      {rings.map((ring, i) => (
        <Html key={ring.key} position={[ring.at.x, ring.at.y, ring.at.z]} center zIndexRange={[50, 0]}>
          <button type="button" className="ramp-ring" aria-label={ringName(ring, i, shaped)} title={ringName(ring, i, shaped)} aria-pressed={picked?.key === ring.key}
            onPointerEnter={held ? () => hover(ring.key) : undefined} onClick={() => press(ring.key)} />
        </Html>
      ))}
      {hit.map(b => (
        <group key={b.id} position={[b.x, (b.y ?? 0) + b.height / 2, b.z]} rotation={[0, Number(b.rotation) || 0, 0]} scale={[b.width + .2, b.height + .2, b.depth + .2]}>
          <lineSegments geometry={box} raycast={() => null} renderOrder={10}><lineBasicMaterial color={warning} depthTest={false} transparent /></lineSegments>
          <mesh raycast={() => null} renderOrder={9}><boxGeometry /><meshBasicMaterial color={warning} transparent opacity={.3} depthWrite={false} /></mesh>
        </group>
      ))}
    </group>
  );
});
