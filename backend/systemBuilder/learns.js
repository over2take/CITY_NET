// LEARNS SPELLS on a feature (9d4a; approved mockup docs/mockups/magic-pools.html, answer 12A, 2026-12-08): how many spells the
// feature teaches, from which classes' lists, between which spell levels. A spell is an item of a type of spells (9d3a); one
// learned is written into the character's book, a line of their gear, kept by the feature that taught it (learning.js).
//
//   learns: {
//     count: 2,                          // how many spells it teaches, 1 to 20
//     classes: ['mage'],                 // whose lists: spells whose CLASSES has one of these; unsaid, the class the feature is
//                                        //   a feature of (an option of a list with levels), or any spell where it is no class's
//     least: 1,                          // the lowest spell level offered, 0 (a cantrip) to 20; unsaid, 0
//     most: 'ceil(@mage_level / 2)',     // the highest, a whole number or a formula read on the character; unsaid, any
//     change: 'any',                     // at LEVEL UP, how many it taught may be traded for others it offers (9d4b2):
//                                        //   'any' (unsaid: the GM judges), 'none', or up to a whole number
//     all: true,                         // instead of a count (9d4b3): THE WHOLE LIST, every spell on its lists within its levels
//                                        //   known, nothing to pick, the next level's as its highest level rises
//     always: true,                      // ALWAYS PREPARED (9d4b3): its spells ready without preparing, outside the slot's count
//     with: { hit: '1d20 + @cha_mod + @prof', dc: '8 + @cha_mod + @prof', mod: '@cha_mod' }, // CAST WITH ITS OWN (2026-12-28): what the spells
//                                        //   it gives roll to hit, are saved against and add (castMod.js), any of the three; unsaid, its class's
//   }
//
// Or, instead of all but `with` (approved mockup docs/mockups/features-and-dice.html, part 4, 2026-12-28), spells by name:
//   learns: { these: ['light', 'spark'] }     // THESE SPELLS: known, always ready, whoever's list they are on; nothing to pick
//   learns: { more: ['spirit_hammer'] }       // MORE TO PICK FROM: teaches none itself, but its class's other features offer these too
//
// Or, on a count (2026-12-29): `known: true`, PICK FROM SPELLS THEY KNOW: it teaches none, but marks some already in their book, on its lists and
// between its levels, for what it lets them do: cast with no slot, or always prepared. Never one of a class's swaps.
//
// And what a spell it gives may be cast with besides a slot (approved mockup docs/mockups/spells-attacks-rerolls.html, part 4, 2026-12-29), on THESE
// SPELLS and on a count: `paid: 'uses'`, one of the feature's own uses, or `paid: 'free'`, nothing; or `paid: 'both'`, a slot AND one of its
// uses, each time (castFree.js). Unsaid, only a slot.
//
// `classes` may name a subclass too (9d4b3): an option of a list set ITS OPTIONS HAVE SPELL LISTS (`spell_lists`, itemTypes.js
// classesOf), as a spell's CLASSES may.
//
// The user, 2026-12-09: pieces in the order that lets a real character be tried: this server rule (with Testfall's Mage set
// by its script), then the picker at creation and LEVEL UP, then the builder's setting.
//
// A leaf: what the check and the sheet read, with nothing of choices.js loaded (it loads this).

const { boxProblem } = require('./tierRolls');
const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const LEARNS_KEYS = new Set(['count', 'classes', 'least', 'most', 'change', 'all', 'always', 'these', 'more', 'with', 'paid', 'known']);
const WITH_KEYS = new Set(['hit', 'dc', 'mod']);
/** The ways that name their spells. */
const NAMED = { these: 'THESE SPELLS', more: 'MORE TO PICK FROM' };
const ANY_NAME = { known: () => true, refused: () => '' };
/** CHANGE AT LEVEL UP's words (9d4b2; the user, 2026-12-09: different for every class, the GM judging under ANY). */
const CHANGES = ['any', 'none'];
/** What a spell it gives may be cast with, besides a slot. */
const PAID = ['uses', 'free', 'both'];
const LIMITS = { count: 20, level: 20, classes: 50, named: 40, formula: 200 };

