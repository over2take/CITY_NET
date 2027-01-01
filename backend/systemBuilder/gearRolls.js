// A DAMAGE or DICE column rolled from a line of a sheet's gear (8a3b; approved mockup docs/mockups/item-types.html,
// 2026-11-14, decision 4): the line's own dice, else its item's, read against the sheet as rolls read it, rolled with the
// server's dice into the log ("Wren rolled Longsword DAMAGE 1d8 + @might_mod [5] + 2 = 7"). Putting damage on a target,
// its type and resistances, is 8b's. Pure: the socket hands in the sheet and the dice.
//
// A DAMAGE that names its types (8b2a, damageText.js) rolls part by part, the log saying each: "Kes rolled Flame Tongue
// DAMAGE 1d8 SLASHING + 2d6 FIRE [5] + [(4, 5)] = 5 SLASHING + 9 FIRE DMG (14)". Plain dice are rolled and said as before.
//
// A spell's HIT and DC from its caster's class (9d6e1b2; approved mockup docs/mockups/class-spell-hit.html, all A): a spell
// that ROLLS TO HIT with its class (spellHit.js) rolls the SPELL HIT of the caster's pool whose class has it on its list, the
// higher where two do; where none do (a domain's list, an item's spell), the higher of any pool of theirs; with none at all,
// 1d20 alone, the GM to judge (answer 5A). Its MODIFIER is added, and the log names the class: "HIT (MAGE)". A spell whose
// save's DC comes from its class, or its own formula, says the number on its SAVE's line: "SAVE: MIGHT · DC 13". The sheet is
// told both for each spell carried (spellSaysOf, 9d6e3a), so its line shows what will roll. A HIT typed on the line itself is
// the line's own, over the class's, as any column's is.
//
// A spell a feature gives by name, or casts with ITS OWN (learning.js castAsOf, 2026-12-28), is its class's too, or rolls the feature's own HIT
// and DC, the higher where there are two. A class's MODIFIER (castMod.js) is picked the same way, and read in an item's dice as @cast_mod.

const { lineColumns, typesOf, linesOf, isSave, typeNamed, LIMITS: { dice: DICE_LENGTH } } = require('./itemTypes');
const { rollAmount } = require('./tierRolls');
const { namesOf, effectiveData, poolsOf, valueOn, featuresHad } = require('./choices');
const { isHit, isSpell, hitFromOf } = require('./spellHit');
const { damageParts, rollDamage, typed } = require('./damageText');
const { healsOfLine } = require('./healing');
const { heldLine, itemsHeld } = require('./items');
const { castersOf } = require('./sharedSlots');
const { itemAttacks, itemAnimation, playsOfLine } = require('./attackWays');
const { criticalFor, doesSaid } = require('./criticals');
const { criticalFromDice, partsStruck } = require('./diceCriticals');
const { hitRollOf } = require('./conditionChanges');
const { damageAgain } = require('./rollAgain');
const { everyOf, tempOf } = require('./castHigher');
const { CAST_MOD, CAST_MOD_LABEL, castModsIn, diceKnown } = require('./castMod');
const { castAsOf } = require('./learning');
const { freeWaysOf, freeLearnings, alsoSpends } = require('./castFree');
const { HIT_BY, HIT_BY_LABEL, criticalSaid, hitBySaid, isSkillHit, readsHitBy, rollWithPlus, skillHitLabel, skillHitOf, skillHitProblem, skillHitWorked, withHitBy } = require('./skillHit');

/** A MODIFIER added to dice, as words: "+ 8", "- 2"; none, nothing. */
const withMod = (text, mod) => (Number.isInteger(mod) && mod ? `${text} ${mod > 0 ? '+' : '-'} ${Math.abs(mod)}` : text);

/**
 * The caster's pools a spell may roll with (9d6e1b2): of those that say `key` (hit or dc), the ones whose class has the spell
 * on its list, else all of them. `as` (learning.js castAsOf): the classes it is cast as besides, and what a feature casts it with of ITS OWN.
 */
const poolsFor = (pools, classes, key, as = undefined) => {
  // Each class of a shared pool still rolls with its own (sharedSlots.js).
  const says = (p) => p[key] !== undefined && p[key] !== null;
  const saying = castersOf(pools).filter(says);
  const own = [...saying.filter((p) => p.class && (classes.includes(p.class) || (as && as.classes.includes(p.class)))), ...(as ? as.own.filter(says) : [])];
  return own.length ? own : saying;
};

/** A spell cast as nothing but what its CLASSES say. */
const AS_LISTED = { classes: [], own: [] };

/** The one of them it rolls with: what comes to most (`rank`), the first where two come to the same. Null with none. */
const poolFor = (pools, classes, key, rank, as = undefined) => {
  const from = poolsFor(pools, classes, key, as);
  return from.reduce((best, p) => (best === null || rank(p) > rank(best) ? p : best), null);
};

/** A spell's classes (9d3a): its CLASSES column's ids. */
const classesOfSpell = (definition, item) => {
  const type = typesOf(definition).find((t) => t.id === typeNamed(definition, item.type).id);
  const column = type && type.columns.find((c) => c.kind === 'classes');
  const value = column && isPlainObject(item.values) ? item.values[column.id] : undefined;
  return Array.isArray(value) ? value.filter((v) => typeof v === 'string') : [];
};

