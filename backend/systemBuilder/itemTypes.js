// Item types (8a1; approved mockup docs/mockups/item-types.html, 2026-11-14): what kind of thing an item is, and the
// columns that kind has, made on the builder's ITEMS page.
//
//   items: {
//     types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [
//       { id: 'damage', label: 'DAMAGE', kind: 'damage' },              // dice that are damage (8b types and applies them)
//       { id: 'healing', label: 'HEALING', kind: 'heal' },              // dice that give health back (healing.js says to whom)
//       { id: 'effect', label: 'EFFECT', kind: 'dice' },                // any other roll
//       { id: 'range', label: 'RANGE', kind: 'text' },
//       { id: 'ammo', label: 'AMMO', kind: 'count', button: 'FIRE',     // so many of so many, spent by its button,
//         refill: 'long_rest', reload: ['pistol_rounds'] },            //   refilled by a rest or from items carried,
//                                                                     //   RELOAD taking `reload_takes: 'action'` of a turn (actionKinds.js)
//       { id: 'weight', label: 'WEIGHT', kind: 'number', unit: 'LB' },
//       { id: 'grade', label: 'GRADE', kind: 'pick', options: ['LIGHT', 'HEAVY'] },
//       { id: 'classes', label: 'CLASSES', kind: 'classes' },          // 9d3a: several of the game's classes, by id
//       { id: 'materials', label: 'MATERIALS', kind: 'items' },        // 9d6d: items each line needs, with counts
//     ],
//     cast: 'pools', prepared: 'prepared' }],                          // 9d3a: a type of spells (below)
//     list: [{ id: 'pistol', label: 'Pistol', type: 'weapons', values: { damage: '2d6', range: '30 m', ammo: 6, weight: 2 } }],
//   }
//
// A system that makes no types of its own has GEAR (WEIGHT, PRICE). An item says its type (the first, unsaid) and fills
// its columns: a NUMBER a number, TEXT words, DAMAGE and DICE dice reading the sheet (1d8 + @might_mod), a COUNT the most
// it holds, PICK ONE one of the column's words.
//
// A line of a sheet's gear may say its type and fill its own columns, for a thing made by hand ("a stick, 1d4"); one named
// like an item of the system's takes that item's. A COUNT's current number is kept on the line, `counts: { ammo: 4 }`, as
// many as it holds where nothing has been spent.
//
// A type of spells (9d3a; approved mockup docs/mockups/spells-at-the-table.html, 2026-12-09, all recommended): CAST FROM THE
// CASTING POOLS (`cast: 'pools'`), its lines' button CAST paid from a pool, and PREPARED IN a slot (`prepared`, a slot of
// SLOTS & INSTALLS), each line of it waiting in the book until prepared, a cantrip (LEVEL 0) never. A CLASSES column is
// several of the game's classes (the options of its lists with levels): each class's list, and who may buy or cast it.
//
// Pure: checks and reads. Nothing here loads the CHOICES module: the sheet's names and the rests come in as tools.

const { boxProblem } = require('./tierRolls');
const { damageProblem } = require('./damageText');
const { damageTypesOf } = require('./damageTypes');
const { takesProblem, takesShown } = require('./actionKinds');
const { attacksProblem, animationProblem, canAttack, isHit, typeAttacks } = require('./attackWays');
const { isSkillHit, withHitBy } = require('./skillHit');

/** A DAMAGE column's MOST LINES ARE (8b2b) as a hit says it, or null: its type's name in capitals, where that type is on. */
const usualOf = (definition, column) => {
  const t = typeof column.usual === 'string' ? damageTypesOf(definition).find((d) => d.id === column.usual) : null;
  return t ? t.name.toUpperCase() : null;
};
const { BUILDING_TYPES } = require('../buildingTypes');
const { shopKindsOf, buysOf } = require('./buildings');

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);
const NAME = /^[a-z][a-z0-9_]{0,63}$/;

/** The sheet's gear lines, read as the sheet stores them (a JSON string or a list). */
const linesOf = (data) => {
  let rows = isPlainObject(data) ? data.inventory : undefined;
  if (typeof rows === 'string') { try { rows = JSON.parse(rows); } catch { rows = []; } }
  return list(rows);
};

