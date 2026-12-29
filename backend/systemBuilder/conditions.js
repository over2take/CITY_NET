// A system's conditions (4e1a; approved mockup docs/mockups/builder-conditions.html, 2026-10-09):
// what can happen to a character besides losing health.
//
//   conditions: {
//     blinded:  { on: false },                                  // a standard one, turned off
//     poisoned: { ends: 'rounds', rounds: 3,
//                 modifiers: [{ target: 'all_rolls', amount: -1 }] },  // a standard one, edited
//     exhausted: { ends: 'rest', at: ['long_rest'] },            // wears off at a rest (4f, rests.js)
//     glitching: { name: 'Glitching', short: 'GLITCH', icon: '/uploads/condition_icons/<hash>.png',
//                  description: 'Chrome misfiring.' },          // one of the system's own
//     hacked: { name: 'Hacked', drawn: ['0000', ...] },           // a picture from the 16 x 16 pad (drawings.js)
//     petrified: { resistances: [{ kind: 'resist', type: 'all' }] }, // while it is on (8b3a, resistances.js)
//     exhaustion: { name: 'Exhaustion', ends: 'number',               // A NUMBER (8d1a): ends when its number reaches 0
//                   number: { start: 1, most: 6, again: 'adds',      //   put on at, the most, getting it again adds or 'higher'
//                             at_most: { condition: 'dead' },          //   at the most: another condition put on, or { words }
//                             rest: { at: ['long_rest'], by: 1 },      //   lowered by a rest the GM calls, by so much
//                             turn: { by: 1 },                         //   lowered at the end of the bearer's turn, by so much
//                             steps: ['Disadvantage on checks.', ...] } }, // what each number means, 1 first
//   }
//
// Every system starts with the standard set below; a definition stores only what it changes, as
// WORDS does: a standard condition left alone is not written down. Any other id is the system's
// own condition and needs a name. Decided with the user the same day:
// - conditions for every system, as many as a table needs (up to LIMITS.conditions in all);
// - an icon is one of ICONS, drawn for CITY_NET in the theme's colors, or an uploaded PNG, WebP or
//   SVG (POST /api/systems/condition-icons), kept in its own colors as currency icons are; or (8b1b, the user:
//   "add it here just to get it done") a drawing on the 16 x 16 pad, `drawn`, in the theme's color, one or the other;
// - a condition ends when removed, after a number of rounds, or at any of the rests it names
//   (4f1, rests.js; approved mockup docs/mockups/builder-rests.html), one way only;
// - modifiers name a stat, a formula or all rolls, and are recorded and shown; one on all rolls
//   reaches every roll of a system's own (tableRolls.js, 6b3b).
//
// A modifier's way (8a5e1; approved mockup docs/mockups/condition-modifiers.html, 2026-11-18): ADD, AT LEAST (2026-12-28), TIMES, SET TO or AT MOST,
// its amount a number or a formula (`{ target: 'speed', way: 'times', amount: '0.5' }`); ALL ROLLS adds a whole number only,
// as before. A condition APPLIED (`applied: true`) changes the numbers on the sheet of a character whose token has it,
// worked out in choices.js overlayOf; otherwise its modifiers stay a reminder. Conditions don't stack (the user: "they
// shouldn't stack"): of several changing one number one way, only the strongest counts. A visual change the GM explains;
// nothing is enforced at the table.
//
// EACH TURN (8a9a; approved mockup docs/mockups/condition-turn-effects.html, 2026-11-19): a condition may do something on
// initiative turns, up to three things, none to start ("this needs to be optional"):
//
//   each_turn: [{ when: 'turn_start', does: 'damage', roll: '1d4', changes_hp: true, rolled_by: 'table' },
//               { when: 'turn_end', does: 'roll_to_end', roll: 'd20 + @con_mod', ends_on: 13, rolled_by: 'player' }]
//
// WHEN the start or end of its turn, or of the round (the turn and round as agreed, written in the mockup); DOES damage,
// heal, a roll that takes it off on ENDS ON or more, or a roll for the log alone; DAMAGE and HEAL change the token's HP on
// their own unless changes_hp is false, the GM applying it by hand; ROLLED BY the table at once, or the player asked for
// their character's and the GM for an NPC's. And a condition may end AT THE END OF ITS NEXT TURN (ends: 'next_turn').
// Fired by tokens/turnEffects.js.
//
// Pure: the definition checks and the running game both read it.

