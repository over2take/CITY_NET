// CAST (9d3a3; approved mockups docs/mockups/magic-pools.html, 2026-12-08, and spells-at-the-table.html, 2026-12-09, all
// recommended): a spell cast from the casting pools. A cantrip costs nothing. Any other is paid by the pool the caster picks
// (answer 4A: any pool of theirs that can, the GM judging the rest): a pool BY SPELL LEVEL with one slot of the spell's level
// or higher (cast higher, extra dice changed by hand, answer 8A), a pool of ONE LEVEL with one slot when its level is the
// spell's or higher, a pool of POINTS with the spell's COST (the type's NUMBER column `cost`). A player casts what is ready or
// prepared from their book (a carried line of its name); the GM casts any spell of the book. Its damage is rolled after,
// as any line of gear's DAMAGE is (gearRolls.js), so a hit on a target goes as one always has.
//
// Spell details (9d6a2; approved mockup docs/mockups/spell-details.html, 2026-12-11): the cast says how many levels above the
// spell's own it was paid (`above`), so the DAMAGE rolled after adds its PER LEVEL ABOVE dice (gearRolls.js); and the log's
// line names its MARKs that are on (RITUAL, CONCENTRATION: answer 4B). Its SAVE's words (answer 2A: the DC as the GM wrote it,
// the player working it out) go on its DAMAGE's line (gearRolls.js; the user, 2026-12-12), with half worked out. Nothing stops a cast.
//
// Materials (9d6d; approved mockup docs/mockups/material-components.html, 2026-12-12, all A): a spell's ITEMS NEEDED, each
// with how many the caster carries. A cast without them is never stopped and nothing is taken off: the log says, to the GM
// alone (answer 2A), what was missing ("WITHOUT SULFUR PINCH ×1 (HAS 0)") or what a cast USES ("USES 1 SULFUR PINCH
// (HAS 2)"), and the player takes it off their gear. The player's own sheet shows the same on the spell's line.
//
// USE (9d6d3a; answers 6A and 7A): ticked on the spell's CAST line (items.js MATERIALS_KEY), the cast takes off the gear, in
// the same save as its pool, each USED item carried in full, from its carried lines in order, a line at none gone; one short
// is left alone, taken from in no part (the user, 2026-12-12, needs 2 and has 1: none taken), and the GM's line says WITHOUT.
// Taken, the GM's line says "USED 1 SULFUR PINCH (HAS 2 → 1)".
//
// Pure: the sheet's POOLS_KEY after, and the words of the log's line. The socket (sockets/choices.js castFromPool) keeps and says it.

const { POOLS_KEY, storedOf, spentWith, costOf, poolBy } = require('./castingPools');
const { poolsOf } = require('./choices');
const { itemsOf, spellOf, heldItem, heldLine, itemsHeld, alwaysReady, stateOf, carriedNames, carriedIn, usingMaterials } = require('./items');
const { typeNamed, valueProblem, isSave, typesOf, linesOf, lineColumns, lineIsItem } = require('./itemTypes');
const { spellSaysOf, saveSays } = require('./gearRolls');
const { everyOf, targetsOf, targetsSaid } = require('./castHigher');
const { freeWaysOf, alsoSpends, spentFree } = require('./castFree');
const { qtyOf, carried, written } = require('./gearCounts');

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** A spell level as the log says it: 1st, 2nd, 3rd, 4th, 11th, 21st. */
const ordinal = (n) => {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
};


const ANY_NAME = { known: () => true, refused: (n) => `@${n}` };

/**
 * What a spell says beyond its level (9d6a2): its PER LEVEL ABOVE dice, the names of its MARKs that are on, and its SAVE's
 * words, each where its type has the column and the item a value that fits it.
 */
