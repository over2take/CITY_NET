// CAST (9d3a3; approved mockups docs/mockups/magic-pools.html, 2026-12-08, and spells-at-the-table.html, 2026-12-09, all
// recommended): a spell cast from the casting pools. A cantrip costs nothing. Any other is paid by the pool the caster picks
// (answer 4A: any pool of theirs that can, the GM judging the rest): a pool BY SPELL LEVEL with one slot of the spell's level
// or higher (cast higher, extra dice changed by hand, answer 8A), a pool of ONE LEVEL with one slot when its level is the
// spell's or higher, a pool of POINTS with the spell's COST (the type's NUMBER column `cost`). A player casts what is ready or
// prepared from their book (a carried line of its name); the GM casts any spell of the book. Its damage is rolled after,
// as any line of gear's DAMAGE is (gearRolls.js), so a hit on a target goes as one always has.
//
// Pure: the sheet's POOLS_KEY after, and the words of the log's line. The socket (sockets/choices.js castFromPool) keeps and says it.

const { POOLS_KEY, storedOf, spentWith } = require('./castingPools');
const { poolsOf } = require('./choices');
const { itemsOf, spellOf, alwaysReady, stateOf, carriedNames, carriedIn } = require('./items');

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** A spell level as the log says it: 1st, 2nd, 3rd, 4th, 11th, 21st. */
const ordinal = (n) => {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
};

/** The spell's COST for a pool of points (its `cost` column), or null where it says none. */
const costOf = (item) => {
  const cost = isPlainObject(item.values) ? item.values.cost : undefined;
  return typeof cost === 'number' && Number.isFinite(cost) && cost >= 0 ? cost : null;
};

/**
 * One CAST: { item, feature, level } (the pool's feature and, BY SPELL LEVEL, the slot's level; neither for a cantrip).
 * Gives { ok: true, data, name, words } with the sheet's spent counts after, or { ok: false, error } in words.
 */
const castAction = (definition, data, action, { gm = false } = {}) => {
  const sheet = isPlainObject(data) ? data : {};
  const fail = (error) => ({ ok: false, error });
  if (!isPlainObject(action)) return fail('Nothing to cast');
  const item = itemsOf(definition).find((i) => i.id === action.item);
  const spell = item ? spellOf(definition, item) : null;
  if (!spell) return fail('Not a spell of this game');
  const name = item.label || item.id;
  if (!carriedIn(carriedNames(sheet), item)) return fail(`${name} isn't in their book`);
  if (!gm && !alwaysReady(definition, sheet, spell) && !stateOf(sheet, item.id).attuned) return fail(`${name} isn't prepared`);
  if (spell.level === 0) return { ok: true, data: sheet, name, words: 'a cantrip, nothing spent' };

  const pool = poolsOf(definition, sheet).find((p) => p.feature === action.feature);
  if (!pool) return fail(typeof action.feature === 'string' ? 'This character has no such casting pool' : 'Which pool pays for it?');
  const at = ordinal(spell.level);
  // Every count is checked above, so the pool always takes it.
  const spend = (more) => {
    const { stored } = spentWith([pool], storedOf(sheet), { feature: pool.feature, ...more });
    const next = { ...sheet, [POOLS_KEY]: stored };
    if (!Object.keys(stored).length) delete next[POOLS_KEY];
    return next;
  };
  let paid;
  let words;
  if (pool.shape === 'level') {
    const level = Number(action.level);
    if (!Number.isInteger(level)) return fail(`Which level of ${pool.name}?`);
    if (level < spell.level) return fail(`A ${at}-level spell takes a slot of ${at} level or higher`);
    const row = pool.levels.find((l) => l.level === level);
    if (!row) return fail(`${pool.name} has no slots at ${ordinal(level)} level`);
    if (row.spent >= row.max) return fail(`No ${ordinal(level)}-level ${pool.name} left`);
    paid = spend({ level, spent: row.spent + 1 });
    words = `${pool.name} at ${ordinal(level)} level${level > spell.level ? ' (cast higher: extra dice by hand)' : ''}`;
  } else if (pool.shape === 'one') {
    if (pool.at < spell.level) return fail(`${pool.name} is cast at ${ordinal(pool.at)} level: too low for a ${at}-level spell`);
    if (pool.spent >= pool.max) return fail(`No ${pool.name} left`);
    paid = spend({ spent: pool.spent + 1 });
    words = `${pool.name} at ${ordinal(pool.at)} level${pool.at > spell.level ? ' (cast higher: extra dice by hand)' : ''}`;
  } else {
    const cost = costOf(item);
    if (cost === null) return fail(`${name} has no COST: a pool of points can't pay for it`);
    const left = pool.max - pool.spent;
    if (cost > left) return fail(`Not enough ${pool.name}: ${cost} needed, ${left} left`);
    paid = spend({ spent: pool.spent + cost });
    words = `${cost} ${pool.name}`;
  }
  return { ok: true, data: paid, name, words };
};

/** The log's line for a CAST: "Wren cast MAGIC MISSILE · SPELL SLOTS at 1st level". */
const castLine = (who, cast) => `${who} cast ${String(cast.name).toUpperCase()} · ${cast.words}`;

module.exports = { ordinal, costOf, castAction, castLine };
