// A token's armor class set from its sheet's vitals box (2026-12-22, the user: health and AC off the token panel, AC "clickable" on
// the sheet as MAX is). melee_ac is the one every attack reads; ranged_ac is null where a ranged attack meets the same number.

const customSystems = require('../systemBuilder/runtime');
const { getLinkedFields, playerMayEdit } = require('../sheets/templates');

/** The most an armor class can be, as a sheet's own AC field takes (templates.js acColumns). */
const MOST = 99;
const blank = (v) => v === undefined || v === null || v === '';
const usable = (v) => (blank(v) || typeof v === 'boolean' || !Number.isInteger(Number(v)) || Number(v) < 0 || Number(v) > MOST ? null : Number(v));

/** What was typed: `{ melee, ranged }`, ranged null for the same as melee; or `{ error }`. */
const readDefense = (body) => {
  const melee = usable(body?.melee);
  const ranged = blank(body?.ranged) ? null : usable(body.ranged);
  if (melee === null || (ranged === null && !blank(body?.ranged))) return { error: `An armor class is a whole number from 0 to ${MOST}` };
  return { melee, ranged };
};

/** Why nobody, or not this player, may set it in this game, or null: a game with no combat has none; a field the GM sets is the GM's. */
const defenseProblem = (system, editor) => {
  if (!customSystems.partIn(system, 'combat')) return { status: 409, error: 'This game has no armor class' };
  const linked = Object.entries(getLinkedFields(system)).filter(([, source]) => source === 'token_ac' || source === 'token_ac_ranged');
  if (!editor && linked.some(([field]) => !playerMayEdit(system, field))) return { status: 403, error: 'Only the GM sets this' };
  return null;
};

module.exports = { readDefense, defenseProblem, MOST };