/**
 * What a column holds: a number, words, damage dice, any other dice, a count spent and refilled, one word of a few, classes;
 * (9d6a; approved mockup docs/mockups/spell-details.html) dice added for each level a spell is cast above its own
 * (PER LEVEL ABOVE, `per_level`, only on a type of spells), and a MARK, on or off on each item, its name a tag on the line.
 * And (9d6d; approved mockup docs/mockups/material-components.html, 2026-12-12) ITEMS NEEDED (`items`): the game's items a
 * line needs, each with how many and whether using it USES them (the user: not USED UP, which sounds like the last), `[{ item: 'sulfur', count: 1, used: true }]`. On any
 * type; shown on the sheet as carried or not, and never stops anything. And (2026-12-15) HEALING (`heal`): dice that give health
 * back, sent from the tray to who they heal.
 */
const KINDS = ['number', 'text', 'damage', 'heal', 'dice', 'count', 'pick', 'classes', 'per_level', 'mark', 'items'];
/** The kinds as the builder names them, for a problem's words. */
const KIND_WORDS = 'NUMBER, TEXT, DAMAGE, HEALING, DICE, COUNT, PICK ONE, CLASSES, PER LEVEL ABOVE, MARK or ITEMS NEEDED';
const LIMITS = { types: 10, columns: 20, options: 20, word: 30, text: 200, dice: 400, count: 1000, reload: 10, number: 1000000000, unit: 12, needs: 10, needed: 99 };
/** The keys of one item an ITEMS NEEDED value needs (9d6d). */
const NEED_KEYS = new Set(['item', 'count', 'used']);
const TYPE_KEYS = new Set(['id', 'label', 'one', 'columns', 'sold_at', 'on_sheet', 'cast', 'prepared', 'buy_back', 'takes', 'attacks', 'animation']);
/** What a type of spells is cast from (9d3a): the casting pools. */
const CASTS = ['pools'];
/**
 * Where a type's lines sit on the sheet's GEAR tab (G1; approved mockup docs/mockups/sheet-gear-layout.html, 2026-11-20):
 * EQUIPPED (worn or wielded), USABLE (used up or used often: potions, ammo, kits) or PACK. Unsaid, PACK, as GEAR starts.
 */
const BANDS = ['equipped', 'usable', 'pack'];
const DEFAULT_BAND = 'pack';
/** A type's band: what it says, else PACK. */
const bandOf = (type) => (type && BANDS.includes(type.on_sheet) ? type.on_sheet : DEFAULT_BAND);
const BASE = ['id', 'label', 'kind'];
const COLUMN_KEYS = {
  // A DAMAGE column's MOST LINES ARE (8b2b): the damage type a new line of it starts as.
  number: new Set([...BASE, 'unit']), text: new Set(BASE), damage: new Set([...BASE, 'usual']), dice: new Set(BASE), heal: new Set(BASE),
  count: new Set([...BASE, 'button', 'refill', 'reload', 'reload_takes']), pick: new Set([...BASE, 'options']), classes: new Set(BASE),
  per_level: new Set(BASE), mark: new Set(BASE), items: new Set(BASE),
};

/**
 * The game's classes (9d3a), what a CLASSES column picks from: each option of its lists with levels, by id and name, each id
 * once. None in a game without levelled lists.
 */
const classesOf = (definition) => {
  const seen = new Set();
  return list(isPlainObject(definition) ? definition.choices : undefined)
    // And (9d4b3) a list set ITS OPTIONS HAVE SPELL LISTS: a Priest's domains, a Mage's traditions.
    .filter((c) => isPlainObject(c) && (c.levelled === true || c.spell_lists === true))
    .flatMap((c) => list(c.options))
    .filter((o) => isPlainObject(o) && typeof o.id === 'string' && !seen.has(o.id) && seen.add(o.id))
    .map((o) => ({ id: o.id, label: typeof o.label === 'string' && o.label.trim() ? o.label : o.id }));
};
/** What a system with no types of its own has. */
const GEAR = { id: 'gear', label: 'GEAR', one: 'Gear', columns: [{ id: 'weight', label: 'WEIGHT', kind: 'number', unit: 'LB' }, { id: 'price', label: 'PRICE', kind: 'number' }] };

