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
//     refill: { rests: ['long_rest'], how: 'all', by: '1d4' }, // which rests; ALL, HALF (at least 1) or BY an amount
//   }
//
// What a character has spent is kept on their sheet under POOLS_KEY, by feature: a number, or by level for a pool BY SPELL
// LEVEL. None kept is none spent. Pure: choices.js gathers the features and works each pool out with poolWorked.

/** Where a sheet keeps each pool's spent slots or points, by feature id. */
const POOLS_KEY = '_pools';
const SHAPES = ['level', 'one', 'points'];
const HOWS = ['all', 'half', 'by'];
const LIMITS = { name: 30, levels: 10, rests: 10 };
const POOL_KEYS = new Set(['name', 'shape', 'levels', 'count', 'at', 'refill']);
const REFILL_KEYS = new Set(['rests', 'how', 'by']);

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Problems with a feature's `pool`, pushed onto `problems`. `formula(text, where)` is the definition check's own (it pushes
 * its own problems), `rests` the system's rest ids.
 */
const checkPool = (pool, where, { formula, rests, problems }) => {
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
    if (r.by === undefined) problems.push({ where: `${where}, refill, by`, message: 'How much comes back' });
    else formula(r.by, `${where}, refill, by`);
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

/**
 * One feature's pool as the sheet and CAST read it: { feature, name, shape, refill } with, BY SPELL LEVEL, `levels`
 * [{ level, max, spent }] (a level of none left out), or `max` and `spent`, and for ONE LEVEL `at`. `value(text)` works a
 * formula out on the character (null when it can't), `stored` is the sheet's POOLS_KEY.
 */
const poolWorked = (feature, stored, value) => {
  const pool = feature.pool;
  const had = isPlainObject(stored) && Object.prototype.hasOwnProperty.call(stored, feature.id) ? stored[feature.id] : undefined;
  const base = { feature: feature.id, name: pool.name.trim(), shape: pool.shape, refill: refillOf(pool) };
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

module.exports = { POOLS_KEY, SHAPES, HOWS, LIMITS, checkPool, poolWorked, refillOf };