/**
 * What a spell's HIT rolls with its class (9d6e1b2): { text, label } the caster's SPELL HIT and its MODIFIER, the class named;
 * 1d20 and the modifier, NO CASTING CLASS, where they cast with none. For the sheet (9d6e3a): `of`, the class's name or null;
 * `mod`; and `over`, the others' it was higher than.
 */
const classHitOf = (definition, data, item, names, { pools = poolsOf(definition, data), values = effectiveData(definition, data), as = castAsOf(definition, data).get(item.id) } = {}) => {
  const mean = (text) => {
    const low = rollAmount(text, values, names, () => 0);
    const high = rollAmount(text, values, names, () => 0.999999);
    return 'value' in low && 'value' in high ? (low.value + high.value) / 2 : -Infinity;
  };
  const classes = classesOfSpell(definition, item);
  const pool = poolFor(pools, classes, 'hit', (p) => mean(p.hit), as);
  const mod = isPlainObject(item.spell_hit) && Number.isInteger(item.spell_hit.mod) ? item.spell_hit.mod : 0;
  const nameOf = (p) => String(p.class_name || p.name).toUpperCase();
  if (!pool) return { text: withMod('1d20', mod), label: 'HIT · NO CASTING CLASS', of: null, mod, over: [] };
  const of = nameOf(pool);
  return { text: withMod(pool.hit, mod), label: `HIT (${of})`, of, mod, over: [...new Set(poolsFor(pools, classes, 'hit', as).map(nameOf))].filter((n) => n !== of) };
};

/** Whether a line's own SAVE says its DC itself (2026-12-17): a DC, a number or a name typed into it is what it is against. */
const saysItsDc = (definition, item, line) => {
  const save = typeNamed(definition, item.type).columns.find(isSave);
  const typed = save && isPlainObject(line) && isPlainObject(line.values) ? line.values[save.id] : undefined;
  return typeof typed === 'string' && /\bdc\b|[\d@]/i.test(typed);
};

/**
 * A spell's save DC worked out (9d6e1b2): its class's SAVE DC (the caster's pool as its HIT is chosen) and its DC MODIFIER,
 * or its OWN DC's formula, a whole number; null where it says neither, or none can be worked out.
 */
const dcOf = (definition, data, item, pools = poolsOf(definition, data), line = heldLine(data, item), as = undefined) => {
  const d = isPlainObject(item.spell_dc) ? item.spell_dc : null;
  if (!d || saysItsDc(definition, item, line)) return null;
  if (d.from === 'own') {
    const v = typeof d.formula === 'string' ? valueOn(definition, data, d.formula) : null;
    return Number.isFinite(v) ? Math.floor(v) : null;
  }
  if (d.from !== 'class') return null;
  const pool = poolFor(pools, classesOfSpell(definition, item), 'dc', (p) => p.dc, as || castAsOf(definition, data).get(item.id));
  return pool ? pool.dc + (Number.isInteger(d.mod) ? d.mod : 0) : null;
};

/**
 * What @cast_mod is in an item's dice on this character: the MODIFIER of the class that casts it, or the feature's own, the highest where
 * there are two; of a thing no class casts, their highest; 0 with none. `item` null for a line of nothing the game has.
 */
const castModOf = (definition, data, item, pools = poolsOf(definition, data), as = undefined) => {
  const pool = poolFor(pools, item ? classesOfSpell(definition, item) : [], 'mod', (p) => p.mod, as || (item ? castAsOf(definition, data).get(item.id) : undefined));
  return pool ? pool.mod : 0;
};
/** The sheet as an item's dice read it: worked out, with its caster's MODIFIER where the game has one and no stat of its own by that name. */
const valuesFor = (definition, data, item) => {
  const values = effectiveData(definition, data);
  return castModsIn(definition).length && !namesOf(definition).has(CAST_MOD) ? { ...values, [CAST_MOD]: castModOf(definition, data, item) } : values;
};

/**
 * What the sheet shows a spell will roll (9d6e3a): for an item, `hit` where it is its caster's class's ({ text, of, mod, over }),
 * `free`, what lets it be cast with no slot, and `also`, whose use CAST takes besides one (castFree.js), `dc`, its SAVE's number, where one is worked out, and `mod`, its caster's MODIFIER, in a game that has them; nothing for a thing, or a spell that says neither. The character's pools
 * and values are read once for them all.
 */
const spellSaysOf = (definition, data, pools = poolsOf(definition, data)) => {
  const values = effectiveData(definition, data);
  const said = namesOf(definition);
  const names = { known: (n) => said.has(n), refused: (n) => `@${n}` };
  const lines = linesOf(data);
  const cast = castAsOf(definition, data);
  const taught = freeLearnings(definition, data);
  const mods = castModsIn(definition).length > 0;
  return (item) => {
    if (!item || !isSpell(definition, item)) return {};
    const as = cast.get(item.id) || AS_LISTED;
    const { text, of, mod, over } = hitFromOf(definition, item) === 'class' ? classHitOf(definition, data, item, names, { pools, values, as }) : {};
    const dc = dcOf(definition, data, item, pools, heldLine(data, item, lines), as);
    const free = freeWaysOf(definition, data, item.id, taught);
    const also = alsoSpends(definition, data, item.id, taught);
    return { ...(free.length ? { free } : {}), ...(also ? { also } : {}), ...(mods ? { mod: castModOf(definition, data, item, pools, as) } : {}), ...(text ? { hit: { text, of, mod, over } } : {}), ...(dc !== null ? { dc } : {}) };
  };
};

