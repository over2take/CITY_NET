// Critical hits (approved mockup docs/mockups/hits-and-defense.html, section 1, all A, 2026-12-28): what makes an attack's to-hit
// critical, and what its damage then does. Kept with the damage types, and off until a GM says otherwise:
//
//   damage: {
//     critical: {
//       is: 'face',            // the die shows AT or higher; or 'beaten': the total beats the defense BY at least; unsaid, no criticals
//       at: '20 - @keen',      // a number or a formula, read on the attacker's sheet, so a feature can lower it
//       by: '10',
//       does: 'twice',         // the damage's dice rolled twice; 'total' doubled; 'highest' added on top; 'say', only said
//       highest: 'hits',       // the die's highest face always hits; unsaid, it counts as rolled
//       lowest: 'misses',      // its lowest always misses
//       more: '@fury',         // and so many more of its first die (2026-12-28; features-and-dice, part 8), read on the attacker's sheet
//       more_for: 'melee',     // only for a melee attack; unsaid, any
//       more_spells: false,    // and never for a spell (2026-12-29); unsaid, a spell's too
//       only_with: 'crits',    // house rules (houseRules.js): no criticals without the first, no more dice without the second, and no
//       more_with: 'fury',     // hit critical for its target's condition without the third. The faces that decide a hit stay either way
//       conditions_with: 'x',
//     },
//   }
//
// A condition may make a hit on whoever has it critical (conditions.held.critical: 'melee', or 'any'; 2026-12-29), in a game with
// criticals; a miss stays one. ONLY FROM an attacker with one of some features (critical_from), where it says so. One item may say its own AT over the game's (`critical: '19'`, answer 2). The face is the first die's (answer 3). A critical is always a hit.
// Pure: the socket, TRY IT and the gear's rolls read it.

const { references, parse } = require('./expression');
const { canAttack } = require('./attackWays');
const { conditionsOf } = require('./conditions');

const IS = ['face', 'beaten'];
const DOES = ['twice', 'total', 'highest', 'say'];
/** What each does, as the log says it after CRITICAL DAMAGE. */
const DOES_WORDS = { twice: ' (DICE TWICE)', total: ' (DOUBLED)', highest: ' (HIGHEST ADDED)', say: '' };
/** What AT and BY are where a game turns criticals on and leaves them blank. */
const START = { at: '20', by: '10', does: 'twice' };
const LOWEST = 'LOWEST FACE';
const KEYS = new Set(['is', 'at', 'by', 'does', 'highest', 'lowest', 'more', 'more_for', 'more_spells', 'only_with', 'more_with', 'conditions_with']);
const MOST_TEXT = 200;
/** The most dice a critical adds past its own. */
const MOST_MORE = 20;


const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const typed = (v) => typeof v === 'string' && v.trim() !== '';

/** A number or a formula written as text, reading only names the system has. */
const checkNumber = (value, where, problems, { formula, known, owned }) => {
  if (typeof value === 'string' && value.length > MOST_TEXT) { problems.push({ where, message: `At most ${MOST_TEXT} characters` }); return; }
  const before = problems.length;
  formula(value, where);
  if (problems.length > before) return;
  const reads = references(parse(value, () => true));
  for (const name of reads.fields) if (!known(name)) problems.push({ where, message: `@${name}: no stat or formula is called that` });
  for (const name of reads.has) if (!owned(name)) problems.push({ where, message: `has(${name}): no option, feature or item is called that` });
};

/** Problems with a definition's criticals, pushed onto `problems`. */
const checkCritical = (definition, problems, rules) => {
  const c = isPlainObject(definition.damage) ? definition.damage.critical : undefined;
  if (c === undefined) return;
  const where = 'damage, critical';
  if (!isPlainObject(c)) { problems.push({ where, message: 'Must say what a critical is' }); return; }
  for (const key of Object.keys(c)) if (!KEYS.has(key)) problems.push({ where: `${where}, ${key}`, message: 'Not part of a critical' });
  if (c.is !== undefined && !IS.includes(c.is)) problems.push({ where: `${where}, is`, message: 'face, beaten, or nothing for no criticals' });
  if (c.does !== undefined && !DOES.includes(c.does)) problems.push({ where: `${where}, does`, message: 'twice, total, highest or say' });
  if (c.highest !== undefined && c.highest !== 'hits') problems.push({ where: `${where}, highest`, message: 'hits, or nothing' });
  if (c.lowest !== undefined && c.lowest !== 'misses') problems.push({ where: `${where}, lowest`, message: 'misses, or nothing' });
  if (c.more_for !== undefined && c.more_for !== 'melee') problems.push({ where: `${where}, more_for`, message: 'melee, or nothing for any attack' });
  if (c.more_spells !== undefined && c.more_spells !== false) problems.push({ where: `${where}, more_spells`, message: 'false, or nothing for a spell too' });
  for (const key of ['at', 'by', 'more']) if (c[key] !== undefined) checkNumber(c[key], `${where}, ${key}`, problems, rules);
};

/** What the system says of criticals, whole; null where it says nothing, so an attack counts its total alone. */
const criticalOf = (definition) => {
  const c = definition && isPlainObject(definition.damage) ? definition.damage.critical : undefined;
  if (!isPlainObject(c)) return null;
  const is = IS.includes(c.is) ? c.is : null;
  const highest = c.highest === 'hits';
  const lowest = c.lowest === 'misses';
  if (!is && !highest && !lowest) return null;
  return { is, at: typed(c.at) ? c.at : START.at, by: typed(c.by) ? c.by : START.by, does: DOES.includes(c.does) ? c.does : START.does, highest, lowest,
    ...(typed(c.more) ? { more: c.more, moreFor: c.more_for === 'melee' ? 'melee' : 'any', ...(c.more_spells === false ? { notSpells: true } : {}) } : {}) };
};

