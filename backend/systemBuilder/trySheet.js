// TRY IT's sheet actions (8t1a; approved mockup docs/mockups/try-it-catch-up.html, 2026-12-02): what a player or the GM
// does on SHEET.EXE (picks, LEVEL UP, wearing and attuning, FIRE and RELOAD, spending XP, IMPROVE BY USE's marks; and, 8t1b,
// ROLL with its changes and luck under the character's conditions, and a gear line's DAMAGE or DICE), done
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
const { valueOn, poolsOf } = require('./choices');
const { maySpend } = require('./recovery');
const { withThrow, boardOf } = require('../utils/diceThrow');
const { fieldRoll, fieldHeard, gearHeard, luckSpent, costsPaid } = require('./sheetRoll');
const { gearSaidWith, rollGear, lineCritical, linePlays } = require('./gearRolls');
const { hitKept, hitSays, wonBy } = require('./skillHit');
const { criticalFor, criticalOn, judgeHit, struckBy } = require('./criticals');
const { healLine, keptToSend } = require('./featureHealing');
const { useLine } = require('./featureCost');
const { givenRoll, saidWith } = require('./givenRoll');
const { keeping, replaying, keptRoll, offersShown, takeOffer, extraHeard } = require('./rollOffers');
const { castAction, castLine, castLineGm } = require('./casting');
const { POOLS_KEY } = require('./castingPools');
const { markedByRoll } = require('./improveByUse');
const { conditionsOf } = require('./conditions');
const { onTokenWhole, parseTokenConditions, withPutOn } = require('../tokens/conditions');
const { crossed, pointsDone, startedOver, overLine, changeLine } = require('./gauges');
const { itemsOf } = require('./items');
const { typesOf, ownTypes, linesOf } = require('./itemTypes');
const { placeUploaded, addToInventory } = require('../shops/placement');
const { validate: awardProblem, applyAward } = require('../sheets/awardXp');
const { XP_KEY } = require('./levels');
const { CONDITIONS_KEY, CONDITION_VALUES_KEY, resistancesOf } = require('./choices');
const { handProblem, handIn, HAND_KEY } = require('./resistances');
const { takenWords } = require('./damageTaken');
const { workedThrough, againOf, underApply, hitBack, TRY_WAITING } = require('./tryHits');
const { spentOn, armorShown } = require('./armorTakes');
const { turnOn } = require('./tryTurn');
const { dyingOn } = require('./tryDying');
const { isToHit } = require('../tokens/attackAs');
const { HEALTH, numbersOn, without } = require('../sheets/tokenNumbers');
const { moveAfter, movesAnything } = require('./afterRoll');

const cryptoRng = () => crypto.randomInt(0, 2 ** 32) / 2 ** 32;
const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
/** The color of a roll in TRY IT's tray: the log's own, as a character with no token rolls in. */
const TRY_COLOR = '#00ff00';
/** Whose roll it is to the tray's grouping: nobody's at the table. */
const TRY_ACCOUNT = 'try-it';
/** What TRY IT's sheet may ask, each by the socket it stands in for. */
const ACTS = ['choices', 'level', 'item', 'count', 'spend', 'improve', 'roll', 'gear', 'typed', 'give', 'xp', 'resistances', 'taken', 'turn', 'dying', 'strike', 'hitBack', 'cast', 'refill', 'offer'];
/** TRY IT's words for an item the draft doesn't have. */
const NO_SUCH_ITEM = 'Not one of this draft\'s items';
/** The most conditions read off a made-up character. */
const MOST_CONDITIONS = 60;
/** The socket's own words, while the GM hasn't opened spending recovery dice. */
const CLOSED = 'The GM hasn\'t opened spending recovery dice';

/** A roll on the sheet as the tray hears it: its line in the game's words, thrown. */
const heard = (who, rolled, lineOf, board) => {
  const line = lineOf(who, rolled);
  // Dice of one size, or a reroll's of several (7d5c), as sockets/choices.js announceRoll sends them.
  const results = rolled.results || { [rolled.sides]: rolled.rolls };
  return withThrow({
    userName: who, account: TRY_ACCOUNT, results, modifiers: [], color: TRY_COLOR, total: rolled.total, historyString: line, board: boardOf(board),
  });
};

/**
 * What a HEALING rolled heals with (2026-12-16; approved mockup docs/mockups/try-it-magic.html), for its line's HEAL in TRY IT's
 * tray: { what, total, how }, as the table keeps one (tokens/healing.js); nothing where it heals nobody. `putsOn` and `puts` (2026-12-28), the
 * condition it puts on who it goes to, its name and id; `self`, one that goes to the character at once.
 */
