import React, { useMemo, useContext, useEffect } from 'react';
import * as THREE from 'three';
import { ThemeContext } from '../theme/themes';
import type { streetSurfaces } from '../utils/junctions';
import { streetSidewalks } from '../utils/streetSidewalks';

export const Sidewalks = React.memo(({ streets }: { streets: ReturnType<typeof streetSurfaces> }) => {
  const theme = useContext(ThemeContext);
  const { fill, curbs } = useMemo(() => streetSidewalks(streets), [streets]);
  useEffect(() => () => { fill.dispose(); curbs.dispose(); }, [fill, curbs]);

  if (!streets.chains.length) return null;
  return (
    <group>
      <mesh geometry={fill} position={[0, 0.03, 0]} raycast={() => null} frustumCulled={false} renderOrder={1}>
        <meshBasicMaterial color={theme.border} transparent opacity={0.28} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <lineSegments geometry={curbs} position={[0, 0.035, 0]} raycast={() => null} frustumCulled={false} renderOrder={1}>
        <lineBasicMaterial color={theme.primary} transparent opacity={0.55} depthWrite={false} />
      </lineSegments>
    </group>
  );
});
