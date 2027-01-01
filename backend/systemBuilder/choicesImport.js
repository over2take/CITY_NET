// Filling one of a system's lists from a file (choices import 1; approved mockup
// docs/mockups/choices-import.html, 2026-10-28): the CHOICES page's IMPORT reads a table of options
// and their features against the draft and shows what would change; nothing here saves.
//
//   [options]
//   name, description, requires, die, swaps (its spells it may swap at a level up)
//   Ranger, "At home past the last road.", @dex >= 13, d10
//
//   [features]
//   option, feature, level, words, uses, refill, back, also, also back
//   Ranger, Favored Foe, 1, "Mark a quarry.", @wis, Long rest
//
// Matched by name, capitals and spaces at the ends aside: a name already in the list is updated, a
// new one is added, and nothing is deleted or renamed. A feature is found within its option by name,
// and by level too only when that option has the name at more than one level, in the list or in the
// file (ABILITY SCORE IMPROVEMENT at 4 and 8). An empty cell leaves that part as it is; `-` clears it.
// A levelled list's options take their die too (R1a: d10, or 10), and a list with a table to roll
// on, each option's roll (7a5b: 4, or a range, 4-5). Only words, levels, requirements, dice, table
// rolls and uses come from a file, with what an option gives (7c4e: gives, as Rope, 3x Rations, and money,
// as Gold: 3d6 * 10; Honor: 5, or bare in a system with the app's single money), and a class's levels for each improvement
// made ON EACH CLASS on LEVELS (8L2b: Ability Score Improvement: 4 8 12; Talent: every 2 from 2): modifiers, rolls, roll changes, the
// list a feature opens and an INCREASE (7d6a) stay as the builder has them. A row with a mistake is skipped and said, by its
// line, and the rest goes in (the user asked for the GM to be warned of each, 2026-10-28).
//
// In a game with KINDS OF ACTION (actionKinds.js) a feature also reads TAKES, a kind by its name; NONE and - clear it.
//
// The rows are read with the catalogue import's own splitter (quotes, tabs, Excel's semicolons). The
// result is the list as it would be, which the builder puts into the draft: saved with it, live on
// PUBLISH, through the version preview like any other change.

const { parse, references, NAME } = require('./expression');
const { LIMITS, choicesOf, levelNamesOf, namesOf, unlocksByLevelOf, tableOf, rollRangeOf } = require('./choices');
const { restIdsOf, restsOf } = require('./rests');
const { effectiveSheet, fieldsOf } = require('./sheet');
const { tablesOf } = require('./derived');
const { partOn } = require('./parts');
const { checkItems, parseItems, giftMoneyText, giftMoneyFrom, kitWords } = require('./creation');
const { LIMITS: LEARN_LIMITS } = require('./learns');
const { backFrom, alsoFrom, alsoParts, usesMade } = require('./usesBack');
const { splitRow, delimiterOf, stripBom } = require('../shops/catalogueParse');
const { TAKES, takesHeads, takesFrom, writeTakes } = require('./actionKinds');
const { classImprovementsOf, improvementsText, improvementsFrom } = require('./improvements');

/** The most a file may be, in bytes: a few hundred options and features with room to spare. */
const MAX_BYTES = 200_000;
/** The columns each part reads; the first ones named are required. */
const COLUMNS = {
  options: { required: ['name'], read: ['name', 'description', 'requires', 'die', 'roll', 'gives', 'money', 'improvements', 'swaps'] },
  features: { required: ['option', 'feature'], read: ['option', 'feature', 'level', 'words', 'uses', 'refill', 'back', 'also', 'also back'] },
};
/** What a cell says to clear its part. */
const CLEAR = '-';

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);
const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
/**
 * Words that differ only in spacing are the same: a cell is trimmed and can't hold a line break, so
 * a list downloaded and imported back keeps its words as they were.
 */
