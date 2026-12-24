/**
 * How long an attack's animation takes over a long way (2026-12-22, the user: a RANGED hit from across the city was over too soon to
 * see): as ever close by, up to 2.4 times as long far off.
 */
const NEAR = 100;
const FAR = 700;
export const stretchOver = (distance: number) => 1 + 1.4 * Math.min(1, Math.max(0, distance - NEAR) / (FAR - NEAR));
