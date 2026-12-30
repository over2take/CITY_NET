// What a new version of a system changes (4h1a; approved mockup docs/mockups/version-preview.html,
// 2026-10-13). Before PUBLISH, from v2 on, the builder shows the GM what the draft changes from the
// version the game runs, and what that means for each character playing it, or, when nobody plays
// it yet, on the system's SAMPLE values. Nothing is written by any of this, and publishing deletes
// nothing: a field a version leaves off keeps its value on the sheet, hidden, as a currency keeps
// its balances and a token its conditions.
//
//   versionChanges(before, after)        the changes themselves, as a flat list
//   characterChanges(before, after, data) what they mean for one sheet's values
//   sampleChanges(before, after)          the worked-out values that change, on the draft's samples
//
// Each change is { kind, change, id, ... }:
//   sheet      removed | added | renamed (from, to) | gm_only | player_edit | options_removed (options)
//   formula    changed (from, to: the formula text) | added | removed
//              | alternative (from, to: { rule: its name, formula } or null; 4j5c)
//   stat       range (from, to: { min, max }) | outside (one sheet's value past the new range)
//   health     changed (from, to: the model)
//   currency   removed | added | changed (its name or its coins)
//   part       off | on
//   condition  removed | added | changed (what it does, its name or how it ends)
//   item       removed | added | changed, each once for them all (labels) (2026-12-15)
//   house_rule added (to: whether it starts on) | removed | renamed (from, to) | starts (to)  (4j5c)
//   other      changed: a section that changes nothing on a character (words, rests, NPC tiers...)
// A value that changes for a character is { kind: 'formula', change: 'value', id, label, from, to }.
//
// Pure: definitions and sheet data in, lists out. The route (4h1b) reads the characters.

const { effectiveSheet, fieldsOf } = require('./sheet');
const { defenseRuleOf } = require('./sheetDefense');
const { armorRuleOf } = require('./armorTakes');
const { damageTypesOf } = require('./damageTypes');
const { compileSystem } = require('./derived');
const { rankedOf, sampleSheetOf } = require('./ranks');
const { overlayOf } = require('./choices');
const { derivedLabel } = require('./stats');
const { conditionsOf } = require('./conditions');
const { currenciesOf } = require('./currencies');
const { PARTS, partOn } = require('./parts');
const { houseRulesOf } = require('./houseRules');
const { derivedOf } = require('./encumbrance');
const { parse } = require('./expression');

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const list = (v) => (Array.isArray(v) ? v : []);

/**
 * The sections that change nothing on any character, said in one line. Phase 6's (rolls, their
 * symbols and dice, who sees a roll's target) joined in 6c4h: a change to them said nothing before.
 * Choices (7a1a) are here too: what a change to them does to each character shows in their values (7a1b). SPEND XP's price
 * list (7f2a1) changes only what is bought next, and IMPROVE BY USE (7f3a1) only what a rest rolls next. DAMAGE TYPES (8b1a) name
 * and picture hits; nothing on a character holds one yet. (2026-12-15) RANKS, how rests finish, the setup answers but HEALTH, the items'
 * types, slots and installs, and the sheet's layout joined: a change to them said nothing. system_builder_version_diff.test.js
 * walks every section a system may have, so a new one can't be left out.
 */
