// Spells in shops (9d3e; approved mockup docs/mockups/spells-in-shops.html, 2026-12-16, all A): what a character may buy and sell of a
// game's own items, beyond whether the shop deals in them.
//
//   buying   a spell outside their classes isn't sold to them (one on no class's list is anyone's), nor one already in their
//            book, as a book keeps one of each, so one to a cart; one too high for any slot they have is, with a warning
//   selling  only what the GM lets shops BUY BACK (itemTypes.js buysBack): unsaid, spells aren't, everything else is; and never a
//            spell learned from a class, which cost nothing
//
// The GM still gives anything by GIVE.EXE. The shop window is told both (`tradeFor`) and the checkout holds to them. Pure.

const { typesOf, typeNamed, classesOf, buysBack } = require('../systemBuilder/itemTypes');
const { itemsOf, spellOf, gearNames } = require('../systemBuilder/items');
const { picksOf, poolsOf } = require('../systemBuilder/choices');
const { inReach, costOf } = require('../systemBuilder/castingPools');
const { learningsOf, learnedOf } = require('../systemBuilder/learning');

const IN_BOOK = 'IN YOUR BOOK';
const TOO_HIGH = 'NO SLOT THAT HIGH YET';
const NOT_BOUGHT = 'SHOPS DON\'T BUY THIS BACK';
const keyOf = (name) => String(name ?? '').trim().toLowerCase();

/**
 * What a shop's line is, by the game's item of its name, else (an uploaded line no item has the name of) as its own columns say, on its
 * type's shelf; or null.
 */
const thingOf = (definition, { name, catalogue, fields }) => {
  const item = itemsOf(definition).find((i) => keyOf(i.label) === keyOf(name));
  if (item) return item;
  const shelf = String(catalogue || '');
  return shelf.startsWith('type:') && keyOf(name) ? { label: String(name).trim(), type: shelf.slice(5), values: fields || {} } : null;
};

/** The classes a character has, and (9d4b3) the subclasses with spell lists of their own, by id. */
const classesHad = (definition, data) => new Set(picksOf(definition, data).filter((p) => p.list.levelled === true || p.list.spell_lists === true).map((p) => p.option.id));

/** What one reading needs of a character, worked out once for every spell. */
const readingOf = (definition, data) => ({
  had: classesHad(definition, data),
  labels: new Map(classesOf(definition).map((c) => [c.id, c.label.toUpperCase()])),
  gear: gearNames(data),
  learned: new Set(Object.values(learnedOf(data)).flatMap((ids) => (Array.isArray(ids) ? ids : []))),
  pools: poolsOf(definition, data),
});

/** What buying one spell comes to: { classes (by name), no? (why not), warn? }. */
const buyingOf = (definition, item, spell, r) => {
  const classes = spell.classes.map((id) => r.labels.get(id)).filter(Boolean);
  if (r.learned.has(item.id) || r.gear.has(keyOf(item.label))) return { classes, no: IN_BOOK };
  if (spell.classes.length && !spell.classes.some((id) => r.had.has(id))) return { classes, no: `${classes.join(' OR ') || 'ANOTHER CLASS'} ONLY` };
  return { classes, ...(inReach(r.pools, spell.level, costOf(item)) ? {} : { warn: TOO_HIGH }) };
};

/** Each spell a class taught this character, by item id, with the class's name (null where nothing they have now teaches it). */
const taughtBy = (definition, data) => {
  const labels = new Map(classesOf(definition).map((c) => [c.id, c.label.toUpperCase()]));
  const out = new Map(Object.values(learnedOf(data)).flatMap((ids) => (Array.isArray(ids) ? ids : [])).map((id) => [id, null]));
  for (const l of learningsOf(definition, data)) for (const id of l.learned) if (!out.get(id)) out.set(id, labels.get(l.option) ?? null);
  return out;
};

/**
 * Why an owned line can't be sold, or null. `line` is owned.js's: its name, and its shelf where it has one; an item by its name, or
 * an uploaded line of a type by its shelf. A thing that is neither is sold as before.
 */
const sellRefusal = (definition, data, line, taught = taughtBy(definition, data)) => {
  const item = itemsOf(definition).find((i) => keyOf(i.label) === keyOf(line.label));
  if (item) {
    if (taught.has(item.id)) return `LEARNED${taught.get(item.id) ? ` FROM ${taught.get(item.id)}` : ''}, NOT FOR SALE`;
    return buysBack(definition, typeNamed(definition, item.type), item) ? null : NOT_BOUGHT;
  }
  const shelf = String(line.catalogue || '');
  const type = shelf.startsWith('type:') ? typesOf(definition).find((t) => `type:${t.id}` === shelf) : null;
  return type && !buysBack(definition, type) ? NOT_BOUGHT : null;
};

/**
 * For the shop window: every spell's buying and each owned line's refusal, by name. `lines` are owned.js ownedItems'; `shelved` the lines on
 * the types' shelves ({ name, catalogue, fields }), for an uploaded spell that is no item.
 */
const tradeFor = (definition, data, lines, shelved = []) => {
  const r = readingOf(definition, data);
  const taught = taughtBy(definition, data);
  const buy = {};
  for (const item of [...itemsOf(definition), ...shelved.map((l) => thingOf(definition, l)).filter(Boolean)]) {
    const spell = spellOf(definition, item);
    if (spell && keyOf(item.label)) buy[keyOf(item.label)] = buyingOf(definition, item, spell, r);
  }
  const sell = {};
  for (const line of lines) { const no = sellRefusal(definition, data, line, taught); if (no) sell[keyOf(line.label)] = no; }
  return { buy, sell };
};

/** Why a cart's buys can't go through, in words, or null: `buys` [{ name, qty, catalogue, fields }], its line's. A spell one at a time, and only one they may buy. */
const buyRefusal = (definition, data, buys) => {
  let r = null;
  const seen = new Set();
  for (const { qty, ...line } of buys) {
    const item = thingOf(definition, line);
    const spell = item ? spellOf(definition, item) : null;
    if (!spell) continue;
    r = r || readingOf(definition, data);
    const { no } = buyingOf(definition, item, spell, r);
    if (no === IN_BOOK) return `${item.label} is in your book already.`;
    if (no) return `${item.label} isn't for your classes: ${no.toLowerCase()}. Your GM can still give it to you.`;
    if (qty > 1 || seen.has(keyOf(item.label))) return `A book keeps one of each spell: one ${item.label} is enough.`;
    seen.add(keyOf(item.label));
  }
  return null;
};

module.exports = { IN_BOOK, TOO_HIGH, NOT_BOUGHT, buyingOf, sellRefusal, taughtBy, tradeFor, buyRefusal };
