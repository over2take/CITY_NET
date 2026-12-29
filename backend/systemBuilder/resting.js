// What one rest does to one character (4f2a; approved mockup docs/mockups/builder-rests.html,
// 2026-10-09): the rests it counts as first, deepest first and each once, then its own refills in
// order; then the conditions that wear off at any of them. Pure: the route reads the character,
// calls this, and writes what it hands back.
//
// Health comes back through the system's own health model: "up by" is the model's HEAL
// (health.js), and "to full" clears it the model's way (the pool to its max, a second track to
// none, marks and harm cleared). Sheet numbers are held between 0 and their maximum. Amounts are
// worked out from the character's own numbers as they stand when the refill is reached, so a
// refill can read what an earlier one in the same rest changed.
//
// With no `rng` it is a preview: dice are not rolled, and a value they decide is reported as
// pending ("9 + 1d8 + @con_mod") until a later refill settles it.

const { restsOf, reachOf, amountNames, SECTION } = require('./rests');
const { usesOf, USES_KEY, effectiveData, poolsOf: castingPoolsOf } = require('./choices');
const { leftAfter, comesBack } = require('./usesBack');
const { POOLS_KEY, storedOf, refilledAt: poolsRefilledAt } = require('./castingPools');
const { conditionsOf } = require('./conditions');
const { lowerNumbers } = require('../tokens/conditions');
const { applyHealthAction } = require('./health');
const { effectiveSheet, fieldsOf } = require('./sheet');
const { ownWords } = require('./terms');
const { rollAmount } = require('./tierRolls');
const { givenBack, restingOf, RECOVERY_KEY, ALL_POOL } = require('./recovery');
const { improveAt, MARKS_KEY } = require('./improveByUse');
const { refillCounts } = require('./gearCounts');
const { luckRuleOf, luckOf, refilledAt, LUCK_KEY } = require('./luck');
const { CHANGE, GAUGES_KEY, givenAt, gaugeNow, startOf, withGauge, changeLine, namesFor } = require('./gauges');

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v.filter(isPlainObject) : []);

/** The rests `id` runs, in order: each it counts as (theirs first), then itself; each once. */
const restOrder = (rests, id) => {
  const byId = new Map(rests.map((r) => [r.id, r]));
  const order = [];
  // Marked seen before its own are visited, so a loop (refused on publish) can't come back round.
  const seen = new Set();
  const visit = (at) => {
    if (seen.has(at) || !byId.has(at)) return;
    seen.add(at);
    for (const c of byId.get(at).counts_as) visit(c);
    order.push(at);
  };
  visit(id);
  return order;
};

/** Health back to full, the model's way: the token's numbers and the sheet's. */
const fullHealth = (health, token, sheet) => {
  const t = { ...token, current: num(token.max) };
  const patch = {};
  switch (health.model) {
    case 'tracks': {
      const second = list(health.tracks)[1];
      if (second) patch[second.id] = 0;
      break;
    }
    case 'typed':
      for (const type of list(health.types)) patch[type.id] = 0;
      break;
    case 'harm': {
      const slots = list(health.levels).flatMap((l) => Array.from({ length: Math.max(1, Math.floor(num(l.slots))) }, (_, i) => `${l.id}_${i + 1}`));
      for (const id of slots) if (sheet[id] !== undefined && String(sheet[id]).trim() !== '') patch[id] = '';
      t.current = slots.length;
      t.max = slots.length;
      break;
    }
    case 'wounds':
      // No maximum on the token: the system's wound count, as its DAMAGE and HEAL read it.
      if (num(token.max) <= 0) { t.current = Math.max(0, Math.floor(num(health.count))); t.max = t.current; }
      break;
    default:
  }
  return { token: t, patch };
};

/**
 * One rest for one character.
 *
 *   definition  the running custom system's
 *   restId      one of its rests that is on
 *   sheet       the character's sheet data, with its formulas worked out ({} when it has none)
 *   token       { current, max, temp } of its token, or null when it has none on the map
 *   conditions  its token's conditions, [{ id, left? }]
 *   rng         rolls dice (0 to below 1); none for a preview
 *
 * Returns { ok: true, sheetPatch, token, conditions, gone, changes, rolls } or { ok: false, error }.
 * `token` is the new one, or null when there is no token. `changes` lists each value that moved,
 * once, as { what, label, from, to } with `pending` (the dice still to roll) in a preview.
 * `rolls` lists every amount worked out, with its dice.
 */
