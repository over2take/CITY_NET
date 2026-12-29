// SHOW WHAT EACH ROLLS, on a group of stats (2026-12-29; approved mockup docs/mockups/features-and-dice.html, part 9): what each of its
// stats adds to its roll, worked out, for the sheet to say by its ROLL: "ROLL +7". Off everywhere until the GM turns it on (`rolls: true`
// on the group).
//
// Only for a stat with one roll, and one that adds a plain number to what its dice show: with several there is no saying which, and a
// roll that counts successes or symbols comes to something else. What the roll itself would add, by the same reading
// (tableRolls.addsOf): changes a player picks and what a condition takes off every roll are said when it is rolled. Pure.
const { rollsFor, addsOf } = require('./tableRolls');

const PLAIN = new Set(['sum', 'highest', 'lowest']);
const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** The stats it is shown for, each with its one roll, by id. */
const totalledOf = (definition) => (Array.isArray(definition && definition.stats) ? definition.stats : [])
  .filter((g) => isPlainObject(g) && g.rolls === true && Array.isArray(g.stats))
  .flatMap((g) => g.stats.filter((s) => isPlainObject(s) && typeof s.id === 'string'))
  .flatMap((s) => {
    const rolls = rollsFor(definition, s.id);
    return rolls.length === 1 && typeof rolls[0].add === 'string' && PLAIN.has(rolls[0].read ?? 'sum') ? [[s.id, rolls[0]]] : [];
  });

/** What each adds on this character, by the stat's id; or null where the game shows none. */
const rollTotals = (definition, data) => {
  const stats = totalledOf(definition);
  if (!stats.length) return null;
  const adds = addsOf(definition, data);
  return Object.fromEntries(stats.map(([id, roll]) => [id, adds(roll, id)]).filter(([, n]) => Number.isFinite(n)));
};

module.exports = { rollTotals };
