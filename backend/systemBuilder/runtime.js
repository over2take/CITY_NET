// Published custom systems, held in memory for the running game.
//
// The game asks about a system many times a second - which fields are public, which live on
// the token, how to recompute derived values on a save - through sheets/templates.js. Those
// answers for a custom system come from here: each PUBLISHED definition (never a draft) is
// compiled once, on load and whenever it is published or deleted, into the same shape the
// built-in templates have. templates.js asks through a hook rather than requiring this file,
// which would make a circle (templates -> here -> the engine -> rules -> templates).
//
// Also the render copy the browser draws a sheet from: layout and words, never formulas.
//
// A system runs with its house rules applied (houseRules.js, 4j): the table's choice for each, kept
// in global_settings, or how each starts. Everything here reads the definition as it runs, so a part,
// section or condition waiting on a rule that is off is hidden from every answer at once.

const { compileSystem } = require('./derived');
const { derivedOf, carryingOf, encumbranceOf, namesCondition, BAND_KEY } = require('./encumbrance');
const { parse: parseFormula } = require('./expression');
const { ranksAmountsRead, rankedOf, withRankFields } = require('./ranks');
const { wordsWorked } = require('./wordFormulas');
const { overlayOf, choicesOf, workedOf, worksOutPicks, choicesShown, itemsRenderedOf, WORKED_KEY, CONDITIONS_KEY } = require('./choices');
const { withWholeLists, oneOfEachSpell } = require('./learning');
const { poolsOf, recoveryShown, restingShown } = require('./recovery');
const { creationShown } = require('./creation');
const { levelsShown } = require('./levels');
const { spendShown, spendsXp, spendWorked } = require('./spendXp');
const { improvesBy, improveShown } = require('./improveByUse');
/** Where a save writes what PER LEVEL's max health comes to (7d5a; healthLevels.js healthByLevel). */
const HEALTH_SHOWN_KEY = '_health';
const { fieldsRolledBy } = require('./tableRolls');
const { effectiveSheet, fieldsOf } = require('./sheet');
const { npcSheetOf, tiersOf, LIMITS: NPC_LIMITS } = require('./npc');
const { rollTier } = require('./tierRolls');
const { tierDataOf } = require('./tierBrings');
const { ownWords } = require('./definition');
const { partOn, PARTS } = require('./parts');
const { buildingOn, buildingName, catalogueCurrency, ownBuildings } = require('./buildings');
const { currenciesOf } = require('./currencies');
const { conditionsOf } = require('./conditions');
const { conditionChangesShown } = require('./conditionChanges');
const { ownTypes } = require('./itemTypes');
const { loadTableConditions, tableConditionsOf } = require('./tableConditions');
const { bankOf } = require('./bank');
const { distanceOf } = require('./core');
const { houseRulesOf, houseRulesOn, withHouseRules, choicesFrom } = require('./houseRules');
const { withImprovements } = require('./improvements');
const { dyingShown } = require('./dying');
const { luckShown, luckRuleOf, luckOf } = require('./luck');
const { gaugesOnto, gaugesShown } = require('./gauges');
const { actionsShown } = require('./moves');

/** Whether a feature anywhere in a system, an option's or an item's, gives a casting pool. */
const hasPools = (definition) => {
  const some = (v) => (Array.isArray(v) ? v : []).filter((x) => x && typeof x === 'object');
  const given = (x) => some(x.features).some((f) => f.pool && typeof f.pool === 'object');
  return some(definition.choices).some((c) => some(c.options).some(given)) || some((definition.items || {}).list).some(given);
};
const { damageRulesOf } = require('./damageTypes');
const { ADJUST_KEY, defenseRuleOf, sheetDefense } = require('./sheetDefense');
const { armorShown } = require('./armorTakes');
const templates = require('../sheets/templates');
const npcTiers = require('../sheets/npcTiers');

/** id -> { name, definition, meta, render } */
const loaded = new Map();

const parse = (text) => { try { return JSON.parse(text); } catch { return null; } };