const spellDetails = (definition, item) => {
  const type = typeNamed(definition, item.type);
  const values = isPlainObject(item.values) ? item.values : {};
  const fits = (c) => Object.prototype.hasOwnProperty.call(values, c.id) && !valueProblem(c, values[c.id], ANY_NAME);
  const higher = type.columns.find((c) => c.kind === 'per_level' && fits(c));
  const save = type.columns.find((c) => isSave(c) && fits(c) && values[c.id].trim());
  return {
    perLevel: higher ? values[higher.id].trim() : null, ...(everyOf(item) > 1 ? { every: item.higher_every } : {}),
    marks: type.columns.filter((c) => c.kind === 'mark' && fits(c)).map((c) => String(c.label || c.id).trim().toUpperCase()),
    save: save ? values[save.id].trim() : null,
  };
};

/**
 * A spell's materials (9d6d): each item its ITEMS NEEDED columns name, by name, with how many it needs, whether a cast uses
 * them up, and how many of it the caster carries (their carried lines of its name, each line's QTY).
 */
const materialsOf = (definition, item, data) => {
  const type = typesOf(definition).find((t) => t.id === typeNamed(definition, item.type).id);
  const values = isPlainObject(item.values) ? item.values : {};
  const lines = linesOf(data).filter((l) => isPlainObject(l) && carried(l) && typeof l.name === 'string');
  // Renamed, a line is still the item it was (2026-12-17).
  const has = (id, label) => lines.filter((l) => lineIsItem(l, { id, label })).reduce((n, l) => n + qtyOf(l), 0);
  return type.columns.filter((c) => c.kind === 'items' && !valueProblem(c, values[c.id], ANY_NAME))
    .flatMap((c) => values[c.id].map((n) => {
      const label = c.items.find((i) => i.id === n.item).label;
      return { item: n.item, label, count: n.count, used: n.used === true, has: has(n.item, label) };
    }));
};

/**
 * What a cast with USE ticked takes (9d6d3a): each USED item carried in full, off its carried lines in order, a line at none
 * gone. Gives the sheet after and the materials, each taken marked `taken`.
 */
const takenOff = (data, materials) => {
  let rows = linesOf(data);
  const after = materials.map((m) => {
    if (!m.used || m.has < m.count) return m;
    let left = m.count;
    rows = rows.map((r) => {
      if (!left || !isPlainObject(r) || !carried(r) || !lineIsItem(r, { id: m.item, label: m.label })) return r;
      const took = Math.min(left, qtyOf(r));
      left -= took;
      return { ...r, qty: qtyOf(r) - took };
    }).filter((r) => !isPlainObject(r) || r.qty === undefined || r.qty > 0);
    return { ...m, taken: true };
  });
  return after.some((m) => m.taken) ? { data: { ...data, inventory: written(data, rows) }, materials: after } : { data, materials };
};

/** A spell's SAVE as the log says it, "SAVE: MIGHT · DC 13", as its line on the sheet has them, and whether it has a DAMAGE; null with no SAVE. */
const saveOf = (definition, sheet, item) => {
  const cols = lineColumns(definition, heldLine(sheet, item), itemsOf(definition), ANY_NAME);
  const type = typesOf(definition).find((t) => t.id === cols.type);
  const has = (c) => typeof cols.values[c.id] === 'string' && !!cols.values[c.id].trim();
  const save = type.columns.find((c) => isSave(c) && has(c));
  if (!save) return null;
  const { dc } = spellSaysOf(definition, sheet)(item);
  return { text: `SAVE: ${saveSays(cols.values[save.id], dc)}`, damages: type.columns.some((c) => c.kind === 'damage' && has(c)) };
};
/** For the line of its cast (9d6e3b), where no DAMAGE is rolled after it to say it. */
const saveSaid = (definition, sheet, item) => { const save = saveOf(definition, sheet, item); return save && !save.damages ? save.text : null; };