const healing = (definition, made) => {
  const kept = keptToSend(made, isPlainObject(definition.core) ? definition.core.health : null);
  if (!kept) return {};
  const { puts_on: puts, ...heal } = kept;
  return { heal: { ...heal, ...(puts ? { putsOn: puts.name, puts: puts.id } : {}), ...(made.heals === 'self' ? { self: true } : {}) } };
};

/**
 * One of the draft's items onto the sheet's gear (8t2a), as a shop or GIVE.EXE lands it at the table (shops/placement.js): a
 * line of its type with its own values in the type's columns, or a plain line where it has no type of the game's. But in hand, not
 * stowed (2026-12-16): here to be tried, so on ACTIONS and rolled without the sheet asking to EQUIP it.
 */
const givenTo = (definition, sheet, item) => {
  const type = ownTypes(definition) ? typesOf(definition).find((t) => t.id === item.type) : null;
  const entry = { name: item.label || item.id, fields: isPlainObject(item.values) ? item.values : {} };
  const placed = { ...sheet, ...(type ? placeUploaded(null, `type:${type.id}`, entry, sheet, type.columns.map((c) => c.id)).patch : addToInventory(sheet, entry.name, '')) };
  return { ...placed, inventory: JSON.stringify(linesOf(placed).map((l) => (l.name === entry.name && l.carry === 'stowed' ? { ...l, carry: 'readied' } : l))) };
};

/** The character's conditions as the game runs them, from TRY IT's [{ id, value? }]: the draft's own, whole, each with its number. */
const conditionsOn = (definition, list) => onTokenWhole(conditionsOf(definition),
  (Array.isArray(list) ? list.slice(0, MOST_CONDITIONS) : []).filter(isPlainObject));

/**
 * The character's conditions onto its sheet (8t3a), as the table writes a token's (sheets/conditionsOnSheet.js): their ids,
 * sorted, and each number, so what an APPLIED condition does to the sheet is worked out with the rest.
 */
const withConditionsOn = (sheet, on) => ({
  ...sheet,
  [CONDITIONS_KEY]: [...new Set(on.map((c) => c.id))].sort(),
  [CONDITION_VALUES_KEY]: Object.fromEntries(on.filter((c) => Number.isInteger(c.value)).map((c) => [c.id, c.value]).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))),
});

/** What a change to the sheet does at the points of its stress or sanity: gauges.js pointsDone's, or null where it crossed none. */
const pointsTried = (definition, { who, before, after, by, conditions }) => {
  const was = isPlainObject(before) ? before : {};
  const hits = [...(by ? crossed(definition, was, after, 'changes') : []), ...crossed(definition, was, after)];
  if (!hits.length) return null;
  return pointsDone(definition, { who, had: parseTokenConditions(Array.isArray(conditions) ? conditions : []), offered: conditionsOf(definition), hits, after });
};

/**
 * A to-hit made while ATTACK IT aims (`action.against`, the NPC's defense; `against_on`, the conditions it was given), `way` how its line
 * attacks: { verdict } as the table judges it (criticals.js); else nothing.
 */
const judged = (action, rule, total, die, on) => (Number.isFinite(action.against) ? { verdict: judgeHit(rule, { total, against: action.against, ...die, on }) } : {});
/** A gear line's HIT made while it aims, judged as the table's (sockets/index.js settleAttack), and what it won by, for the DAMAGE after it to read. */
const judgedHit = (action, rule, made, on) => {
  const { die, says, won } = hitSays(made);
  const at = Number.isFinite(action.against) ? action.against : null;
  const { verdict } = judged(action, rule, made.value, { ...die, says, won, ...(won === null ? {} : { by: wonBy(made, at) }) }, on);
  // One to stay under is against its own number, not the NPC's DEFENSE: said so.
  return { ...(verdict ? { verdict: { ...verdict, ...(won === null ? {} : { own: true }) } } : {}), won: hitKept(made, verdict ? { hit: verdict.hit, against: at } : {}) };
};
/** The first die of a field's roll that counts: { face, sides }, nothing where it threw none. */
const firstKept = (result) => {
  const g = result.groups[0];
  const f = g && g.faces.find((x) => x.kept !== false);
  return f ? { face: f.value, sides: g.sides } : {};
};

