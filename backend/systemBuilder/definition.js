// The system definition: what a custom game system is, as stored and as checked.
//
// A GM's system is one JSON document. This file says what a valid one looks like and checks
// a document against it, on the server, because a definition is typed into the builder or
// installed from someone else's file and is untrusted either way. See the plan
// (docs/system-builder-plan.md) for the whole format; this is the part that exists so far,
// format 1:
//
//   {
//     format: 1,
//     name: 'Vault Knights',                        // what the system picker shows
//     description: '...',                            // optional
//     author: '...', license: '...',                 // optional, free text; a shared file's cover
//     words:   { hp: { singular: 'WOUND', plural: 'WOUNDS', short: 'W' }, ... },  // Layer 1
//     parts:   { vehicles: { on: false }, ... },                               // Layer 2
//     buildings: { ... }, currencies: [ ... ],       // building names, money (buildings.js, currencies.js)
//     bank:    { celebrations, whale },              // the bank window's easter eggs (bank.js)
//     stats:   [ { id, label, stats: [...] } ],      // what players fill in, in groups (stats.js)
//     samples: { str: 16, ... },                     // the builder's sample character (stats.js)
//     lookups: { ... }, derived: [ ... ],            // Layer 3, the Phase 1 engine's format
//     sheet:   { tabs, header, sections },           // the character sheet (sheet.js)
//     npc:     { sheet, tiers },                     // NPC layout and power tiers (npc.js)
//     core:    { health, advancement, dice, distance }, // the setup questions (core.js)
//     levels:  { top, first, ranges, typed },            // how far characters go, and the XP table (levels.js)
//     spend:   { buys: [...], wait },                    // what XP buys, SPEND XP's price list (spendXp.js)
//     improve: { stats, marked, at, roll, over, gain, most }, // IMPROVE BY USE (improveByUse.js)
//     conditions: { blinded: { on: false }, glitching: { name: 'Glitching', ... } }, // (conditions.js)
//     damage: { types: { fire: { name: 'Flame' }, sonic: { name: 'Sonic' } }, resist: { means } }, // (damageTypes.js, 8b1a)
//     rests: { long_rest: { counts_as: ['short_rest'], refills: [...] } },          // (rests.js)
//     dying: { word: 'DYING', way: 'count', save: { dice: '1d20', target: '10' }, ... }, // when health runs out (dying.js, 8c1a)
//     luck: { name: 'LUCK', most: '@luck', each: 'plus', on: 'all', refills: ['end_of_session'] }, // points spent on a roll (luck.js, 8c5a)
//     gauges: { list: [{ id: 'stress', name: 'STRESS', most: '9', points: [{ at: 9, put: 'shaken' }] }] }, // stress, sanity and the like (gauges.js)
//     house_rules: [ { id: 'magic', name: 'MAGIC', starts: false } ],  // what waits on one: houseRules.js
//     choices: [ { id: 'classes', one, many, options: [...] } ],  // lists to pick from and their features (choices.js)
//   }
//
// Problems come in two weights. A **fatal** one means the document cannot be stored at all:
// not an object, too large, or not JSON. Anything else is an ordinary problem: a draft is
// saved with it, since a system half-built in the editor is normal, but it cannot be
// published until the list is empty. Every problem says where it is, and all of them are
// reported at once, for the builder to show as a list.
//
// Later pieces add sections (skills, rolls, choices...) and raise FORMAT; older documents
// are upgraded on read rather than refused.

const { compileSystem } = require('./derived');
const { derivedOf } = require('./encumbrance');
const { parse: parseFormula } = require('./expression');
const { rankedOf, checkRanks } = require('./ranks');
const { checkSheet } = require('./sheet');
const { checkNpc } = require('./npc');
const { checkCore, healthLayout } = require('./core');
const { checkStats, checkDerivedLabels, checkSamples, statIdsOf } = require('./stats');

