// TRY IT's turns (8t4a; approved mockup docs/mockups/try-it-catch-up.html, 2026-12-02): BEGIN, NEXT TURN and END OF ROUND
// on TRY IT's made-up character, run as the initiative tracker runs a fight's on a token (tokens/turnEffects.js): each
// condition's EACH TURN rolled by the table's own rules, one that ends AT THE END OF ITS NEXT TURN taken off, a number
// LOWERED AT THE END OF THE BEARER'S TURN lowered, and at a new round those ending after rounds counting one down
// (tokens/conditions.js tickRound), between END OF ROUND and START OF ROUND as the tracker counts them.
//
// The character is the only one in TRY IT's fight: NEXT TURN is the end of its turn and the start of its next (the others'
// turns between unseen), END OF ROUND the end of its turn, the round, and the start of the next. BEGIN is the tracker's own:
// START OF ROUND, then its START OF TURN. A roll the table asks of the player (ROLLED BY THE PLAYER) is rolled at once here,
// by them, or by the GM AS THE GM, as answering the ask would roll it. Down under the draft's dying rule (8t4b, tryDying.js):
// an EACH TURN's HP change noticed as the table notices it, hurt where it was damage, and at the start of its turn a turn of
// theirs gone by, a death save coming due. Pure but for the dice.

const { effectsAt, effectName, nextTurnStep, numberTurnStep, rollEffect } = require('../tokens/turnEffects');
const { parseTokenConditions, tickRound } = require('../tokens/conditions');
const { conditionsOf } = require('./conditions');
const { namesOf, effectiveData } = require('./choices');
const { healthOfDraft } = require('./tryHealth');
const { healthNoticed, turnGoesBy } = require('./tryDying');
const { stateOf } = require('./dying');

/** What each of TRY IT's turn buttons fires, in order. */
const MOMENTS = {
  begin: ['round_start', 'turn_start'],
  next: ['turn_end', 'turn_start'],
  round: ['turn_end', 'round_end', 'round_start', 'turn_start'],
};
/** The most conditions read off a made-up character, as the table keeps on a token. */
const MOST_CONDITIONS = 60;

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** TRY IT's conditions as a token keeps them ({ id, left?, started?, value? }), each one of the draft's, once. */
const tokenListOf = (definition, list) => {
  const offered = new Set(conditionsOf(definition).map((c) => c.id));
  const seen = new Set();
  return parseTokenConditions(Array.isArray(list) ? list.slice(0, MOST_CONDITIONS) : []).filter((c) => {
    if (!offered.has(c.id) || seen.has(c.id)) return false;
    seen.add(c.id);
    return true;
  });
};

/**
 * One of TRY IT's turn buttons (`moment`: 'begin', 'next' or 'round') on the character: `data` its sheet as worked out (its
 * conditions on it), `list` its conditions as a token keeps them, `token` its pretend token ({ current, max, temp }), `who`
 * its name as the log says it, `effects` whether EACH TURN rolls (the table's CONDITION TURN EFFECTS), `gm` AS THE GM, `dying`
 * its state down as TRY IT keeps it (8t4b).
 * Answers { ok: true, token, list, dying, rolled: [{ line, value, dice, board }], lines } (the rolls for the tray, the rest for
 * the log), or { ok: false, error }.
 */
const turnOn = (definition, data, { list, token, moment, who, effects = true, gm = false, dying = null, rng }) => {
  const whens = MOMENTS[moment];
  if (!whens) return { ok: false, error: 'Not a turn' };
  const offered = conditionsOf(definition);
  const labels = namesOf(definition);
  const names = { known: (n) => labels.has(n), refused: (n) => `@${n} isn't one of this system's names` };
  const values = effectiveData(definition, data);
  // The token's HP changes where the game has one pool of it, as the table's EACH TURN does; elsewhere HEALTH changes it.
  const t = { current: num(token && token.current), max: num(token && token.max), temp: Math.max(0, num(token && token.temp)) };
  let pool = healthOfDraft(definition).model === 'pool' ? t : null;
  let on = tokenListOf(definition, list);
  let st = stateOf(dying);
  const rolled = [];
  const lines = [];
  const nameOf = (id) => String((offered.find((c) => c.id === id) || { name: id }).name).toUpperCase();
  for (const when of whens) {
    // A new round: the rounds left count down first, as the tracker counts them between END OF ROUND and START OF ROUND.
    if (when === 'round_start' && moment === 'round') {
      const ticked = tickRound(on);
      on = ticked.list;
      for (const id of ticked.ended) lines.push(`${who} · ${nameOf(id)}: ENDED, its rounds ran out`);
    }
    if (effects) {
      let hpChanged = false;
      let hurt = false;
      for (const { condition, effect } of effectsAt(when, on, offered)) {
        if (!on.some((c) => c.id === condition.id)) continue;
        const by = effect.rolled_by === 'player' ? (gm ? 'the GM' : who) : 'the table';
        const made = rollEffect({ condition, effect, values, names, pool, who, rng, by });
        // Where the table says nothing (a roll it can't read), TRY IT says why.
        if (made.error) { lines.push(`${who} · ${effectName(condition, effect)}: NOT ROLLED, ${made.error}`); continue; }
        if (made.hp) { pool = made.hp; hpChanged = true; if (effect.does === 'damage' && made.value > 0) hurt = true; }
        if (made.ends) on = on.filter((c) => c.id !== condition.id);
        rolled.push({ line: made.line, value: made.value, dice: made.dice, board: condition.name.toUpperCase() });
      }
      // Down, hurt while down or back up, once for the moment, as the table settles a token's turn.
      if (hpChanged) {
        const out = healthNoticed(definition, st, { token: pool, hurt, on });
        st = out.st;
        if (out.said) lines.push(`${who} · ${out.said}`);
      }
    }
    const step = nextTurnStep(when, on, offered);
    on = step.list;
    for (const id of step.ended) lines.push(`${who} · ${nameOf(id)}: ENDED (the end of its next turn)`);
    const lowered = numberTurnStep(when, on, offered);
    on = lowered.list;
    for (const m of lowered.moved) {
      lines.push(`${who} · ${m.name.toUpperCase()}: ${m.to ? `${m.from} → ${m.to}` : 'ENDED, its number reached 0'} (the end of its turn)`);
    }
    // Its turn begun while down: after its effects, as the tracker runs the dying's turns (dyingTable.js dyingTurns).
    if (when === 'turn_start' && st) {
      const turned = turnGoesBy(definition, st, { who, byTracker: true });
      if (turned.ok) {
        st = turned.st;
        if (turned.line) lines.push(turned.line);
      }
    }
  }
  return { ok: true, token: pool || t, list: on, dying: st, rolled, lines };
};

module.exports = { turnOn, tokenListOf, MOMENTS };