const OTHER = ['name', 'description', 'author', 'license', 'words', 'buildings', 'bank', 'lookups', 'npc', 'rests', 'rolls', 'symbols', 'dice', 'target_seen', 'choices', 'creation', 'levels', 'spend', 'improve', 'damage', 'dying', 'luck', 'gauges', 'shared_slots', 'action_kinds', 'moves', 'ranks', 'resting', 'core', 'items', 'stats', 'sheet'];
/** A section without what is said on its own: the setup's HEALTH, the damage types' defense and armor, the items one by one, and CAN CARRY, a formula. */
const without = (section, key) => { const { [key]: said, ...rest } = isPlainObject(section) ? section : {}; return rest; };
/** What a defense from the sheet is, by name: { is, ranged }, ranged null for the same; null where it is typed on the token. */
const defenseSaid = (definition) => {
  const rule = defenseRuleOf(definition);
  if (!rule) return null;
  const named = (id) => (derivedMap(definition).has(id) ? derivedLabel(derivedMap(definition).get(id)) : statMap(definition).get(id)?.label || id);
  return { is: named(rule.is), ranged: rule.ranged ? named(rule.ranged) : null };
};
/** What armor does to a hit, by name (2026-12-29): { is, soak, each null for nothing, and how it counts }; null where it takes nothing off. */
const armorSaid = (definition) => {
  const rule = armorRuleOf(definition);
  if (!rule) return null;
  const stat = rule.stat && (derivedMap(definition).has(rule.stat) ? derivedLabel(derivedMap(definition).get(rule.stat)) : statMap(definition).get(rule.stat)?.label || rule.stat);
  return {
    is: rule.is ? rule.is.label : stat || null, soak: rule.soak ? rule.soak.label : null, best: rule.best, not: damageTypesOf(definition).filter((t) => rule.not.has(t.id)).map((t) => t.name),
    least: rule.least, resistFirst: rule.resistFirst, wears: rule.wears, by: rule.by,
  };
};
const sectionOf = (definition, section) => {
  const s = (definition || {})[section];
  if (section === 'core') return without(s, 'health');
  if (section === 'damage') { const rest = without(without(s, 'defense'), 'armor'); return Object.keys(rest).length ? rest : undefined; }
  if (section !== 'items') return s;
  const { encumbrance, ...rest } = without(s, 'list');
  return encumbrance === undefined ? rest : { ...rest, encumbrance: without(encumbrance, 'capacity') };
};
/** The system's items by id, those with one, and what one is called. */
const itemMap = (definition) => new Map(list(isPlainObject(definition && definition.items) ? definition.items.list : null)
  .filter((i) => isPlainObject(i) && typeof i.id === 'string').map((i) => [i.id, i]));

const fieldMap = (definition) => new Map(fieldsOf(effectiveSheet(definition))
  .filter((f) => isPlainObject(f) && typeof f.id === 'string')
  .map((f) => [f.id, f]));
const labelOf = (f) => (typeof f.label === 'string' && f.label ? f.label : f.id);
const optionValue = (o) => String(o.value ?? o.label);

const formulaText = (d) => (d.kind === 'condition' ? `if ${d.when} then ${d.then} else ${d.else}` : String(d.formula ?? ''));
/** A version's formulas, CAN CARRY among them where it reads (8a5a): a change to it changes what characters can carry. */
const formulasOf = (definition) => {
  const d = definition || {};
  return list(derivedOf(d, (text) => parse(text, (name) => isPlainObject(d.lookups) && Object.prototype.hasOwnProperty.call(d.lookups, name))));
};
const derivedMap = (definition) => new Map(formulasOf(definition)
  .filter((d) => isPlainObject(d) && typeof d.id === 'string')
  .map((d) => [d.id, d]));

const statMap = (definition) => new Map(list(definition && definition.stats)
  .filter((g) => isPlainObject(g))
  .flatMap((g) => list(g.stats))
  .filter((s) => isPlainObject(s) && typeof s.id === 'string')
  .map((s) => [s.id, s]));
const range = (s) => ({ min: Number.isSafeInteger(s.min) ? s.min : null, max: Number.isSafeInteger(s.max) ? s.max : null });

/** The health a version runs: none with token health off, else its model's settings (a pool unset). */
const healthOf = (definition) => (partOn(definition, 'token_health')
  ? ((definition && isPlainObject(definition.core) && isPlainObject(definition.core.health)) ? definition.core.health : { model: 'pool' })
  : { model: 'none' });

const byId = (items) => new Map(items.map((x) => [x.id, x]));

/** A house rule's name, or its id where it has none. */
const ruleName = (r) => (typeof r.name === 'string' && r.name.trim() ? r.name : r.id);
/** A formula's alternative as the preview says it: its rule by name, and its formula; or null. */
const alternativeOf = (d, rules) => (isPlainObject(d.alternative) && typeof d.alternative.rule === 'string'
  ? { rule: rules.has(d.alternative.rule) ? ruleName(rules.get(d.alternative.rule)) : d.alternative.rule, formula: String(d.alternative.formula ?? '') }
  : null);

