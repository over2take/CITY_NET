// Learning spells on a character's sheet (9d4a; approved mockup docs/mockups/magic-pools.html, answer 12A; learns.js says what
// a feature's LEARNS SPELLS is). Each unlocked feature that teaches spells has room for its count; a spell learned through it
// is written into the character's book (a STOWED line of their gear, of the spell's type) and kept by the feature
// (LEARNED_KEY), so the count is the feature's own and a spell taken back gives its room back.
//
//   learn    { feature, item }: a spell the feature offers (on one of its classes' lists, between its levels, not known
//            yet), while it has room; the player or the GM, the GM past the lists and levels, never past the count
//   unlearn  { feature, item }: a spell learned through it taken back, its line and what it was prepared as with it; the GM,
//            or a player while their character is being made
//   at LEVEL UP (9d4b2; the user, 2026-12-09): FINISH sends each feature's whole ticked list (withSpellsSet): what was given
//            up taken back, what is new learned, no more given up than its CHANGE AT LEVEL UP allows (the GM past it), never
//            past its count
//
// Pure: the sheet as stored the only thing trusted. pickAction (picking.js) hands these on; the sheet is told each feature's
// learning by workedOf (choices.js), for the picker at creation and LEVEL UP (9d4b).

const { unlockedOf, picksOf, rootOf, readerOn, PICKS_KEY } = require('./choices');
const { saysOf } = require('./castingPools');
const { itemsOf, spellOf, carriedNames, carriedIn, gearNames, WORN_KEY } = require('./items');
const { lineIsItem } = require('./itemTypes');
const { creatingNow } = require('./creation');
const { learnsOf } = require('./learns');
const { uniqueColumns } = require('./uniqueLines');

const LEARNED_KEY = '_learned';
const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);
const fail = (error) => ({ ok: false, error });

/** The sheet's learned spells, by the feature that taught them. */
const learnedOf = (data) => (isPlainObject(data) && isPlainObject(data[LEARNED_KEY]) ? data[LEARNED_KEY] : {});

/** The sheet's gear lines as stored: a JSON string (as the sheet keeps it) or a list. */
const linesOf = (data) => {
  let rows = isPlainObject(data) ? data.inventory : undefined;
  if (typeof rows === 'string') { try { rows = JSON.parse(rows); } catch { rows = []; } }
  return list(rows);
};
/** The sheet with its gear lines, kept in the form it had (a string unless it was a list). */
const withLines = (data, rows) => ({ ...data, inventory: Array.isArray(data.inventory) ? rows : JSON.stringify(rows) });

/**
 * MAY SWAP n AT EACH LEVEL UP (approved mockup docs/mockups/spells-attacks-rerolls.html, part 5, 2026-12-29): a class's `swaps`, counted over
 * everything it taught, its subclass's too, in place of what each feature says. { swaps: { option, label, count } }, or nothing.
 */
const swapsBy = (...options) => {
  const o = options.find((x) => isPlainObject(x) && Number.isInteger(x.swaps) && x.swaps >= 1);
  return o ? { swaps: { option: o.id, label: o.label || o.id, count: o.swaps } } : {};
};

/**
 * Each unlocked feature with LEARNS SPELLS on a character: { feature, count, learned (ids), left, classes (the lists it teaches
 * from, worked out: its own; the class it is a feature of; none, any spell), least, most (a number, or null for any) }. A
 * formula for `most` that can't be read on this sheet allows nothing past `least`. `extra`, the spells MORE TO PICK FROM adds to its class's
 * lists; `root`, the class it came by (a subclass's feature, its class's), or null; `own`, what its spells are cast with where that is ITS OWN.
 */
