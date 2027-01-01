// What armor takes off a hit (approved mockup docs/mockups/armor.html, all A, 2026-12-29). Without a word here armor takes nothing off, as
// ever. Kept with the damage types:
//
//   damage: {
//     armor: {
//       is: 'armor.plate',     // OFF EACH HIT: a column of what is worn, <type>.<column> (a COUNT, what is left of it; a NUMBER; DICE,
//                              // rolled for each hit), or a stat or a formula by its id, which needs nothing worn
//       several: 'best',       // several worn: the best one; unsaid, added up
//       not: ['poison'],       // damage types it does nothing against
//       least: 1,              // at least so much always gets through; unsaid, a hit may be stopped whole
//       order: 'resist',       // resistances first; unsaid, armor first and resistances on what gets through
//       wears: 'through',      // a COUNT goes down when any gets through, or 'crit', on a critical; unsaid, never
//       by: 1,                 // by so many
//       soak: 'shield.left',   // SOAKS FIRST: a COUNT that takes the whole hit until it runs out, before armor and resistances
//     },
//   }
//
// Armor counts once against the whole hit, off its first kind of damage and then the next (answer 1). It wears down by itself, said in the
// log (answer 2). An item's own ARMOR COUNTS, `armor_counts`: 'half', rounded up, or 'none'; unsaid, in full. A COUNT comes back as any
// does: a rest, a reload, the GM. What counts is worn, installed, or works while carried (items.js).
//
// Pure: tokens/hitOnTarget.js and TRY IT hand in the sheet and the dice, and write what it spends.

const { partOn } = require('./parts');
const { typesOf, lineColumns, linesOf } = require('./itemTypes');
const { itemsOf, stateOf, workingItems, ARMOR_COUNTS: COUNTS } = require('./items');
const { damageTypeIdsOf } = require('./damageTypes');

const KEYS = new Set(['is', 'several', 'not', 'least', 'order', 'wears', 'by', 'soak']);
/** The kinds of column that may be taken off a hit. */
const KINDS = ['count', 'number', 'dice'];
const WEARS = ['through', 'crit'];
const LIMITS = { least: 999, by: 99, most: 9999 };

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);
const typed = (v) => typeof v === 'string' && v.trim() !== '';
/** Whether a line is on somebody rather than stashed. */
const carried = (line) => ['readied', 'stowed'].includes(typeof line.carry === 'string' ? line.carry.trim().toLowerCase() : '');
const whole = (n) => Math.max(0, Math.min(LIMITS.most, Math.floor(Number(n) || 0)));
const upper = (s) => String(s).trim().toUpperCase();

/** The column a '<type>.<column>' names: { type, column, kind, label }, or null. */
const columnAt = (definition, id) => {
  const [t, c] = typed(id) ? id.split('.') : [];
  const type = c ? typesOf(definition).find((x) => x.id === t) : null;
  const column = type ? type.columns.find((x) => x.id === c) : null;
  return column ? { type: type.id, column: column.id, kind: column.kind, label: upper(column.label || column.id) } : null;
};

