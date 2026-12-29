// A token's conditions (4e2a; approved mockup docs/mockups/builder-conditions.html, 2026-10-09).
//
//   locations.conditions = '[{"id":"prone"},{"id":"poisoned","left":2},{"id":"exhaustion","value":3}]'
//
// A condition with a NUMBER (8d1b1; approved mockup docs/mockups/condition-number.html) keeps it as `value`, 1 to its most: put
// on at its PUT ON AT, changed by whoever may change the token, 0 taking it off; got again, it adds or keeps the higher; reaching
// its most, AT THE MOST puts another condition on or says its words.
//
// Each entry names one of the conditions the running system offers (systemBuilder/runtime.js
// conditionsIn), with the rounds it has left when it ends after rounds. Each new round of a combat
// takes one off every condition with rounds left on its tokens, and one that reaches none comes off
// (tickCombat, from the initiative tracker). Kept per game system like
// the token's health (tokens/vitals.js), so each game keeps its own. Who may change them is who may
// change the token's health (tokens/tokenAccess.js). Everyone sees which conditions a token has, as
// with injuries; the rounds left go only to the GM and a granted editor in the public token list.
//
// Pure: the routes read and check through it.

const LIMITS = { conditions: 60, rounds: 99 };

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * A token's stored conditions, whatever the column holds: a list of { id, left?, started?, value? }, never a throw. `started` marks
 * one that ends AT THE END OF ITS NEXT TURN once that turn has begun (8a9a, tokens/turnEffects.js); `value` a condition's number
 * (8d1b1).
 */
const parseTokenConditions = (text) => {
  let list;
  try { list = typeof text === 'string' ? JSON.parse(text) : text; } catch { return []; }
  if (!Array.isArray(list)) return [];
  return list
    .filter((c) => isPlainObject(c) && typeof c.id === 'string')
    .map((c) => ({ id: c.id, ...(Number.isInteger(c.left) && c.left > 0 ? { left: c.left } : {}), ...(c.started === true ? { started: true } : {}),
      ...(Number.isInteger(c.value) && c.value > 0 ? { value: c.value } : {}) }));
};

/**
 * A token's conditions as asked for, checked against what the running system `offered`
 * (conditionsIn). Answers `{ ok: true, value }`, the list to store, or `{ ok: false, error }`
 * naming what is wrong. A condition that ends after rounds starts with its own rounds unless
 * `left` says otherwise; one that ends when removed carries no rounds whatever is sent.
 *
 * `kept` are the token's own conditions a house rule switched off hides (4j2b): they stay as
 * stored, out of sight, whether or not they were asked for, and none can be put on while hidden.
 *
 * `now` is what the token has: a condition kept keeps its `started` (8a9a), whatever is sent; one put on starts fresh.
 *
 * A condition with a NUMBER (8d1b1): its `value` as sent, 1 to its most, 0 taking it off; unsent, the number it has, or put on
 * at its PUT ON AT.
 */
const checkTokenConditions = (asked, offered, kept = [], now = []) => {
  if (!Array.isArray(asked)) return { ok: false, error: 'Conditions must be a list' };
  if (asked.length > LIMITS.conditions) return { ok: false, error: `At most ${LIMITS.conditions} conditions on a token` };
  const byId = new Map(offered.map((c) => [c.id, c]));
  const keptIds = new Set(kept.map((c) => c.id));
  const started = new Set(now.filter((c) => c.started === true).map((c) => c.id));
  const seen = new Set();
  const value = [];
  for (const entry of asked) {
    if (isPlainObject(entry) && keptIds.has(entry.id)) continue;
    const c = isPlainObject(entry) && typeof entry.id === 'string' ? byId.get(entry.id) : null;
    if (!c) {
      const named = isPlainObject(entry) && typeof entry.id === 'string' ? `"${entry.id}" is` : 'That is';
      return { ok: false, error: `${named} not a condition this game has` };
    }
    if (seen.has(c.id)) return { ok: false, error: `${c.name} is on the list twice` };
    seen.add(c.id);
    if (entry.left !== undefined && entry.left !== null && (!Number.isInteger(entry.left) || entry.left < 1 || entry.left > LIMITS.rounds)) {
      return { ok: false, error: `Rounds left on ${c.name} must be a whole number from 1 to ${LIMITS.rounds}` };
    }
    const turn = started.has(c.id) ? { started: true } : {};
    if (c.number) {
      const sent = entry.value;
      if (sent !== undefined && sent !== null && (!Number.isInteger(sent) || sent < 0 || sent > c.number.most)) {
        return { ok: false, error: `${c.name}'s number must be a whole number from 0 to ${c.number.most}` };
      }
      // Lowered to 0, it comes off (ENDS WHEN ITS NUMBER REACHES 0).
      if (sent === 0) continue;
      const had = now.find((x) => x.id === c.id);
      value.push({ id: c.id, value: Number.isInteger(sent) ? sent : had && had.value ? had.value : c.number.start, ...turn });
      continue;
    }
    if (c.ends === 'rounds') value.push({ id: c.id, left: Number.isInteger(entry.left) ? entry.left : c.rounds, ...turn });
    else if (Number.isInteger(entry.left)) value.push({ id: c.id, left: entry.left, ...turn });
    else value.push({ id: c.id, ...turn });
  }
  return { ok: true, value: [...value, ...kept] };
};