const restOn = ({ definition, restId, sheet = {}, token = null, conditions = [], rng = null }) => {
  const rests = restsOf(definition);
  if (!rests.some((r) => r.id === restId)) return { ok: false, error: 'Not one of this system\'s rests' };
  const order = restOrder(rests, restId);
  const reach = reachOf(definition);
  const names = amountNames(reach.names);
  const fields = new Map(fieldsOf(effectiveSheet(definition)).filter((f) => f && typeof f.id === 'string').map((f) => [f.id, f]));
  const hpWord = ownWords(definition).hp;
  const healthLabel = (reach.health && reach.health.label) || (hpWord && hpWord.short) || 'HP';

  const data = { ...sheet };
  let t = token ? { current: num(token.current), max: num(token.max), temp: num(token.temp) } : null;
  const patch = {};
  const changes = new Map();
  const pending = new Map(); // what -> the dice still to roll, in a preview
  const rolls = [];

  /**
   * The numbers an amount may read: the sheet as rolls read it (stats with their features'
   * modifiers, and the levels), with fields linked to the token read from it.
   */
  const values = () => {
    const v = effectiveData(definition, data);
    for (const [id, f] of fields) {
      if (f.source === 'token_hp' && t) v[id] = t.current;
      if (f.source === 'token_hp_max' && t) v[id] = t.max;
    }
    return v;
  };
  const note = (what, label, from, to) => {
    const before = changes.has(what) ? changes.get(what).from : from;
    changes.set(what, { what, label, from: before, to });
  };
  const setField = (id, value) => { data[id] = value; patch[id] = value; };
  /** An amount worked out, or null in a preview when dice decide it. */
  const amountOf = (text, may = names) => {
    let rolled = false;
    const r = rollAmount(text, values(), may, rng || (() => { rolled = true; return 0; }));
    if (!rng && rolled) return null;
    if ('error' in r || 'blank' in r) return 0;
    rolls.push({ amount: String(text), value: r.value, dice: r.dice });
    return r.value;
  };
  /** In a preview, a value already waiting on dice: an amount up or down joins what is waiting. */
  const waitsOn = (key, amount, label, from) => {
    if (!pending.has(key)) return false;
    pending.get(key).push(String(amount));
    note(key, label, from, null);
    return true;
  };

  const refillField = (id, how, amount) => {
    const f = fields.get(id);
    const maxId = reach.numbers.get(id);
    const max = maxId ? num(data[maxId]) : Infinity;
    const label = (f && f.label) || id;
    const from = num(data[id]);
    if (how === 'max') { pending.delete(id); setField(id, Math.max(0, max)); note(id, label, from, data[id]); return; }
    if (how === 'by' && waitsOn(id, amount, label, from)) return;
    const value = amountOf(amount);
    if (value === null) {
      pending.set(id, [String(amount)]);
      note(id, label, from, null);
      return;
    }
    pending.delete(id);
    const next = Math.max(0, Math.min(max, how === 'to' ? value : from + value));
    setField(id, next);
    note(id, label, from, next);
  };

  const refillHealth = (how, amount, track) => {
    const health = reach.health;
    if (!t || !health || health.model === 'none') return;
    const second = health.model === 'tracks' ? list(health.tracks)[1] : null;
    const before = { current: t.current, second: second ? num(data[second.id]) : 0 };
    const key = track && second && track === second.id ? `health:${track}` : 'health';
    if (how === 'full') {
      const full = fullHealth(health, t, data);
      t = full.token;
      for (const [id, v] of Object.entries(full.patch)) setField(id, v);
      pending.delete('health');
      if (second) pending.delete(`health:${second.id}`);
    } else {
      const label = key === 'health' ? healthLabel : second.label;
      const from = key === 'health' ? before.current : before.second;
      if (waitsOn(key, amount, label, from)) return;
      const value = amountOf(amount);
      if (value === null) { pending.set(key, [String(amount)]); note(key, label, from, null); return; }
      // An amount of 0 or less heals nothing: the model refuses it.
      const healed = applyHealthAction(health, t, data, { kind: 'heal', amount: value, ...(track ? { track } : {}) });
      if (!healed.ok) return;
      t = { ...t, current: num(healed.token.current), max: num(healed.token.max) };
      for (const [id, v] of Object.entries(healed.sheetPatch)) setField(id, v);
    }
    // Noted whenever it moved or was noted before: dice waiting on it may just have been settled.
    if (t.current !== before.current || changes.has('health')) note('health', healthLabel, before.current, pending.has('health') ? null : t.current);
    if (second && (num(data[second.id]) !== before.second || changes.has(`health:${second.id}`))) {
      note(`health:${second.id}`, second.label, before.second, pending.has(`health:${second.id}`) ? null : num(data[second.id]));
    }
  };

  for (const id of order) {
    for (const r of rests.find((x) => x.id === id).refills) {
      if (r.what === 'health') refillHealth(r.how, r.amount, r.track);
      else if (typeof r.what === 'string' && r.what.startsWith(SECTION)) {
        for (const f of reach.sections.get(r.what.slice(SECTION.length)) || []) refillField(f, 'max');
      } else if (reach.numbers.has(r.what)) refillField(r.what, r.how, r.amount);
    }
  }

  const ends = new Set(order);
  const ups = new Set(givenAt(definition, ends).filter(({ gauge }) => gauge.up).map(({ gauge }) => `${CHANGE}${gauge.id}`));
  // A feature's uses refilled by this rest, or one it counts as (7a3a): none spent again, or only as many back as it GIVES BACK.
  const refilled = usesOf(definition, data).filter((u) => u.spent > 0 && comesBack(u, ends));
  if (refilled.length) {
    const spent = { ...(isPlainObject(data[USES_KEY]) ? data[USES_KEY] : {}) };
    for (const u of refilled) {
      const what = `uses:${u.feature.id}`;
      const { back } = comesBack(u, ends);
      const left = leftAfter(u, back, amountOf);
      if (left === null) pending.set(what, [back]);
      else spent[u.feature.id] = u.max - left;
      note(what, `${u.feature.label || u.feature.id} uses`, u.max - u.spent, left);
    }
    setField(USES_KEY, spent);
  }
  // A casting pool this rest refills, or one it counts as (9d1b): ALL, HALF or BY its amount, each level of one BY SPELL LEVEL.
  const pools = poolsRefilledAt(castingPoolsOf(definition, data), storedOf(data), ends, amountOf);
  for (const c of pools.changes) {
    if (c.to === null) pending.set(c.what, c.pending);
    note(c.what, c.label, c.from, c.to);
  }
  if (pools.changes.length) setField(POOLS_KEY, pools.stored);
  // A gear line's COUNT whose column this rest refills, or one it counts as (8a4a): full again ("Pistol AMMO 2 → 6").
  const counts = refillCounts(definition, data, ends);
  if (counts.inventory !== null) {
    for (const c of counts.refilled) note(`count:${c.index}:${c.column}`, `${c.line} ${c.label}`, c.from, c.to);
    setField('inventory', counts.inventory);
  }
  // Recovery dice it gives back, or one it counts as gives back (R2a): each pool as left after.
  const back = givenBack(definition, data, ends);
  if (back) {
    const name = restingOf(definition).recovery.name;
    for (const c of back.changes) note(`recovery:${c.pool.id}`, `${name}${c.pool.id === ALL_POOL ? '' : ` ${c.pool.label}`} d${c.pool.die}`, c.from, c.to);
    setField(RECOVERY_KEY, back.spent);
  }
  // IMPROVE BY USE (7f3a1): at its rest, each marked stat rolls to improve, and the marks clear; a preview says each waits.
  const improved = improveAt(definition, data, ends, rng);
  if (improved) {
    for (const c of improved.changes) {
      const key = `improve:${c.what}`;
      if (c.to === null) pending.set(key, c.pending);
      note(key, c.label, c.from, c.to);
    }
    for (const [id, value] of Object.entries(improved.patch)) if (id !== MARKS_KEY) setField(id, value);
    if (improved.patch[MARKS_KEY]) setField(MARKS_KEY, improved.patch[MARKS_KEY]);
    rolls.push(...improved.rolls);
  }
  // LUCK (8c5a): back to the most at a rest REFILLED BY names, by letting go of what was kept.
  const luckRule = luckRuleOf(definition);
  if (refilledAt(luckRule, ends)) {
    const now = luckOf(definition, luckRule, data);
    if (now.current < now.most) { note('luck', luckRule.name, now.current, now.most); setField(LUCK_KEY, null); }
  }
  // Stress, sanity and the like (2026-12-23): given back by the rest and any it counts as, each once; their player's and the GM's to
  // know, so left out of the line everyone reads (restLine) and said by gaugeLines.
  for (const { gauge, by } of givenAt(definition, ends)) {
    const key = `${CHANGE}${gauge.id}`;
    const { current: from, most } = gaugeNow(definition, gauge, data);
    const start = startOf(gauge, most);
    if (from === start) continue;
    if (by !== undefined && waitsOn(key, by, gauge.name, from)) continue;
    const at = rolls.length;
    const value = by === undefined ? most : amountOf(by, namesFor(definition));
    for (const r of rolls.slice(at)) r.gauge = gauge.id;
    if (value === null) { pending.set(key, [String(by)]); note(key, gauge.name, from, null); continue; }
    pending.delete(key);
    const back = Math.max(0, value);
    const to = gauge.up ? Math.max(0, from - back) : Math.min(most, from + back);
    setField(GAUGES_KEY, withGauge(data, gauge, to, most)[GAUGES_KEY] || {});
    setField(gauge.id, to);
    note(key, gauge.name, from, to);
  }
  const offered = conditionsOf(definition);
  const wearsOff = new Set(offered.filter((c) => c.ends === 'rest' && c.at.some((a) => ends.has(a))).map((c) => c.id));
  // A number LOWERED BY this rest, or one it counts as (8d1b2), once: "Exhaustion 3 → 2", and off at 0 as one that wore off.
  const lowered = lowerNumbers(list(conditions).filter((c) => !wearsOff.has(c.id)), offered, (n) => (n.rest && n.rest.at.some((a) => ends.has(a)) ? n.rest.by : 0));
  for (const m of lowered.moved) if (m.to > 0) note(`condition:${m.id}`, m.name, m.from, m.to);
  const kept = lowered.list;
  const gone = [...list(conditions).filter((c) => wearsOff.has(c.id)).map((c) => c.id), ...lowered.moved.filter((m) => m.to === 0).map((m) => m.id)];

  return {
    ok: true,
    sheetPatch: patch,
    token: t,
    conditions: kept,
    gone,
    changes: [...changes.values()]
      .filter((c) => c.to === null || c.to !== c.from)
      // One that builds up goes down by what a rest gives back: "6 − 1d6".
      .map((c) => (c.to === null ? { ...c, pending: pending.get(c.what) || [], ...(ups.has(c.what) ? { less: true } : {}) } : c)),
    rolls,
  };
};