/**
 * Problems with a feature's `learns`, pushed onto `problems`. `formula(text, where)` is the definition check's own, `classIds` the
 * game's classes (options of its lists with levels), `spells` whether the game has a type of spells to learn from, `isSpell(id)` whether an
 * item is one, `names` the system's names, for a HIT's dice.
 */
const checkWith = (own, where, { formula, names, problems }) => {
  if (!isPlainObject(own) || !Object.keys(own).length) { problems.push({ where, message: 'Its own HIT, DC or MODIFIER, or nothing' }); return; }
  for (const k of Object.keys(own)) if (!WITH_KEYS.has(k)) problems.push({ where: `${where}, ${k}`, message: 'Not part of ITS OWN' });
  for (const k of ['hit', 'dc', 'mod']) {
    if (own[k] === undefined) continue;
    if (typeof own[k] === 'string' && own[k].length > LIMITS.formula) problems.push({ where: `${where}, ${k}`, message: `At most ${LIMITS.formula} characters` });
    else if (k !== 'hit') formula(own[k], `${where}, ${k}`);
    else if (typeof own.hit !== 'string' || !own.hit.trim()) problems.push({ where: `${where}, hit`, message: 'Dice to hit, like 1d20 + @int_mod + @prof, or nothing' });
    else { const problem = boxProblem(own.hit, names); if (problem) problems.push({ where: `${where}, hit`, message: problem }); }
  }
};
const checkNamed = (learns, way, where, { isSpell, problems }) => {
  for (const k of Object.keys(learns)) if (LEARNS_KEYS.has(k) && k !== way && !(['with', 'paid'].includes(k) && way === 'these')) problems.push({ where: `${where}, ${k}`, message: `Not with ${NAMED[way]}` });
  const ids = learns[way];
  if (!Array.isArray(ids) || !ids.length || ids.length > LIMITS.named) { problems.push({ where: `${where}, ${way}`, message: `1 to ${LIMITS.named} of this game's spells` }); return; }
  for (const id of ids) if (!isSpell(id)) problems.push({ where: `${where}, ${way}`, message: `${typeof id === 'string' ? id : String(id)} is not one of this game's spells` });
  if (new Set(ids).size !== ids.length) problems.push({ where: `${where}, ${way}`, message: 'A spell named twice' });
};
const checkPaid = (learns, where, { uses, problems }) => {
  if (learns.paid === undefined || learns.more !== undefined) return;
  if (!PAID.includes(learns.paid)) problems.push({ where: `${where}, paid`, message: 'uses (its own), free, both (a slot and a use), or nothing for a slot' });
  else if (learns.all === true) problems.push({ where: `${where}, paid`, message: 'Not with THE WHOLE LIST' });
  else if (learns.paid !== 'free' && !uses) problems.push({ where: `${where}, paid`, message: `${learns.paid === 'both' ? 'A SLOT AND A USE' : 'ITS OWN USES'} needs USES on the feature` });
};
const checkLearns = (learns, where, { uses = false, formula, classIds, spells, isSpell = () => true, names = ANY_NAME, problems }) => {
  if (!isPlainObject(learns)) { problems.push({ where, message: 'Must say how many spells it teaches' }); return; }
  for (const k of Object.keys(learns)) if (!LEARNS_KEYS.has(k)) problems.push({ where: `${where}, ${k}`, message: 'Not part of LEARNS SPELLS' });
  if (!spells) problems.push({ where, message: 'This game has no type of spells to learn from: set CAST FROM THE CASTING POOLS on one' });
  const way = Object.keys(NAMED).find((k) => learns[k] !== undefined);
  if (learns.with !== undefined && way !== 'more') checkWith(learns.with, `${where}, with`, { formula, names, problems });
  checkPaid(learns, where, { uses, problems });
  if (way) { checkNamed(learns, way, where, { isSpell, problems }); return; }
  for (const k of ['all', 'always', 'known']) if (learns[k] !== undefined && learns[k] !== true) problems.push({ where: `${where}, ${k}`, message: 'true, or nothing' });
  if (learns.all === true) {
    for (const k of ['count', 'change', 'known']) if (learns[k] !== undefined) problems.push({ where: `${where}, ${k}`, message: 'Not with THE WHOLE LIST: there is nothing to pick' });
  } else if (!Number.isInteger(learns.count) || learns.count < 1 || learns.count > LIMITS.count) problems.push({ where: `${where}, count`, message: `A number from 1 to ${LIMITS.count}` });
  if (learns.classes !== undefined) {
    if (!Array.isArray(learns.classes) || !learns.classes.length || learns.classes.length > LIMITS.classes) problems.push({ where: `${where}, classes`, message: 'One or more of this game\'s classes' });
    else {
      for (const id of learns.classes) if (!classIds.has(id)) problems.push({ where: `${where}, classes`, message: `${typeof id === 'string' ? id : String(id)} is not one of this game's classes` });
      if (new Set(learns.classes).size !== learns.classes.length) problems.push({ where: `${where}, classes`, message: 'A class named twice' });
    }
  }
  if (learns.least !== undefined && (!Number.isInteger(learns.least) || learns.least < 0 || learns.least > LIMITS.level)) problems.push({ where: `${where}, least`, message: `A spell level from 0 to ${LIMITS.level}` });
  if (learns.most !== undefined) {
    if (Number.isInteger(learns.most)) {
      if (learns.most < 0 || learns.most > LIMITS.level) problems.push({ where: `${where}, most`, message: `A spell level from 0 to ${LIMITS.level}, or a formula` });
      else if (Number.isInteger(learns.least) && learns.most < learns.least) problems.push({ where: `${where}, most`, message: 'Below its lowest level' });
    } else if (typeof learns.most === 'string') formula(learns.most, `${where}, most`);
    else problems.push({ where: `${where}, most`, message: `A spell level from 0 to ${LIMITS.level}, or a formula` });
  }
  if (learns.change !== undefined && !CHANGES.includes(learns.change) && !(Number.isInteger(learns.change) && learns.change >= 1 && learns.change <= LIMITS.count)) {
    problems.push({ where: `${where}, change`, message: `any, none, or up to a number from 1 to ${LIMITS.count}` });
  }
};

