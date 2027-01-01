// Filling a system's items from a file (8aL3a; approved mockup docs/mockups/items-layout.html, 2026-11-14): the ITEMS
// tab's IMPORT reads a table of items and their features against the draft and shows what would change; nothing here
// saves. The file is made from the system it comes from (the user's call): a section per type, headed by that type's
// own columns, then what every item has:
//
//   [weapons]
//   name, damage, range, ammo, weight, price, grade, needs, cost, words
//   Pistol, 2d6 + @grace_mod, 30 m, 6, 2, 200, LIGHT, worn, , "A snub revolver."
//
//   [features]
//   item, feature, words, uses, refill, back, also, also back
//   Boots of Quiet, Quiet Step, "Move without a sound.", 1, Long rest
//
// A section is a type by its id or its name; a column is one of its columns by name or id. COST is read only where the
// system has an install, and NEEDS says WORN, CARRIED, or one of its slots or installs by name. Matched by name,
// capitals and spaces at the ends aside, as CHOICES' import and the shops match: a name already there is updated (and
// made the section's type, keeping the values both types have), a new one added, nothing deleted or renamed. An empty
// cell leaves that part as it is; `-` clears it. A row with a mistake is skipped and said, by its line, and the rest
// goes in. What a feature does beyond words, uses and a rest stays as the builder has it.
//
// In a game with types of its own (8a7a3b2; decided 2026-11-21), each section also reads PRICE, an item's own (only for a
// type with no column of that name, which holds it otherwise), and IN SHOPS, yes or no; and (9d3e) BUY BACK, yes or no, - for its
// type's.
//
// ITEMS NEEDED (9d6d) is the game's items by name, ; between, each with x and how many (1 unsaid) and USED where a use
// takes them (USED UP read too): "Sulfur Pinch x1 used; Silver Mirror". An item made in the same file is known from its row on.
//
// A spell (9d6e1b; approved mockup class-spell-hit) also reads ROLLS TO HIT (class, own or no), HIT MODIFIER, DC (class or
// own), DC MODIFIER and OWN DC; - clears one, and a spell said nothing is as it was before.
//
// An item of a type with a HEALING column (2026-12-15) also reads HEALS: one, each or split; - and unsaid, one. And (2026-12-29, castHigher.js)
// `temporary` (yes or no), `every` where it has PER LEVEL ABOVE, and `targets` and `targets more` on a spell.
//
// In a game with KINDS OF ACTION (actionKinds.js), each item and feature also reads TAKES: a kind by its name; NONE, whatever the item's
// type takes; - for its type's.
//
// An item of a type that can attack also reads ATTACKS (attackWays.js): melee or ranged; - for its type's.
//
// The rows are read with the catalogue import's own splitter (quotes, tabs, Excel's semicolons), as CHOICES' are.

const { LIMITS: CHOICE_LIMITS, choicesOf, namesOf } = require('./choices');
const { diceKnown } = require('./castMod');
const { skillHitProblem, skillHitKept } = require('./skillHit');
const { LIMITS, slotsOf, installsOf } = require('./items');
const { typesOf, ownTypes, typeNamed, valueProblem, MOST_PRICE, CASTS } = require('./itemTypes');
const { checkSpellCasting } = require('./spellHit');
const { HOWS, canHeal } = require('./healing');
const { TAKES, takesHeads, takesFrom, writeTakes } = require('./actionKinds');
const { attacksHeads, playsFrom, writePlays } = require('./attackWays');
const { CRITICAL, criticalHeads, writeCritical } = require('./criticals');
const { ARMOR_COUNTS, armorHeads, armorCellProblem, writeArmorCounts } = require('./armorTakes');
const { higherHeads, higherFrom, writeHigher } = require('./castHigher');
const { backFrom, alsoFrom, alsoParts, usesMade } = require('./usesBack');
const { idFrom, same, sameWords, refillsOf, formulaProblem, CLEAR, MAX_BYTES } = require('./choicesImport');
const { tablesOf } = require('./derived');
const { splitRow, delimiterOf, stripBom } = require('../shops/catalogueParse');

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);
const FEATURE_COLUMNS = ['item', 'feature', 'words', 'uses', 'refill', 'back', 'also', 'also back'];

/** Whether a type has a column called price, by name or id: then it holds the price, and no own PRICE is read (8a7a3b2). */
const pricedByColumn = (type) => type.columns.some((c) => same(c.id, 'price') || same(c.label || '', 'price'));
/** What an item section reads for the shops (8a7a3b2), in a game with types of its own: its own price, IN SHOPS. */
const shopColumnsOf = (type, own) => (own ? [...(pricedByColumn(type) ? [] : ['price']), 'in shops', 'buy back'] : []);
/** The columns an item section reads: its type's, then what every item has (COST only where an install is). */
/**
 * The head of what installing an item costs (9d3b2): INSTALL COST, always read; COST too, but in a type with a COST column of
 * its own (a spell's), whose cells are that column's.
 */
