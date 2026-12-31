import React, { useContext, useEffect, useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { ThemeContext } from '../theme/themes';
import { flatLines } from '../utils/handLine';

type Line = { x: number; z: number }[];

/** The roads drawn by hand so far, flat on the ground. The one under the hand is looked at in every frame, so it follows it whatever else the page is doing. */
export const HandLines = React.memo(({ lines, width, drawing, isDrawing }: { lines: Line[]; width: number; drawing: RefObject<Line | null>; isDrawing: boolean }) => {
  const theme = useContext(ThemeContext), mesh = useRef<THREE.Mesh>(null), shown = useRef<Line | null>(null);
  // The last of them is the one under the hand, as the page knows it.
  const done = useMemo(() => flatLines(isDrawing ? lines.slice(0, -1) : lines, width), [lines, width, isDrawing]);
  useEffect(() => () => done.dispose(), [done]);
  useFrame(() => {
    const now = drawing.current, own = mesh.current;
    if (!own || now === shown.current) return;
    shown.current = now;
    own.geometry.dispose();
    own.geometry = flatLines(now ? [now] : [], width);
  });
  const paint = <meshBasicMaterial color={theme.highlight} transparent opacity={0.4} side={THREE.DoubleSide} depthWrite={false} />;
  return (
    <group position={[0, 0.01, 0]}>
      <mesh name="hand-lines" geometry={done} raycast={() => null} frustumCulled={false}>{paint}</mesh>
      <mesh name="hand-line" ref={mesh} raycast={() => null} frustumCulled={false}>{paint}</mesh>
    </group>
  );
});