/** The game's items (9d6d), what an ITEMS NEEDED column picks from: each by id and name, each id once. */
const itemsKnown = (definition) => {
  const seen = new Set();
  return list(isPlainObject(definition) && isPlainObject(definition.items) ? definition.items.list : undefined)
    .filter((i) => isPlainObject(i) && typeof i.id === 'string' && !seen.has(i.id) && seen.add(i.id))
    .map((i) => ({ id: i.id, label: typeof i.label === 'string' && i.label.trim() ? i.label.trim() : i.id }));
};

/**
 * The types worked out for each definition, kept while its types, items and lists are the ones they were read from. Asked for by
 * every item of a sheet, and reading every item each time, a game of 450 took seconds to save a sheet (2026-12-28).
 */
const typesFor = new WeakMap();
/** The system's types, those well formed enough to read, each with its columns; GEAR where it makes none. Shared: never changed. */
const typesOf = (definition) => {
  if (!isPlainObject(definition)) return [GEAR];
  const { types, list: items } = isPlainObject(definition.items) ? definition.items : {};
  const kept = typesFor.get(definition);
  if (kept && kept.types === types && kept.items === items && kept.choices === definition.choices) return kept.made;
  const made = typesMade(definition);
  typesFor.set(definition, { types, items, choices: definition.choices, made });
  return made;
};
const typesMade = (definition) => {
  // A CLASSES column read with the game's classes (9d3a), and ITEMS NEEDED with its items (9d6d), to be checked and named.
  const classes = classesOf(definition);
  const items = itemsKnown(definition);
  const own = list(isPlainObject(definition && definition.items) ? definition.items.types : undefined)
    .filter((t) => isPlainObject(t) && typeof t.id === 'string')
    .map((t) => ({ ...t, columns: list(t.columns).filter((c) => isPlainObject(c) && typeof c.id === 'string' && KINDS.includes(c.kind))
      .map((c) => (c.kind === 'classes' ? { ...c, classes } : c.kind === 'items' ? { ...c, items } : c)) }));
  return own.length ? own : [GEAR];
};
/** Whether the system makes types of its own. */
const ownTypes = (definition) => list(isPlainObject(definition && definition.items) ? definition.items.types : undefined).some((t) => isPlainObject(t) && typeof t.id === 'string');

/** The kinds of building that are shops: what a type can be SOLD AT (8a7a2). */
const SHOP_TYPES = BUILDING_TYPES.filter((t) => t.shop).map((t) => t.id);
/** Where a type is sold where the GM hasn't said (8a7a2): the General Store, so its lines are on sale somewhere from the start. */
const DEFAULT_SOLD_AT = ['general_store'];

/** The kinds of shop a type's lines are sold at (8a7a2; decided 2026-11-20): what it says, else the General Store. */
// The game's own shops (8a7b) count where the definition is given: they are its alone; told no game, the app's six.
const soldAt = (type, definition) => {
  const kinds = shopKindsOf(definition);
  return Array.isArray(type && type.sold_at) ? type.sold_at.filter((id) => kinds.includes(id)) : DEFAULT_SOLD_AT;
};

/** The shelves of the system's own types a kind of building sells (8a7a2): `type:<id>` for each sold at it. None without types of its own. */
const typeShelvesAt = (definition, buildingType) => (ownTypes(definition)
  ? typesOf(definition).filter((t) => soldAt(t, definition).includes(buildingType)).map((t) => `type:${t.id}`) : []);

/**
 * The shelves a kind of shop buys back from (8a7b1b): those it sells (`sold`), or, where it BUYS ANYTHING, every shelf this
 * game prices: the app's catalogues it has on (`onCatalogues`) and each of its own types'.
 */
const boughtAt = (definition, buildingType, sold, onCatalogues) => (buysOf(definition, buildingType) === 'anything'
  ? [...new Set([...sold, ...onCatalogues, ...(ownTypes(definition) ? typesOf(definition).map((t) => `type:${t.id}`) : [])])] : sold);

/**
 * The type of an item or a line that names none (9d3c): the first that isn't a type of spells, or the first. A game listing
 * SPELLS first (Testfall) put every untyped Knife in it, and made it a spell.
 */
const defaultType = (types) => types.find((t) => !CASTS.includes(t.cast)) || types[0];