const learningsOf = (definition, data) => {
  const kept = learnedOf(data);
  let book = null;
  const inBook = () => { book = book || knownOf(definition, data); return book; };
  const read = readerOn(definition, data);
  const picks = picksOf(definition, data);
  const had = picks.flatMap((p) => { const root = rootOf(picks, p); return unlockedOf([p]).map((u) => ({ ...u, learns: learnsOf(u.feature), root: root && root.list.levelled === true ? root.option.id : null, byClass: root ? root.option : null })); });
  // MORE TO PICK FROM (2026-12-28), by the class it adds to; a feature of no class adds to every list.
  const more = had.filter((u) => u.learns && u.learns.more);
  const extraFor = (classes) => new Set(more.filter((u) => u.root === null || classes.includes(u.root) || classes.includes(u.option.id)).flatMap((u) => u.learns.more));
  return had.flatMap(({ feature, option, list: from, learns, root, byClass }) => {
    if (!learns || learns.more) return [];
    // Its own class, or (9d4b3) subclass with a spell list of its own.
    const classes = learns.classes.length ? learns.classes : (from.levelled === true || from.spell_lists === true ? [option.id] : []);
    let most = null;
    if (Number.isInteger(learns.most)) most = learns.most;
    else if (typeof learns.most === 'string') {
      const v = read(learns.most);
      // It gives a finite number or null. Never below its lowest level: that much it always teaches.
      most = typeof v === 'number' ? Math.max(learns.least, Math.floor(v)) : learns.least;
    }
    const also = { root, extra: extraFor(classes), ...(learns.own ? { own: learns.own } : {}), ...(learns.paid ? { paid: learns.paid } : {}), ...(learns.known ? { known: true } : swapsBy(option, byClass)) };
    if (learns.all) {
      // THE WHOLE LIST (9d4b3): every spell on its lists within its levels, known; nothing to pick.
      const it = { feature, option: option.id, count: 0, learned: [], left: 0, classes, least: learns.least, most, grows: typeof learns.most === 'string', change: 'none', all: true, always: learns.always, ...(learns.these ? { these: true } : {}), ...also };
      it.learned = itemsOf(definition).filter((i) => { const s = spellOf(definition, i); return !!s && (learns.these ? learns.these.includes(i.id) : onLists(it, s) && withinLevels(it, s)); }).map((i) => i.id);
      it.count = it.learned.length;
      return [it];
    }
    const marks = learns.known ? inBook() : null;
    // One marked and since gone from their book gives its room back.
    const learned = list(kept[feature.id]).filter((id) => typeof id === 'string' && (!marks || marks.has(id)));
    // `grows`: its highest level a formula, rising with the character, so the level just past it is shown coming.
    return [{ feature, option: option.id, count: learns.count, learned, left: Math.max(0, learns.count - learned.length), classes, least: learns.least, most, grows: typeof learns.most === 'string', change: learns.change, all: false, always: learns.always, ...also }];
  });
};

/** Whether a spell is on one of a learning's lists (any spell where it names none), or added to them. */
const onLists = (learning, spell) => !learning.classes.length || spell.classes.some((c) => learning.classes.includes(c)) || learning.extra.has(spell.id);
/** Whether a spell's level is within a learning's. */
const withinLevels = (learning, spell) => spell.level >= learning.least && (learning.most === null || spell.level <= learning.most);

/** The ids of the spells a character knows: in their book (a carried line of the name), or learned through any feature. */
const knownOf = (definition, data) => {
  const names = carriedNames(data);
  // One only marked (PICK FROM SPELLS THEY KNOW) is known by what taught it.
  const marking = new Set(teachersOf(definition).filter((l) => l.known).map((l) => l.by));
  const learned = new Set(Object.entries(learnedOf(data)).filter(([feature]) => !marking.has(feature)).flatMap(([, ids]) => list(ids)));
  return new Set(itemsOf(definition).filter((i) => learned.has(i.id) || carriedIn(names, i)).map((i) => i.id));
};

/**
 * What a learning offers, for the picker: `offers` the ids of the spells on its lists within its levels not known yet, or known and not marked yet where it picks from those; `past` those
 * on its lists one level above its highest, where that is a formula and grows: shown greyed, with why (the mockup's
 * "one past the level is greyed"). One fixed at a level (cantrips) greys nothing, or it would list every other spell.
 */
const offersOf = (definition, data, learning, known = knownOf(definition, data)) => {
  const offers = [];
  const past = [];
  for (const item of itemsOf(definition)) {
    const spell = spellOf(definition, item);
    if (!spell || (learning.known ? !known.has(item.id) || learning.learned.includes(item.id) : known.has(item.id)) || !onLists(learning, spell) || spell.level < learning.least) continue;
    if (withinLevels(learning, spell)) { if (!learning.all) offers.push(item.id); }
    else if (learning.grows && !learning.known && spell.level === learning.most + 1) past.push(item.id);
  }
  return { offers, past };
};

