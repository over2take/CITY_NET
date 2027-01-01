/** The area picked for CITY_GENERATOR, a rectangle or a traced line, as the points around it. */

export interface Spot { x: number; z: number }

export const areaPoints = (mode: 'rect' | 'draw', bounds: { min: Spot; max: Spot } | null | undefined, trail: readonly Spot[] | null | undefined): Spot[] | null => {
  if (mode === 'draw') return trail && trail.length > 2 ? trail.map(({ x, z }) => ({ x, z })) : null;
  if (!bounds) return null;
  const { min, max } = bounds;
  return [{ x: min.x, z: min.z }, { x: max.x, z: min.z }, { x: max.x, z: max.z }, { x: min.x, z: max.z }];
};

/** Less than this either way is a click, or a slip of the hand, not an area. */
export const SMALLEST_DRAG = 1;