/** The server-side meta the built-in templates carry, worked out from a definition. */
const metaOf = (definition) => {
  const fields = fieldsOf(effectiveSheet(definition));
  // The NPC layout's fields too: the server keeps one set of rules per system, and an NPC's
  // HP lives on its token just as a player's does (npc.js holds the two layouts to agreeing).
  const both = [...fields, ...fieldsOf(npcSheetOf(definition))];
  // CAN CARRY (8a5a) worked out with the formulas, as @capacity.
  const isTable = (name) => !!definition.lookups && Object.prototype.hasOwnProperty.call(definition.lookups, name);
  const compiled = compileSystem({ lookups: definition.lookups, derived: derivedOf(definition, (text) => parseFormula(text, isTable)), ranked: rankedOf(definition) });
  const linkedFields = {};
  const maxPairs = {};
  for (const f of both) {
    if (f.source) linkedFields[f.id] = f.source;
    if (f.maxField) maxPairs[f.maxField] = f.id;
  }
  // The ranked stats a bonus's amount reads, worked out before it: from the ranks alone, then with the bonuses on them, never from what
  // was last saved, so one save settles it and a stat whose bonus reads itself can't grow at every save.
  const readRanks = [...ranksAmountsRead(definition)];
  const withRanksWorked = (data) => {
    if (!readRanks.length) return data;
    const worked = { ...data, ...Object.fromEntries(readRanks.map((id) => [id, 0])) };
    for (let i = 0; i < 2; i += 1) compiled.system.apply(worked, overlayOf(definition, worked));
    return { ...data, ...Object.fromEntries(readRanks.map((id) => [id, worked[id]])) };
  };
  return {
    name: definition.name,
    custom: true,
    // Only the character sheet's: an NPC's sheet is never shown to players (sheets/npcPrivacy.js).
    publicFields: fields.filter((f) => f.visibility === 'public' && f.sensitivity !== 'combat').map((f) => f.id),
    combatFields: [...new Set(both.filter((f) => f.sensitivity === 'combat').map((f) => f.id))],
    // Values the owner sees and only the GM changes (sheet.js EDIT).
    // The token's armor too where it is the sheet's (sheetDefense.js): what is typed over it is the GM's.
    gmFields: fields.filter((f) => f.edit === 'gm' || (f.source === 'token_ac' && defenseRuleOf(definition))).map((f) => f.id),
    linkedFields,
    maxPairs,
    // Derived values on every save, as the built-in recompute functions do. A published
    // definition compiles (publishing refuses one with problems); should one not, nothing is
    // recomputed rather than a save failing. Saves call this inside database callbacks, where a
    // throw would stop the server, so one never leaves here: whatever a system's formulas do,
    // the sheet keeps the values it had and the server logs why. The character's picks (7a1b) are
    // read with it: their levels and modifiers, worked out each time, never written into a stat;
    // and what the sheet shows of them (7a3a, choices.js workedOf), written beside the values.
    recompute: compiled.ok ? (data) => {
      try {
        // THE WHOLE LIST (9d4b3): a line in the book for every spell a class knows, before anything reads the gear; and each
        // spell one line of one (2026-12-12).
        const booked = oneOfEachSpell(definition, withWholeLists(definition, data));
        if (booked !== data) data.inventory = booked.inventory;
        let overlay = overlayOf(definition, withRanksWorked(data));
        const changed = compiled.system.apply(data, overlay);
        // Stress, sanity and the like (2026-12-23): each most from the formulas just worked out, then the formulas that read one
        // again. No most reads one (gauges.js), so twice settles it.
        const gauges = gaugesOnto(definition, data);
        if (gauges && gauges.moved.length) {
          overlay = overlayOf(definition, withRanksWorked(data));
          changed.push(...gauges.moved, ...compiled.system.apply(data, overlay));
        }
        if (booked !== data) changed.push('inventory');
        // A condition APPLIED on the token (8a5e3) is said on the sheet as a pick's bonus is, in a system with no picks too.
        const conditionsOn = Array.isArray(data[CONDITIONS_KEY]) && data[CONDITIONS_KEY].length > 0 && conditionsOf(definition).some((c) => c.applied);
        if (worksOutPicks(definition) || conditionsOn) {
          data[WORKED_KEY] = workedOf(definition, data, overlay);
          // The recovery dice (R2a, R2b): in the sheet's words, with each pool's die, how many and how many spent.
          const pools = poolsOf(definition, data);
          if (pools.length) data[WORKED_KEY].recovery = { ...recoveryShown(definition), pools: pools.map(({ id, label, die, total, spent }) => ({ id, label, die, total, spent })) };
        } else delete data[WORKED_KEY];
        // SPEND XP (7f2a2): XP unspent, and each price on the list for this character now.
        if (spendsXp(definition)) data[WORKED_KEY] = { ...(data[WORKED_KEY] || {}), spend: spendWorked(definition, data) };
        // Encumbrance (8a5a): what is carried of what can be, with its band, for CARRYING on the sheet (8a6).
        if (encumbranceOf(definition)) {
          // CAN CARRY as the band reads it: without the band's own condition (8a5e1, sheets/bandConditions.js).
          const on = Array.isArray(data[CONDITIONS_KEY]) ? data[CONDITIONS_KEY] : [];
          let can = data.capacity;
          if (typeof data[BAND_KEY] === 'string' && on.includes(data[BAND_KEY])) {
            const bare = { ...data, [CONDITIONS_KEY]: on.filter((id) => id !== data[BAND_KEY]) };
            can = compiled.system.evaluate(bare, overlayOf(definition, bare)).capacity;
          }
          data[WORKED_KEY] = { ...(data[WORKED_KEY] || {}), carrying: carryingOf(definition, data, can) };
        }
        // LUCK (8c6): what is left of the most, for the strip's points; THE MOST is a formula only the server reads.
        const luckRule = luckRuleOf(definition);
        if (luckRule) data[WORKED_KEY] = { ...(data[WORKED_KEY] || {}), luck: luckOf(definition, luckRule, data) };
        if (gauges) data[WORKED_KEY] = { ...(data[WORKED_KEY] || {}), gauges: gauges.worked };
        // What each stat adds to its roll (2026-12-29), where its group shows it.
        const totals = require('./rollTotals').rollTotals(definition, data);
        if (totals) data[WORKED_KEY] = { ...(data[WORKED_KEY] || {}), rolls: totals };
        // What an attack must beat, FROM THE SHEET (2026-12-28), for its token, the vitals box and TRY IT; typed on the token, nothing the GM
        // typed over it is kept, so turning it on again starts from the sheet's.
        const guard = sheetDefense(definition, data);
        if (guard) data[WORKED_KEY] = { ...(data[WORKED_KEY] || {}), defense: guard };
        else if (!defenseRuleOf(definition)) delete data[ADJUST_KEY];
        // What their armor is, for the bar under their health (2026-12-29).
        const armor = armorShown(definition, data);
        if (armor) data[WORKED_KEY] = { ...(data[WORKED_KEY] || {}), armor };
        // Numbers in words (2026-12-22): what each {formula} in the words they may read comes to on them.
        const words = wordsWorked(definition, data);
        if (words) {
          // While LEVEL_UP.EXE is open, at the new level too, its formulas worked out again: what a feature it brings will say.
          const raised = require('./levelUp').raisedSheet(definition, data);
          const next = raised && wordsWorked(definition, { ...raised.data, ...compiled.system.evaluate(raised.data, overlayOf(definition, raised.data)) });
          data[WORKED_KEY] = { ...(data[WORKED_KEY] || {}), words, ...(next ? { levelWords: next } : {}) };
        }
        // MAX HEALTH: PER LEVEL (7d5a): what it comes to, each level, for the sheet and LEVEL_UP.EXE. Loaded here, as it
        // reads the levels this module's own load leads to.
        const byLevel = require('./healthLevels').healthByLevel(definition, data);
        if (byLevel) data[HEALTH_SHOWN_KEY] = byLevel; else delete data[HEALTH_SHOWN_KEY];
        return changed;
      } catch (err) {
        console.error(`[systems] ${definition.name}: derived values not worked out:`, err.message);
        return [];
      }
    } : () => [],
  };
};

