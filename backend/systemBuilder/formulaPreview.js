// One formula as the builder's formula box shows it (formula box 1; approved mockup
// docs/mockups/formula-box.html, 2026-10-29): read by the game's own parser, its mistake said
// before PUBLISH, or worked out for the sample character, with each name it reads and that name's
// value, so the box can say it in words (+2 for each level · sample Level 3: +6).
//
// Stricter than publishing, which only asks that a formula reads: a name the system hasn't got
// (@lvl) quietly counts as 0 at the table, so here it is a mistake, with the nearest real name. A
// modifier's amount reads the sheet as typed and the levels, never a formula (choices.js), so one
// reading a formula is the same mistake PUBLISH refuses.
//
// The sample character has stats only (stats.js `samples`); every level name reads SAMPLE_LEVEL,
// so a formula on levels shows something worth reading.
//
// Formula box 2 adds a roll's ADD and AGAINST, which also read the stat being rolled (@this,
// @this_mod, @tie, @tie_mod, tableRolls.js): the sample rolls the first stat the roll is ROLLED BY.
// And a rest's refill amounts (rests.js), which name the character's own numbers and may hold dice:
// what dice decide is said as a range, the least to the most they can come to.
//
// And SPEND XP's cost of raising a stat (7f2b, spendXp.js), which reads the stat as it is (@old) and as it will be
// (@new) too: the sample raises a stat from SAMPLE_OLD. An option's cost is read as a formula is.
//
// And IMPROVE BY USE's roll, its target and its gain (7f3a2, improveByUse.js), read as a rest's amount is, dice and all,
// naming the sheet's own names and @this, the stat improved: the sample's first stat that improves.

const { parse, evaluate, references } = require('./expression');
const { ruleValue } = require('./rules');
const { tablesOf, lookupIn, previewDerived } = require('./derived');
const { namesOf, levelNamesOf, ownableOf, valueOn } = require('./choices');
const { CAST_MOD, CAST_MOD_LABEL, castModsIn } = require('./castMod');
const { gaugesWorked } = require('./gauges');
const { fieldsRolledBy, fieldsFor } = require('./tableRolls');
const { reachOf } = require('./rests');
const { prepare } = require('./tierRolls');
const { damageParts, typed } = require('./damageText');
const { effectiveSheet, fieldsOf } = require('./sheet');
const { improvingStats } = require('./improveByUse');
const { derivedOf } = require('./encumbrance');
const { rankedOf, sampleSheetOf } = require('./ranks');
const { unhurt } = require('../sheets/tokenNumbers');
const { SLOT, SPENT, LIMITS: COST_LIMITS } = require('./featureCost');
const { slotForRoll, spentForRoll } = require('./givenRoll');
const { HIT_BY, HIT_BY_LABEL, skillHitOf, skillHitSample } = require('./skillHit');

/** What every level name reads for the sample character. */
const SAMPLE_LEVEL = 3;
/** What a raised stat is before it is raised, in a cost's sample (7f2b). */
const SAMPLE_OLD = 2;
/**
 * What a formula box holds: a modifier's amount, an option's requirement, a feature's uses; a roll's
 * ADD and AGAINST; a rest's refill amount; a formula of STATS & RULES (formula box 3).
 */
/** A condition's number as the sample has it (8d2a): @value 2, so −2 × @value reads −4. */
const NUMBER_SAMPLE = 2;
/** How much the sample's hit won by, for a DAMAGE that reads it (skillHit.js). */
const HIT_BY_SAMPLE = 3;
const KINDS = new Set(['amount', 'requires', 'uses', 'add', 'against', 'refill', 'damage', 'formula', 'cost', 'improve', 'hit']);
/** What a roll's own names are called in words. */
const ROLL_OWN = new Map([['this', 'rolled stat'], ['this_mod', 'rolled stat\'s modifier'], ['tie', 'tied stat'], ['tie_mod', 'tied stat\'s modifier']]);
/** What a cost of raising a stat calls its own names (7f2b), and what the sample reads for them. */
const COST_OWN = new Map([['old', 'Rating now'], ['new', 'New rating']]);
const COST_SAMPLE = { old: SAMPLE_OLD, new: SAMPLE_OLD + 1 };
/** The most formulas one request reads. */
const MOST = 20;

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/** How many single-letter changes turn `a` into `b`. */
const distance = (a, b) => {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const above = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return row[b.length];
};

