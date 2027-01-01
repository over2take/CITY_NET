// What an attack must beat, worked out on the sheet (approved mockup docs/mockups/hits-and-defense.html, section 2, all A, 2026-12-28).
// Without a word here a token's defense is the number typed on it, as ever. With it the token of every character, and of every NPC with a
// sheet, has what a stat or a formula of the sheet comes to, and follows it:
//
//   damage: {
//     defense: {
//       is: 'guard',       // a stat or a formula by its id
//       ranged: 'dodge',   // another for ranged attacks; unsaid, the same
//     },
//   }
//
// The GM may still type one: what is kept is how far it is from the sheet's (answer 4), under ADJUST_KEY by token, so it moves with the
// sheet from there. The number itself is beside the other worked-out ones, so the sheet and TRY IT show it too (`_worked.defense`).
// Pure: tokens/sheetDefense.js puts it on the tokens.

const { partOn } = require('./parts');

/** Where a sheet keeps what the GM typed over its defense: { [token]: { melee, ranged } }, each + or -. */
const ADJUST_KEY = '_defense_adjust';
/** Whose a player's is: they have one character, on every token of theirs. An NPC's is its token's id, as a sheet can be on several. */
const MINE = 'mine';
/** The most a defense can be, as one typed is (tokens/defense.js). */
const MOST = 99;
const KEYS = new Set(['is', 'ranged']);

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const typed = (v) => typeof v === 'string' && v.trim() !== '';
const held = (n) => Math.max(0, Math.min(MOST, n));

/** Problems with a definition's defense from the sheet, pushed onto `problems`; `known` says whether a stat or formula has an id, `linked` whether a box only shows what is on the token. */
const checkSheetDefense = (definition, problems, { known, linked }) => {
  const d = isPlainObject(definition.damage) ? definition.damage.defense : undefined;
  if (d === undefined) return;
  const where = 'damage, defense';
  if (!isPlainObject(d)) { problems.push({ where, message: 'Must say which stat or formula it is' }); return; }
  for (const key of Object.keys(d)) if (!KEYS.has(key)) problems.push({ where: `${where}, ${key}`, message: 'Not part of a defense' });
  if (!typed(d.is)) problems.push({ where: `${where}, is`, message: 'Pick the stat or formula a token\'s defense is' });
  for (const key of ['is', 'ranged']) {
    if (d[key] === undefined || (key === 'is' && !typed(d.is))) continue;
    if (!typed(d[key]) || !known(d[key])) problems.push({ where: `${where}, ${key}`, message: `${typed(d[key]) ? d[key] : 'That'}: no stat or formula is called that` });
    else if (linked(d[key])) problems.push({ where: `${where}, ${key}`, message: `${d[key]} is read off the token itself: pick one the sheet works out` });
  }
};

/** { is, ranged } where a system's defense comes from the sheet, ranged null for the same; null where it is typed on the token, or the game has no combat. */
const defenseRuleOf = (definition) => {
  const d = definition && isPlainObject(definition.damage) ? definition.damage.defense : undefined;
  if (!isPlainObject(d) || !typed(d.is) || !partOn(definition, 'combat')) return null;
  return { is: d.is, ranged: typed(d.ranged) ? d.ranged : null };
};

/** What the sheet comes to: { melee, ranged }, whole, ranged the same number where it is the same; null where typed on the token or it won't work out. */
const sheetDefense = (definition, data) => {
  const rule = defenseRuleOf(definition);
  if (!rule) return null;
  // Asked for here: choices.js checks a definition with this file.
  const { valueOn } = require('./choices');
  const on = (id) => { const n = valueOn(definition, data, `@${id}`); return n === null ? null : held(Math.floor(n)); };
  const melee = on(rule.is);
  const ranged = rule.ranged ? on(rule.ranged) : melee;
  return melee === null || ranged === null ? null : { melee, ranged };
};

/** What the GM typed over it for a token: { melee, ranged }, 0 with none. */
const adjustOn = (data, token) => {
  const all = isPlainObject(data) && isPlainObject(data[ADJUST_KEY]) ? data[ADJUST_KEY] : {};
  const a = Object.prototype.hasOwnProperty.call(all, token) && isPlainObject(all[token]) ? all[token] : {};
  const whole = (n) => (Number.isInteger(n) ? n : 0);
  return { melee: whole(a.melee), ranged: whole(a.ranged) };
};

/** A token's own: the sheet's with what the GM typed, ranged null where a ranged attack meets the same number; null where the sheet says none. */
const tokenDefense = (definition, data, token) => {
  const sheet = sheetDefense(definition, data);
  if (!sheet) return null;
  const by = adjustOn(data, token);
  const [melee, ranged] = [held(sheet.melee + by.melee), held(sheet.ranged + by.ranged)];
  return { melee, ranged: ranged === melee ? null : ranged };
};

/**
 * The sheet with a token's defense typed as `to`, { melee, ranged } with ranged null for the same as melee, or `to` null for BACK TO THE
 * SHEET'S: only the difference kept, and none where there is none.
 */
const withTyped = (definition, data, token, to) => {
  const sheet = sheetDefense(definition, data);
  if (!sheet) return data;
  const all = { ...(isPlainObject(data[ADJUST_KEY]) ? data[ADJUST_KEY] : {}) };
  delete all[token];
  if (to) {
    const by = { melee: to.melee - sheet.melee, ranged: (to.ranged ?? to.melee) - sheet.ranged };
    if (by.melee || by.ranged) all[token] = by;
  }
  const next = { ...data };
  if (Object.keys(all).length) next[ADJUST_KEY] = all; else delete next[ADJUST_KEY];
  return next;
};

module.exports = { ADJUST_KEY, MINE, checkSheetDefense, defenseRuleOf, sheetDefense, adjustOn, tokenDefense, withTyped };
