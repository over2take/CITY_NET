// What a roll moves once it is made (2026-12-29; approved mockup docs/mockups/rolls-that-change-things.html, part 4, all A): stress up on a
// failure, a stat down on a critical, by a number or by dice.
//
//   after: [
//     { when: 'failure', way: 'adds', amount: '1', to: 'hunger' },          // one of stress, sanity and the like, or a stat of the character's
//     { when: 'band', band: 'Miss', way: 'takes', amount: '1d3', to: 'resolve' },
//   ]
//
// `when` is what the roll came to: a failure or a success (with a target), a critical one of either, any roll, or one of its own bands. It
// moves at once, on the sheet it was rolled from, and its line says so. A number like stress never goes past its ends, and its points do what
// they are set to (sheets/gaugePoints.js); a stat never past its highest, nor under 0. On a roll taken again only the one that stands counts:
// what the first moved is given back. Hit points are never one: damage and healing are theirs.
//
// Pure: the sheet is handed in, and the sheet to store comes back.

const WHENS = ['failure', 'success', 'critical_failure', 'critical_success', 'any', 'band'];
const WAYS = ['adds', 'takes'];
const LIMITS = { rows: 10, amount: 40 };
const KEYS = new Set(['when', 'band', 'way', 'amount', 'to']);

// Loaded where they are used: these load the rolls' own checks.
const gauges = () => require('./gauges');
const { rankedStatsOf, statsOf } = require('./ranks');

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v.filter(isPlainObject) : []);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** What a roll of this game may move, by id: { name, gauge } or { name, stat }. A stat worked out from its rank is its rank's to say. */
const movable = (definition) => {
  const ranked = new Set(rankedStatsOf(definition).map(({ stat }) => stat.id));
  return new Map([
    ...statsOf(definition).filter((s) => typeof s.id === 'string' && !ranked.has(s.id)).map((stat) => [stat.id, { name: String(stat.label || stat.id).toUpperCase(), stat }]),
    ...gauges().gaugesOf(definition).map((gauge) => [gauge.id, { name: gauge.name, gauge }]),
  ]);
};

/** Problems with a roll's `after`, by `bad(at, message)`. */
const checkAfter = (definition, roll, bad) => {
  if (roll.after === undefined) return;
  if (!Array.isArray(roll.after)) { bad('after', 'A list of what it moves'); return; }
  if (roll.after.length > LIMITS.rows) bad('after', `At most ${LIMITS.rows}`);
  // Stress and the like switched off keep what moves them.
  const known = movable(isPlainObject(definition.gauges) ? { ...definition, gauges: { ...definition.gauges, on: true } } : definition);
  const bands = new Set(list(roll.bands).map((b) => b.label));
  const names = gauges().namesFor(definition);
  roll.after.slice(0, LIMITS.rows).forEach((m, i) => {
    const at = `after ${i + 1}`;
    if (!isPlainObject(m)) { bad(at, 'Must say what it moves'); return; }
    for (const key of Object.keys(m)) if (!KEYS.has(key)) bad(`${at}, ${key}`, 'Not part of what a roll moves');
    if (!WHENS.includes(m.when)) bad(`${at}, when`, 'On a failure, a success, a critical one, any roll, or one of its results');
    else if (m.when === 'band' && !bands.has(m.band)) bad(`${at}, band`, 'Not one of this roll\'s results');
    else if (m.when !== 'band' && m.band !== undefined) bad(`${at}, band`, 'Only for one of its results');
    if (!WAYS.includes(m.way)) bad(`${at}, way`, 'adds or takes');
    if (!known.has(m.to)) bad(`${at}, to`, 'Pick a stat, or one of stress, sanity and the like');
    const { rollAmount } = require('./tierRolls');
    const read = typeof m.amount === 'string' && m.amount.trim() && m.amount.length <= LIMITS.amount ? rollAmount(m.amount, {}, names, () => 0) : null;
    if (!read || !('value' in read)) bad(`${at}, amount`, (read && read.error) || `How much: a number, or dice such as 1d6, at most ${LIMITS.amount} characters`);
  });
};

