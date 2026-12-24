// Stress, sanity, humanity, corruption (approved mockup docs/mockups/stress.html, 2026-12-23, every recommended answer): up to three
// numbers a game gives each character that build up from 0 or wear down from their most, with what happens at the points the GM sets.
//
//   gauges: {
//     on: false,                                  // switched off, the rest kept; unsaid, on
//     list: [{
//       id: 'sanity',                             // what formulas and rolls read: @sanity
//       name: 'SANITY',                           // CALLED
//       way: 'down',                              // DOWN FROM THE MOST; unsaid ('up'), UP FROM 0
//       most: '@willpower * 5',                   // THE MOST: a number or a formula of the character's own
//       points: [{
//         when: 'changes',                        // CHANGES BY this or more, for the worse, at once; unsaid ('reaches'), REACHES it
//         at: 5,
//         put: 'reeling',                         // PUT ON this condition
//         say: 'The GM says what you do next.',   // SAY this, to the player and the GM
//         off: true,                              // COMES OFF WHEN IT GOES BACK (one it REACHES)
//         again: true,                            // THEN START OVER, at 0 or the most
//       }],
//       rests: [{ rest: 'long_rest', by: '1d6' }],  // A REST GIVES BACK this much; unsaid, all of it
//       npcs: true,                               // NPCS HAVE IT TOO; unsaid, players' characters alone
//     }],
//   }
//
// What a character has is kept on their sheet by id (GAUGES_KEY), nothing kept while it is where it starts, so one at its most follows
// the most as it moves. The number itself is written beside the formulas' (runtime.js recompute), under its id, for them to read: so
// THE MOST may read any formula but one worked out from one of these, which would go round.
//
// What a point does is worked out from the sheet before a write and after it (crossed), so it comes however the number moved: − and +
// on the sheet, a rest, or chrome installed that takes the most down. CHANGES BY is only for − and +: a most lowered is no fright.
//
// Pure. choices.js, which knows the system's names, loads this, so it is loaded where it is used.

const { parse, references } = require('./expression');
const { rollAmount } = require('./tierRolls');
const { putOnAgain, atMost } = require('../tokens/conditions');

const choices = () => require('./choices');

/** Where a character's numbers are kept on their sheet, by id; none kept is where it starts. */
const GAUGES_KEY = '_gauges';
/** What a change of one is called among a rest's changes: never in the line everyone reads (resting.js). */
const CHANGE = 'gauge:';
const LIMITS = { gauges: 3, points: 8, rests: 8, name: 30, text: 200, say: 200, most: 999, amount: 40 };
const WAYS = ['up', 'down'];
const WHENS = ['reaches', 'changes'];
const ID = /^[a-z][a-z0-9_]{0,63}$/;
const NAME = /^[A-Za-z][A-Za-z0-9 '-]*$/;
const KEYS = new Set(['on', 'list']);
const GAUGE_KEYS = new Set(['id', 'name', 'way', 'most', 'points', 'rests', 'npcs']);
const POINT_KEYS = new Set(['when', 'at', 'put', 'say', 'off', 'again']);
const REST_KEYS = new Set(['rest', 'by']);

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v.filter(isPlainObject) : []);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const namesFor = (definition) => {
  const names = choices().namesOf(definition);
  return { known: (n) => names.has(n), refused: (n) => `@${n} isn't one of this system's names` };
};

/** The game's, whole, while they are on; none while off or not written. */
const gaugesOf = (definition) => {
  const g = isPlainObject(definition) ? definition.gauges : undefined;
  if (!isPlainObject(g) || g.on === false) return [];
  return list(g.list).filter((x) => typeof x.id === 'string' && ID.test(x.id)).slice(0, LIMITS.gauges).map((x) => ({
    id: x.id,
    name: typeof x.name === 'string' && x.name.trim() ? x.name.trim().toUpperCase() : x.id.toUpperCase(),
    up: x.way !== 'down',
    most: x.most === undefined ? '' : String(x.most),
    npcs: x.npcs === true,
    points: list(x.points).slice(0, LIMITS.points).filter((p) => Number.isInteger(p.at)),
    rests: list(x.rests).slice(0, LIMITS.rests).filter((r) => typeof r.rest === 'string'),
  }));
};