/**
 * A feature's LEARNS SPELLS as it reads, or null without one: { count, classes (none said: []), least, most (null: any), change
 * ('any' unsaid, 'none', or a number), all (THE WHOLE LIST, or THESE SPELLS: a count of none), always (ALWAYS PREPARED) }, with, only where
 * they are said, these or more (the ids named), own (ITS OWN hit, dc and mod), paid and
 * known (PICK FROM SPELLS THEY KNOW).
 */
const learnsOf = (feature) => {
  const l = isPlainObject(feature) ? feature.learns : null;
  if (!isPlainObject(l)) return null;
  const own = isPlainObject(l.with) ? { own: l.with } : {};
  if (PAID.includes(l.paid) && l.all !== true) own.paid = l.paid;
  const none = { count: 0, classes: [], least: 0, most: null, change: 'none' };
  if (Array.isArray(l.these)) return { ...none, all: true, always: true, these: l.these, ...own };
  if (Array.isArray(l.more)) return { ...none, all: false, always: false, more: l.more };
  const all = l.all === true;
  if (!all && (!Number.isInteger(l.count) || l.count < 1)) return null;
  return {
    count: all ? 0 : Math.min(l.count, LIMITS.count),
    classes: Array.isArray(l.classes) ? l.classes.filter((c) => typeof c === 'string') : [],
    least: Number.isInteger(l.least) && l.least >= 0 ? l.least : 0,
    most: Number.isInteger(l.most) || (typeof l.most === 'string' && l.most.trim()) ? l.most : null,
    change: l.change === 'none' ? 'none' : Number.isInteger(l.change) && l.change >= 1 ? Math.min(l.change, LIMITS.count) : 'any',
    all,
    always: l.always === true,
    ...(l.known === true && !all ? { known: true } : {}),
    ...own,
  };
};

module.exports = { LEARNS_KEYS, LIMITS, CHANGES, checkLearns, learnsOf };
