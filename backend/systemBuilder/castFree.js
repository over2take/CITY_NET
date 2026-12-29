// CAST FREE (approved mockup docs/mockups/spells-attacks-rerolls.html, part 4, 2026-12-29, all A): a spell a feature taught, cast with no slot, by
// that feature's own uses or by nothing (learns.js `paid`), at the spell's own level. CAST still takes a slot, a button beside it.
// Or a slot AND one of its uses, `paid: 'both'` (2026-12-29): no button of its own, but CAST takes both. Pure.

const { usesOf, USES_KEY } = require('./choices');
const { teachesAny, learningsOf } = require('./learning');
const { itemsOf, spellOf } = require('./items');

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** What a character has that lets spells be cast free, each with the uses it has left (null where it costs nothing). */
const freeLearnings = (definition, data) => {
  if (!teachesAny(definition, (l) => l.paid)) return [];
  const uses = usesOf(definition, data);
  return learningsOf(definition, data).filter((l) => l.paid).map((l) => {
    const u = uses.find((x) => x.feature.id === l.feature.id);
    return { feature: l.feature.id, name: l.feature.label || l.feature.id, spells: l.learned, left: l.paid === 'free' ? null : u ? Math.max(0, u.max - u.spent) : 0, spent: u ? u.spent : 0, free: l.paid === 'free', ...(l.paid === 'both' ? { both: true } : {}), ...(l.known ? { marks: true } : {}) };
  });
};

/** The ways one spell may be cast free: [{ feature, name, left }]. A cantrip costs nothing as it is. */
const freeWaysOf = (definition, data, itemId, from = freeLearnings(definition, data)) => {
  const mine = from.filter((l) => !l.both && l.spells.includes(itemId));
  if (!mine.length) return [];
  const item = itemsOf(definition).find((i) => i.id === itemId);
  const spell = item ? spellOf(definition, item) : null;
  return spell && spell.level > 0 ? mine.map(({ feature, name, left }) => ({ feature, name, left })) : [];
};

/**
 * The feature whose use CAST spends besides the slot: { feature, name, left }, or null. Only where nothing else of theirs taught them the
 * spell: known by their class too, a slot is enough, unless it was picked from those they know, to be cast so. Of several, the one with the
 * most left.
 */
const alsoSpends = (definition, data, itemId, from = freeLearnings(definition, data)) => {
  const all = from.filter((l) => l.both && l.spells.includes(itemId));
  if (!all.length) return null;
  const by = new Set(all.map((l) => l.feature));
  const elsewhere = learningsOf(definition, data).some((l) => !by.has(l.feature.id) && !l.known && l.learned.includes(itemId));
  const mine = elsewhere ? all.filter((l) => l.marks) : all;
  if (!mine.length) return null;
  const { feature, name, left } = mine.reduce((a, b) => (b.left > a.left ? b : a));
  return { feature, name, left };
};

/** The sheet with one of its uses spent; as it was where it costs nothing. */
const spentFree = (sheet, way) => {
  if (way.left === null) return sheet;
  const used = isPlainObject(sheet[USES_KEY]) ? sheet[USES_KEY] : {};
  return { ...sheet, [USES_KEY]: { ...used, [way.feature]: (Number.isInteger(used[way.feature]) ? used[way.feature] : 0) + 1 } };
};

module.exports = { freeLearnings, freeWaysOf, alsoSpends, spentFree };