/** A spell's SAVE (9d6a2): a TEXT column called SAVE, by its id or its name. */
const isSave = (c) => !!c && c.kind === 'text' && (c.id === 'save' || String(c.label || '').trim().toUpperCase() === 'SAVE');

/** The type an item or a line is: the one it names, or the default. */
const typeNamed = (definition, id) => { const types = typesOf(definition); return types.find((t) => t.id === id) || defaultType(types); };

/** Why a value doesn't fit its column, or null. `names` tells the sheet's names, for dice reading them. */
const valueProblem = (column, value, names) => {
  switch (column.kind) {
    case 'number': return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= LIMITS.number ? null : 'A number';
    case 'text': return typeof value === 'string' && value.length <= LIMITS.text ? null : `Words, at most ${LIMITS.text} characters`;
    case 'damage': case 'heal': case 'dice': case 'per_level': {
      if (typeof value !== 'string' || !value.trim()) return column.kind === 'per_level' ? 'Dice added for each level above, like 1d6' : 'Dice, like 1d8 + @might_mod';
      if (value.length > LIMITS.dice) return `At most ${LIMITS.dice} characters`;
      // A HIT may be a skill's own roll (skillHit.js), "roll handgun": told no game, only its shape is read.
      if (column.kind === 'dice' && isSkillHit(value)) return !isHit(column) ? 'Only a HIT is a skill\'s roll' : names.rolled ? names.rolled(value) : null;
      // DAMAGE names its type after its dice (8b2a, damageText.js): "2d6 FIRE DMG", "1d8 SLASHING + 2d6 FIRE".
      return column.kind === 'damage' ? damageProblem(value, withHitBy(names)) : boxProblem(value, names);
    }
    // A MARK (9d6a): on, or not there at all.
    case 'mark': return value === true ? null : 'On, or nothing';
    case 'count': return Number.isInteger(value) && value >= 0 && value <= LIMITS.count ? null : `How many it holds: 0 to ${LIMITS.count}`;
    case 'pick': return list(column.options).includes(value) ? null : `One of ${list(column.options).join(', ') || 'its words'}`;
    // Several of the game's classes (9d3a), by id, each once; the column read through typesOf knows them.
    case 'classes': {
      const known = list(column.classes);
      const some = `Some of ${known.map((c) => c.label).join(', ') || 'the game\'s classes'}`;
      if (!Array.isArray(value) || !value.length) return some;
      if (value.some((id) => !known.some((c) => c.id === id))) return some;
      return new Set(value).size === value.length ? null : 'A class is there twice';
    }
    // ITEMS NEEDED (9d6d): some of the game's items, each once, with how many (1 to 99) and USED on or unsaid. The column
    // read through typesOf knows the items.
    case 'items': {
      const known = list(column.items);
      if (!Array.isArray(value) || !value.length) return 'Some of the game\'s items, each with how many';
      if (value.length > LIMITS.needs) return `At most ${LIMITS.needs} items`;
      const seen = new Set();
      for (const n of value) {
        if (!isPlainObject(n) || Object.keys(n).some((k) => !NEED_KEYS.has(k))) return 'Each an item, how many, and whether a use takes them';
        if (!known.some((i) => i.id === n.item)) return typeof n.item === 'string' ? `No item is called ${n.item}` : 'An item of this game';
        if (seen.has(n.item)) return `${known.find((i) => i.id === n.item).label} is there twice`;
        seen.add(n.item);
        if (!Number.isInteger(n.count) || n.count < 1 || n.count > LIMITS.needed) return `How many: 1 to ${LIMITS.needed}`;
        if (n.used !== undefined && n.used !== true) return 'USED is on, or unsaid';
      }
      return null;
    }
    default: return 'Not a kind of column';
  }
};

/**
 * Problems with a definition's item types, pushed onto `problems`. `tools`: CHOICES' own `text` and `keys`, the most a
 * label is, `itemIds` the system's items (a COUNT reloads from them) and `restIds` its rests (one refills it).
 */
