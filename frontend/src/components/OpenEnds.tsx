import React, { useContext, useDeferredValue, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { ThemeContext } from '../theme/themes';
import type { DrawnRoads } from '../utils/drawnOverpass';
import { openEnds } from '../utils/openEnds';
import type { OverpassRow } from '../utils/overpassHelpers';
import type { Street } from '../utils/streetSides';

/** As large on the screen from any height, and over everything else there. */
const makeDot = () => new THREE.ShaderMaterial({
  uniforms: { color: { value: new THREE.Color() }, size: { value: 16 } }, transparent: true, depthTest: false, depthWrite: false,
  vertexShader: 'uniform float size; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = size; }',
  fragmentShader: `uniform vec3 color; void main() {
    float far = length(gl_PointCoord - .5) * 2.0;
    if (far > 1.0) discard;
    gl_FragColor = vec4(far > .75 ? vec3(0.0) : color, 1.0);
    #include <colorspace_fragment>
  }`,
});

const NO_SPOTS: { x: number; z: number }[] = [];

/** In DRAW_ROADS, a dot on every end that the next road can go on from: those of highways, and `streets`, the ends of the streets that ramps come down to. */
export const OpenEnds = React.memo(({ overpasses, drawn, roads, highways = true, streets = NO_SPOTS }: { overpasses: OverpassRow[]; drawn: DrawnRoads | null; roads: Street[]; highways?: boolean; streets?: { x: number; z: number }[] }) => {
  const { gl } = useThree(), theme = useContext(ThemeContext);
  // A line being drawn comes first.
  const now = useDeferredValue(drawn);
  const dots = useMemo(() => {
    const ends = highways ? openEnds(now ? [...overpasses.filter(o => !now.gone.includes(o.id)), ...now.rows] : overpasses, roads) : [];
    const all = [...ends.map(({ at, y }) => [at.x, y + .5, at.z]), ...streets.map(({ x, z }) => [x, .5, z])];
    return all.length ? new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(all.flat(), 3)) : null;
  }, [overpasses, now, roads, highways, streets]);
  useEffect(() => () => dots?.dispose(), [dots]);
  const dot = useMemo(() => {
    const made = makeDot();
    // The theme's own color, which only the page has.
    made.uniforms.color.value.set(getComputedStyle(gl.domElement).getPropertyValue('--cyan').trim() || theme.highlight);
    made.uniforms.size.value = 16 * gl.getPixelRatio();
    return made;
  }, [gl, theme]);
  useEffect(() => () => dot.dispose(), [dot]);
  return dots && <points name="open-ends" geometry={dots} material={dot} frustumCulled={false} renderOrder={40} />;
});