/** What `after` changes from `before`, none of it about any one character. */
const versionChanges = (before, after) => {
  const out = [];

  const was = fieldMap(before);
  const now = fieldMap(after);
  // A worked-out value coming or going is said once, as a formula (below), not as a field too.
  const oldFormulas = derivedMap(before);
  const newFormulas = derivedMap(after);
  for (const [id, f] of was) {
    const g = now.get(id);
    if (!g) { if (!oldFormulas.has(id)) out.push({ kind: 'sheet', change: 'removed', id, label: labelOf(f) }); continue; }
    if (labelOf(f) !== labelOf(g)) out.push({ kind: 'sheet', change: 'renamed', id, from: labelOf(f), to: labelOf(g) });
    if (f.edit !== 'gm' && g.edit === 'gm') out.push({ kind: 'sheet', change: 'gm_only', id, label: labelOf(g) });
    if (f.edit === 'gm' && g.edit !== 'gm') out.push({ kind: 'sheet', change: 'player_edit', id, label: labelOf(g) });
    if (f.type === 'select' && g.type === 'select') {
      const kept = new Set(list(g.options).filter(isPlainObject).map(optionValue));
      const gone = list(f.options).filter((o) => isPlainObject(o) && !kept.has(optionValue(o)));
      if (gone.length) out.push({ kind: 'sheet', change: 'options_removed', id, label: labelOf(g), options: gone.map((o) => ({ value: optionValue(o), label: String(o.label ?? o.value) })) });
    }
  }
  for (const [id, g] of now) if (!was.has(id) && !newFormulas.has(id)) out.push({ kind: 'sheet', change: 'added', id, label: labelOf(g) });

  for (const [id, d] of oldFormulas) {
    const e = newFormulas.get(id);
    if (!e) out.push({ kind: 'formula', change: 'removed', id, label: derivedLabel(d) });
    else if (formulaText(d) !== formulaText(e)) out.push({ kind: 'formula', change: 'changed', id, label: derivedLabel(e), from: formulaText(d), to: formulaText(e) });
  }
  for (const [id, e] of newFormulas) if (!oldFormulas.has(id)) out.push({ kind: 'formula', change: 'added', id, label: derivedLabel(e), to: formulaText(e) });

  // A formula worked out another way under a house rule (4j5c): its alternative added, changed or gone.
  const oldRules = byId(houseRulesOf(before));
  const newRules = byId(houseRulesOf(after));
  for (const [id, e] of newFormulas) {
    const d = oldFormulas.get(id);
    const [from, to] = [d ? alternativeOf(d, oldRules) : null, alternativeOf(e, newRules)];
    if (!same(from, to) && (from || to)) out.push({ kind: 'formula', change: 'alternative', id, label: derivedLabel(e), from, to });
  }

  const oldStats = statMap(before);
  for (const [id, s] of statMap(after)) {
    const t = oldStats.get(id);
    if (t && !same(range(t), range(s))) out.push({ kind: 'stat', change: 'range', id, label: s.label || id, from: range(t), to: range(s) });
  }

  const health = [healthOf(before), healthOf(after)];
  if (!same(health[0], health[1])) out.push({ kind: 'health', change: 'changed', id: 'health', from: health[0].model, to: health[1].model });

  // WHAT AN ATTACK MUST BEAT (2026-12-28): the tokens change with it, said before it is published.
  const defense = [defenseSaid(before), defenseSaid(after)];
  if (!same(defense[0], defense[1])) out.push({ kind: 'defense', change: defense[1] ? 'sheet' : 'token', id: 'defense', from: defense[0], to: defense[1] });
  // WHAT ARMOR TAKES OFF (2026-12-29): hits do less from then on, or more.
  const armor = [armorSaid(before), armorSaid(after)];
  if (!same(armor[0], armor[1])) out.push({ kind: 'armor', change: armor[1] ? 'set' : 'off', id: 'armor', from: armor[0], to: armor[1] });

  const oldMoney = byId(currenciesOf(before));
  const newMoney = byId(currenciesOf(after));
  for (const [id, c] of oldMoney) if (!newMoney.has(id)) out.push({ kind: 'currency', change: 'removed', id, label: c.name });
  for (const [id, c] of newMoney) {
    if (!oldMoney.has(id)) out.push({ kind: 'currency', change: 'added', id, label: c.name });
    // Its icon is the admin panel's, changed in the running copy too (currencies.js), so is never news here.
    else if (!same(without(oldMoney.get(id), 'icon'), without(c, 'icon'))) out.push({ kind: 'currency', change: 'changed', id, label: c.name });
  }

  for (const part of PARTS) {
    const [a, b] = [partOn(before, part), partOn(after, part)];
    if (a && !b) out.push({ kind: 'part', change: 'off', id: part });
    if (!a && b) out.push({ kind: 'part', change: 'on', id: part });
  }

  const oldConditions = byId(conditionsOf(before));
  const newConditions = byId(conditionsOf(after));
  for (const [id, c] of oldConditions) if (!newConditions.has(id)) out.push({ kind: 'condition', change: 'removed', id, label: c.name });
  for (const [id, c] of newConditions) {
    if (!oldConditions.has(id)) out.push({ kind: 'condition', change: 'added', id, label: c.name });
    else if (!same(oldConditions.get(id), c)) out.push({ kind: 'condition', change: 'changed', id, label: c.name });
  }

  const oldItems = itemMap(before);
  const newItems = itemMap(after);
  const items = (change, all) => { if (all.length) out.push({ kind: 'item', change, id: 'items', labels: all.map(labelOf) }); };
  items('removed', [...oldItems].filter(([id]) => !newItems.has(id)).map(([, i]) => i));
  items('added', [...newItems].filter(([id]) => !oldItems.has(id)).map(([, i]) => i));
  items('changed', [...newItems].filter(([id, i]) => oldItems.has(id) && !same(oldItems.get(id), i)).map(([, i]) => i));

  // The system's own house rules (4j5c): what the GM will find in the GAME tab.
  for (const [id, r] of oldRules) if (!newRules.has(id)) out.push({ kind: 'house_rule', change: 'removed', id, label: ruleName(r) });
  for (const [id, r] of newRules) {
    const was = oldRules.get(id);
    if (!was) { out.push({ kind: 'house_rule', change: 'added', id, label: ruleName(r), to: r.starts === true }); continue; }
    if (ruleName(was) !== ruleName(r)) out.push({ kind: 'house_rule', change: 'renamed', id, from: ruleName(was), to: ruleName(r) });
    if ((was.starts === true) !== (r.starts === true)) out.push({ kind: 'house_rule', change: 'starts', id, label: ruleName(r), to: r.starts === true });
  }

  for (const section of OTHER) {
    // A change to the sheet's boxes, or a stat's range, is said one by one: only what is left needs saying here.
    if ((section === 'sheet' || section === 'stats') && out.some((c) => c.kind === 'sheet' || c.kind === 'stat')) continue;
    if (!same(sectionOf(before, section), sectionOf(after, section))) out.push({ kind: 'other', change: 'changed', id: section });
  }
  return out;
};

