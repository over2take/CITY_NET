// What using a feature costs (2026-12-28; approved mockup docs/mockups/features-and-dice.html, part 2). A feature with USES spends its
// own, as it always has. One that SPENDS takes them from another feature the character has, or takes a slot of a casting pool:
//
//   spends: { feature: 'focus', count: 2 }   // two of FOCUS's uses: one count for several features, refilled as FOCUS is
//   spends: { slot: 2 }                      // a slot of 2nd level or higher, the player picking which; its dice may read @slot, its level
//
//   spends: { feature: 'focus', upto: '@level' }   // as many of FOCUS's uses as they pick when they press it (2026-12-29; approved mockup
//                                                  // docs/mockups/spells-attacks-rerolls.html, part 7), from `count` (1) up to that; its dice may read @spent
//
// Never both that and uses of its own. USE, HEAL and the feature's own roll all pay here. Pure: the sheet is handed in, and the sheet to
// store comes back.

const { putsOnOf, putsOnShown } = require('./putsOn');
const { POOLS_KEY, poolBy, storedOf, spentWith } = require('./castingPools');

/** The most uses one feature spends of another's, and the highest slot it may ask for. */
const LIMITS = { count: 99, slot: 10 };
/** The name a feature's dice read its slot's level by. */
const SLOT = 'slot';
/** And how many it spent, where they pick. */
const SPENT = 'spent';

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const nameOf = (f) => (typeof f.label === 'string' && f.label.trim() ? f.label.trim() : f.id);
const spendsOf = (f) => (isPlainObject(f.spends) ? f.spends : null);
/** THEY PICK: the most one press may spend, as typed, or null for a set number. */
const uptoOf = (f) => (spendsOf(f) && slotOf(f) === null && typeof f.spends.upto === 'string' && f.spends.upto.trim() ? f.spends.upto : null);
const slotOf = (f) => (spendsOf(f) && Number.isInteger(f.spends.slot) ? f.spends.slot : null);

/** Problems with a feature's `spends`. `withUses`: the features with uses, by id. */
const checkSpends = (feature, where, problems, { keys, withUses, formula = () => {} }) => {
  const s = feature.spends;
  if (!isPlainObject(s)) { problems.push({ where, message: 'Must say whose uses, or a slot' }); return; }
  keys(s, new Set(['feature', 'count', 'slot', 'upto']), where, 'what a feature spends');
  if (feature.uses !== undefined) problems.push({ where, message: 'It has uses of its own to spend: one or the other' });
  if (s.slot !== undefined) {
    if (!Number.isInteger(s.slot) || s.slot < 1 || s.slot > LIMITS.slot) problems.push({ where: `${where}, slot`, message: `A slot's level from 1 to ${LIMITS.slot}` });
    if (s.feature !== undefined || s.count !== undefined || s.upto !== undefined) problems.push({ where, message: 'A slot, or another feature\'s uses: not both' });
    return;
  }
  if (typeof s.feature !== 'string' || !withUses.has(s.feature)) problems.push({ where: `${where}, feature`, message: 'Not one of this system\'s features with uses' });
  if (s.count !== undefined && (!Number.isInteger(s.count) || s.count < 1 || s.count > LIMITS.count)) problems.push({ where: `${where}, count`, message: `From 1 to ${LIMITS.count}` });
  if (s.upto !== undefined) formula(s.upto, `${where}, up to`);
};

const leastOf = (spends) => (spends && Number.isInteger(spends.count) ? spends.count : 1);
/** The most one press may spend, where they pick: its UP TO on this character, whole, never past the most a feature may. */
const mostOf = (definition, sheet, feature) => {
  const v = require('./choices').valueOn(definition, sheet, uptoOf(feature));
  return Number.isFinite(v) ? Math.min(LIMITS.count, Math.floor(v)) : 0;
};
/** That, by feature, of those that let them pick. */
const spendsMost = (definition, sheet, features) => Object.fromEntries(features.filter((f) => uptoOf(f) !== null).map((f) => [f.id, mostOf(definition, sheet, f)]));

/**
 * One use of `feature` paid for. `action` names the slot where it takes one: { pool, level? }, or how many where they pick:
 * { spent }. Gives { ok: true, data, paid, slot?, spent? }: `paid` the log's words ("2 FOCUS · 3 LEFT"; null where it costs nothing), `slot` the
 * level of the slot spent, `spent` how many they picked. Or { ok: false, error }.
 */