const INSTALL_COST = 'install cost';
const ownCost = (type) => type.columns.some((c) => (c.label || c.id).toLowerCase() === 'cost');
const installHeads = (type) => (ownCost(type) ? [INSTALL_COST] : ['cost', INSTALL_COST]);
/** A spell's hit and DC (9d6e1b): its type's lines read these, a type cast from the casting pools. */
const SPELL_HEADS = ['rolls to hit', 'hit modifier', 'dc', 'dc modifier', 'own dc'];
const spellColumnsOf = (type) => (CASTS.includes(type.cast) ? SPELL_HEADS : []);
/** Who a HEALING item heals (2026-12-15), unless a column of its own has the name. */
const HEALS = 'heals';
const healHeads = (type) => (type.columns.some((c) => c.kind === 'heal') && !type.columns.some((c) => same(c.label || c.id, HEALS)) ? [HEALS] : []);
const takesColumnsOf = (definition, type) => takesHeads(definition, type.columns.map((c) => c.label || c.id));
const itemColumnsOf = (definition, type, installs, own) => [...type.columns.map((c) => (c.label || c.id).toLowerCase()), ...shopColumnsOf(type, own), ...spellColumnsOf(type), ...healHeads(type), ...higherHeads(definition, type), ...takesColumnsOf(definition, type), ...attacksHeads(type), ...criticalHeads(definition, type), ...armorHeads(definition, type), 'needs', ...(installs ? installHeads(type) : []), 'words'];

/** A spell's hit and DC as a file says them (9d6e1b): "class +8", "own", "no"; "class", "own"; blank for unsaid. */
const sign = (n) => (n >= 0 ? `+${n}` : String(n));
const hitWords = (h) => (!isPlainObject(h) ? '' : h.from === 'none' ? 'no' : `${h.from}${Number.isInteger(h.mod) && h.mod ? ` ${sign(h.mod)}` : ''}`);
const dcWords = (d) => (!isPlainObject(d) ? '' : d.from === 'own' ? `own ${d.formula ?? ''}`.trim() : `class${Number.isInteger(d.mod) && d.mod ? ` ${sign(d.mod)}` : ''}`);
const HIT_WORDS = { class: 'class', own: 'own', no: 'none', none: 'none' };

/**
 * A row's spell columns over what an item had (9d6e1b): { hit, dc } as they would be (undefined: none said), or { problem }.
 * A blank cell leaves its part; - clears it. A modifier or an OWN DC said alone keeps where it comes from.
 */
const spellFrom = (row, had, clearing) => {
  const cell = (k) => row.get(k) || '';
  let hit = isPlainObject(had.spell_hit) ? { ...had.spell_hit } : undefined;
  let dc = isPlainObject(had.spell_dc) ? { ...had.spell_dc } : undefined;
  const rolls = cell('rolls to hit');
  if (rolls) {
    if (clearing(rolls)) hit = undefined;
    else if (!HIT_WORDS[rolls.toLowerCase()]) return { problem: `rolls to hit is class, own or no, not ${rolls}` };
    else hit = { ...(hit || {}), from: HIT_WORDS[rolls.toLowerCase()] };
  }
  const mod = cell('hit modifier');
  if (mod) {
    if (clearing(mod)) { if (hit) delete hit.mod; }
    else if (!/^[+-]?\d+$/.test(mod)) return { problem: `hit modifier is a whole number, like +2, not ${mod}` };
    else hit = { from: 'class', ...(hit || {}), mod: Number(mod) };
  }
  const from = cell('dc');
  if (from) {
    if (clearing(from)) dc = undefined;
    else if (!['class', 'own'].includes(from.toLowerCase())) return { problem: `dc is class or own, not ${from}` };
    else dc = { ...(dc || {}), from: from.toLowerCase() };
  }
  const dcMod = cell('dc modifier');
  if (dcMod) {
    if (clearing(dcMod)) { if (dc) delete dc.mod; }
    else if (!/^[+-]?\d+$/.test(dcMod)) return { problem: `dc modifier is a whole number, like +1, not ${dcMod}` };
    else dc = { from: 'class', ...(dc || {}), mod: Number(dcMod) };
  }
  const own = cell('own dc');
  if (own) {
    if (clearing(own)) { if (dc) delete dc.formula; }
    else dc = { ...(dc || {}), from: 'own', formula: own };
  }
  // A modifier where it comes from the spell's own, or one of none, has nothing to add to: left out.
  if (hit && hit.from !== 'class') delete hit.mod;
  if (hit && hit.mod === 0) delete hit.mod;
  if (dc && dc.from !== 'class') delete dc.mod;
  if (dc && dc.mod === 0) delete dc.mod;
  if (dc && dc.from !== 'own') delete dc.formula;
  return { hit, dc };
};
/** IN SHOPS from a cell: yes or no, as a GM might say them. */
const SHOPS_WORDS = { yes: true, on: true, true: true, no: false, off: false, false: false };

/**
 * The rows of a file by section, each with its line and its cells by column; problems with whole sections (a missing
 * column, a section that is no type) as skipped lines; and notes about columns.
 */
