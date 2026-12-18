// THIS TURN (approved mockup docs/mockups/actions-tab.html, 2026-12-16, all A): how many of each kind of action a character has a turn,
// and how many are used, while they are in a fight. Never a limit: an action used stops nothing (the user: a fighter has more than one
// attack); the sheet only counts them. Kept on the sheet:
//
//   _turn: { fight: true, spent: { action: 1, reaction: 0 } }
//
// The initiative tracker starts it, and gives back each kind at the start of the character's own turn, or of the round where the kind
// COMES BACK then (tokens/thisTurn.js); its end takes it off. The player, or whoever plays the sheet, ticks a pip or takes one back.
//
// Pure.

const { kindsShown, kindsOf } = require('./actionKinds');

const TURN_KEY = '_turn';
/** The most of one kind a turn, as the kinds' own count is held. */
const MOST = 99;

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * How many of each kind of action this character has a turn: each kind's COUNT worked out on them (a number or a formula, unsaid 1),
 * a whole number from 0. Only those above 0: a kind they have none of (LEGENDARY ACTIONS on most) isn't shown (the user, 2026-12-16).
 */
const turnMaxes = (definition, data) => {
  const { valueOn } = require('./choices');
  const out = {};
  for (const k of kindsShown(definition)) {
    const said = (kindsOf(definition).find((x) => x.id === k.id) || {}).count;
    const n = said === undefined ? 1 : Math.floor(Number(valueOn(definition, data, String(said))) || 0);
    if (n > 0) out[k.id] = Math.min(MOST, n);
  }
  return out;
};

/** The sheet's THIS TURN, well formed: whether they are in a fight, and how many of each kind are used. */
const turnOf = (data) => {
  const t = isPlainObject(data) && isPlainObject(data[TURN_KEY]) ? data[TURN_KEY] : {};
  const spent = isPlainObject(t.spent) ? Object.fromEntries(Object.entries(t.spent).filter(([, n]) => Number.isInteger(n) && n > 0 && n <= MOST)) : {};
  return { fight: t.fight === true, spent };
};

/** The sheet with THIS TURN as given: none spent and out of a fight, the key gone. */
const withTurn = (data, turn) => {
  const next = { ...(isPlainObject(data) ? data : {}) };
  const spent = Object.fromEntries(Object.entries(turn.spent).filter(([, n]) => n > 0));
  if (!turn.fight && !Object.keys(spent).length) delete next[TURN_KEY];
  else next[TURN_KEY] = { fight: turn.fight, spent };
  return next;
};

/**
 * A pip ticked or taken back, by whoever plays the sheet: `{ of, spent }`, the kind and how many of it are used now, 0 to as many as
 * they have. Gives { ok: true, data } or { ok: false, error }.
 */
const turnSet = (definition, data, action) => {
  const max = turnMaxes(definition, data)[action && action.of];
  if (max === undefined) return { ok: false, error: 'This character has none of that kind of action' };
  const spent = Number(action.spent);
  if (!Number.isInteger(spent) || spent < 0 || spent > max) return { ok: false, error: `From none to all ${max}` };
  const turn = turnOf(data);
  return { ok: true, data: withTurn(data, { ...turn, spent: { ...turn.spent, [action.of]: spent } }) };
};

/**
 * The sheet as a turn or a round starts for it (`when` 'turn_start' or 'round_start', as the tracker fires them): in a fight, and each
 * kind that comes back then given back; one that comes back with the round (back: 'round') at the round's start, every other at the
 * character's own turn's. Joining a fight ('join') gives nothing back.
 */
const turnStarts = (definition, data, when) => {
  const round = new Set(kindsOf(definition).filter((k) => k.back === 'round').map((k) => k.id));
  const back = (id) => (when === 'round_start' ? round.has(id) : when === 'turn_start' ? !round.has(id) : false);
  const turn = turnOf(data);
  return withTurn(data, { fight: true, spent: Object.fromEntries(Object.entries(turn.spent).filter(([id]) => !back(id))) });
};

/** The sheet once its fight is over: THIS TURN gone. */
const turnEnds = (data) => withTurn(data, { fight: false, spent: {} });

module.exports = { TURN_KEY, MOST, turnMaxes, turnOf, turnSet, turnStarts, turnEnds };