const sameWords = (a, b) => String(a).replace(/\s+/g, ' ').trim() === String(b).replace(/\s+/g, ' ').trim();
const nameKey = (option, feature) => `${String(option).trim().toLowerCase()}|${String(feature).trim().toLowerCase()}`;
/** A feature's level: 1 when it has none, as the builder shows it. */
const atOf = (f) => (Number.isInteger(f.at) ? f.at : 1);

/** An id from a name, free in `taken`, which it is then added to: `Favored Foe` is favored_foe, then favored_foe_2. */
const idFrom = (name, taken) => {
  let base = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  if (!/^[a-z]/.test(base)) base = `x_${base}`.replace(/_+$/, '');
  base = base.slice(0, 50);
  let id = base;
  for (let n = 2; taken.has(id) || !NAME.test(id); n += 1) id = `${base}_${n}`;
  taken.add(id);
  return id;
};

/**
 * The rests a file may name for a refill, by name or id: those the system offers, and by id one it
 * has turned off (a feature may still name it, as the builder allows).
 */
const refillsOf = (definition) => {
  const offered = restsOf(definition);
  const ids = restIdsOf(definition);
  return {
    find: (written) => (offered.find((r) => same(r.id, written) || same(r.name, written))
      ?? [...ids].map((id) => ({ id })).find((r) => same(r.id, written)) ?? { id: null }).id,
    names: offered.map((r) => r.name).join(', ') || 'none',
  };
};

/**
 * What's wrong with a formula a file gives, or null: one that doesn't read, or names something the
 * system hasn't got (@dexx). `known` holds every name a sheet can read, levels included.
 */
const formulaProblem = (text, known, isTable) => {
  let tree;
  try { tree = parse(text, isTable); } catch (e) { return e.message; }
  const unknown = [...references(tree).fields].find((n) => !known.has(n));
  return unknown ? `@${unknown} isn't one of this system's names` : null;
};

/**
 * The rows of a file by part, each with its line and its cells by column; the problems with whole
 * parts (a missing column, a part this doesn't read) as skipped lines; and notes about columns.
 */
const rowsOf = (text, levelled, many, ownLevels = levelled, rolled = false, banked = true, improving = false, also = []) => {
  const readIn = (name) => [...COLUMNS[name].read, ...(name === 'features' ? also : [])];
  const delimiter = delimiterOf(text);
  const rows = { options: [], features: [] };
  const skipped = [];
  const notes = [];
  let part = null;
  let columns = null;
  let ignoring = false;
  text.split(/\r\n|\r|\n/).forEach((raw, i) => {
    const line = i + 1;
    if (!raw.trim() || raw.trim().startsWith('#')) return;
    const opened = /^\s*\[\s*([a-z0-9_]+)\s*\]\s*$/i.exec(raw);
    if (opened) {
      part = opened[1].toLowerCase();
      columns = null;
      ignoring = !COLUMNS[part];
      if (ignoring) skipped.push({ line, message: `[${opened[1]}] isn't read here: a file has [options] and [features]` });
      return;
    }
    if (ignoring) return;
    if (!part) { skipped.push({ line, message: 'Before [options] or [features], so nothing knows what it is' }); return; }
    const { cells, closed } = splitRow(raw, delimiter);
    if (!closed) { skipped.push({ line, message: 'A quote is opened and never closed' }); return; }
    if (!columns) {
      const named = cells.map((c) => c.trim().toLowerCase());
      const missing = COLUMNS[part].required.filter((c) => !named.includes(c));
      if (missing.length) {
        skipped.push({ line, message: `[${part}] needs ${missing.map((c) => `a ${c} column`).join(' and ')}: its first line names the columns (${readIn(part).join(', ')})` });
        ignoring = true;
        return;
      }
      columns = named;
      for (const c of named.filter((x) => x && !readIn(part).includes(x))) notes.push({ line, message: `The ${c} column isn't read: only ${readIn(part).join(', ')}` });
      if (part === 'features' && named.includes('level') && !levelled) notes.push({ line, message: `${many} has no levels, so the level column is ignored` });
      if (part === 'options' && named.includes('die') && !ownLevels) notes.push({ line, message: `${many} isn't levelled, so the die column is ignored` });
      if (part === 'options' && named.includes('roll') && !rolled) notes.push({ line, message: `${many} has no table to roll on, so the roll column is ignored` });
      if (part === 'options' && named.includes('money') && !banked) notes.push({ line, message: 'This system has the BANK part off, so the money column is ignored' });
      if (part === 'options' && named.includes('improvements') && !improving) notes.push({ line, message: ownLevels ? 'This system has no improvement ON EACH CLASS, made on LEVELS, so the improvements column is ignored' : `${many} isn't levelled, so the improvements column is ignored` });
      return;
    }
    const cols = columns;
    rows[part].push({ line, get: (c) => { const j = cols.indexOf(c); return j < 0 ? '' : (cells[j] ?? '').trim(); } });
  });
  return { rows, skipped, notes };
};