/**
 * One action on a made-up character's sheet. `sheet` is its values; `action` is what its socket would get, with `act`
 * naming which ('choices', 'level', 'item', 'count', 'spend', 'improve'; 'roll' { fieldId, rollId?, changes?, luck?, given? }, `given` the feature giving it, and
 * 'gear' { line, column }; 'typed', the sheet as typed only worked out, and 'give' { item } or { every: true }, the draft's
 * items onto the gear, 8t2a; 'xp' { amount }, THE GM'S HAND's GIVE XP, 8t3a; 'resistances' { rows }, the GM's by hand, and
 * 'taken' { parts: [{ value, type? }] }, what a typed hit comes to, answered as `hit`, 8t3b; 'turn' { moment, token, effects? },
 * TURNS' BEGIN, NEXT TURN or END OF ROUND on the character and its pretend token, answered as `turn`, 8t4a, its `dying` too;
 * 'dying' { kind, dying, ... }, the character down (tryDying.js): its health just changed, DEATH SAVE or A TURN GOES BY,
 * answered as `down`, 8t4b; 'strike' { target: { name, hand }, parts }, ATTACK IT's DAMAGE on the NPC to fight, worked out
 * through the resistances it was given by hand, answered as `struck`, 8t5a; `apply`, THE TABLE's APPLY DAMAGE, AUTO taken off,
 * CONFIRM kept waiting, OFF only said, the draft's own where not sent, 8t5b; 'hitBack' { attack }, IT HITS BACK, the NPC's typed
 * attack at the character, answered as `back`, 8t5c; 'cast' { item, feature?, level? }, CAST as castFromPool takes it, answered
 * with `above`, and 'refill', THE GM'S HAND's REFILL POOLS, both 2026-12-16). A ROLL or a gear line's roll also answers `made`
 * ({ kind, total, parts? }: 'roll', a field's; 'hit', a gear line's one-d20 HIT, as the table takes a to-hit; 'damage' or 'dice'),
 * 'offer' { feature, redo } (2026-12-29): one of its last roll's offers taken (rollOffers.js), `redo` as that roll answered it with `offer`,
 * { offers, redo }: how it was made, as the table keeps it on the server, `moved` with it, what it moved (afterRoll.js).
 * for ATTACK IT to take as the map's attack takes its rolls: sent `against` its defense (and `against_on`, its conditions), a to-hit answers its `verdict`, { hit, critical,
 * because }, and the DAMAGE after a critical is sent `critical`; `gm` says whether it is asked AS THE GM; `recoveryOpen` whether the GM has opened spending
 * recovery dice; `conditions` the character's, [{ id, value? }], which its rolls are made under and, sent, are written onto
 * its sheet as the table writes them (8t3a), unless `modifiers` is off: THE TABLE's CONDITION MODIFIERS (8t4c), as the table's
 * APPLY CONDITION MODIFIERS '0' keeps every condition a reminder (sheets/conditionsOnSheet.js), its rolls still made under them; `health`, its
 * pretend token's { current, max, temp }, for what reads hit points, as the table's (sheets/tokenNumbers.js): never on the sheet it answers.
 * Answers { ok: true, sheet, rolls } (a count also
 * { now, most }; one that took stress or sanity to a point, or whose feature put a condition on them, `points`, { lines, conditions? }, 2026-12-23), { ok: false, ask } when a RELOAD has several lines to fill from, or { ok: false, error } in the words
 * the table would say.
 */