/** Problems with a definition's armor, pushed onto `problems`; `known` whether a stat or formula has an id. */
const checkArmor = (definition, problems, { known }) => {
  const a = isPlainObject(definition.damage) ? definition.damage.armor : undefined;
  if (a === undefined) return;
  const where = 'damage, armor';
  const bad = (key, message) => problems.push({ where: key ? `${where}, ${key}` : where, message });
  if (!isPlainObject(a)) { bad('', 'Must say what armor takes off'); return; }
  for (const key of Object.keys(a)) if (!KEYS.has(key)) bad(key, 'Not part of armor');
  if (a.is === undefined && a.soak === undefined) bad('', 'Say what comes off each hit, or what soaks first');
  const at = columnAt(definition, a.is);
  if (a.is !== undefined) {
    if (!typed(a.is)) bad('is', 'Pick what comes off each hit');
    else if (a.is.includes('.')) {
      if (!at) bad('is', `${a.is}: no column of an item type is called that`);
      else if (!KINDS.includes(at.kind)) bad('is', `${at.label} is not a COUNT, a NUMBER or DICE`);
    } else if (!known(a.is)) bad('is', `${a.is}: no stat or formula is called that`);
  }
  if (a.several !== undefined && a.several !== 'best') bad('several', 'best, or nothing to add them up');
  if (a.order !== undefined && a.order !== 'resist') bad('order', 'resist, or nothing for armor first');
  if (a.wears !== undefined && !WEARS.includes(a.wears)) bad('wears', 'through, crit, or nothing for never');
  else if (a.wears !== undefined && !(at && at.kind === 'count')) bad('wears', 'Only a COUNT can wear down, as it has a number left');
  for (const [key, least, most] of [['least', 0, LIMITS.least], ['by', 1, LIMITS.by]]) {
    if (a[key] !== undefined && !(Number.isInteger(a[key]) && a[key] >= least && a[key] <= most)) bad(key, `A whole number from ${least} to ${most}`);
  }
  if (a.not !== undefined) {
    const ids = damageTypeIdsOf(definition);
    if (!Array.isArray(a.not)) bad('not', 'Must be a list of damage types');
    else {
      for (const t of a.not) if (typeof t !== 'string' || !ids.has(t)) bad('not', `${typeof t === 'string' ? t : 'That'} is not one of this system's damage types`);
      if (new Set(a.not).size !== a.not.length) bad('not', 'Each damage type once');
    }
  }
  if (a.soak !== undefined) {
    const from = columnAt(definition, a.soak);
    if (!typed(a.soak)) bad('soak', 'Pick what soaks first');
    else if (!from) bad('soak', `${a.soak}: no column of an item type is called that`);
    else if (from.kind !== 'count') bad('soak', `${from.label} is not a COUNT, so it has no number to run out`);
    else if (a.soak === a.is) bad('soak', 'The same column can\'t both soak and come off each hit');
  }
};

/** The system's armor, whole: { is, stat, best, not, least, resistFirst, wears, by, soak }; null where armor takes nothing off, or it has no combat. */
const armorRuleOf = (definition) => {
  const a = definition && isPlainObject(definition.damage) ? definition.damage.armor : undefined;
  if (!isPlainObject(a) || !partOn(definition, 'combat')) return null;
  const at = columnAt(definition, a.is);
  const is = at && KINDS.includes(at.kind) ? at : null;
  const stat = !is && typed(a.is) && !a.is.includes('.') ? a.is : null;
  const from = columnAt(definition, a.soak);
  const soak = from && from.kind === 'count' ? from : null;
  if (!is && !stat && !soak) return null;
  return {
    is, stat, soak, best: a.several === 'best', not: new Set(list(a.not)), least: whole(a.least), resistFirst: a.order === 'resist',
    wears: is && is.kind === 'count' && WEARS.includes(a.wears) ? a.wears : null, by: Math.max(1, whole(a.by)),
  };
};

/** What an item's own armor counts as in this game: 'half', 'none', or null for in full, and in a game where armor takes nothing off. */
const armorCountsOf = (definition, item) => {
  const rule = item && COUNTS.includes(item.armor_counts) ? armorRuleOf(definition) : null;
  return rule && (rule.is || rule.stat) ? item.armor_counts : null;
};