const { isDrawn, DRAWN_PROBLEM } = require('./drawings');
const { checkConditionChanges, conditionChangesOf } = require('./conditionChanges');

const NAME = /^[a-z][a-z0-9_]{0,39}$/;
/** What a condition makes critical on whoever has it (criticals.js): a melee attack that hits, or any that does. */
const CRITICALS = ['melee', 'any'];
/** The most it may be ONLY FROM. */
const CRITICAL_FROM = 20;
const LIMITS = { numberMost: 99, conditions: 60, name: 30, short: 8, description: 300, rounds: 99, modifiers: 10, amount: 99, number: 9999, times: 100, formula: 200, eachTurn: 3, endsOn: 9999 };

/** The icons drawn for CITY_NET (frontend/src/sheets/conditionIcons.ts holds the drawings). */
const ICONS = [
  'blind', 'drop', 'skull', 'down', 'star', 'hand', 'ghost', 'zzz', 'chain', 'battery', 'flame', 'bolt',
  'spiral', 'snow', 'bio', 'closed', 'signal', 'mask', 'anchor', 'target', 'heart', 'shield', 'music', 'pill',
  // A snail, a figure under too much, a heavy pack (8a5i; approved 2026-11-19).
  'snail', 'laden', 'pack',
];
const UPLOADED_ICON = /^\/uploads\/condition_icons\/[0-9a-f]{64}\.(png|webp|svg)$/;
const isIcon = (icon) => typeof icon === 'string' && (ICONS.includes(icon) || UPLOADED_ICON.test(icon));

/** How a condition ends: when someone takes it off, after a number of rounds, at a rest, or at the end of its next turn (8a9a). */
const ENDS = ['removed', 'rounds', 'rest', 'next_turn', 'number'];
/** EACH TURN (8a9a): when it fires, what it does, and who rolls it. */
const WHENS = ['turn_start', 'turn_end', 'round_start', 'round_end'];
const DOES = ['damage', 'heal', 'roll_to_end', 'just_roll'];
const ROLLED_BY = ['table', 'player'];
/** A modifier's target that is no single number: every roll the character makes. */
const ALL_ROLLS = 'all_rolls';
/** How a modifier counts (8a5e1): added, times, set to, or no more than. */
const WAYS = ['add', 'least', 'times', 'set', 'most'];

/** The standard set every system starts with, in this order. Names and words are CITY_NET's own. */
const STANDARD = [
  { id: 'blinded', name: 'Blinded', short: 'BLIND', icon: 'blind', description: 'Can\'t see.' },
  { id: 'bleeding', name: 'Bleeding', short: 'BLEED', icon: 'drop', description: 'Losing blood until treated.' },
  { id: 'poisoned', name: 'Poisoned', short: 'POISON', icon: 'skull', description: 'Sickened by a toxin.' },
  { id: 'prone', name: 'Prone', short: 'PRONE', icon: 'down', description: 'On the ground.' },
  { id: 'stunned', name: 'Stunned', short: 'STUN', icon: 'star', description: 'Reeling, unable to act.', stops: 'all' },
  { id: 'grappled', name: 'Grappled', short: 'GRAB', icon: 'hand', description: 'Held in place by someone.' },
  { id: 'frightened', name: 'Frightened', short: 'FEAR', icon: 'ghost', description: 'Shaken by fear.' },
  { id: 'unconscious', name: 'Unconscious', short: 'OUT', icon: 'zzz', description: 'Knocked out and unaware.', stops: 'all' },
  { id: 'restrained', name: 'Restrained', short: 'BOUND', icon: 'chain', description: 'Tied, cuffed or pinned.' },
  { id: 'exhausted', name: 'Exhausted', short: 'TIRED', icon: 'battery', description: 'Running on empty.' },
];
const STANDARD_IDS = new Set(STANDARD.map((c) => c.id));