/** The rolls a game has, by the id a roll made says. */
const rollOf = (definition, id) => list(definition && definition.rolls).find((r) => r.id === id);

const FIRES = {
  failure: (r) => r.success === false,
  success: (r) => r.success === true,
  critical_failure: (r) => r.critical === 'failure',
  critical_success: (r) => r.critical === 'success',
  any: () => true,
};
/** What the roll `id` moves, having come to `result`; `npc`, on an NPC's sheet, which has only the numbers NPCS HAVE TOO. */
const movesOf = (definition, id, result, { npc = false } = {}) => {
  const rows = list((rollOf(definition, id) || {}).after);
  if (!rows.length || !result) return [];
  const known = movable(definition);
  return rows.filter((m) => {
    const what = known.get(m.to);
    if (!what || (npc && what.gauge && !what.gauge.npcs)) return false;
    return m.when === 'band' ? !!result.band && result.band === m.band : FIRES[m.when]?.(result) === true;
  });
};

const nowOf = (definition, what, id, data) => (what.gauge ? gauges().gaugeNow(definition, what.gauge, data).current : num(data[id]));
/** One number at `to` on the sheet, held between its ends: { data, at }. */
const put = (definition, what, id, data, to) => {
  if (what.gauge) {
    const { most } = gauges().gaugeNow(definition, what.gauge, data);
    const at = Math.max(0, Math.min(most, to));
    return { data: gauges().withGauge(data, what.gauge, at, most), at };
  }
  // One already past an end isn't pulled back to it.
  const now = num(data[id]);
  const at = Math.max(Math.min(0, now), Number.isFinite(what.stat.max) ? Math.min(to, Math.max(what.stat.max, now)) : to);
  return { data: { ...data, [id]: at }, at };
};

/**
 * What the roll `id` moves on a sheet, having come to `result`: { data, moved, words }. `moved`, what to give back if it is taken again,
 * [{ id, by }]; `words` for its line, "HUNGER 1 → 2 (1d3 = 1)", one for each number, from where it was before. `back` is what the one before
 * it moved, given back first.
 */
const moveAfter = (definition, data, id, result, { rng, npc = false, back = [] } = {}) => {
  const known = movable(definition);
  const was = new Map();
  let now = data;
  const step = (to, by, how = '') => {
    const what = known.get(to);
    const from = nowOf(definition, what, to, now);
    const seen = was.get(to) || { from, how: [] };
    if (how) seen.how.push(how);
    was.set(to, seen);
    const done = put(definition, what, to, now, from + by);
    now = done.data;
    return done.at - from;
  };
  for (const m of [...back].reverse()) if (known.has(m.id)) step(m.id, -m.by);
  const { rollAmount } = require('./tierRolls');
  const moved = [];
  for (const m of movesOf(definition, id, result, { npc })) {
    const read = rollAmount(m.amount, require('./choices').effectiveData(definition, now), gauges().namesFor(definition), rng);
    if (!('value' in read)) continue;
    const by = Math.max(0, Math.round(read.value));
    moved.push({ id: m.to, by: step(m.to, m.way === 'adds' ? by : -by, read.dice.length ? `${m.amount.trim()} = ${read.value}` : '') });
  }
  const words = [...was].map(([to, { from, how }]) => {
    const at = nowOf(definition, known.get(to), to, now);
    return `${known.get(to).name} ${at === from ? `stays ${at}` : `${from} → ${at}`}${how.length ? ` (${how.join(', ')})` : ''}`;
  });
  return { data: now, moved, words };
};

/** Whether anything is to be done to a sheet for a roll. */
const movesAnything = (definition, id, result, { npc = false, back = [] } = {}) => back.length > 0 || movesOf(definition, id, result, { npc }).length > 0;

module.exports = { WHENS, WAYS, LIMITS, movable, checkAfter, movesOf, moveAfter, movesAnything };
