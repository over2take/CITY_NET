// TRY IT's rests (4f6a; approved mockup docs/mockups/builder-rests.html, 2026-10-09): one of a
// draft's rests on a made-up character, through the same rules the game runs (resting.js), so a GM
// can see what a rest does before publishing. The RESTS page's ON THE SAMPLE box previews it on the
// sample character (dice not rolled); TRY IT's CALL A REST rolls it, as the GAME tab would. Pure:
// nothing is read or written, and the draft needn't be published.

const crypto = require('crypto');
const { compileSystem } = require('./derived');
const { rankedOf } = require('./ranks');
const { restOn, restLine, gaugeLines } = require('./resting');
const { gaugesOnto, crossed, pointsDone, startedOver } = require('./gauges');
const { restsOf } = require('./rests');
const { conditionsOf } = require('./conditions');

const cryptoRng = () => crypto.randomInt(0, 2 ** 32) / 2 ** 32;
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * The draft's formulas worked out on a sheet, as a published system's are on every save. A draft
 * whose formulas don't compile yet leaves the sheet as typed: TRY IT still runs.
 */
const workedOut = (definition, sheet) => {
  const data = { ...sheet };
  const compiled = compileSystem({ lookups: definition.lookups, derived: definition.derived ?? [], ranked: rankedOf(definition) });
  if (compiled.ok) {
    compiled.system.apply(data);
    // Stress, sanity and the like, then the formulas that read one, as a save works them out (runtime.js).
    if ((gaugesOnto(definition, data) || { moved: [] }).moved.length) compiled.system.apply(data);
  }
  return data;
};

/**
 * One rest tried. `sheet` is the made-up character's values, `token` its pretend token
 * ({ current, max, temp }; none for a character without one), `conditions` the ones on it
 * ([{ id, left? }]). With `roll` the dice are rolled (`rng`, the operating system's random source by
 * default); without, they wait, as the GAME tab's preview shows them.
 *
 * Answers { ok: true, rest, sheet, token, conditions, changes, gone, rolls, line } with the character
 * as it stands after the rest (formulas worked out again) and the dice-log line the game would write,
 * or { ok: false, error }.
 */
const tryRest = (definition, { rest: restId, sheet, token, conditions, roll = false } = {}, rng = cryptoRng) => {
  const rest = restsOf(definition).find((r) => r.id === restId);
  if (!rest) return { ok: false, error: 'Not one of this system\'s rests' };
  const before = workedOut(definition, isPlainObject(sheet) ? sheet : {});
  const t = isPlainObject(token) ? { current: num(token.current), max: num(token.max), temp: Math.max(0, num(token.temp)) } : null;
  const result = restOn({
    definition, restId, sheet: before, token: t, conditions: Array.isArray(conditions) ? conditions : [], rng: roll ? rng : null,
  });
  if (!result.ok) return result;
  const names = new Map(conditionsOf(definition).map((c) => [c.id, c.name]));
  const after = workedOut(definition, { ...before, ...result.sheetPatch });
  const hits = roll ? crossed(definition, before, after) : [];
  const points = pointsDone(definition, { who: 'Sample', had: result.conditions, offered: conditionsOf(definition), hits, after });
  return {
    ok: true,
    rest: { id: rest.id, name: rest.name },
    sheet: points.over.length ? workedOut(definition, startedOver(after, points.over)) : after,
    token: result.token,
    conditions: points.list,
    changes: result.changes,
    gone: result.gone.map((id) => names.get(id) || id),
    rolls: result.rolls,
    line: restLine(definition, rest.name, 'Sample', result),
    // Stress, sanity and the like: what only their player and the GM are told.
    own: roll ? [...gaugeLines(rest.name, 'Sample', result), ...points.lines] : [],
  };
};

module.exports = { tryRest };