// only_with, the house rule a condition waits on, is houseRules.js's to check.
const STANDARD_KEYS = new Set(['number', 'on', 'name', 'short', 'icon', 'drawn', 'description', 'ends', 'rounds', 'at', 'modifiers', 'only_with', 'applied', 'each_turn', 'resistances', 'stops', 'critical', 'critical_from', 'turns_on', 'on_them']);
const OWN_KEYS = new Set(['number', 'name', 'short', 'icon', 'drawn', 'description', 'ends', 'rounds', 'at', 'modifiers', 'only_with', 'applied', 'each_turn', 'resistances', 'stops', 'critical', 'critical_from', 'turns_on', 'on_them']);
/** A condition's NUMBER (8d1a; approved mockup docs/mockups/condition-number.html, every recommended answer, 2026-11-27). */
const NUMBER_KEYS = new Set(['start', 'most', 'again', 'at_most', 'rest', 'turn', 'steps']);
/** Getting it again: ADDS ITS NUMBER (Exhaustion) or KEEPS THE HIGHER (Frightened). */
const AGAIN = ['adds', 'higher'];

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

const text = (value, where, max, problems, { required = false } = {}) => {
  if (value === undefined) { if (required) problems.push({ where, message: 'Required' }); return; }
  if (typeof value !== 'string' || (required && !value.trim())) { problems.push({ where, message: required ? 'Cannot be blank' : 'Must be text' }); return; }
  if (value.length > max) problems.push({ where, message: `Longer than ${max} characters` });
};

/**
 * A modifier's amount, as checked: ALL ROLLS adds a whole number, or on a condition with a number (`numbered`, 8d1b3) formula
 * text too (−2 × @value); a stat or formula takes a number (TIMES 0 to so many) or formula text that `parse` reads (8a5e1).
 */
const checkAmount = (m, mw, problems, parse, numbered = false) => {
  const way = m.way === undefined ? 'add' : m.way;
  if (m.target === ALL_ROLLS && !(numbered && typeof m.amount === 'string')) {
    if (!Number.isInteger(m.amount) || m.amount === 0 || Math.abs(m.amount) > LIMITS.amount) problems.push({ where: `${mw}, amount`, message: `A whole number from -${LIMITS.amount} to ${LIMITS.amount}, not 0` });
    return;
  }
  if (typeof m.amount === 'string') {
    if (!m.amount.trim()) problems.push({ where: `${mw}, amount`, message: 'A number, or formula text' });
    else if (m.amount.length > LIMITS.formula) problems.push({ where: `${mw}, amount`, message: `Longer than ${LIMITS.formula} characters` });
    else if (parse) { try { parse(m.amount); } catch (e) { problems.push({ where: `${mw}, amount`, message: e.message }); } }
    return;
  }
  if (typeof m.amount !== 'number' || !Number.isFinite(m.amount)) { problems.push({ where: `${mw}, amount`, message: 'A number, or formula text' }); return; }
  if (way === 'times') { if (m.amount < 0 || m.amount > LIMITS.times) problems.push({ where: `${mw}, amount`, message: `Times 0 to ${LIMITS.times}` }); return; }
  if (Math.abs(m.amount) > LIMITS.number) problems.push({ where: `${mw}, amount`, message: `From -${LIMITS.number} to ${LIMITS.number}` });
  else if (way === 'add' && m.amount === 0) problems.push({ where: `${mw}, amount`, message: 'Adding 0 changes nothing' });
};

const checkModifiers = (modifiers, where, targets, problems, parse, numbered = false) => {
  if (modifiers === undefined) return;
  if (!Array.isArray(modifiers)) { problems.push({ where, message: 'Must be a list of modifiers' }); return; }
  if (modifiers.length > LIMITS.modifiers) problems.push({ where, message: `At most ${LIMITS.modifiers} modifiers` });
  modifiers.slice(0, LIMITS.modifiers).forEach((m, i) => {
    const mw = `${where} ${i + 1}`;
    if (!isPlainObject(m)) { problems.push({ where: mw, message: 'Must say a target and an amount' }); return; }
    for (const key of Object.keys(m)) if (key !== 'target' && key !== 'amount' && key !== 'way') problems.push({ where: `${mw}, ${key}`, message: 'Only a target, a way and an amount' });
    if (m.target !== ALL_ROLLS && !(typeof m.target === 'string' && targets.has(m.target))) {
      problems.push({ where: `${mw}, target`, message: 'Must be all rolls, or one of this system\'s stats or formulas' });
    }
    if (m.way !== undefined && !WAYS.includes(m.way)) problems.push({ where: `${mw}, way`, message: 'ADD, AT LEAST, TIMES, SET TO or AT MOST' });
    else if (m.target === ALL_ROLLS && m.way !== undefined && m.way !== 'add') problems.push({ where: `${mw}, way`, message: 'All rolls only take an ADD' });
    checkAmount(m, mw, problems, parse, numbered);
  });
};

