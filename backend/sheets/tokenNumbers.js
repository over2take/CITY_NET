// The numbers a sheet reads that live on its token (2026-12-29; approved mockup docs/mockups/rolls-that-change-things.html, part 1): hit
// points, their maximum and what an attack must beat. They are never kept on the sheet, so a formula that reads one (a penalty while under
// half) was worked out right where the sheet is shown, with the token's laid over it, and as if at 0 wherever the stored sheet was read:
// every roll. So they are worn for a roll as an NPC's conditions are (npcConditions.js): put on, everything that reads them worked out, and
// taken off before anything is written.
//
// Only a game built here, and only where something reads one, in its rules or in what is typed on this sheet's gear; else the sheet is as it
// is. With no token, or one that can't be told, nobody is hurt: at their maximum, where the sheet can tell it.

const templates = require('./templates');

const HEALTH = ['token_hp', 'token_hp_max'];
/** Where a sheet worn keeps what it held itself in those fields, mostly nothing: { field: value }. */
const OWN_KEY = '_own_numbers';
const NOTHING = { any: false, wear: (data) => data, bare: (data) => data };

/** The whole of a definition as text, once each. */
const texts = new WeakMap();
const textOf = (definition) => {
  if (!texts.has(definition)) texts.set(definition, JSON.stringify(definition));
  return texts.get(definition);
};
const names = (text, ids) => ids.some((id) => new RegExp(`@${id}(?![a-z0-9_])`).test(text));

/** A game's fields that read the token, `only` some of what they may read: { field: source }. */
const fieldsRead = (linked, only) => Object.fromEntries(Object.entries(linked || {}).filter(([, s]) => (only ? only.includes(s) : templates.TOKEN_SOURCES.has(s))));

/** Whether anything in the game's rules reads the token's hit points. */
const readsHealth = (definition, linked) => !!definition && names(textOf(definition), Object.keys(fieldsRead(linked, HEALTH)));

/** The most a character with no token has, worked out on their sheet, or as typed there; null where neither tells. */
const mostOf = (definition, fields, data) => {
  // Loaded here, as they read the running games.
  const base = require('../systemBuilder/healthLevels').healthBase(definition, data);
  const { bonusOf, adjustOf } = require('../systemBuilder/tokenMax');
  const [field] = Object.entries(fields).find(([, s]) => s === 'token_hp_max') || [];
  const most = base === null ? Number(data[field] || NaN) : base + bonusOf(definition, data) + adjustOf(data);
  return Number.isFinite(most) ? most : null;
};

/** A sheet worn with what it held itself in those fields again, everything worked out left as it is. */
const without = (data) => {
  if (!data || !data[OWN_KEY]) return data;
  const { [OWN_KEY]: own, ...next } = data;
  for (const id of own.fields) if (id in own.had) next[id] = own.had[id]; else delete next[id];
  return next;
};

/**
 * What a token (`token` its row: hp_current, hp_max, hp_temp, melee_ac, ranged_ac; null for none) puts on its sheet: `wear(data)` the sheet
 * with its numbers on, all that reads them worked out by `workOut`, and `bare(data)` one worn as it is kept. `also` is text read beside the
 * rules and the gear, `only` some of the sources (HEALTH).
 */
const numbersOn = ({ definition, linked, token, workOut, also = '', only = null }) => {
  const fields = fieldsRead(linked, token ? only : HEALTH);
  const ids = Object.keys(fields);
  if (!definition || !ids.length) return NOTHING;
  const reads = (data) => names(`${textOf(definition)} ${JSON.stringify(data.inventory ?? '')} ${also}`, ids);
  return {
    any: true,
    wear: (data) => {
      if (!reads(data)) return data;
      const kept = [...ids, templates.HP_TEMP_KEY];
      const next = { ...data, [OWN_KEY]: { fields: kept, had: Object.fromEntries(kept.filter((id) => id in data).map((id) => [id, data[id]])) } };
      const most = token ? null : mostOf(definition, fields, data);
      templates.fillTokenFields(fields, token || { hp_current: most, hp_max: most }, next);
      workOut(next);
      return next;
    },
    bare: (data) => {
      if (!data || !data[OWN_KEY]) return data;
      const next = without(data);
      workOut(next);
      return next;
    },
  };
};

/** The same in a running game. `runtime` the running systems (systemBuilder/runtime.js). */
const numbersIn = (runtime, system, token, how = {}) => numbersOn({
  definition: runtime.definitionOf(system), linked: templates.getLinkedFields(system), token, workOut: (data) => templates.applyDerived(system, data), ...how,
});

/** Two worn together, `under` first. */
const both = (under, over) => (under.any && over.any ? { any: true, wear: (data) => over.wear(under.wear(data)), bare: (data) => under.bare(over.bare(data)) } : under.any ? under : over);

/** A sheet as it is shown, its token's numbers in their fields (empty with no token) and all that reads them worked out. */
const shownWith = (runtime, system, data, token) => {
  const worn = without(numbersIn(runtime, system, token || null).wear(data));
  return templates.fillTokenFields(templates.getLinkedFields(system), token || null, worn === data ? { ...data } : worn);
};

/** The builder's sample character, unhurt, as TRY IT's starts (frontend sheets/tryIt.ts startingToken): the health its samples don't say themselves. */
const unhurt = (definition, sample) => {
  const health = definition && definition.core && definition.core.health;
  const n = health && health.model === 'wounds' && Number.isInteger(health.count) && health.count > 0 ? health.count : 10;
  const fields = require('../systemBuilder/core').healthLayout(health || undefined).sections.flatMap((s) => s.fields);
  return { ...Object.fromEntries(fields.filter((f) => HEALTH.includes(f.source)).map((f) => [f.id, n])), ...sample };
};

module.exports = { HEALTH, NOTHING, unhurt, readsHealth, numbersOn, numbersIn, both, without, shownWith };