const checkTypes = (definition, problems, { text, keys, labelMost, itemIds = new Set(), restIds = new Set() }) => {
  const types = isPlainObject(definition.items) ? definition.items.types : undefined;
  if (types === undefined) return;
  if (!Array.isArray(types)) { problems.push({ where: 'items, types', message: 'Must be a list of item types' }); return; }
  if (types.length > LIMITS.types) problems.push({ where: 'items, types', message: `At most ${LIMITS.types} item types` });
  const ids = new Set();
  types.slice(0, LIMITS.types).forEach((t, i) => {
    const where = isPlainObject(t) && typeof t.id === 'string' ? `type ${t.id}` : `type ${i + 1}`;
    if (!isPlainObject(t)) { problems.push({ where, message: 'Must be an item type' }); return; }
    keys(t, TYPE_KEYS, where, 'an item type');
    if (typeof t.id !== 'string' || !NAME.test(t.id)) problems.push({ where, message: 'Ids use lowercase letters, digits and _, starting with a letter' });
    else if (ids.has(t.id)) problems.push({ where, message: 'Another item type has this id already' });
    else ids.add(t.id);
    text(t.label, `${where}, label`, labelMost, { required: true });
    text(t.one, `${where}, one`, labelMost);
    // Where its lines are sold (8a7a2): a list of the kinds of shop, each once.
    // Its band on the sheet (G1): one of the three.
    if (t.on_sheet !== undefined && !BANDS.includes(t.on_sheet)) problems.push({ where: `${where}, on_sheet`, message: 'EQUIPPED, USABLE or PACK' });
    // Whether shops buy its lines back (9d3e).
    if (t.buy_back !== undefined && typeof t.buy_back !== 'boolean') problems.push({ where: `${where}, buy_back`, message: 'On or off' });
    // What using one of them TAKES of a turn (actionKinds.js).
    const taking = takesProblem(definition, t.takes);
    if (taking) problems.push({ where: `${where}, takes`, message: taking });
    // MELEE or RANGED (attackWays.js).
    const attacking = attacksProblem(t.attacks);
    if (attacking) problems.push({ where: `${where}, attacks`, message: attacking });
    const playing = animationProblem(t.animation);
    if (playing) problems.push({ where: `${where}, animation`, message: playing });
    // A type of spells (9d3a): cast from the pools, and prepared in one of the system's slots.
    if (t.cast !== undefined && !CASTS.includes(t.cast)) problems.push({ where: `${where}, cast`, message: 'pools (the casting pools), or nothing' });
    if (t.prepared !== undefined) {
      const slots = list(isPlainObject(definition.items) ? definition.items.slots : undefined).filter(isPlainObject);
      if (!slots.some((s) => s.id === t.prepared)) problems.push({ where: `${where}, prepared`, message: typeof t.prepared === 'string' ? `No slot is called ${t.prepared}` : 'One of this system\'s slots, or nothing' });
    }
    if (t.sold_at !== undefined) {
      if (!Array.isArray(t.sold_at)) problems.push({ where: `${where}, sold_at`, message: 'A list of the kinds of shop that sell it' });
      else t.sold_at.forEach((id, n) => {
        if (!shopKindsOf(definition).includes(id)) problems.push({ where: `${where}, sold_at ${n + 1}`, message: `No kind of shop is called ${String(id)}` });
        else if (t.sold_at.indexOf(id) !== n) problems.push({ where: `${where}, sold_at ${n + 1}`, message: 'Said twice' });
      });
    }
    if (t.columns === undefined) return;
    if (!Array.isArray(t.columns)) { problems.push({ where: `${where}, columns`, message: 'Must be a list of columns' }); return; }
    if (t.columns.length > LIMITS.columns) problems.push({ where: `${where}, columns`, message: `At most ${LIMITS.columns} columns` });
    const cols = new Set();
    t.columns.slice(0, LIMITS.columns).forEach((c, k) => {
      const cw = isPlainObject(c) && typeof c.id === 'string' ? `${where}, column ${c.id}` : `${where}, column ${k + 1}`;
      if (!isPlainObject(c)) { problems.push({ where: cw, message: 'Must be a column' }); return; }
      if (typeof c.id !== 'string' || !NAME.test(c.id)) problems.push({ where: cw, message: 'Ids use lowercase letters, digits and _, starting with a letter' });
      else if (cols.has(c.id)) problems.push({ where: cw, message: 'Another column of this type has this id already' });
      else cols.add(c.id);
      text(c.label, `${cw}, label`, labelMost, { required: true });
      if (!KINDS.includes(c.kind)) { problems.push({ where: `${cw}, kind`, message: KIND_WORDS }); return; }
      keys(c, COLUMN_KEYS[c.kind], cw, `a ${c.kind === 'pick' ? 'PICK ONE' : c.kind === 'per_level' ? 'PER LEVEL ABOVE' : c.kind === 'items' ? 'ITEMS NEEDED' : c.kind === 'heal' ? 'HEALING' : c.kind.toUpperCase()} column`);
      // PER LEVEL ABOVE (9d6a) adds when a spell is cast from a higher slot: only a type of spells is.
      if (c.kind === 'per_level' && !CASTS.includes(t.cast)) problems.push({ where: `${cw}, kind`, message: 'PER LEVEL ABOVE is for a type of spells: one CAST FROM THE CASTING POOLS' });
      if (c.kind === 'classes' && !classesOf(definition).length) problems.push({ where: `${cw}, kind`, message: 'CLASSES picks from the game\'s classes: a list with levels on CHOICES' });
      if (c.kind === 'number' && c.unit !== undefined) text(c.unit, `${cw}, unit`, LIMITS.unit);
      if (c.kind === 'pick') {
        const words = list(c.options);
        if (!Array.isArray(c.options) || !words.length) problems.push({ where: `${cw}, options`, message: 'The words to pick one of' });
        else if (words.length > LIMITS.options) problems.push({ where: `${cw}, options`, message: `At most ${LIMITS.options} words` });
        else if (words.some((w) => typeof w !== 'string' || !w.trim() || w.length > LIMITS.word)) problems.push({ where: `${cw}, options`, message: `Each a word or two, at most ${LIMITS.word} characters` });
        else if (new Set(words).size !== words.length) problems.push({ where: `${cw}, options`, message: 'A word is there twice' });
      }
      if (c.kind === 'damage' && c.usual !== undefined && !damageTypesOf(definition).some((d) => d.id === c.usual)) {
        problems.push({ where: `${cw}, usual`, message: typeof c.usual === 'string' ? `No damage type that is on is called ${c.usual}` : 'A damage type, or nothing' });
      }
      if (c.kind === 'count') {
        if (c.button !== undefined) text(c.button, `${cw}, button`, LIMITS.word, { required: true });
        if (c.refill !== undefined && !restIds.has(c.refill)) problems.push({ where: `${cw}, refill`, message: typeof c.refill === 'string' ? `No rest is called ${c.refill}` : 'A rest, or nothing' });
        const taking = takesProblem(definition, c.reload_takes);
        if (taking) problems.push({ where: `${cw}, reload_takes`, message: taking });
        if (c.reload !== undefined) {
          if (!Array.isArray(c.reload)) problems.push({ where: `${cw}, reload`, message: 'The items it reloads from' });
          else if (c.reload.length > LIMITS.reload) problems.push({ where: `${cw}, reload`, message: `At most ${LIMITS.reload} items` });
          else for (const r of c.reload) if (!itemIds.has(r)) problems.push({ where: `${cw}, reload`, message: typeof r === 'string' ? `No item is called ${r}` : 'An item of this system' });
        }
      }
    });
  });
};

