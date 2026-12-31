import type { Ring } from '../hooks/useRampShapes';
import type { Shaped } from './rampShapes';

/** What a ring on the map is called: its number, and what stands there or will. */
export const ringName = (ring: Ring, i: number, shaped: Shaped | null) => {
  const shape = shaped?.at[ring.key]?.shape ?? ring.stands;
  return `CROSSING ${i + 1}: ${shape === 'NONE' ? 'NO RAMPS' : shape}`;
};
