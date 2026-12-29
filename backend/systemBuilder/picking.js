// Picking on a character's sheet (7a3a; approved mockup docs/mockups/builder-choices.html, and the
// user's calls of 2026-10-28): what a player or the GM may do to a character's picks, checked here on
// the server, the sheet as stored the only thing trusted.
//
//   pick   a player picks for their own character while the list has room and the option's
//          requirement is met; once the character is made, in a system with its own way up, only what is earned (8p): under
//          a feature that opens the list, or a new class through LEVEL UP, the GM's otherwise; the GM may pick past a requirement, or what a feature offers ONLY (2026-12-28), never past the list's room, and
//          on a list a player can roll on, what the GM picks is locked as a roll is.
//          A list picked through features (7a5a) is picked under one that opens it (`from`), while
//          that feature is unlocked and has room; a list picked both ways takes either. Nothing
//          is picked, dropped or levelled in a list every character has (7a5a2)
//   drop   only the GM takes a pick away, or a player their own while making the character (7c2), on
//          a list not rolled only and a pick not locked, as that would be a second roll by another name
//   level  a pick's level in a levelled list, from 1 to the highest: the player or the GM, or only the GM
//          once the system has its own way up (7d2b, levelUp.js)
//   use    how many of a feature's uses are spent, from none to all of them: the player or the GM
//   heal   HEAL on a feature that heals (2026-12-15, featureHealing.js): its dice rolled, one of its uses spent, or so many of its uses
//          given as healing; the player or the GM. Who it goes to is the table's
//   useFeature  USE on a feature that spends another's uses, or a slot (2026-12-28, featureCost.js): paid, and said in the log
//   pool   how many of a casting pool are spent (9d1b), at a spell level for one BY SPELL LEVEL: a slot spent, or put back by
//          hand (Arcane Recovery); the player or the GM, from none to all of them (castingPools.js spentWith)
//   recovery  how many of a pool of recovery dice are spent, from none to all (R2a): ticked off for
//          real dice, or put right; the player or the GM. Spending them with a roll is sheets/recover.js's
//   roll   ROLL FOR IT on a list with a table (7a5b2; approved mockup nested-choices, version 2, and the
//          user's flow of 2026-11-06, which replaced rolling then TAKE IT): the dice rolled, wherever a
//          pick would have room, and the option it lands on picked and locked. Players roll where the
//          list lets them (by hand or rolled, or rolled only); rolling is their one way in, as a player
//          who wants to choose picks by hand instead. One they don't meet, or nothing on the table, is
//          kept, marked, and waits on the GM unless they come to meet it. Landing on one already held
//          picks nothing, and they can roll again. { again: option } is the GM's reroll of a held pick
//   clear  the GM takes a lock off, the pick and any roll with it, so it can be rolled or picked again:
//          { list, option, from }, or with no option a roll waiting, marked
//
// Pure: takes the running definition and the sheet's data, and gives back the data to store or why
// not. The socket (sockets/choices.js) stores it through the sheet queue and works the numbers out
// again. Picks and spent uses are kept where choices.js says (PICKS_KEY, USES_KEY).

const { turnSet, turnUse } = require('./thisTurn');
const { featureHeal } = require('./featureHealing');
const { featureUse } = require('./featureCost');
const { changeGauge } = require('./gauges');
const {
  choicesOf, heldOf, pickedOf, openingsOf, capOf, meets, needsText, usesOf, tableOf, playersOf, opensTo, rolledOn, rolledKey, rolledOf,
  PICKS_KEY, USES_KEY, ROLLED_KEY, LIMITS, poolsOf: castingPoolsOf,
} = require('./choices');
const { POOLS_KEY, storedOf, spentWith } = require('./castingPools');
const { poolsOf, RECOVERY_KEY } = require('./recovery');
const { creatingNow, creationOf, ROLLED_KEPT } = require('./creation');
const { advances } = require('./levels');
const crypto = require('crypto');

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
/** The server's secure dice (as every roll's): 0 to 1. */
const cryptoRng = () => crypto.randomInt(0, 2 ** 32) / 2 ** 32;
const fail = (error) => ({ ok: false, error });

/** The list's picks, stored back as they are read: every one kept (those waiting too), in order. */
const storedPicks = (held, c) => held.filter((p) => p.list === c)
  .map((p) => ({ option: p.option.id, ...(p.level === null ? {} : { level: p.level }), ...(p.from ? { from: p.from } : {}), ...(p.locked ? { locked: true } : {}), ...(p.roll === undefined ? {} : { roll: p.roll }),
    ...(p.bought === undefined ? {} : { bought: p.bought }) }));

const withPicks = (data, listId, stored) => ({ ...data, [PICKS_KEY]: { ...(isPlainObject(data[PICKS_KEY]) ? data[PICKS_KEY] : {}), [listId]: stored } });

