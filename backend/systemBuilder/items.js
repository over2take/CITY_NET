// A system's items (7e2; approved mockup docs/mockups/items.html, 2026-11-10): the things a character can carry, wear or
// attune to that do something, made on the builder's ITEMS page.
//
//   items: {
//     slots: [{ id: 'attuned', label: 'ATTUNED', count: 3 }],   // what an item may need besides being worn: each (9d2b: or a
//                                                               // formula read on the sheet, PREPARED '@int_mod + @wizard_level')
//                                                              // character has `count` (the GM may change one's, 7e3)
//     list: [
//       { id: 'ring_of_constitution', label: 'Ring of Constitution', description: 'Words for the table.',
//         needs: 'attuned',      // what its features need: 'carried', 'worn' (as when absent), or a slot's id,
//                                // worn and in that slot
//         features: [{ id: 'hardy', label: 'Hardy', modifiers: [{ target: 'con', amount: '2', cap: 20 }] }] },
//     ],
//     installs: [{ id: 'cyberware', label: 'CYBERWARE', against: 'strain', way: 'adds', limit: '@might' }],  // 7e4
//     types: [...],   // what kind of thing each item is, and its columns (8a1, itemTypes.js); an item's `type` and `values`
//     encumbrance: {...},   // what is carried counted by a column, against CAN CARRY (8a5a, encumbrance.js)
//   }
//
// An item's features are a class's, checked the same (choices.js checkFeature), but for what only a pick has: a level,
// a list it opens, an increase. An item's id and its features' ids share the one set of names options and features have,
// as has() reads them. Items are matched to the lines of a sheet's gear by name (shops already are), so a shop sells one
// as it is.
//
// At the table (7e3; the user's calls of 2026-11-10): an item is CARRIED while a line of the sheet's gear has its name and
// is READIED or STOWED, not stashed. One line wears as one. What is worn and attuned is kept under WORN_KEY by item,
// { ring: { worn: true, attuned: true, anyway: true } }, which players never type into, only change through itemAction:
// WEAR and TAKE OFF, free; ATTUNE, only worn and with a slot free, or the GM's ATTUNE ANYWAY past it; END, which frees the
// slot. Taken off, an item stays attuned, its slot still used, until it is ENDed. Each character has a slot's count, or
// the GM's own number for them under SLOTS_KEY. An item WORKS (its features count, as an unlocked feature's do) while
// carried, and as it needs: worn, or worn and attuned. A slot is used by each carried item attuned to it.
//
// Installed (7e4; approved mockup docs/mockups/installed.html, 2026-11-11, the user's calls): an INSTALL is made like a
// slot, a name and what each one costs against: a stat or formula, its cost ADDING TO it up to a limit (Strain up to
// Might) or TAKING FROM it down to one (Essence down to 0). An item needing it has a COST, fractions allowed. The player
// or the GM INSTALLs it while a line of its name is in the gear; past the limit only the GM can (INSTALL ANYWAY). It stays
// in the gear, marked installed (shops won't buy it), and works while installed and its line is there, its cost counted
// as one of its modifiers, overlaid and never written in, so REMOVE gives it back at once. One line installs as one.
//
// Spells (9d3a2; approved mockup docs/mockups/spells-at-the-table.html, 2026-12-09, all recommended): an item of a type of
// spells (itemTypes.js, CAST FROM THE CASTING POOLS) is never worn. Its LEVEL (the type's NUMBER column `level`) 0 is a
// cantrip, always ready. Another, on a type PREPARED IN a slot, waits in the book (a carried line of its name) until
// PREPARED, as ATTUNE is kept, and uses that slot; UNPREPARE is END. A spell is always ready too where one of the
// character's classes on its CLASSES doesn't prepare (no pool of that class says THIS CLASS PREPARES): Hex through a Warlock.
// The user, 2026-12-08: what is prepared changes at any time, the GM judging; past the count, only the GM's ANYWAY.
//
// Pure: checks, reads and the changes asked for.

const { lineIsItem, clears, checkTypes, checkItemType, isPrice, itemPrice, MOST_PRICE, typeNamed, CASTS, typesOf, valueProblem, linesOf } = require('./itemTypes');
const { checkSpellCasting } = require('./spellHit');
const { checkHeals } = require('./healing');
const { checkHigher } = require('./castHigher');
const { takesProblem } = require('./actionKinds');
const { attacksProblem, animationProblem } = require('./attackWays');
const { inReach, costOf } = require('./castingPools');
/** Where a sheet keeps its picks (choices.js PICKS_KEY; not loaded here, as choices.js loads this). */
const PICKS_KEY = '_choices';

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);

