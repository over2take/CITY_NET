// A roll from a custom system's sheet, worked out: a field's own roll (6a2b) with LUCK set aside (8c5a), and a gear line's
// DAMAGE or DICE (8a3b). Shared by the table's socket (sockets/index.js requestSheetRoll) and TRY IT's sheet (8t1b,
// trySheet.js), so a roll tried is the roll the table makes. Pure: the dice come from `rng`, the sheet is read, and what the
// roll does to the sheet after (luck spent, IMPROVE BY USE's mark, what a change cost) is given as functions of the sheet as
// it is then, for the socket to write and TRY IT to apply.

const tableRolls = require('./tableRolls');
const { luckRuleOf, luckOf, luckOn, withLuck, LUCK_KEY, LIMITS: LUCK_LIMITS } = require('./luck');

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
/** TRY IT's words where the strip would never have offered the luck (the socket rolls nothing then, saying nothing). */
const NO_LUCK = 'Not that much luck to spend on this roll';

/**
 * A field rolled by its roll (`rollId`, or the first that rolls it), with the `changes` picked, `luck` points set aside, under
 * `conditions` (the game's own, whole, each with its value), `who` and `forName` saying whose it is in the log. `given`: the roll itself, one
 * a feature gives (givenRoll.js), `slot` the level of the slot it took and `spent` how many uses they picked. `terms` and
 * `verb`: one rolled again or added to (rollOffers.js), what is added by name and the log's word for it. Gives
 * `tie` and `hit`: a weapon's HIT that is this roll (skillHit.js).
 * `{ ok: true, made, luck }` with the luck it spends, or `{ ok: false, error }`.
 */
const fieldRoll = (definition, data, { fieldId, rollId, changes, luck, conditions = [], rng, who, forName, given, slot, spent, terms = [], verb, tie, hit }) => {
  const luckRule = luckRuleOf(definition);
  const asked = Number.isInteger(luck) && luck > 0 ? Math.min(luck, LUCK_LIMITS.spend) : 0;
  let lucky = null;
  if (asked) {
    const options = given ? [given] : tableRolls.rollsFor(definition, fieldId);
    const rolled = typeof rollId === 'string' ? options.find((r) => r.id === rollId) : options[0];
    if (!luckRule || !rolled || !luckOn(luckRule, rolled.id) || luckOf(definition, luckRule, data).current < asked) return { ok: false, error: NO_LUCK };
    lucky = withLuck(luckRule, rolled, asked);
  }
  const made = tableRolls.rollField({
    definition, data, fieldId,
    rollId: typeof rollId === 'string' ? rollId : undefined,
    chosen: [...(Array.isArray(changes) ? changes.slice(0, 20) : []), ...(lucky ? lucky.chosen : [])],
    rng, who, forName, conditions, slot, spent, verb, tie, hit,
    terms: [...(lucky ? lucky.terms : []), ...terms],
    ...(given ? { roll: given } : {}),
    ...(lucky ? { roll: lucky.roll } : {}),
  });
  if (!made.ok) return made;
  return { ok: true, made, luck: asked };
};

/** What a field's roll says to the tray: its dice, what was added, the working, the board, and the players' words. */
const fieldHeard = (made) => ({
  results: made.results,
  diceSides: made.diceSides,
  modifiers: [...(made.result.add !== 0 ? [made.result.add] : []), ...(made.result.terms ?? []).map((t) => t.amount)],
  total: made.total,
  historyString: made.historyText,
  glitch: made.glitch,
  criticalGlitch: made.criticalGlitch,
  ...(made.board ? { board: made.board } : {}),
  // What players see where the target is kept from them (6c4h).
  players: made.players,
});

/** What a gear line's roll says to the tray; a HIT that is a skill's roll (skillHit.js), what that roll does. */
const gearHeard = (made) => (made.skill ? { ...fieldHeard(made.skill), historyString: made.history, players: made.players } : {
  // Every die thrown, one dropped by a change picked on a HIT too.
  results: (made.thrown || made.dice).flatMap((d) => d.rolls),
  diceSides: (made.thrown || made.dice).flatMap((d) => d.rolls.map(() => d.sides)),
  modifiers: made.add !== 0 ? [made.add] : [],
  total: made.value,
  historyString: made.history,
});

/** The sheet with `n` points of luck spent, off what it has now. */
const luckSpent = (definition, data, n) => ({ ...data, [LUCK_KEY]: Math.max(0, luckOf(definition, luckRuleOf(definition), data).current - n) });

/** What the changes picked cost (6b3a), as the stats they come off now: { stat: value }. */
const costsPaid = (data, spends) => Object.fromEntries(spends.map((s) => [s.from, num(data[s.from]) + s.by]));

module.exports = { fieldRoll, fieldHeard, gearHeard, luckSpent, costsPaid, NO_LUCK };
