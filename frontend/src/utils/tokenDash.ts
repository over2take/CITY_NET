// A melee attacker's dash (approved mockup docs/mockups/weapon-animations.html, 2026-12-22; the user: "the player should move back to
// original location after the animation"): their drawn token runs up to the target, strikes, and goes back to where it stood. Only what
// is drawn moves: the token's place, saved or on its way somewhere, is never touched, so nothing can be left behind. Every screen plays
// its own from the attackResult it hears. Pure but for the dashes under way.

/** How long each part lasts, in ms: there, the strike (its animation's own time, where said), back. */
export const DASH = { out: 200, strike: 350, back: 300 };
/** How far short of the target it stops, on the city map and on a battle map, whose tokens are bigger. */
const SHORT = { map: 5, battle: 9 };

interface Place { x: number; z: number }
const dashes = new Map<number, { at: number; to: Place; short: number; strike: number }>();

export const startDash = (id: number, to: Place, battle: boolean, now: number, strike = DASH.strike) => { dashes.set(id, { at: now, to, short: battle ? SHORT.battle : SHORT.map, strike }); };

/** How far along it is, 0 where it stood to 1 beside the target; null once it is back. */
export const dashShare = (ms: number, strike = DASH.strike): number | null => {
  if (ms < DASH.out) { const t = Math.max(0, ms) / DASH.out; return 1 - (1 - t) * (1 - t); }
  if (ms < DASH.out + strike) return 1;
  const t = (ms - DASH.out - strike) / DASH.back;
  return t < 1 ? 1 - t * t * (3 - 2 * t) : null;
};

/** What to add to where a token is drawn now; null with no dash. One already beside the target stays put. */
export const dashOffset = (id: number, from: Place, now: number): Place | null => {
  const dash = dashes.get(id);
  if (!dash) return null;
  const share = dashShare(now - dash.at, dash.strike);
  if (share === null) { dashes.delete(id); return null; }
  const dx = dash.to.x - from.x;
  const dz = dash.to.z - from.z;
  const far = Math.hypot(dx, dz);
  if (far <= dash.short) return { x: 0, z: 0 };
  const go = (share * (far - dash.short)) / far;
  return { x: dx * go, z: dz * go };
};