/** A condition as it goes on a token (8d1b1): its rounds where it ends after rounds, its number (as given, or its PUT ON AT). */
const entryFor = (c, value) => ({
  id: c.id,
  ...(c.ends === 'rounds' && Number.isInteger(c.rounds) ? { left: c.rounds } : {}),
  ...(c.number ? { value: Math.min(c.number.most, Math.max(1, Number.isInteger(value) ? value : c.number.start)) } : {}),
});

/**
 * `c` put on a token whose conditions are `list` (8d1b1; the mockup's answer 3 A): on already, a condition with a number adds
 * `value` (its PUT ON AT unsaid) or keeps the higher, never past its most; any other stays as it is. Answers the list to store,
 * and whether anything changed.
 */
const putOnAgain = (list, c, value) => {
  const had = list.find((x) => x.id === c.id);
  if (!had) return { list: [...list, entryFor(c, value)], changed: true };
  if (!c.number) return { list, changed: false };
  const more = Number.isInteger(value) && value > 0 ? value : c.number.start;
  const was = had.value || c.number.start;
  const next = Math.min(c.number.most, c.number.again === 'higher' ? Math.max(was, more) : was + more);
  if (next === had.value) return { list, changed: false };
  return { list: list.map((x) => (x.id === c.id ? { ...x, value: next } : x)), changed: true };
};

/**
 * AT THE MOST (8d1b1; the mockup's answer 5 A): each condition with a number that has come to its most since `before` puts its
 * AT THE MOST condition on (one the game offers, not on already), or has words to say. Answers the list to store and what was
 * reached: [{ id, name, put?, words? }], for the log.
 */
const atMost = (before, after, offered) => {
  const byId = new Map(offered.map((c) => [c.id, c]));
  const was = new Map(before.map((x) => [x.id, x.value]));
  let list = after;
  const reached = [];
  for (const x of after) {
    const c = byId.get(x.id);
    const top = c && c.number;
    if (!top || !top.at_most || x.value !== top.most || (was.get(x.id) || 0) >= top.most) continue;
    if (top.at_most.words) { reached.push({ id: c.id, name: c.name, words: top.at_most.words }); continue; }
    const put = byId.get(top.at_most.condition);
    if (!put) continue;
    if (!list.some((y) => y.id === put.id)) list = [...list, entryFor(put)];
    reached.push({ id: c.id, name: c.name, put: put.name });
  }
  return { list, reached };
};

/**
 * A token's numbers changed, in the log's words (8d3b; approved mockup docs/mockups/condition-number.html): for each condition with a
 * number that went on, moved or came off, "EXHAUSTION ON AT 2", "EXHAUSTION 2 → 3", "EXHAUSTION 2 → 0 · OFF", and where it came to
 * its most, what AT THE MOST did (`reached`, atMost's): "· AT THE MOST: DEAD ON" or its words. Those without a number say nothing.
 * `[]` where no number changed.
 */
const numberWords = (before, after, offered, reached = []) => {
  const byId = new Map(offered.map((c) => [c.id, c]));
  const was = new Map(before.map((x) => [x.id, x]));
  const now = new Map(after.map((x) => [x.id, x]));
  const valueOf = (x, c) => (Number.isInteger(x.value) ? x.value : c.number.start);
  const words = [];
  for (const id of [...new Set([...was.keys(), ...now.keys()])]) {
    const c = byId.get(id);
    if (!c || !c.number) continue;
    const name = c.name.toUpperCase();
    const from = was.has(id) ? valueOf(was.get(id), c) : null;
    const to = now.has(id) ? valueOf(now.get(id), c) : null;
    if (from === to) continue;
    const top = reached.find((r) => r.id === id);
    const most = top ? ` · AT THE MOST: ${top.put ? `${top.put.toUpperCase()} ON` : top.words}` : '';
    words.push(from === null ? `${name} ON AT ${to}${most}` : to === null ? `${name} ${from} → 0 · OFF` : `${name} ${from} → ${to}${most}`);
  }
  return words;
};

/** `id`, one of the conditions `offered`, put on a token's `had`: { list, changed, words }, the log's words ("FURY ON"), or null where the game has it off. */
const withPutOn = (had, id, offered) => {
  const condition = offered.find((c) => c.id === id);
  if (!condition) return null;
  const put = putOnAgain(had, condition);
  if (!put.changed) return { list: had, changed: false, words: `${condition.name.toUpperCase()} ON ALREADY` };
  const { list, reached } = atMost(had, put.list, offered);
  return { list, changed: true, words: numberWords(had, list, offered, reached)[0] || `${condition.name.toUpperCase()} ON` };
};

