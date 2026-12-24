import { useLayoutEffect, useRef } from 'react';
import type * as THREE from 'three';
import { Grid } from '@react-three/drei';
import { DRAW_ORDER } from '../utils/drawOrder';

/** The grid lines on the city's ground.
 *
 * Water, sidewalks and streets lie a few hundredths above it, closer than the depth buffer can tell apart
 * from a high camera. So the grid is drawn first and never hides anything: before, its lines broke
 * through the water and the streets, and flickered as the camera or the waves moved. */
export function GroundGrid({ sectionColor, cellColor }: { sectionColor: string; cellColor: string }) {
  const grid = useRef<THREE.Mesh>(null);
  useLayoutEffect(() => {
    const material = grid.current?.material as THREE.Material | undefined;
    if (material) material.depthWrite = false;
  }, []);
  return (
    <Grid ref={grid} name="city-grid" renderOrder={DRAW_ORDER.grid} raycast={() => null} infiniteGrid fadeDistance={750} fadeStrength={1.5}
      cellSize={1} cellThickness={0.7} sectionSize={10} sectionThickness={1.2} sectionColor={sectionColor} cellColor={cellColor} />
  );
}
