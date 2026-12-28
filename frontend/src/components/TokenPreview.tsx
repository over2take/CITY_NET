import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Mesh } from 'three';
import { standAt, type Decks } from '../utils/decks';

/** A new enemy or friendly token while the GM places it, inside the group they move: on the road above that spot, as the token will be. */
export function TokenPreview({ enemy, width, height, depth, decks }: { enemy: boolean; width: number; height: number; depth: number; decks: Decks }) {
  const ref = useRef<Mesh>(null);
  useFrame(() => {
    const at = ref.current?.parent?.position;
    if (at) ref.current!.position.y = standAt(decks, at.y, at.x, at.z) - at.y + height / 4;
  });
  return (
    <mesh ref={ref} position={[0, height / 4, 0]} scale={[width, height, depth]}>
      {enemy ? <octahedronGeometry args={[0.5]} /> : <coneGeometry args={[0.5, 0.8, 4]} />}
      <meshBasicMaterial color={enemy ? '#ff0000' : '#00ccff'} wireframe />
    </mesh>
  );
}