const LIMITS = { items: 1000, slots: 10, count: 20, features: 20, installs: 10, cost: 1000 };
const ITEMS_KEYS = new Set(['slots', 'installs', 'list', 'types', 'encumbrance']);
const SLOT_KEYS = new Set(['id', 'label', 'count']);
const INSTALL_KEYS = new Set(['id', 'label', 'against', 'way', 'limit', 'weighs']);
// And (9d6e1b) a spell's hit and DC: from its caster's class, its own, or none (spellHit.js). And (2026-12-15) who a healing one heals
// (healing.js).
const ITEM_KEYS = new Set(['id', 'label', 'description', 'needs', 'cost', 'features', 'type', 'values', 'price', 'in_shops', 'spell_hit', 'spell_dc', 'heals', 'temp', 'higher_every', 'targets', 'buy_back', 'takes', 'attacks', 'animation', 'critical', 'armor_counts']);
/** What a target's armor counts as against an item, where it isn't in full (armorTakes.js). */
const ARMOR_COUNTS = ['half', 'none'];
/** How an install's cost counts against what it costs (7e4): adding to it up to its limit, or taking from it down to it. */
const WAYS = ['adds', 'takes'];
/** What an item's features need, other than a slot. */
const NEEDS = ['carried', 'worn'];

/** Where a sheet keeps what is worn and attuned, by item (7e3). */
const WORN_KEY = '_worn';
/** Where a sheet keeps the GM's own count of a slot for this character (7e3). */
const SLOTS_KEY = '_slots';
/**
 * Where a sheet keeps, by item, a USE ticked on its CAST line (9d6d3a; approved mockup docs/mockups/material-components.html,
 * answers 6A and 7A): a cast then takes what it USES off the gear. Only the server writes it (a player's own save never
 * writes a key starting with _), through itemAction's useMaterials.
 */
const MATERIALS_KEY = '_use_materials';

/** The system's slots, those well formed enough to read. */
const slotsOf = (definition) => list(isPlainObject(definition && definition.items) ? definition.items.slots : undefined)
  .filter((s) => isPlainObject(s) && typeof s.id === 'string');
/** The system's installs (7e4), those well formed enough to read. */
const installsOf = (definition) => list(isPlainObject(definition && definition.items) ? definition.items.installs : undefined)
  .filter((s) => isPlainObject(s) && typeof s.id === 'string');
/** The install an item needs, or null for one worn or carried. */
const installOf = (definition, item) => installsOf(definition).find((s) => s.id === item.needs) || null;
/** The system's items, those well formed enough to read. */
const itemsOf = (definition) => list(isPlainObject(definition && definition.items) ? definition.items.list : undefined)
  .filter((i) => isPlainObject(i) && typeof i.id === 'string');

/**
 * Problems with a definition's `items`, pushed onto `problems`. `tools` are the CHOICES check's own (choices.js): `id`,
 * `text` and `keys` read as they do there, `named` the one set of option and feature names, and `checkFeature` an item's
 * feature checked as a pick's is, with what only a pick has refused. `boxNames` says what an item's dice may read (8a1)
 * and `restIds` the rests a COUNT may be refilled by.
 */