/** The sheet with one list's roll kept, or taken away (`rolled` null). */
const withRolled = (data, key, rolled) => {
  const all = { ...(isPlainObject(data[ROLLED_KEY]) ? data[ROLLED_KEY] : {}) };
  if (rolled) all[key] = rolled; else delete all[key];
  const next = { ...data, [ROLLED_KEY]: all };
  if (!Object.keys(all).length) delete next[ROLLED_KEY];
  return next;
};

/**
 * Why a list has no room for another pick here, or null: under a feature that opens it (`from`),
 * that feature unlocked with picks to give; on its own, below what the list allows.
 */
const noRoom = (definition, held, c, from, data = null) => {
  const many = c.many || c.id;
  const mode = pickedOf(c);
  if (from) {
    if (mode === 'own') return `The ${many} aren't picked under features`;
    const opening = openingsOf(definition, held.filter((p) => p.active), data).find((o) => o.feature.id === from && o.list === c);
    if (!opening) return `Nothing unlocked there opens the ${many}`;
    // OR A FEAT INSTEAD (7d6c), once the points went on stats.
    if (opening.instead && opening.count === 0) return `The points were spent there instead: no ${many} as well`;
    if (opening.used >= opening.count) return `No more ${many} can be picked there`;
    return null;
  }
  if (mode === 'features') return `The ${many} are picked under the features that open them`;
  // One bought with XP (7f2a2) takes no room.
  if (held.filter((p) => p.list === c && !p.from && p.bought === undefined && p.active).length >= capOf(c)) return `No more ${many} can be picked`;
  return null;
};

/** Why the feature a pick is made under doesn't offer `option`, or null (ONLY, 2026-12-28): it may name some of its list. */
const notOffered = (held, c, from, option) => {
  if (!from) return null;
  const feature = held.flatMap((p) => (Array.isArray(p.option.features) ? p.option.features : [])).find((f) => isPlainObject(f) && f.id === from);
  return opensTo(feature, c, option) ? null : `${feature.label || feature.id} doesn't offer ${option.label || option.id}`;
};

/**
 * Why a list is full for a player still making their character, or null (fix, 2026-12-05; the user: "the user can select as
 * many classes on creation as they want despite starting at level 1"). A list that takes MORE LATER (again: multiclassing)
 * has room for only its PICKS while the character is made; more come with LEVEL UP after. One of ANY holds its AT START, when
 * it has one (the user, 2026-12-05: D&D 2024's one feat, 2014's none). The GM can pick past it.
 */
const startFull = (definition, sheet, held, c) => {
  // A list without MORE LATER is held to its PICKS already (noRoom); one of ANY with no AT START has no end.
  if (!creatingNow(definition, sheet)) return null;
  const most = c.picks === 'any' ? (Number.isInteger(c.at_start) ? c.at_start : Infinity) : Number.isInteger(c.picks) ? c.picks : 1;
  if (held.filter((p) => p.list === c && !p.from && p.bought === undefined && p.active).length < most) return null;
  return `No more ${c.many || c.id} while making a character: more come ${c.levelled === true ? 'with LEVEL UP' : 'later'}`;
};

/**
 * Why a player's own pick in `c` (not under a feature) isn't theirs to make, or null (8p; the user, 2026-12-02: "only when
 * earned, some levels may not offer a feat"). In a system with its own way up, a character made picks only what is earned: a
 * new class comes with LEVEL UP, anything else when a feature opens it, or from the GM. While being made (NEW CHARACTER) every
 * pick is theirs; a system with no NEW CHARACTER lets a list's first pick be made, to set the character up. A system with no way
 * up keeps picking while a list has room.
 */
const notEarned = (definition, sheet, held, c) => {
  if (!advances(definition) || creatingNow(definition, sheet)) return null;
  if (!creationOf(definition).on && !held.some((p) => p.list === c && !p.from)) return null;
  const one = c.one || c.id;
  return c.levelled === true ? `A new ${one} comes with LEVEL UP` : `A ${one} comes when a feature opens one, or from the GM`;
};

/**
 * One action on a sheet's picks. `action` is { kind: 'pick' | 'drop' | 'level' | 'clear', list, option, level, from },
 * { kind: 'gauge', gauge, way, amount }, { kind: 'roll', list, from, again }, { kind: 'use', feature, spent } or { kind: 'pool', feature, level, spent }; `gm` says whether the GM asks;
 * `rng` rolls a roll's dice, 0 to 1 (the secure source unless one is handed in). Returns { ok: true, data } or { ok: false,
 * error } in words for the person who asked; a roll also { rolled: { list, dice, rolls, total, option } }. `levelUp` (8p): asked by
 * LEVEL UP's FINISH, its new class and the picks its level opens earned by the level itself.
 */
