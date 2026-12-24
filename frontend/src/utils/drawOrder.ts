/** The order the city's flat surfaces are drawn in, all before the water (0).
 *
 * They are partly see-through, and what is drawn first hides what comes later underneath it. Left to
 * the renderer the order follows the camera: a bridge was solid from one side and showed the water
 * through it from another, and a street under water someone drew was gone from some sides. */
export const DRAW_ORDER = { grid: -4, deck: -3, pillar: -2, street: -1 } as const;