const rowsOf = (text, definition) => {
  const types = typesOf(definition);
  const installs = installsOf(definition).length > 0;
  const delimiter = delimiterOf(text);
  const sections = [];
  const features = [];
  const skipped = [];
  const notes = [];
  let at = null; // { kind: 'items', type } | { kind: 'features' }
  let columns = null;
  let ignoring = false;
  text.split(/\r\n|\r|\n/).forEach((raw, i) => {
    const line = i + 1;
    if (!raw.trim() || raw.trim().startsWith('#')) return;
    const opened = /^\s*\[\s*([^\]]+?)\s*\]\s*$/.exec(raw);
    if (opened) {
      const name = opened[1];
      columns = null;
      ignoring = false;
      if (same(name, 'features')) { at = { kind: 'features' }; return; }
      const type = types.find((t) => same(t.id, name) || same(t.label || '', name));
      if (!type) {
        skipped.push({ line, message: `[${name}] is no type of this system's (${types.map((t) => (t.label || t.id).toUpperCase()).join(', ')}): make it on TYPES first, or name the section after one` });
        ignoring = true;
        return;
      }
      at = { kind: 'items', type, rows: [] };
      sections.push(at);
      return;
    }
    if (ignoring) return;
    if (!at) { skipped.push({ line, message: 'Before any [section], so nothing knows what it is: start with a type, like [gear]' }); return; }
    const { cells, closed } = splitRow(raw, delimiter);
    if (!closed) { skipped.push({ line, message: 'A quote is opened and never closed' }); return; }
    if (!columns) {
      const named = cells.map((c) => c.trim().toLowerCase());
      if (at.kind === 'features') {
        const reads = [...FEATURE_COLUMNS, ...takesHeads(definition)];
        const missing = ['item', 'feature'].filter((c) => !named.includes(c));
        if (missing.length) { skipped.push({ line, message: `[features] needs ${missing.map((c) => `a ${c} column`).join(' and ')}: its first line names the columns (${reads.join(', ')})` }); ignoring = true; return; }
        for (const c of named.filter((x) => x && !reads.includes(x))) notes.push({ line, message: `The ${c} column isn't read in [features]: only ${reads.join(', ')}` });
      } else {
        const read = itemColumnsOf(definition, at.type, installs, ownTypes(definition));
        // Said as the downloads write them: INSTALL COST only where COST is the type's own (9d3b2).
        const told = read.filter((c) => !(c === INSTALL_COST && read.includes('cost') && !ownCost(at.type)));
        if (!named.includes('name')) { skipped.push({ line, message: `[${(at.type.label || at.type.id).toLowerCase()}] needs a name column: its first line names the columns (name, ${told.join(', ')})` }); ignoring = true; return; }
        // A column by its name or its id.
        const ids = new Map(at.type.columns.map((c) => [c.id.toLowerCase(), (c.label || c.id).toLowerCase()]));
        for (let k = 0; k < named.length; k += 1) if (!read.includes(named[k]) && ids.has(named[k])) named[k] = ids.get(named[k]);
        for (const c of named.filter((x) => x && x !== 'name' && !read.includes(x))) {
          notes.push({ line, message: c === 'cost' || c === INSTALL_COST ? `This system has no installs, so the ${c} column is ignored` : `The ${c} column isn't one of ${(at.type.label || at.type.id).toUpperCase()}'s: only name, ${told.join(', ')}` });
        }
      }
      columns = named;
      return;
    }
    const cols = columns;
    const row = { line, has: (c) => cols.includes(c), get: (c) => { const j = cols.indexOf(c); return j < 0 ? '' : (cells[j] ?? '').trim(); } };
    if (at.kind === 'features') features.push(row); else at.rows.push(row);
  });
  return { sections, features, skipped, notes };
};

/** The words a MARK cell may say (9d6a): on, or off. */
const YES = ['yes', 'y', 'x', 'true', 'on'];
const NO = ['no', 'n', 'false', 'off'];

/** One item of an ITEMS NEEDED cell (9d6d): its name, then x and how many, then USED (or USED UP, as first written). */
const NEED = /^(.*?)(?:\s*[x×]\s*(\d+))?(\s+used(?:\s+up)?)?$/i;
/** An ITEMS NEEDED value as a file says it (9d6d), names from `items` ({ id, label }): "Sulfur Pinch x1 used; Chalk x2". */
const needsSaid = (value, items) => list(value).map((n) => {
  const found = items.find((i) => i.id === n.item);
  return `${found ? found.label : n.item} x${n.count}${n.used ? ' used' : ''}`;
}).join('; ');

