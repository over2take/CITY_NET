// TRY IT's sheet actions (8t1a; approved mockup docs/mockups/try-it-catch-up.html, 2026-12-02): what a player or the GM
// does on SHEET.EXE (picks, LEVEL UP, wearing and attuning, FIRE and RELOAD, spending XP, IMPROVE BY USE's marks), done
// to a made-up character on a draft by the very actions the sockets run (sockets/choices.js), so TRY IT's sheet plays
// as the table's does. Pure: nothing is read or written. The sheet comes in and goes back worked out as a save works it
// out (runtime.js metaOf), on the draft as the game would hold it, its improvements as features (8L1). A roll comes back
// as the dice tray hears one (diceRollBroadcast), for TRY IT's own tray.

const crypto = require('crypto');
const { metaOf } = require('./runtime');
const { withImprovements } = require('./improvements');
const { pickAction, rollLine } = require('./picking');
const { levelAction, healthRollLine } = require('./levelUp');
const { itemAction } = require('./items');
const { spendAction } = require('./spendXp');
const { improveAction } = require('./improveByUse');
const { spendCount, reloadCount } = require('./gearCounts');
const { valueOn } = require('./choices');
const { maySpend } = require('./recovery');
const { withThrow, boardOf } = require('../utils/diceThrow');

const cryptoRng = () => crypto.randomInt(0, 2 ** 32) / 2 ** 32;
const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
/** The color of a roll in TRY IT's tray: the log's own, as a character with no token rolls in. */
const TRY_COLOR = '#00ff00';
/** What TRY IT's sheet may ask, each by the socket it stands in for. */
const ACTS = ['choices', 'level', 'item', 'count', 'spend', 'improve'];
/** The socket's own words, while the GM hasn't opened spending recovery dice. */
const CLOSED = 'The GM hasn\'t opened spending recovery dice';

/** A roll on the sheet as the tray hears it: its line in the game's words, thrown. */
const heard = (who, rolled, lineOf, board) => {
  const line = lineOf(who, rolled);
  // Dice of one size, or a reroll's of several (7d5c), as sockets/choices.js announceRoll sends them.
  const results = rolled.results || { [rolled.sides]: rolled.rolls };
  return withThrow({
    userName: who, account: 'try-it', results, modifiers: [], color: TRY_COLOR, total: rolled.total, historyString: line, board: boardOf(board),
  });
};

/**
 * One action on a made-up character's sheet. `sheet` is its values; `action` is what its socket would get, with `act`
 * naming which ('choices', 'level', 'item', 'count', 'spend', 'improve'); `gm` says whether it is asked AS THE GM;
 * `recoveryOpen` whether the GM has opened spending recovery dice. Answers { ok: true, sheet, rolls } (a count also
 * { now, most }), { ok: false, ask } when a RELOAD has several lines to fill from, or { ok: false, error } in the words
 * the table would say.
 */
const trySheet = (draft, { sheet, action, gm = false, recoveryOpen = true } = {}, { rng = cryptoRng, now = Date.now() } = {}) => {
  if (!isPlainObject(action) || !ACTS.includes(action.act)) return { ok: false, error: 'Not something the sheet does' };
  const definition = withImprovements(draft);
  const { recompute } = metaOf(definition);
  const data = { ...(isPlainObject(sheet) ? sheet : {}) };
  recompute(data);
  const who = (typeof data.name === 'string' && data.name.trim()) || 'Sample';
  const rolls = [];
  let done;
  if (action.act === 'choices') {
    if (action.kind === 'recovery' && !maySpend(definition, { gm, open: recoveryOpen })) return { ok: false, error: CLOSED };
    done = pickAction(definition, data, action, { gm, rng });
    if (done.ok && done.rolled) rolls.push(heard(who, done.rolled, rollLine, String(done.rolled.list.one || done.rolled.list.id).toUpperCase()));
  } else if (action.act === 'level') {
    done = levelAction(definition, data, action, { gm, rng });
    if (done.ok && done.rolled) rolls.push(heard(who, done.rolled, healthRollLine, 'HEALTH'));
  } else if (action.act === 'item') {
    done = itemAction(definition, data, action, { gm, readValue: (text) => valueOn(definition, data, text) });
  } else if (action.act === 'count') {
    const from = Number.isInteger(action.from) ? action.from : undefined;
    if (action.kind === 'spend') done = spendCount(definition, data, action.line, action.column);
    else if (action.kind === 'reload') done = reloadCount(definition, data, action.line, action.column, from);
    else return { ok: false, error: 'Not something the sheet does' };
    if (done.ask) return { ok: false, ask: done.ask };
  } else if (action.act === 'spend') {
    done = spendAction(definition, data, action, { gm, now });
  } else {
    done = improveAction(definition, data, action);
  }
  if (!done.ok) return { ok: false, error: done.error };
  recompute(done.data);
  return {
    ok: true, sheet: done.data, rolls,
    ...(action.act === 'count' ? { now: done.now, most: done.most } : {}),
  };
};

module.exports = { trySheet, ACTS, TRY_COLOR };