/**
 * A file read against list `listId` of `definition`, nothing changed: `{ ok: false, error }` when it
 * can't be read at all, else `{ ok: true, list, added, changed, same, skipped, notes, changes }`:
 * the list as it would be; what is new (options, features) and what changes (with each part from and
 * to); how many rows change nothing; each line skipped and why; what is good to know; and how many
 * changes in all.
 */
const readChoicesFile = (definition, listId, input) => {
  const source = choicesOf(definition).find((c) => c.id === listId);
  if (!source) return { ok: false, error: 'No such list' };
  if (typeof input !== 'string' || !input.trim()) return { ok: false, error: 'Nothing to read' };
  if (Buffer.byteLength(input, 'utf8') > MAX_BYTES) return { ok: false, error: `That is more than ${MAX_BYTES / 1000} KB. Split it into smaller files.` };

  const next = JSON.parse(JSON.stringify(source));
  next.options = list(next.options).filter((o) => isPlainObject(o) && typeof o.id === 'string');
  // A level column wherever features unlock at a level: a levelled list, one everyone has, or one
  // following the level of what opened it (7a5d).
  const levelled = unlocksByLevelOf(definition).has(next.id);
  const many = (next.many || next.id).toUpperCase();
  // A die only where the list has levels of its own (a class), not one it follows.
  const ownLevels = next.levelled === true;
  // A roll only where the list has a table to roll on (7a5b).
  const table = tableOf(next);
  const banked = partOn(definition, 'bank');
  // Improvements (8L2b): a class's levels for each made ON EACH CLASS on LEVELS.
  const improving = ownLevels && classImprovementsOf(definition).length > 0;
  const { rows, skipped, notes } = rowsOf(stripBom(input), levelled, many, ownLevels, !!table, banked, improving, takesHeads(definition));
  const added = { options: [], features: [] };
  const changed = { options: [], features: [] };
  let unchanged = 0;

  // Ids already used anywhere a new one could clash: options and features (one set across the
  // system), lists, and what formulas read (an option's level reads as @<id>_level).
  const taken = new Set();
  for (const c of choicesOf(definition)) {
    taken.add(c.id);
    for (const o of list(c.options).filter(isPlainObject)) {
      taken.add(o.id);
      for (const f of list(o.features).filter(isPlainObject)) taken.add(f.id);
    }
  }
  const sheetNames = fieldsOf(effectiveSheet(definition)).filter((f) => f && typeof f.id === 'string').map((f) => f.id);
  for (const n of [...namesOf(definition).keys(), ...sheetNames]) { taken.add(n); taken.add(n.replace(/_level$/, '')); }
  const tables = tablesOf(isPlainObject(definition.lookups) ? definition.lookups : undefined);
  const isTable = (name) => Object.prototype.hasOwnProperty.call(tables, name);
  const rests = refillsOf(definition);
  /** Every name a formula may read, with the list as it is becoming (a new option's level too). */
  const backNames = { known: (n) => known().has(n), refused: (n) => `@${n}: no stat or formula is called that` };
  const known = () => {
    const withNext = { ...definition, choices: choicesOf(definition).map((c) => (c.id === listId ? next : c)) };
    return new Set([...namesOf(withNext).keys(), ...levelNamesOf(withNext), ...sheetNames]);
  };
  const skip = (line, message) => skipped.push({ line, message });
  const clearing = (v) => v === CLEAR;

  // OPTIONS first, so features can name an option the same file adds.
  for (const row of rows.options) {
    const name = row.get('name');
    const description = row.get('description');
    const requires = row.get('requires');
    // A die as d10 or 10, read only in a levelled list; '-' takes it away.
    const dieText = ownLevels ? row.get('die') : '';
    const dieMatch = /^d?(\d+)$/i.exec(dieText);
    const die = dieMatch ? Number(dieMatch[1]) : null;
    // A roll as 4 or 4-5, within the table's dice; '-' takes it away.
    const rollText = table ? row.get('roll') : '';
    const range = rollRangeOf(rollText);
    const roll = range ? (range[0] === range[1] ? `${range[0]}` : `${range[0]}-${range[1]}`) : null;
    if (!name || clearing(name)) { skip(row.line, 'No name'); continue; }
    const swapsText = row.get('swaps');
    if (swapsText && !clearing(swapsText) && !(/^\d+$/.test(swapsText) && Number(swapsText) >= 1 && Number(swapsText) <= LEARN_LIMITS.count)) {
      skip(row.line, `${name}: swaps is a number from 1 to ${LEARN_LIMITS.count}, not ${swapsText}`); continue;
    }
    if (dieText && !clearing(dieText) && (die === null || die < LIMITS.dieLeast || die > LIMITS.dieMost)) {
      skip(row.line, `${name}: die: a die like d10, ${LIMITS.dieLeast} to ${LIMITS.dieMost} sides`); continue;
    }
    if (rollText && !clearing(rollText) && (!range || range[0] < table.low || range[1] > table.high)) {
      skip(row.line, `${name}: roll: a roll from ${table.low} to ${table.high}, or a range like ${table.low}-${table.low + 1}`); continue;
    }
    // What it gives (7c4e): items as a kit's, and money per currency; '-' takes either away.
    const givesText = row.get('gives');
    const items = givesText && !clearing(givesText) ? parseItems(givesText) : null;
    if (items) {
      const wrong = [];
      checkItems(items, 'gives', wrong);
      if (wrong.length) { skip(row.line, `${name}: gives: ${wrong[0].message}`); continue; }
    }
    const moneyCell = banked ? row.get('money') : '';
    const readMoney = moneyCell && !clearing(moneyCell) ? giftMoneyFrom(definition, moneyCell) : null;
    if (readMoney && readMoney.error) { skip(row.line, `${name}: money: ${readMoney.error}`); continue; }
    // Where this class gives each improvement (8L2b); '-' takes them all away.
    const improvementsCell = improving ? row.get('improvements') : '';
    const readImprovements = improvementsCell && !clearing(improvementsCell) ? improvementsFrom(definition, improvementsCell) : null;
    if (readImprovements && readImprovements.error) { skip(row.line, `${name}: improvements: ${readImprovements.error}`); continue; }
    if (name.length > LIMITS.label) { skip(row.line, `${name.slice(0, 20)}…: a name is ${LIMITS.label} characters at most`); continue; }
    if (description.length > LIMITS.description) { skip(row.line, `${name}: the description is longer than ${LIMITS.description} characters`); continue; }
    if (requires && !clearing(requires)) {
      const wrong = formulaProblem(requires, known(), isTable);
      if (wrong) { skip(row.line, `${name}: requires: ${wrong}`); continue; }
    }
    const matches = next.options.filter((o) => same(o.label ?? '', name));
    if (matches.length > 1) { skip(row.line, `${name}: ${many} has ${matches.length} options called that; rename one in the builder first`); continue; }
    const option = matches[0];
    if (!option) {
      if (next.options.length >= LIMITS.options) { skip(row.line, `${name}: ${many} has ${LIMITS.options} options, the most a list holds`); continue; }
      const made = { id: idFrom(name, taken), label: name, features: [] };
      if (description && !clearing(description)) made.description = description;
      if (requires && !clearing(requires)) made.requires = requires;
      if (die !== null) made.die = die;
      if (swapsText && !clearing(swapsText)) made.swaps = Number(swapsText);
      if (roll !== null) made.roll = roll;
      if (readImprovements && Object.keys(readImprovements.placed).length) made.improvements = readImprovements.placed;
      if ((items && items.length) || (readMoney && Object.keys(readMoney.money).length)) {
        made.gives = { ...(items && items.length ? { items } : {}), ...(readMoney && Object.keys(readMoney.money).length ? { money: readMoney.money } : {}) };
      }
      next.options.push(made);
      added.options.push({ line: row.line, option: name, ...(made.requires ? { requires: made.requires } : {}), ...(made.die ? { die: `d${made.die}` } : {}), ...(made.roll ? { roll: made.roll } : {}) });
      continue;
    }
    const parts = [];
    for (const [key, value] of [['description', description], ['requires', requires]]) {
      if (!value) continue;
      const to = clearing(value) ? '' : value;
      const from = typeof option[key] === 'string' ? option[key] : '';
      if (sameWords(from, to)) continue;
      parts.push({ part: key, from, to });
      if (to) option[key] = to; else delete option[key];
    }
    if (dieText) {
      const from = Number.isInteger(option.die) ? `d${option.die}` : '';
      const to = clearing(dieText) ? '' : `d${die}`;
      if (from !== to) {
        parts.push({ part: 'die', from, to });
        if (to) option.die = die; else delete option.die;
      }
    }
    if (swapsText) {
      const from = Number.isInteger(option.swaps) ? String(option.swaps) : '';
      const to = clearing(swapsText) ? '' : String(Number(swapsText));
      if (from !== to) {
        parts.push({ part: 'swaps', from, to });
        if (to) option.swaps = Number(to); else delete option.swaps;
      }
    }
    if (rollText) {
      const from = typeof option.roll === 'string' ? option.roll : '';
      const to = clearing(rollText) ? '' : roll;
      if (from !== to) {
        parts.push({ part: 'roll', from, to });
        if (to) option.roll = to; else delete option.roll;
      }
    }
    const gives = isPlainObject(option.gives) ? { ...option.gives } : {};
    if (givesText) {
      const from = kitWords(gives);
      const to = clearing(givesText) ? '' : kitWords({ items });
      if (from !== to) {
        parts.push({ part: 'gives', from, to });
        if (to) gives.items = items; else delete gives.items;
      }
    }
    if (moneyCell) {
      const from = giftMoneyText(definition, gives.money);
      const to = clearing(moneyCell) ? '' : giftMoneyText(definition, readMoney.money);
      if (from !== to) {
        parts.push({ part: 'money', from, to });
        if (to) gives.money = readMoney.money; else delete gives.money;
      }
    }
    if (improvementsCell) {
      const from = improvementsText(definition, option.improvements);
      const to = clearing(improvementsCell) ? '' : improvementsText(definition, readImprovements.placed);
      if (from !== to) {
        parts.push({ part: 'improvements', from, to });
        if (to) option.improvements = readImprovements.placed; else delete option.improvements;
      }
    }
    if (parts.some((p) => p.part === 'gives' || p.part === 'money')) {
      if (Object.keys(gives).length) option.gives = gives; else delete option.gives;
    }
    if (parts.length) changed.options.push({ line: row.line, option: option.label, parts });
    else unchanged += 1;
  }

  // The names an option has at more than one level, in the list or in this file: those are found by
  // level. A name once in each is one feature, which a new level moves.
  const inList = new Map();
  const inFile = new Map();
  const noteLevel = (levels, key, at) => { if (!levels.has(key)) levels.set(key, new Set()); levels.get(key).add(at); };
  if (levelled) {
    for (const o of next.options) for (const f of list(o.features).filter(isPlainObject)) noteLevel(inList, nameKey(o.label ?? '', f.label ?? ''), atOf(f));
    for (const row of rows.features) {
      const at = Number(row.get('level'));
      if (row.get('level') && Number.isInteger(at)) noteLevel(inFile, nameKey(row.get('option'), row.get('feature')), at);
    }
  }
  const repeats = (key) => (inList.get(key)?.size ?? 0) > 1 || (inFile.get(key)?.size ?? 0) > 1;
  const addedHere = new Set();

  for (const row of rows.features) {
    const optionName = row.get('option');
    const name = row.get('feature');
    const words = row.get('words');
    const uses = row.get('uses');
    const refill = row.get('refill');
    const backCell = row.get('back');
    const alsoOf = (had, refillTo) => alsoFrom(row.get('also'), row.get('also back'), had, refillTo, { clear: CLEAR, names: backNames, rests });
    const levelText = levelled ? row.get('level') : '';
    if (!optionName || !name || clearing(name)) { skip(row.line, 'Needs an option and a feature'); continue; }
    const options = next.options.filter((o) => same(o.label ?? '', optionName));
    if (!options.length) { skip(row.line, `${optionName}: no option of that name in ${many} or in [options]`); continue; }
    if (options.length > 1) { skip(row.line, `${optionName}: ${many} has ${options.length} options called that; rename one in the builder first`); continue; }
    const option = options[0];
    option.features = list(option.features);
    if (name.length > LIMITS.label) { skip(row.line, `${name.slice(0, 20)}…: a name is ${LIMITS.label} characters at most`); continue; }
    if (words.length > LIMITS.description) { skip(row.line, `${name}: the words are longer than ${LIMITS.description} characters`); continue; }
    let level;
    if (levelText) {
      level = Number(levelText);
      if (!/^\d+$/.test(levelText) || level < 1 || level > LIMITS.level) { skip(row.line, `${name}: level: a whole number from 1 to ${LIMITS.level}`); continue; }
    }
    if (uses && !clearing(uses)) {
      const wrong = formulaProblem(uses, known(), isTable);
      if (wrong) { skip(row.line, `${name}: uses: ${wrong}`); continue; }
    }
    let rest = null;
    if (refill && !clearing(refill)) {
      rest = rests.find(refill);
      if (!rest) { skip(row.line, `${name}: refill: "${refill}" isn't one of this system's rests (${rests.names})`); continue; }
    }

    const named = option.features.filter((f) => isPlainObject(f) && same(f.label ?? '', name));
    const byLevel = levelled && repeats(nameKey(option.label ?? '', name));
    if (byLevel && level === undefined) { skip(row.line, `${name}: ${option.label} has more than one, so say which level`); continue; }
    const feature = byLevel ? named.find((f) => atOf(f) === level) : named[0];
    const taking = takesFrom(definition, row.get(TAKES), feature && feature.takes);
    if (taking.problem) { skip(row.line, `${name}: ${taking.problem}`); continue; }

    if (!feature) {
      if (option.features.length >= LIMITS.features) { skip(row.line, `${name}: ${option.label} has ${LIMITS.features} features, the most an option holds`); continue; }
      const count = uses && !clearing(uses) ? uses : null;
      if (rest && !count) { skip(row.line, `${name}: a refill needs uses`); continue; }
      const gives = backFrom(backCell, null, rest, { clear: CLEAR, names: backNames });
      if (gives.problem) { skip(row.line, `${name}: ${gives.problem}`); continue; }
      const other = alsoOf(null, rest);
      if (other.problem) { skip(row.line, `${name}: ${other.problem}`); continue; }
      const made = { id: idFrom(name, taken), label: name };
      // Level 1 is stored as no level, as the builder writes it.
      if (levelled && level > 1) made.at = level;
      if (words && !clearing(words)) made.text = words;
      if (count) made.uses = usesMade(count, rest, gives.back, other.also);
      writeTakes(definition, made, taking.takes);
      option.features.push(made);
      if (levelled) option.features.sort((a, b) => atOf(a) - atOf(b));
      added.features.push({ line: row.line, option: option.label, feature: name, ...(levelled ? { level: atOf(made) } : {}), ...(made.uses ? { uses: made.uses.count, ...(rest ? { refill: rest } : {}) } : {}) });
      const before = named.filter((f) => !addedHere.has(f.id));
      if (before.length) notes.push({ line: row.line, message: `${option.label} already has ${name} at level ${before.map(atOf).join(', ')}: this one is added beside it, at level ${atOf(made)}, not moved` });
      addedHere.add(made.id);
      continue;
    }

    if (uses && !clearing(uses) && feature.spends !== undefined) { skip(row.line, `${name}: it spends something else, set in the builder, so it has no uses of its own`); continue; }
    const parts = [];
    const set = (part, from, to, write) => { if (from !== to) { parts.push({ part, from, to }); write(to); } };
    if (levelled && level !== undefined) set('level', atOf(feature), level, (to) => { if (to > 1) feature.at = to; else delete feature.at; });
    const text = typeof feature.text === 'string' ? feature.text : '';
    if (words && !sameWords(text, clearing(words) ? '' : words)) set('words', text, clearing(words) ? '' : words, (to) => { if (to) feature.text = to; else delete feature.text; });
    const had = isPlainObject(feature.uses) ? feature.uses : null;
    const count = !uses ? (had ? had.count : null) : clearing(uses) ? null : uses;
    // Uses cleared take their refill with them, unless the row names one.
    const refillTo = !refill ? (count && had && typeof had.refill === 'string' ? had.refill : null) : clearing(refill) ? null : rest;
    if (refillTo && !count) { skip(row.line, `${name}: a refill needs uses`); continue; }
    const hadBack = had && typeof had.back === 'string' ? had.back : '';
    const gives = backFrom(backCell, hadBack || null, refillTo, { clear: CLEAR, names: backNames });
    if (gives.problem) { skip(row.line, `${name}: ${gives.problem}`); continue; }
    const hadAlso = had && isPlainObject(had.also) ? had.also : null;
    const other = alsoOf(hadAlso, refillTo);
    if (other.problem) { skip(row.line, `${name}: ${other.problem}`); continue; }
    if (uses) set('uses', had ? String(had.count) : '', count ?? '', () => {});
    if (refill) set('refill', had && typeof had.refill === 'string' ? had.refill : '', count ? refillTo ?? '' : '', () => {});
    set('back', hadBack, gives.back ?? '', () => {});
    parts.push(...alsoParts(hadAlso, count ? other.also : null));
    if (count) feature.uses = usesMade(count, refillTo, gives.back, other.also);
    else delete feature.uses;
    const took = writeTakes(definition, feature, taking.takes);
    if (took) parts.push(took);
    if (levelled && parts.some((p) => p.part === 'level')) option.features.sort((a, b) => atOf(a) - atOf(b));
    if (parts.length) changed.features.push({ line: row.line, option: option.label, feature: feature.label, parts });
    else unchanged += 1;
    const keeps = [['modifiers', 'its modifiers'], ['rolls', 'the rolls it gives'], ['changes', 'the roll changes it allows'], ['choice', 'the list it opens'], ['first', 'being for their first only'], ['later', 'being for a later one only'], ['from_level', 'the character level it waits for'], ['resistances', 'its resistances'], ['pool', 'its casting pool'], ['spends', 'what it spends'], ['puts_on', 'the condition it puts on'], ['learns', 'the spells it teaches']]
      .filter(([k]) => (Array.isArray(feature[k]) ? feature[k].length : feature[k] !== undefined)).map(([, words2]) => words2);
    if (keeps.length) notes.push({ line: row.line, message: `${option.label} · ${feature.label} keeps ${keeps.join(', ')}, set in the builder` });
  }

  const changes = added.options.length + added.features.length + changed.options.length + changed.features.length;
  skipped.sort((a, b) => a.line - b.line);
  notes.sort((a, b) => a.line - b.line);
  return { ok: true, list: next, added, changed, same: unchanged, skipped, notes, changes };
};

// The helpers ITEMS' import (itemsImport.js, 8aL3a) reads its file with too.
module.exports = { readChoicesFile, MAX_BYTES, CLEAR, idFrom, same, sameWords, refillsOf, formulaProblem };