/** A condition's EACH TURN, as checked (8a9a): `readRoll` reads a ROLL, answering why it can't or null; none checks it is text. */
const checkEachTurn = (list, where, problems, readRoll) => {
  if (list === undefined) return;
  if (!Array.isArray(list)) { problems.push({ where, message: 'Must be a list of what it does each turn' }); return; }
  if (list.length > LIMITS.eachTurn) problems.push({ where, message: `At most ${LIMITS.eachTurn}` });
  list.slice(0, LIMITS.eachTurn).forEach((e, i) => {
    const ew = `${where} ${i + 1}`;
    if (!isPlainObject(e)) { problems.push({ where: ew, message: 'Must say when, what it does and its roll' }); return; }
    for (const key of Object.keys(e)) if (!['when', 'does', 'roll', 'ends_on', 'changes_hp', 'rolled_by'].includes(key)) problems.push({ where: `${ew}, ${key}`, message: 'Not part of what a condition does each turn' });
    if (!WHENS.includes(e.when)) problems.push({ where: `${ew}, when`, message: 'The start or end of its turn, or of the round' });
    if (!DOES.includes(e.does)) problems.push({ where: `${ew}, does`, message: 'DAMAGE, HEAL, ROLL TO END or JUST ROLL' });
    if (typeof e.roll !== 'string' || !e.roll.trim()) problems.push({ where: `${ew}, roll`, message: 'Dice to roll, like 1d4' });
    else if (e.roll.length > LIMITS.formula) problems.push({ where: `${ew}, roll`, message: `Longer than ${LIMITS.formula} characters` });
    else if (readRoll) { const why = readRoll(e.roll); if (why) problems.push({ where: `${ew}, roll`, message: why }); }
    if (e.does === 'roll_to_end') {
      if (!Number.isInteger(e.ends_on) || Math.abs(e.ends_on) > LIMITS.endsOn) problems.push({ where: `${ew}, ends_on`, message: `The whole number it ends on or more, up to ${LIMITS.endsOn}` });
    } else if (e.ends_on !== undefined) problems.push({ where: `${ew}, ends_on`, message: 'Only a ROLL TO END ends on a number' });
    if (e.changes_hp !== undefined) {
      if (e.does !== 'damage' && e.does !== 'heal') problems.push({ where: `${ew}, changes_hp`, message: 'Only DAMAGE and HEAL change HP' });
      else if (typeof e.changes_hp !== 'boolean') problems.push({ where: `${ew}, changes_hp`, message: 'Whether it changes HP on its own: true or false' });
    }
    if (e.rolled_by !== undefined && !ROLLED_BY.includes(e.rolled_by)) problems.push({ where: `${ew}, rolled_by`, message: 'The table, or the player (the GM for an NPC)' });
  });
};

/**
 * Problems with a definition's `conditions`, pushed onto `problems`. `targets` are the ids a
 * modifier may name: the system's stats and formulas; `rests` the ids a condition may end at; `parse` reads a modifier's
 * formula (8a5e1), none checking only that it is text.
 */
const wholeIn = (n, low, high) => Number.isInteger(n) && n >= low && n <= high;

/**
 * A condition's NUMBER's problems (8d1a): PUT ON AT and THE MOST whole numbers, the first no more than the second; GETTING IT
 * AGAIN adds or keeps the higher; AT THE MOST another of the system's conditions (never itself) or words; LOWERED BY rests of the
 * system's and the end of the bearer's turn, each by a whole number; words AT EACH NUMBER, no more of them than THE MOST. A
 * number's condition ends WHEN ITS NUMBER REACHES 0 (answer 2 A), so it says ends: 'number'.
 */