/**
 * The conditions on a token as the game runs them (8d1b3): those of `offered` on it, whole, each with a number carrying it as
 * `value` (its PUT ON AT where kept without one), for ALL ROLLS to read as @value.
 */
const onTokenWhole = (offered, list) => {
  const on = new Map(list.map((x) => [x.id, x]));
  return offered.filter((c) => on.has(c.id)).map((c) => (c.number ? { ...c, value: Number.isInteger(on.get(c.id).value) ? on.get(c.id).value : c.number.start } : c));
};

/**
 * Numbers lowered (8d1b2): each condition on a token whose number `byOf` lowers (given its number, answering its rest's or its
 * turn's LOWERED BY, or 0) goes down by that, and comes off at 0. `{ list, moved: [{ id, name, from, to }] }`, `to` 0 for one
 * that came off; one kept with no number counts from its PUT ON AT.
 */
const lowerNumbers = (list, offered, byOf) => {
  const byId = new Map(offered.map((c) => [c.id, c]));
  const moved = [];
  const next = [];
  for (const x of list) {
    const c = byId.get(x.id);
    const by = c && c.number ? byOf(c.number) : 0;
    if (!by) { next.push(x); continue; }
    const from = Number.isInteger(x.value) ? x.value : c.number.start;
    const to = Math.max(0, from - by);
    moved.push({ id: c.id, name: c.name, from, to });
    if (to > 0) next.push({ ...x, value: to });
  }
  return { list: next, moved };
};

/**
 * A token's conditions one round on (4e2a2): every one with rounds left loses one, and those that
 * reach none come off. Answers the list to store, the ids that ended, and whether anything changed.
 */
const tickRound = (list) => {
  const ended = [];
  let changed = false;
  const next = [];
  for (const c of list) {
    if (!Number.isInteger(c.left)) { next.push(c); continue; }
    changed = true;
    if (c.left <= 1) ended.push(c.id);
    else next.push({ ...c, left: c.left - 1 });
  }
  return { list: next, ended, changed };
};

/**
 * Who of a combat's combatants are tokens, from the tracker's ids (`npc:<location id>`,
 * `player:<username>`): the NPC tokens by id, and the players by name, since a player's
 * conditions follow them onto every token of theirs. Each once, however often listed.
 */
const combatTokens = (combatants) => {
  const npcs = new Set();
  const players = new Set();
  for (const c of Array.isArray(combatants) ? combatants : []) {
    const m = /^(npc|player):(.+)$/.exec(c && typeof c.id === 'string' ? c.id : '');
    if (!m) continue;
    if (m[1] === 'npc' && /^\d+$/.test(m[2])) npcs.add(Number(m[2]));
    else if (m[1] === 'player') players.add(m[2]);
  }
  return { npcs: [...npcs], players: [...players] };
};

/** What everyone but the GM and a granted editor sees of a token's conditions: which, not for how long. */
const publicTokenConditions = (text) => JSON.stringify(parseTokenConditions(text).map(({ id, value }) => (value ? { id, value } : { id })));

/**
 * A new round for a combat (4e2a2): its tokens' conditions with rounds left each lose one, and those
 * that reach none come off. Player tokens are counted once per player, every token of theirs
 * written alike. cb(err, { tokens }) with how many tokens were written.
 */
const tickCombat = (db, combatants, cb = () => {}) => {
  const { npcs, players } = combatTokens(combatants);
  const shapes = `'enemy_rhombus', 'friendly_rhombus'`;
  const reads = [
    ...npcs.map((id) => ({ sql: `SELECT conditions FROM locations WHERE id = ? AND shape IN (${shapes})`, arg: id,
      write: 'UPDATE locations SET conditions = ? WHERE id = ?' })),
    ...players.map((name) => ({ sql: `SELECT conditions FROM locations WHERE shape = 'rhombus' AND owner = ? LIMIT 1`, arg: name,
      write: `UPDATE locations SET conditions = ? WHERE shape = 'rhombus' AND owner = ?` })),
  ];
  let tokens = 0;
  let firstError = null;
  const step = (i) => {
    if (i >= reads.length) return cb(firstError, { tokens });
    const r = reads[i];
    db.get(r.sql, [r.arg], (err, row) => {
      if (err) { firstError = firstError || err; return step(i + 1); }
      if (!row) return step(i + 1);
      const ticked = tickRound(parseTokenConditions(row.conditions));
      if (!ticked.changed) return step(i + 1);
      db.run(r.write, [JSON.stringify(ticked.list), r.arg], function (err2) {
        if (err2) firstError = firstError || err2; else tokens += this.changes;
        step(i + 1);
      });
    });
  };
  step(0);
};

module.exports = { withPutOn, entryFor, putOnAgain, atMost, numberWords, lowerNumbers, onTokenWhole, LIMITS, parseTokenConditions, checkTokenConditions, publicTokenConditions, tickRound, combatTokens, tickCombat };
