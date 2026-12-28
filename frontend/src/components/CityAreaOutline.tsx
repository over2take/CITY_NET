import { useContext, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { ThemeContext } from '../theme/themes';
import type { Spot } from '../utils/cityArea';

/** The area a city was made in, as a thin line around it, while the GM looks around the city (2026-12-25). Just over the streets, behind what stands in front. */
export function CityAreaOutline({ points }: { points: Spot[] }) {
  const theme = useContext(ThemeContext);
  const geometry = useMemo(() => new THREE.BufferGeometry().setFromPoints(points.map(({ x, z }) => new THREE.Vector3(x, 0.3, z))), [points]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <lineLoop name="city-area" geometry={geometry}>
      <lineBasicMaterial color={theme.highlight} transparent opacity={0.6} />
    </lineLoop>
  );
}