const checkNumber = (n, where, problems, { rests, conditionIds, self, ends }) => {
  if (!isPlainObject(n)) { problems.push({ where, message: 'Must say how its number works' }); return; }
  for (const key of Object.keys(n)) if (!NUMBER_KEYS.has(key)) problems.push({ where: `${where}, ${key}`, message: 'Not part of a number' });
  if (ends !== 'number') problems.push({ where, message: 'A condition with a number ends when its number reaches 0 (ends: number)' });
  const most = wholeIn(n.most, 1, LIMITS.numberMost) ? n.most : null;
  if (most === null) problems.push({ where: `${where}, most`, message: `The most: a whole number from 1 to ${LIMITS.numberMost}` });
  if (n.start !== undefined && !wholeIn(n.start, 1, most ?? LIMITS.numberMost)) problems.push({ where: `${where}, start`, message: 'Put on at: a whole number from 1 to the most' });
  if (n.again !== undefined && !AGAIN.includes(n.again)) problems.push({ where: `${where}, again`, message: 'Getting it again adds its number or keeps the higher' });
  if (n.at_most !== undefined) {
    const a = n.at_most;
    const okCondition = isPlainObject(a) && Object.keys(a).length === 1 && typeof a.condition === 'string';
    const okWords = isPlainObject(a) && Object.keys(a).length === 1 && typeof a.words === 'string' && a.words.trim().length > 0 && a.words.length <= LIMITS.description;
    if (!okCondition && !okWords) problems.push({ where: `${where}, at_most`, message: `At the most: another condition put on, or words of up to ${LIMITS.description} characters` });
    else if (okCondition && (a.condition === self || !conditionIds.has(a.condition))) {
      problems.push({ where: `${where}, at_most`, message: a.condition === self ? 'Another condition, not itself' : 'Not one of this system\'s conditions' });
    }
  }
  if (n.rest !== undefined) {
    const r = n.rest;
    if (!isPlainObject(r) || !Array.isArray(r.at) || !r.at.length) problems.push({ where: `${where}, rest`, message: 'Name the rests that lower it' });
    else {
      r.at.forEach((rest, i) => { if (!rests.has(rest)) problems.push({ where: `${where}, rest ${i + 1}`, message: 'Not one of this system\'s rests' }); });
      if (!wholeIn(r.by, 1, most ?? LIMITS.numberMost)) problems.push({ where: `${where}, rest, by`, message: 'Lowered by: a whole number from 1 to the most' });
      for (const key of Object.keys(r)) if (key !== 'at' && key !== 'by') problems.push({ where: `${where}, rest, ${key}`, message: 'Not part of a rest that lowers it' });
    }
  }
  if (n.turn !== undefined) {
    if (!isPlainObject(n.turn) || Object.keys(n.turn).some((k) => k !== 'by') || !wholeIn(n.turn.by, 1, most ?? LIMITS.numberMost)) {
      problems.push({ where: `${where}, turn`, message: 'Lowered at the end of the bearer\'s turn by a whole number from 1 to the most' });
    }
  }
  if (n.steps !== undefined) {
    if (!Array.isArray(n.steps)) problems.push({ where: `${where}, steps`, message: 'Words at each number, a list' });
    else {
      if (most !== null && n.steps.length > most) problems.push({ where: `${where}, steps`, message: 'No more words than the most' });
      n.steps.forEach((s, i) => { if (typeof s !== 'string' || s.length > LIMITS.description) problems.push({ where: `${where}, step ${i + 1}`, message: `Words of up to ${LIMITS.description} characters` }); });
    }
  }
};

