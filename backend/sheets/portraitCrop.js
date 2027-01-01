// Where a character's face is in their picture (2026-12-27; approved mockup docs/mockups/photo-tokens.html): CROP.EXE's answer, kept as
// JSON in `portrait_crop` beside `portrait_url`, for the tracker, the cards and the photo tokens. The picture itself is never changed: one
// with its background cut out by hand is a second, smaller file, `cut`. frontend/src/utils/portraitCrop.ts reads it.
//
//   x, y   the middle of the circle, as parts of the picture's width and height
//   z      how far zoomed in: at 1 the circle is as wide as the picture's shorter side
//   line   how far down it comes out over the ring: 0 the circle's middle, 1 its bottom, below -1.3 not at all
//   a      the picture's width over its height
//   open   it has a see-through background, so it comes out over the ring

const LIMITS = { x: [0, 1], y: [0, 1], z: [0.7, 4], line: [-1.4, 1], a: [0.05, 20] };

/** A crop as sent, held to its limits; null for anything that isn't one. Never its `cut`: only the server says which file that is. */
const cleanCrop = (sent) => {
  let c = sent;
  if (typeof c === 'string') { try { c = JSON.parse(c); } catch { return null; } }
  if (!c || typeof c !== 'object') return null;
  const out = {};
  for (const [key, [low, high]] of Object.entries(LIMITS)) {
    if (typeof c[key] !== 'number' || !Number.isFinite(c[key])) return null;
    out[key] = Math.round(Math.min(high, Math.max(low, c[key])) * 1e4) / 1e4;
  }
  return { ...out, open: c.open === true };
};

/** The cut-out file of a crop as kept, if it has one. */
const cutOf = (kept) => { try { return JSON.parse(kept || '{}').cut || null; } catch { return null; } };

/** What a side's ring is drawn in, where the token doesn't say (frontend/src/utils/tokenGem.ts SIDE_COLOR). */
const RING = { enemy_rhombus: '#ff0000', friendly_rhombus: '#00ccff' };
/** The color of whoever's ring: the one the GM gave an NPC (`own`), else its side's; a player's own token's; or null for one with no token. */
const ringColor = (token, own = null) => own || (token ? RING[token.shape] || token.color || null : null);

module.exports = { cleanCrop, cutOf, ringColor };