/**
 * GENERATE_SHEET's tiers for a system, in the shape sheets/npcTiers.js gives the built-in
 * ones: the options to offer, and a builder for the sheet values, token HP and defense. The
 * values are run through the system's derived values, so a generated NPC's sheet is
 * consistent before anybody edits it. Null when the system defines no tiers.
 */
const tiersFor = (definition, recompute) => {
  const tiers = tiersWhenOn(definition);
  if (!tiers.length) return null;
  const fields = new Map(fieldsOf(npcSheetOf(definition)).filter((f) => f && typeof f.id === 'string').map((f) => [f.id, f]));
  return {
    options: tiers.map((t) => ({ id: t.id, label: t.label })),
    // Worked out and rolled for the level the GM asked for (tierRolls.js, 4b4a1); a blank box
    // leaves the field empty, and blank HP or defense leaves the token's own.
    build: (tierId, level, rng) => {
      const tier = tiers.find((t) => t.id === tierId) || tiers[0];
      const rolled = rollTier(tier, level, fields, NPC_LIMITS, rng);
      const data = tierDataOf(definition, tier, rolled, recompute);
      const number = (box) => ('value' in box ? box.value : null);
      const defense = number(rolled.defense);
      // Its token has what its sheet comes to, where the game says so, whatever the tier's own box has.
      return { tierId: tier.id, data, hp: number(rolled.hp), dv: sheetDefense(definition, data) || { melee: defense, ranged: defense } };
    },
  };
};