/** What the sheet is told of each learning (workedOf): its feature, count, what it taught, what is left, and its offers. */
const learningsShown = (definition, data) => {
  const known = knownOf(definition, data);
  return learningsOf(definition, data).map((l) => ({
    feature: l.feature.id, option: l.option, count: l.count, learned: l.learned, left: l.left, classes: l.classes, least: l.least, most: l.most, change: l.change,
    ...(l.all ? { all: true } : {}), ...(l.these ? { these: true } : {}), ...(l.known ? { known: true } : {}), ...(l.always ? { always: true } : {}), ...(l.swaps && l.change !== 'none' && !l.all ? { swaps: l.swaps } : {}),
    ...offersOf(definition, data, l, known),
  }));
};

/** Why nothing is picked or taken back through a feature that gives its whole list (9d4b3), or spells by name. */
const wholeList = (teacher, learning) => `${teacher} gives its ${learning.these ? 'spells by name' : 'whole list'}: nothing to pick`;

/** Every feature of a game that teaches spells, as it reads, `by` its id; worked out once for each definition. */
const taughtIn = new WeakMap();
const teachersOf = (definition) => {
  if (!isPlainObject(definition)) return [];
  if (!taughtIn.has(definition)) {
    taughtIn.set(definition, list(definition.choices).flatMap((c) => (isPlainObject(c) ? list(c.options) : []))
      .flatMap((o) => (isPlainObject(o) ? list(o.features) : [])).flatMap((f) => { const l = learnsOf(f); return l ? [{ ...l, by: f.id }] : []; }));
  }
  return taughtIn.get(definition);
};

/** Whether anything in a game teaches spells as `says` it. */
const teachesAny = (definition, says) => teachersOf(definition).some(says);

/**
 * The sheet with a line in the book for every spell its features' whole lists give (9d4b3), on every save (runtime.js): so
 * whichever way the level rose, the next level's are there. A line of the spell's name anywhere in the gear is enough: one
 * moved to the stash stays put away. The same sheet where nothing is missing.
 */
const withWholeLists = (definition, data) => {
  if (!teachersOf(definition).some((l) => l.all)) return data;
  const ids = new Set(learningsOf(definition, data).filter((l) => l.all).flatMap((l) => l.learned));
  if (!ids.size) return data;
  const there = gearNames(data);
  const missing = itemsOf(definition).filter((i) => ids.has(i.id) && typeof i.label === 'string' && i.label.trim() && !there.has(i.label.trim().toLowerCase()));
  if (!missing.length) return data;
  return withLines(data, [...linesOf(data), ...missing.map((i) => lineFor(i.label, spellOf(definition, i)))]);
};

/**
 * One line for each spell, of one (the user, 2026-12-12: a book had Veil ×2, by HOW MANY or a gift stacked onto it). A line
 * that is a spell, its own type or its item's one of spells, is put back to one; a second line of the same spell is dropped,
 * the first kept as it is. One made UNIQUE (uniqueLines.js; the user, 2026-12-15) is never dropped: it is kept over the plain
 * ones, wherever it is, and two changed by hand both stay. A line of another type that shares a spell's name is no spell, and stays as it is. The same data
 * where nothing changes.
 */
const oneOfEachSpell = (definition, data) => {
  if (!isPlainObject(data)) return data;
  const byName = new Map();
  for (const i of itemsOf(definition)) {
    if (typeof i.label !== 'string' || !i.label.trim()) continue;
    const spell = spellOf(definition, i);
    if (spell) byName.set(i.label.trim().toLowerCase(), spell);
  }
  if (!byName.size) return data;
  const rows = linesOf(data);
  const seen = new Set();
  let changed = false;
  const own = new Set(rows.filter((r) => uniqueColumns(definition, r).length));
  const changedByHand = new Set([...own].map((r) => r.name.trim().toLowerCase()));
  const kept = rows.flatMap((r) => {
    const key = isPlainObject(r) && typeof r.name === 'string' ? r.name.trim().toLowerCase() : '';
    const spell = key ? byName.get(key) : undefined;
    if (!spell || (typeof r.type === 'string' && r.type !== spell.type.id)) return [r];
    if (!own.has(r) && (seen.has(key) || changedByHand.has(key))) { changed = true; return []; }
    seen.add(key);
    if (r.qty === 1) return [r];
    changed = true;
    return [{ ...r, qty: 1 }];
  });
  return changed ? withLines(data, kept) : data;
};

/**
 * The spells ALWAYS PREPARED on a sheet (9d4b3): by item id, the name of the feature that gives each. items.js reads it for
 * what is ready and what a slot counts. A feature's highest level is a formula, read with the character's working items on, and
 * whether a spell works is asked there: asked again from inside, it answers none, so it never goes round. Kept for a sheet
 * while its picks and learned spells are the same.
 */