/** Problems with an item's type and its values, pushed onto `problems`. `names` tells the sheet's names, for dice. */
const checkItemType = (definition, item, where, problems, names) => {
  const types = typesOf(definition);
  if (item.type !== undefined && !types.some((t) => t.id === item.type)) problems.push({ where: `${where}, type`, message: typeof item.type === 'string' ? `No item type is called ${item.type}` : 'One of this system\'s item types' });
  if (item.values === undefined) return;
  if (!isPlainObject(item.values)) { problems.push({ where: `${where}, values`, message: 'Must say each column\'s value' }); return; }
  const type = typeNamed(definition, item.type);
  const columns = new Map(type.columns.map((c) => [c.id, c]));
  for (const [id, value] of Object.entries(item.values)) {
    const column = columns.get(id);
    if (!column) { problems.push({ where: `${where}, values, ${id}`, message: `${type.one || type.label} has no column called ${id}` }); continue; }
    const problem = valueProblem(column, value, names);
    if (problem) problems.push({ where: `${where}, values, ${id}`, message: problem });
    // An item needing itself (9d6d) is a loop the sheet can't show.
    else if (column.kind === 'items' && value.some((n) => n.item === item.id)) problems.push({ where: `${where}, values, ${id}`, message: 'An item can\'t need itself' });
  }
};