/** The kinds of column that roll from the sheet. */
const ROLLED_KINDS = ['damage', 'heal', 'dice'];

/** The most levels a spell is cast above its own (9d6a2): spell levels run 0 to 20. */
const MOST_ABOVE = 20;

/** PER LEVEL ABOVE's dice `by` times over (9d6a2): 1d8 three times is 3d8; anything else, each in brackets, added. */
const timesOver = (dice, by) => {
  const one = /^\s*(\d*)d(\d+)\s*$/i.exec(dice);
  return one ? `${Number(one[1] || 1) * by}d${one[2]}` : Array.from({ length: by }, () => `(${dice.trim()})`).join(' + ');
};

/** A SAVE as it is said (2026-12-17): what to roll, its DC, then the rest of its words: "WITS · DC 31 · HALF". */
const saveSays = (words, dc) => {
  const [first, ...rest] = words.split('·').map((w) => w.trim()).filter(Boolean);
  return [first, ...(dc === undefined || dc === null ? [] : [`DC ${dc}`]), ...rest].join(' · ');
};

/**
 * What a DAMAGE says after it where its type has a SAVE (the user, 2026-12-12): where the words say HALF, what a made save
 * leaves, each type's half rounded down, right after what it did; then the SAVE's words on a line of their own, HALF left out as
 * the number says it. "= 13 FIRE DMG → 6 FIRE DMG on a save\nSAVE: MIGHT · DC 8 + PROF + WITS". Nothing with no SAVE.
 */
const saveTail = (save, value, parts) => {
  if (typeof save !== 'string' || !save.trim()) return '';
  const bits = save.split('·').map((w) => w.trim()).filter(Boolean);
  const halves = bits.some((w) => /^half$/i.test(w)) || /\bhalf\b/i.test(save);
  const rest = bits.filter((w) => !/^half$/i.test(w));
  const half = !halves ? '' : parts && parts.length
    ? ` → ${parts.map((p) => `${Math.floor(Math.max(0, p.value) / 2)}${p.label ? ` ${p.label}` : ''}`).join(' + ')} DMG on a save`
    : ` → ${Math.floor(Math.max(0, value) / 2)} on a save`;
  return `${half}${rest.length ? `\nSAVE: ${rest.join(' · ')}` : ''}`;
};

/**
 * Dice as the log says them (approved mockup docs/mockups/spells-attacks-rerolls.html, part 8, 2026-12-29): only those that counted on this
 * character and what is added, "1d8 + 3", whatever the formula that picked them; as typed where that has no plain sum.
 */
const shortOf = (text, values, names) => {
  const w = workedOf(text, values, names);
  if (!w) return String(text).trim();
  const dice = w.dice.map((d) => `${d.count}d${d.sides}`).join(' + ');
  return !dice ? String(w.add) : w.add ? `${dice} ${w.add > 0 ? '+' : '-'} ${Math.abs(w.add)}` : dice;
};
/** And a DAMAGE that names its types, part by part: "1d8 + 3 BLUDGEONING + 1d6 FIRE"; a DMG typed after it stays. */
const shortTyped = (text, values, names) => damageParts(text).map((p, i) => {
  const said = `${shortOf(p.text, values, names)}${p.label ? ` ${p.label}` : ''}`;
  return i === 0 ? said : said.startsWith('-') ? ` - ${said.slice(1).trim()}` : ` + ${said}`;
}).join('') + (/\bdmg\s*$/i.test(text) ? ' DMG' : '');

/** A DAMAGE with a spell's extra dice for a cast higher (9d6a2): added to its first part, so they take that part's type. */
const withHigher = (text, dice, by) => {
  const extra = timesOver(dice, by);
  if (!typed(text)) return `${String(text).trim()} + ${extra}`;
  return damageParts(text).map((p, i) => `${i === 0 ? `${p.text} + ${extra}` : p.text}${p.label ? ` ${p.label}` : ''}`).join(' + ');
};
const { damageTypesOf } = require('./damageTypes');
const { armorCountsOf } = require('./armorTakes');

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);

/** A DAMAGE's name in the log: CRITICAL first where it is one, and what that does. */
const criticalLabel = (label, critical, more = 0) => (critical ? `CRITICAL ${label}${doesSaid(critical, more)}` : label);
/** How many dice more a critical rolled. */
const moreIn = (dice) => dice.reduce((n, d) => n + (d.extra ? d.count : 0), 0);

/** The dice of one roll as the log shows them: "(4, 5)" for several, "5" for one, "0" for none; one rolled again with both numbers (rollAgain.js). */
const diceShown = (dice) => dice.map((d) => { const said = d.said || d.rolls; return said.length > 1 ? `(${said.join(', ')})` : String(said[0] ?? 0); }).join(' + ') || '0';

/**
 * A roll's working as the log shows it, without its brackets: its dice, then what is added. A critical's own (criticals.js): the highest
 * the dice could show after them, or the whole of it twice, and the dice it adds past that.
 */
