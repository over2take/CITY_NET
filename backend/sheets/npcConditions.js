// An NPC's sheet under the conditions on its token (2026-12-29; approved mockup docs/mockups/spells-attacks-rerolls.html, part 11): a
// condition APPLIED changes its numbers as it does a player's (conditionsOnSheet.js), by the same switch on the GAME tab. A player's are
// written on their sheet; an NPC's never are, as tokens placed from one sheet each have their own: they are worn as the sheet is read,
// shown, rolled or acted on for a token, and taken off before anything is written. With them go that token's own numbers, its hit points and
// what an attack must beat (tokenNumbers.js), for what reads them.

const { CONDITIONS_KEY, CONDITION_VALUES_KEY } = require('../systemBuilder/choices');
const { conditionsOf } = require('../systemBuilder/conditions');
const { CONDITIONS_SETTING, conditionsToKeep, valuesToKeep } = require('./conditionsOnSheet');
const { numbersIn, both } = require('./tokenNumbers');

const get = (db, sql, args = []) => new Promise((ok, no) => db.get(sql, args, (e, row) => (e ? no(e) : ok(row || null))));
const all = (db, sql, args = []) => new Promise((ok, no) => db.all(sql, args, (e, rows) => (e ? no(e) : ok(rows || []))));
// Loaded here: the sheet templates load the running systems, which load this module's neighbors.
const workOut = (system, data) => { require('./templates').applyDerived(system, data); return data; };

/** Nothing on: the sheet as it is, both ways. */
const NOTHING = { any: false, wear: (data) => data, bare: (data) => data };

/** Whether the table applies conditions' modifiers. */
const applies = async (db) => { const row = await get(db, 'SELECT value FROM global_settings WHERE key = ?', [CONDITIONS_SETTING]); return !(row && row.value === '0'); };

/**
 * What a token's conditions (`tokenConditions`, as the token keeps them) do to its NPC's sheet: `wear(data)` the sheet with them on, and
 * `bare(data)` one worn put back as it is kept. `any` whether there is anything to wear.
 */
const wornBy = (definition, system, tokenConditions) => {
  const ids = conditionsToKeep(tokenConditions, true);
  if (!definition || !conditionsOf(definition).some((c) => c.applied && ids.includes(c.id))) return NOTHING;
  const values = valuesToKeep(tokenConditions, true);
  return {
    any: true,
    wear: (data) => workOut(system, { ...data, [CONDITIONS_KEY]: ids, [CONDITION_VALUES_KEY]: values }),
    bare: (data) => { const next = { ...data }; delete next[CONDITIONS_KEY]; delete next[CONDITION_VALUES_KEY]; return workOut(system, next); },
  };
};

/**
 * The same of a `token` (its row: conditions, and hp_current, hp_max, hp_temp, melee_ac, ranged_ac; null for none), asking the table's switch, and
 * its numbers for what reads them, `how` as tokenNumbers.js takes it. Never rejects: as it is, when it can't be read.
 */
const wornOn = async (db, { runtime, system, token, how }) => {
  try {
    const worn = token ? wornBy(runtime.definitionOf(system), system, token.conditions) : NOTHING;
    return both(worn.any && await applies(db) ? worn : NOTHING, numbersIn(runtime, system, token, how));
  } catch (e) { console.error('[npc conditions]', e.message); return NOTHING; }
};

/** The same of an NPC's sheet: by the token it was opened from (`locationId`), or the only one it is on; none where that can't be told. */
const wornBySheet = async (db, { runtime, system, sheetId, locationId = null }) => {
  const tokens = await all(db, 'SELECT loc.id, loc.conditions, loc.hp_current, loc.hp_max, loc.hp_temp, loc.melee_ac, loc.ranged_ac FROM npc_sheet_links l JOIN locations loc ON loc.id = l.location_id WHERE l.sheet_id = ? ORDER BY loc.id', [sheetId]).catch(() => []);
  const token = tokens.find((t) => t.id === Number(locationId)) || (tokens.length === 1 ? tokens[0] : null);
  return wornOn(db, { runtime, system, token });
};

module.exports = { applies, wornBy, wornOn, wornBySheet, NOTHING };