/** The types as the sheet is told them: each column by name and kind, with what its kind needs (a reload by item name). */
const typesShown = (definition, items = []) => {
  const labels = new Map(items.map((i) => [i.id, i.label || i.id]));
  return typesOf(definition).map((t) => ({
    id: t.id, label: t.label || t.id, one: t.one || t.label || t.id,
    // The kinds of shop that sell it, the General Store where unsaid (8a7a2): the shop window's shelves follow it.
    sold_at: soldAt(t, definition),
    // Its band on the GEAR tab (G1), PACK where unsaid.
    on_sheet: bandOf(t),
    // A type of spells (9d3a): cast from the pools, prepared in a slot.
    ...(CASTS.includes(t.cast) ? { cast: t.cast } : {}),
    ...(typeof t.prepared === 'string' ? { prepared: t.prepared } : {}),
    // What using one made by hand TAKES; an item of the game's says its own (choices.js itemsRenderedOf).
    ...takesShown(definition, t.takes),
    // MELEE or RANGED, where its things can attack; an item says only its own.
    ...(canAttack(t) ? { attacks: typeAttacks(t) } : {}),
    columns: t.columns.map((c) => ({
      id: c.id, label: c.label || c.id, kind: c.kind,
      ...(c.kind === 'number' && typeof c.unit === 'string' && c.unit.trim() ? { unit: c.unit } : {}),
      ...(c.kind === 'pick' ? { options: list(c.options).filter((w) => typeof w === 'string') } : {}),
      // The game's classes to pick from (9d3a), by id and name.
      ...(c.kind === 'classes' ? { classes: list(c.classes) } : {}),
      // MOST LINES ARE (8b2b), by the name a hit says, where the type is on.
      ...(c.kind === 'damage' && usualOf(definition, c) ? { usual: usualOf(definition, c) } : {}),
      ...(c.kind === 'count' ? {
        button: typeof c.button === 'string' && c.button.trim() ? c.button : 'USE',
        ...(typeof c.refill === 'string' ? { refill: c.refill } : {}),
        ...(Array.isArray(c.reload) && c.reload.length ? { reload: c.reload.filter((r) => labels.has(r)).map((r) => labels.get(r)) } : {}),
        ...(takesShown(definition, c.reload_takes).takes ? { reload_takes: takesShown(definition, c.reload_takes).takes } : {}),
      } : {}),
    })),
  }));
};

/** An item's values that fit its columns, as the sheet is told them. */
const itemValues = (definition, item, names) => {
  const type = typeNamed(definition, item.type);
  const values = isPlainObject(item.values) ? item.values : {};
  return Object.fromEntries(type.columns.filter((c) => Object.prototype.hasOwnProperty.call(values, c.id) && !valueProblem(c, values[c.id], names)).map((c) => [c.id, values[c.id]]));
};

/** A type's own column read as an item's price (8a7a3a): a NUMBER column called `price`. */
const PRICE_COLUMN = 'price';
/** The most an item can cost, as a catalogue line can. */
const MOST_PRICE = 1000000000;
/** Whether a value is a price: a number, 0 up to the most. */
const isPrice = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MOST_PRICE;

/**
 * An item's price (8a7a3a; decided 2026-11-21, mockup docs/mockups/types-in-shops.html): its own PRICE, else its type's own
 * `price` NUMBER column's value, read as it, so a GM who made a PRICE column keeps every price they typed. Undefined with neither.
 */
const itemPrice = (definition, item) => {
  if (!isPlainObject(item)) return undefined;
  if (item.price !== undefined) return item.price;
  const value = isPlainObject(item.values) ? item.values[PRICE_COLUMN] : undefined;
  return typeNamed(definition, item.type).columns.some((c) => c.id === PRICE_COLUMN && c.kind === 'number') && isPrice(value) ? value : undefined;
};

/**
 * Whether an item is IN SHOPS (8a7a3a): as its switch says; an item saved before the switch was, by whether it has a price,
 * so a system made before this neither sells its unpriced items nor fills up with problems.
 */
