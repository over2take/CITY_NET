import { useEffect, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeElements } from '@react-three/fiber';
import { dropRing, mapOf, takeRing, turnRing, type Ring } from '../utils/ringTextures';
import { PAD } from '../utils/ringPatterns';
import { discOf, STEM } from '../utils/photoDisc';

type Hands = Pick<ThreeElements['mesh'], 'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerOver' | 'onPointerOut'>;

const unfelt = () => null;
/** With the signs, after everything else see-through on the map, and before the health bars. */
const ORDER = 10;

const vertexShader = `
  varying vec2 vUv;
  varying vec2 vAt;
  void main() { vUv = uv; vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
// The ring, and whoever is on it over it, in one: as two, the face of a token behind was drawn over the ring of one in front. Both are read as
// their canvas has them, so the colors are CROP.EXE's to the shade.
const fragmentShader = `
  uniform sampler2D ring;
  uniform sampler2D face;
  uniform float hasFace;
  uniform float picked;
  uniform float there;
  varying vec2 vUv;
  varying vec2 vAt;
  void main() {
    float d = length(vAt), soft = fwidth(d);
    vec4 all = vec4(picked * smoothstep(1.04 - soft, 1.04, d) * (1.0 - smoothstep(1.13, 1.13 + soft, d)));
    vec4 r = texture2D(ring, vUv);
    all = r + all * (1.0 - r.a);
    vec4 f = texture2D(face, vUv) * hasFace;
    all = f + all * (1.0 - f.a);
    if (all.a * there < 0.01) discard;
    gl_FragColor = all * there;
  }
`;

/**
 * A photo token (approved mockup docs/mockups/photo-tokens.html): whoever it is (`face`, hooks/useTokenFace.ts) over the ring they picked, in the
 * token's own color. The token's own frame places it, through `disc` and `stem` (utils/photoDisc.ts), and says how much of it is there, through
 * `there`. Selected, there is white round it.
 */
export function PhotoToken({ ring: id, color, background, face, selected, moving, isBattleMap, disc, stem, there, hands }: {
  ring?: string | null; color: string; background: string; face: HTMLCanvasElement | null; selected: boolean; moving: boolean; isBattleMap: boolean;
  disc: RefObject<THREE.Group | null>; stem: RefObject<THREE.Group | null>; there: RefObject<number>; hands: Hands;
}) {
  const r = discOf(isBattleMap);
  const ring = useRef<Ring | null>(null);
  const over = useRef<THREE.Texture | null>(null);
  const seen = useRef(false);
  const material = useRef<THREE.ShaderMaterial>(null);
  const [uniforms] = useState(() => ({ ring: { value: null }, face: { value: null }, hasFace: { value: 0 }, picked: { value: 0 }, there: { value: 0 } }));

  useEffect(() => {
    const mine = takeRing(id, color, background);
    ring.current = mine;
    return () => { ring.current = null; dropRing(mine); };
  }, [id, color, background]);

  useEffect(() => {
    if (!face) return undefined;
    const map = mapOf(face);
    over.current = map;
    return () => { over.current = null; map.dispose(); };
  }, [face]);

  useFrame(({ clock }) => {
    const read = material.current?.uniforms;
    if (read) {
      read.ring.value = ring.current?.map ?? null;
      read.face.value = over.current;
      read.hasFace.value = over.current ? 1 : 0;
      read.picked.value = selected ? 1 : 0;
      read.there.value = there.current;
    }
    // Only one that was on the screen last frame: a ring nobody sees isn't drawn again.
    if (seen.current && ring.current) turnRing(ring.current, clock.elapsedTime, moving);
    seen.current = false;
  });

  return (
    <>
      <group ref={disc}>
        <group scale={r}>
          <mesh renderOrder={ORDER} raycast={unfelt} onBeforeRender={() => { seen.current = true; }}>
            <planeGeometry args={[PAD * 2, PAD * 2]} />
            <shaderMaterial ref={material} vertexShader={vertexShader} fragmentShader={fragmentShader} uniforms={uniforms} transparent premultipliedAlpha depthWrite={false} />
          </mesh>
          {/* What is pointed at: the ring and what is in it, and no corner of the picture's square. */}
          <mesh name="token-body" {...hands}>
            <circleGeometry args={[1.05, 32]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
          </mesh>
        </group>
      </group>
      {/* In the city, where it stands: a small ring on the street and the stem up to the disc. */}
      {!isBattleMap && (
        <group ref={stem}>
          <mesh rotation-x={-Math.PI / 2} position-y={0.25 - r - STEM} raycast={unfelt}>
            <ringGeometry args={[r * 0.34, r * 0.46, 24]} />
            <meshBasicMaterial color={color} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
          <mesh position-y={STEM * 0.6 - r - STEM} raycast={unfelt}>
            <cylinderGeometry args={[0.09, 0.09, STEM * 1.2, 5]} />
            <meshBasicMaterial color={color} toneMapped={false} />
          </mesh>
        </group>
      )}
    </>
  );
}