/** A cell read as its column's kind: `{ value }`, or `{ problem }` in the words a GM is shown. */
const readValue = (column, text, names) => {
  const label = (column.label || column.id).toUpperCase();
  let value = text;
  if (column.kind === 'number' || column.kind === 'count') {
    value = Number(text);
    if (!/^-?\d+(\.\d+)?$/.test(text) || !Number.isFinite(value)) return { problem: `${label} is a number, not ${text}` };
  }
  if (column.kind === 'pick') {
    const word = list(column.options).find((w) => same(w, text));
    if (!word) return { problem: `${label} is ${list(column.options).join(' or ')}, not ${text}` };
    value = word;
  }
  // A MARK (9d6a): yes or no as a GM writes it; no clears it, as - does, so the item has none.
  if (column.kind === 'mark') {
    if (YES.some((w) => same(w, text))) return { value: true };
    if (NO.some((w) => same(w, text))) return { value: null };
    return { problem: `${label} is yes or no, not ${text}` };
  }
  // CLASSES (9d3a): the game's classes by name or id, ; between: "Wizard; Sorcerer".
  if (column.kind === 'classes') {
    const known = list(column.classes);
    const names = text.split(';').map((w) => w.trim()).filter(Boolean);
    const found = names.map((w) => known.find((c) => same(c.id, w) || same(c.label, w)));
    const missing = names.find((w, i) => !found[i]);
    if (missing !== undefined) return { problem: `${label} are some of ${known.map((c) => c.label).join(', ') || 'the game\'s classes'}, with ; between: not ${missing}` };
    // In the game's order, as the builder keeps them, so a list read back unchanged is the same (9d3b2).
    value = known.filter((c) => found.includes(c)).map((c) => c.id);
  }
  // ITEMS NEEDED (9d6d): items by name or id, ; between, each with x and how many and USED: "Sulfur Pinch x1 used".
  if (column.kind === 'items') {
    const known = list(column.items);
    value = [];
    for (const part of text.split(';').map((w) => w.trim()).filter(Boolean)) {
      const [, word, count, used] = part.match(NEED);
      const found = known.find((i) => same(i.id, word) || same(i.label, word));
      if (!found) return { problem: `${label}: no item is called ${word}` };
      value.push({ item: found.id, count: count === undefined ? 1 : Number(count), ...(used ? { used: true } : {}) });
    }
  }
  const problem = valueProblem(column, value, names);
  // A HIT that is a skill's roll, "ROLL HANDGUN", is kept by id, as the builder keeps it.
  return problem ? { problem: `${label}: ${problem}` } : { value: (column.kind === 'dice' && names.kept(value)) || value };
};

/** What an item needs, from the words a file gives: WORN, CARRIED, or a slot or install by name or id. */
const needsFrom = (definition, text) => {
  if (same(text, 'worn')) return { needs: 'worn' };
  if (same(text, 'carried')) return { needs: 'carried' };
  const found = [...slotsOf(definition), ...installsOf(definition)].find((s) => same(s.id, text) || same(s.label || '', text));
  if (found) return { needs: found.id };
  const words = ['worn', 'carried', ...[...slotsOf(definition), ...installsOf(definition)].map((s) => (s.label || s.id).toLowerCase())];
  return { problem: `needs is ${words.join(', ')}, not ${text}` };
};

/**
 * A file read against `definition`'s items, nothing changed: `{ ok: false, error }` when it can't be read at all, else
 * `{ ok: true, items, added, changed, same, skipped, notes, changes }`: the items part as it would be; what is new
 * (items, features) and what changes (with each part from and to); how many rows change nothing; each line skipped and
 * why; what is good to know; and how many changes in all.
 */