const workingOf = (dice, value, critical = null) => {
  const sumOf = (list) => list.reduce((n, d) => n + d.rolls.reduce((a, b) => a + b, 0), 0);
  const [own, extra] = [dice.filter((d) => !d.extra), dice.filter((d) => d.extra)];
  const doubled = critical === 'total';
  const once = (value - sumOf(extra)) / (doubled ? 2 : 1);
  const tops = dice.reduce((n, d) => n + (d.top || 0), 0);
  const add = once - tops - sumOf(own);
  const past = extra.length ? ` + ${diceShown(extra)}` : '';
  const said = `${diceShown(own)}${doubled ? '' : past}${tops ? ` + ${tops}` : ''}${add ? ` ${add > 0 ? '+' : '-'} ${Math.abs(add)}` : ''}`;
  return doubled ? `(${said}) × 2${past}` : said;
};

/** A DAMAGE that names its types, rolled part by part (8b2a): as rollGear answers, with `parts`. `values` the sheet, worked out. */
const rollTyped = (definition, values, text, names, rng, { who, forName, line, type, col, save = null, critical = null, more = 0, again = null, armor = null, won = '' }) => {
  const rolled = rollDamage(text, values, names, rng, damageTypesOf(definition), critical, more, again);
  if ('error' in rolled) return { ok: false, error: rolled.error };
  const name = typeof line.name === 'string' && line.name.trim() ? line.name.trim() : (type.one || type.label || type.id);
  const label = (col.label || col.id).toUpperCase();
  const shown = rolled.parts.map((p) => `[${workingOf(p.dice, p.value, critical)}]`).join(' + ');
  const each = rolled.parts.map((p) => (p.label ? `${p.value} ${p.label}` : String(p.value))).join(' + ');
  const said = `${each} DMG${rolled.parts.length > 1 ? ` (${rolled.value})` : ''}`;
  const history = `${who} rolled ${name} ${criticalLabel(label, critical, moreIn(rolled.dice))}${won}${forName ? ` for ${forName}` : ''} ${shortTyped(text, values, names)} ${shown} = ${said}${save ? saveTail(save, rolled.value, rolled.parts) : ''}`;
  const sum = rolled.dice.reduce((n, d) => n + d.rolls.reduce((a, b) => a + b, 0), 0);
  return {
    ok: true, line: name, label, kind: col.kind, text: String(text).trim(), value: rolled.value, dice: rolled.dice, add: rolled.value - sum, history,
    parts: rolled.parts.map((p) => ({ value: p.value, label: p.label, type: p.type })),
    ...(armor ? { armor } : {}),
    ...(typeof save === 'string' && save.trim() ? { save: save.trim() } : {}),
  };
};

/** A DAMAGE as rolled with the critical its own dice make of it: what that adds in its sum, its dice and its parts, and said on its line. */
const withDiceCritical = (definition, made, reading) => {
  const struck = criticalFromDice(definition, made.dice, made.value, reading);
  if (!struck) return made;
  const thrown = struck.dice.reduce((n, d) => n + d.rolls.reduce((a, b) => a + b, 0), 0);
  return {
    ...made, value: made.value + struck.value, dice: [...made.dice, ...struck.dice], add: made.add + struck.value - thrown,
    parts: partsStruck(made.parts || [{ value: made.value, label: null, type: null }], struck),
    history: `${made.history}${struck.words.map((w) => ` · ${w}`).join('')}`,
  };
};

/** A line as the log names it: its name, or its type's. */
const nameOf = (line, type) => (typeof line.name === 'string' && line.name.trim() ? line.name.trim() : (type.one || type.label || type.id));

/** A HIT rolled with changes picked: its own dice and what it adds, through the roll ROLLED BY HIT. */
const rollHit = (definition, data, roll, picks, { text, values, names, rng, who, forName, named, label, kind, terms, verb }) => {
  const plain = workedOf(text, values, names);
  if (!plain || !plain.dice.length) {
    const read = rollAmount(text, values, names, () => 0);
    return { ok: false, error: read.error || ('blank' in read ? 'Nothing to roll' : `${label} isn't dice and a number, so nothing changes how it rolls`) };
  }
  const made = require('./tableRolls').rollChanged({ definition, data, roll, dice: plain.dice, add: plain.add, chosen: picks, rng, terms });
  if (!made.ok) return made;
  const { result } = made;
  const facesOf = (keep, face = (f) => f.value) => result.groups.map((g) => { const rolls = g.faces.filter(keep).map(face); return { count: rolls.length, sides: g.sides, rolls }; }).filter((g) => g.count);
  return {
    ok: true, line: named, label, kind, text: String(text).trim(), value: result.total, dice: facesOf((f) => f.kept), thrown: facesOf(() => true, (f) => f.was ?? f.value), add: result.add + (result.terms ?? []).reduce((n, t) => n + t.amount, 0),
    history: `${who} ${verb} ${named} ${label}${made.said}${forName ? ` for ${forName}` : ''} ${shortOf(text, values, names)} [${made.working}]`,
    spends: made.spends,
    offers: made.offers,
    toHit: true,
  };
};

