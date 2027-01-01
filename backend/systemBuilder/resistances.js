// Resistances (8b3a; approved mockup docs/mockups/damage-pipeline.html, answered 2026-11-23): what a character resists,
// is immune to or is vulnerable to, and where each comes from.
//
//   resistances: [{ kind: 'resist', type: 'poison' }, { kind: 'immune', type: 'all' }]
//
// One RESISTANCE row wherever a modifier lives: a feature's (a pick's, so also an item's, worn or installed, 7e3), and a
// condition's. Each is RESIST, IMMUNE or VULNERABLE to one of the game's damage types, or ALL of them. While the thing
// counts (the feature unlocked, the item working, the condition on the token) the character has it; when it stops
// counting, it is gone. Worked out, never written into the sheet, as modifiers are.
//
// Two for one type don't stack (the mockup, as most games say): IMMUNE beats either; RESIST and VULNERABLE together come
// to nothing. ALL counts for every type that is on.
//
// BY HAND (8b3c1; the user, 2026-11-23: "on the sheet and the health window"): rows kept on the character's sheet under
// HAND_KEY, a name no field can have, so no sheet edit of a player's writes it; the same list wherever it is changed (the
// sheet, the token's HEALTH window), and tokens sharing one NPC sheet share it. The GM's own, and (the user, 2026-11-24:
// "player") a player's on their own character, as they put on conditions: each row kept with who added it (`by`, a
// player's name; none for the GM's), a player changing only theirs, the GM any (handAfter). VULNERABLE is the GM's alone (the
// user, 2026-11-24): a player adds RESIST and IMMUNE. A type switched off is kept in the row but counts for nothing until
// it is on again. What each kind does to a number (WORKS OUT AS) is 8b5's.
//
// Pure: the definition's checks and the running game read it.

const { KINDS, damageTypesOf, damageTypeIdsOf } = require('./damageTypes');

/** A row's type for every type the game has on. */
const ALL = 'all';
/** The most rows one feature or condition has. */
const LIMIT = 30;
const KEYS = new Set(['kind', 'type']);
/** Where a sheet keeps the resistances added by hand. */
const HAND_KEY = '_resistances';
/** Where an NPC's sheet keeps which of its resistances the GM has shown the players (8b4a): type ids, or ALL. */
const REVEALED_KEY = '_revealed';
/** How that list names an NPC's armor (armorTakes.js): no damage type's id starts so. */
const REVEAL_ARMOR = '_armor';

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);

/** Problems with one feature's or condition's `resistances`, pushed onto `problems`, its types read from `definition`. */
const checkResistances = (value, where, definition, problems) => {
  if (value === undefined) return;
  if (!Array.isArray(value)) { problems.push({ where, message: 'Must be a list of resistances' }); return; }
  if (value.length > LIMIT) problems.push({ where, message: `At most ${LIMIT}` });
  const ids = damageTypeIdsOf(definition);
  const seen = new Set();
  value.slice(0, LIMIT).forEach((r, i) => {
    const at = `${where} ${i + 1}`;
    if (!isPlainObject(r)) { problems.push({ where: at, message: 'Must say RESIST, IMMUNE or VULNERABLE, and to what' }); return; }
    for (const key of Object.keys(r)) if (!KEYS.has(key)) problems.push({ where: `${at}, ${key}`, message: 'Not part of a resistance' });
    if (!KINDS.includes(r.kind)) problems.push({ where: `${at}, kind`, message: 'RESIST, IMMUNE or VULNERABLE' });
    if (r.type !== ALL && (typeof r.type !== 'string' || !ids.has(r.type))) problems.push({ where: `${at}, type`, message: 'Not one of this system\'s damage types, or all' });
    else if (seen.has(r.type)) problems.push({ where: `${at}, type`, message: r.type === ALL ? 'Already says ALL' : 'Already says that type' });
    seen.add(r.type);
  });
};

/** What is wrong with rows sent by hand for this system, in words, or null: as a feature's are checked. */
const handProblem = (definition, value) => {
  const problems = [];
  checkResistances(value, 'resistance', definition, problems);
  return problems.length ? `${problems[0].where}: ${problems[0].message}` : null;
};

