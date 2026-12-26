// The GM's own pictures in place of the ones on the city's generated signs (SIGN_ART, 2026-12-26): one for each sign that has one, on every map of
// the server. Each is kept twice: cut to its sign, which is what everyone's map loads, and as it was picked, so how it fits can change later.

/** How many different pictures each kind of sign has. The browser's own list is frontend/src/modules/signs/generated/sheet.ts. */
const SIGNS = { banner: 14, screen: 3, poster: 13, blade: 8, corp: 8, neon: 16, shop: 7 };
/** How a picture fits its sign: cut off at the edges, stretched, repeated, or all of it with its own colors around it. */
const FITS = ['zoom', 'fill', 'tile', 'whole'];
const MOST_ACROSS = 6;

/** Whether there is such a sign. */
const isSign = (kind, cell) => Object.hasOwn(SIGNS, kind) && Number.isInteger(cell) && cell >= 0 && cell < SIGNS[kind];

/** How it fits, as sent: ZOOM TO FIT unless it says otherwise. `across` only matters for a repeated one. */
const fitOf = ({ fit, across, light }) => ({
  fit: FITS.includes(fit) ? fit : 'zoom',
  across: Math.min(MOST_ACROSS, Math.max(1, Math.round(Number(across)) || 2)),
  light: /^#[0-9a-f]{6}$/i.test(light ?? '') ? light.toLowerCase() : '#ffffff',
});

/** What a file is, from its first bytes and never its name: the two kinds the browser makes, or null. */
const pictureKind = (bytes) => {
  if (!bytes || bytes.length < 12) return null;
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return '.png';
  if (bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') return '.webp';
  return null;
};

module.exports = { SIGNS, FITS, MOST_ACROSS, isSign, fitOf, pictureKind };