/** The pieces on somebody with something in a column: [{ item, name, value, most? }], a COUNT's `value` what is left. Each item once. */
const piecesOf = (definition, data, at) => {
  if (!at) return [];
  const items = itemsOf(definition);
  const read = { known: () => true, refused: () => '' };
  const working = new Set(workingItems(definition, data).map((i) => i.id));
  const seen = new Set();
  const out = [];
  for (const line of linesOf(data)) {
    if (!isPlainObject(line)) continue;
    const cols = lineColumns(definition, line, items, read);
    // One made by hand is no item, so it is never worn.
    if (cols.type !== at.type || !cols.item || seen.has(cols.item)) continue;
    if (!working.has(cols.item) && !(carried(line) && stateOf(data, cols.item).worn)) continue;
    seen.add(cols.item);
    const name = upper(typed(line.name) ? line.name : cols.item);
    if (at.kind === 'count') { const { now, most } = cols.counts[at.column]; if (most > 0) out.push({ item: cols.item, name, value: now, most }); }
    else if (cols.values[at.column] !== undefined) out.push({ item: cols.item, name, value: cols.values[at.column] });
  }
  return out;
};

/** How DICE worn are read: the wearer's own names. */
const diceOf = (definition, data) => {
  // Asked for here: these check a definition with this file.
  const { namesOf, effectiveData } = require('./choices');
  const { diceKnown } = require('./castMod');
  const { rollAmount } = require('./tierRolls');
  const { shortOf } = require('./gearRolls');
  const values = effectiveData(definition, data);
  const names = { known: (n) => diceKnown(definition, namesOf(definition))(n), refused: (n) => `@${n} isn't one of this system's names` };
  return { roll: (text, rng) => whole(rollAmount(text, values, names, rng).value), said: (text) => shortOf(text, values, names) };
};

/** A stat's or a formula's name as its sheet has it. */
const statLabel = (definition, id) => upper(require('./choices').namesOf(definition).get(id) || id);

/**
 * What counts against a hit on somebody, before any of it is rolled: { pieces, soaks }, the pieces of armor that count (the best one, or
 * each) and those that soak. DICE: the best is the one that could roll highest. A stat or formula is one piece with no item.
 */
const wearing = (definition, data, rule) => {
  const soaks = piecesOf(definition, data, rule.soak).filter((p) => p.value > 0);
  if (rule.stat) {
    const value = whole(require('./choices').valueOn(definition, data, `@${rule.stat}`));
    return { soaks, pieces: value ? [{ item: null, name: statLabel(definition, rule.stat), value }] : [] };
  }
  const dice = rule.is && rule.is.kind === 'dice' ? diceOf(definition, data) : null;
  const highest = (p) => (dice ? dice.roll(p.value, () => 1 - 1e-9) : p.value);
  const all = piecesOf(definition, data, rule.is).map((p) => ({ ...p, could: highest(p) })).filter((p) => p.could > 0);
  const best = all.reduce((a, p) => (!a || p.could > a.could ? p : a), null);
  return { soaks, pieces: rule.best && best ? [best] : all };
};

/**
 * What stands between a hit and its target, for damageTaken.js: { soak, off, not, least, resistFirst, ... }, or null where nothing does.
 * `counts` the weapon's ('half', 'none'); `rolls` what was rolled for each piece already, by item, for a hit worked out again; `rng` rolls
 * the rest, and `rolls` answered is all of them. Without an rng DICE aren't rolled: said, and nothing taken off for them.
 */
const guardOf = (definition, data, { counts = null, critical = false, rolls = {}, rng = null } = {}) => {
  const rule = armorRuleOf(definition);
  if (!rule) return null;
  const { soaks, pieces } = wearing(definition, data, rule);
  if (!soaks.length && !pieces.length) return null;
  const isDice = !!rule.is && rule.is.kind === 'dice';
  const dice = isDice ? diceOf(definition, data) : null;
  const rolled = {};
  const amounts = pieces.map((p) => {
    if (!isDice) return whole(p.value);
    if (Number.isInteger(rolls[p.item])) rolled[p.item] = rolls[p.item];
    else if (rng) rolled[p.item] = dice.roll(p.value, rng);
    return rolled[p.item] ?? 0;
  });
  const total = amounts.reduce((n, a) => n + a, 0);
  const off = counts === 'none' ? 0 : counts === 'half' ? Math.ceil(total / 2) : total;
  return {
    soak: soaks.reduce((n, p) => n + p.value, 0), off, not: rule.not, least: rule.least, resistFirst: rule.resistFirst, total,
    rule, soaks, pieces, counts, critical, rolls: rolled, unrolled: isDice && !Object.keys(rolled).length,
    text: isDice ? pieces.map((p) => dice.said(p.value)).join(' + ') : null,
  };
};