/**
 * A system's NPC tiers, or none while it has NPC tiers turned off (3b6c): GENERATE_SHEET then
 * makes an untiered sheet, and the browser, sent no tiers, offers no picker. The tiers stay in
 * the definition for when the part is turned back on.
 */
const tiersWhenOn = (definition) => (partOn(definition, 'npc_tiers') ? tiersOf(definition) : []);

/** A system's house rules as the GAME tab offers them: each with whether it is on now. */
const houseRuleList = (definition, on) => houseRulesOf(definition).map((r) => ({
  id: r.id, name: r.name, description: typeof r.description === 'string' ? r.description : '', starts: r.starts === true, on: on.has(r.id),
}));

/** What the browser draws a sheet from: no formulas, lookups or rule names. `on` is its house rules on. */
const renderOf = (id, definition, on = new Set()) => ({
  id,
  name: definition.name,
  // The terms this system renamed, every form filled in. A term it left alone is absent, so
  // each place keeps the text it shows today.
  words: ownWords(definition),
  parts: definition.parts || {},
  // SETUP: NO HEALTH. Its tokens have none to draw, though the part is on (their conditions still show in HEALTH).
  ...(definition.core?.health?.model === 'none' ? { no_health: true } : {}),
  // The building types and catalogues it renamed or turned off (buildings.js).
  buildings: ownBuildings(definition),
  // Its own money (currencies.js): empty for a system with the app's single money.
  currencies: currenciesOf(definition),
  // Whether the bank window's celebrations run (bank.js): off unless the system turns them on.
  bank: bankOf(definition),
  // The unit its ruler reads distances in (core.js distanceOf): feet unless it chose another.
  distance: distanceOf(definition),
  derived: (Array.isArray(definition.derived) ? definition.derived : []).map((d) => d.id),
  // A ranked stat drawn as its rank picker (7f1c1).
  sheet: withRankFields(definition, effectiveSheet(definition)),
  npc: {
    // Null when NPCs use the character sheet.
    sheet: definition.npc && definition.npc.sheet ? withRankFields(definition, npcSheetOf(definition)) : null,
    tiers: tiersWhenOn(definition).map((t) => ({ id: t.id, label: t.label })),
  },
  house_rules: houseRuleList(definition, on),
  // When health runs out (8c3), as the sheet's DYING box says it; null without the rule.
  dying: dyingShown(definition),
  // Luck (8c5a), as the sheet's strip offers it; null without the rule.
  luck: luckShown(definition),
  // Stress, sanity and the like (2026-12-23): null without any.
  gauges: gaugesShown(definition),
  // Its kinds of action and its moves (2026-12-16), for the sheet's ACTIONS tab.
  actions: actionsShown(definition),
  // Whether any class, feat or item gives a casting pool (9d3e), for the GAME tab's REFILL POOLS.
  ...(hasPools(definition) ? { casting: true } : {}),
  // Its own rolls (6b2a), only what a sheet needs to offer them: each one's name, the fields with a
  // die button for it, and the changes a player may pick with what they cost. How it rolls stays
  // on the server (tableRolls.js), as its formulas do.
  rolls: (Array.isArray(definition.rolls) ? definition.rolls : []).filter((r) => r && typeof r === 'object' && typeof r.id === 'string').map((r) => ({
    id: r.id,
    label: typeof r.label === 'string' && r.label.trim() ? r.label : r.id,
    fields: fieldsRolledBy(definition, r),
    // Its changes are every HIT's (2026-12-29).
    ...(r.hits === true ? { hits: true } : {}),
    // A change keeping the highest or lowest die says so (Advantage, Disadvantage): the chooser offers those as one
    // choice, with a STRAIGHT ROLL, as two picked together only cancel out (the user, 2026-11-17).
    changes: (Array.isArray(r.changes) ? r.changes : []).map((c) => ({ id: c.id, label: c.label,
      ...(c.extra && (c.extra.keep === 'highest' || c.extra.keep === 'lowest') ? { keep: c.extra.keep } : {}),
      ...(c.cost ? { cost: costShown(definition, c.cost) } : {}) })),
  })),
  // The conditions that pick a roll's change by themselves (2026-12-29): none, nothing said.
  ...((picking) => (picking.length ? { condition_changes: picking } : {}))(conditionChangesShown(conditionsOf(definition))),
  // Its lists to pick from (7a3a): names, options and features in words, never a formula.
  choices: choicesShown(definition),
  // How a sheet rests (R3a): who finishes a called rest, and each rest by name, with whether the
  // recovery dice are spent at it.
  resting: restingShown(definition),
  // The guided new character (7c2): the steps to walk through, or null while it is off.
  creation: creationShown(definition),
  // The XP table (7d2a), for the meter on the sheet, or null where characters don't earn XP.
  levels: levelsShown(definition),
  // SPEND XP's price list (7f2a1), what each buys by name, or null where XP isn't spent.
  spend: spendsXp(definition) ? spendShown(definition) : null,
  // IMPROVE BY USE (7f3a1): the stats that improve, what marks them, and the rest they are rolled at; or null.
  improve: improvesBy(definition) ? improveShown(definition) : null,
  // Its items and slots (7e3b), for the GEAR tab's WEAR and ATTUNE, or null where it has none.
  items: itemsRenderedOf(definition),
  // Which of the GAME tab's switches this system has anything for (8a6b): SHOW ENCUMBRANCE where it counts encumbrance,
  // BAND CONDITIONS where a band (or the word past them) names a condition, APPLY CONDITION MODIFIERS where a condition is APPLIED,
  // CONDITION TURN EFFECTS where a condition has an EACH TURN (8a9c), PLAYERS CHANGE GEAR where it makes its own item types (G6a).
  switches: {
    encumbrance: encumbranceOf(definition) !== null, band_conditions: namesCondition(definition), applied_conditions: conditionsOf(definition).some((c) => c.applied),
    turn_effects: conditionsOf(definition).some((c) => Array.isArray(c.each_turn) && c.each_turn.length > 0),
    gear: ownTypes(definition),
    // APPLY DAMAGE and WORK IT OUT as the system says (8b5b), for the GAME tab's AS THE SYSTEM SAYS.
    damage: (({ apply, workOut }) => ({ apply, work_out: workOut }))(damageRulesOf(definition)),
  },
});