/** Fields the starter sheet always has (sheet.js designedOrStarter), which a stat must not name. */
const STARTER_IDS = ['name', 'concept', 'description', 'cash', 'notes'];
const { TERMS, WORD_FORMS, wordFor, resolveWords, ownWords } = require('./terms');
const { PARTS, partOn } = require('./parts');
const { checkBuildings } = require('./buildings');
const { checkCurrencies } = require('./currencies');
const { checkBank } = require('./bank');
const { checkConditions, conditionsOf } = require('./conditions');
const { checkDamage } = require('./damageTypes');
const { checkDying } = require('./dying');
const { checkLuck } = require('./luck');
const { checkGauges } = require('./gauges');
const { checkDiceCritical } = require('./diceCriticals');
const { checkSharedSlots } = require('./sharedSlots');
const { checkActionKinds, kindsOf } = require('./actionKinds');
const { checkMoves } = require('./moves');
const { checkResistances } = require('./resistances');
const { checkRests, restIdsOf } = require('./rests');
const { checkHouseRules } = require('./houseRules');
const { checkGraph } = require('./graph');
const { checkRolls, SEEN } = require('./rollStyles');
const { checkDice } = require('./diceFaces');
const { checkChoices, checkHasNames, namesOf, ownableOf } = require('./choices');
const { rollAmount } = require('./tierRolls');
const { checkCreation, checkGifts } = require('./creation');
const { checkLevels } = require('./levels');
const { checkSpend } = require('./spendXp');
const { checkImprove } = require('./improveByUse');
const { checkResting } = require('./recovery');

const FORMAT = 1;

const LIMITS = {
  /** A whole definition, as JSON. Generous: a large system is a few hundred KB. (512 KB until 2026-12-29, measured first.) */
  bytes: 1024 * 1024,
  name: 80,
  description: 2000,
  /** Free text: there are no accounts across servers, so an author is whatever they type. */
  author: 80,
  license: 200,
  /** One glossary word. */
  word: 40,
};

const SECTIONS = new Set(['gauges', 'moves', 'action_kinds', 'shared_slots', 'improve', 'spend', 'ranks', 'levels', 'format', 'name', 'description', 'author', 'license', 'words', 'parts', 'buildings', 'currencies', 'bank', 'stats', 'samples', 'lookups', 'derived', 'sheet', 'npc', 'core', 'conditions', 'damage', 'dying', 'luck', 'rests', 'house_rules', 'graph', 'rolls', 'symbols', 'dice', 'target_seen', 'choices', 'items', 'resting', 'creation']);

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

/** Parse text into a definition, or say why not. For files and request bodies alike. */
const parseDefinition = (text) => {
  if (typeof text !== 'string') return { ok: false, fatal: 'Not text' };
  if (Buffer.byteLength(text, 'utf8') > LIMITS.bytes) {
    return { ok: false, fatal: `Larger than ${LIMITS.bytes / 1024 / 1024} MB` };
  }
  try {
    return { ok: true, definition: JSON.parse(text) };
  } catch {
    return { ok: false, fatal: 'Not valid JSON' };
  }
};

const checkText = (value, where, max, problems, { required = false } = {}) => {
  if (value === undefined || value === null) {
    if (required) problems.push({ where, message: 'Required' });
    return;
  }
  if (typeof value !== 'string') { problems.push({ where, message: 'Must be text' }); return; }
  if (required && !value.trim()) problems.push({ where, message: 'Cannot be blank' });
  if (value.length > max) problems.push({ where, message: `Longer than ${max} characters` });
};

const checkWords = (words, problems) => {
  if (words === undefined) return;
  if (!isPlainObject(words)) { problems.push({ where: 'words', message: 'Must be a set of terms' }); return; }
  for (const [term, forms] of Object.entries(words)) {
    const where = `words ${term}`;
    if (!has(TERMS, term)) { problems.push({ where, message: 'Not a term the app uses' }); continue; }
    if (!isPlainObject(forms)) { problems.push({ where, message: 'Must give singular, plural or short' }); continue; }
    for (const [form, value] of Object.entries(forms)) {
      if (!WORD_FORMS.includes(form)) { problems.push({ where: `${where}, ${form}`, message: 'Only singular, plural and short' }); continue; }
      checkText(value, `${where}, ${form}`, LIMITS.word, problems, { required: true });
    }
  }
};

