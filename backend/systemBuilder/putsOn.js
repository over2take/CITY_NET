// A feature that PUTS ON a condition (2026-12-28; approved mockup docs/mockups/features-and-dice.html, part 3):
//
//   puts_on: { condition: 'fury' }                   // on themselves
//   puts_on: { condition: 'blessed', who: 'picked' } // on who they pick, sent from the dice tray as healing is
//
// One press of USE (or HEAL, or its roll) pays what it costs and puts the condition on; it ends as CONDITIONS says, or when it is taken
// off. Putting it on a token is the table's (tokens/putOn.js). Pure.

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** What a feature puts on: { condition, picked }, or null. */
const putsOnOf = (f) => (isPlainObject(f.puts_on) && typeof f.puts_on.condition === 'string' ? { condition: f.puts_on.condition, picked: f.puts_on.who === 'picked' } : null);

/** Problems with a feature's `puts_on`. `conditions`: the ids of those the game offers. */
const checkPutsOn = (p, where, problems, { keys, conditions }) => {
  if (!isPlainObject(p)) { problems.push({ where, message: 'Must say which condition' }); return; }
  keys(p, new Set(['condition', 'who']), where, 'what a feature puts on');
  if (typeof p.condition !== 'string' || !conditions.has(p.condition)) problems.push({ where: `${where}, condition`, message: 'Not one of this system\'s conditions' });
  if (p.who !== undefined && p.who !== 'picked') problems.push({ where: `${where}, who`, message: 'picked (who they pick), or nothing for themselves' });
};

/** The same as the sheet says it, and as a press carries it: { putsOn: { id, name, picked } }, or {} for one that puts nothing on. */
const putsOnShown = (definition, feature) => {
  const puts = putsOnOf(feature);
  // Loaded here, as it is loaded by what loads this.
  const c = puts && require('./conditions').conditionsOf(definition).find((x) => x.id === puts.condition);
  return c ? { putsOn: { id: c.id, name: c.name, picked: puts.picked } } : {};
};

module.exports = { putsOnOf, checkPutsOn, putsOnShown };