/** Every worked-out value a version gives `data`, or null when its formulas can't run. */
const valuesUnder = (definition, data) => {
  const compiled = compileSystem({ lookups: (definition || {}).lookups, derived: formulasOf(definition), ranked: rankedOf(definition || {}) });
  // With what the sheet's picks do under that version (7a1b): a feature changed changes values.
  return compiled.ok ? compiled.system.evaluate(data || {}, overlayOf(definition || {}, data)) : null;
};

/** The worked-out values that differ between the two versions, for `data`: old → new (null: none). */
const valueChanges = (before, after, data) => {
  const was = valuesUnder(before, data);
  const now = valuesUnder(after, data);
  if (!now) return [];
  const labels = derivedMap(after);
  return Object.entries(now)
    .filter(([id, v]) => !was || !Object.prototype.hasOwnProperty.call(was, id) || was[id] !== v)
    .map(([id, v]) => ({ kind: 'formula', change: 'value', id, label: derivedLabel(labels.get(id)), from: was && Object.prototype.hasOwnProperty.call(was, id) ? was[id] : null, to: v }));
};

const filled = (v) => v !== undefined && v !== null && !(typeof v === 'string' && !v.trim());

/**
 * What the new version means for one sheet (`data`): the values it holds that stop showing (kept),
 * a choice it picked that goes, a stat past its new range (kept), and the worked-out values that
 * change. The changes that reach everyone alike (a renamed field, the health model) are the
 * version's own, not repeated here.
 */
const characterChanges = (before, after, data) => {
  const sheet = isPlainObject(data) ? data : {};
  const out = [];
  for (const c of versionChanges(before, after)) {
    if (c.kind === 'sheet' && c.change === 'removed' && filled(sheet[c.id])) out.push({ ...c, value: sheet[c.id] });
    if (c.kind === 'sheet' && c.change === 'options_removed' && c.options.some((o) => o.value === String(sheet[c.id]))) out.push({ ...c, value: sheet[c.id] });
    if (c.kind === 'stat' && filled(sheet[c.id])) {
      const v = Number(sheet[c.id]);
      // An unreadable value (NaN) is past neither end.
      if ((c.to.min !== null && v < c.to.min) || (c.to.max !== null && v > c.to.max)) {
        out.push({ kind: 'stat', change: 'outside', id: c.id, label: c.label, value: v, min: c.to.min, max: c.to.max });
      }
    }
  }
  return [...out, ...valueChanges(before, after, sheet)];
};

/** The worked-out values that change, on the draft's SAMPLE values: for a system nobody plays yet. */
const sampleChanges = (before, after) => valueChanges(before, after, sampleSheetOf(after || {}));

module.exports = { OTHER, versionChanges, characterChanges, sampleChanges };
