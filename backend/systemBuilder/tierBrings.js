// What an NPC tier brings beside its numbers (approved mockup docs/mockups/features-and-dice.html, 2026-12-28), so one made with
// GENERATE_SHEET has its attacks and what it resists at once:
//
//   brings: [
//     { item: 'healing_draught', qty: 2 },                                        // one of ITEMS, as it is there
//     { name: 'Bite', type: 'weapons', qty: 1, values: { damage: '1d6 + 4' } },   // its own: a line of a type, on no list; with
//                                                 // `attacks` and `animation` of its own where it says them, as an item's (attackWays.js)
//   ],
//   resistances: [{ kind: 'vulnerable', type: 'fire' }]                           // as a feature's (resistances.js)
//
// Each lands in hand, and what works worn, or in a slot, is put on where the rules let it be; where they don't it is carried.
// The resistances are the sheet's own by hand, the GM's, so they can be changed there. A tier with neither is as it was.
//
// Pure: the definition's checks, the running game and TRY IT read it.

const { ownTypes, typeNamed, checkItemType, linesOf } = require('./itemTypes');
const { itemsOf, itemAction } = require('./items');
const { attacksProblem, animationProblem } = require('./attackWays');
const { checkResistances, handIn, HAND_KEY } = require('./resistances');
const { tierSheetOf } = require('./ranks');
const { skillHitProblem } = require('./skillHit');

const LIMITS = { brings: 20, name: 80, qty: 999 };
const KEYS = new Set(['item', 'name', 'type', 'qty', 'values', 'attacks', 'animation']);

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);
const named = (v) => typeof v === 'string' && !!v.trim();

/** Problems with a tier's `brings` and `resistances`, pushed onto `problems`. `known` says whether dice may read a name. */
const checkBrings = (definition, tier, where, problems, known) => {
  checkResistances(tier.resistances, `${where}, resistance`, definition, problems);
  if (tier.brings === undefined) return;
  if (!Array.isArray(tier.brings)) { problems.push({ where: `${where}, brings`, message: 'Must be a list of what it brings' }); return; }
  if (tier.brings.length > LIMITS.brings) problems.push({ where: `${where}, brings`, message: `At most ${LIMITS.brings} things` });
  const items = new Set(itemsOf(definition).map((i) => i.id));
  const names = { rolled: (t) => skillHitProblem(definition, t), known, refused: (n) => `@${n}: no stat or formula is called that` };
  tier.brings.slice(0, LIMITS.brings).forEach((b, i) => {
    const at = `${where}, brings ${i + 1}`;
    if (!isPlainObject(b)) { problems.push({ where: at, message: 'Must be an item, or a thing of its own' }); return; }
    for (const key of Object.keys(b)) if (!KEYS.has(key)) problems.push({ where: `${at}, ${key}`, message: 'Not part of what a tier brings' });
    if (b.qty !== undefined && (!Number.isInteger(b.qty) || b.qty < 1 || b.qty > LIMITS.qty)) problems.push({ where: `${at}, qty`, message: `How many: 1 to ${LIMITS.qty}` });
    if (b.item !== undefined) {
      if (!items.has(b.item)) problems.push({ where: at, message: 'Not one of this system\'s items' });
      if (['name', 'type', 'values', 'attacks', 'animation'].some((k) => b[k] !== undefined)) problems.push({ where: at, message: 'An item is as it is in ITEMS: only how many' });
      return;
    }
    if (!named(b.name)) problems.push({ where: `${at}, name`, message: 'Required' });
    else if (b.name.length > LIMITS.name) problems.push({ where: `${at}, name`, message: `Longer than ${LIMITS.name} characters` });
    for (const [key, message] of [['attacks', attacksProblem(b.attacks)], ['animation', animationProblem(b.animation)]]) if (message) problems.push({ where: `${at}, ${key}`, message });
    checkItemType(definition, { id: '', type: b.type, values: b.values }, at, problems, names);
  });
};

/** A line of gear for one thing brought, or null where its item is gone. */
const lineOf = (definition, b) => {
  const item = b.item === undefined ? null : itemsOf(definition).find((i) => i.id === b.item);
  const name = b.item === undefined ? b.name : item && (item.label || item.id);
  if (!named(name)) return null;
  return {
    name: name.trim(), qty: Number.isInteger(b.qty) ? b.qty : 1, enc: '', bundled: false, carry: 'readied', location: '',
    ...(ownTypes(definition) ? { type: typeNamed(definition, item ? item.type : b.type).id } : {}),
    ...(!item && isPlainObject(b.values) && Object.keys(b.values).length ? { values: b.values } : {}),
    ...(!item && b.attacks ? { attacks: b.attacks } : {}), ...(!item && b.animation ? { animation: b.animation } : {}),
  };
};

/** An item put to use as the GM would: installed, or worn and into its slot, or a spell prepared; what doesn't fit it is refused (items.js). */
const putOn = (definition, data, item) => ['install', 'wear', 'attune'].reduce((d, kind) => {
  const done = itemAction(definition, d, { kind, item: item.id }, { gm: true });
  return done.ok ? done.data : d;
}, data);

/**
 * The sheet a tier starts an NPC with, from its values as worked out (`rolled`, tierRolls.js): its ranks as steps, what it brings and
 * resists, worked out by `recompute`, the game's own. Where something is brought, worked out before it is put on too, as what it needs reads the sheet.
 */
const tierDataOf = (definition, tier, rolled, recompute) => {
  let data = tierSheetOf(definition, Object.fromEntries(Object.entries(rolled.values).filter(([, box]) => 'value' in box).map(([id, box]) => [id, box.value])));
  const resists = handIn(tier.resistances);
  if (resists.length) data[HAND_KEY] = resists;
  recompute(data);
  const brings = list(tier.brings).slice(0, LIMITS.brings).filter(isPlainObject);
  const lines = brings.map((b) => lineOf(definition, b)).filter(Boolean);
  if (!lines.length) return data;
  data.inventory = JSON.stringify([...linesOf(data), ...lines]);
  recompute(data);
  data = itemsOf(definition).filter((i) => brings.some((b) => b.item === i.id)).reduce((d, i) => putOn(definition, d, i), data);
  recompute(data);
  return data;
};

module.exports = { LIMITS, checkBrings, tierDataOf };