const checkConditions = (conditions, targets, problems, rests = new Set(), parse = null, readRoll = null, checkResist = null, kinds = null, { rolls = null, owned = () => false } = {}) => {
  if (conditions === undefined) return;
  if (!isPlainObject(conditions)) { problems.push({ where: 'conditions', message: 'Must be a set of conditions' }); return; }
  const own = Object.keys(conditions).filter((id) => !STANDARD_IDS.has(id));
  if (STANDARD.length + own.length > LIMITS.conditions) {
    problems.push({ where: 'conditions', message: `At most ${LIMITS.conditions} conditions, the ${STANDARD.length} standard ones included` });
  }
  // The conditions a number's AT THE MOST may put on: every one the system has, the standard ones not turned off.
  const conditionIds = new Set([...STANDARD.map((s) => s.id).filter((s) => !(isPlainObject(conditions[s]) && conditions[s].on === false)), ...own.filter((o) => NAME.test(o))]);
  for (const [id, c] of Object.entries(conditions)) {
    const where = `condition ${id}`;
    const standard = STANDARD_IDS.has(id);
    if (!NAME.test(id)) { problems.push({ where, message: 'Ids use lowercase letters, digits and _, starting with a letter' }); continue; }
    if (!isPlainObject(c)) { problems.push({ where, message: 'Must be a condition' }); continue; }
    for (const key of Object.keys(c)) {
      if ((standard ? STANDARD_KEYS : OWN_KEYS).has(key)) continue;
      problems.push({ where: `${where}, ${key}`, message: key === 'on' ? 'Only a standard condition is turned off; delete one of the system\'s own instead' : 'Not part of a condition' });
    }
    if (has(c, 'on') && typeof c.on !== 'boolean') problems.push({ where: `${where}, on`, message: 'Must say on: true or on: false' });
    text(c.name, `${where}, name`, LIMITS.name, problems, { required: !standard });
    text(c.short, `${where}, short`, LIMITS.short, problems);
    text(c.description, `${where}, description`, LIMITS.description, problems);
    if (c.icon !== undefined && !isIcon(c.icon)) problems.push({ where: `${where}, icon`, message: 'Must be one of the drawn icons or an uploaded one' });
    if (c.drawn !== undefined && !isDrawn(c.drawn)) problems.push({ where: `${where}, drawn`, message: DRAWN_PROBLEM });
    if (c.icon !== undefined && c.drawn !== undefined) problems.push({ where: `${where}, drawn`, message: 'An icon or a drawing, not both' });
    if (c.ends !== undefined && !ENDS.includes(c.ends)) problems.push({ where: `${where}, ends`, message: 'Ends when removed, after rounds, at a rest, at the end of its next turn, or when its number reaches 0' });
    if (c.ends === 'number' && c.number === undefined) problems.push({ where: `${where}, number`, message: 'Ending when its number reaches 0 needs a number' });
    if (c.number !== undefined) checkNumber(c.number, `${where}, number`, problems, { rests, conditionIds, self: id, ends: c.ends });
    if (c.ends === 'rounds') {
      if (!Number.isInteger(c.rounds) || c.rounds < 1 || c.rounds > LIMITS.rounds) {
        problems.push({ where: `${where}, rounds`, message: `A whole number from 1 to ${LIMITS.rounds}` });
      }
    } else if (c.rounds !== undefined) {
      problems.push({ where: `${where}, rounds`, message: 'Only a condition that ends after rounds has rounds' });
    }
    if (c.ends === 'rest') {
      if (!Array.isArray(c.at) || !c.at.length) problems.push({ where: `${where}, at`, message: 'Name the rests it wears off at' });
      else c.at.forEach((id, i) => { if (!rests.has(id)) problems.push({ where: `${where}, at ${i + 1}`, message: 'Not one of this system\'s rests' }); });
    } else if (c.at !== undefined) {
      problems.push({ where: `${where}, at`, message: 'Only a condition that ends at a rest names rests' });
    }
    if (has(c, 'applied') && typeof c.applied !== 'boolean') problems.push({ where: `${where}, applied`, message: 'Whether its modifiers are applied: true or false' });
    // A condition with a number: its modifiers read it as @value (8d1b3), ALL ROLLS's too.
    checkModifiers(c.modifiers, `${where}, modifier`, targets, problems, parse, c.ends === 'number');
    checkEachTurn(c.each_turn, `${where}, each turn`, problems, readRoll);
    // STOPS (2026-12-17; approved mockup actions-tab, section 6): every kind of action, or some of the game's, while it is on; [] none.
    if (c.stops !== undefined && !kinds) problems.push({ where: `${where}, stops`, message: 'Not part of a condition' });
    else if (c.stops !== undefined && c.stops !== 'all') {
      if (!Array.isArray(c.stops) || c.stops.some((k) => typeof k !== 'string')) problems.push({ where: `${where}, stops`, message: 'Every kind of action, or some of them' });
      else if (new Set(c.stops).size !== c.stops.length) problems.push({ where: `${where}, stops`, message: 'A kind is there twice' });
      else c.stops.forEach((k) => { if (!kinds.has(k)) problems.push({ where: `${where}, stops`, message: `No kind of action is called ${k}` }); });
    }
    // A hit on them critical (2026-12-29); a built-in game's own conditions have none, as their resistances.
    if (c.critical !== undefined && (!checkResist || !CRITICALS.includes(c.critical))) problems.push({ where: `${where}, critical`, message: checkResist ? 'melee, any, or nothing' : 'Not part of a condition' });
    // ONLY FROM somebody who has one of these (2026-12-29), a feature, an option or an item; nothing without what it makes critical.
    if (c.critical_from !== undefined) {
      const at = `${where}, critical_from`;
      if (!checkResist) problems.push({ where: at, message: 'Not part of a condition' });
      else if (!Array.isArray(c.critical_from) || !c.critical_from.length) problems.push({ where: at, message: 'A list of what whoever attacks has, or nothing for anyone' });
      else if (c.critical_from.length > CRITICAL_FROM) problems.push({ where: at, message: `At most ${CRITICAL_FROM}` });
      else c.critical_from.forEach((f) => { if (typeof f !== 'string' || !owned(f)) problems.push({ where: at, message: `No option, feature or item is called ${typeof f === 'string' ? f : 'that'}` }); });
    }
    // The changes it picks on rolls (conditionChanges.js), in a game with rolls of its own.
    if (rolls) checkConditionChanges(c, where, problems, rolls, c.ends === 'number' && isPlainObject(c.number) && Number.isInteger(c.number.most) ? c.number.most : null);
    else for (const key of ['turns_on', 'on_them']) if (c[key] !== undefined) problems.push({ where: `${where}, ${key}`, message: 'Not part of a condition' });
    // Its RESISTANCE row (8b3a), checked against the system's damage types; a built-in game's own conditions have none.
    if (c.resistances !== undefined) {
      if (checkResist) checkResist(c.resistances, `${where}, resistance`);
      else problems.push({ where: `${where}, resistances`, message: 'Not part of a condition' });
    }
  }
};

