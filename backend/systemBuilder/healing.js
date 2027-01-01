// What heals, and how many (approved mockup docs/mockups/healing-spells.html, 2026-12-15, all A). A HEALING column (`heal`,
// itemTypes.js) is dice that give health back, rolled from the sheet as DAMAGE is; its item says who it heals:
//
//   heals: 'each'    // everyone picked gets the whole roll
//   heals: 'split'   // the roll is shared out between them, an amount each
//
// Unsaid, ONE person gets it all. Only on an item whose type has a HEALING column. Who it goes to and what that does is the
// table's (tokens/healing.js). Pure.

const { typesOf, typeNamed } = require('./itemTypes');
const { boxProblem } = require('./tierRolls');

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const MOST_DICE = 200;

/** Who a healing roll heals: one person, each of several in full, or split between them. */
const HOWS = ['one', 'each', 'split'];

/** Who an item heals: as it says, else ONE. */
const healsOf = (item) => (item && HOWS.includes(item.heals) ? item.heals : 'one');

/** Who a line's HEALING heals (2026-12-17): as the line itself says, by its card, else its item, else ONE. */
const healsOfLine = (line, item) => (line && HOWS.includes(line.heals) ? line.heals : healsOf(item));

/** And for a feature (2026-12-28): `self`, the one who used it, at once. */
const FEATURE_HOWS = [...HOWS, 'self'];
/** Who a feature's healing heals (featureHealing.js): as its `how` says, else ONE. */
const howOf = (healing) => (healing && FEATURE_HOWS.includes(healing.how) ? healing.how : 'one');

/**
 * Problems with a feature's `healing` ({ dice } or { points: true }, and `how`), pushed onto `problems`. `names` tells the sheet's
 * names; `uses`, whether the feature has uses, which points are taken from; `temp`, whether the game's health takes temporary health.
 */
const checkFeatureHealing = (h, where, problems, { keys, names, uses, temp = true }) => {
  if (!isPlainObject(h)) { problems.push({ where, message: 'Must say its dice, or that its uses are the healing' }); return; }
  keys(h, new Set(['dice', 'points', 'how', 'temp']), where, 'a feature\'s healing');
  if (h.how !== undefined && !FEATURE_HOWS.includes(h.how)) problems.push({ where: `${where}, how`, message: 'one, each (in full), split (between them) or self (themselves)' });
  if (h.temp !== undefined && h.temp !== true) problems.push({ where: `${where}, temp`, message: 'On, or nothing' });
  else if (h.temp && !temp) problems.push({ where: `${where}, temp`, message: 'Temporary health is for a game whose health is hit points' });
  if (h.points !== undefined) {
    if (h.points !== true) problems.push({ where: `${where}, points`, message: 'On, or nothing' });
    else if (h.dice !== undefined) problems.push({ where: `${where}, dice`, message: 'Its uses are the healing: no dice' });
    else if (!uses) problems.push({ where: `${where}, points`, message: 'Its uses are the healing, so it needs USES' });
    return;
  }
  if (typeof h.dice !== 'string' || !h.dice.trim()) problems.push({ where: `${where}, dice`, message: 'Dice, like 1d10 + @level' });
  else if (h.dice.length > MOST_DICE) problems.push({ where: `${where}, dice`, message: `At most ${MOST_DICE} characters` });
  else { const bad = boxProblem(h.dice, names); if (bad) problems.push({ where: `${where}, dice`, message: bad }); }
};

/** Whether an item's type has a HEALING column. */
const canHeal = (definition, item) => {
  const type = typesOf(definition).find((t) => t.id === typeNamed(definition, item.type).id);
  return !!type && type.columns.some((c) => c.kind === 'heal');
};

/** Problems with an item's `heals`, pushed onto `problems`. */
const checkHeals = (definition, item, where, problems) => {
  if (item.heals === undefined) return;
  if (!canHeal(definition, item)) problems.push({ where: `${where}, heals`, message: 'Only an item whose type has a HEALING column' });
  else if (!HOWS.includes(item.heals)) problems.push({ where: `${where}, heals`, message: 'one, each (in full) or split (between them)' });
};

module.exports = { HOWS, howOf, checkFeatureHealing, healsOf, healsOfLine, canHeal, checkHeals };