/** What several pieces give up, the first worn first: [{ item, column, by, from, to, most, name }]. */
const spendFrom = (pieces, column, amount) => {
  let left = amount;
  return pieces.flatMap((p) => {
    const by = Math.min(p.value, left);
    left -= by;
    return by > 0 ? [{ item: p.item, column, by, from: p.value, to: p.value - by, most: p.most, name: p.name }] : [];
  });
};

/** What wears down: the pieces that counted, each by the rule's number. */
const wornBy = (guard, { met, through }) => {
  const { rule, pieces, counts, critical } = guard;
  if (!rule.wears || counts === 'none' || !met) return [];
  if (rule.wears === 'through' ? !through : !critical) return [];
  return pieces.flatMap((p) => spendFrom([p], rule.is.column, rule.by));
};

/**
 * What armor did, so a table can follow the sum: "ARMOR STOPS 11", and in brackets why that number, where it isn't simply the armor's:
 * "(HALF OF 11)", its dice "(1d6 [3])", more than there was to stop "(UP TO 11)", or what AT LEAST let past it.
 */
const stopsWords = (guard, { stopped, held, worked }) => {
  const { counts, off, total, text, rule } = guard;
  if (counts === 'none') return 'IGNORES ARMOR';
  if (guard.unrolled) return `ARMOR STOPS ${text}, ROLLED WHEN IT HITS`;
  const base = text ? `${text} [${total}]` : String(total);
  if (!worked) return `ARMOR COULD STOP ${off} (TAKEN AS ROLLED)`;
  const why = [counts === 'half' ? `HALF OF ${base}` : text ? base : stopped < off ? `UP TO ${off}` : '', held ? `AT LEAST ${rule.least} GETS THROUGH` : ''].filter(Boolean);
  return `ARMOR STOPS ${stopped}${why.length ? ` (${why.join(', ')})` : ''}`;
};

/**
 * The words for a guard whose hit came to `taken` (damageTaken.js): { soaks: [], armor: [], wears: [] }, and `spend`, what it uses up.
 * `soaked` and `stopped` how much each took, `past` how much went past them, `held` whether AT LEAST kept armor from taking more, `met` whether any reached the armor.
 */
const guardWords = (guard, { soaked, stopped, held, met, through, worked, past = 0 }) => {
  const { rule, soaks, pieces } = guard;
  const soakedFrom = worked ? spendFrom(soaks, rule.soak && rule.soak.column, soaked) : [];
  const worn = worked ? wornBy(guard, { met, through }) : [];
  const spentOf = (label, s, among) => `${among.length > 1 ? `${s.name} ` : ''}${label}`;
  return {
    soaks: !soaks.length ? [] : worked ? soakedFrom.map((s) => `${spentOf(rule.soak.label, s, soaks)} STOPS ${s.by}: ${s.from} → ${s.to}`) : [`${rule.soak.label} COULD STOP ${guard.soak} (TAKEN AS ROLLED)`],
    armor: [...(pieces.length && met ? [stopsWords(guard, { stopped, held, worked })] : []), ...(past && worked && guard.counts !== 'none' ? [`${past} PAST ARMOR`] : [])],
    wears: worn.map((s) => `${spentOf(rule.is.label, s, pieces)} WEARS DOWN ${s.from} → ${s.to}`),
    spend: [...soakedFrom, ...worn].map(({ item, column, by }) => ({ item, column, by })),
  };
};