/** A condition's EACH TURN as the game runs it (8a9a): the well-formed ones, each whole. */
const eachTurnOf = (c) => (Array.isArray(c.each_turn) ? c.each_turn : []).slice(0, LIMITS.eachTurn)
  .filter((e) => isPlainObject(e) && WHENS.includes(e.when) && DOES.includes(e.does) && typeof e.roll === 'string' && e.roll.trim() && (e.does !== 'roll_to_end' || Number.isInteger(e.ends_on)))
  .map((e) => ({
    when: e.when, does: e.does, roll: e.roll.trim(),
    ...(e.does === 'roll_to_end' ? { ends_on: e.ends_on } : {}),
    ...(e.does === 'damage' || e.does === 'heal' ? { changes_hp: e.changes_hp !== false } : {}),
    rolled_by: e.rolled_by === 'player' ? 'player' : 'table',
  }));

/**
 * Whether any of `conditions` (as conditionsOf gives them) does anything on initiative turns (8a9c): an EACH TURN, an
 * ending AT THE END OF ITS NEXT TURN, or a number lowered at the end of the bearer's turn (8d1b2). Where none does, round 1 needs no BEGIN.
 */
const onTurns = (conditions) => conditions.some((c) => c.ends === 'next_turn' || (Array.isArray(c.each_turn) && c.each_turn.length > 0) || !!(c.number && c.number.turn));

/**
 * A condition's NUMBER as the running game reads it (8d1a), or null where it has none worth the name: THE MOST, PUT ON AT (1
 * unsaid, never past the most), GETTING IT AGAIN (adds unsaid), and what is said of AT THE MOST, LOWERED BY and AT EACH NUMBER.
 */
const numberOf = (n) => {
  if (!isPlainObject(n) || !wholeIn(n.most, 1, LIMITS.numberMost)) return null;
  const most = n.most;
  const a = isPlainObject(n.at_most) ? n.at_most : null;
  const atMost = a && typeof a.condition === 'string' ? { condition: a.condition } : a && typeof a.words === 'string' && a.words.trim() ? { words: a.words.trim() } : null;
  const rest = isPlainObject(n.rest) && Array.isArray(n.rest.at) && n.rest.at.length && wholeIn(n.rest.by, 1, most)
    ? { at: n.rest.at.filter((r) => typeof r === 'string'), by: n.rest.by } : null;
  return {
    start: wholeIn(n.start, 1, most) ? n.start : 1,
    most,
    again: n.again === 'higher' ? 'higher' : 'adds',
    ...(atMost ? { at_most: atMost } : {}),
    ...(rest ? { rest } : {}),
    ...(isPlainObject(n.turn) && wholeIn(n.turn.by, 1, most) ? { turn: { by: n.turn.by } } : {}),
    steps: Array.isArray(n.steps) ? n.steps.slice(0, most).map((s) => (typeof s === 'string' ? s : '')) : [],
  };
};