const NONE = new Map();
const grantedFor = new WeakMap();
let asking = false;
const grantedOf = (definition, data) => {
  if (asking || !isPlainObject(data) || !teachersOf(definition).some((l) => l.always)) return NONE;
  const kept = grantedFor.get(data);
  if (kept && kept.definition === definition && kept.picks === data[PICKS_KEY] && kept.learned === data[LEARNED_KEY]) return kept.granted;
  asking = true;
  try {
    const granted = new Map();
    for (const l of learningsOf(definition, data)) if (l.always) for (const id of l.learned) if (!granted.has(id)) granted.set(id, l.feature.label || l.feature.id);
    grantedFor.set(data, { definition, picks: data[PICKS_KEY], learned: data[LEARNED_KEY], granted });
    return granted;
  } finally { asking = false; }
};

/**
 * Who a spell is cast as, beyond the classes whose list it is on (2026-12-28), by item id: { classes, own }. `classes`, those a feature of
 * theirs gives it by name, or adds it to; `own`, what the features that cast with ITS OWN roll, as a casting pool says it, named after the
 * feature. Empty in a game with none of these.
 */
const castAsOf = (definition, data) => {
  const out = new Map();
  if (!teachersOf(definition).some((l) => l.these || l.more || l.own)) return out;
  const at = (id) => { if (!out.has(id)) out.set(id, { classes: [], own: [] }); return out.get(id); };
  const read = readerOn(definition, data);
  // Its class, and the subclass it is on: either may be where the casting pool is.
  const givenBy = (l) => [l.root, l.option].filter(Boolean);
  for (const l of learningsOf(definition, data)) {
    if (l.own) {
      const said = { feature: l.feature.id, name: l.feature.label || l.feature.id, ...saysOf(l.own, read) };
      for (const id of l.learned) at(id).own.push(said);
    } else if (l.these) for (const id of l.learned) at(id).classes.push(...givenBy(l));
    for (const id of l.extra) at(id).classes.push(...givenBy(l));
  }
  return out;
};

/** A spell's line in the book: STOWED, of its type. */
const lineFor = (name, spell) => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type: spell.type.id });

/** A spell's level and a learning's, in words: "levels 1 to 3", "level 0", "levels 1 and up". */
const levelsWords = (l) => (l.most === null ? `levels ${l.least} and up` : l.most === l.least ? `level ${l.least}` : `levels ${l.least} to ${l.most}`);

/** A `learn` or `unlearn` (see the top): { ok: true, data } or { ok: false, error } in words. */
const learnAction = (definition, data, action, { gm = false } = {}) => {
  const sheet = isPlainObject(data) ? data : {};
  if (!isPlainObject(action) || (action.kind !== 'learn' && action.kind !== 'unlearn')) return fail('Nothing to do');
  const learning = learningsOf(definition, sheet).find((l) => l.feature.id === action.feature);
  if (!learning) return fail('This character has no such feature that teaches spells');
  const teacher = learning.feature.label || learning.feature.id;
  if (learning.all) return fail(wholeList(teacher, learning));
  const item = itemsOf(definition).find((i) => i.id === action.item);
  const spell = item ? spellOf(definition, item) : null;
  if (!spell) return fail('Not a spell of this game');
  const name = item.label || item.id;
  const kept = learnedOf(sheet);

  if (action.kind === 'unlearn') {
    if (!learning.learned.includes(item.id)) return fail(`${name} wasn't learned through ${teacher}`);
    if (!gm && !creatingNow(definition, sheet)) return fail('Only your GM takes a spell back once your character is made');
    return { ok: true, data: takenBack(sheet, learning, item) };
  }

  if (learning.left <= 0) return fail(`${teacher} has taught all ${learning.count} of its spells`);
  const known = knownOf(definition, sheet).has(item.id);
  if (learning.known) {
    if (!known) return fail(`${name} isn't in their book: ${teacher} picks from the spells they know`);
    if (learning.learned.includes(item.id)) return fail(`${teacher} has ${name} already`);
  } else if (known) return fail(`${name} is in their book already`);
  if (!gm && !onLists(learning, spell)) return fail(`${name} isn't on the lists ${teacher} teaches from`);
  if (!gm && !withinLevels(learning, spell)) return fail(`${name} is a level ${spell.level} spell: ${teacher} teaches ${levelsWords(learning)}`);
  const next = { ...sheet, [LEARNED_KEY]: { ...kept, [learning.feature.id]: [...learning.learned, item.id] } };
  return { ok: true, data: learning.known ? next : withLines(next, [...linesOf(sheet), lineFor(name, spell)]) };
};

