/**
 * An attack drawn so it can be seen (2026-12-22, the user: a RANGED hit from across the city showed nothing). Zoomed out, a shot was a
 * pixel wide, over in half a second however far it went.
 */
const NEAR = 100;
const FAR = 700;

/** How long a shot flies, ms: as ever at close range, longer over a long way, up to a limit. */
export const flightMs = (distance: number) => 500 + 700 * Math.min(1, Math.max(0, distance - NEAR) / (FAR - NEAR));

/** How far along it is, 0 to 1, for the share of its time gone: slowing as it lands, so it is seen by whoever is looking at the target. */
export const flown = (t: number) => 1 - (1 - t) ** 2;

/** How much bigger to draw something `size` units across, seen from `eye` units away, so it never takes less than `share` of that. */
export const scaleToSee = (size: number, eye: number, share: number) => Math.max(1, (eye * share) / size);