const checkItems = (definition, problems, { id, text, keys, named, checkFeature, labelMost, descriptionMost, formula, checkAt = null, targets = new Set(), onToken = null, boxNames = { known: () => false, refused: (n) => `@${n}` }, restIds = new Set() }) => {
  const items = definition.items;
  if (items === undefined) return;
  if (!isPlainObject(items)) { problems.push({ where: 'items', message: 'Must say its slots and its items' }); return; }
  keys(items, ITEMS_KEYS, 'items', 'the items');
  const slotIds = new Set();
  if (items.slots !== undefined) {
    if (!Array.isArray(items.slots)) problems.push({ where: 'items, slots', message: 'Must be a list of slots' });
    else {
      if (items.slots.length > LIMITS.slots) problems.push({ where: 'items, slots', message: `At most ${LIMITS.slots} slots` });
      items.slots.slice(0, LIMITS.slots).forEach((s, i) => {
        const where = isPlainObject(s) && typeof s.id === 'string' ? `slot ${s.id}` : `slot ${i + 1}`;
        if (!isPlainObject(s)) { problems.push({ where, message: 'Must be a slot' }); return; }
        keys(s, SLOT_KEYS, where, 'a slot');
        id(s.id, where, slotIds, 'Another slot');
        if (NEEDS.includes(s.id)) problems.push({ where, message: `${s.id} is what an item needs without a slot: call it something else` });
        text(s.label, `${where}, label`, labelMost, { required: true });
        // A whole number, or (9d2b) a formula the sheet reads: PREPARED, `@int_mod + @wizard_level`.
        if (typeof s.count === 'string' && formula) formula(s.count, `${where}, count`);
        else if (!Number.isInteger(s.count) || s.count < 0 || s.count > LIMITS.count) problems.push({ where: `${where}, count`, message: `How many each character has: 0 to ${LIMITS.count}, or a formula` });
      });
    }
  }
  // Installs (7e4), sharing the slots' names: an item needs one or the other by the same word.
  const installIds = new Set();
  if (items.installs !== undefined) {
    if (!Array.isArray(items.installs)) problems.push({ where: 'items, installs', message: 'Must be a list of installs' });
    else {
      if (items.installs.length > LIMITS.installs) problems.push({ where: 'items, installs', message: `At most ${LIMITS.installs} installs` });
      items.installs.slice(0, LIMITS.installs).forEach((s, i) => {
        const where = isPlainObject(s) && typeof s.id === 'string' ? `install ${s.id}` : `install ${i + 1}`;
        if (!isPlainObject(s)) { problems.push({ where, message: 'Must be an install' }); return; }
        keys(s, INSTALL_KEYS, where, 'an install');
        if (id(s.id, where, slotIds, 'A slot or another install')) installIds.add(s.id);
        if (NEEDS.includes(s.id)) problems.push({ where, message: `${s.id} is what an item needs without an install: call it something else` });
        text(s.label, `${where}, label`, labelMost, { required: true });
        if (typeof s.against !== 'string' || !targets.has(s.against)) problems.push({ where: `${where}, against`, message: 'A stat or formula of this system' });
        else if (s.against === onToken) problems.push({ where: `${where}, against`, message: 'Not the token\'s maximum: its bonuses live on the token' });
        if (s.way !== undefined && !WAYS.includes(s.way)) problems.push({ where: `${where}, way`, message: 'adds or takes' });
        if (formula) formula(s.limit, `${where}, limit`);
      });
    }
  }
  // Item types (8a1): a COUNT reloads from the system's items.
  const itemIds = new Set(list(items.list).filter((i) => isPlainObject(i) && typeof i.id === 'string').map((i) => i.id));
  checkTypes(definition, problems, { text, keys, labelMost, itemIds, restIds });
  if (items.list === undefined) return;
  if (!Array.isArray(items.list)) { problems.push({ where: 'items, list', message: 'Must be a list of items' }); return; }
  if (items.list.length > LIMITS.items) problems.push({ where: 'items, list', message: `At most ${LIMITS.items} items` });
  items.list.slice(0, LIMITS.items).forEach((item, i) => {
    const where = isPlainObject(item) && typeof item.id === 'string' ? `item ${item.id}` : `item ${i + 1}`;
    if (!isPlainObject(item)) { problems.push({ where, message: 'Must be an item' }); return; }
    keys(item, ITEM_KEYS, where, 'an item');
    id(item.id, where, named, 'Another item, option or feature');
    text(item.label, `${where}, label`, labelMost, { required: true });
    text(item.description, `${where}, description`, descriptionMost);
    if (item.needs !== undefined && !NEEDS.includes(item.needs) && !slotIds.has(item.needs)) {
      problems.push({ where: `${where}, needs`, message: 'carried, worn, or one of this system\'s slots or installs' });
    }
    // A cost (7e4): what installing it costs, only for an item needing an install, and then required.
    if (installIds.has(item.needs)) {
      if (typeof item.cost !== 'number' || !Number.isFinite(item.cost) || item.cost < 0 || item.cost > LIMITS.cost) problems.push({ where: `${where}, cost`, message: `What installing it costs: 0 to ${LIMITS.cost}, fractions allowed` });
    } else if (item.cost !== undefined) problems.push({ where: `${where}, cost`, message: 'Only an item needing an install has a cost' });
    // Its type and its columns' values (8a1).
    checkItemType(definition, item, where, problems, boxNames);
    // A spell's hit and DC (9d6e1b): from its caster's class, with a modifier, or its own.
    checkSpellCasting(definition, item, where, problems, { formula, keys });
    checkHeals(definition, item, where, problems);
    // Temporary health, PER LEVEL ABOVE every so many, and TARGETS (castHigher.js).
    checkHigher(definition, item, where, problems, { keys });
    // Its price and whether the shops sell it (8a7a3a; decided 2026-11-21): one IN SHOPS needs a price, its own or its type's
    // PRICE column's; off, it is only given.
    if (item.price !== undefined && !isPrice(item.price)) problems.push({ where: `${where}, price`, message: `What it costs: 0 to ${MOST_PRICE}` });
    if (item.buy_back !== undefined && typeof item.buy_back !== 'boolean') problems.push({ where: `${where}, buy_back`, message: 'On, off, or unsaid for its type\'s' });
    // What using it TAKES of a turn (actionKinds.js), whatever its type's does.
    const taking = takesProblem(definition, item.takes, { none: true });
    if (taking) problems.push({ where: `${where}, takes`, message: taking });
    // MELEE or RANGED, whatever its type's (attackWays.js).
    const attacking = attacksProblem(item.attacks);
    if (attacking) problems.push({ where: `${where}, attacks`, message: attacking });
    const playing = animationProblem(item.animation);
    if (playing) problems.push({ where: `${where}, animation`, message: playing });
    // Its own THIS OR HIGHER for a critical, over the game's (criticals.js).
    if (item.critical !== undefined && checkAt) checkAt(item.critical, `${where}, critical`);
    // How the target's armor counts against it (armorTakes.js).
    if (item.armor_counts !== undefined && !ARMOR_COUNTS.includes(item.armor_counts)) problems.push({ where: `${where}, armor_counts`, message: 'half, none, or nothing for in full' });
    if (item.in_shops !== undefined && typeof item.in_shops !== 'boolean') problems.push({ where: `${where}, in_shops`, message: 'On or off' });
    else if (item.in_shops === true && itemPrice(definition, item) === undefined) problems.push({ where: `${where}, price`, message: 'A price, to be sold in the shops; or turn IN SHOPS off' });
    if (item.features === undefined) return;
    if (!Array.isArray(item.features)) { problems.push({ where: `${where}, features`, message: 'Must be a list of features' }); return; }
    if (item.features.length > LIMITS.features) problems.push({ where: `${where}, features`, message: `At most ${LIMITS.features} features` });
    item.features.slice(0, LIMITS.features).forEach((f, k) => {
      const fw = isPlainObject(f) && typeof f.id === 'string' ? `${where}, feature ${f.id}` : `${where}, feature ${k + 1}`;
      if (!isPlainObject(f)) { problems.push({ where: fw, message: 'Must be a feature' }); return; }
      checkFeature(f, fw);
    });
  });
};