/** A spell learned through a feature taken back: its learned mark, its line (the first of its name), what it was prepared as. */
const takenBack = (sheet, learning, item) => {
  const name = item.label || item.id;
  const kept = learnedOf(sheet);
  const learned = learning.learned.filter((id) => id !== item.id);
  const next = { ...sheet, [LEARNED_KEY]: { ...kept, [learning.feature.id]: learned } };
  if (!learned.length) delete next[LEARNED_KEY][learning.feature.id];
  if (!Object.keys(next[LEARNED_KEY]).length) delete next[LEARNED_KEY];
  // Only marked: it stays in their book.
  if (learning.known) return next;
  // Its line out of the book (the first of its name), and what it was prepared as.
  const rows = linesOf(sheet);
  const at = rows.findIndex((r) => lineIsItem(r, item));
  const out = at < 0 ? next : withLines(next, rows.filter((_, i) => i !== at));
  if (isPlainObject(out[WORN_KEY]) && out[WORN_KEY][item.id] !== undefined) {
    const worn = { ...out[WORN_KEY] };
    delete worn[item.id];
    out[WORN_KEY] = worn;
    if (!Object.keys(worn).length) delete out[WORN_KEY];
  }
  return out;
};

/** How many a learning may give up at one LEVEL UP: none, what its class swaps in all, a number, or any (Infinity). */
const mayChange = (learning) => (learning.change === 'none' ? 0 : learning.swaps ? learning.swaps.count : learning.change === 'any' ? Infinity : learning.change);

/**
 * LEVEL UP's spells (9d4b2): { feature: [ids] }, each feature's whole list after FINISH (each id once), set on the sheet as it is with the level
 * already up. What was given up is taken back first, then what is new learned (checked as LEARN is, the GM past lists and
 * levels). A player gives up no more than its CHANGE AT LEVEL UP allows; no one goes past its count. { data } or { error }.
 */
const withSpellsSet = (definition, data, spells, { gm = false } = {}) => {
  let sheet = data;
  const swapped = new Map();
  // What only marks spells they know comes last, so one learned at this level may be marked at once.
  const marking = new Set(teachersOf(definition).filter((l) => l.known).map((l) => l.by));
  for (const [featureId, ids] of Object.entries(spells).sort(([a], [b]) => marking.has(a) - marking.has(b))) {
    const learning = learningsOf(definition, sheet).find((l) => l.feature.id === featureId);
    if (!learning) return { error: 'This character has no such feature that teaches spells' };
    const teacher = learning.feature.label || learning.feature.id;
    if (learning.all) return { error: wholeList(teacher, learning) };
    // Each once already (levelUp.js spellsOf).
    const wanted = ids;
    if (wanted.length > learning.count) return { error: `${teacher} teaches ${learning.count}: ${wanted.length} is too many` };
    const out = learning.learned.filter((id) => !wanted.includes(id));
    const allowed = mayChange(learning);
    if (!gm && out.length > allowed) return { error: allowed === 0 ? `${teacher} keeps what it taught` : `${teacher} may change ${allowed} at a level up` };
    if (!gm && learning.swaps && out.length) {
      const { option, label, count } = learning.swaps;
      swapped.set(option, (swapped.get(option) || 0) + out.length);
      if (swapped.get(option) > count) return { error: `${label} may swap ${count} ${count === 1 ? 'spell' : 'spells'} at a level up, from all it taught` };
    }
    for (const id of out) {
      const item = itemsOf(definition).find((i) => i.id === id) || { id, label: id };
      sheet = takenBack(sheet, learningsOf(definition, sheet).find((l) => l.feature.id === featureId), item);
    }
    for (const id of wanted.filter((x) => !learning.learned.includes(x))) {
      const done = learnAction(definition, sheet, { kind: 'learn', feature: featureId, item: id }, { gm });
      if (!done.ok) return { error: done.error };
      sheet = done.data;
    }
  }
  return { data: sheet };
};

module.exports = { teachesAny, learnedOf, LEARNED_KEY, learningsOf, learningsShown, offersOf, knownOf, learnAction, withSpellsSet, withWholeLists, oneOfEachSpell, grantedOf, castAsOf };