/** What the GM's log says of a cast's materials (9d6d): each missing, then each a cast uses (USED, 9d6d3a, where taken). */
const materialNotes = (materials) => (materials || []).map((m) => (m.has < m.count
  ? `WITHOUT ${m.label.toUpperCase()} ×${m.count} (HAS ${m.has})`
  : m.taken ? `USED ${m.count} ${m.label.toUpperCase()} (HAS ${m.has} → ${m.has - m.count})`
    : m.used ? `USES ${m.count} ${m.label.toUpperCase()} (HAS ${m.has})` : null)).filter(Boolean);

/** How a cast higher is said: its extra dice added by the roll after (9d6a2), else by hand, as before. */
const higherWords = (by, { perLevel, every = 1 }, targets = null) => {
  if (by <= 0) return '';
  // One that only reaches more people as it is cast higher has no dice to add by hand.
  if (!perLevel) return targets === null ? ' (cast higher: extra dice by hand)' : '';
  return ` (${by} level${by === 1 ? '' : 's'} higher: +${perLevel} ${every > 1 ? `for every ${every}` : 'each'})`;
};

/**
 * One CAST: { item, feature, level } (the pool's feature and, BY SPELL LEVEL, the slot's level; neither for a cantrip), or { item, free }: the
 * feature that lets it be cast with no slot (castFree.js), at its own level.
 * Gives { ok: true, data, name, words, above, marks, save, saveLine? } with the sheet's spent counts after, or { ok: false, error } in
 * words. With `say: 'save'` (2026-12-17, the sheet's DC button) nothing is cast or spent: its SAVE is only said, as `said`. `above` is how many levels over the spell's own it was cast (0 for a cantrip, a cost in points, or at its own level).
 */