/** The sheet with what a hit used up taken off its gear, read as it is now: never below none. */
const spentOn = (definition, data, spend) => {
  if (!list(spend).length) return data;
  // Asked for here: it reads choices.js, which checks a definition with this file.
  const { withCount, written } = require('./gearCounts');
  const items = itemsOf(definition);
  const read = { known: () => true, refused: () => '' };
  const rows = [...linesOf(data)];
  for (const s of spend) {
    const index = rows.findIndex((r) => isPlainObject(r) && lineColumns(definition, r, items, read).item === s.item);
    const count = index < 0 ? undefined : lineColumns(definition, rows[index], items, read).counts[s.column];
    if (count) rows[index] = withCount(rows[index], s.column, Math.max(0, count.now - s.by), count.most);
  }
  return { ...data, inventory: written(data, rows) };
};

/**
 * What somebody's armor is, wherever their health shows: { soak: { label, now, most }, off: { label, text, now?, most? } }, each only where
 * they have it; null with neither. A COUNT worn out still shows, at none.
 */
const armorShown = (definition, data) => {
  const rule = armorRuleOf(definition);
  if (!rule) return null;
  const sum = (pieces, key) => pieces.reduce((n, p) => n + p[key], 0);
  const soaks = piecesOf(definition, data, rule.soak);
  const soak = soaks.length ? { label: rule.soak.label, now: sum(soaks, 'value'), most: sum(soaks, 'most') } : null;
  let off = null;
  if (rule.is && rule.is.kind === 'count') {
    const all = piecesOf(definition, data, rule.is);
    const best = all.reduce((a, p) => (!a || p.value > a.value ? p : a), null);
    const pieces = rule.best && best ? [best] : all;
    if (pieces.length) off = { label: rule.is.label, now: sum(pieces, 'value'), most: sum(pieces, 'most') };
    if (off) off.text = `${off.now} OF ${off.most}`;
  } else {
    const { pieces } = wearing(definition, data, rule);
    if (pieces.length) {
      const said = rule.is && rule.is.kind === 'dice' ? diceOf(definition, data).said : null;
      off = { label: rule.is ? rule.is.label : pieces[0].name, text: said ? pieces.map((p) => said(p.value)).join(' + ') : String(sum(pieces, 'value')) };
    }
  }
  return soak || off ? { ...(soak ? { soak } : {}), ...(off ? { off } : {}) } : null;
};

/** The ITEMS file's column for an item's own, for a type that does damage, in a game where armor takes something off. */
const ARMOR_COUNTS = 'armor counts';
const FULL = 'full';
const armorHeads = (definition, type) => {
  const rule = armorRuleOf(definition);
  return rule && (rule.is || rule.stat) && type.columns.some((c) => c.kind === 'damage')
    && !type.columns.some((c) => String(c.label || c.id).trim().toLowerCase() === ARMOR_COUNTS) ? [ARMOR_COUNTS] : [];
};
/** What is wrong with a cell of it, in words, or null. */
const armorCellProblem = (text) => {
  const said = String(text ?? '').trim().toLowerCase();
  return !said || said === '-' || said === FULL || COUNTS.includes(said) ? null : 'armor counts is full, half or none';
};
/** An item with a cell written on it: a blank leaves it, full or - is in full. Gives the change, as the importer says it, or null. */
const writeArmorCounts = (item, text) => {
  const said = String(text ?? '').trim().toLowerCase();
  const from = item.armor_counts ?? FULL;
  const to = said === '-' ? FULL : said;
  if (!to || to === from) return null;
  if (to === FULL) delete item.armor_counts; else item.armor_counts = to;
  return { part: ARMOR_COUNTS, from, to };
};

module.exports = {
  LIMITS, KINDS, COUNTS, ARMOR_COUNTS, checkArmor, armorRuleOf, armorCountsOf, guardOf, guardWords, spentOn, armorShown,
  armorHeads, armorCellProblem, writeArmorCounts,
};
