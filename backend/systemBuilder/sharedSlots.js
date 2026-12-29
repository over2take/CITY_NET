// Shared spell slots (approved mockup docs/mockups/shared-slots.html, 2026-12-16, all A): a character with two casting classes or more
// draws on one set of slots, sized by their casting levels added up, instead of a small set for each.
//
//   shared_slots: {
//     on: false,                        // switched off, the rest kept; unsaid, on
//     name: 'SPELL SLOTS',              // CALLED
//     refills: ['long_rest'],           // REFILLED BY these rests, all of it
//     slots: [[2], [3], [4, 2], ...],   // how many at each spell level, a row per casting level; unsaid, a FULL CASTER's
//   }
//   pool.shares: 'half'                 // on a class's pool: how much of its level counts (castingPools.js); unsaid, all of it
//
// Only pools BY SPELL LEVEL and of POINTS share, each with its own kind: POINTS simply add up, coming back as the first class's do. One
// casting class keeps its own slots (answer 3A), as does a pool NOT SHARED, and PACT MAGIC, ONE LEVEL, always. Each class keeps its own
// SPELL HIT, SAVE DC and PREPARES: they are the joined pool's `members`, a pool each, for the spells to roll with.
//
// What is spent stays on the sheet under each class's feature, read together while they share (answer 4A) and written under the first, so
// taking a second class, or the rule switched, neither gives a slot back nor takes one. Pure: choices.js poolsOf joins them.

const { restIdsOf } = require('./rests');

/** How much of a class's level counts, by what its pool says. */
const SHARES = {
  all: (level) => level,
  half: (level) => Math.floor(level / 2),
  half_up: (level) => Math.ceil(level / 2),
  third: (level) => Math.floor(level / 3),
  no: () => 0,
};
/** A FULL CASTER's slots at each spell level by casting level, 1 to 20. */
const FULL = [
  [2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1],
];
const LIMITS = { name: 30, rows: 20, levels: 10, slots: 20 };
const START = { name: 'SPELL SLOTS', refills: ['long_rest'] };
const KEYS = new Set(['on', 'name', 'refills', 'slots']);

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isCount = (n) => Number.isInteger(n) && n >= 0 && n <= LIMITS.slots;

/** Problems with a definition's `shared_slots`, pushed onto `problems`. */
const checkSharedSlots = (definition, problems) => {
  const s = definition.shared_slots;
  if (s === undefined) return;
  const bad = (part, message) => problems.push({ where: `shared_slots${part ? `, ${part}` : ''}`, message });
  if (!isPlainObject(s)) { bad('', 'Must say what the shared slots are called, and how many'); return; }
  for (const key of Object.keys(s)) if (!KEYS.has(key)) bad(key, 'Not part of shared spell slots');
  if (s.on !== undefined && typeof s.on !== 'boolean') bad('on', 'On or off');
  if (s.name !== undefined && (typeof s.name !== 'string' || !s.name.trim() || s.name.trim().length > LIMITS.name)) bad('name', `Needs a name, at most ${LIMITS.name} characters`);
  if (s.refills !== undefined) {
    const rests = restIdsOf(definition);
    if (!Array.isArray(s.refills)) bad('refills', 'Must be a list of rests');
    else s.refills.forEach((id, i) => { if (!rests.has(id)) bad(`refills ${i + 1}`, 'Not one of this system\'s rests'); });
  }
  if (s.slots !== undefined) {
    if (!Array.isArray(s.slots) || !s.slots.length || s.slots.length > LIMITS.rows) bad('slots', `A row for each casting level, 1 to ${LIMITS.rows}`);
    else s.slots.forEach((r, i) => { if (!Array.isArray(r) || r.length > LIMITS.levels || !r.every(isCount)) bad(`slots, casting level ${i + 1}`, `How many at each spell level, each 0 to ${LIMITS.slots}`); });
  }
};

/** The game's rule, every key filled in, or null where it is off or not written. */
const sharedRuleOf = (definition) => {
  const s = isPlainObject(definition) ? definition.shared_slots : undefined;
  if (!isPlainObject(s) || s.on === false) return null;
  return {
    name: typeof s.name === 'string' && s.name.trim() ? s.name.trim() : START.name,
    refills: Array.isArray(s.refills) ? s.refills.filter((id) => typeof id === 'string') : START.refills,
    slots: Array.isArray(s.slots) && s.slots.length ? s.slots.map((r) => (Array.isArray(r) ? r.map((n) => (isCount(n) ? n : 0)) : [])) : FULL,
  };
};

/** Every class's part of a pool: a joined one's members, else itself. */
const castersOf = (pools) => pools.flatMap((p) => p.members || [p]);

/**
 * A character's pools with those that share joined: `worked` [{ pool, root, level, shares }], `pool` as castingPools.js works it out, `root`
 * the class it is of (a subclass's is its class's) and `level` that class's, null for a pool that is no class's; `stored` the sheet's spent
 * counts. Each joined pool stands where its first member was: that one's `feature`, and `members`.
 */
const joinPools = (rule, worked, stored) => {
  const kept = isPlainObject(stored) ? stored : {};
  const joined = new Map();
  if (rule) {
    for (const shape of ['level', 'points']) {
      const of = worked.filter((w) => w.pool.shape === shape && w.level > 0 && w.shares !== 'no');
      const roots = [...new Set(of.map((w) => w.root))];
      if (roots.length < 2) continue;
      const members = of.map((w) => w.pool);
      const { feature, name, refill } = members[0];
      // As kept, not held to each class's own most: what is spent from all of it is kept under the first alone.
      const spentBy = (read) => members.reduce((n, m) => { const had = Number(read(kept[m.feature])); return n + (Number.isInteger(had) && had > 0 ? had : 0); }, 0);
      let pool;
      if (shape === 'level') {
        // A class counts once, however many of its pools share.
        const casting = roots.reduce((n, root) => n + Math.max(...of.filter((w) => w.root === root).map((w) => (SHARES[w.shares] || SHARES.all)(w.level))), 0);
        const row = casting > 0 ? rule.slots[Math.min(rule.slots.length, casting) - 1] : [];
        const spentAt = (level) => spentBy((had) => (isPlainObject(had) ? had[level] : 0));
        pool = { feature, name: rule.name, shape, refill: { rests: rule.refills, how: 'all' }, casting,
          levels: row.map((max, i) => ({ level: i + 1, max, spent: Math.min(max, spentAt(i + 1)) })).filter((l) => l.max > 0) };
      } else {
        const max = members.reduce((n, m) => n + m.max, 0);
        pool = { feature, name, shape, refill, max, spent: Math.min(max, spentBy((had) => had)) };
      }
      joined.set(feature, { ...pool, members: members.map(({ feature: f, name: n, hit, dc, mod, class: c, class_name: cn }) => ({ feature: f, name: n,
        ...(hit !== undefined ? { hit } : {}), ...(dc !== undefined ? { dc } : {}), ...(mod !== undefined ? { mod } : {}), ...(c !== undefined ? { class: c, class_name: cn } : {}) })) });
    }
  }
  const inside = new Set([...joined.values()].flatMap((p) => p.members.map((m) => m.feature)));
  return worked.flatMap(({ pool }) => (joined.has(pool.feature) ? [joined.get(pool.feature)] : inside.has(pool.feature) ? [] : [pool]));
};

module.exports = { SHARES, FULL, LIMITS, START, checkSharedSlots, sharedRuleOf, castersOf, joinPools };