/**
 * A HIT that is a skill's own roll (skillHit.js), as pressing that skill's die would make it, said as its line's: as rollGear answers, with `skill`, the
 * roll as the sheet makes one (sheetRoll.js fieldRoll), `field` whose it is, and `luck`, the points set aside for it.
 */
const rollSkill = (definition, data, text, { rng, who, forName, changes, luck, conditions, against, terms, verb, named, label, kind }) => {
  const hit = skillHitOf(definition, text);
  if (hit.error) return { ok: false, error: hit.error };
  const rolled = require('./sheetRoll').fieldRoll(definition, data, {
    fieldId: hit.field, given: rollWithPlus(hit), changes, luck, conditions, rng, who, forName, terms, verb, tie: hit.withId,
    hit: { line: named, label: skillHitLabel(definition, hit, label), word: label, ...(against === null ? {} : { against }) },
  });
  if (!rolled.ok) return rolled;
  const { made } = rolled;
  const { result } = made;
  return {
    ok: true, line: named, label, kind, text: String(text).trim(), value: made.total, history: made.historyText, players: made.players, spends: made.spends, offers: made.offers, luck: rolled.luck,
    dice: result.groups.map((g) => ({ sides: g.sides, rolls: g.faces.filter((f) => f.kept && !f.extra).map((f) => f.value) })).filter((d) => d.rolls.length),
    add: result.add + (result.terms ?? []).reduce((n, t) => n + t.amount, 0), toHit: true, field: hit.field,
    skill: { ...made, result: { ...result, read: made.read }, under: hit.roll.under === true, says: criticalSaid(hit.roll, result) },
  };
};

/**
 * Line `index`'s column `column` rolled: `{ ok: true, line, label, kind, text, value, dice, add, history, parts? }`, or
 * `{ ok: false, error }` where there is nothing of a DAMAGE or DICE column with dice to roll. `who` and `forName` say
 * whose roll it is in the log, as a sheet's other rolls do. `above` (9d6a2): a DAMAGE rolled for a spell cast that many
 * levels above its own adds the line's PER LEVEL ABOVE dice that many times; nothing where it has none. A HEALING (2026-12-15) the
 * same, with `heals`: whether it goes to one, each or is split (healing.js), as the line says, or its item. `critical`: a DAMAGE after a
 * critical hit, what the game says it does (criticals.js DOES), and `more` dice past that (struckBy). `changes` (2026-12-29): a HIT's, of the
 * roll ROLLED BY HIT (conditionChanges.js), as they are picked on a check: `dice` is then what was kept, `thrown` all that was rolled,
 * `spends` what they cost. None picked, or in a game with no such roll, it is rolled as it is, but for what their features make of that roll
 * `luck`, `conditions` and `against`, the defense it is aimed at: a HIT's that is a skill's roll. `hitBy` { by, why }: what a DAMAGE that reads @hit_by is told its hit won by.
 * (rollAgain.js, rollFloor.js). `terms` and `verb`: a HIT rolled again or added to (rollOffers.js), what is added by name and the log's word for it.
 */
