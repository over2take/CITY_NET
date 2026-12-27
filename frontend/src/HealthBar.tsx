import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';

interface HealthBarProps {
  hpCurrent: number;
  hpMax: number;
  hpTemp?: number;
  position?: [number, number, number];
  isBattleMap?: boolean;
  /** How far the token reaches from its middle, before the zoom: the bar is drawn that much nearer, in front of it. */
  reach?: number;
  /** On the city map, how far right of the token's middle the bar's own is. */
  beside?: number;
}

/** After everything of the map's that is see-through, the tokens and signs (10) among it, or what is drawn next covers it. */
const OVER_TOKENS = 11;
/** Drawn at least this much nearer than the token's middle, or its lower end goes into the ground when seen from low down. */
const NEARER = 4;

export const HealthBar: React.FC<HealthBarProps> = ({ hpCurrent, hpMax, hpTemp = 0, position = [0, 2.0, 0], isBattleMap = false, reach = 1, beside = 2.2 }) => {
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const tempMaterialRef = useRef<THREE.ShaderMaterial>(null);
  
  const safeHpMax = hpMax && hpMax > 0 ? hpMax : 1;
  const hpPercent = Math.max(0, Math.min(1, hpCurrent / safeHpMax));
  const color = new THREE.Color().setHSL(0.33 * hpPercent, 1.0, 0.5);
  
  const uniforms = useMemo(() => ({
    fillPercentage: { value: hpPercent },
    fillColor: { value: color },
    bgColor: { value: new THREE.Color(0.2, 0.2, 0.2) },
    nearer: { value: Math.max(NEARER, reach) },
    innerRadius: { value: isBattleMap ? 0.32 : 0.35 },
    outerRadius: { value: isBattleMap ? 0.4 : 0.45 },
    startT: { value: isBattleMap ? 0.05 : 0.2 },
    endT: { value: isBattleMap ? 0.95 : 0.8 }
  }), [hpPercent, color, isBattleMap, reach]);

  const tempUniforms = useMemo(() => ({
    fillPercentage: { value: Math.max(0, Math.min(1, hpTemp / 100)) },
    fillColor: { value: new THREE.Color('#00ccff') },
    bgColor: { value: new THREE.Color(0.1, 0.1, 0.15) },
    nearer: { value: Math.max(NEARER, reach) },
    innerRadius: { value: isBattleMap ? 0.25 : 0.25 },
    outerRadius: { value: isBattleMap ? 0.3 : 0.32 },
    startT: { value: isBattleMap ? 0.05 : 0.2 },
    endT: { value: isBattleMap ? 0.95 : 0.8 }
  }), [hpTemp, isBattleMap, reach]);

  useFrame(() => {
    if (materialRef.current) {
      materialRef.current.uniforms.fillPercentage.value = Math.max(0, Math.min(1, hpCurrent / safeHpMax));
      materialRef.current.uniforms.fillColor.value.setHSL(0.33 * Math.max(0, Math.min(1, hpCurrent / safeHpMax)), 1.0, 0.5);
    }
    if (tempMaterialRef.current) {
      tempMaterialRef.current.uniforms.fillPercentage.value = Math.max(0, Math.min(1, hpTemp / 100));
    }
  });

  if (hpMax <= 0 || hpMax === null || hpMax === undefined) return null;

  const vertexShader = `
    varying vec2 vUv;
    uniform float nearer;
    void main() {
      vUv = uv;
      // As large as the group it is in, which grows with the token as the camera goes further out.
      float size = length(modelMatrix[0].xyz);
      // Billboard the mesh to always face camera
      vec4 mvPosition = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      mvPosition.xy += position.xy * size * ${isBattleMap ? '5.0' : '1.0'};
      mvPosition.x += size * ${(isBattleMap ? 0 : beside).toFixed(1)}; // Center on Battle Map, offset on City Map
      gl_Position = projectionMatrix * mvPosition;
      // Its place on the screen is its own; its depth is in front of the token, so the token never covers it and a building in front still does.
      vec4 near = projectionMatrix * vec4(mvPosition.xy, mvPosition.z + min(nearer * size, -mvPosition.z * 0.5), 1.0);
      gl_Position.z = near.z / near.w * gl_Position.w;
    }
  `;

  const fragmentShader = `
    varying vec2 vUv;
    uniform float fillPercentage;
    uniform vec3 fillColor;
    uniform vec3 bgColor;
    uniform float innerRadius;
    uniform float outerRadius;
    uniform float startT;
    uniform float endT;

    void main() {
        vec2 pos = vUv - vec2(0.5);
        float dist = length(pos);
        
        float fw = fwidth(dist);
        if (fw == 0.0) fw = 0.01;
        float alpha = smoothstep(outerRadius, outerRadius - fw, dist) * smoothstep(innerRadius - fw, innerRadius, dist);
        
        if (alpha < 0.01) discard;
        if (pos.x < 0.0) discard; // Keep right half )
        
        float angle = atan(pos.x, pos.y);
        float t = 1.0 - (angle / 3.14159265);
        
        if (t < startT || t > endT) discard;
        
        float mappedT = (t - startT) / (endT - startT);
        
        vec3 finalColor = bgColor;
        if (mappedT <= fillPercentage) {
            finalColor = fillColor;
        }
        
        gl_FragColor = vec4(finalColor, alpha);
    }
  `;

  return (
    // On a battle map, which is flat, only tokens could be in front of it: it is over them all.
    <group position={position}>
      <mesh raycast={() => null} renderOrder={OVER_TOKENS}>
        <planeGeometry args={[5, 5]} />
        <shaderMaterial 
          ref={materialRef}
          vertexShader={vertexShader}
          fragmentShader={fragmentShader}
          uniforms={uniforms}
          transparent={true}
          depthTest={!isBattleMap}
          depthWrite={false}
        />
      </mesh>

      {hpTemp > 0 && (
        <mesh raycast={() => null} renderOrder={OVER_TOKENS}>
          <planeGeometry args={[5, 5]} />
          <shaderMaterial 
            ref={tempMaterialRef}
            vertexShader={vertexShader}
            fragmentShader={fragmentShader}
            uniforms={tempUniforms}
            transparent={true}
            depthTest={!isBattleMap}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
};