/** The known name nearest `name`, two changes at most, or null. */
const nearest = (name, known) => {
  let best = null;
  let bestAt = 3;
  for (const k of known) {
    const d = distance(name, k);
    if (d < bestAt) { best = k; bestAt = d; }
  }
  return best;
};

/** The sample character as formulas read it: its stats, its formulas worked out, every level at SAMPLE_LEVEL. */
/**
 * A system's formulas worked out for `data` ({ values, problems }), those reading stress, sanity or the like (2026-12-23) with each
 * where it starts, as a new character has it: `gauges` says where, by id, where the game has any.
 */
const valuesWith = (definition, system, data) => {
  const first = previewDerived(system, data);
  const gauges = gaugesWorked(definition, { ...data, ...first.values });
  if (!gauges) return first;
  return { ...previewDerived(system, { ...data, ...Object.fromEntries(Object.entries(gauges).map(([id, g]) => [id, g.current])) }), gauges };
};

const sampleOf = (definition) => {
  const samples = unhurt(definition, sampleSheetOf(definition));
  // CAN CARRY among them (8a5c), so a box reading @capacity shows what the sample can carry; @carried reads 0, a sample
  // carrying nothing.
  const { values, gauges = {} } = valuesWith(definition, { lookups: definition.lookups, derived: derivedOf(definition), ranked: rankedOf(definition) }, samples);
  const levels = Object.fromEntries([...levelNamesOf(definition)].map((n) => [n, SAMPLE_LEVEL]));
  return { ...samples, ...values, ...levels, ...Object.fromEntries(Object.entries(gauges).map(([id, g]) => [id, g.current])) };
};

/** A name the box doesn't know, as its mistake, with the nearest it does. */
const unknownName = (name, known) => {
  const suggest = nearest(name, known);
  return { ok: false, problem: `@${name} isn't one of this system's names`, name, ...(suggest ? { suggest } : {}) };
};

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

/**
 * A rest's refill amount: a number, a formula or dice, naming the character's own numbers and no
 * tables. With dice, `value` is the least it comes to and `most` the most.
 */
const previewRefill = (definition, text, sample, reach = reachOf(definition), own = new Map()) => {
  const written = [...new Set([...text.matchAll(/@([a-zA-Z_][a-zA-Z0-9_]*)/g)].map((m) => m[1]))];
  const unknown = written.find((n) => !reach.names.has(n));
  if (unknown) return unknownName(unknown, reach.names);
  let prepared;
  try { prepared = prepare(text, { known: (n) => reach.names.has(n), refused: (n) => `@${n} isn't one of this system's names` }); } catch (e) { return { ok: false, problem: e.message }; }
  const counts = prepared.dice.map((d) => (typeof d.count === 'object' ? Math.max(0, Math.round(num(sample[d.count.name]))) : d.count));
  const at = (face) => evaluate(prepared.tree, {
    field: (n) => { const m = /^tier_die_(\d+)$/.exec(n); return m ? counts[Number(m[1])] * face(prepared.dice[Number(m[1])].sides) : num(sample[n]); },
    rule: () => 0, table: () => 0,
  });
  const labels = new Map([...fieldsOf(effectiveSheet(definition)).filter((f) => f && typeof f.id === 'string').map((f) => [f.id, f.label || f.id]), ...namesOf(definition), ...own]);
  const least = at(() => 1);
  const most = at((sides) => sides);
  return {
    ok: true, value: least, ...(prepared.dice.length ? { most } : {}),
    reads: written.map((id) => ({ id, label: labels.get(id) || id, value: num(sample[id]) })),
  };
};

/**
 * An item's DAMAGE (8b2a): read as a rest's amount is, part by part where it names its types ("1d8 SLASHING + 2d6 FIRE"),
 * the least and most summed, each part with its type as written in `parts`. Plain dice read as before.
 */