/**
 * What a line is, as a word for a set: `#<id>` for one of the game's renamed (itemTypes.js itemOfLine, 2026-12-17), else its name,
 * lowercased.
 */
const lineWord = (r) => (typeof r.item === 'string' && r.item ? `#${r.item}` : typeof r.name === 'string' ? r.name.trim().toLowerCase() : '');
const rowsOf = (data) => {
  let rows = isPlainObject(data) ? data.inventory : undefined;
  if (typeof rows === 'string') { try { rows = JSON.parse(rows); } catch { rows = []; } }
  return list(rows).filter(isPlainObject);
};
/** The gear a sheet carries: its lines READIED or STOWED, not stashed, each as what it is (lineWord). */
const carriedNames = (data) => new Set(rowsOf(data).filter((r) => r.carry === 'readied' || r.carry === 'stowed').map(lineWord).filter(Boolean));
/** Every line of a sheet's gear, wherever it is, as what it is: an installed item's line works anywhere (7e4). */
const gearNames = (data) => new Set(rowsOf(data).map(lineWord).filter(Boolean));
/** Whether an item is carried: a carried line is it, renamed or by its name. */
const carriedIn = (names, item) => names.has(`#${item.id}`) || (typeof item.label === 'string' && names.has(item.label.trim().toLowerCase()));

/** What is worn and attuned, by item: { worn, attuned, anyway }. */
const stateOf = (data, id) => {
  const all = isPlainObject(data) && isPlainObject(data[WORN_KEY]) ? data[WORN_KEY] : {};
  const s = isPlainObject(all[id]) ? all[id] : {};
  return { worn: s.worn === true, attuned: s.attuned === true, anyway: s.anyway === true, installed: s.installed === true };
};

/** How many of a slot this character has: the GM's own number for them, or the slot's. */
const slotCount = (definition, data, slot, readValue = () => null) => {
  const own = isPlainObject(data) && isPlainObject(data[SLOTS_KEY]) ? data[SLOTS_KEY][slot.id] : undefined;
  return Number.isInteger(own) && own >= 0 && own <= LIMITS.count ? own : slotStandard(slot, readValue);
};

/**
 * How many of a slot the system gives a character, before the GM's own number: its whole number, or (9d2b) its formula as
 * `readValue` reads it on their sheet, rounded down and never below none; one that can't be read gives none.
 */
const slotStandard = (slot, readValue = () => null) => {
  if (Number.isInteger(slot.count)) return slot.count;
  if (typeof slot.count !== 'string') return 0;
  const n = readValue(slot.count);
  return typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
};

/**
 * An item as a spell (9d3a2), or null for one that isn't: its type, its LEVEL (unsaid or not a number, 1: never a cantrip
 * by mistake), its CLASSES, and the slot its type prepares it in (none for a cantrip, or a type without one).
 */
const spellOf = (definition, item) => {
  // A game without types of its own has GEAR, which is no type of spells.
  const type = typeNamed(definition, item.type);
  if (!CASTS.includes(type.cast)) return null;
  const values = isPlainObject(item.values) ? item.values : {};
  const level = Number.isInteger(values.level) && values.level >= 0 ? values.level : 1;
  const classes = list(type.columns.find((c) => c.kind === 'classes') ? values[type.columns.find((c) => c.kind === 'classes').id] : undefined);
  return { id: item.id, type, level, classes, slot: level > 0 && typeof type.prepared === 'string' ? type.prepared : null };
};

/** The line of a sheet's gear an item is (itemTypes.js lineIsItem: renamed, or by its name): the first carried, else the first. `lines` read once where many items are asked of. */
const heldLine = (data, item, lines = linesOf(data)) => {
  const named = lines.filter((l) => lineIsItem(l, item));
  return named.find((l) => l.carry === 'readied' || l.carry === 'stowed') || named[0];
};
/**
 * An item as this character has it (2026-12-17; the user: a spell edited in the book is UNIQUE, "same way we treat other items"): its
 * values with those their line made its own, where the line is of its type and a value fits. What a cast, PREPARE and the pools read, so
 * a spell made 2nd level is cast, and paid for, as one.
 */
const heldItem = (definition, data, item, lines = undefined) => {
  const line = heldLine(data, item, lines);
  if (!line || !isPlainObject(line.values)) return item;
  const type = typeNamed(definition, item.type);
  if ((typesOf(definition).find((t) => t.id === line.type) || type).id !== type.id) return item;
  const own = type.columns.filter((c) => line.values[c.id] !== undefined && String(line.values[c.id]).trim() !== '' && !valueProblem(c, line.values[c.id], { known: () => true, refused: (n) => `@${n}` }));
  const cleared = type.columns.filter((c) => clears(c, line.values[c.id]));
  if (!own.length && !cleared.length) return item;
  const values = { ...(isPlainObject(item.values) ? item.values : {}), ...Object.fromEntries(own.map((c) => [c.id, line.values[c.id]])) };
  for (const c of cleared) delete values[c.id];
  return { ...item, values };
};