/** Whether a rest's change is only its player's and the GM's to know: stress, sanity and the like. */
const ownChange = (c) => typeof c.what === 'string' && c.what.startsWith(CHANGE);

/**
 * A rest as one line of the dice log, for everyone: "LONG REST · Vex: HP 9 → 16, Fatigue 3 → 2;
 * Poisoned wore off; rolled 1d8 + @con_mod = 7 (1d8: 5)". `result` is restOn's.
 */
const restLine = (definition, restName, who, result) => {
  const names = new Map(conditionsOf(definition).map((c) => [c.id, c.name]));
  const parts = [];
  const everyones = result.changes.filter((c) => !ownChange(c));
  const moved = everyones.map((c) => `${c.label} ${c.from} → ${c.to === null ? `${c.from} + ${(c.pending || []).join(' + ')}` : c.to}`);
  if (moved.length) parts.push(moved.join(', '));
  if (result.gone.length) parts.push(`${result.gone.map((id) => names.get(id) || id).join(', ')} wore off`);
  const rolled = result.rolls.filter((r) => r.dice.length && !r.gauge)
    .map((r) => `${r.amount} = ${r.value} (${r.dice.map((d) => `${d.count}d${d.sides}: ${d.rolls.join('+') || '-'}`).join(', ')})`);
  if (rolled.length) parts.push(`rolled ${rolled.join(', ')}`);
  return `${String(restName).toUpperCase()} · ${who}: ${parts.join('; ') || (everyones.length < result.changes.length ? 'rested' : 'nothing changed')}`;
};

/** What a rest gave back of stress, sanity and the like, a line each for their player and the GM: "Vesna: STRESS 5 → 1 (LONG REST, 1d6 = 4)". */
const gaugeLines = (restName, who, result) => result.changes.filter(ownChange).map((c) => {
  const dice = result.rolls.filter((r) => r.gauge === c.what.slice(CHANGE.length) && r.dice.length).map((r) => `${r.amount} = ${r.value}`);
  return changeLine(who, { name: c.label, from: c.from, to: c.to, how: [String(restName).toUpperCase(), ...dice].join(', ') });
});

/**
 * Every die a rest rolled, by its sides, as the dice tray keeps a roll ({ 8: [5], 4: [3, 1] }),
 * and their total: what the log's roll shows. Not those of what is only their player's and the GM's to know.
 */
const restDice = (result) => {
  const results = {};
  let total = 0;
  for (const r of result.rolls.filter((x) => !x.gauge)) {
    for (const d of r.dice) {
      results[d.sides] = [...(results[d.sides] || []), ...d.rolls];
      total += d.rolls.reduce((a, b) => a + b, 0);
    }
  }
  return { results, total };
};

module.exports = { fullHealth, restOn, restOrder, restLine, gaugeLines, restDice };