const checkParts = (parts, problems) => {
  if (parts === undefined) return;
  if (!isPlainObject(parts)) { problems.push({ where: 'parts', message: 'Must be a set of parts' }); return; }
  for (const [part, setting] of Object.entries(parts)) {
    const where = `parts ${part}`;
    if (!PARTS.includes(part)) { problems.push({ where, message: 'Not a part of the app' }); continue; }
    if (!isPlainObject(setting) || typeof setting.on !== 'boolean') {
      problems.push({ where, message: 'Must say on: true or on: false' });
      continue;
    }
    // only_with, the house rule a part waits on, is houseRules.js's to check.
    for (const key of Object.keys(setting)) {
      if (key !== 'on' && key !== 'only_with') problems.push({ where: `${where}, ${key}`, message: 'Only "on" is set here' });
    }
  }
};

/**
 * Check a definition. Returns `{ fatal }` when it cannot be stored at all, otherwise
 * `{ problems }` (empty when it can be published).
 */
const checkDefinition = (definition) => {
  if (!isPlainObject(definition)) return { fatal: 'A system definition must be an object' };
  let size;
  try { size = Buffer.byteLength(JSON.stringify(definition), 'utf8'); } catch { return { fatal: 'Cannot be stored as JSON' }; }
  if (size > LIMITS.bytes) return { fatal: `Larger than ${LIMITS.bytes / 1024 / 1024} MB` };

  const problems = [];
  for (const key of Object.keys(definition)) {
    if (!SECTIONS.has(key)) problems.push({ where: key, message: 'Not a section this version knows' });
  }
  if (definition.format !== undefined && definition.format !== FORMAT) {
    problems.push({ where: 'format', message: `This version reads format ${FORMAT}` });
  }
  checkText(definition.name, 'name', LIMITS.name, problems, { required: true });
  checkText(definition.description, 'description', LIMITS.description, problems);
  checkText(definition.author, 'author', LIMITS.author, problems);
  checkText(definition.license, 'license', LIMITS.license, problems);
  checkWords(definition.words, problems);
  checkParts(definition.parts, problems);
  checkBuildings(definition.buildings, problems, Array.isArray(definition.currencies)
    ? definition.currencies.filter((c) => c && typeof c.id === 'string').map((c) => c.id) : []);
  checkCurrencies(definition.currencies, problems);
  checkBank(definition.bank, problems);

  if (definition.lookups !== undefined || definition.derived !== undefined || definition.ranks !== undefined) {
    // CAN CARRY (8a5a) among the formulas where it reads: one that doesn't is said where it is (choices.js), and with no
    // formulas of their own it has none to go round.
    const isTable = (name) => isPlainObject(definition.lookups) && Object.prototype.hasOwnProperty.call(definition.lookups, name);
    const compiled = compileSystem({ lookups: definition.lookups, derived: derivedOf(definition, (text) => parseFormula(text, isTable)), ranked: rankedOf(definition) });
    if (!compiled.ok) problems.push(...compiled.problems);
  }
  const derivedIds = new Set(Array.isArray(definition.derived)
    ? definition.derived.filter((d) => d && typeof d.id === 'string').map((d) => d.id) : []);
  checkDerivedLabels(definition.derived, problems);
  // A stat may not share an id with a formula or a field the starter sheet already has.
  const taken = new Map([
    ...STARTER_IDS.map((id) => [id, 'The starter sheet already has a field with this id']),
    ...healthLayout(isPlainObject(definition.core) ? definition.core.health : undefined).sections
      .flatMap((s) => s.fields.map((f) => [f.id, 'The health section already has a field with this id'])),
    ...[...derivedIds].map((id) => [id, 'A formula has this id']),
  ]);
  checkStats(definition.stats, taken, problems);
  checkSamples(definition.samples, statIdsOf(definition), problems);
  // Ranks (7f1a): the lists, and the stats held as them.
  checkRanks(definition, problems, {
    isTable: (name) => isPlainObject(definition.lookups) && Object.prototype.hasOwnProperty.call(definition.lookups, name),
    taken: new Set([...statIdsOf(definition), ...derivedIds]),
  });
  checkSheet(definition.sheet, derivedIds, problems);
  checkCore(definition.core, derivedIds, problems);
  let names = null;
  checkNpc(definition, derivedIds, problems, (n) => { names = names || namesOf(definition); return names.has(n); });
  // A modifier's formula (8a5e1) read as any formula is.
  checkConditions(definition.conditions, new Set([...statIdsOf(definition), ...derivedIds]), problems, restIdsOf(definition),
    (text) => parseFormula(text, (name) => isPlainObject(definition.lookups) && Object.prototype.hasOwnProperty.call(definition.lookups, name)),
    // EACH TURN's roll (8a9a), read as a gear line's dice are: dice, numbers and the system's names.
    (text) => {
      const names = namesOf(definition);
      const read = rollAmount(text, {}, { known: (n) => names.has(n), refused: (n) => `@${n} isn't one of this system's names` }, () => 0);
      return 'error' in read ? read.error : null;
    },
    // A RESISTANCE row (8b3a), naming the system's damage types.
    (value, where) => checkResistances(value, where, definition, problems),
    // STOPS (2026-12-17) names the game's kinds of action.
    new Set(kindsOf(definition).map((k) => k.id)),
    // The rolls it picks changes on, and who a hit on them is critical from.
    { rolls: Array.isArray(definition.rolls) ? definition.rolls : [], owned: (id) => ownableOf(definition).has(id) });
  checkDamage(definition.damage, problems);
  checkDying(definition, problems);
  checkLuck(definition, problems);
  // Stress, sanity and the like (2026-12-23): each read by its id, so no other name may have it.
  checkGauges(definition, problems, {
    taken: new Map([...[...namesOf({ ...definition, gauges: undefined }).keys()].map((id) => [id, 'A stat or a formula has this id already']), ...taken]),
    conditions: new Set(conditionsOf(definition).map((c) => c.id)), rests: restIdsOf(definition),
  });
  checkSharedSlots(definition, problems);
  checkMoves(definition, problems);
  checkActionKinds(definition, problems, { known: (n) => namesOf(definition).has(n), refused: (n) => `@${n} isn't one of this system's names` });
  checkRests(definition, problems);
  checkHouseRules(definition, problems);
  checkGraph(definition, problems);
  checkDice(definition, problems);
  checkRolls(definition, problems);
  checkDiceCritical(definition, problems);
  checkChoices(definition, problems);
  checkHasNames(definition, problems);
  checkResting(definition, problems);
  checkCreation(definition, problems);
  checkGifts(definition, problems);
  checkLevels(definition, problems);
  checkSpend(definition, problems);
  checkImprove(definition, problems);
  if (definition.target_seen !== undefined && !SEEN.includes(definition.target_seen)) {
    problems.push({ where: 'target_seen', message: `One of ${SEEN.join(', ')}` });
  }
  return { problems };
};

/**
 * How much of a roll's target players see, for the whole system (6c4h): a roll's own `seen`, or
 * this. A system made before the setting existed has none, and stays SHOWN, as it always was; a new
 * one is made with GM ONLY written in (the user, 2026-10-24), never by reading none as GM ONLY.
 */
const NEW_SYSTEM_SEEN = 'gm';

/** A new system's starting point: a name, and players kept from its rolls' targets. */
const blankDefinition = (name) => ({ format: FORMAT, name: String(name || '').trim(), target_seen: NEW_SYSTEM_SEEN });

module.exports = { SECTIONS,
  FORMAT, LIMITS, TERMS, PARTS, WORD_FORMS,
  parseDefinition, checkDefinition, blankDefinition, wordFor, resolveWords, ownWords, partOn, NEW_SYSTEM_SEEN,
};