const previewDamage = (definition, text, sample, reach, own) => {
  if (!typed(text)) return previewRefill(definition, text, sample, reach, own);
  const parts = [];
  for (const p of damageParts(text)) {
    if (!p.text) return { ok: false, problem: p.label ? `Dice before ${p.label.toUpperCase()}, like 2d6 ${p.label.toUpperCase()}` : 'Dice, like 1d8 + @might_mod' };
    const read = previewRefill(definition, p.text, sample, reach, own);
    if (!read.ok) return read;
    parts.push({ label: p.label ? p.label.toUpperCase() : null, value: read.value, most: read.most ?? read.value, reads: read.reads });
  }
  const value = parts.reduce((n, p) => n + p.value, 0);
  const most = parts.reduce((n, p) => n + p.most, 0);
  const seen = new Set();
  const reads = parts.flatMap((p) => p.reads).filter((r) => (seen.has(r.id) ? false : seen.add(r.id)));
  return { ok: true, value, ...(most !== value ? { most } : {}), reads, parts: parts.map(({ label, value: v, most: m }) => ({ label, value: v, most: m })) };
};

/**
 * One formula read against `definition`: `{ ok: false, problem, suggest? }` when it can't be used,
 * else `{ ok: true, value, reads }`, `reads` naming each @name it reads with its label and value.
 * A roll's box (`kind` add or against) names its roll in `roll`; it says the stat it samples in
 * `rolling`.
 */