/**
 * What a change costs, as a sheet shows it (6b3a): the stat, its name, how much, which way, and the
 * stat's highest when it is added to, so the chooser can say what can't be paid before asking.
 */
const costShown = (definition, cost) => {
  const stat = (Array.isArray(definition.stats) ? definition.stats : []).flatMap((g) => (g && Array.isArray(g.stats) ? g.stats : []))
    .find((s) => s && s.id === cost.from);
  return {
    from: cost.from, amount: cost.amount, label: (stat && stat.label) || cost.from,
    ...(cost.adds ? { adds: true, ...(stat && Number.isFinite(stat.max) ? { max: stat.max } : {}) } : {}),
  };
};

/**
 * A published system, held as the game runs it: its house rules applied, by the table's `chosen` (rule -> on), and its
 * improvements as features, one at each level it comes at (8L1, improvements.js).
 */
const put = (id, publishedText, version, chosen = {}) => {
  const published = parse(publishedText);
  if (!published) { loaded.delete(id); return; }
  const on = houseRulesOn(published, chosen);
  const definition = withImprovements(withHouseRules(published, on));
  const meta = metaOf(definition);
  loaded.set(id, {
    name: definition.name, version: version || 0, published, definition, meta,
    render: renderOf(id, definition, on), tiers: tiersFor(definition, meta.recompute),
  });
};

