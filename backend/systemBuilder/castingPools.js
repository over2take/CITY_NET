// Casting pools (9d1a; approved mockup docs/mockups/magic-pools.html, 2026-12-08, every recommended answer): what a class's
// magic is cast from, given by one of its features as uses are. Not one system for the whole game: a Wizard's SPELL SLOTS by
// spell level, a Warlock's few PACT MAGIC slots all at one level on a short rest, a game's MANA as points. Each feature with a
// pool has its own, so each class's comes back its own way; a feature without one has none, and a game that never gives one
// never sees magic.
//
//   pool: {
//     name: 'SPELL SLOTS',                         // CALLED: what the sheet and the log say
//     shape: 'level',                              // BY SPELL LEVEL ('level'), ONE LEVEL ('one') or POINTS ('points')
//     levels: { 1: 'slots1(@wizard_level)', 2: '3' }, // 'level': how many at each spell level, each a formula (a table read as one)
//     count: 'if(@warlock_level >= 2, 2, 1)',      // 'one' and 'points': how many slots, or how many points
//     at: 'min(5, ceil(@warlock_level / 2))',      // 'one': the level every slot is cast at
//     refill: { rests: ['long_rest'], how: 'all', by: '1d4' }, // which rests; ALL, HALF (at least 1) or BY an amount (dice too)
//     prepares: true,                              // 9d3a: THIS CLASS PREPARES, its spells waiting in the book until PREPARED
//     hit: '1d20 + @int_mod + @prof',              // 9d6e1a: SPELL HIT, what this class's spells roll to hit (dice)
//     dc: '8 + @int_mod + @prof',                  // 9d6e1a: SAVE DC, what this class's spells' saves are against
//     mod: '@int_mod',                             // 2026-12-28: MODIFIER, what @cast_mod is in its spells' dice (castMod.js)
//     shares: 'half',                              // how much this class counts where casters share slots (sharedSlots.js)
//   }
//
// SPELL HIT and SAVE DC (9d6e1a; approved mockup docs/mockups/class-spell-hit.html, 2026-12-12, all A): a class says once
// what its spells roll to hit and what their saves are against (answer 3A: on its casting pool), each read on the caster;
// a spell on one class's list uses that class's, on both of a caster's, the higher. Either left out, its spells have none.
//
// What a character has spent is kept on their sheet under POOLS_KEY, by feature: a number, or by level for a pool BY SPELL
// LEVEL. None kept is none spent. Pure: choices.js gathers the features and works each pool out with poolWorked.
//
// Spent and put back (9d1b): spentWith sets one pool's spent count (a slot ticked at the table, or put back by hand as
// Arcane Recovery is), refilledAt gives back what a rest's refill says, each pool its own way.

/** Where a sheet keeps each pool's spent slots or points, by feature id. */
const POOLS_KEY = '_pools';
// A BY amount may roll dice, as a rest's amounts do (resting.js rolls it), so it is checked as they are.
const { boxProblem } = require('./tierRolls');
/** Any name read: the character's numbers are checked as other formulas' are, by the sample, not here. */
const ANY_NAME = { known: () => true, refused: () => '' };
const SHAPES = ['level', 'one', 'points'];
const HOWS = ['all', 'half', 'by'];
const LIMITS = { name: 30, levels: 10, rests: 10, formula: 200 };
const POOL_KEYS = new Set(['name', 'shape', 'levels', 'count', 'at', 'refill', 'prepares', 'hit', 'dc', 'mod', 'shares']);
const SHARE_IDS = ['all', 'half', 'half_up', 'third', 'no'];
const REFILL_KEYS = new Set(['rests', 'how', 'by']);

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Problems with a feature's `pool`, pushed onto `problems`. `formula(text, where)` is the definition check's own (it pushes
 * its own problems), `rests` the system's rest ids, `names` the system's names, for SPELL HIT's dice (9d6e1a).
 */