const castAction = (definition, data, action, { gm = false } = {}) => {
  const sheet = isPlainObject(data) ? data : {};
  const fail = (error) => ({ ok: false, error });
  if (!isPlainObject(action)) return fail('Nothing to cast');
  const found = itemsHeld(definition, sheet).find((i) => i.id === action.item);
  // As they have it: a LEVEL, COST or anything else made their own is what is cast and paid (2026-12-17).
  const item = found && heldItem(definition, sheet, found);
  const spell = item ? spellOf(definition, item) : null;
  if (!spell) return fail('Not a spell of this game');
  const name = item.label || item.id;
  if (!carriedIn(carriedNames(sheet), item)) return fail(`${name} isn't in their book`);
  if (action.say === 'save') {
    const save = saveOf(definition, sheet, item);
    return save ? { ok: true, data: sheet, name, said: save.text, above: 0 } : fail(`${name} has no SAVE to say`);
  }
  const freely = action.free === undefined ? null : freeWaysOf(definition, sheet, item.id).find((w) => w.feature === action.free);
  if (action.free !== undefined && !freely) return fail(`Nothing lets ${name} be cast free`);
  if (!gm && !freely && !alwaysReady(definition, sheet, spell) && !stateOf(sheet, item.id).attuned) return fail(`${name} isn't prepared`);
  const details = spellDetails(definition, item);
  const saveLine = saveSaid(definition, sheet, item);
  const told = { marks: details.marks, save: details.save, ...(saveLine ? { saveLine } : {}), materials: materialsOf(definition, item, sheet) };
  // USE ticked (9d6d3a): what it takes comes off with the cast, whatever paid for it.
  const done = (paid, more) => {
    const targets = targetsSaid(targetsOf(item, more.above));
    const rest = { ...more, ...(targets ? { targets } : {}) };
    if (!usingMaterials(sheet, item.id)) return { ok: true, data: paid, ...rest, ...told };
    const taken = takenOff(paid, told.materials);
    return { ok: true, data: taken.data, ...rest, ...told, materials: taken.materials };
  };
  if (spell.level === 0) return done(sheet, { name, words: 'a cantrip, nothing spent', above: 0 });

  if (freely) {
    if (freely.left === 0) return fail(`No ${freely.name} left: rest, or ask your GM`);
    return done(spentFree(sheet, freely), { name, words: `${freely.name.toUpperCase()}, NO SLOT${freely.left === null ? '' : ` · ${freely.left - 1} LEFT`}`, above: 0 });
  }
  // A SLOT AND A USE (2026-12-29): both paid, or neither.
  const also = alsoSpends(definition, sheet, item.id);
  if (also && also.left === 0) return fail(`No ${also.name} left: rest, or ask your GM`);
  const pool = poolBy(poolsOf(definition, sheet), action.feature);
  if (!pool) return fail(typeof action.feature === 'string' ? 'This character has no such casting pool' : 'Which pool pays for it?');
  const at = ordinal(spell.level);
  // Every count is checked above, so the pool always takes it.
  const spend = (more) => {
    const { stored } = spentWith([pool], storedOf(sheet), { feature: pool.feature, ...more });
    const next = { ...sheet, [POOLS_KEY]: stored };
    if (!Object.keys(stored).length) delete next[POOLS_KEY];
    return next;
  };
  let paid;
  let words;
  let above = 0;
  if (pool.shape === 'level') {
    const level = Number(action.level);
    if (!Number.isInteger(level)) return fail(`Which level of ${pool.name}?`);
    if (level < spell.level) return fail(`A ${at}-level spell takes a slot of ${at} level or higher`);
    const row = pool.levels.find((l) => l.level === level);
    if (!row) return fail(`${pool.name} has no slots at ${ordinal(level)} level`);
    if (row.spent >= row.max) return fail(`No ${ordinal(level)}-level ${pool.name} left`);
    paid = spend({ level, spent: row.spent + 1 });
    above = level - spell.level;
    words = `${pool.name} at ${ordinal(level)} level${higherWords(above, details, targetsOf(item))}`;
  } else if (pool.shape === 'one') {
    if (pool.at < spell.level) return fail(`${pool.name} is cast at ${ordinal(pool.at)} level: too low for a ${at}-level spell`);
    if (pool.spent >= pool.max) return fail(`No ${pool.name} left`);
    paid = spend({ spent: pool.spent + 1 });
    above = pool.at - spell.level;
    words = `${pool.name} at ${ordinal(pool.at)} level${higherWords(above, details, targetsOf(item))}`;
  } else {
    const cost = costOf(item);
    if (cost === null) return fail(`${name} has no COST: a pool of points can't pay for it`);
    const left = pool.max - pool.spent;
    if (cost > left) return fail(`Not enough ${pool.name}: ${cost} needed, ${left} left`);
    paid = spend({ spent: pool.spent + cost });
    words = `${cost} ${pool.name}`;
  }
  return done(also ? spentFree(paid, also) : paid, { name, words: also ? `${words} · ${also.name.toUpperCase()} · ${also.left - 1} LEFT` : words, above });
};

/**
 * The log's line of a cast: "Wren cast MAGIC MISSILE · SPELL SLOTS at 1st level", who, what, how it was paid, its TARGETS where it says (castHigher.js), then its MARKs that are
 * on (9d6a2). Its SAVE is said on its DAMAGE's line, or (9d6e3b) with no DAMAGE, on a line of its own here.
 */
const castLine = (who, cast) => (cast.said ? `${who}: ${String(cast.name).toUpperCase()} · ${cast.said}` : `${[`${who} cast ${String(cast.name).toUpperCase()}`, cast.words, ...(cast.targets ? [cast.targets] : []), ...(cast.marks || [])].join(' · ')}${cast.saveLine ? `\n${cast.saveLine}` : ''}`);
/** The GM's line of a cast (9d6d): the log's, then its materials' notes under it; the same line where there are none. */
const castLineGm = (who, cast) => [castLine(who, cast), ...materialNotes(cast.materials)].join('\n');

module.exports = { ordinal, costOf, castAction, castLine, castLineGm, materialsOf, materialNotes, takenOff, spellDetails };