const readItemsFile = (definition, input) => {
  if (typeof input !== 'string' || !input.trim()) return { ok: false, error: 'Nothing to read' };
  if (Buffer.byteLength(input, 'utf8') > MAX_BYTES) return { ok: false, error: `That is more than ${MAX_BYTES / 1000} KB. Split it into smaller files.` };
  const part = isPlainObject(definition.items) ? JSON.parse(JSON.stringify(definition.items)) : {};
  part.list = list(part.list).filter((i) => isPlainObject(i) && typeof i.id === 'string');
  const { sections, features, skipped, notes } = rowsOf(stripBom(input), definition);
  const added = { items: [], features: [] };
  const changed = { items: [], features: [] };
  let unchanged = 0;
  const own = ownTypes(definition);
  const names = { rolled: (t) => skillHitProblem(definition, t), kept: (t) => skillHitKept(definition, t), known: (n) => diceKnown(definition, namesOf(definition))(n), refused: (n) => `@${n} isn't one of this system's names` };
  const skip = (line, message) => skipped.push({ line, message });
  const clearing = (v) => v === CLEAR;
  const isInstall = (needs) => installsOf(definition).some((s) => s.id === needs);

  // Ids an item or its feature could clash with: options, features and items share one set, and formulas read names.
  const taken = new Set();
  for (const c of choicesOf(definition)) {
    taken.add(c.id);
    for (const o of list(c.options).filter(isPlainObject)) { taken.add(o.id); for (const f of list(o.features).filter(isPlainObject)) taken.add(f.id); }
  }
  for (const i of part.list) { taken.add(i.id); for (const f of list(i.features).filter(isPlainObject)) taken.add(f.id); }
  for (const n of namesOf(definition).keys()) taken.add(n);
  // An OWN DC's formula (9d6e1b) reads the system's names, as a feature's uses do.
  const knownNames = new Set(namesOf(definition).keys());
  const lookupTables = tablesOf(isPlainObject(definition.lookups) ? definition.lookups : undefined);
  const tableOf = (n) => Object.prototype.hasOwnProperty.call(lookupTables, n);

  for (const { type, rows } of sections) {
    for (const row of rows) {
      const name = row.get('name');
      if (!name || clearing(name)) { skip(row.line, 'No name'); continue; }
      if (name.length > CHOICE_LIMITS.label) { skip(row.line, `${name.slice(0, 20)}…: a name is ${CHOICE_LIMITS.label} characters at most`); continue; }
      const matches = part.list.filter((i) => same(i.label ?? '', name));
      if (matches.length > 1) { skip(row.line, `${name}: there are ${matches.length} items called that; rename one in the builder first`); continue; }
      // Every cell read before anything changes, so a row with a mistake changes nothing.
      const values = {};
      let wrong = null;
      for (const column of type.columns) {
        const text = row.get((column.label || column.id).toLowerCase());
        if (!text) continue;
        if (clearing(text)) { values[column.id] = null; continue; }
        // ITEMS NEEDED (9d6d) knows the items as they are now, those made by rows above included.
        const read = readValue(column.kind === 'items' ? { ...column, items: part.list.map((i) => ({ id: i.id, label: (i.label || '').trim() || i.id })) } : column, text, names);
        if (read.problem) { wrong = read.problem; break; }
        if (column.kind === 'items' && read.value.some((n) => same(part.list.find((i) => i.id === n.item).label || '', name))) { wrong = `${(column.label || column.id).toUpperCase()}: an item can't need itself`; break; }
        values[column.id] = read.value;
      }
      if (wrong) { skip(row.line, `${name}: ${wrong}`); continue; }
      const needsText = row.get('needs');
      const needsRead = needsText && !clearing(needsText) ? needsFrom(definition, needsText) : null;
      if (needsRead && needsRead.problem) { skip(row.line, `${name}: ${needsRead.problem}`); continue; }
      // INSTALL COST where the file has it; else COST, unless that is this type's own column (9d3b2).
      const costHead = row.has(INSTALL_COST) || ownCost(type) ? INSTALL_COST : 'cost';
      const costText = installsOf(definition).length ? row.get(costHead) : '';
      const cost = costText && !clearing(costText) ? Number(costText) : null;
      if (costText && !clearing(costText) && (!/^\d+(\.\d+)?$/.test(costText) || cost > LIMITS.cost)) { skip(row.line, `${name}: cost is a number from 0 to ${LIMITS.cost}, not ${costText}`); continue; }
      const words = row.get('words');
      if (words.length > CHOICE_LIMITS.description) { skip(row.line, `${name}: the words are longer than ${CHOICE_LIMITS.description} characters`); continue; }
      // Its own price and IN SHOPS (8a7a3b2): null clears, undefined leaves as it is.
      const priceText = own && !pricedByColumn(type) ? row.get('price') : '';
      const price = !priceText ? undefined : clearing(priceText) ? null : Number(priceText);
      if (priceText && !clearing(priceText) && (!/^\d+(\.\d+)?$/.test(priceText) || price > MOST_PRICE)) { skip(row.line, `${name}: price is a number from 0 to ${MOST_PRICE}, not ${priceText}`); continue; }
      const shopsText = own ? row.get('in shops') : '';
      const shopsWord = shopsText.toLowerCase();
      const shops = !shopsText ? undefined : clearing(shopsText) ? null : SHOPS_WORDS[shopsWord];
      if (shops === undefined && shopsText) { skip(row.line, `${name}: in shops is yes or no, not ${shopsText}`); continue; }
      // BUY BACK (9d3e): null clears it to its type's, undefined leaves it.
      const backText = own ? (row.get('buy back') || '').toLowerCase() : '';
      const back = !backText ? undefined : clearing(backText) ? null : SHOPS_WORDS[backText];
      if (back === undefined && backText) { skip(row.line, `${name}: buy back is yes or no, or - for its type's, not ${backText}`); continue; }
      // A spell's hit and DC (9d6e1b), over what it had, checked as the builder's are.
      const spell = CASTS.includes(type.cast) ? spellFrom(row, matches[0] || {}, clearing) : null;
      if (spell && spell.problem) { skip(row.line, `${name}: ${spell.problem}`); continue; }
      if (spell) {
        const said = [];
        checkSpellCasting(definition, { type: type.id, spell_hit: spell.hit, spell_dc: spell.dc }, name, said, {
          formula: (text, where) => { const bad = typeof text === 'string' && text.trim() ? formulaProblem(text, knownNames, tableOf) : 'An own DC needs a formula'; if (bad) said.push({ where, message: bad }); },
          keys: () => {},
        });
        if (said.length) { skip(row.line, `${name}: ${said[0].message}`); continue; }
      }

      // Who it heals (2026-12-15): null clears it, undefined leaves it.
      const healsText = healHeads(type).length ? (row.get(HEALS) || '').toLowerCase() : '';
      if (healsText && !clearing(healsText) && !HOWS.includes(healsText)) { skip(row.line, `${name}: heals is one, each or split, not ${healsText}`); continue; }
      const heals = !healsText ? undefined : clearing(healsText) ? null : healsText;
      // Temporary health, every so many levels, and targets (castHigher.js).
      const higher = higherFrom(definition, type, row, clearing, matches[0]);
      if (higher.problem) { skip(row.line, `${name}: ${higher.problem}`); continue; }
      // What using it TAKES.
      const taking = takesFrom(definition, takesColumnsOf(definition, type).length ? row.get(TAKES) : '', matches[0] && matches[0].takes, { none: true });
      if (taking.problem) { skip(row.line, `${name}: ${taking.problem}`); continue; }
      // MELEE or RANGED, and its ANIMATION.
      const attacking = playsFrom(type, row, matches[0]);
      if (attacking.problem) { skip(row.line, `${name}: ${attacking.problem}`); continue; }
      // Its own THIS OR HIGHER for a critical, a number or a formula.
      const critical = criticalHeads(definition, type).length ? row.get(CRITICAL) || '' : '';
      const unread = critical && !clearing(critical) ? formulaProblem(critical, knownNames, tableOf) : null;
      if (unread) { skip(row.line, `${name}: critical is a number or a formula: ${unread}`); continue; }
      // How a target's armor counts against it.
      const armorCounts = armorHeads(definition, type).length ? row.get(ARMOR_COUNTS) || '' : '';
      const armorWrong = armorCellProblem(armorCounts);
      if (armorWrong) { skip(row.line, `${name}: ${armorWrong}`); continue; }

      let item = matches[0];
      const typeWas = item ? typeNamed(definition, item.type).id : null;
      const needsTo = needsRead ? needsRead.needs : clearing(needsText) ? 'worn' : (item ? item.needs || 'worn' : 'worn');
      if (cost !== null && !isInstall(needsTo)) { skip(row.line, `${name}: a cost is only for an item installed as ${installsOf(definition).map((s) => (s.label || s.id).toUpperCase()).join(' or ')}`); continue; }

      if (!item) {
        if (part.list.length >= LIMITS.items) { skip(row.line, `${name}: there are ${LIMITS.items} items, the most a system holds`); continue; }
        item = { id: idFrom(name, taken), label: name };
        if (own) item.type = type.id;
        const kept = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== null));
        if (Object.keys(kept).length) item.values = kept;
        if (needsTo !== 'worn') item.needs = needsTo;
        if (isInstall(needsTo)) item.cost = cost ?? 1;
        if (words && !clearing(words)) item.description = words;
        if (typeof price === 'number') item.price = price;
        if (typeof shops === 'boolean') item.in_shops = shops;
        if (typeof back === 'boolean') item.buy_back = back;
        if (spell && spell.hit) item.spell_hit = spell.hit;
        if (spell && spell.dc) item.spell_dc = spell.dc;
        if (heals && heals !== 'one') item.heals = heals;
        writeHigher(definition, item, higher);
        writeTakes(definition, item, taking.takes);
        writePlays(item, attacking);
        writeCritical(item, critical);
        writeArmorCounts(item, armorCounts);
        part.list.push(item);
        added.items.push({ line: row.line, item: name, type: (type.one || type.label || type.id) });
        continue;
      }

      const parts = [];
      // Another type: its own, keeping the values of columns both have, of the same kind.
      let held = isPlainObject(item.values) ? { ...item.values } : {};
      if (typeWas !== type.id) {
        const from = typeNamed(definition, typeWas);
        held = Object.fromEntries(Object.entries(held).filter(([c]) => { const a = from.columns.find((x) => x.id === c); const b = type.columns.find((x) => x.id === c); return a && b && a.kind === b.kind; }));
        parts.push({ part: 'type', from: (from.label || from.id).toUpperCase(), to: (type.label || type.id).toUpperCase() });
        item.type = type.id;
      }
      for (const [c, v] of Object.entries(values)) {
        const column = type.columns.find((x) => x.id === c);
        const was = held[c];
        // CLASSES (9d3b2) is a list: the same ones in the same order are the same, and said with ; between.
        // ITEMS NEEDED (9d6d) is a list of items: said as a file says it, and alike when said alike.
        const labels = part.list.map((i) => ({ id: i.id, label: (i.label || '').trim() || i.id }));
        const said = (x) => (column.kind === 'items' ? needsSaid(x, labels) : Array.isArray(x) ? x.join('; ') : String(x));
        const alike = column.kind === 'items' ? Array.isArray(was) && said(v) === said(was)
          : Array.isArray(v) && Array.isArray(was) ? v.length === was.length && v.every((x, k) => x === was[k]) : was === v;
        if (v === null ? was === undefined : alike) continue;
        parts.push({ part: (column.label || column.id).toLowerCase(), from: was === undefined ? '' : said(was), to: v === null ? '' : said(v) });
        if (v === null) delete held[c]; else held[c] = v;
      }
      if (Object.keys(held).length) item.values = held; else delete item.values;
      if (needsTo !== (item.needs || 'worn')) {
        parts.push({ part: 'needs', from: item.needs || 'worn', to: needsTo });
        if (needsTo === 'worn') delete item.needs; else item.needs = needsTo;
      }
      if (isInstall(item.needs)) {
        const to = cost ?? (typeof item.cost === 'number' ? item.cost : 1);
        if (item.cost !== to) { parts.push({ part: 'cost', from: item.cost === undefined ? '' : String(item.cost), to: String(to) }); item.cost = to; }
      } else if (item.cost !== undefined) { parts.push({ part: 'cost', from: String(item.cost), to: '' }); delete item.cost; }
      if (words) {
        const from = typeof item.description === 'string' ? item.description : '';
        const to = clearing(words) ? '' : words;
        if (!sameWords(from, to)) { parts.push({ part: 'words', from, to }); if (to) item.description = to; else delete item.description; }
      }
      if (price !== undefined && (price === null ? item.price !== undefined : item.price !== price)) {
        parts.push({ part: 'price', from: item.price === undefined ? '' : String(item.price), to: price === null ? '' : String(price) });
        if (price === null) delete item.price; else item.price = price;
      }
      const yesNo = (v) => (v === true ? 'yes' : v === false ? 'no' : '');
      if (shops !== undefined && (shops === null ? item.in_shops !== undefined : item.in_shops !== shops)) {
        parts.push({ part: 'in shops', from: yesNo(item.in_shops), to: yesNo(shops) });
        if (shops === null) delete item.in_shops; else item.in_shops = shops;
      }
      if (back !== undefined && (back === null ? item.buy_back !== undefined : item.buy_back !== back)) {
        parts.push({ part: 'buy back', from: yesNo(item.buy_back), to: yesNo(back) });
        if (back === null) delete item.buy_back; else item.buy_back = back;
      }
      // A spell's hit and DC (9d6e1b): said as a file says them.
      if (spell) {
        for (const [key, part, words] of [['spell_hit', 'rolls to hit', hitWords], ['spell_dc', 'dc', dcWords]]) {
          const to = key === 'spell_hit' ? spell.hit : spell.dc;
          if (words(item[key]) === words(to)) continue;
          parts.push({ part, from: words(item[key]), to: words(to) });
          if (to) item[key] = to; else delete item[key];
        }
      }
      // Another type that heals nothing: it says nothing of whom.
      if (item.heals !== undefined && !canHeal(definition, item)) delete item.heals;
      const healed = item.heals || 'one';
      const healsTo = heals === null ? 'one' : heals ?? healed;
      if (healsTo !== healed) {
        parts.push({ part: HEALS, from: healed, to: healsTo });
        if (healsTo === 'one') delete item.heals; else item.heals = healsTo;
      }
      parts.push(...writeHigher(definition, item, higher));
      const took = writeTakes(definition, item, taking.takes);
      if (took) parts.push(took);
      parts.push(...writePlays(item, attacking));
      const keener = writeCritical(item, critical);
      if (keener) parts.push(keener);
      const pierces = writeArmorCounts(item, armorCounts);
      if (pierces) parts.push(pierces);
      if (parts.length) changed.items.push({ line: row.line, item: item.label, parts });
      else unchanged += 1;
    }
  }

  // FEATURES: on an item named in the list or added above; words, uses and a rest.
  const tables = tablesOf(isPlainObject(definition.lookups) ? definition.lookups : undefined);
  const isTable = (n) => Object.prototype.hasOwnProperty.call(tables, n);
  const known = new Set(namesOf(definition).keys());
  const rests = refillsOf(definition);
  const backNames = { known: (n) => known.has(n), refused: (n) => `@${n}: no stat or formula is called that` };
  for (const row of features) {
    const itemName = row.get('item');
    const name = row.get('feature');
    const words = row.get('words');
    const uses = row.get('uses');
    const refill = row.get('refill');
    const backCell = row.get('back');
    const alsoOf = (had, refillTo) => alsoFrom(row.get('also'), row.get('also back'), had, refillTo, { clear: CLEAR, names: backNames, rests });
    if (!itemName || !name || clearing(name)) { skip(row.line, 'Needs an item and a feature'); continue; }
    const items = part.list.filter((i) => same(i.label ?? '', itemName));
    if (!items.length) { skip(row.line, `${itemName}: no item of that name here or in the file`); continue; }
    if (items.length > 1) { skip(row.line, `${itemName}: there are ${items.length} items called that; rename one in the builder first`); continue; }
    const item = items[0];
    item.features = list(item.features);
    if (name.length > CHOICE_LIMITS.label) { skip(row.line, `${name.slice(0, 20)}…: a name is ${CHOICE_LIMITS.label} characters at most`); continue; }
    if (words.length > CHOICE_LIMITS.description) { skip(row.line, `${name}: the words are longer than ${CHOICE_LIMITS.description} characters`); continue; }
    if (uses && !clearing(uses)) {
      const bad = formulaProblem(uses, known, isTable);
      if (bad) { skip(row.line, `${name}: uses: ${bad}`); continue; }
    }
    let rest = null;
    if (refill && !clearing(refill)) {
      rest = rests.find(refill);
      if (!rest) { skip(row.line, `${name}: refill: "${refill}" isn't one of this system's rests (${rests.names})`); continue; }
    }
    const feature = item.features.find((f) => isPlainObject(f) && same(f.label ?? '', name));
    const taking = takesFrom(definition, row.get(TAKES), feature && feature.takes);
    if (taking.problem) { skip(row.line, `${name}: ${taking.problem}`); continue; }
    if (!feature) {
      if (item.features.length >= LIMITS.features) { skip(row.line, `${name}: ${item.label} has ${LIMITS.features} features, the most an item holds`); continue; }
      const count = uses && !clearing(uses) ? uses : null;
      if (rest && !count) { skip(row.line, `${name}: a refill needs uses`); continue; }
      const gives = backFrom(backCell, null, rest, { clear: CLEAR, names: backNames });
      if (gives.problem) { skip(row.line, `${name}: ${gives.problem}`); continue; }
      const other = alsoOf(null, rest);
      if (other.problem) { skip(row.line, `${name}: ${other.problem}`); continue; }
      const made = { id: idFrom(name, taken), label: name };
      if (words && !clearing(words)) made.text = words;
      if (count) made.uses = usesMade(count, rest, gives.back, other.also);
      writeTakes(definition, made, taking.takes);
      item.features.push(made);
      added.features.push({ line: row.line, item: item.label, feature: name });
      continue;
    }
    const parts = [];
    if (uses && !clearing(uses) && feature.spends !== undefined) { skip(row.line, `${name}: it spends something else, set in the builder, so it has no uses of its own`); continue; }
    const text = typeof feature.text === 'string' ? feature.text : '';
    if (words && !sameWords(text, clearing(words) ? '' : words)) {
      parts.push({ part: 'words', from: text, to: clearing(words) ? '' : words });
      if (clearing(words)) delete feature.text; else feature.text = words;
    }
    const had = isPlainObject(feature.uses) ? feature.uses : null;
    const count = !uses ? (had ? had.count : null) : clearing(uses) ? null : uses;
    const refillTo = !refill ? (count && had && typeof had.refill === 'string' ? had.refill : null) : clearing(refill) ? null : rest;
    if (refillTo && !count) { skip(row.line, `${name}: a refill needs uses`); continue; }
    const hadBack = had && typeof had.back === 'string' ? had.back : '';
    const gives = backFrom(backCell, hadBack || null, refillTo, { clear: CLEAR, names: backNames });
    if (gives.problem) { skip(row.line, `${name}: ${gives.problem}`); continue; }
    const hadAlso = had && isPlainObject(had.also) ? had.also : null;
    const other = alsoOf(hadAlso, refillTo);
    if (other.problem) { skip(row.line, `${name}: ${other.problem}`); continue; }
    if (uses && (had ? String(had.count) : '') !== (count ?? '')) parts.push({ part: 'uses', from: had ? String(had.count) : '', to: count ?? '' });
    if (refill && (had && typeof had.refill === 'string' ? had.refill : '') !== (count ? refillTo ?? '' : '')) parts.push({ part: 'refill', from: had && typeof had.refill === 'string' ? had.refill : '', to: count ? refillTo ?? '' : '' });
    if (hadBack !== (gives.back ?? '')) parts.push({ part: 'back', from: hadBack, to: gives.back ?? '' });
    parts.push(...alsoParts(hadAlso, count ? other.also : null));
    if (count) feature.uses = usesMade(count, refillTo, gives.back, other.also);
    else delete feature.uses;
    const took = writeTakes(definition, feature, taking.takes);
    if (took) parts.push(took);
    if (parts.length) changed.features.push({ line: row.line, item: item.label, feature: feature.label, parts });
    else unchanged += 1;
    const keeps = [['modifiers', 'its modifiers'], ['rolls', 'the rolls it gives'], ['changes', 'the roll changes it allows'], ['resistances', 'its resistances'], ['pool', 'its casting pool'], ['spends', 'what it spends'], ['puts_on', 'the condition it puts on']]
      .filter(([k]) => (Array.isArray(feature[k]) ? feature[k].length : feature[k] !== undefined)).map(([, w]) => w);
    if (keeps.length) notes.push({ line: row.line, message: `${item.label} · ${feature.label} keeps ${keeps.join(', ')}, set in the builder` });
  }

  if (!part.list.length) delete part.list;
  const changes = added.items.length + added.features.length + changed.items.length + changed.features.length;
  skipped.sort((a, b) => a.line - b.line);
  notes.sort((a, b) => a.line - b.line);
  return { ok: true, items: part, added, changed, same: unchanged, skipped, notes, changes };
};

module.exports = { readItemsFile, SPELL_HEADS };