const checkPool = (pool, where, { formula, rests, problems, names = ANY_NAME }) => {
  if (!isPlainObject(pool)) { problems.push({ where, message: 'Must say what it is called, its shape and how many' }); return; }
  for (const k of Object.keys(pool)) if (!POOL_KEYS.has(k)) problems.push({ where: `${where}, ${k}`, message: 'Not part of a casting pool' });
  if (typeof pool.name !== 'string' || !pool.name.trim()) problems.push({ where: `${where}, name`, message: 'Must have a name' });
  else if (pool.name.trim().length > LIMITS.name) problems.push({ where: `${where}, name`, message: `At most ${LIMITS.name} characters` });
  if (!SHAPES.includes(pool.shape)) { problems.push({ where: `${where}, shape`, message: 'level (by spell level), one (one level) or points' }); return; }
  if (pool.shape === 'level') {
    if (!isPlainObject(pool.levels) || !Object.keys(pool.levels).length) problems.push({ where: `${where}, levels`, message: 'How many at each spell level' });
    else {
      for (const [lvl, text] of Object.entries(pool.levels)) {
        const n = Number(lvl);
        if (!Number.isInteger(n) || String(n) !== lvl || n < 1 || n > LIMITS.levels) problems.push({ where: `${where}, levels, ${lvl}`, message: `A spell level from 1 to ${LIMITS.levels}` });
        else formula(text, `${where}, levels, ${lvl}`);
      }
    }
    for (const k of ['count', 'at']) if (pool[k] !== undefined) problems.push({ where: `${where}, ${k}`, message: 'Only on a pool of ONE LEVEL or POINTS: BY SPELL LEVEL says how many at each level' });
  } else {
    if (pool.levels !== undefined) problems.push({ where: `${where}, levels`, message: 'Only on a pool BY SPELL LEVEL' });
    if (pool.count === undefined) problems.push({ where: `${where}, count`, message: pool.shape === 'one' ? 'How many slots' : 'How many points' });
    else formula(pool.count, `${where}, count`);
    if (pool.shape === 'one') {
      if (pool.at === undefined) problems.push({ where: `${where}, at`, message: 'The level every slot is cast at' });
      else formula(pool.at, `${where}, at`);
    } else if (pool.at !== undefined) problems.push({ where: `${where}, at`, message: 'Only on a pool of ONE LEVEL' });
  }
  // THIS CLASS PREPARES (9d3a): on, or unsaid.
  if (pool.prepares !== undefined && pool.prepares !== true) problems.push({ where: `${where}, prepares`, message: 'true, or nothing' });
  // SHARES (sharedSlots.js): how much of its class counts; points are all in or not.
  if (pool.shares !== undefined) {
    if (pool.shape === 'one') problems.push({ where: `${where}, shares`, message: 'A pool of ONE LEVEL never shares' });
    else if (!SHARE_IDS.includes(pool.shares)) problems.push({ where: `${where}, shares`, message: 'all, half, half_up, third or no' });
    else if (pool.shape === 'points' && !['all', 'no'].includes(pool.shares)) problems.push({ where: `${where}, shares`, message: 'POINTS share all of them, or not: all or no' });
  }
  // SPELL HIT (9d6e1a): dice, read on the caster, as a weapon's HIT; SAVE DC a number formula.
  if (pool.hit !== undefined) {
    if (typeof pool.hit !== 'string' || !pool.hit.trim()) problems.push({ where: `${where}, hit`, message: 'Dice to hit, like 1d20 + @int_mod + @prof, or nothing' });
    else if (pool.hit.length > LIMITS.formula) problems.push({ where: `${where}, hit`, message: `At most ${LIMITS.formula} characters` });
    else {
      const problem = boxProblem(pool.hit, names);
      if (problem) problems.push({ where: `${where}, hit`, message: problem });
    }
  }
  if (pool.dc !== undefined) {
    if (typeof pool.dc === 'string' && pool.dc.length > LIMITS.formula) problems.push({ where: `${where}, dc`, message: `At most ${LIMITS.formula} characters` });
    else formula(pool.dc, `${where}, dc`);
  }
  if (pool.mod !== undefined) {
    if (typeof pool.mod === 'string' && pool.mod.length > LIMITS.formula) problems.push({ where: `${where}, mod`, message: `At most ${LIMITS.formula} characters` });
    else formula(pool.mod, `${where}, mod`);
  }
  const r = pool.refill;
  if (r === undefined) return;
  if (!isPlainObject(r)) { problems.push({ where: `${where}, refill`, message: 'Which rests, and how much comes back' }); return; }
  for (const k of Object.keys(r)) if (!REFILL_KEYS.has(k)) problems.push({ where: `${where}, refill, ${k}`, message: 'Not part of a refill' });
  if (r.rests !== undefined) {
    if (!Array.isArray(r.rests)) problems.push({ where: `${where}, refill, rests`, message: 'A list of this system\'s rests' });
    else {
      if (r.rests.length > LIMITS.rests) problems.push({ where: `${where}, refill, rests`, message: `At most ${LIMITS.rests}` });
      for (const id of r.rests) if (typeof id !== 'string' || !rests.has(id)) problems.push({ where: `${where}, refill, rests`, message: `${typeof id === 'string' ? id : 'That'} is not one of this system's rests` });
    }
  }
  if (r.how !== undefined && !HOWS.includes(r.how)) problems.push({ where: `${where}, refill, how`, message: 'all, half or by (an amount)' });
  if (r.how === 'by') {
    if (r.by === undefined || (typeof r.by === 'string' && !r.by.trim())) problems.push({ where: `${where}, refill, by`, message: 'How much comes back' });
    else {
      const problem = boxProblem(r.by, ANY_NAME);
      if (problem) problems.push({ where: `${where}, refill, by`, message: problem });
    }
  } else if (r.by !== undefined) problems.push({ where: `${where}, refill, by`, message: 'Only when it comes back BY an amount' });
};