/** Every formula's own text, by id, for what THE MOST is worked out from. */
const formulaTexts = (definition) => new Map(list(definition.derived).filter((d) => typeof d.id === 'string')
  .map((d) => [d.id, [d.formula, d.when, d.then, d.else].filter((t) => typeof t === 'string')]));

/** The first of `ids` that `text` is worked out from, however many formulas away; null where there is none. */
const readsOne = (definition, text, ids) => {
  const isTable = (name) => isPlainObject(definition.lookups) && own(definition.lookups, name);
  const texts = formulaTexts(definition);
  const seen = new Set();
  const waiting = [text];
  while (waiting.length) {
    let fields;
    // One that can't be read is said where it is written.
    try { fields = references(parse(waiting.pop(), isTable)).fields; } catch { continue; }
    for (const f of fields) {
      if (ids.has(f)) return f;
      if (!seen.has(f)) { seen.add(f); waiting.push(...(texts.get(f) || [])); }
    }
  }
  return null;
};

/** Problems with a definition's `gauges`, pushed onto `problems`. `taken` are the ids its stats, formulas and health have, with why. */
const checkGauges = (definition, problems, { taken = new Map(), conditions = new Set(), rests = new Set() } = {}) => {
  const g = definition.gauges;
  if (g === undefined) return;
  const bad = (part, message) => problems.push({ where: `gauges${part ? `, ${part}` : ''}`, message });
  if (!isPlainObject(g)) { bad('', 'Must say the numbers a character has, like stress or sanity'); return; }
  for (const key of Object.keys(g)) if (!KEYS.has(key)) bad(key, 'Not part of stress, sanity and the like');
  if (g.on !== undefined && typeof g.on !== 'boolean') bad('on', 'On or off');
  if (!Array.isArray(g.list)) { bad('list', 'Must be a list'); return; }
  if (g.list.length > LIMITS.gauges) bad('list', `At most ${LIMITS.gauges}`);
  const names = namesFor(definition);
  const ids = new Set(list(g.list).map((x) => x.id).filter((x) => typeof x === 'string'));
  const had = new Set();
  const called = new Set();
  g.list.slice(0, LIMITS.gauges).forEach((x, i) => {
    const where = isPlainObject(x) && typeof x.id === 'string' ? x.id : `${i + 1}`;
    if (!isPlainObject(x)) { bad(where, 'Must be one, like stress or sanity'); return; }
    for (const key of Object.keys(x)) if (!GAUGE_KEYS.has(key)) bad(`${where}, ${key}`, 'Not part of one');
    if (typeof x.id !== 'string' || !ID.test(x.id)) bad(where, 'Ids use lowercase letters, digits and _, starting with a letter');
    else if (had.has(x.id)) bad(where, 'Another has this id already');
    else if (taken.has(x.id)) bad(where, taken.get(x.id));
    else had.add(x.id);
    const name = typeof x.name === 'string' ? x.name.trim() : '';
    if (!name) bad(`${where}, name`, 'Needs a name, as STRESS');
    else if (name.length > LIMITS.name) bad(`${where}, name`, `Longer than ${LIMITS.name} characters`);
    else if (!NAME.test(name)) bad(`${where}, name`, 'Letters, digits, spaces, a hyphen or an apostrophe, starting with a letter');
    else if (called.has(name.toLowerCase())) bad(`${where}, name`, 'Another is called that already');
    else called.add(name.toLowerCase());
    if (x.way !== undefined && !WAYS.includes(x.way)) bad(`${where}, way`, 'up or down');
    if (x.npcs !== undefined && typeof x.npcs !== 'boolean') bad(`${where}, npcs`, 'On or off');
    const most = typeof x.most === 'number' || (typeof x.most === 'string' && x.most.length <= LIMITS.text)
      ? rollAmount(x.most, {}, names, () => 0) : { error: 'Needs a number or a formula' };
    const round = 'error' in most ? null : readsOne(definition, String(x.most), ids);
    if ('error' in most) bad(`${where}, most`, most.error);
    else if ('blank' in most) bad(`${where}, most`, 'Needs a number or a formula');
    else if (most.dice.length) bad(`${where}, most`, 'A number or a formula, not dice');
    else if (round) bad(`${where}, most`, `Can't be worked out from @${round}, which needs a most itself`);
    checkPoints(x, where, bad, conditions);
    checkGiven(x, where, bad, rests, names);
  });
};

