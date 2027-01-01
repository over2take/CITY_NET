// A feature's own roll (2026-12-28; approved mockup docs/mockups/hits-and-defense.html, part 3): a feature that GIVES ROLLS has a button for
// each on the sheet, on ACTIONS and beside the feature, and it rolls as any roll does: its changes, luck and conditions the same.
//
//   rolls: ['trick_die']                  // pressing it pays what using the feature costs (featureCost.js), and puts on what it PUTS ON
//   rolls: ['trick_die'], roll_free: true // pressing it costs nothing; USE still spends
//
// The roll reads @this from the stat or formula it is ROLLED BY: the one there is, or the one picked where there are several. One given by a
// feature that spends a slot reads @slot, the level of the slot it took, and one that spends as many as they pick @spent, how many. Shared by the table's socket (sockets/index.js requestSheetRoll)
// and TRY IT (trySheet.js). Pure: the sheet and the dice are handed in, and the sheet to store comes back.

const { payFor, slotOf, uptoOf } = require('./featureCost');
const { putsOnShown } = require('./putsOn');
const { fieldRoll, luckSpent, costsPaid } = require('./sheetRoll');
const { fieldsRolledBy } = require('./tableRolls');
const { markedByRoll } = require('./improveByUse');

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);

/** The features that give a roll, paid for as they are used. */
const givingRoll = (definition, rollId) => [...list(definition.choices).flatMap((c) => list(c && c.options)), ...list(definition.items && definition.items.list)].flatMap((o) => list(o && o.features)).filter(isPlainObject)
  .filter((f) => list(f.rolls).includes(rollId) && f.roll_free !== true);
/** Whether a roll is given by a feature paid for with a slot, so may read @slot: the least level such a one takes, or null. */
const slotForRoll = (definition, rollId) => {
  const slots = givingRoll(definition, rollId).map(slotOf).filter((n) => n !== null);
  return slots.length ? Math.min(...slots) : null;
};

/** The same of one that spends as many as they pick, so may read @spent: the fewest, or null. */
const spentForRoll = (definition, rollId) => {
  const fewest = givingRoll(definition, rollId).filter((f) => uptoOf(f) !== null).map((f) => (Number.isInteger(f.spends.count) ? f.spends.count : 1));
  return fewest.length ? Math.min(...fewest) : null;
};

/** A roll's line with what paid for it, and what it put on them: "WREN rolled Trick die [5 = 5] · 2 LEFT". */
const saidWith = (made, words) => {
  const tail = words.filter(Boolean).map((w) => ` · ${w}`).join('');
  return tail ? { ...made, historyText: `${made.historyText}${tail}`, players: made.players ? { ...made.players, historyText: `${made.players.historyText}${tail}` } : made.players } : made;
};

/**
 * A feature's roll made: `asked` { feature, pool?, level?, spent? }, `rollId` which of those it gives, and `fieldId` what it is rolled for where that is
 * one of several; the rest as fieldRoll takes it. Gives { ok: true, made, paid, putsOn?, data }, `data` the sheet after all of it: paid,
 * luck spent, what a change cost. Or { ok: false, error }, nothing rolled.
 */
const givenRoll = (definition, sheet, asked, { fieldId, rollId, changes, luck, conditions, rng, who, forName, terms, verb }) => {
  const feature = require('./choices').featuresHad(definition, sheet).find((f) => f.id === (isPlainObject(asked) ? asked.feature : null));
  const roll = feature && list(feature.rolls).includes(rollId) ? list(definition.rolls).find((r) => isPlainObject(r) && r.id === rollId) : null;
  if (!roll) return { ok: false, error: 'This character has no such roll to make' };
  const fields = fieldsRolledBy(definition, roll);
  const field = fields.length > 1 ? fields.find((f) => f === fieldId) : fields[0];
  if (fields.length > 1 && !field) return { ok: false, error: `Pick what ${roll.label || roll.id} is rolled for` };
  const free = feature.roll_free === true;
  const paid = free ? { ok: true, data: sheet, paid: null } : payFor(definition, sheet, feature, asked);
  if (!paid.ok) return paid;
  const rolled = fieldRoll(definition, sheet, { fieldId: field, given: roll, slot: paid.slot, spent: paid.spent, changes, luck, conditions, rng, who, forName, terms, verb });
  if (!rolled.ok) return rolled;
  const { made } = rolled;
  let data = rolled.luck ? luckSpent(definition, paid.data, rolled.luck) : paid.data;
  data = markedByRoll(definition, data, field, made.result.success) || data;
  if (made.spends.length) data = { ...data, ...costsPaid(data, made.spends) };
  return { ok: true, made, paid: paid.paid, name: feature.label || feature.id, ...(free ? {} : putsOnShown(definition, feature)), data };
};

module.exports = { givenRoll, saidWith, slotForRoll, spentForRoll };