/** The spells ALWAYS PREPARED on a sheet, by id (9d4b3, learning.js; loaded here, as it loads this). */
const grantedOf = (definition, data) => require('./learning').grantedOf(definition, data);

/** The class options a sheet holds (its picks on the lists with levels), as stored. */
const classesHeld = (definition, data) => {
  const picks = isPlainObject(data) && isPlainObject(data[PICKS_KEY]) ? data[PICKS_KEY] : {};
  return new Set(list(definition && definition.choices).filter((c) => isPlainObject(c) && c.levelled === true)
    .flatMap((c) => list(picks[c.id])).filter((p) => isPlainObject(p) && typeof p.option === 'string').map((p) => p.option));
};
/** Whether a class prepares its spells: one of its features' casting pools says THIS CLASS PREPARES. */
const classPrepares = (definition, optionId) => list(definition && definition.choices).filter((c) => isPlainObject(c) && c.levelled === true)
  .flatMap((c) => list(c.options)).filter((o) => isPlainObject(o) && o.id === optionId)
  .some((o) => list(o.features).some((f) => isPlainObject(f) && isPlainObject(f.pool) && f.pool.prepares === true));

/**
 * Whether a spell is ready without preparing (answer 2A): a cantrip, one with no slot to be prepared in, or one known through
 * a class of the character's on its CLASSES that doesn't prepare; or (9d4b3) one a feature gives ALWAYS PREPARED. One of none of
 * their classes (the GM gave it) waits.
 */
const alwaysReady = (definition, data, spell) => {
  if (!spell.slot || grantedOf(definition, data).has(spell.id)) return true;
  const held = classesHeld(definition, data);
  return spell.classes.some((id) => held.has(id) && !classPrepares(definition, id));
};

/** A class option that casts: one of its features has a casting pool. */
const classCasts = (definition, optionId) => list(definition && definition.choices).filter((c) => isPlainObject(c) && c.levelled === true)
  .flatMap((c) => list(c.options)).some((o) => isPlainObject(o) && o.id === optionId && list(o.features).some((f) => isPlainObject(f) && isPlainObject(f.pool)));
/**
 * The spells a character wrote by hand (2026-12-17, the user: "missing the prepare/unprepare button is a major gap"): each line of a type of
 * spells named like nothing of the game, once by name, as an item of their own, `own:<name>`, so it is prepared, counted, cast and paid for
 * as any other. Of every class of theirs that casts, so one that knows its spells has it ready, and its SAVE's DC is their class's
 * (the user: "use the class SAVE DC for handwritten spells, unless the user types something special in"; gearRolls.js dcOf). Named like a
 * spell of the game, it is that.
 */
const ownSpells = (definition, data) => {
  const types = typesOf(definition).filter((t) => CASTS.includes(t.cast));
  if (!types.length) return [];
  const key = (s) => (typeof s === 'string' ? s.trim().toLowerCase() : '');
  const taken = new Set(itemsOf(definition).map((i) => key(i.label)));
  const held = [...classesHeld(definition, data)].filter((id) => classCasts(definition, id));
  const own = [];
  for (const l of linesOf(data)) {
    // One of the game's renamed is still the game's (2026-12-17).
    const type = isPlainObject(l) && !(typeof l.item === 'string' && l.item) ? types.find((t) => t.id === l.type) : undefined;
    const name = type ? key(l.name) : '';
    if (!name || taken.has(name)) continue;
    taken.add(name);
    const classes = type.columns.find((c) => c.kind === 'classes');
    own.push({ id: `own:${name}`, label: l.name.trim(), type: type.id, values: classes ? { [classes.id]: held } : {}, own: true, spell_dc: { from: 'class' } });
  }
  return own;
};
/** Whether a game has anything the sheet works out of its gear: an item, or a type of spells one may be written in. */
const hasItems = (definition) => itemsOf(definition).length > 0 || typesOf(definition).some((t) => CASTS.includes(t.cast));
/** Every item this character could have: the game's, and the spells they wrote. */
const itemsHeld = (definition, data) => [...itemsOf(definition), ...ownSpells(definition, data)];

/** How many of a slot are used: each carried item attuned to it, and (9d3a2) each spell prepared in it, not one ALWAYS PREPARED (9d4b3). */
const slotUsed = (definition, data, slotId, names = carriedNames(data)) => {
  const granted = grantedOf(definition, data);
  const lines = linesOf(data);
  return itemsHeld(definition, data).filter((i) => carriedIn(names, i) && (i.needs === slotId || (spellOf(definition, heldItem(definition, data, i, lines)) || {}).slot === slotId) && stateOf(data, i.id).attuned && !granted.has(i.id)).length;
};

/** Whether an item works: carried, and as it needs, worn or worn and attuned; a spell (9d3a2), ready or prepared. */
const works = (item, names, data, gear = null, installed = false, definition = null, lines = undefined) => {
  // Whether it is carried first: as this character has it is read off their gear, and a game has hundreds of spells they don't.
  if (definition && CASTS.includes(typeNamed(definition, item.type).cast)) return carriedIn(names, item) && (alwaysReady(definition, data, spellOf(definition, heldItem(definition, data, item, lines))) || stateOf(data, item.id).attuned);
  // Installed (7e4): while it is, and a line of its name is in the gear, wherever.
  if (installed) return stateOf(data, item.id).installed && carriedIn(gear || gearNames(data), item);
  if (!carriedIn(names, item)) return false;
  if (item.needs === 'carried') return true;
  const s = stateOf(data, item.id);
  return s.worn && (item.needs === undefined || item.needs === 'worn' || s.attuned);
};