/** AT THESE POINTS. */
const checkPoints = (x, where, bad, conditions) => {
  if (x.points === undefined) return;
  if (!Array.isArray(x.points)) { bad(`${where}, points`, 'Must be a list of points'); return; }
  if (x.points.length > LIMITS.points) bad(`${where}, points`, `At most ${LIMITS.points}`);
  x.points.slice(0, LIMITS.points).forEach((p, n) => {
    const at = `${where}, point ${n + 1}`;
    if (!isPlainObject(p)) { bad(at, 'Must be a point'); return; }
    for (const key of Object.keys(p)) if (!POINT_KEYS.has(key)) bad(`${at}, ${key}`, 'Not part of a point');
    if (p.when !== undefined && !WHENS.includes(p.when)) bad(`${at}, when`, 'reaches or changes');
    const least = p.when === 'changes' || x.way !== 'down' ? 1 : 0;
    if (!Number.isInteger(p.at) || p.at < least || p.at > LIMITS.most) bad(`${at}, at`, `A whole number from ${least} to ${LIMITS.most}`);
    if (p.put !== undefined && !conditions.has(p.put)) bad(`${at}, put`, 'Not one of this system\'s conditions');
    if (p.say !== undefined && (typeof p.say !== 'string' || p.say.length > LIMITS.say)) bad(`${at}, say`, `Words, at most ${LIMITS.say} characters`);
    if (p.put === undefined && !(typeof p.say === 'string' && p.say.trim()) && p.again !== true) bad(at, 'Does nothing yet: pick a condition or write what to say');
    for (const key of ['off', 'again']) if (p[key] !== undefined && typeof p[key] !== 'boolean') bad(`${at}, ${key}`, 'On or off');
    if (p.off === true && p.when === 'changes') bad(`${at}, off`, 'Only a point it REACHES can take its condition off again');
    if (p.off === true && p.again === true) bad(`${at}, off`, 'Starting over would take it straight off again: untick one');
  });
};

/** A REST GIVES BACK. */
const checkGiven = (x, where, bad, rests, names) => {
  if (x.rests === undefined) return;
  if (!Array.isArray(x.rests)) { bad(`${where}, rests`, 'Must be a list of rests'); return; }
  if (x.rests.length > LIMITS.rests) bad(`${where}, rests`, `At most ${LIMITS.rests}`);
  const said = new Set();
  x.rests.slice(0, LIMITS.rests).forEach((r, n) => {
    const at = `${where}, rest ${n + 1}`;
    if (!isPlainObject(r)) { bad(at, 'Must say which rest'); return; }
    for (const key of Object.keys(r)) if (!REST_KEYS.has(key)) bad(`${at}, ${key}`, 'Not part of what a rest gives back');
    if (!rests.has(r.rest)) bad(at, 'Not one of this system\'s rests');
    else if (said.has(r.rest)) bad(at, 'That rest is said twice');
    else said.add(r.rest);
    if (r.by === undefined) return;
    const by = typeof r.by === 'number' || (typeof r.by === 'string' && r.by.length <= LIMITS.text)
      ? rollAmount(r.by, {}, names, () => 0) : { error: 'A number, a formula or dice' };
    if ('error' in by) bad(`${at}, by`, by.error);
  });
};

/** What a gauge starts at, given its most. */
const startOf = (gauge, most) => (gauge.up ? 0 : most);

/** A character's number: { current, most }, held between 0 and the most, worked out on their sheet. */
const gaugeNow = (definition, gauge, data, values = choices().effectiveData(definition, data || {})) => {
  const read = rollAmount(gauge.most, values, namesFor(definition), () => 0);
  const most = 'value' in read ? Math.max(0, Math.min(LIMITS.most, read.value)) : 0;
  const kept = isPlainObject(data) && isPlainObject(data[GAUGES_KEY]) ? data[GAUGES_KEY][gauge.id] : undefined;
  return { current: Number.isInteger(kept) ? Math.max(0, Math.min(most, kept)) : startOf(gauge, most), most };
};

