// A class's or an item's feature that heals (2026-12-15; approved mockup docs/mockups/healing-spells.html, answer 5A): Second Wind,
// Lay on Hands. Its HEAL on the sheet rolls its dice, or (`points`) gives as many of its uses as are asked for, one for one; the healing
// then goes to who it heals as a spell's does (tokens/healing.js). With uses, dice spend one of them.
//
//   healing: { dice: '1d10 + @fighter_level' }      // one use spent, the dice rolled
//   healing: { points: true, how: 'split' }         // any number of its uses, that much healing
//
// One that SPENDS another's uses, or a slot, pays that instead (featureCost.js), and its dice may read @slot.
//
// Pure: the sheet and the dice are handed in.

const { usesOf, healingFeaturesOf, effectiveData, namesOf, USES_KEY } = require('./choices');
const { SLOT, payFor, spendsOf } = require('./featureCost');
const { rollAmount } = require('./tierRolls');
const { howOf } = require('./healing');

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
/** The names its dice may read: the sheet's, and @slot where it spends one. */
const namesFor = (definition, slot = false) => ({ known: (n) => namesOf(definition).has(n) || (slot && n === SLOT), refused: (n) => `@${n} isn't one of this system's names` });
const nameOf = (f) => (typeof f.label === 'string' && f.label.trim() ? f.label.trim() : f.id);

/**
 * HEAL pressed on a feature: { feature, points?, pool?, level? }. Gives { ok: true, data, healed } with its uses spent, `healed` as a gear roll is made
 * (gearRolls.js rollGear: kind 'heal', line, value, dice, add, heals), or { ok: false, error } in words.
 */
const featureHeal = (definition, data, action, rng) => {
  const fail = (error) => ({ ok: false, error });
  const sheet = isPlainObject(data) ? data : {};
  const feature = healingFeaturesOf(definition, sheet).find((f) => f.id === action.feature);
  if (!feature) return fail('This character has no such healing');
  const name = nameOf(feature);
  const uses = usesOf(definition, sheet).find((u) => u.feature.id === feature.id);
  const left = uses ? uses.max - uses.spent : null;
  if (left === 0) return fail(`No ${name} left: rest, or ask your GM`);
  const points = feature.healing.points === true;
  if (points && (!uses || !Number.isInteger(action.points) || action.points < 1 || action.points > left)) return fail(`From 1 to ${left ?? 0} of ${name}`);
  const paid = points ? null : payFor(definition, sheet, feature, action);
  if (paid && !paid.ok) return paid;
  let made;
  if (points) made = { value: action.points, dice: [], add: action.points, text: String(action.points) };
  else {
    const rolled = rollAmount(feature.healing.dice, { ...effectiveData(definition, sheet), ...(paid.slot ? { [SLOT]: paid.slot } : {}) }, namesFor(definition, !!paid.slot), rng);
    if ('error' in rolled || 'blank' in rolled) return fail(rolled.error || 'Nothing to roll');
    made = { value: rolled.value, dice: rolled.dice, add: rolled.value - rolled.dice.reduce((n, d) => n + d.rolls.reduce((a, b) => a + b, 0), 0), text: feature.healing.dice.trim() };
  }
  const spent = points ? { ...sheet, [USES_KEY]: { ...(isPlainObject(sheet[USES_KEY]) ? sheet[USES_KEY] : {}), [feature.id]: uses.spent + action.points } } : paid.data;
  return { ok: true, data: spent, healed: { ok: true, kind: 'heal', line: name, heals: howOf(feature.healing), points, ...(spendsOf(feature) ? { paid: paid.paid } : {}), ...made } };
};

/** The health models an amount heals; under harm levels one harm is healed at a time, by hand. */
const BY_AMOUNT = new Set(['pool', 'tracks', 'typed', 'wounds', 'locations']);
const healsByAmount = (health) => BY_AMOUNT.has(health && health.model ? health.model : 'pool');

/** A roll as it is kept to heal with, or null: only a HEALING that came to something, in a game whose health an amount heals. */
const healableGear = (made, health) => (made && made.ok && made.kind === 'heal' && made.value > 0 && healsByAmount(health)
  ? { what: String(made.line || 'HEALING'), total: made.value, how: made.heals || 'one' } : null);

/** Its line in the log: "Kes rolled Second Wind HEALING 1d10 + @fighter_level [7 + 5 = 12]", "Kes used 12 of Lay on Hands: 12 HEALING". */
const healLine = (who, made) => {
  if (made.points) return `${who} used ${made.value} of ${made.line}: ${made.value} HEALING`;
  const shown = made.dice.map((d) => (d.rolls.length > 1 ? `(${d.rolls.join(', ')})` : String(d.rolls[0] ?? 0))).join(' + ') || '0';
  return `${who} rolled ${made.line} HEALING ${made.text} [${shown}${made.add ? ` ${made.add > 0 ? '+' : '-'} ${Math.abs(made.add)}` : ''} = ${made.value}]${made.paid ? ` · ${made.paid}` : ''}`;
};

/** What each healing feature's button says on this character: { points: true }, or its dice worked out, "1d10 + 5" (null where it has no plain sum). */
const healsWorked = (definition, data) => {
  const features = healingFeaturesOf(definition, data);
  if (!features.length) return null;
  const values = effectiveData(definition, data);
  const names = namesFor(definition);
  return Object.fromEntries(features.map((f) => {
    if (f.healing.points === true) return [f.id, { points: true }];
    // Loaded here, as it loads choices.js.
    // One reading @slot isn't worked out here: it waits on which slot is spent.
    const worked = typeof f.healing.dice === 'string' ? require('./gearRolls').workedOf(f.healing.dice, values, names) : null;
    const dice = worked ? worked.dice.map((d) => `${d.count}d${d.sides}`).join(' + ') : '';
    return [f.id, { text: !worked ? null : !dice ? String(worked.add) : worked.add ? `${dice} ${worked.add > 0 ? '+' : '−'} ${Math.abs(worked.add)}` : dice }];
  }));
};

module.exports = { featureHeal, healLine, healsWorked, healsByAmount, healableGear };