/** A pool's refill as the rests read it: which rests, how much (ALL to start) and by what, or none ticked. */
const refillOf = (pool) => {
  const r = isPlainObject(pool.refill) ? pool.refill : {};
  return {
    rests: Array.isArray(r.rests) ? r.rests.filter((id) => typeof id === 'string') : [],
    how: HOWS.includes(r.how) ? r.how : 'all',
    ...(r.how === 'by' && r.by !== undefined ? { by: String(r.by) } : {}),
  };
};

/** A whole number of slots or points, never below 0: what a size formula comes to (null, a formula it can't work out, is 0). */
const whole = (v) => Math.max(0, Math.floor(Number.isFinite(v) ? v : 0));
/** A spent count kept on the sheet, held within 0 and the most. */
const spentWithin = (had, max) => Math.max(0, Math.min(max, Number.isInteger(had) ? had : 0));

/** What a caster's spells roll with, off a pool or a feature's own (learns.js `with`): its SPELL HIT as typed, its SAVE DC and MODIFIER worked out. */
const saysOf = (said, value) => {
  const worked = (k) => {
    if (typeof said[k] !== 'string' || !said[k].trim()) return {};
    const v = value(said[k]);
    return { [k]: Number.isFinite(v) ? Math.floor(v) : null };
  };
  return { ...(typeof said.hit === 'string' && said.hit.trim() ? { hit: said.hit.trim() } : {}), ...worked('dc'), ...worked('mod') };
};

/**
 * One feature's pool as the sheet and CAST read it: { feature, name, shape, refill } with, BY SPELL LEVEL, `levels`
 * [{ level, max, spent }] (a level of none left out), or `max` and `spent`, and for ONE LEVEL `at`. `value(text)` works a
 * formula out on the character (null when it can't), `stored` is the sheet's POOLS_KEY. And (9d6e1a) its SPELL HIT as
 * typed (`hit`, read on the caster where it rolls) and its SAVE DC worked out (`dc`, a whole number; null where it can't be), and its
 * MODIFIER the same way (`mod`).
 */
const poolWorked = (feature, stored, value) => {
  const pool = feature.pool;
  const had = isPlainObject(stored) && Object.prototype.hasOwnProperty.call(stored, feature.id) ? stored[feature.id] : undefined;
  const said = saysOf(pool, value);
  const base = { feature: feature.id, name: pool.name.trim(), shape: pool.shape, refill: refillOf(pool),
    ...said };
  if (pool.shape === 'level') {
    const spent = isPlainObject(had) ? had : {};
    const levels = Object.entries(pool.levels)
      .map(([lvl, text]) => ({ level: Number(lvl), max: whole(value(text)) }))
      // In level order already: an object lists its whole-number keys from the lowest.
      .filter((l) => l.max > 0)
      .map((l) => ({ ...l, spent: spentWithin(Number(spent[l.level]), l.max) }));
    return { ...base, levels };
  }
  const max = whole(value(pool.count));
  return { ...base, max, spent: spentWithin(Number(had), max), ...(pool.shape === 'one' ? { at: Math.max(1, whole(value(pool.at))) } : {}) };
};

/** The sheet's POOLS_KEY as it stands: by feature, a plain object (none kept is none spent). */
const storedOf = (data) => (isPlainObject(data) && isPlainObject(data[POOLS_KEY]) ? data[POOLS_KEY] : {});

/** One feature's spent counts stored again: a pool BY SPELL LEVEL by level, none spent left out; none at all, no entry. */
const storedWith = (stored, pool, spentByLevel, spent) => {
  const next = { ...stored };
  // A shared pool's (sharedSlots.js) is kept under its first class alone.
  for (const m of pool.members || []) delete next[m.feature];
  if (pool.shape === 'level') {
    const levels = Object.fromEntries(Object.entries(spentByLevel).filter(([, n]) => n > 0));
    if (Object.keys(levels).length) next[pool.feature] = levels; else delete next[pool.feature];
  } else if (spent > 0) next[pool.feature] = spent;
  else delete next[pool.feature];
  return next;
};

/** The pool a feature gives, or the shared one it is part of. */
const poolBy = (pools, feature) => pools.find((p) => p.feature === feature || (p.members || []).some((m) => m.feature === feature));

/** A pool BY SPELL LEVEL's spent counts, by level, as worked out. */
const spentByLevelOf = (pool) => Object.fromEntries(pool.levels.map((l) => [l.level, l.spent]));