/** Every one of a character's, by id, as the sheet is told them; null where the game has none. */
const gaugesWorked = (definition, data) => {
  const gauges = gaugesOf(definition);
  if (!gauges.length) return null;
  const values = choices().effectiveData(definition, data || {});
  return Object.fromEntries(gauges.map((g) => [g.id, gaugeNow(definition, g, data, values)]));
};

/** Each one's number written on the sheet by its id, for formulas to read: { worked, moved }, the ids that changed; null without any. */
const gaugesOnto = (definition, data) => {
  const worked = gaugesWorked(definition, data);
  if (!worked) return null;
  const moved = Object.keys(worked).filter((id) => data[id] !== worked[id].current);
  for (const id of moved) data[id] = worked[id].current;
  return { worked, moved };
};

/** The sheet with one at `to`: kept only while it isn't where it starts. */
const withGauge = (data, gauge, to, most) => {
  const kept = { ...(isPlainObject(data[GAUGES_KEY]) ? data[GAUGES_KEY] : {}) };
  if (to === startOf(gauge, most)) delete kept[gauge.id]; else kept[gauge.id] = to;
  const next = { ...data, [GAUGES_KEY]: kept };
  if (!Object.keys(kept).length) delete next[GAUGES_KEY];
  return next;
};

/** The dice of an amount in words: "1d6 = 4"; nothing for a plain number. */
const diceSaid = (text, read) => (read.dice.length ? `${String(text).trim()} = ${read.value}` : '');

/**
 * − or + on the sheet: { gauge, way: 'more' | 'less', amount }, the amount a number, dice or a formula. { ok, data, gauged: { id, name,
 * from, to, how, dice, total } }, or { ok: false, error }.
 */
const changeGauge = (definition, data, action, rng) => {
  const gauge = gaugesOf(definition).find((g) => g.id === action.gauge);
  if (!gauge) return { ok: false, error: 'This game has no such number' };
  if (action.way !== 'more' && action.way !== 'less') return { ok: false, error: 'More or less of it' };
  const text = typeof action.amount === 'number' ? String(action.amount) : action.amount;
  if (typeof text !== 'string' || !text.trim() || text.length > LIMITS.amount) return { ok: false, error: 'How much: a number, or dice such as 1d6' };
  const read = rollAmount(text, choices().effectiveData(definition, data), namesFor(definition), rng);
  if (!('value' in read)) return { ok: false, error: read.error || 'How much: a number, or dice such as 1d6' };
  const { current, most } = gaugeNow(definition, gauge, data);
  const by = Math.max(0, read.value);
  const to = Math.max(0, Math.min(most, action.way === 'more' ? current + by : current - by));
  // A plain number that can move nothing is said; dice were rolled, and are heard whatever they moved.
  if (to === current && !read.dice.length) return { ok: false, error: by === 0 ? 'How much: a number, or dice such as 1d6' : `${gauge.name} is already ${current === 0 ? 'at 0' : 'at its most'}` };
  return { ok: true, data: withGauge(data, gauge, to, most), gauged: { id: gauge.id, name: gauge.name, from: current, to, how: diceSaid(text, read), dice: read.dice, total: read.value } };
};

/** A change in the log's words: "Vesna: STRESS 6 → 7 (1d6 = 1)". */
const changeLine = (who, { name, from, to, how }) => `${who}: ${name} ${from === to ? `stays ${from}` : `${from} → ${to}`}${how ? ` (${how})` : ''}`;

const reached = (gauge, point, n) => (gauge.up ? n >= point.at : n <= point.at);
const whenOf = (point) => (point.when === 'changes' ? 'changes' : 'reaches');

/**
 * What a sheet's points make of a write, `before` and `after` it, both worked out: [{ gauge, point, on }], `on` false where it went back
 * from one whose condition COMES OFF. `when` which kind of point: 'reaches', or 'changes' for what − and + did. A number the sheet
 * hadn't yet moved from nowhere, and does nothing.
 */
