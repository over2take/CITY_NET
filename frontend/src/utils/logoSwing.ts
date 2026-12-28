/** How far the sign-in screen's logo turns to each side, a little over 30 degrees, and how many seconds it takes there and back. */
export const SWING = 0.55;
export const SWING_SECONDS = 12;

/** The way the logo faces after `t` seconds: from the front to one side, back, to the other side and back (the owner, 2026-12-27: it went all the way round, and its back can't be read). */
export const logoSwing = (t: number) => SWING * Math.sin((t * 2 * Math.PI) / SWING_SECONDS);