const payFor = (definition, sheet, feature, action = {}) => {
  const { usesOf, poolsOf, USES_KEY } = require('./choices');
  const { ordinal } = require('./casting');
  const fail = (error) => ({ ok: false, error });
  const spends = spendsOf(feature);
  const least = slotOf(feature);
  if (least !== null) {
    const pool = typeof action.pool === 'string' ? poolBy(poolsOf(definition, sheet), action.pool) : null;
    if (!pool || pool.shape === 'points') return fail(`Pick a slot of ${ordinal(least)} level or higher`);
    const row = pool.shape === 'level' ? pool.levels.find((l) => l.level === action.level) : { level: pool.at, max: pool.max, spent: pool.spent };
    if (!row || row.level < least) return fail(`Pick a slot of ${ordinal(least)} level or higher`);
    if (row.spent >= row.max) return fail(`No ${ordinal(row.level)}-level ${pool.name} left`);
    const { stored } = spentWith([pool], storedOf(sheet), { feature: pool.feature, level: row.level, spent: row.spent + 1 });
    return { ok: true, data: { ...sheet, [POOLS_KEY]: stored }, slot: row.level, paid: `${pool.name} AT ${ordinal(row.level)} LEVEL · ${row.max - row.spent - 1} LEFT`.toUpperCase() };
  }
  const from = spends ? spends.feature : feature.id;
  const picked = uptoOf(feature) !== null;
  const count = picked ? action.spent : leastOf(spends);
  if (picked) {
    const [low, high] = [leastOf(spends), mostOf(definition, sheet, feature)];
    if (!Number.isInteger(count) || count < low || count > high) return fail(high < low ? `${nameOf(feature)} can't be used yet` : `${nameOf(feature)} spends from ${low} to ${high}: pick how many`);
  }
  if (!spends && !isPlainObject(feature.uses)) return { ok: true, data: sheet, paid: null };
  const uses = usesOf(definition, sheet).find((u) => u.feature.id === from);
  if (!uses) return fail(`This character doesn't have what ${nameOf(feature)} spends`);
  const name = nameOf(uses.feature);
  const left = uses.max - uses.spent;
  if (left < count) return fail(left === 0 ? `No ${name} left: rest, or ask your GM` : `${nameOf(feature)} spends ${count} ${name}: only ${left} left`);
  return {
    ok: true, ...(picked ? { spent: count } : {}), paid: `${spends ? `${count} ${name.toUpperCase()} · ` : ''}${left - count} LEFT`,
    data: { ...sheet, [USES_KEY]: { ...(isPlainObject(sheet[USES_KEY]) ? sheet[USES_KEY] : {}), [from]: uses.spent + count } },
  };
};

/**
 * USE pressed on a feature that spends, or puts a condition on: { feature, pool?, level? }. Gives { ok: true, data, used: { name, paid, putsOn? } }
 * (`putsOn`: putsOn.js putsOnShown's) or { ok: false, error }.
 */
const featureUse = (definition, sheet, action) => {
  const feature = require('./choices').featuresHad(definition, sheet).find((f) => f.id === action.feature);
  if (!feature || !(spendsOf(feature) || putsOnOf(feature))) return { ok: false, error: 'This character has no such feature to use' };
  const done = payFor(definition, sheet, feature, action);
  return done.ok ? { ok: true, data: done.data, used: { name: nameOf(feature), paid: done.paid, ...putsOnShown(definition, feature) } } : done;
};

/** Its line in the log: "Wren used STAGGERING BLOW · 1 FOCUS · 4 LEFT", with what it put on them (`used.on`, tokens/putOn.js): "Bram used FURY · 2 LEFT · FURY ON". */
const useLine = (who, used) => `${who} used ${used.name.toUpperCase()}${used.paid ? ` · ${used.paid}` : ''}${used.on ? ` · ${used.on}` : ''}`;

/** What a feature spends as the sheet says it, never whose sheet it is on: { feature, label, count, pick? } or { slot }. `named` finds a feature's name by id. */
const spendsShown = (feature, named) => {
  const spends = spendsOf(feature);
  if (!spends) return {};
  if (slotOf(feature) !== null) return { spends: { slot: spends.slot } };
  return named(spends.feature) ? { spends: { feature: spends.feature, label: named(spends.feature), count: leastOf(spends), ...(uptoOf(feature) === null ? {} : { pick: true }) } } : {};
};

module.exports = { SLOT, SPENT, uptoOf, spendsMost, LIMITS, checkSpends, payFor, featureUse, useLine, spendsShown, spendsOf, slotOf };
