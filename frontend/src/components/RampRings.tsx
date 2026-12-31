import React, { useContext, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import type { RampShapes } from '../hooks/useRampShapes';
import { ThemeContext } from '../theme/themes';
import { ribbon } from '../utils/ribbon';
import type { Building } from '../utils/rampShapes';
import { ringName } from '../utils/ringName';

/** How near to a ring on the screen a shape snaps to it. */
const SNAP = 160;

/** In DRAW_ROADS, a ring on every place where a highway can have ramps to what it crosses, and the buildings a shape would take away. While a shape is held,
 * the nearest ring to the pointer shows it, and a click puts it there. */
export const RampRings = React.memo(({ shapes, buildings }: { shapes: RampShapes; buildings: Building[] }) => {
  const { camera, gl } = useThree(), { rings, held, picked, hover, press, letGo, shaped } = shapes, theme = useContext(ThemeContext);
  // As the panel says it: the theme's own warning color, which only the page has.
  const warning = useMemo(() => getComputedStyle(gl.domElement).getPropertyValue('--warning').trim() || theme.highlight, [gl, theme]);
  useEffect(() => {
    if (!held) return;
    const canvas = gl.domElement, spot = new THREE.Vector3();
    const nearest = (e: PointerEvent) => {
      const { left, top, width, height } = canvas.getBoundingClientRect();
      let best: string | null = null, least = SNAP;
      for (const { key, at } of rings) {
        spot.set(at.x, at.y, at.z).project(camera);
        const far = Math.hypot(left + (spot.x + 1) / 2 * width - e.clientX, top + (1 - spot.y) / 2 * height - e.clientY);
        if (spot.z < 1 && far < least) { least = far; best = key; }
      }
      return best;
    };
    const move = (e: PointerEvent) => hover(nearest(e));
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      // Neither a line nor a turn of the map begins here.
      e.stopImmediatePropagation();
      const key = nearest(e);
      if (key) press(key);
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') letGo(); };
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerdown', down, true);
    window.addEventListener('keydown', key);
    return () => {
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerdown', down, true);
      window.removeEventListener('keydown', key);
    };
  }, [held, rings, camera, gl, hover, press, letGo]);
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