/** The items working on a sheet, in the system's order. */
const workingItems = (definition, data) => {
  const names = carriedNames(data);
  const gear = gearNames(data);
  const lines = linesOf(data);
  return itemsOf(definition).filter((i) => works(i, names, data, gear, !!installOf(definition, i), definition, lines));
};

/** An installed item's cost as one of its features' modifiers (7e4): on what it costs against, named by the item. */
const costFeature = (definition, item) => {
  const install = installOf(definition, item);
  if (!install || typeof install.against !== 'string' || typeof item.cost !== 'number' || !Number.isFinite(item.cost) || item.cost === 0) return null;
  return { id: `${item.id}__cost`, label: item.label || item.id, modifiers: [{ target: install.against, amount: String(install.way === 'takes' ? -item.cost : item.cost) }] };
};

/** The features of the items working: [{ feature, item }], counted as unlocked features are (choices.js). */
const workingFeatures = (definition, data, working = workingItems(definition, data)) => working
  .flatMap((item) => [...list(item.features).filter((f) => isPlainObject(f) && typeof f.id === 'string'), ...(costFeature(definition, item) ? [costFeature(definition, item)] : [])]
    .map((feature) => ({ feature, item })));

/** What has() reads of the items: has:<id> for each item working and each of its features. */
const itemsOwned = (definition, data, working = workingItems(definition, data)) => {
  const owned = {};
  for (const item of working) {
    owned[`has:${item.id}`] = 1;
    for (const f of list(item.features)) if (isPlainObject(f) && typeof f.id === 'string') owned[`has:${f.id}`] = 1;
  }
  return owned;
};

/** What the sheet shows of the items (7e3): each carried one's state and whether it works, and each slot's count and use. */
const itemsShown = (definition, data, readValue = () => null, pools = null) => {
  const names = carriedNames(data);
  const gear = gearNames(data);
  const installs = installsOf(definition);
  const lines = linesOf(data);
  return {
    // A carried item, or one installed with its line anywhere in the gear.
    items: itemsHeld(definition, data).filter((i) => carriedIn(names, i) || (installOf(definition, i) && carriedIn(gear, i))).map((i) => {
      const s = stateOf(data, i.id);
      const installed = !!installOf(definition, i);
      // A spell (9d3a2): needs the slot it is prepared in, or nothing (carried), and says so where it is always ready.
      const held = heldItem(definition, data, i, lines);
      const spell = spellOf(definition, held);
      if (spell) {
        const ready = alwaysReady(definition, data, spell);
        const granted = grantedOf(definition, data).get(i.id);
        // Too high for any pool the character has (9d3d): shown, marked, only the GM prepares it.
        const high = !!pools && !inReach(pools, spell.level, costOf(held));
        return { id: i.id, needs: ready ? 'carried' : spell.slot, spell: true, ...(ready ? { ready: true } : {}), ...(granted ? { granted } : {}), ...(s.attuned && !ready ? { attuned: true } : {}), ...(high ? { high: true } : {}),
          ...(works(i, names, data, gear, false, definition, lines) ? { working: true } : {}) };
      }
      return { id: i.id, needs: i.needs || 'worn', ...(s.worn && !installed ? { worn: true } : {}), ...(s.attuned && !installed ? { attuned: true } : {}),
        ...(s.installed && installed ? { installed: true } : {}), ...(works(i, names, data, gear, installed) ? { working: true } : {}) };
    }),
    // This character's count, and (9d2b) what the system gives them, a formula read on their sheet.
    slots: slotsOf(definition).map((s) => ({ id: s.id, count: slotCount(definition, data, s, readValue), standard: slotStandard(s, readValue), used: slotUsed(definition, data, s.id, names) })),
    // Each install (7e4): what its costs come to, the value it costs against as it reads now, and its limit.
    ...(installs.length ? { installs: installs.map((s) => ({ id: s.id, used: installedCost(definition, data, s.id, gear), value: readValue(`@${s.against}`), limit: readValue(s.limit) })) } : {}),
  };
};

/** What the items installed of an install cost, all told (7e4). */
const installedCost = (definition, data, installId, gear = gearNames(data)) => itemsOf(definition)
  .filter((i) => i.needs === installId && stateOf(data, i.id).installed && carriedIn(gear, i))
  .reduce((n, i) => n + (typeof i.cost === 'number' && Number.isFinite(i.cost) ? i.cost : 0), 0);

/** The names of the lines installed (7e4), lowercased: a shop won't buy one. */
const installedNames = (definition, data) => {
  const gear = gearNames(data);
  return new Set(itemsOf(definition).filter((i) => installOf(definition, i) && stateOf(data, i.id).installed && carriedIn(gear, i))
    .map((i) => i.label.trim().toLowerCase()));
};