/** Whether an item's own THIS OR HIGHER is read: only where the game's critical is a face. */
const itemsSay = (definition) => { const rule = criticalOf(definition); return !!rule && rule.is === 'face'; };

/** The ITEMS file's column for an item's own: in a game whose critical is a face, for a type that attacks with no column of the name. */
const CRITICAL = 'critical';
const criticalHeads = (definition, type) => (itemsSay(definition) && canAttack(type)
  && !type.columns.some((c) => String(c.label || c.id).trim().toLowerCase() === CRITICAL) ? [CRITICAL] : []);
/** An item with a CRITICAL cell written on it: a blank leaves it, - clears it. Gives the change, as the importer says it, or null. */
const writeCritical = (item, text) => {
  const to = String(text ?? '').trim();
  const from = item.critical ?? '';
  if (!to || (to === '-' ? '' : to) === from) return null;
  if (to === '-') delete item.critical; else item.critical = to;
  return { part: CRITICAL, from, to: item.critical ?? '' };
};

/** The system's criticals as an attacker with `data` makes them, `item` over the game's AT: AT and BY worked out; null with none. */
const criticalFor = (definition, data, item = null) => {
  const rule = criticalOf(definition);
  if (!rule) return null;
  // Asked for here: choices.js checks a definition with this file.
  const { valueOn } = require('./choices');
  const at = item && typed(item.critical) ? item.critical : rule.at;
  return { ...rule, at: valueOn(definition, data, at), by: valueOn(definition, data, rule.by), ...(rule.more ? { more: valueOn(definition, data, rule.more) } : {}) };
};

/** What a critical does to a DAMAGE of an attack made `way` ('melee', 'ranged' or not known), with a `spell` or not: { critical, more }, as rollGear takes them. */
const struckBy = (rule, way, spell = false) => ({
  critical: rule.does,
  more: rule.more && !(spell && rule.notSpells) && (rule.moreFor === 'any' || way === 'melee') ? Math.max(0, Math.min(MOST_MORE, Math.floor(rule.more))) : 0,
});

/** What the log says after CRITICAL DAMAGE: what it does, and how many dice more. */
const doesSaid = (critical, more = 0) => {
  if (!more) return DOES_WORDS[critical];
  const said = DOES_WORDS[critical].replace(/^ \(|\)$/g, '');
  return ` (${said ? `${said}, ` : ''}${more} MORE)`;
};

/** Whether any of the game's conditions makes a hit critical, so an attack asks what its target has. */
const conditionsSay = (definition) => !!(criticalOf(definition) || {}).is && conditionsOf(definition).some((c) => c.critical);
/**
 * The name of what makes a hit made `way` on somebody with conditions `ids` critical, or null: the first of the game's that does. One
 * that is ONLY FROM somebody who has a feature (critical_from; 2026-12-29) is read on the attacker's sheet, `data`.
 */
const criticalOn = (definition, ids, way, data = {}) => {
  if (!conditionsSay(definition)) return null;
  // Asked for here: choices.js checks a definition with this file.
  const theirs = (c) => !c.critical_from || c.critical_from.some((id) => require('./choices').valueOn(definition, data, `has(${id})`) > 0);
  const by = conditionsOf(definition).find((c) => ids.includes(c.id) && (c.critical === 'any' || (c.critical === 'melee' && way === 'melee')) && theirs(c));
  return by ? by.name.toUpperCase() : null;
};

/**
 * A to-hit's `total` against a defense, its first die showing `face` of `sides`: { hit, critical, because }. `because` is LOWEST FACE
 * whenever that is why it missed, whatever the total, so it gives nothing away; and HIGHEST FACE where only that made it hit, which
 * says the total fell short, so is the GM's to read. `on` (criticalOn), the target's condition that makes any hit critical, answered as
 * `by` where nothing else made it one. A HIT that is a skill's roll (skillHit.js hitSays): `says`, whether it was a critical success, in place of
 * the face, and one to stay under, `won` whether it did and `by` how much, in place of the defense. With no `rule` (criticalFor), the total alone, as ever.
 */
const judgeHit = (rule, { total, against, face, sides, on = null, says = null, won = null, by: margin = total - against }) => {
  const beats = won === null ? total >= against : won;
  if (!rule) return { hit: beats, critical: false, because: null };
  const top = rule.highest && Number.isInteger(face) && face === sides;
  const bottom = rule.lowest && face === 1;
  const hit = top || (beats && !bottom);
  const own = hit && ((!!rule.is && says === true)
    || (rule.is === 'face' && says === null && rule.at !== null && Number.isInteger(face) && face >= rule.at)
    || (rule.is === 'beaten' && rule.by !== null && margin >= rule.by));
  const by = hit && !own ? on : null;
  return { hit, critical: own || !!by, because: bottom ? LOWEST : top && !beats ? 'HIGHEST FACE' : null, ...(by ? { by } : {}) };
};

/** HIT, MISS or CRITICAL, as everyone is told. */
const verdictOf = (judged) => (judged.critical ? 'CRITICAL' : judged.hit ? 'HIT' : 'MISS');

/** Why, as the log says it after the verdict: a face, then the target's condition; nothing where its total alone did. */
const becauseOf = (judged) => [judged.because, judged.by].filter(Boolean).map((w) => ` · ${w}`).join('');

module.exports = { becauseOf, MOST_MORE, struckBy, doesSaid, conditionsSay, criticalOn, CRITICAL, criticalHeads, writeCritical, LOWEST, IS, DOES, DOES_WORDS, START, checkCritical, checkNumber, criticalOf, itemsSay, criticalFor, judgeHit, verdictOf };
