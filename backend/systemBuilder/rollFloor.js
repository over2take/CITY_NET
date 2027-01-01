// A lowest number on a roll (approved mockup docs/mockups/features-and-dice.html, part 7, 2026-12-28): one of a feature's CHANGES A ROLL
// that is always on, where the others are the player's to pick.
//
//   changes: [{ roll: 'check', least: '10', of: 'total', if: '@this > 0' }]
//
// `least` is a number or a formula read as the roll's own are (@this the stat rolled); `of` what counts as at least that, the total, or
// each die where it doesn't say; `if` when: with none, always. A die never counts as more than its highest face. With two, the higher.
// Pure: choices.js checks them, tableRolls.js asks what a roll has, and rollStyles.js makeRoll counts them.

const KEYS = new Set(['roll', 'least', 'of', 'if']);
const MOST_TEXT = 200;

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);

/** Whether one of CHANGES A ROLL is a lowest number, not a change the player picks. */
const isFloor = (c) => isPlainObject(c) && c.least !== undefined;

/** Problems with one, pushed onto `problems`; its roll is checked with the others'. `formula` checks text as a formula is. */
const checkFloor = (c, at, problems, formula) => {
  for (const key of Object.keys(c)) if (!KEYS.has(key)) problems.push({ where: `${at}, ${key}`, message: 'Not part of a lowest number' });
  if (c.of !== undefined && c.of !== 'total') problems.push({ where: `${at}, of`, message: 'total, or nothing for each die' });
  for (const key of ['least', 'if']) {
    if (key === 'if' && c.if === undefined) continue;
    if (typeof c[key] === 'string' && c[key].length > MOST_TEXT) problems.push({ where: `${at}, ${key}`, message: `At most ${MOST_TEXT} characters` });
    else formula(c[key], `${at}, ${key}`);
  }
};

/** What a roll counts as at least, of the `features` a character has: { die, total }, each a number or null. `value` works a formula out. */
const floorsOn = (features, rollId, value) => {
  const floors = { die: null, total: null };
  for (const c of features.flatMap((f) => list(f.changes))) {
    if (!isFloor(c) || c.roll !== rollId || (typeof c.if === 'string' && !value(c.if))) continue;
    const least = Math.floor(value(c.least));
    const of = c.of === 'total' ? 'total' : 'die';
    if (Number.isFinite(least) && (floors[of] === null || least > floors[of])) floors[of] = least;
  }
  return floors;
};

module.exports = { isFloor, checkFloor, floorsOn, MOST_TEXT };
