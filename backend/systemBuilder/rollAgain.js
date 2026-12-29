// Dice that roll again (2026-12-29; approved mockup docs/mockups/spells-attacks-rerolls.html, parts 13 and 14, all A): two more of a feature's
// CHANGES A ROLL, beside a change its player picks and a lowest number (rollFloor.js).
//
//   { roll: 'attack', again: '1' }                                  // ROLLS AGAIN: each die of that roll showing 1 or less, once, the new one kept
//   { damage: 'melee', again: '2', keep: 'better', column: 'weapons.two_hands' }   // the same of DAMAGE: any, melee or ranged, all of it or one
//                                                                   // item type's, or one DAMAGE column's
//   { roll: 'save', offer: 'again', keep: 'better' }                // OFFERS A REROLL after seeing it: the whole roll again, for one use of the feature
//   { roll: 'attack', offer: 'die', add: '1d8' }                    // or a die added to it
//
// Each may say `if`, a formula: with none, always. `again` is a number or a formula. A natural 1 or 20 is what the new die shows. The roll
// ROLLED BY HIT is every HIT's. What is offered is only to whoever rolled, on their last roll, each feature once on it (rollOffers.js).
// Pure: choices.js checks them; rollStyles.js and tierRolls.js throw with them.

const { boxProblem } = require('./tierRolls');

const WAYS = ['any', 'melee', 'ranged'];
const OFFERS = ['again', 'die'];
const BETTER = 'better';
const MOST_TEXT = 200;
const KEYS = { again: new Set(['roll', 'again', 'keep', 'if']), damage: new Set(['damage', 'again', 'keep', 'column', 'if']), offer: new Set(['roll', 'offer', 'keep', 'add', 'if']) };

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);

/** Whether one of CHANGES A ROLL is a DAMAGE's, naming no roll. */
const isDamage = (c) => isPlainObject(c) && c.damage !== undefined;
const isAgain = (c) => isPlainObject(c) && (c.again !== undefined || isDamage(c));
const isOffer = (c) => isPlainObject(c) && c.offer !== undefined;

/** Every item type's DAMAGE columns, as a DAMAGE's `column` may name them: the type alone, or one of its columns. */
const damageColumns = (definition) => require('./itemTypes').typesOf(definition).flatMap((t) => {
  const own = t.columns.filter((c) => c.kind === 'damage');
  return own.length ? [t.id, ...own.map((c) => `${t.id}.${c.id}`)] : [];
});

/** Problems with one that rolls again or offers to; its roll is checked with the others'. `formula` checks text as a formula is, `names` what dice may name. */
const checkAgain = (c, at, problems, { formula, names, feature, columns }) => {
  const bad = (key, message) => problems.push({ where: `${at}, ${key}`, message });
  const text = (key) => {
    if (typeof c[key] === 'string' && c[key].length > MOST_TEXT) bad(key, `At most ${MOST_TEXT} characters`);
    else formula(c[key], `${at}, ${key}`);
  };
  for (const key of Object.keys(c)) if (!KEYS[isOffer(c) ? 'offer' : isDamage(c) ? 'damage' : 'again'].has(key)) bad(key, 'Not part of a reroll');
  if (c.keep !== undefined && c.keep !== BETTER) bad('keep', 'better, or nothing for the new one');
  if (c.if !== undefined) text('if');
  if (!isOffer(c)) {
    text('again');
    if (isDamage(c) && !WAYS.includes(c.damage)) bad('damage', 'any, melee or ranged');
    if (c.column !== undefined && !columns().includes(c.column)) bad('column', 'Not one of this system\'s DAMAGE columns');
    return;
  }
  if (!OFFERS.includes(c.offer)) bad('offer', 'again or die');
  if (c.offer === 'die') {
    if (c.keep !== undefined) bad('keep', 'Only a reroll keeps one');
    const problem = typeof c.add !== 'string' || !c.add.trim() ? 'Dice, like 1d8' : c.add.length > MOST_TEXT ? `At most ${MOST_TEXT} characters` : boxProblem(c.add, names);
    if (problem) bad('add', problem);
  } else if (c.add !== undefined) bad('add', 'Only a die added has dice');
  const spends = isPlainObject(feature.spends) ? feature.spends : null;
  if (!isPlainObject(feature.uses) && !spends) bad('offer', 'It spends a use: give the feature USES, or another\'s to spend');
  else if (spends && (spends.slot !== undefined || spends.upto !== undefined)) bad('offer', 'It spends a set number of uses, never a slot or as many as they pick');
};

const applies = (c, value) => !(typeof c.if === 'string' && !value(c.if));

/** Of several that roll dice again, the one that reaches highest; of two alike, the one keeping the better. */
const strongest = (changes, value) => changes.filter((c) => applies(c, value)).reduce((best, c) => {
  const upTo = Math.floor(value(c.again));
  const better = c.keep === BETTER;
  if (!Number.isFinite(upTo) || (best && (upTo < best.upTo || (upTo === best.upTo && !better)))) return best;
  return { upTo, better };
}, null);

const changesOf = (features) => features.flatMap((f) => list(f.changes));
/** What dice of a roll roll again, of the `features` a character has: { upTo, better }, or null. `value` works a formula out. */
const againOn = (features, rollId, value) => strongest(changesOf(features).filter((c) => isAgain(c) && !isDamage(c) && c.roll === rollId), value);
/** The same of a DAMAGE of `type`'s `column`, attacked with `way`. */
const damageAgain = (features, { way, type, column }, value) => strongest(changesOf(features).filter((c) => isDamage(c)
  && (c.damage === 'any' || c.damage === way) && (c.column === undefined || c.column === type || c.column === `${type}.${column}`)), value);

/** What `roll` may be offered after it is seen, of the `features` they have: [{ feature, does, better?, under?, add? }], each feature once. */
const offersOn = (features, roll, value) => features.flatMap((f) => {
  const c = list(f.changes).find((x) => isOffer(x) && x.roll === roll.id && applies(x, value));
  return c ? [{ feature: f.id, does: c.offer, ...(c.offer === 'die' ? { add: c.add } : { ...(c.keep === BETTER ? { better: true } : {}), ...(roll.under ? { under: true } : {}) }) }] : [];
});

/**
 * One die thrown, and again where it shows so little: `throwOne()` gives a face with its `value`. The one kept says the other: `first`, what it
 * showed before, or `over`, the new one that was worse. A face with no number stays. `under`: a roll where low is good.
 */
const thrownAgain = (again, throwOne, under = false) => {
  const first = throwOne();
  if (!again || first.blank || first.value > again.upTo) return first;
  const next = throwOne();
  const worse = under ? next.value > first.value : next.value < first.value;
  return again.better && worse ? { ...first, over: next } : { ...next, first };
};
/** A die as the log says it, both numbers where it rolled again: "1 → 14", or "2 over 1" where the first was better. */
const saidAgain = (face, said) => (face.first ? `${said(face.first)} → ${said(face)}` : face.over ? `${said(face)} over ${said(face.over)}` : said(face));

module.exports = { WAYS, isDamage, isAgain, isOffer, damageColumns, checkAgain, againOn, damageAgain, offersOn, thrownAgain, saidAgain };
