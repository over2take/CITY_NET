// Where a token's health is drawn: an arc on its right, and any temporary health in a thinner one. Pure.

/** Beside a rhombus in the city: how far right of its middle, and the square the arcs are drawn in. */
const BESIDE = 2.2;
const SIDE = 5;
/** Round a photo token, in its ring's own radius: its health right outside the ring, clear of the face, the temporary outside that. */
const HUG = { health: [1.05, 1.23], temp: [1.26, 1.36] } as const;

export interface HealthArc { side: number; right: number; health: readonly [number, number]; temp: readonly [number, number] }

/** `side` of the square, `right` of the token's middle, and each arc's inner and outer edge, all in the map's units. `disc`: how far a photo token's ring reaches. */
export const healthArc = (isBattleMap: boolean, disc?: number): HealthArc => {
  if (disc) {
    const round = ([a, b]: readonly [number, number]) => [a * disc, b * disc] as const;
    return { side: disc * 2 * 1.4, right: 0, health: round(HUG.health), temp: round(HUG.temp) };
  }
  return isBattleMap ? { side: SIDE * 5, right: 0, health: [8, 10], temp: [6.25, 7.5] } : { side: SIDE, right: BESIDE, health: [1.75, 2.25], temp: [1.25, 1.6] };
};
