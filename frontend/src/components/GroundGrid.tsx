import { useMemo } from 'react';
import * as THREE from 'three';
import { DRAW_ORDER } from '../utils/drawOrder';

/**
 * The grid lines on the city's ground: a line each unit, a stronger one each 10, and every 100 where those get too close together to tell
 * apart. They go on as far as `fade` around whichever camera is drawing, the map export's too, and stay put on the ground as it moves.
 *
 * Its own drawing since 2026-12-26. drei's was a square fixed on the middle of the map, so its edge showed from far out; following the
 * camera it still ended halfway to where it faded; and drawn farther, its lines ran together into a haze.
 *
 * Water, sidewalks and streets lie a few hundredths above it, closer than the depth buffer can tell apart
 * from a high camera. So the grid is drawn first and never hides anything: before, its lines broke
 * through the water and the streets, and flickered as the camera or the waves moved.
 */
export function GroundGrid({ sectionColor, cellColor, fade = 4000 }: { sectionColor: string; cellColor: string; fade?: number }) {
  // The names the map export looks for (hooks/useMapExport.ts boostGridFade).
  const uniforms = useMemo(() => ({
    sectionColor: { value: new THREE.Color(sectionColor) }, cellColor: { value: new THREE.Color(cellColor) }, fadeDistance: { value: fade },
  }), [sectionColor, cellColor, fade]);
  return (
    <mesh name="city-grid" renderOrder={DRAW_ORDER.grid} raycast={() => null} frustumCulled={false}>
      <planeGeometry args={[2, 2]} />
      {/* A new material for new values: a shader's uniforms are only read when it is made. */}
      <shaderMaterial key={`${sectionColor}${cellColor}${fade}`} transparent depthWrite={false} side={THREE.DoubleSide} uniforms={uniforms} vertexShader={VERTEX} fragmentShader={FRAGMENT} />
    </mesh>
  );
}

// Places are measured from under the camera, and only the camera's place within its 100 is added: whole map coordinates are too coarse for
// a graphics card far from the middle of the map, and the lines there would tremble.
const VERTEX = /* glsl */`
  uniform float fadeDistance;
  varying vec2 away;
  varying vec2 under;
  void main() {
    away = position.xy * fadeDistance;
    under = mod(cameraPosition.xz, 100.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition.x + away.x, 0.0, cameraPosition.z + away.y, 1.0);
  }
`;
const FRAGMENT = /* glsl */`
  uniform vec3 sectionColor;
  uniform vec3 cellColor;
  uniform float fadeDistance;
  varying vec2 away;
  varying vec2 under;

  // The lines this far apart. Each of the two ways goes once a pixel holds about half a gap, so they never run together.
  float lines(float size, float thickness) {
    vec2 at = (away + under) / size;
    vec2 gaps = fwidth(at);
    vec2 line = 1.0 - min(abs(fract(at - 0.5) - 0.5) / gaps + 1.0 - thickness, 1.0);
    line *= 1.0 - smoothstep(0.3, 0.7, gaps);
    return max(line.x, line.y);
  }

  void main() {
    float cells = lines(1.0, 0.7);
    float sections = max(lines(10.0, 1.2), lines(100.0, 1.2));
    float near = pow(1.0 - min(length(away) / fadeDistance, 1.0), 1.5);
    float alpha = (cells + sections) * near;
    gl_FragColor = vec4(mix(cellColor, sectionColor, min(1.0, 1.2 * sections)), mix(0.75 * alpha, alpha, sections));
    if (gl_FragColor.a <= 0.0) discard;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