const rollGear = (definition, data, index, column, { rng, who, forName = null, above = 0, critical: struck = null, more: extra = 0, changes = [], terms = [], verb = 'rolled', luck = 0, conditions = [], against = null, hitBy = undefined }) => {
  const line = linesOf(data)[index];
  if (!Number.isInteger(index) || !isPlainObject(line)) return { ok: false, error: 'No such line' };
  const items = list(isPlainObject(definition.items) ? definition.items.list : undefined).filter(isPlainObject);
  const plainNames = { rolled: (t) => skillHitProblem(definition, t), known: (n) => diceKnown(definition, namesOf(definition))(n), refused: (n) => `@${n} isn't one of this system's names` };
  const cols = lineColumns(definition, line, items, plainNames);
  const type = typesOf(definition).find((t) => t.id === cols.type);
  const col = type && type.columns.find((c) => c.id === column);
  if (!col || !ROLLED_KINDS.includes(col.kind)) return { ok: false, error: 'Not a DAMAGE, HEALING or DICE column' };
  // How much its hit won by is a DAMAGE's to read: any other column's dice that did were refused above, as lineColumns read them.
  const names = withHitBy(plainNames);
  const critical = col.kind === 'damage' ? struck : null;
  const more = critical ? extra : 0;
  // Its own dice or its item's, where they fit; none is a blank box, nothing to roll.
  const by = (col.kind === 'damage' || col.kind === 'heal') && Number.isInteger(above) && above > 0 ? Math.min(above, MOST_ABOVE) : 0;
  const higher = by ? type.columns.find((c) => c.kind === 'per_level' && typeof cols.values[c.id] === 'string' && cols.values[c.id].trim()) : null;
  // A spell's HIT (9d6e1b2): its class's, its own as before, or none to roll; one typed on the line itself, the line's (9d6e3a).
  const item = cols.item ? items.find((i) => i.id === cols.item) : null;
  // One written by hand is theirs (2026-12-17), for the DC its class gives it.
  const theirs = item ? null : itemsHeld(definition, data).find((i) => i.own && i.type === type.id && i.label.toLowerCase() === String(line.name || '').trim().toLowerCase());
  const spell = item && isSpell(definition, item) ? item : theirs;
  const typedHere = isPlainObject(line.values) && typeof line.values[column] === 'string' && !!line.values[column].trim() && cols.values[column] === line.values[column];
  const hitFrom = spell && isHit(col) && !typedHere ? hitFromOf(definition, spell) : null;
  if (hitFrom === 'none') return { ok: false, error: `${spell.label || spell.id} rolls no attack` };
  const fromClass = hitFrom === 'class' ? classHitOf(definition, data, spell, names) : null;
  const own = fromClass ? fromClass.text : cols.values[column];
  // At each level above, or once for every so many (castHigher.js).
  const times = Math.floor(by / everyOf(item));
  const text = higher && times && typeof own === 'string' && own.trim() ? withHigher(own, cols.values[higher.id], times) : own;
  if (isHit(col) && isSkillHit(text)) return rollSkill(definition, data, text, { rng, who, forName, changes: list(changes), luck, conditions, against, terms, verb, named: nameOf(line, type), label: (col.label || col.id).toUpperCase(), kind: col.kind });
  // A DICE column's value never names a type: its words are refused before it gets here (itemTypes.js valueProblem).
  // A spell's DAMAGE says its SAVE after it (2026-12-12); a DICE column, its HIT, never does.
  const saveColumn = col.kind === 'damage' ? type.columns.find(isSave) : null;
  const saveWords = saveColumn ? cols.values[saveColumn.id] : null;
  // Its DC worked out (9d6e1b2), said after its words.
  const dc = spell && typeof saveWords === 'string' && saveWords.trim() ? dcOf(definition, data, spell, undefined, line) : null;
  const save = dc !== null ? saveSays(saveWords, dc) : saveWords;
  // A type after the dice is a DAMAGE's alone: a HEALING's words are refused before they get here, as a DICE's are.
  const again = col.kind === 'damage' ? damageAgain(featuresHad(definition, data), { way: linePlays(definition, data, index).attackType, type: type.id, column: col.id }, (t) => valueOn(definition, data, t)) : null;
  // How its target's armor counts against it, where that isn't in full (armorTakes.js).
  const armor = col.kind === 'damage' ? armorCountsOf(definition, item) : null;
  const reads = col.kind === 'damage' && readsHitBy(definition, text);
  const values = { ...valuesFor(definition, data, spell), ...(reads ? { [HIT_BY]: (hitBy && hitBy.by) || 0 } : {}) };
  const won = reads ? ` (${hitBySaid(hitBy)})` : '';
  // Its own dice may make it a critical (diceCriticals.js): a DAMAGE's alone.
  const struckOf = (made) => (made.ok && col.kind === 'damage' ? withDiceCritical(definition, made, { values, names, rng }) : made);
  if (typeof text === 'string' && typed(text)) return struckOf(rollTyped(definition, values, text, names, rng, { who, forName, line, type, col, save, critical, more, again, armor, won }));
  const picks = isHit(col) ? list(changes) : [];
  const hitRoll = isHit(col) ? hitRollOf(definition) : null;
  // Dice that aren't a plain sum have nothing a feature's rule could read, so they roll as they are; a change picked says so instead.
  const ruled = hitRoll && require('./tableRolls').saysAnything(definition, data, hitRoll) && !!workedOf(text, values, names)?.dice.length;
  if (hitRoll && (picks.length || ruled)) return rollHit(definition, data, hitRoll, picks, { text, values, names, rng, who, forName, terms, verb, named: nameOf(line, type), label: fromClass ? fromClass.label : (col.label || col.id).toUpperCase(), kind: col.kind });
  const rolled = rollAmount(text, values, names, rng, critical, more, again);
  if ('error' in rolled || 'blank' in rolled) return { ok: false, error: rolled.error || 'Nothing to roll' };
  const sum = rolled.dice.reduce((n, d) => n + d.rolls.reduce((a, b) => a + b, 0), 0);
  const add = rolled.value - sum;
  const name = nameOf(line, type);
  // An item whose HEALING is temporary health (castHigher.js) says so.
  const temp = col.kind === 'heal' && tempOf(definition, item);
  const label = temp ? 'TEMPORARY HEALTH' : fromClass ? fromClass.label : (col.label || col.id).toUpperCase();
  const history = `${who} rolled ${name} ${criticalLabel(label, critical, moreIn(rolled.dice))}${won}${forName ? ` for ${forName}` : ''} ${shortOf(text, values, names)} [${workingOf(rolled.dice, rolled.value, critical)} = ${rolled.value}]${save ? saveTail(save, rolled.value, null) : ''}`;
  return struckOf({ ok: true, line: name, label, kind: col.kind, text: String(text).trim(), value: rolled.value, dice: rolled.dice, add, history,
    ...(col.kind === 'heal' ? { heals: healsOfLine(line, item), ...(temp ? { temp } : {}) } : {}),
    // A HIT answers a waiting attack, whatever dice it rolls (tokens/attackAs.js isToHit).
    ...(isHit(col) && rolled.dice.some((d) => d.rolls.length) ? { toHit: true } : {}),
    // Its SAVE's words (9d6c3a), for a hit on a target to wait for the GM's ALL / HALF / NONE.
    ...(typeof save === 'string' && save.trim() ? { save: save.trim() } : {}), ...(armor ? { armor } : {}) });
};