/** The table's house-rule choices, every system's (houseRules.js choicesFrom reads one system's). cb(rows). */
const readChoices = (db, cb) => db.all(`SELECT key, value FROM global_settings WHERE key LIKE 'house_rule:%'`, [], (err, rows) => {
  if (err) console.error('[systems] Could not read house rules:', err.message);
  cb(err ? [] : rows);
});

/** Load every published system, and the built-in games' own conditions. cb(err, count). */
const load = (db, cb = () => {}) => {
  db.all('SELECT id, published, version FROM custom_systems WHERE published IS NOT NULL AND deleted_at IS NULL', [], (err, rows) => {
    if (err) { console.error('[systems] Could not load custom systems:', err.message); return cb(err); }
    readChoices(db, (choices) => {
      loaded.clear();
      for (const r of rows) put(r.id, r.published, r.version, choicesFrom(choices, r.id));
      loadTableConditions(db, () => cb(null, loaded.size));
    });
  });
};

/** Reload one system after it is published or deleted, or one of its house rules is switched. cb(err). */
const refresh = (db, id, cb = () => {}) => {
  db.get('SELECT published, version FROM custom_systems WHERE id = ? AND deleted_at IS NULL', [id], (err, row) => {
    if (err) return cb(err);
    if (!row || !row.published) { loaded.delete(id); return cb(null); }
    return readChoices(db, (choices) => {
      put(id, row.published, row.version, choicesFrom(choices, id));
      cb(null);
    });
  });
};

const meta = (id) => (loaded.has(id) ? loaded.get(id).meta : null);
const render = (id) => (loaded.has(id) ? loaded.get(id).render : null);
/** Every published system, for the picker, with the version that is running. */
const list = () => [...loaded.entries()].map(([id, s]) => ({ id, name: s.name, custom: true, version: s.version }))
  .sort((a, b) => a.name.localeCompare(b.name));

const tiers = (id) => (loaded.has(id) ? loaded.get(id).tiers : null);

/**
 * What the app calls `term` in `form` while `system` runs, for text the server writes (chat
 * lines, the dice log). A published custom system's own word, when it renamed the term;
 * otherwise `builtIn`, the text that place has always shown.
 */
const wordIn = (system, term, form, builtIn) => {
  const render = loaded.has(system) ? loaded.get(system).render : null;
  const word = render && render.words[term] ? render.words[term][form] : undefined;
  return typeof word === 'string' && word ? word : builtIn;
};

/**
 * Whether `part` of the app (parts.js PARTS: the bank, shops, vehicles...) is on while
 * `system` runs. Only a published custom system can turn one off; a built-in system, a draft and
 * an unknown id always answer on, so every place keeps today's own rule for whether it shows (CWN
 * alone has cyberware, and so on). Off only ever hides: nothing a part holds is deleted, so
 * turning it back on brings all of it back.
 */