/** The sheet with one item's state, nothing kept for one with none, nothing for a sheet with none. */
const withState = (data, id, state) => {
  const all = { ...(isPlainObject(data[WORN_KEY]) ? data[WORN_KEY] : {}) };
  const kept = { ...(state.worn ? { worn: true } : {}), ...(state.attuned ? { attuned: true } : {}), ...(state.installed ? { installed: true } : {}),
    ...((state.attuned || state.installed) && state.anyway ? { anyway: true } : {}) };
  if (Object.keys(kept).length) all[id] = kept; else delete all[id];
  const { [WORN_KEY]: gone, ...rest } = data;
  return Object.keys(all).length ? { ...rest, [WORN_KEY]: all } : rest;
};

/** Whether an item's ITEMS NEEDED (9d6d) has one a use takes (USED): its CAST line then offers USE. */
const usesMaterials = (definition, item) => {
  const type = typesOf(definition).find((t) => t.id === typeNamed(definition, item.type).id);
  const values = isPlainObject(item.values) ? item.values : {};
  return !!type && type.columns.some((c) => c.kind === 'items' && !valueProblem(c, values[c.id], { known: () => true, refused: (n) => `@${n}` })
    && values[c.id].some((n) => n.used === true));
};
/** Whether USE is ticked for an item on this sheet (9d6d3a). */
const usingMaterials = (data, itemId) => isPlainObject(data) && isPlainObject(data[MATERIALS_KEY]) && data[MATERIALS_KEY][itemId] === true;

/**
 * Wearing and attuning (7e3): { kind: 'wear' | 'takeOff' | 'attune' | 'end', item } on the player's own or the GM's, and
 * { kind: 'slots', slot, count } the GM's own number of a slot for this character (null: the system's). An item is named
 * by its id. ATTUNE with no slot free is the GM's alone (ATTUNE ANYWAY). Gives { ok: true, data } or { ok: false, error }.
 */
