// The pattern of a photo token's ring (approved mockup docs/mockups/photo-tokens.html, 2026-12-24): each player picks their own character's, kept in
// `token_ring` beside the picture, so it stays with the character. How each is drawn is frontend/src/utils/ringPatterns.ts, which has the same list.

const RINGS = ['plain', 'circuit', 'code', 'binary', 'neon', 'electric', 'radar', 'glitch', 'hazard', 'heartbeat', 'runes', 'embers', 'stars'];

/** A ring as sent, or null for anything that isn't one. */
const cleanRing = (sent) => (RINGS.includes(sent) ? sent : null);

module.exports = { RINGS, cleanRing };