const partIn = (system, part) => {
  if (!PARTS.includes(part)) throw new Error(`Not a part of the app: ${part}`);
  return loaded.has(system) ? partOn(loaded.get(system).definition, part) : true;
};

/**
 * Whether `system` has a building type (`kind` 'types') or shop catalogue ('catalogues'). Only a
 * published custom system can turn one off; every built-in system has all of them.
 */
const buildingIn = (system, kind, id) => (loaded.has(system) ? buildingOn(loaded.get(system).definition, kind, id) : true);

/** A published custom system's own name for a building type or catalogue, or null: the app's name stands. */
const buildingNameIn = (system, kind, id) => (loaded.has(system) ? buildingName(loaded.get(system).definition, kind, id) : null);

/**
 * A published custom system's currencies (currencies.js), the first the main one; empty for a
 * built-in system or one that defines none, which keep the app's single money.
 */
const currenciesIn = (system) => (loaded.has(system) ? currenciesOf(loaded.get(system).definition) : []);

/**
 * The currency a shop catalogue is priced in under `system` (buildings.js catalogueCurrency), as
 * currencies.js shapes it; null for a built-in system or one with no currencies of its own.
 */
const catalogueCurrencyIn = (system, catalogue) => {
  if (!loaded.has(system)) return null;
  const id = catalogueCurrency(loaded.get(system).definition, catalogue);
  return id ? currenciesIn(system).find((c) => c.id === id) || null : null;
};

/** A published system's health model (its core.health), or null: built-in systems have none here. */
const health = (id) => {
  const definition = loaded.has(id) ? loaded.get(id).definition : null;
  // With token health off a system has no health at all: the 'none' model, which takes no
  // damage and shows nothing (3b6d). Its own model stays in the definition for when it returns.
  if (definition && !partOn(definition, 'token_health')) return { model: 'none' };
  const core = definition && definition.core && typeof definition.core === 'object' ? definition.core : null;
  return core && core.health && typeof core.health === 'object' ? core.health : null;
};

templates.setCustomMeta(meta);
npcTiers.setCustomTiers(tiers);

/**
 * The conditions `system` offers for tokens (4e2a; conditions.js): a published custom system's own,
 * or, for a built-in system (and anything not loaded), the standard set as it stands and the
 * table's own from the GAME tab (tableConditions.js, 4e2c1), names and descriptions with no
 * modifiers, so a built-in game's rules don't change.
 */
const conditionsIn = (system) => conditionsOf(loaded.has(system)
  ? loaded.get(system).definition
  : { conditions: tableConditionsOf(system) });

/**
 * A published custom system's definition, for rules that read it whole (a rest, resting.js, 4f2b);
 * null for a built-in system, a draft or an unknown id. Read, never changed.
 */
const definitionOf = (system) => (loaded.has(system) ? loaded.get(system).definition : null);

/**
 * The conditions a published system has that a house rule switched off hides (4j2b): a token keeps
 * them, out of sight, until the rule is back on. Empty for any other system.
 */
const hiddenConditionsIn = (system) => {
  if (!loaded.has(system)) return new Set();
  const { published, definition } = loaded.get(system);
  const shown = new Set(conditionsOf(definition).map((c) => c.id));
  return new Set(conditionsOf(published).map((c) => c.id).filter((id) => !shown.has(id)));
};

/** A published system's house rules, each with whether the table has it on; empty for any other. */
const houseRulesIn = (system) => (loaded.has(system) ? loaded.get(system).render.house_rules : []);

module.exports = { load, refresh, meta, render, list, tiers, tiersFor, health, wordIn, partIn, buildingIn, buildingNameIn, currenciesIn, catalogueCurrencyIn, conditionsIn, hiddenConditionsIn, definitionOf, houseRulesIn, metaOf, renderOf, HEALTH_SHOWN_KEY };