/** A label for a chip from a name: its first word in capitals, cut to fit. */
const shortFrom = (name) => String(name).trim().split(/\s+/)[0].toUpperCase().slice(0, LIMITS.short);

/**
 * The conditions a system offers, each whole: the standard set with the system's edits (those
 * it turned off left out), then its own, in the order written. What the running game and the
 * builder read; the stored definition keeps only the changes.
 */
const conditionsOf = (definition) => {
  const stored = definition && isPlainObject(definition.conditions) ? definition.conditions : {};
  const whole = (base, c, standard) => {
    const ends = ENDS.includes(c.ends) ? c.ends : 'removed';
    return {
      id: base.id,
      name: typeof c.name === 'string' && c.name.trim() ? c.name.trim() : base.name,
      short: typeof c.short === 'string' && c.short.trim() ? c.short.trim().toUpperCase() : (base.short || shortFrom(c.name || base.name)),
      icon: isIcon(c.icon) ? c.icon : (base.icon || 'target'),
      // A drawing (8b1b) shows instead of the icon wherever the condition is drawn; the icon stays, for what draws only icons.
      ...(isDrawn(c.drawn) ? { drawn: [...c.drawn] } : {}),
      description: typeof c.description === 'string' ? c.description : (base.description || ''),
      ends,
      ...(ends === 'rounds' && Number.isInteger(c.rounds) ? { rounds: c.rounds } : {}),
      ...(ends === 'rest' ? { at: Array.isArray(c.at) ? c.at.filter((id) => typeof id === 'string') : [] } : {}),
      // Its NUMBER (8d1a), whole, where it ends when that reaches 0.
      ...(ends === 'number' && numberOf(c.number) ? { number: numberOf(c.number) } : {}),
      modifiers: Array.isArray(c.modifiers) ? c.modifiers.filter((m) => isPlainObject(m)).map((m) => ({ target: m.target, amount: m.amount, ...(WAYS.includes(m.way) && m.way !== 'add' ? { way: m.way } : {}) })) : [],
      // Its modifiers change the sheet's numbers (8a5e1), or are a reminder.
      ...(c.applied === true ? { applied: true } : {}),
      // What it does on initiative turns (8a9a), each whole: changes_hp on and rolled by the table unless said otherwise.
      ...(eachTurnOf(c).length ? { each_turn: eachTurnOf(c) } : {}),
      // The kinds of action it stops while on (2026-12-17): a standard one's as it starts (STUNNED and UNCONSCIOUS every kind) until
      // the game says its own; [] none.
      ...((s) => (s === 'all' ? { stops: 'all' } : Array.isArray(s) && s.length ? { stops: s.filter((k) => typeof k === 'string') } : {}))(c.stops !== undefined ? c.stops : base.stops),
      // What it makes critical, a hit on whoever has it.
      ...(CRITICALS.includes(c.critical) ? { critical: c.critical,
        ...(Array.isArray(c.critical_from) && c.critical_from.length ? { critical_from: c.critical_from.filter((f) => typeof f === 'string') } : {}) } : {}),
      // The changes it picks for its bearer's rolls, and for attacks against them.
      ...conditionChangesOf(c),
      // What it resists while on (8b3a): the rows as written, resistances.js reading the kinds.
      ...(Array.isArray(c.resistances) && c.resistances.length ? { resistances: c.resistances.filter((r) => isPlainObject(r) && typeof r.kind === 'string' && typeof r.type === 'string').map((r) => ({ kind: r.kind, type: r.type })) } : {}),
      standard,
    };
  };
  const out = [];
  for (const base of STANDARD) {
    const c = isPlainObject(stored[base.id]) ? stored[base.id] : {};
    if (c.on === false) continue;
    out.push(whole(base, c, true));
  }
  for (const [id, c] of Object.entries(stored)) {
    if (STANDARD_IDS.has(id) || !NAME.test(id) || !isPlainObject(c) || typeof c.name !== 'string' || !c.name.trim()) continue;
    out.push(whole({ id, name: c.name.trim() }, c, false));
  }
  return out.slice(0, LIMITS.conditions);
};

module.exports = { STANDARD, ICONS, ENDS, ALL_ROLLS, WAYS, WHENS, DOES, ROLLED_BY, AGAIN, LIMITS, UPLOADED_ICON, isIcon, checkConditions, conditionsOf, eachTurnOf, onTurns, numberOf };
