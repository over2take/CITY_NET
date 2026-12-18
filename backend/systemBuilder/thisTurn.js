// THIS TURN (approved mockup docs/mockups/actions-tab.html, 2026-12-16, all A): how many of each kind of action a character has a turn,
// and how many are used, while they are in a fight. Never a limit: an action used stops nothing (the user: a fighter has more than one
// attack); the sheet only counts them. Kept on the sheet:
//
//   _turn: { fight: true, spent: { action: 1, reaction: 0 }, used: { 'line:3': 'action' } }
//
// `used`, what was pressed this turn and the kind it took (2026-12-17): HIT, CAST, USE, FIRE or HEAL tick their kind once for each thing,
// so its DAMAGE after its HIT, or a second attack with the same sword, takes no more.
//
// The initiative tracker starts it, and gives back each kind at the start of the character's own turn, or of the round where the kind
// COMES BACK then (tokens/thisTurn.js); its end takes it off. The player, or whoever plays the sheet, ticks a pip or takes one back.
//
// Pure.

const { kindsShown, kindsOf } = require('./actionKinds');

const TURN_KEY = '_turn';
/** The most of one kind a turn, as the kinds' own count is held. */
const MOST = 99;
/** The most things kept as used a turn, and the longest a thing's key. */
const USED = { most: 100, key: 80 };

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
  const used = isPlainObject(t.used) ? Object.fromEntries(Object.entries(t.used).filter(([k, v]) => k.length <= USED.key && typeof v === 'string').slice(0, USED.most)) : {};
  return { fight: t.fight === true, spent, used };
};

/** The sheet with THIS TURN as given: none spent and out of a fight, the key gone. */
const withTurn = (data, turn) => {
  const next = { ...(isPlainObject(data) ? data : {}) };
  const spent = Object.fromEntries(Object.entries(turn.spent).filter(([, n]) => n > 0));
  const used = turn.used || {};
  if (!turn.fight && !Object.keys(spent).length) delete next[TURN_KEY];
  else next[TURN_KEY] = { fight: turn.fight, spent, ...(Object.keys(used).length ? { used } : {}) };
  return next;
};

/**
 * A pip ticked or taken back, by whoever plays the sheet: `{ of, spent }`, the kind and how many of it are used now, 0 to as many as
 * they have. One taken back forgets what used that kind (the user, 2026-12-17: "if a pip is available to be disabled with an action we
 * should always disable it"), so the next thing pressed ticks it, the same sword again included. Gives { ok: true, data } or { ok: false, error }.
 */
const turnSet = (definition, data, action) => {
  const max = turnMaxes(definition, data)[action && action.of];
  if (max === undefined) return { ok: false, error: 'This character has none of that kind of action' };
  const spent = Number(action.spent);
  if (!Number.isInteger(spent) || spent < 0 || spent > max) return { ok: false, error: `From none to all ${max}` };
  const turn = turnOf(data);
  const back = spent < (turn.spent[action.of] || 0);
  const used = back ? Object.fromEntries(Object.entries(turn.used).filter(([, of]) => of !== action.of)) : turn.used;
  return { ok: true, data: withTurn(data, { ...turn, spent: { ...turn.spent, [action.of]: spent }, used }) };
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
  return withTurn(data, { fight: true, spent: Object.fromEntries(Object.entries(turn.spent).filter(([id]) => !back(id))),
    used: Object.fromEntries(Object.entries(turn.used).filter(([, id]) => !back(id))) });
};

/**
 * A thing used in a fight (2026-12-17): `{ key, of, count }`, which thing (a gear line, a feature, a RELOAD) and what it takes. Its kind
 * ticked by as many, never past what they have, once for that thing until the kind comes back; out of a fight, or used already, the
 * sheet as it was. Never refused for having none left: nothing is ever stopped. Gives { ok: true, data } or { ok: false, error }.
 */