/**
 * A DAMAGE or DICE as typed on a line, read as ROLL would read it on this character, without rolling (8a3c2; approved
 * mockup docs/mockups/gear-compact.html, decision 4: "worked out on the sheet itself, as the builder's preview is the
 * GM's"): `{ ok: true, low, high, used, names }` (the least and most it comes to, each name in it with its label and this
 * character's value), `{ ok: true, blank: true, names }` for an empty box, or `{ ok: false, error, names }` (a name the
 * system hasn't got, said as typed rather than skipped at the roll). `names` is the system's, for the box's INSERT.
 */
/**
 * A part's dice kept and all else summed, on this character (8e1; approved mockup docs/mockups/gear-table.html): "1d8 +
 * @str_mod + 3" as { dice: [{ count: 1, sides: 8 }], add: 7 }, dice of a size together. Only where the roll is its dice
 * plus a number: a die taken away, doubled or inside a function has no such sum, and is null.
 */
const workedOf = (text, values, names) => {
  const low = rollAmount(text, values, names, () => 0);
  const high = rollAmount(text, values, names, () => 1 - 1e-9);
  if ('blank' in low || 'error' in low) return null;
  const rolled = (r) => r.dice.reduce((n, d) => n + d.rolls.reduce((a, b) => a + b, 0), 0);
  const add = low.value - rolled(low);
  if (high.value - rolled(high) !== add) return null;
  const dice = [];
  for (const d of low.dice) {
    if (!d.count) continue;
    const same = dice.find((x) => x.sides === d.sides);
    if (same) same.count += d.count; else dice.push({ count: d.count, sides: d.sides });
  }
  return { dice, add };
};

/** The casting pools as the CASTING band shows them (9d6e3b): each SPELL HIT worked out on this character, its dice and what is added. */
const poolsShown = (definition, data, pools) => {
  if (!castersOf(pools).some((p) => p.hit)) return pools;
  const { names, values } = readingOf(definition, data);
  const said = (p) => { const hit = workedOf(p.hit, values, names); return hit ? { ...p, hit_worked: hit } : p; };
  return pools.map((p) => (p.members ? { ...p, members: p.members.map(said) } : said(p)));
};

/** What one reading needs of the sheet, worked out once for every box read (readGearLines). */
const readingOf = (definition, data) => {
  const labels = new Map(namesOf(definition));
  // Read off its spell, the sheet puts the number in itself (`mod`): this is for a line no class casts.
  if (!labels.has(CAST_MOD) && castModsIn(definition).length) labels.set(CAST_MOD, CAST_MOD_LABEL);
  // What a hit won by is no number of the character's: a DAMAGE's to read once there is one (the sheet offers it there alone).
  const after = !labels.has(HIT_BY);
  if (after) labels.set(HIT_BY, HIT_BY_LABEL);
  return {
    labels, after, skill: (text) => skillHitOf(definition, text), skillOn: (hit) => skillHitWorked(definition, data, hit),
    names: { known: (n) => labels.has(n), refused: (n) => `@${n} isn't one of this system's names` },
    nameList: [...labels].map(([id, label]) => ({ token: `@${id}`, label: String(label).toUpperCase() })),
    values: valuesFor(definition, data, null),
  };
};

/** Dice as workedOf has them, with `by` how many times over they add what the hit won by, where they do; null where that is no plain sum. */
const workedAfter = (text, { values, names, after }) => {
  const one = workedOf(text, values, names);
  if (!one || !after || !/@hit_by\b/.test(text)) return one;
  const at = (n) => workedOf(text, { ...values, [HIT_BY]: n }, names);
  const [first, far] = [at(1), at(100)];
  const by = first && first.add - one.add;
  return first && far && far.add - one.add === by * 100 && [first, far].every((w) => JSON.stringify(w.dice) === JSON.stringify(one.dice)) ? { ...one, ...(by ? { by } : {}) } : null;
};
/** The names a text reads, each with its label and this character's value: none for what a hit won by, which there isn't one of yet. */
const usedIn = (text, { labels, values, after }) => [...new Set([...String(text).matchAll(/@([a-z][a-z0-9_]*)/g)].map((m) => m[1]))]
  .map((id) => { const n = Number(values[id]); return { token: `@${id}`, label: String(labels.get(id) || id), value: after && id === HIT_BY ? null : Number.isFinite(n) ? n : 0 }; });