const previewFormula = (definition, text, kind, sample = sampleOf(definition), roll = null, number = false, slot = null, cast = false, spent = null, won = false) => {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, problem: 'Empty' };
  // A HIT that is a skill's roll (skillHit.js), "roll handgun".
  if (kind === 'hit') {
    const hit = skillHitOf(definition, text);
    if (!hit) return { ok: false, problem: 'A skill\'s roll, like ROLL HANDGUN' };
    return hit.error ? { ok: false, problem: hit.error } : skillHitSample(definition, sample, hit);
  }
  // A feature that spends a slot (featureCost.js): @slot its level, the sample's the least it takes.
  if (kind === 'refill' && slot !== null) return previewRefill(definition, text, { ...sample, [SLOT]: slot }, { names: new Set([...namesOf(definition).keys(), SLOT]) }, new Map([[SLOT, 'the slot\'s level']]));
  // One that spends as many as they pick: @spent, the sample's the fewest.
  if (kind === 'refill' && spent !== null) return previewRefill(definition, text, { ...sample, [SPENT]: spent }, { names: new Set([...namesOf(definition).keys(), SPENT]) }, new Map([[SPENT, 'how many they spend']]));
  // An item's dice (castMod.js): @cast_mod, the sample's the first class's that says one.
  if (kind === 'damage' || (kind === 'refill' && (cast || won))) {
    const mods = castModsIn(definition);
    const own = new Map([
      ...(mods.length && !namesOf(definition).has(CAST_MOD) ? [[CAST_MOD, { label: CAST_MOD_LABEL, value: Math.floor(num(valueOn(definition, sample, mods[0]))) }]] : []),
      // What its hit won by is a DAMAGE's to read, and nothing else's.
      ...((kind === 'damage' || won) && !namesOf(definition).has(HIT_BY) ? [[HIT_BY, { label: HIT_BY_LABEL, value: HIT_BY_SAMPLE }]] : []),
    ]);
    const given = { ...sample, ...Object.fromEntries([...own].map(([n, o]) => [n, o.value])) };
    const reach = own.size ? { names: new Set([...reachOf(definition).names, ...own.keys()]) } : undefined;
    return (kind === 'damage' ? previewDamage : previewRefill)(definition, text, given, reach, new Map([...own].map(([n, o]) => [n, o.label])));
  }
  if (kind === 'refill') return previewRefill(definition, text, sample);
  // IMPROVE BY USE's boxes (7f3a2): the sheet's names and @this, the first stat that improves, as the sample has it.
  if (kind === 'improve') {
    const stat = improvingStats(definition)[0];
    const names = new Set([...namesOf(definition).keys(), 'this']);
    return previewRefill(definition, text, { ...sample, this: stat ? num(sample[stat.id]) : 0 }, { names },
      new Map([['this', stat ? stat.label || stat.id : 'the stat']]));
  }
  const tables = tablesOf(isPlainObject(definition.lookups) ? definition.lookups : undefined);
  const isTable = (name) => own(tables, name);
  let tree;
  try { tree = parse(text, isTable); } catch (e) { return { ok: false, problem: e.message }; }
  const rolled = kind === 'add' || kind === 'against';
  const costs = kind === 'cost';
  // A roll given by a feature that spends a slot (givenRoll.js): @slot, the sample's the least level one takes.
  const least = rolled && !namesOf(definition).has(SLOT) ? slotForRoll(definition, roll) : null;
  const fewest = rolled && !namesOf(definition).has(SPENT) ? spentForRoll(definition, roll) : null;
  // A condition with a number's modifier (8d2a): @value its number, the sample's at NUMBER_SAMPLE.
  const names = new Map([...namesOf(definition), ...(rolled ? ROLL_OWN : []), ...(least === null ? [] : [[SLOT, 'the slot\'s level']]), ...(fewest === null ? [] : [[SPENT, 'how many they spend']]), ...(costs ? COST_OWN : []), ...(number ? [['value', 'its number']] : [])]);
  const fields = [...references(tree).fields];
  const unknown = fields.find((n) => !names.has(n));
  if (unknown) return unknownName(unknown, names.keys());
  // has(name) (7b): a slip would read as "doesn't have it" for ever, so it is said here. The sample
  // character has picked nothing, so it reads 0.
  const ownable = ownableOf(definition);
  const owned = [...references(tree).has];
  const nobody = owned.find((n) => !ownable.has(n));
  if (nobody) return { ok: false, problem: `No option or feature is called "${nobody}"` };
  if (kind === 'amount') {
    const formulas = new Set((Array.isArray(definition.derived) ? definition.derived : []).filter(isPlainObject).map((d) => d.id));
    const levels = levelNamesOf(definition);
    const formula = fields.find((n) => formulas.has(n) && !levels.has(n));
    if (formula) return { ok: false, problem: `@${formula} is a formula: an amount reads stats as typed and levels` };
  }
  // A roll's box reads the first stat it is ROLLED BY as @this, as the table would.
  const found = rolled && Array.isArray(definition.rolls) ? definition.rolls.find((r) => isPlainObject(r) && r.id === roll) : null;
  const stat = found ? fieldsRolledBy(definition, found)[0] : undefined;
  const field = rolled ? fieldsFor(definition, sample, stat, least ?? undefined, fewest ?? undefined)
    : costs ? (name) => (own(COST_SAMPLE, name) ? COST_SAMPLE[name] : num(sample[name]))
      : number ? (name) => (name === 'value' ? NUMBER_SAMPLE : num(sample[name])) : (name) => num(sample[name]);
  const value = evaluate(tree, {
    field,
    rule: (name) => ruleValue(name, sample),
    table: (name, x) => lookupIn(isTable(name) ? tables[name] : [], x),
  });
  return {
    ok: true, value, reads: [
      ...fields.map((id) => ({ id, label: names.get(id), value: field(id) })),
      ...owned.map((id) => ({ id: `has:${id}`, label: ownable.get(id), value: 0 })),
    ],
    ...(stat ? { rolling: names.get(stat) || stat } : {}),
  };
};

/** Up to MOST formulas, `{ text, kind, roll?, number?, slot?, cast?, spent?, won? }` each, read against one sample: the box's request. */
const previewFormulas = (definition, formulas) => {
  const sample = sampleOf(definition);
  return (Array.isArray(formulas) ? formulas : []).slice(0, MOST).map((f) => previewFormula(
    definition, isPlainObject(f) ? f.text : undefined, isPlainObject(f) && KINDS.has(f.kind) ? f.kind : 'requires', sample,
    isPlainObject(f) && typeof f.roll === 'string' ? f.roll : null, isPlainObject(f) && f.number === true,
    isPlainObject(f) && Number.isInteger(f.slot) && f.slot >= 1 && f.slot <= COST_LIMITS.slot ? f.slot : null,
    isPlainObject(f) && f.cast === true,
    isPlainObject(f) && Number.isInteger(f.spent) && f.spent >= 1 && f.spent <= COST_LIMITS.count ? f.spent : null,
    isPlainObject(f) && f.won === true,
  ));
};

module.exports = { valuesWith, previewFormula, previewFormulas, NUMBER_SAMPLE, SAMPLE_LEVEL, SAMPLE_OLD, MOST, distance, nearest };
