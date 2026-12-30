// A critical from the damage's own dice (2026-12-29; approved mockup docs/mockups/rolls-that-change-things.html, part 3, all A): enough of them
// showing their highest face, and the damage does more. Kept with the damage types beside the critical that is made on the HIT (criticals.js),
// off until a GM turns it on; a game with both counts both, and the log says each.
//
//   damage: {
//     dice_critical: {
//       on: true,
//       many: 2,               // this many of the damage's dice or more, of any size together
//       face: 6,               // showing this or higher; unsaid, each die's own highest face
//       adds: '5',             // how much more: a number, dice or a formula, read on the attacker's sheet; unsaid, nothing
//       armor: 'stops',        // armor works on what it adds too; unsaid, that lands past the armor, and no resistance is asked
//       says: 'The GM rolls on the injury table',
//       only_with: 'gore',     // a house rule (houseRules.js) it waits on
//     },
//   }
//
// Asked once of each DAMAGE as it is rolled (gearRolls.js) and never of a HEALING. Its parts are marked `critical`, for armor that wears down on
// one, and what it adds is a part of its own, `past` where armor doesn't stop it (damageTaken.js).
//
// Pure: the dice as they fell are handed in.

const { rollAmount } = require('./tierRolls');

const START = { many: 2 };
const LIMITS = { many: 20, face: 100, adds: 200, says: 200 };
const KEYS = new Set(['on', 'many', 'face', 'adds', 'armor', 'says', 'only_with']);

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const typed = (v) => typeof v === 'string' && v.trim() !== '';
const wholeIn = (v, least, most) => Number.isInteger(v) && v >= least && v <= most;

/** Problems with a definition's criticals from the damage dice, pushed onto `problems`; its `only_with` is houseRules.js's to check. */
const checkDiceCritical = (definition, problems) => {
  const c = isPlainObject(definition.damage) ? definition.damage.dice_critical : undefined;
  if (c === undefined) return;
  const where = 'damage, critical from the dice';
  const bad = (key, message) => problems.push({ where: `${where}, ${key}`, message });
  if (!isPlainObject(c)) { problems.push({ where, message: 'Must say when the dice make one' }); return; }
  for (const key of Object.keys(c)) if (!KEYS.has(key)) bad(key, 'Not part of a critical from the dice');
  if (c.on !== undefined && typeof c.on !== 'boolean') bad('on', 'true or false');
  if (c.many !== undefined && !wholeIn(c.many, 1, LIMITS.many)) bad('many', `A whole number from 1 to ${LIMITS.many}`);
  if (c.face !== undefined && !wholeIn(c.face, 1, LIMITS.face)) bad('face', `A whole number from 1 to ${LIMITS.face}, or nothing for their highest face`);
  if (c.armor !== undefined && c.armor !== 'stops') bad('armor', 'stops, or nothing where armor doesn\'t');
  if (c.says !== undefined && (typeof c.says !== 'string' || c.says.length > LIMITS.says)) bad('says', `Words, at most ${LIMITS.says} characters`);
  if (c.adds === undefined) return;
  const read = typeof c.adds === 'string' && c.adds.length <= LIMITS.adds ? rollAmount(c.adds, {}, require('./gauges').namesFor(definition), () => 0) : null;
  if (!read || 'error' in read) bad('adds', (read && read.error) || `How much: a number, dice or a formula, at most ${LIMITS.adds} characters`);
};

/** What the system says of them, whole; null while they are off. */
const diceCriticalOf = (definition) => {
  const c = definition && isPlainObject(definition.damage) ? definition.damage.dice_critical : undefined;
  if (!isPlainObject(c) || c.on !== true) return null;
  return {
    many: wholeIn(c.many, 1, LIMITS.many) ? c.many : START.many, face: wholeIn(c.face, 1, LIMITS.face) ? c.face : null,
    adds: typed(c.adds) ? c.adds.trim() : null, past: c.armor !== 'stops', says: typed(c.says) ? c.says.trim() : null,
  };
};

/**
 * What a damage's `dice` ([{ sides, rolls }]) make of it: null where that is no critical, or { value, dice, past, words }, `value` how much more
 * and `dice` what was rolled for it; `words` for its line, `total` what it came to before. `values` and `names` as its own dice were read.
 */
const criticalFromDice = (definition, dice, total, { values, names, rng }) => {
  const rule = diceCriticalOf(definition);
  if (!rule) return null;
  const count = dice.reduce((n, d) => n + d.rolls.filter((v) => v >= (rule.face ?? d.sides)).length, 0);
  if (count < rule.many) return null;
  const read = rule.adds ? rollAmount(rule.adds, values, names, rng) : {};
  const value = Math.max(0, Math.round(read.value || 0));
  const how = value && read.dice.length ? ` (${rule.adds})` : '';
  return {
    value, dice: value ? read.dice : [], past: rule.past,
    words: [`CRITICAL, ${count} ${count === 1 ? 'DIE' : 'DICE'}${value ? `: ${value} MORE${how} = ${total + value}` : ''}`, ...(rule.says ? [rule.says] : [])],
  };
};

/** A damage's parts with what a critical from its dice (criticalFromDice) made of them. */
const partsStruck = (parts, struck) => [
  ...parts.map((p) => ({ ...p, critical: true })),
  ...(struck.value ? [{ value: struck.value, label: null, type: null, critical: true, ...(struck.past ? { past: true } : {}) }] : []),
];

module.exports = { LIMITS, START, checkDiceCritical, diceCriticalOf, criticalFromDice, partsStruck };