const trySheet = (draft, { sheet, action, gm = false, recoveryOpen = true, conditions, modifiers = true, health = null } = {}, { rng = cryptoRng, now = Date.now() } = {}) => {
  if (!isPlainObject(action) || !ACTS.includes(action.act)) return { ok: false, error: 'Not something the sheet does' };
  const definition = withImprovements(draft);
  const { recompute, linkedFields } = metaOf(definition);
  const on = conditionsOn(definition, conditions);
  /** What of ATTACK IT's NPC makes a hit made `way` critical (criticals.js criticalOn); a ROLL has no way, so only ANY. */
  const givenOn = (way) => criticalOn(definition, Array.isArray(action.against_on) ? action.against_on : [], way, data);
  const bare = Array.isArray(conditions) ? withConditionsOn({ ...(isPlainObject(sheet) ? sheet : {}) }, modifiers ? on : []) : { ...(isPlainObject(sheet) ? sheet : {}) };
  recompute(bare);
  // With its pretend token's hit points on, where anything reads them.
  const token = isPlainObject(health) ? { hp_current: health.current, hp_max: health.max, hp_temp: health.temp } : null;
  const data = token ? numbersOn({ definition, linked: linkedFields, token, workOut: recompute, only: HEALTH }).wear(bare) : bare;
  const who = (typeof data.name === 'string' && data.name.trim()) || 'Sample';
  const rolls = [];
  /** A typed hit worked out ('taken'): what it would take, and the words for the log. */
  let hit = null;
  /** A turn gone by ('turn'): the token and conditions it leaves, and the log's lines. */
  let turned = null;
  /** The character down ('dying'): its state after, the log's line, and HP a natural gives back. */
  let down = null;
  /** A roll made, for ATTACK IT (8t5a): what kind, its total, a DAMAGE's parts. */
  let madeRoll = null;
  /** ATTACK IT's DAMAGE on the NPC ('strike'): what it takes and the log's words. */
  let struck = null;
  /** IT HITS BACK ('hitBack'): whether it hit, and what it takes, under APPLY DAMAGE. */
  let back = null;
  /** What the roll made may be done with after it is seen: { offers, redo }. */
  let offered = null;
  /** A roll of the sheet as `action` asks it, made on the sheet `seen`: whole, as its own part of the builder answers it. */
  const rollOf = (seen, asked, r, how = {}) => {
    if (asked.act === 'gear') {
      const plays = linePlays(definition, seen, asked.line);
      const rule = lineCritical(definition, seen, asked.line);
      return rollGear(definition, seen, asked.line, asked.column, { rng: r, who, above: Number.isInteger(asked.above) ? asked.above : 0, changes: asked.changes,
        luck: asked.luck, conditions: on, against: Number.isFinite(asked.against) ? asked.against : null, ...(isPlainObject(asked.won) && Number.isInteger(asked.won.by) ? { hitBy: { by: asked.won.by, why: asked.won.why } } : {}), ...(asked.critical === true && rule ? struckBy(rule, plays.attackType, plays.spell) : {}), ...how });
    }
    const said = { fieldId: asked.fieldId, rollId: asked.rollId, changes: asked.changes, luck: asked.luck, conditions: on, rng: r, who, ...how };
    return isPlainObject(asked.given) ? givenRoll(definition, seen, asked.given, said) : fieldRoll(definition, seen, said);
  };
  /** The same, as one kept to be taken again is made. */
  const remakeOn = (seen, asked) => (r, how) => { const made = rollOf(seen, asked, r, how); return made.ok && made.made ? made.made : made; };
  /** What the last roll moved on the sheet (afterRoll.js), for one taken again to give back. */
  let moved = [];
  /** What a roll come to `result` moves on the sheet `now`: { data, words }; `back`, what the one before it moved. */
  const moving = (now, id, result, back = []) => {
    if (!movesAnything(definition, id, result, { back })) return { data: now, words: [] };
    const did = moveAfter(definition, now, id, result, { rng, back });
    moved = did.moved;
    return did;
  };
  /** What a roll of `asked` kept as `last` offers on the sheet `now`, with how to make it again. */
  const offering = (now, last, seen, asked) => {
    const offers = offersShown(definition, now, last);
    return offers.length ? { offers, redo: { sheet: seen, action: asked, draws: last.draws, terms: last.terms, taken: last.taken, moved } } : null;
  };
  const source = keeping(rng);
  /** A condition a feature put on them ('choices'): the list as it left it. */
  let put = null;
  /** What was used PUTS ON them (2026-12-28), as it goes on a token (tokens/putOn.js): the words for its line, or null. */
  const wear = (using) => {
    if (!using || !using.putsOn || using.putsOn.picked) return null;
    put = withPutOn(parseTokenConditions(Array.isArray(conditions) ? conditions : []), using.putsOn.id, conditionsOf(definition));
    return put ? put.words : null;
  };
  let done;
  if (action.act === 'choices') {
    if (action.kind === 'recovery' && !maySpend(definition, { gm, open: recoveryOpen })) return { ok: false, error: CLOSED };
    done = pickAction(definition, data, action, { gm, rng });
    const using = done.ok ? done.healed || done.used : null;
    const worn = wear(using);
    if (worn) using.on = worn;
    // HEAL on a feature (2026-12-15): its roll to the tray, given to someone from there.
    if (done.ok && done.healed) rolls.push(withThrow({ userName: who, account: TRY_ACCOUNT, color: TRY_COLOR, ...gearHeard({ ...done.healed, history: healLine(who, done.healed) }), ...(done.healed.points ? { quiet: true } : {}), ...healing(definition, done.healed) }));
    if (done.ok && done.used) rolls.push(withThrow({ userName: who, account: TRY_ACCOUNT, results: {}, modifiers: [], color: TRY_COLOR, total: 0, historyString: useLine(who, done.used), quiet: true, ...healing(definition, done.used) }));
    // − or + on stress, sanity and the like (2026-12-23): its line to the tray, thrown where it was dice.
    if (done.ok && done.gauged) {
      const results = {};
      for (const d of done.gauged.dice) results[d.sides] = [...(results[d.sides] || []), ...d.rolls];
      rolls.push(withThrow({ userName: who, account: TRY_ACCOUNT, results, modifiers: [], color: TRY_COLOR, total: done.gauged.total, historyString: changeLine(who, done.gauged), ...(done.gauged.dice.length ? {} : { quiet: true, total: 0 }) }));
    }
    if (done.ok && done.rolled) rolls.push(heard(who, done.rolled, rollLine, String(done.rolled.list.one || done.rolled.list.id).toUpperCase()));
  } else if (action.act === 'level') {
    done = levelAction(definition, data, action, { gm, rng });
    if (done.ok && done.rolled) rolls.push(heard(who, done.rolled, healthRollLine, 'HEALTH'));
  } else if (action.act === 'item') {
    done = itemAction(definition, data, action, { gm, readValue: (text) => valueOn(definition, data, text), pools: poolsOf(definition, data) });
  } else if (action.act === 'count') {
    const from = Number.isInteger(action.from) ? action.from : undefined;
    if (action.kind === 'spend') done = spendCount(definition, data, action.line, action.column);
    else if (action.kind === 'reload') done = reloadCount(definition, data, action.line, action.column, from);
    else return { ok: false, error: 'Not something the sheet does' };
    if (done.ask) return { ok: false, ask: done.ask };
  } else if (action.act === 'roll' && isPlainObject(action.given)) {
    // A roll a feature gives (2026-12-28): paid for and put on as the table does it.
    const given = rollOf(data, action, source.rng);
    if (!given.ok) return { ok: false, error: given.error };
    const did = moving(given.data, given.made.roll, given.made.result);
    const heardRoll = fieldHeard(saidWith(given.made, [given.paid, wear(given), ...did.words]));
    rolls.push(withThrow({ userName: who, account: TRY_ACCOUNT, color: TRY_COLOR, ...heardRoll, ...healing(definition, given) }, given.made.own));
    madeRoll = { kind: 'roll', total: heardRoll.total, ...judged(action, criticalFor(definition, data), heardRoll.total, firstKept(given.made.result), givenOn(null)) };
    offered = offering(did.data, keptRoll(given.made, remakeOn(data, action), source.draws), data, action);
    done = { ok: true, data: did.data };
  } else if (action.act === 'roll') {
    const rolled = rollOf(data, action, source.rng);
    if (!rolled.ok) return { ok: false, error: rolled.error };
    const { made } = rolled;
    // What the roll leaves on the sheet, as the socket writes it after: the luck spent, IMPROVE BY USE's mark, what a change cost.
    let after = rolled.luck ? luckSpent(definition, data, rolled.luck) : data;
    after = markedByRoll(definition, after, action.fieldId, made.result.success) || after;
    // And what it moves (2026-12-29).
    const did = moving({ ...after, ...costsPaid(after, made.spends) }, made.roll, made.result);
    const heardRoll = fieldHeard(saidWith(made, did.words));
    rolls.push(withThrow({ userName: who, account: TRY_ACCOUNT, color: TRY_COLOR, ...heardRoll }, made.own));
    madeRoll = { kind: 'roll', total: heardRoll.total, ...judged(action, criticalFor(definition, data), heardRoll.total, firstKept(made.result), givenOn(null)) };
    offered = offering(data, keptRoll(made, remakeOn(data, action), source.draws), data, action);
    done = { ok: true, data: did.data };
  } else if (action.act === 'gear') {
    const rule = lineCritical(definition, data, action.line);
    const way = linePlays(definition, data, action.line).attackType;
    const made = rollOf(data, action, source.rng);
    if (!made.ok) return { ok: false, error: made.error };
    madeRoll = {
      kind: isToHit(made) ? 'hit' : made.kind, total: made.value, what: made.line,
      ...(isToHit(made) ? judgedHit(action, rule, made, givenOn(way)) : {}),
      ...(made.kind === 'damage' ? { parts: Array.isArray(made.parts) && made.parts.length ? made.parts.map(({ value, type, critical, past }) => ({ value, ...(type ? { type } : {}), ...(critical ? { critical } : {}), ...(past ? { past } : {}) })) : [{ value: made.value }], ...(made.armor ? { armor: made.armor } : {}) } : {}),
    };
    // What the changes picked on a HIT cost (2026-12-29).
    // And what a HIT that is a skill's roll does (skillHit.js): the luck set aside for it, and IMPROVE BY USE's mark, as that skill's own roll.
    const lucky = made.luck ? luckSpent(definition, data, made.luck) : data;
    const marked = (made.skill && markedByRoll(definition, lucky, made.field, madeRoll.verdict ? madeRoll.verdict.hit : made.skill.result.success)) || lucky;
    const paid = made.spends && made.spends.length ? { ...marked, ...costsPaid(marked, made.spends) } : marked;
    // And what a skill's roll moves, by whether it hit where it was aimed.
    const did = made.skill ? moving(paid, made.skill.roll, madeRoll.verdict ? { ...made.skill.result, success: madeRoll.verdict.hit } : made.skill.result) : { data: paid, words: [] };
    rolls.push(withThrow({ userName: who, account: TRY_ACCOUNT, color: TRY_COLOR, ...gearHeard(gearSaidWith(made, did.words)), ...healing(definition, made) }, made.skill ? made.skill.own : undefined));
    offered = offering(data, keptRoll(made, remakeOn(data, action), source.draws), data, action);
    done = { ok: true, data: did.data };
  } else if (action.act === 'offer') {
    // ROLL AGAIN, or a die added, after seeing it (2026-12-29), as the table's takeRollOffer does it; one that stands answers what it was aimed at anew.
    const redo = isPlainObject(action.redo) && isPlainObject(action.redo.sheet) && isPlainObject(action.redo.action) ? action.redo : null;
    if (!redo) return { ok: false, error: 'That isn\'t offered on this roll any more' };
    const { sheet: seen, action: asked } = redo;
    const [draws, terms, taken] = [redo.draws, redo.terms, redo.taken].map((l) => (Array.isArray(l) ? l : []));
    const remake = remakeOn(seen, asked);
    const was = remake(replaying(draws, rng), { terms });
    if (!was.ok) return { ok: false, error: was.error };
    const took = takeOffer(definition, data, { made: was, remake, draws, terms, taken }, action.feature, rng);
    if (!took.ok) return { ok: false, error: took.error };
    const isGear = asked.act === 'gear';
    const { made } = took;
    const total = isGear ? made.value : made.total;
    if (took.counts && Number.isFinite(asked.against)) {
      const rule = isGear ? lineCritical(definition, seen, asked.line) : criticalFor(definition, seen);
      const on = criticalOn(definition, Array.isArray(asked.against_on) ? asked.against_on : [], isGear ? linePlays(definition, seen, asked.line).attackType : null, seen);
      madeRoll = { kind: isGear ? 'hit' : 'roll', total, again: true, ...(isGear ? judgedHit(asked, rule, made, on) : judged(asked, rule, total, firstKept(made.result), on)) };
    }
    // The stat it was a roll of, for IMPROVE BY USE: a HIT's that is a skill's roll, as its target says it went.
    const [rolledOf, worked] = !isGear ? [asked.fieldId, made.result.success] : made.skill ? [made.field, madeRoll && madeRoll.verdict ? madeRoll.verdict.hit : made.skill.result.success] : [];
    const marked = (took.counts && rolledOf && markedByRoll(definition, took.data, rolledOf, worked)) || took.data;
    // Only the one that stands moves anything: what the one before moved is given back.
    moved = (Array.isArray(redo.moved) ? redo.moved : []).filter((m) => isPlainObject(m) && typeof m.id === 'string' && Number.isFinite(m.by));
    const roll = isGear ? made.skill : made;
    const did = took.counts && roll ? moving(marked, roll.roll, { ...roll.result, success: worked }, moved) : { data: marked, words: [] };
    const words = [...took.words, ...did.words];
    const said = isGear ? gearHeard(gearSaidWith(made, words)) : fieldHeard(saidWith(made, words));
    rolls.push(withThrow({ userName: who, account: TRY_ACCOUNT, color: TRY_COLOR, ...(took.extra ? extraHeard(said, took.extra) : said) }, took.extra ? undefined : isGear ? made.skill && made.skill.own : made.own));
    offered = offering(did.data, took.last, seen, asked);
    done = { ok: true, data: did.data };
  } else if (action.act === 'cast') {
    // CAST (2026-12-16), its pool paid; its line to the tray as the log has it, the materials' notes the GM's. Its HIT, DAMAGE and
    // HEALING are rolled after, as the sheet asks them.
    done = castAction(definition, data, action, { gm });
    if (done.ok) {
      const line = castLineGm(who, done);
      const players = castLine(who, done);
      rolls.push(withThrow({ userName: who, account: TRY_ACCOUNT, results: {}, modifiers: [], color: TRY_COLOR, total: 0, historyString: line, quiet: true, ...(players === line ? {} : { players: { historyText: players } }) }));
    }
  } else if (action.act === 'refill') {
    // REFILL POOLS (2026-12-16), as the GAME tab's: every pool full again, whatever refills it.
    if (!gm) return { ok: false, error: 'The GM\'s to do' };
    const rest = { ...data };
    delete rest[POOLS_KEY];
    done = { ok: true, data: rest };
  } else if (action.act === 'give') {
    // THE GM'S HAND's GIVE AN ITEM, or ADD EVERY ITEM (8t2a): one of each, each onto the gear as the last left it.
    const items = itemsOf(definition);
    const given = action.every === true ? items : items.filter((i) => i.id === action.item);
    if (!given.length) return { ok: false, error: NO_SUCH_ITEM };
    done = { ok: true, data: given.reduce((s, item) => givenTo(definition, s, item), data) };
  } else if (action.act === 'resistances') {
    // THE GM'S HAND's resistances by hand (8t3b): the whole list, as the HEALTH window's route keeps the GM's, checked as it checks
    // them; none, and the list goes.
    const problem = handProblem(definition, action.rows);
    if (problem) return { ok: false, error: problem };
    const rows = handIn(action.rows).map(({ kind, type }) => ({ kind, type }));
    const rest = { ...data };
    delete rest[HAND_KEY];
    done = { ok: true, data: rows.length ? { ...rest, [HAND_KEY]: rows } : rest };
  } else if (action.act === 'taken') {
    // A typed hit (8t3b): what each part comes to through the character's resistances from every source (features, items,
    // its conditions, by hand), as the table works one out (tokens/hitOnTarget.js), and the log's words; the sheet unchanged,
    // the health it takes TRY IT's to change.
    // Their armor stands in its way too, and what it uses up comes off their gear; `rolls` and `critical` a hit's kept waiting on them.
    const taken = workedThrough(definition, action.parts, resistancesOf(definition, data, on.map((c) => c.id)), { data, critical: action.critical === true, rolls: action.rolls, rng });
    hit = { rolled: taken.rolled, taken: taken.taken, words: takenWords(who, taken) };
    done = { ok: true, data: spentOn(definition, data, taken.spend) };
  } else if (action.act === 'strike') {
    // ATTACK IT's DAMAGE (8t5a): worked out on the NPC to fight through the resistances it was given by hand, as the table works
    // a hit out on an NPC's token (tokens/hitOnTarget.js); what it takes TRY IT's to take off.
    const target = isPlainObject(action.target) ? action.target : {};
    const problem = handProblem(definition, target.hand);
    if (problem) return { ok: false, error: problem };
    const rows = handIn(target.hand).map(({ kind, type }) => ({ kind, type }));
    // The armor its tier brought it, on the sheet it was made with, handed back as its hits left it.
    const worn = isPlainObject(target.sheet) ? target.sheet : {};
    const how = { counts: action.armor, critical: action.critical === true };
    const taken = workedThrough(definition, action.parts, resistancesOf(definition, rows.length ? { [HAND_KEY]: rows } : {}, []), { ...how, data: worn, rolls: action.rolls, rng });
    const name = typeof target.name === 'string' && target.name.trim() ? target.name.trim().slice(0, 60) : 'THE NPC';
    // APPLY DAMAGE (8t5b): THE TABLE's, as the table's setting overrides the draft's; said as the table says each (tryHits.js).
    const { apply, words } = underApply(definition, name, taken, action.apply);
    const left = apply === 'auto' && taken.spend && taken.spend.length ? spentOn(definition, worn, taken.spend) : null;
    struck = { rolled: taken.rolled, taken: taken.taken, apply, words, ...againOf(action.parts, taken, how), ...(left ? { sheet: left, armor: armorShown(definition, left) } : {}) };
    done = { ok: true, data };
  } else if (action.act === 'hitBack') {
    // IT HITS BACK (8t5c): the NPC's typed attack at the character (tryHits.js), its rolls to the tray; the health it takes,
    // under APPLY DAMAGE, TRY IT's to change, as HEALTH's DAMAGE would.
    const made = hitBack(definition, data, { attack: action.attack, on, who: who.toUpperCase(), rng });
    if (!made.ok) return { ok: false, error: made.error };
    const attacker = isPlainObject(action.attack) && typeof action.attack.name === 'string' && action.attack.name.trim() ? action.attack.name.trim().slice(0, 60) : 'The NPC';
    for (const r of made.rolls) {
      const results = {};
      for (const d of r.dice) results[d.sides] = [...(results[d.sides] || []), ...d.rolls];
      rolls.push(withThrow({ userName: attacker, account: TRY_ACCOUNT, results, modifiers: [], color: TRY_COLOR, total: r.value, historyString: r.line }));
    }
    back = made.hit ? { hit: true, taken: made.taken, rolled: made.rolled, apply: made.apply, words: made.words, ...(made.again ? { again: made.again } : {}) } : { hit: false };
    done = { ok: true, data: made.data || data };
  } else if (action.act === 'turn') {
    // TURNS (8t4a): what the tracker's turn does to a token, done to the character's (tryTurn.js); its rolls to the tray, the
    // conditions it leaves written onto the sheet as the table writes a token's.
    const made = turnOn(definition, data, {
      list: conditions, token: action.token, moment: action.moment, who: who.toUpperCase(), effects: action.effects !== false, gm, dying: action.dying, rng,
    });
    if (!made.ok) return { ok: false, error: made.error };
    for (const r of made.rolled) {
      const results = {};
      for (const d of r.dice) results[d.sides] = [...(results[d.sides] || []), ...d.rolls];
      rolls.push(withThrow({ userName: who, account: TRY_ACCOUNT, results, modifiers: [], color: TRY_COLOR, total: r.value, historyString: r.line, board: boardOf(r.board) }));
    }
    turned = { token: made.token, conditions: made.list, dying: made.dying, lines: made.lines };
    done = { ok: true, data: withConditionsOn(data, modifiers ? conditionsOn(definition, made.list) : []) };
  } else if (action.act === 'dying') {
    // The character down (8t4b): what the DYING box asks, as the table's dyingTable.js does it to a player's token; a death
    // save's roll to the tray.
    const made = dyingOn(definition, data, {
      kind: action.kind, dying: action.dying, token: action.token, sheet: action.sheet, hurt: action.hurt, inFight: action.inFight === true, gm, on, who: who.toUpperCase(), rng,
    });
    if (!made.ok) return { ok: false, error: made.error };
    if (made.roll) {
      const results = {};
      for (const d of made.roll.dice) results[d.sides] = [...(results[d.sides] || []), ...d.rolls];
      rolls.push(withThrow({ userName: gm ? 'GM' : who, account: TRY_ACCOUNT, results, modifiers: [], color: TRY_COLOR, total: made.roll.value, historyString: made.roll.line }));
    }
    down = { dying: made.dying, line: made.line || null, heal: made.heal || 0 };
    done = { ok: true, data };
  } else if (action.act === 'xp') {
    // THE GM'S HAND's GIVE XP (8t3a): as AWARD_EXPERIENCE gives it, never below none, refused as it refuses.
    const problem = awardProblem({ system: '', definition, usernames: ['try'], amount: action.amount });
    if (problem) return { ok: false, error: problem };
    done = { ok: true, data: { ...data, [XP_KEY]: applyAward(data[XP_KEY], action.amount).to } };
  } else if (action.act === 'typed') {
    // What was typed, worked out as a save works it out (8t2a): nothing else done.
    done = { ok: true, data };
  } else if (action.act === 'spend') {
    done = spendAction(definition, data, action, { gm, now });
  } else {
    done = improveAction(definition, data, action);
  }
  if (!done.ok) return { ok: false, error: done.error };
  recompute(done.data);
  // Stress, sanity and the like (2026-12-23): what the change does at its points, as the table does it (sheets/gaugePoints.js).
  const points = pointsTried(definition, { who, before: sheet, after: done.data, by: done.gauged || moved.length > 0, conditions: put ? put.list : conditions });
  if (points && points.over.length) { Object.assign(done, { data: startedOver(done.data, points.over) }); recompute(done.data); points.lines.push(...points.over.map((g) => overLine(who, g, done.data))); }
  const list = points && points.changed ? points.list : put && put.changed ? put.list : null;
  if (list && modifiers) { done.data = withConditionsOn(done.data, conditionsOn(definition, list)); recompute(done.data); }
  return {
    ok: true, sheet: without(done.data), rolls,
    ...(action.act === 'count' ? { now: done.now, most: done.most } : {}),
    ...(action.act === 'cast' ? { above: done.above } : {}),
    ...(hit ? { hit } : {}),
    ...(turned ? { turn: turned } : {}),
    ...(down ? { down } : {}),
    ...(madeRoll ? { made: madeRoll } : {}),
    ...(offered ? { offer: offered } : {}),
    ...(struck ? { struck } : {}),
    ...(back ? { back } : {}),
    ...(points || list ? { points: { lines: points ? points.lines : [], ...(list ? { conditions: list } : {}) } } : {}),
  };
};

module.exports = { trySheet, ACTS, TRY_COLOR, NO_SUCH_ITEM, TRY_WAITING };