/** The rows well formed enough to count, as written. */
const resistancesIn = (value) => list(value).slice(0, LIMIT)
  .filter((r) => isPlainObject(r) && KINDS.includes(r.kind) && typeof r.type === 'string')
  .map((r) => ({ kind: r.kind, type: r.type }));

/** The types revealed, as kept: ids, once each; the ill-formed passed over. */
const revealedIn = (value) => [...new Set(list(value).filter((v) => typeof v === 'string' && v))];

/** What is wrong with a list of types to reveal in this system, in words, or null: ALL or the game's types, once each. */
const revealedProblem = (definition, value) => {
  if (!Array.isArray(value)) return 'Must be a list of damage types';
  const ids = damageTypeIdsOf(definition);
  const seen = new Set();
  for (const v of value) {
    // Its armor too (2026-12-29), kept on while the game's armor takes nothing off.
    if (v !== ALL && v !== REVEAL_ARMOR && (typeof v !== 'string' || !ids.has(v))) return `${typeof v === 'string' ? v : 'That'} is not one of this system's damage types, or all`;
    if (seen.has(v)) return `${v === ALL ? 'ALL' : v} is on the list twice`;
    seen.add(v);
  }
  return null;
};

/** The rows added by hand as kept: each with who added it, a player's name, or none for the GM's. */
const handIn = (value) => list(value).slice(0, LIMIT)
  .filter((r) => isPlainObject(r) && KINDS.includes(r.kind) && typeof r.type === 'string')
  .map((r) => ({ kind: r.kind, type: r.type, ...(typeof r.by === 'string' && r.by ? { by: r.by } : {}) }));

/**
 * What is kept when `who` (a player's name, or null for the GM) sends `incoming`, a whole list checked already, over
 * `stored`: a row sent as it was keeps who added it; a new or changed one is `who`'s. A player changes only their own rows,
 * and never adds VULNERABLE: `{ error }` where one of another's is missing or changed, or a new one of theirs is VULNERABLE.
 * `{ rows }` otherwise.
 */
const handAfter = (stored, incoming, who = null) => {
  const had = handIn(stored);
  const same = (a, b) => a.kind === b.kind && a.type === b.type;
  const rows = list(incoming).map((r) => had.find((h) => same(h, r)) || { kind: r.kind, type: r.type, ...(who ? { by: who } : {}) });
  if (who && had.some((h) => h.by !== who && !rows.includes(h))) return { error: 'You can only change the ones you added' };
  if (who && rows.some((r) => r.kind === 'vulnerable' && !had.includes(r))) return { error: 'Only the GM adds vulnerabilities' };
  return { rows };
};

/** Of the kinds one type is given, what counts: IMMUNE beats either; RESIST and VULNERABLE together come to nothing. */
const kindOf = (kinds) => {
  if (kinds.includes('immune')) return 'immune';
  if (kinds.includes('resist') && kinds.includes('vulnerable')) return null;
  return kinds.includes('resist') ? 'resist' : kinds.includes('vulnerable') ? 'vulnerable' : null;
};

/**
 * What `sources` ([{ kind, type, from }], each where it comes from by name) come to, by each type that is on:
 * `{ fire: { kind, from: [{ kind, from, all? }] } }`, `kind` null where they cancel. A type nothing names is left out.
 */
const resistancesWorked = (definition, sources) => {
  const out = {};
  for (const t of damageTypesOf(definition)) {
    const here = sources.filter((s) => s.type === t.id || s.type === ALL);
    if (!here.length) continue;
    out[t.id] = { kind: kindOf(here.map((s) => s.kind)), from: here.map((s) => ({ kind: s.kind, from: s.from, ...(s.type === ALL ? { all: true } : {}), ...(s.hand ? { hand: true } : {}), ...(s.by ? { by: s.by } : {}) })) };
  }
  return out;
};

module.exports = { ALL, REVEAL_ARMOR, LIMIT, HAND_KEY, REVEALED_KEY, revealedIn, revealedProblem, handProblem, handIn, handAfter, checkResistances, resistancesIn, kindOf, resistancesWorked };