/**
 * How many of one pool are spent, set (9d1b): { feature, level, spent }, level only on a pool BY SPELL LEVEL. `pools` are the
 * character's, as poolsOf works them out; `stored` the sheet's POOLS_KEY. Returns { ok: true, stored } or { ok: false, error }.
 */
const spentWith = (pools, stored, { feature, level, spent }) => {
  const pool = poolBy(pools, feature);
  if (!pool) return { ok: false, error: 'This character has no such casting pool' };
  const n = Number(spent);
  if (pool.shape === 'level') {
    const at = pool.levels.find((l) => l.level === Number(level));
    if (!at) return { ok: false, error: `${pool.name} has no slots at that level` };
    if (!Number.isInteger(n) || n < 0 || n > at.max) return { ok: false, error: `Between none and all ${at.max} of them` };
    return { ok: true, stored: storedWith(stored, pool, { ...spentByLevelOf(pool), [at.level]: n }) };
  }
  if (!Number.isInteger(n) || n < 0 || n > pool.max) return { ok: false, error: `Between none and all ${pool.max} of them` };
  return { ok: true, stored: storedWith(stored, pool, null, n) };
};

/** How many come back of `spent` from a most of `max`: ALL, HALF of the most (at least 1), or BY an amount; never past spent. */
const backOf = (how, max, spent, amount) => {
  const back = how === 'all' ? spent : how === 'half' ? Math.max(1, Math.floor(max / 2)) : whole(amount);
  return Math.min(spent, back);
};

/**
 * What a rest gives back to the pools it refills (9d1b): each pool whose REFILLED BY has one of `ends` (the rest and those it
 * counts as) and has some spent, ALL, HALF or BY an amount, at each level of a pool BY SPELL LEVEL. `amountOf(text)` works a BY
 * amount out once for the pool (rolling its dice), or null in a preview, when it waits on dice. Returns { stored, changes }:
 * the sheet's POOLS_KEY after, and each count that came back as { what, label, from, to } of slots or points left, `to`
 * null with `pending` (the amount) when it waits.
 */
const refilledAt = (pools, stored, ends, amountOf) => {
  let next = stored;
  const changes = [];
  for (const pool of pools) {
    const spentAt = pool.shape === 'level' ? pool.levels.filter((l) => l.spent > 0) : pool.spent > 0 ? [{ level: null, max: pool.max, spent: pool.spent }] : [];
    if (!spentAt.length || !pool.refill.rests.some((id) => ends.has(id))) continue;
    const amount = pool.refill.how === 'by' ? amountOf(pool.refill.by) : 0;
    const label = (l) => (l.level === null ? pool.name : `${pool.name} level ${l.level}`);
    const what = (l) => (l.level === null ? `pool:${pool.feature}` : `pool:${pool.feature}:${l.level}`);
    if (amount === null) {
      for (const l of spentAt) changes.push({ what: what(l), label: label(l), from: l.max - l.spent, to: null, pending: [pool.refill.by] });
      continue;
    }
    const after = new Map(spentAt.map((l) => [l.level, l.spent - backOf(pool.refill.how, l.max, l.spent, amount)]));
    // One that comes to the same is left for the rest to drop, as it drops any number that didn't move.
    for (const l of spentAt) changes.push({ what: what(l), label: label(l), from: l.max - l.spent, to: l.max - after.get(l.level) });
    next = pool.shape === 'level'
      ? storedWith(next, pool, { ...spentByLevelOf(pool), ...Object.fromEntries(after) })
      : storedWith(next, pool, null, after.get(null));
  }
  return { stored: next, changes };
};

/** A spell's COST for a pool of points (its `cost` column), or null where it says none. */
const costOf = (item) => {
  const cost = isPlainObject(item.values) ? item.values.cost : undefined;
  return typeof cost === 'number' && Number.isFinite(cost) && cost >= 0 ? cost : null;
};

/**
 * Whether any of a character's pools could pay for a spell, full (9d3d; the user, 2026-12-09: a spell too high is shown,
 * marked, and only the GM prepares it): a cantrip always; else a slot of its level or higher BY SPELL LEVEL, ONE LEVEL at or
 * above it, or a pool of points holding its COST. `pools` as poolWorked gives them.
 */
const inReach = (pools, level, cost) => level === 0 || pools.some((p) => {
  if (p.shape === 'level') return p.levels.some((l) => l.level >= level && l.max > 0);
  if (p.shape === 'one') return p.at >= level && p.max > 0;
  return cost !== null && p.max >= cost;
});

module.exports = { saysOf, SHARE_IDS, poolBy, POOLS_KEY, SHAPES, HOWS, LIMITS, checkPool, poolWorked, refillOf, storedOf, spentWith, refilledAt, costOf, inReach };