const inShops = (definition, item) => (isPlainObject(item) && typeof item.in_shops === 'boolean' ? item.in_shops : itemPrice(definition, item) !== undefined);

/**
 * Whether shops buy one back (9d3e; approved mockup spells-in-shops, answer 1A): as the item says, else its type; unsaid, not spells,
 * and everything else.
 */
const buysBack = (definition, type, item = null) => {
  if (isPlainObject(item) && typeof item.buy_back === 'boolean') return item.buy_back;
  return typeof type.buy_back === 'boolean' ? type.buy_back : !CASTS.includes(type.cast);
};

/**
 * Which of the game's items a line is (2026-12-17, the user: a Cutlass renamed "should still be a cutlass just unique with a new name"):
 * the one its `item` names, kept on it once one of the game's is renamed, and nothing else; without one, the one named like it, as
 * before. `items` the game's; undefined for none.
 */
const itemOfLine = (items, line) => {
  if (!isPlainObject(line)) return undefined;
  if (typeof line.item === 'string' && line.item) return items.find((i) => isPlainObject(i) && i.id === line.item);
  const name = typeof line.name === 'string' ? line.name.trim().toLowerCase() : '';
  return name ? items.find((i) => isPlainObject(i) && typeof i.label === 'string' && i.label.trim().toLowerCase() === name) : undefined;
};
/** Whether a line is an item, by the same rule, the item at hand: its link, else its name. */
const lineIsItem = (line, item) => isPlainObject(line) && isPlainObject(item) && (typeof line.item === 'string' && line.item
  ? line.item === item.id
  : typeof line.name === 'string' && typeof item.label === 'string' && !!line.name.trim() && line.name.trim().toLowerCase() === item.label.trim().toLowerCase());

/**
 * Whether a line's own value says it has none of what its item has (2026-12-17, its card): a MARK switched off, ITEMS NEEDED emptied. A
 * definition never holds either (valueProblem), so only a line is asked.
 */
const clears = (column, value) => (column.kind === 'mark' && value === false) || (column.kind === 'items' && Array.isArray(value) && !value.length);

/**
 * A line of gear's columns (8a1): its type (its own, an item's of its name, or the first), each column's value (the
 * line's own where it fills one, else the item's), and each COUNT as { now, most }, `now` the line's own, held to 0 to
 * most, as many as it holds where unsaid. `items` are the system's, matched to the line by name. `names` tells the sheet's
 * names, for dice.
 */
const lineColumns = (definition, line, items, names) => {
  const l = isPlainObject(line) ? line : {};
  const item = itemOfLine(items, l);
  const types = typesOf(definition);
  const type = types.find((t) => t.id === l.type) || (item ? typeNamed(definition, item.type) : defaultType(types));
  const own = isPlainObject(l.values) ? l.values : {};
  const given = item && type.id === typeNamed(definition, item.type).id && isPlainObject(item.values) ? item.values : {};
  const values = {};
  const counts = {};
  for (const c of type.columns) {
    const pick = clears(c, own[c.id]) ? undefined : [own[c.id], given[c.id]].find((v) => v !== undefined && !valueProblem(c, v, names));
    if (c.kind === 'count') {
      const most = pick === undefined ? 0 : pick;
      const left = isPlainObject(l.counts) ? l.counts[c.id] : undefined;
      counts[c.id] = { now: Number.isInteger(left) ? Math.max(0, Math.min(most, left)) : most, most };
    } else if (pick !== undefined) values[c.id] = pick;
  }
  return { type: type.id, ...(item ? { item: item.id } : {}), values, counts };
};

module.exports = { buysBack, isSave, CASTS, classesOf, itemsKnown, BANDS, DEFAULT_BAND, bandOf, PRICE_COLUMN, MOST_PRICE, isPrice, itemPrice, inShops, KINDS, LIMITS, GEAR, NAME, SHOP_TYPES, DEFAULT_SOLD_AT, soldAt, typeShelvesAt, boughtAt, linesOf, typesOf, ownTypes, typeNamed, defaultType, valueProblem, checkTypes, checkItemType, typesShown, itemValues, clears, lineColumns, itemOfLine, lineIsItem };
