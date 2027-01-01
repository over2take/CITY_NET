// TRY IT's dying (8t4b; approved mockup docs/mockups/try-it-catch-up.html, 2026-12-02: "death saves", "death saves while
// down", "IT HITS BACK until the character is down, then NEXT TURN for the death saves"): the made-up character going down
// when its health runs out, under the draft's dying rule (dying.js), as the table's tokens/dyingTable.js runs a player's
// token: hurt while down, back up when healed, a death save rolled, a turn going by. TRY IT keeps the state, as the token
// keeps `dying`; nothing is read or written here. A player's character always goes down (WHO GOES DOWN).
//
// Pure but for the dice.

const { dyingRuleOf, afterHealth, aTurn, deathSave, stateOf } = require('./dying');
const { outNow } = require('./health');
const { healthOfDraft } = require('./tryHealth');
const { effectiveData } = require('./choices');

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const tokenOf = (token) => ({ current: num(token && token.current), max: num(token && token.max), temp: Math.max(0, num(token && token.temp)) });
const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * The character's health just changed (`hurt` where it was damage): what the draft's dying rule makes of it, as the table's
 * noticeHealth does. `st` the state before (dying.js stateOf's, or null), `token` the pretend token after, `sheet` what health
 * wrote on the sheet (a typed model's marks), `on` the conditions on it ([{ id }]). Answers { st, said }: the state after and
 * the words, said null where nothing is to be said; the state unchanged, said null, where the draft has no dying rule.
 */
const healthNoticed = (definition, st, { token, sheet, hurt = false, on = [] }) => {
  const rule = dyingRuleOf(definition);
  if (!rule) return { st: null, said: null };
  const isOut = outNow(healthOfDraft(definition), tokenOf(token), isPlainObject(sheet) ? sheet : {});
  // STABILIZE's condition on, where it kills them down again (8c4a).
  const deadAtOnce = !!rule.stabilize && rule.stabilize.again && on.some((c) => c && c.id === rule.stabilize.gets);
  return afterHealth(rule, st, { wasOut: !!st, isOut, hurt, deadAtOnce });
};

/** The words for a turn of theirs while down, as the table says them (dyingTable.js turnLine). */
const turnLine = (rule, who, said) => (said === 'DEATH SAVE' ? `${who} IS ${rule.word}: DEATH SAVE` : `${who} · ${rule.word} · ${said}`);

/**
 * A turn of theirs begins while down: the tracker's (`byTracker`, TURNS' turn start), or the GM's A TURN GOES BY out of a fight
 * (`inFight`, refused in one, as the table refuses it). A save comes due only on a fight's turn. Answers { ok: true, st, line } (line null
 * where nothing is said) or { ok: false, error }.
 */
const turnGoesBy = (definition, st, { who, inFight = false, byTracker = false }) => {
  const rule = dyingRuleOf(definition);
  if (!rule) return { ok: false, error: 'This game has no dying rule for them' };
  if (!st) return { ok: false, error: 'Not down' };
  if (inFight) return { ok: false, error: 'In a fight the tracker counts their turns' };
  const turned = aTurn(rule, st);
  const next = byTracker || !turned.st ? turned.st : { ...turned.st, due: st.due };
  return { ok: true, st: next, line: turned.said ? turnLine(rule, who, turned.said) : null };
};

/**
 * TRY IT's dying, one ask of the DYING box (`kind`): 'health', a change to its health just made ({ token, sheet, hurt });
 * 'save', DEATH SAVE, rolled with the character's own numbers (`data`), waiting for its turn in TRY IT's fight unless AS THE
 * GM; 'turn', the GM's A TURN GOES BY. `dying` is the state as TRY IT keeps it. Answers { ok: true, dying, line?, roll?, heal? }
 * (`roll` the save as the tray hears it: { line, value, dice }; `heal` 1 where a natural brings them back) or { ok: false, error }.
 */
const dyingOn = (definition, data, { kind, dying, token, sheet, hurt, inFight = false, gm = false, on = [], who, rng }) => {
  const st = stateOf(dying);
  if (kind === 'health') {
    const out = healthNoticed(definition, st, { token, sheet, hurt: hurt === true, on });
    return { ok: true, dying: out.st, line: out.said ? `${who} · ${out.said}` : null };
  }
  if (kind === 'turn') {
    const out = turnGoesBy(definition, st, { who, inFight });
    return out.ok ? { ok: true, dying: out.st, line: out.line } : out;
  }
  if (kind === 'save') {
    const rule = dyingRuleOf(definition);
    const made = deathSave(rule, st, { definition, values: effectiveData(definition, data), rng, inFight, byGm: gm });
    if (!made.ok) return made;
    return { ok: true, dying: made.st, heal: made.heal, roll: { line: `${gm ? 'GM' : who}: ${who} · ${made.words}`, value: made.total, dice: made.dice } };
  }
  return { ok: false, error: 'Not something the DYING box does' };
};

module.exports = { dyingOn, healthNoticed, turnGoesBy };
