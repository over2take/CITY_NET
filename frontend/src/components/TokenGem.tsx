import { useMemo, type RefObject } from 'react';
import type { BufferGeometry, Color, Group } from 'three';
import type { ThreeElements } from '@react-three/fiber';
import { gemColors, gemShapes, SOLID, type Side } from '../utils/tokenGem';

type Hands = Pick<ThreeElements['mesh'], 'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerOver' | 'onPointerOut'>;

/** Only the body is pointed at. */
const unfelt = () => null;

function Sides({ shape, color, solid, hands }: { shape: BufferGeometry; color: Color; solid: number; hands?: Hands }) {
  return (
    <mesh name={hands && 'token-body'} geometry={shape} dispose={null} userData={{ solid }} {...(hands ?? { raycast: unfelt })}>
      <meshBasicMaterial color={color} transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}

function Edges({ shape, color }: { shape: BufferGeometry; color: Color }) {
  return (
    <lineSegments geometry={shape} dispose={null} userData={{ solid: SOLID.edge, edge: true }} raycast={unfelt}>
      <lineBasicMaterial color={color} transparent opacity={0} depthWrite={false} />
    </lineSegments>
  );
}

/** Seen by no one: nothing further away that is drawn later, water or a road, is drawn over the token. */
function Stop({ shape }: { shape: BufferGeometry }) {
  return (
    <mesh geometry={shape} dispose={null} raycast={unfelt}>
      <meshBasicMaterial transparent colorWrite={false} />
    </mesh>
  );
}

/**
 * A token's shape: a faint halo, the body, the core seen through it and the edges of both (utils/tokenGem.ts). It holds still and is clear
 * until the token's own frame turns and fades it (turnGem, fadeGem), through `turn` and `core`.
 */
export function TokenGem({ side, color, selected, turn, core, hands }: {
  side: Side; color: string; selected: boolean; turn: RefObject<Group | null>; core: RefObject<Group | null>; hands: Hands;
}) {
  const shapes = gemShapes(side);
  const paint = useMemo(() => gemColors(side, color, selected), [side, color, selected]);
  // In the order they are drawn (gemShapes).
  return (
    <group ref={turn}>
      <Sides shape={shapes.halo} color={paint.body} solid={SOLID.halo} />
      <Sides shape={shapes.body} color={paint.body} solid={SOLID.body} hands={hands} />
      <group ref={core}>
        <Sides shape={shapes.core} color={paint.core} solid={side === 'enemy' ? SOLID.darkCore : SOLID.core} />
        <Edges shape={shapes.coreEdges} color={paint.coreEdge} />
      </group>
      <Edges shape={shapes.bodyEdges} color={paint.edge} />
      <Stop shape={shapes.body} />
    </group>
  );
}
