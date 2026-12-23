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
//   }
//
// `classes` may name a subclass too (9d4b3): an option of a list set ITS OPTIONS HAVE SPELL LISTS (`spell_lists`, itemTypes.js
// classesOf), as a spell's CLASSES may.
//
// The user, 2026-12-09: pieces in the order that lets a real character be tried: this server rule (with Testfall's Mage set
// by its script), then the picker at creation and LEVEL UP, then the builder's setting.
//
// A leaf: what the check and the sheet read, with nothing of choices.js loaded (it loads this).

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const LEARNS_KEYS = new Set(['count', 'classes', 'least', 'most', 'change', 'all', 'always']);
/** CHANGE AT LEVEL UP's words (9d4b2; the user, 2026-12-09: different for every class, the GM judging under ANY). */
const CHANGES = ['any', 'none'];
const LIMITS = { count: 20, level: 20, classes: 50 };

/**
 * Problems with a feature's `learns`, pushed onto `problems`. `formula(text, where)` is the definition check's own, `classIds` the
 * game's classes (options of its lists with levels), `spells` whether the game has a type of spells to learn from.
 */
const checkLearns = (learns, where, { formula, classIds, spells, problems }) => {
  if (!isPlainObject(learns)) { problems.push({ where, message: 'Must say how many spells it teaches' }); return; }
  for (const k of Object.keys(learns)) if (!LEARNS_KEYS.has(k)) problems.push({ where: `${where}, ${k}`, message: 'Not part of LEARNS SPELLS' });
  if (!spells) problems.push({ where, message: 'This game has no type of spells to learn from: set CAST FROM THE CASTING POOLS on one' });
  for (const k of ['all', 'always']) if (learns[k] !== undefined && learns[k] !== true) problems.push({ where: `${where}, ${k}`, message: 'true, or nothing' });
  if (learns.all === true) {
    for (const k of ['count', 'change']) if (learns[k] !== undefined) problems.push({ where: `${where}, ${k}`, message: 'Not with THE WHOLE LIST: there is nothing to pick' });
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
 * ('any' unsaid, 'none', or a number), all (THE WHOLE LIST: a count of none), always (ALWAYS PREPARED) }.
 */
const learnsOf = (feature) => {
  const l = isPlainObject(feature) ? feature.learns : null;
  if (!isPlainObject(l)) return null;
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
  };
};

module.exports = { LEARNS_KEYS, LIMITS, CHANGES, checkLearns, learnsOf };