const turnUse = (definition, data, action, { stopped = new Map() } = {}) => {
  const key = action && typeof action.key === 'string' ? action.key : '';
  if (!key || key.length > USED.key) return { ok: false, error: 'Which thing was used' };
  const max = turnMaxes(definition, data)[action.of];
  if (max === undefined) return { ok: false, error: 'This character has none of that kind of action' };
  const count = Number(action.count ?? 1);
  if (!Number.isInteger(count) || count < 1 || count > MOST) return { ok: false, error: 'How many it takes' };
  const turn = turnOf(data);
  if (!turn.fight || turn.used[key] || Object.keys(turn.used).length >= USED.most) return { ok: true, data };
  // Stopped (2026-12-17): nothing ticked, its pips stay crossed; kept as used, so the log says it once a thing, and by what.
  const by = stopped.get(action.of);
  if (by) return { ok: true, data: withTurn(data, { ...turn, used: { ...turn.used, [key]: action.of } }), stoppedBy: by.join(' and '), thing: thingOf(definition, data, key) };
  return { ok: true, data: withTurn(data, { fight: true, spent: { ...turn.spent, [action.of]: Math.min(max, (turn.spent[action.of] || 0) + count) }, used: { ...turn.used, [key]: action.of } }) };
};

/**
 * Each kind's pips as the initiative tracker draws them (2026-12-17): `[{ kind, max, spent }]`, those they have any of; null out of a fight.
 */
const pipsOf = (definition, data, stopped = new Map()) => {
  const turn = turnOf(data);
  if (!turn.fight) return null;
  return Object.entries(turnMaxes(definition, data)).map(([kind, max]) => ({ kind, max, spent: Math.min(max, turn.spent[kind] || 0), ...(stopped.has(kind) ? { stopped: true } : {}) }));
};

/**
 * The kinds of action stopped while the conditions `onIds` are on (2026-12-17; approved mockup actions-tab, section 6, all A): a Map of
 * each kind to the names of what stops it, STUNNED, a condition's STOPS every kind or some. None in a game without kinds.
 */
const stoppedBy = (definition, onIds) => {
  const { conditionsOf } = require('./conditions');
  const kinds = kindsShown(definition).map((k) => k.id);
  const on = new Set(onIds || []);
  const out = new Map();
  for (const c of conditionsOf(definition)) {
    if (!on.has(c.id) || !c.stops) continue;
    for (const k of c.stops === 'all' ? kinds : c.stops.filter((x) => kinds.includes(x))) out.set(k, [...(out.get(k) || []), String(c.name).toUpperCase()]);
  }
  return out;
};

const linesOfSheet = (data) => {
  let rows = isPlainObject(data) ? data.inventory : undefined;
  if (typeof rows === 'string') { try { rows = JSON.parse(rows); } catch { rows = []; } }
  return Array.isArray(rows) ? rows : [];
};
/** A thing used, by the key the sheet sends (a gear line, its RELOAD, a feature), in words for the log; its key where none says. */
const thingOf = (definition, data, key) => {
  const line = /^(line|reload):(\d+)/.exec(key);
  if (line) {
    const l = linesOfSheet(data)[Number(line[2])];
    const name = isPlainObject(l) && typeof l.name === 'string' && l.name.trim() ? l.name.trim() : 'a thing';
    return line[1] === 'reload' ? `${name}'s RELOAD` : name;
  }
  const feature = /^feature:(.+)$/.exec(key);
  if (feature) {
    const options = (Array.isArray(definition.choices) ? definition.choices : []).flatMap((c) => (isPlainObject(c) && Array.isArray(c.options) ? c.options : []));
    const items = isPlainObject(definition.items) && Array.isArray(definition.items.list) ? definition.items.list : [];
    const f = [...options, ...items].flatMap((o) => (isPlainObject(o) && Array.isArray(o.features) ? o.features : [])).find((x) => isPlainObject(x) && x.id === feature[1]);
    return f && typeof f.label === 'string' && f.label.trim() ? f.label.trim() : feature[1];
  }
  return key;
};

/** The sheet once its fight is over: THIS TURN gone. */
const turnEnds = (data) => withTurn(data, { fight: false, spent: {}, used: {} });

module.exports = { TURN_KEY, MOST, USED, turnMaxes, turnOf, turnSet, turnUse, turnStarts, turnEnds, pipsOf, stoppedBy, thingOf };