const readGearDice = (definition, data, text, reading = readingOf(definition, data)) => {
  const { names, nameList, values } = reading;
  // A HIT that is a skill's roll (skillHit.js): what that comes to here.
  const hit = reading.skill(text);
  if (hit) return hit.error ? { ok: false, error: hit.error, names: nameList } : { ok: true, used: [], names: nameList, ...reading.skillOn(hit) };
  // The lowest every die can come up, and the highest; a die taken away (10 - 1d4) swaps which is which.
  // A DAMAGE that names its types (8b2a): each part read, the least and most summed; the words are no names.
  if (typeof text === 'string' && typed(text)) {
    const parts = damageParts(text);
    let lowSum = 0; let highSum = 0;
    for (const p of parts) {
      const lo = rollAmount(p.text, values, names, () => 0);
      if ('blank' in lo) return { ok: false, error: p.label ? `Dice before ${p.label.toUpperCase()}` : 'Nothing to roll', names: nameList };
      if ('error' in lo) return { ok: false, error: lo.error, names: nameList };
      const hi = rollAmount(p.text, values, names, () => 1 - 1e-9);
      lowSum += Math.min(lo.value, hi.value); highSum += Math.max(lo.value, hi.value);
    }
    // Each part's dice and sum, with its type as written (8e1); none where one part has no plain sum.
    const each = parts.map((p) => ({ ...workedAfter(p.text, reading), type: p.label ? String(p.label).toUpperCase() : null }));
    const worked = each.every((w) => Array.isArray(w.dice)) ? each : null;
    return { ok: true, low: lowSum, high: highSum, used: usedIn(text, reading), names: nameList, worked };
  }
  const low = rollAmount(text, values, names, () => 0);
  if ('blank' in low) return { ok: true, blank: true, names: nameList };
  if ('error' in low) return { ok: false, error: low.error, names: nameList };
  const high = rollAmount(text, values, names, () => 1 - 1e-9);
  const used = usedIn(text, reading);
  const one = workedAfter(text, reading);
  return { ok: true, low: Math.min(low.value, high.value), high: Math.max(low.value, high.value), used, names: nameList, worked: one ? [{ ...one, type: null }] : null };
};

/** Most boxes one asking reads (8e1): a sheet's every line of gear, each DAMAGE and DICE, at once. */
const READ_LINES_LIMIT = 200;

/**
 * Every DAMAGE and DICE on a sheet's lines of gear read at once (8e1): one answer per text, in order, as readGearDice
 * answers each, the sheet worked out once. Not a list, or past READ_LINES_LIMIT, is nothing read.
 */
const readGearLines = (definition, data, texts) => {
  if (!Array.isArray(texts) || texts.length > READ_LINES_LIMIT) return { ok: false, error: 'Nothing to read' };
  const reading = readingOf(definition, data);
  return { ok: true, reads: texts.map((t) => (typeof t === 'string' ? readGearDice(definition, data, t.slice(0, DICE_LENGTH), reading) : { ok: false, error: 'Not dice' })) };
};

/**
 * What a hit with a line of a sheet's gear plays on the map (2026-12-22): MELEE or RANGED and its animation, its own, else its item's while it is of
 * that item's type, else its type's; and the first damage type its DAMAGE says, by id, for the color. Nothing for a line of no type.
 */
const linePlays = (definition, data, index) => {
  const line = linesOf(data)[index];
  const items = list(isPlainObject(definition.items) ? definition.items.list : undefined).filter(isPlainObject);
  const cols = lineColumns(definition, line, items, { known: () => true, refused: (n) => n });
  const type = typesOf(definition).find((t) => t.id === cols.type);
  if (!type) return {};
  const item = items.find((i) => i.id === cols.item);
  const own = playsOfLine(line, item && typeNamed(definition, item.type).id === type.id ? item : null);
  const types = damageTypesOf(definition);
  const said = (label) => String(label).trim().toUpperCase().replace(/\s+/g, ' ');
  const words = type.columns.filter((c) => c.kind === 'damage' && typeof cols.values[c.id] === 'string').flatMap((c) => damageParts(cols.values[c.id])).find((p) => p.label);
  const damage = words && types.find((t) => said(t.name) === said(words.label));
  return { ...(type.cast === 'pools' ? { spell: true } : {}), attackType: itemAttacks(type, own), animation: itemAnimation(type, own), damageType: damage ? damage.id : null };
};

/** The game's criticals as a line of a sheet's gear makes them (criticals.js), its item's own THIS OR HIGHER over the game's; null with none. */
const lineCritical = (definition, data, index) => {
  const line = linesOf(data)[index];
  if (!isPlainObject(line)) return null;
  const items = list(isPlainObject(definition.items) ? definition.items.list : undefined).filter(isPlainObject);
  const cols = lineColumns(definition, line, items, { known: () => true, refused: (n) => n });
  return criticalFor(definition, data, items.find((i) => i.id === cols.item) || null);
};

/** Which line this is to the last HIT made with it, so another moved into its place isn't taken for it; and whether its DAMAGE reads what that won by. */
const lineHits = (definition, data, index) => {
  const line = linesOf(data)[index];
  const items = list(isPlainObject(definition.items) ? definition.items.list : undefined).filter(isPlainObject);
  const cols = lineColumns(definition, line, items, { known: () => true, refused: (n) => n });
  const type = typesOf(definition).find((t) => t.id === cols.type);
  return { key: `${index}:${isPlainObject(line) ? line.name : ''}`, reads: !!type && type.columns.some((c) => c.kind === 'damage' && readsHitBy(definition, cols.values[c.id])) };
};

/** One said with more words at its end, the players' own too where they have one. */
const gearSaidWith = (made, words) => {
  const tail = words.filter(Boolean).map((w) => ` · ${w}`).join('');
  return { ...made, history: `${made.history}${tail}`, ...(made.players ? { players: { ...made.players, historyText: `${made.players.historyText}${tail}` } } : {}) };
};

module.exports = { gearSaidWith, lineHits, shortOf, moreIn, workingOf, lineCritical, linePlays, rollGear, readGearDice, readGearLines, workedOf, READ_LINES_LIMIT, classHitOf, dcOf, castModOf, poolFor, spellSaysOf, saveSays, poolsShown };
