import React, { useDeferredValue, useMemo } from 'react';
import { Html } from '@react-three/drei';
import type { DrawnRoads } from '../utils/drawnOverpass';
import { openEnds } from '../utils/openEnds';
import type { OverpassRow } from '../utils/overpassHelpers';

/** In DRAW_ROADS, a dot on every end that the next HIGHWAY can go on from. */
export const OpenEnds = React.memo(({ overpasses, drawn, roads }: { overpasses: OverpassRow[]; drawn: DrawnRoads | null; roads: { x1: number; z1: number; x2: number; z2: number }[] }) => {
  // A line being drawn comes first.
  const now = useDeferredValue(drawn);
  const ends = useMemo(() => openEnds(now ? [...overpasses.filter(o => !now.gone.includes(o.id)), ...now.rows] : overpasses, roads), [overpasses, now, roads]);
  return ends.map(({ row, end, at, y }) => (
    <Html key={`${row.id} ${end}`} position={[at.x, y + .5, at.z]} center zIndexRange={[40, 0]} style={{ pointerEvents: 'none' }}>
      <span className="open-end" role="img" aria-label="A HIGHWAY CAN GO ON FROM HERE" />
    </Html>
  ));
});