const crossed = (definition, before, after, when = 'reaches') => gaugesOf(definition).flatMap((gauge) => {
  const [from, to] = [before, after].map((d) => (isPlainObject(d) ? d[gauge.id] : undefined));
  if (!Number.isInteger(from) || !Number.isInteger(to) || from === to) return [];
  const worse = gauge.up ? to > from : to < from;
  return gauge.points.filter((p) => whenOf(p) === when).flatMap((point) => {
    if (when === 'changes') return worse && Math.abs(to - from) >= point.at ? [{ gauge, point, on: true }] : [];
    const [was, is] = [reached(gauge, point, from), reached(gauge, point, to)];
    if (is && !was) return [{ gauge, point, on: true }];
    return was && !is && point.off === true && point.put ? [{ gauge, point, on: false }] : [];
  });
});

/**
 * What was crossed, done to a token's conditions `had` (null, no token to hold any): { list, changed, lines, over }, the lines in the
 * log's words and the gauges that START OVER. `offered` are the conditions the game has on. One COMES OFF only while nothing else
 * reached still puts it on.
 */
const pointsDone = (definition, { who, had, offered, hits, after }) => {
  const byId = new Map(offered.map((c) => [c.id, c]));
  const held = new Set(gaugesOf(definition).flatMap((g) => g.points
    .filter((p) => whenOf(p) === 'reaches' && p.put && Number.isInteger(after[g.id]) && reached(g, p, after[g.id])).map((p) => p.put)));
  let now = had || [];
  const lines = [];
  const over = new Map();
  for (const { gauge, point, on } of hits) {
    const c = byId.get(point.put);
    if (!on) {
      if (!c || held.has(c.id) || !now.some((x) => x.id === c.id)) continue;
      now = now.filter((x) => x.id !== c.id);
      lines.push(`${c.name.toUpperCase()} comes off ${who}`);
      continue;
    }
    if (point.again === true) over.set(gauge.id, gauge);
    const words = typeof point.say === 'string' ? point.say.trim() : '';
    if (c && had) {
      const put = atMost(now, putOnAgain(now, c).list, offered);
      now = put.list;
      lines.push(`${who} is ${c.name.toUpperCase()}.${words ? ` ${words}` : ''}`);
      for (const r of put.reached) lines.push(`${who}: ${r.name.toUpperCase()} at its most: ${r.put ? `${r.put.toUpperCase()} on` : r.words}`);
    } else if (c) lines.push(`${who} is ${c.name.toUpperCase()}, with no token to put it on.${words ? ` ${words}` : ''}`);
    else if (words) lines.push(`${who}: ${words}`);
  }
  return { list: now, changed: !!had && JSON.stringify(now) !== JSON.stringify(had), lines, over: [...over.values()] };
};

/** The sheet with each of `gauges` where it starts again. */
const startedOver = (data, gauges) => gauges.reduce((d, g) => withGauge(d, g, 0, 0), data);
/** "Vesna: STRESS starts over at 0". */
const overLine = (who, gauge, data) => `${who}: ${gauge.name} starts over at ${data[gauge.id]}`;

/**
 * What the rests in `ends` give back, as restOn asks it: [{ gauge, by }], `by` undefined for all of it. A rest and one it counts as each
 * give their own, as its refills do.
 */
const givenAt = (definition, ends) => gaugesOf(definition).flatMap((gauge) => gauge.rests.filter((r) => ends.has(r.rest))
  .map((r) => ({ gauge, by: r.by === undefined || String(r.by).trim() === '' ? undefined : r.by })));

/** The rule as a sheet draws it: each one's name, way, whether NPCs have it, and the points to mark. What they do stays the server's. */
const gaugesShown = (definition) => {
  const shown = gaugesOf(definition).map(({ id, name, up, npcs, points }) => ({
    id, name, up, npcs, marks: [...new Set(points.filter((p) => whenOf(p) === 'reaches').map((p) => p.at))].sort((a, b) => a - b),
  }));
  return shown.length ? shown : null;
};

module.exports = {
  GAUGES_KEY, CHANGE, LIMITS, WAYS, WHENS, namesFor, gaugesOf, checkGauges, gaugeNow, gaugesWorked, gaugesOnto, withGauge, startOf, changeGauge, changeLine,
  crossed, pointsDone, startedOver, overLine, givenAt, gaugesShown,
};