const itemAction = (definition, data, action, { gm = false, readValue = () => null, pools = null } = {}) => {
  const sheet = isPlainObject(data) ? data : {};
  const kind = isPlainObject(action) ? action.kind : null;
  const fail = (error) => ({ ok: false, error });
  if (kind === 'slots') {
    if (!gm) return fail('That is the GM\'s to do');
    const slot = slotsOf(definition).find((s) => s.id === action.slot);
    if (!slot) return fail('No such slot');
    const own = { ...(isPlainObject(sheet[SLOTS_KEY]) ? sheet[SLOTS_KEY] : {}) };
    if (action.count === null || action.count === undefined) delete own[slot.id];
    else if (!Number.isInteger(action.count) || action.count < 0 || action.count > LIMITS.count) return fail(`From 0 to ${LIMITS.count}`);
    else own[slot.id] = action.count;
    const { [SLOTS_KEY]: gone, ...rest } = sheet;
    return { ok: true, data: Object.keys(own).length ? { ...rest, [SLOTS_KEY]: own } : rest };
  }
  // USE on a CAST line (9d6d3a): ticked or not, kept for the next cast; for an item whose ITEMS NEEDED a use takes.
  if (kind === 'useMaterials') {
    const item = itemsHeld(definition, sheet).find((i) => i.id === action.item);
    if (!item) return fail('No such item');
    // As they have it (2026-12-17): a spell written by hand, or one whose materials they changed.
    if (!usesMaterials(definition, heldItem(definition, sheet, item))) return fail(`${item.label || item.id} uses nothing up`);
    if (typeof action.on !== 'boolean') return fail('USE is on or off');
    const all = { ...(isPlainObject(sheet[MATERIALS_KEY]) ? sheet[MATERIALS_KEY] : {}) };
    if (action.on) all[item.id] = true; else delete all[item.id];
    const { [MATERIALS_KEY]: gone, ...rest } = sheet;
    return { ok: true, data: Object.keys(all).length ? { ...rest, [MATERIALS_KEY]: all } : rest };
  }
  if (!['wear', 'takeOff', 'attune', 'end', 'install', 'uninstall'].includes(kind)) return fail('Nothing to do');
  const item = itemsHeld(definition, sheet).find((i) => i.id === action.item);
  if (!item) return fail('No such item');
  const name = item.label || item.id;
  const state = stateOf(sheet, item.id);
  const names = carriedNames(sheet);
  const install = installOf(definition, item);
  // Installed (7e4): INSTALL with room, or the GM's anyway; REMOVE, the cost back at once.
  if (kind === 'install' || kind === 'uninstall') {
    if (!install) return fail(`${name} isn't installed: it is ${item.needs === 'carried' ? 'carried' : 'worn'}`);
    if (kind === 'uninstall') {
      if (!state.installed) return fail(`${name} isn't installed`);
      return { ok: true, data: withState(sheet, item.id, { ...state, installed: false, anyway: false }) };
    }
    if (state.installed) return fail(`${name} is installed already`);
    if (!carriedIn(gearNames(sheet), item)) return fail(`${name} isn't in their gear`);
    const cost = typeof item.cost === 'number' && Number.isFinite(item.cost) ? item.cost : 0;
    const now = readValue(`@${install.against}`);
    const limit = readValue(install.limit);
    // Past the limit, or unknowable: the GM's to allow. A hair's rounding is no reason to refuse.
    const after = now === null ? null : install.way === 'takes' ? now - cost : now + cost;
    const over = after === null || limit === null || (install.way === 'takes' ? after < limit - 1e-9 : after > limit + 1e-9);
    if (over && !gm) return fail(`${name} would take ${String(install.label || install.id).toUpperCase()} past its limit: only your GM can install it`);
    return { ok: true, data: withState(sheet, item.id, { ...state, installed: true, anyway: over }) };
  }
  if (install) return fail(`${name} is installed, not worn`);
  // A spell (9d3a2): PREPARE (attune) and UNPREPARE (end), never worn.
  const held = heldItem(definition, sheet, item);
  const spell = spellOf(definition, held);
  if (spell) {
    if (kind === 'wear' || kind === 'takeOff') return fail(`${name} is a spell: it is prepared, never worn`);
    if (kind === 'end') {
      if (!state.attuned) return fail(`${name} isn't prepared`);
      return { ok: true, data: withState(sheet, item.id, { ...state, attuned: false }) };
    }
    if (alwaysReady(definition, sheet, spell)) return fail(`${name} is always ready: nothing to prepare`);
    const slot = slotsOf(definition).find((s) => s.id === spell.slot);
    if (!slot) return fail(`${name} has no slot to be prepared in`);
    const word = String(slot.label || slot.id);
    if (state.attuned) return fail(`${name} is ${word.toLowerCase()} already`);
    if (!carriedIn(names, item)) return fail(`${name} isn't in their book: a line of their gear, readied or stowed`);
    const full = slotUsed(definition, sheet, slot.id, names) >= slotCount(definition, sheet, slot, readValue);
    if (full && !gm) return fail(`No ${word.toUpperCase()} free: unprepare one first, or ask your GM`);
    // Too high for any pool the character has (9d3d): only the GM prepares it.
    const high = !!pools && !inReach(pools, spell.level, costOf(held));
    if (high && !gm) return fail(`${name} is a level ${spell.level} spell: no slot that high yet. Ask your GM`);
    return { ok: true, data: withState(sheet, item.id, { ...state, attuned: true, anyway: full || high }) };
  }
  if (kind === 'wear') {
    if (!carriedIn(names, item)) return fail(`${name} isn't in their gear, readied or stowed`);
    if (item.needs === 'carried') return fail(`${name} works while carried: nothing to wear`);
    if (state.worn) return fail(`${name} is worn already`);
    return { ok: true, data: withState(sheet, item.id, { ...state, worn: true }) };
  }
  if (kind === 'takeOff') {
    if (!state.worn) return fail(`${name} isn't worn`);
    // Still attuned, its slot still used, until it is ENDed.
    return { ok: true, data: withState(sheet, item.id, { ...state, worn: false }) };
  }
  if (kind === 'end') {
    if (!state.attuned) return fail(`${name} isn't attuned`);
    // Anyway goes with it: nothing attuned keeps none (withState).
    return { ok: true, data: withState(sheet, item.id, { ...state, attuned: false }) };
  }
  const slot = slotsOf(definition).find((s) => s.id === item.needs);
  if (!slot) return fail(`${name} needs no slot`);
  if (state.attuned) return fail(`${name} is ${String(slot.label || slot.id).toLowerCase()} already`);
  if (!state.worn || !carriedIn(names, item)) return fail(`Wear ${name} first`);
  const full = slotUsed(definition, sheet, slot.id, names) >= slotCount(definition, sheet, slot, readValue);
  if (full && !gm) return fail(`No ${String(slot.label || slot.id).toUpperCase()} free: end one first, or ask your GM`);
  return { ok: true, data: withState(sheet, item.id, { ...state, attuned: true, anyway: full }) };
};

/** What an item needs and its words, as GIVE.EXE and the gift's notice say it: "NEEDS ATTUNED · A heavy iron band." */
const itemWords = (definition, item) => {
  const slot = slotsOf(definition).find((s) => s.id === item.needs);
  const needs = slot ? `NEEDS ${String(slot.label || slot.id).toUpperCase()}` : item.needs === 'carried' ? 'WORKS CARRIED' : 'WORKS WORN';
  return typeof item.description === 'string' && item.description.trim() ? `${needs} · ${item.description.trim()}` : needs;
};

/** The system's items as GIVE.EXE lists them (7e3b): free, each with what it needs and its words. */
const itemsGivable = (definition) => itemsOf(definition).filter((i) => typeof i.label === 'string' && i.label.trim())
  .map((i) => ({ id: i.id, name: i.label.trim(), price: 0, holds: itemWords(definition, i) }));

module.exports = { ARMOR_COUNTS, spellOf, heldItem, heldLine, itemsHeld, hasItems, alwaysReady, classesHeld, classPrepares, ITEM_KEYS, LIMITS, NEEDS, WAYS, WORN_KEY, SLOTS_KEY, MATERIALS_KEY, usesMaterials, usingMaterials, slotsOf, installsOf, installOf, itemsOf, checkItems, carriedNames, carriedIn, gearNames, stateOf, slotCount, slotStandard, slotUsed, workingItems, workingFeatures, itemsOwned, itemsShown, installedCost, installedNames, itemAction, itemWords, itemsGivable };
