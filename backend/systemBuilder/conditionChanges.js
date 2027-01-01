// What a condition does to rolls by picking one of their changes (2026-12-29; approved mockup docs/mockups/spells-attacks-rerolls.html,
// parts 9 and 10): POISONED turns DISADVANTAGE on for its bearer's attacks and checks, and whoever attacks somebody RESTRAINED has
// ADVANTAGE. Off until a GM says otherwise:
//
//   rolls: [{ id: 'attack', hits: true, changes: [...] }]    // the one roll ROLLED BY HIT: its changes are offered beside every HIT
//   conditions: { poisoned: {
//     turns_on: [{ change: 'disadvantage', rolls: ['attack', 'check'], from: 3 }],  // on its bearer's rolls; `from`, a number's step
//     on_them: [{ change: 'advantage', way: 'melee' }],                             // on attacks against them: a melee one's, a ranged one's, or any
//   } }
//
// A change turned on is only picked for them, said with why, and theirs to turn off: the roll is made with what is picked when it is
// rolled. Changes that keep the highest and the lowest cancel, as two picked by hand do (rollStyles.js makeRoll). Pure.

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);
const MOST = 10;
const HOW = ['melee', 'ranged'];

/** The roll whose changes are every HIT's, or null where HIT is rolled as it is. */
const hitRollOf = (definition) => list(definition && definition.rolls).find((r) => isPlainObject(r) && r.hits === true) || null;
/** A roll's change ids. */
const changesOf = (roll) => new Set(list(roll && roll.changes).filter(isPlainObject).map((c) => c.id));

/** Problems with a condition's `turns_on` and `on_them`, pushed onto `problems`. `rolls` the game's; `most` its number's THE MOST, or null with none. */
const checkConditionChanges = (c, where, problems, rolls, most) => {
  const byId = new Map(list(rolls).filter(isPlainObject).map((r) => [r.id, r]));
  const each = (key, words, keys, check) => {
    if (c[key] === undefined) return;
    const at = `${where}, ${words}`;
    if (!Array.isArray(c[key])) { problems.push({ where: at, message: 'Must be a list of changes' }); return; }
    if (c[key].length > MOST) problems.push({ where: at, message: `At most ${MOST}` });
    c[key].slice(0, MOST).forEach((t, i) => {
      const tw = `${at} ${i + 1}`;
      if (!isPlainObject(t)) { problems.push({ where: tw, message: 'Must say which change' }); return; }
      for (const k of Object.keys(t)) if (!keys.includes(k)) problems.push({ where: `${tw}, ${k}`, message: 'Not part of what it turns on' });
      if (t.from !== undefined && (!Number.isInteger(t.from) || t.from < 1 || t.from > (most ?? 0))) {
        problems.push({ where: `${tw}, from`, message: most === null ? 'Only a condition with a number starts at one' : 'A whole number from 1 to its most' });
      }
      check(t, tw);
    });
  };
  each('turns_on', 'turns on', ['change', 'rolls', 'from'], (t, tw) => {
    if (!Array.isArray(t.rolls) || !t.rolls.length) { problems.push({ where: `${tw}, rolls`, message: 'Pick at least one roll' }); return; }
    for (const id of t.rolls) {
      if (!byId.has(id)) problems.push({ where: `${tw}, rolls`, message: `No roll is called ${typeof id === 'string' ? id : 'that'}` });
      else if (!changesOf(byId.get(id)).has(t.change)) problems.push({ where: `${tw}, change`, message: `Not one of ${byId.get(id).label || id}'s changes` });
    }
  });
  const hits = hitRollOf({ rolls });
  each('on_them', 'on them', ['change', 'way', 'from'], (t, tw) => {
    if (!hits) problems.push({ where: tw, message: 'No roll is ROLLED BY HIT, so an attack has no changes' });
    else if (!changesOf(hits).has(t.change)) problems.push({ where: `${tw}, change`, message: `Not one of ${hits.label || hits.id}'s changes` });
    if (t.way !== undefined && !HOW.includes(t.way)) problems.push({ where: `${tw}, way`, message: 'melee, ranged, or nothing for any attack' });
  });
};

/** The two as the running game reads them, each whole: {} with neither. */
const conditionChangesOf = (c) => {
  const from = (t) => (Number.isInteger(t.from) ? { from: t.from } : {});
  const on = list(c.turns_on).filter((t) => isPlainObject(t) && typeof t.change === 'string' && Array.isArray(t.rolls))
    .map((t) => ({ change: t.change, rolls: t.rolls.filter((r) => typeof r === 'string'), ...from(t) })).filter((t) => t.rolls.length).slice(0, MOST);
  const them = list(c.on_them).filter((t) => isPlainObject(t) && typeof t.change === 'string')
    .map((t) => ({ change: t.change, ...(HOW.includes(t.way) ? { way: t.way } : {}), ...from(t) })).slice(0, MOST);
  return { ...(on.length ? { turns_on: on } : {}), ...(them.length ? { on_them: them } : {}) };
};

/** Whether a condition on somebody (whole, with its number as `value`) has come to a row's step. */
const reached = (c, t) => t.from === undefined || (c.value ?? 0) >= t.from;
/** Rows as [{ change, because }], one for each change, `because` the names of the conditions behind it, in capitals. */
const gathered = (rows) => {
  const by = new Map();
  for (const { change, name } of rows) by.set(change, [...new Set([...(by.get(change) || []), name.toUpperCase()])]);
  return [...by].map(([change, because]) => ({ change, because }));
};
/** The changes the conditions on somebody (`on`, tokens/conditions.js onTokenWhole) pick for their roll `rollId`. */
const turnedOn = (on, rollId) => gathered(on.flatMap((c) => list(c.turns_on).filter((t) => t.rolls.includes(rollId) && reached(c, t)).map((t) => ({ change: t.change, name: c.name }))));
/** The changes they pick for an attack against them, each with the `way` it is only for; `way` given, only that way's and any's. */
const onThem = (on, way = null) => (way
  ? gathered(on.flatMap((c) => list(c.on_them).filter((t) => reached(c, t) && (!t.way || t.way === way)).map((t) => ({ change: t.change, name: c.name }))))
  : on.flatMap((c) => list(c.on_them).filter((t) => reached(c, t)).map((t) => ({ change: t.change, because: [c.name.toUpperCase()], ...(t.way ? { way: t.way } : {}) }))));

/** For the browser: the conditions that pick anything, [{ id, name, start?, turns_on?, on_them? }], `start` what one with a number is put on at. */
const conditionChangesShown = (conditions) => conditions.filter((c) => c.turns_on || c.on_them)
  .map((c) => ({ id: c.id, name: c.name, ...(c.number ? { start: c.number.start } : {}), ...(c.turns_on ? { turns_on: c.turns_on } : {}), ...(c.on_them ? { on_them: c.on_them } : {}) }));

module.exports = { MOST, hitRollOf, checkConditionChanges, conditionChangesOf, turnedOn, onThem, conditionChangesShown };