const pickAction = (definition, data, action, { gm = false, rng = cryptoRng, levelUp = false, stopped = new Map() } = {}) => {
  const sheet = isPlainObject(data) ? data : {};
  if (!isPlainObject(action)) return fail('Nothing to do');

  if (action.kind === 'use') {
    const u = usesOf(definition, sheet).find((x) => x.feature.id === action.feature);
    if (!u) return fail('This character has no such feature with uses');
    const spent = Number(action.spent);
    if (!Number.isInteger(spent) || spent < 0 || spent > u.max) return fail(`Between none and all ${u.max} of its uses`);
    return { ok: true, data: { ...sheet, [USES_KEY]: { ...(isPlainObject(sheet[USES_KEY]) ? sheet[USES_KEY] : {}), [u.feature.id]: spent } } };
  }

  if (action.kind === 'useFeature') return featureUse(definition, sheet, action);

  if (action.kind === 'heal') return featureHeal(definition, sheet, action, rng);

  // Stress, sanity and the like (2026-12-23): − or + by a number or dice.
  if (action.kind === 'gauge') return changeGauge(definition, sheet, action, rng);

  // THIS TURN (2026-12-17): a pip ticked or taken back, by whoever plays the sheet.
  if (action.kind === 'turn') return turnSet(definition, sheet, action);
  // And a thing used in a fight ticks its kind, once a turn (2026-12-17).
  if (action.kind === 'turnUse') return turnUse(definition, sheet, action, { stopped });

  if (action.kind === 'pool') {
    const done = spentWith(castingPoolsOf(definition, sheet), storedOf(sheet), action);
    if (!done.ok) return fail(done.error);
    const next = { ...sheet, [POOLS_KEY]: done.stored };
    if (!Object.keys(done.stored).length) delete next[POOLS_KEY];
    return { ok: true, data: next };
  }

  if (action.kind === 'recovery') {
    const pool = poolsOf(definition, sheet).find((p) => p.id === action.pool);
    if (!pool) return fail('This character has no such recovery dice');
    const spent = Number(action.spent);
    if (!Number.isInteger(spent) || spent < 0 || spent > pool.total) return fail(`Between none and all ${pool.total} of them`);
    return { ok: true, data: { ...sheet, [RECOVERY_KEY]: { ...(isPlainObject(sheet[RECOVERY_KEY]) ? sheet[RECOVERY_KEY] : {}), [pool.id]: spent } } };
  }

  // LEARN and UNLEARN a spell through a feature that teaches them (9d4a, learning.js; loaded here, as it loads choices.js).
  if (action.kind === 'learn' || action.kind === 'unlearn') return require('./learning').learnAction(definition, sheet, action, { gm });

  const c = choicesOf(definition).find((x) => x.id === action.list);
  if (!c) return fail('Not one of this system\'s lists');
  const from = typeof action.from === 'string' ? action.from : null;

  if (action.kind === 'roll') {
    const many = c.many || c.id;
    const table = tableOf(c);
    if (!table) return fail(`The ${many} have no table to roll on`);
    if (pickedOf(c) === 'everyone') return fail(`Every character has the ${many}: nothing to pick`);
    const players = playersOf(c);
    if (!gm && players === 'hand') return fail(`The ${many} are picked by hand`);
    // The GM's reroll of a pick already held: as if it were cleared first.
    const base = gm && typeof action.again === 'string'
      ? withPicks(sheet, c.id, storedPicks(heldOf(definition, sheet), c).filter((p) => p.option !== action.again)) : sheet;
    const before = heldOf(definition, base);
    const room = noRoom(definition, before, c, from, base);
    if (room) return fail(room);
    const starting = !gm && !from ? startFull(definition, base, before, c) : null;
    if (starting) return fail(starting);
    const unearned = !gm && !from && !levelUp ? notEarned(definition, base, before, c) : null;
    if (unearned) return fail(unearned);
    if (!gm && rolledOf(base, c.id, from)) return fail(ROLLED_KEPT);
    const rolls = Array.from({ length: table.count }, () => Math.floor(rng() * table.sides) + 1);
    const total = rolls.reduce((a, b) => a + b, 0);
    const hit = rolledOn(c, total);
    const key = rolledKey(c.id, from);
    const landed = { list: c, dice: c.table.trim().toLowerCase(), sides: table.sides, rolls, total, option: hit };
    if (hit && before.some((p) => p.list === c && p.option === hit)) return { ok: true, data: withRolled(base, key, null), rolled: landed };
    if (!hit || (!gm && (!meets(definition, base, hit) || notOffered(before, c, from, hit)))) return { ok: true, data: withRolled(base, key, { option: hit ? hit.id : null, roll: total }), rolled: landed };
    const added = { option: hit.id, ...(c.levelled === true ? { level: 1 } : {}), ...(from ? { from } : {}), locked: true, roll: total };
    return { ok: true, data: withRolled(withPicks(base, c.id, [...storedPicks(before, c), added]), key, null), rolled: landed };
  }

  if (action.kind === 'clear' && typeof action.option !== 'string') {
    if (!gm) return fail('That is the GM\'s to do');
    if (!rolledOf(sheet, c.id, from)) return fail('Nothing rolled there to clear');
    return { ok: true, data: withRolled(sheet, rolledKey(c.id, from), null) };
  }

  const option = (Array.isArray(c.options) ? c.options : []).find((o) => isPlainObject(o) && o.id === action.option);
  if (!option) return fail(`Not one of the ${c.many || c.id}`);
  const name = option.label || option.id;
  const many = c.many || c.id;
  if (pickedOf(c) === 'everyone') return fail(`Every character has the ${many}: nothing to pick`);
  const held = heldOf(definition, sheet);
  const mine = held.filter((p) => p.list === c);
  const taken = mine.find((p) => p.option === option);

  if (action.kind === 'pick') {
    if (taken) return fail(`${name} is already picked`);
    const room = noRoom(definition, held, c, from, sheet);
    if (room) return fail(room);
    const starting = !gm && !from ? startFull(definition, sheet, held, c) : null;
    if (starting) return fail(starting);
    const unearned = !gm && !from && !levelUp ? notEarned(definition, sheet, held, c) : null;
    if (unearned) return fail(unearned);
    // Rolled only (7a5b2): a player takes what was rolled; the GM picks anything.
    const rolled = rolledOf(sheet, c.id, from);
    if (!gm && rolled && rolled.option !== option.id) return fail(ROLLED_KEPT);
    if (!gm && playersOf(c) === 'roll' && !rolled) return fail(`The ${many} are picked by roll: ROLL FOR IT`);
    const unoffered = gm ? null : notOffered(held, c, from, option);
    if (unoffered) return fail(unoffered);
    if (!gm && !meets(definition, sheet, option)) return fail(`${name} needs ${needsText(definition, option.requires)}`);
    // What was rolled and has come to be met, or the GM's say on a list a player could roll on: locked.
    const locks = rolled || (gm && playersOf(c) !== 'hand');
    const added = { option: option.id, ...(c.levelled === true ? { level: 1 } : {}), ...(from ? { from } : {}), ...(locks ? { locked: true } : {}), ...(rolled ? { roll: rolled.roll } : {}) };
    return { ok: true, data: withRolled(withPicks(sheet, c.id, [...storedPicks(held, c), added]), rolledKey(c.id, from), null) };
  }

  if (action.kind === 'drop') {
    if (!gm && !(creatingNow(definition, sheet) && playersOf(c) !== 'roll')) return fail('Only the GM takes a pick away');
    if (!taken) return fail(`${name} isn't picked`);
    if (!gm && taken.locked) return fail(ROLLED_KEPT);
    return { ok: true, data: withPicks(sheet, c.id, storedPicks(held, c).filter((p) => p.option !== option.id)) };
  }

  if (action.kind === 'clear') {
    if (!gm) return fail('That is the GM\'s to do');
    if (!taken) return fail(`${name} isn't picked`);
    if (!taken.locked) return fail('Nothing rolled there to clear');
    return { ok: true, data: withPicks(sheet, c.id, storedPicks(held, c).filter((p) => p.option !== option.id)) };
  }

  if (action.kind === 'level') {
    if (c.levelled !== true) return fail(`The ${c.many || c.id} have no levels`);
    if (!gm && advances(definition)) return fail('Levels go up with LEVEL UP');
    if (!taken) return fail(`${name} isn't picked`);
    const level = Number(action.level);
    if (!Number.isInteger(level) || level < 1 || level > LIMITS.level) return fail(`A level from 1 to ${LIMITS.level}`);
    return { ok: true, data: withPicks(sheet, c.id, storedPicks(held, c).map((p) => (p.option === option.id ? { ...p, level } : p))) };
  }

  return fail('Nothing to do');
};

/**
 * The dice-log line for ROLL FOR IT (7a5b2): "Wren rolled Background (2d6) [3 + 4 = 7] — SCRIBE", or
 * "— NOTHING ON THE TABLE" when the roll lands on no option.
 */
const rollLine = (who, rolled) => {
  const one = rolled.list.one || rolled.list.id;
  const landed = rolled.option ? String(rolled.option.label || rolled.option.id).toUpperCase() : 'NOTHING ON THE TABLE';
  return `${who} rolled ${one} (${rolled.dice}) [${rolled.rolls.join(' + ')} = ${rolled.total}] — ${landed}`;
};

module.exports = { pickAction, rollLine };
