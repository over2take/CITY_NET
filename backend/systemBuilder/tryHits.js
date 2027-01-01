// TRY IT's hits (8t5a-c; approved mockup docs/mockups/try-it-catch-up.html, 2026-12-02): a hit worked out through someone's
// resistances as the table works one out (tokens/hitOnTarget.js), said under APPLY DAMAGE as the table says it, on the NPC to fight
// (ATTACK IT's 'strike', 8t5a, 8t5b) and back at the character (IT HITS BACK, 8t5c): the NPC's typed TO HIT, 1d20 and the bonus,
// against the character's AC as its strip shows it, and on a HIT its typed DAMAGE through the character's resistances and
// conditions. Pure but for the dice.

const { rollAmount } = require('./tierRolls');
const { ARMOR_COUNTS } = require('./items');
const { moreIn, workingOf } = require('./gearRolls');
const { effectiveData, resistancesOf } = require('./choices');
const { criticalFromDice, partsStruck } = require('./diceCriticals');
const { namesFor } = require('./gauges');
const { guardOf, spentOn } = require('./armorTakes');
const { damageTaken, takenWords, NOT_APPLIED } = require('./damageTaken');
const { becauseOf, criticalFor, criticalOn, judgeHit, struckBy, verdictOf, doesSaid } = require('./criticals');
const { hitRollOf, onThem } = require('./conditionChanges');
const { damageTypesOf, worksOutOf, damageRulesOf, APPLY_DAMAGE_SETTING } = require('./damageTypes');

/** Where a hit kept under CONFIRM waits on TRY IT: its row, with APPLY and DISMISS. */
const TRY_WAITING = 'WAITING: APPLY OR DISMISS';
/** The most parts of one hit TRY IT works out. */
const MOST_PARTS = 10;
/** IT HITS BACK's TO HIT: a whole bonus, as +4, within these. */
const BONUS = { least: -50, most: 50 };
/** IT HITS BACK's DAMAGE: dice and numbers, at most this long. */
const DAMAGE_TEXT = 60;
/** Typed dice and numbers alone: no one's names. */
const NO_NAMES = { known: () => false, refused: (n) => `@${n}: numbers and dice only` };

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * A hit's parts ([{ value, type? }], the most MOST_PARTS, a type the draft's own) worked out through `worked` resistances, and the armor on
 * `data`, the sheet of who it hits: `counts` how armor counts against it, `rolls` what armor rolled for it before. With armor in the way,
 * `rolls` answered hands those back, for a hit kept waiting and worked out again.
 */
const workedThrough = (definition, given, worked, { data = {}, counts = null, critical = false, rolls = {}, rng } = {}) => {
  const names = new Map(damageTypesOf(definition).map((t) => [t.id, t.name]));
  const parts = (Array.isArray(given) ? given : []).slice(0, MOST_PARTS).filter(isPlainObject)
    .map((p) => ({ value: p.value, ...(typeof p.type === 'string' && names.has(p.type) ? { type: p.type, label: names.get(p.type) } : {}), ...(p.past === true ? { past: true } : {}) }));
  const struck = critical || (Array.isArray(given) ? given : []).some((p) => isPlainObject(p) && p.critical === true);
  const guard = guardOf(definition, data, { counts: ARMOR_COUNTS.includes(counts) ? counts : null, critical: struck, rolls: isPlainObject(rolls) ? rolls : {}, rng });
  const taken = damageTaken(parts, worked, { worksOut: worksOutOf(definition), workOut: damageRulesOf(definition).workOut }, guard);
  return guard ? { ...taken, rolls: guard.rolls } : taken;
};
/** What is kept of a hit to work it out again, where armor is in its way: its parts, how armor counts, and what armor rolled. */
const againOf = (parts, taken, { counts = null, critical = false } = {}) => (taken.rolls ? { again: { parts, rolls: taken.rolls, ...(counts ? { counts } : {}), ...(critical ? { critical: true } : {}) } } : {});

/**
 * What a hit worked out comes to on `name`, under APPLY DAMAGE (`apply`, the table's, else the draft's): { apply, words }, AUTO
 * "TAKES", CONFIRM kept waiting, OFF only said, each as the table says it.
 */
const underApply = (definition, name, taken, apply) => {
  const rule = damageRulesOf(definition, { [APPLY_DAMAGE_SETTING]: apply }).apply;
  const words = rule === 'auto' ? takenWords(name, taken)
    : takenWords(name, taken, { verb: 'WOULD TAKE', notes: [rule === 'confirm' ? TRY_WAITING : NOT_APPLIED.off] });
  return { apply: rule, words };
};

/**
 * IT HITS BACK (8t5c): the NPC to fight attacks the character. `data` the character's sheet worked out, `on` its conditions ([{ id }]),
 * `who` its name as the log says it; `attack` { name, toHit, damage, type?, guard, guardWord, apply }: the NPC's name, its TO HIT
 * bonus, its DAMAGE as dice, a damage type of the draft's, the character's AC and the game's word for it, APPLY DAMAGE. Answers
 * { ok: true, hit, rolls: [{ line, value, dice }], taken?, rolled?, apply?, words? } or { ok: false, error }.
 */
const hitBack = (definition, data, { attack, on = [], who, rng }) => {
  const a = isPlainObject(attack) ? attack : {};
  // A number, or one written as "+4": nothing at all is no bonus given, not 0.
  const bonus = typeof a.toHit === 'number' || (typeof a.toHit === 'string' && a.toHit.trim()) ? Number(a.toHit) : NaN;
  if (!Number.isInteger(bonus) || bonus < BONUS.least || bonus > BONUS.most) return { ok: false, error: `TO HIT: a whole number from ${BONUS.least} to +${BONUS.most}, as +4` };
  const text = typeof a.damage === 'string' ? a.damage.trim() : '';
  if (!text || text.length > DAMAGE_TEXT) return { ok: false, error: 'DAMAGE: dice to roll, as 1d8 + 2' };
  // The damage read before anything is rolled: one it can't read refuses the attack whole.
  const readable = rollAmount(text, {}, NO_NAMES, () => 0);
  // Never blank: an empty DAMAGE is refused above.
  if ('error' in readable) return { ok: false, error: `DAMAGE: ${readable.error}` };
  const name = typeof a.name === 'string' && a.name.trim() ? a.name.trim().slice(0, 60).toUpperCase() : 'THE NPC';
  const guard = Number.isFinite(Number(a.guard)) ? Math.round(Number(a.guard)) : 10;
  const guardWord = typeof a.guardWord === 'string' && a.guardWord.trim() ? a.guardWord.trim().slice(0, 30).toUpperCase() : 'AC';
  // A melee attack unless said otherwise. What the character's conditions pick on an attack against them is rolled, there being no
  // sheet to pick on (conditionChanges.js).
  const way = a.way === 'ranged' ? 'ranged' : 'melee';
  const roll = hitRollOf(definition);
  const picked = roll ? onThem(on, way) : [];
  // Read on no sheet, so a change that costs something is never the NPC's to pay.
  const free = roll ? { ...roll, changes: (roll.changes || []).map(({ cost, ...c }) => c) } : null;
  const made = picked.length ? require('./tableRolls').rollChanged({ definition, data: {}, roll: free, dice: [{ count: 1, sides: 20 }], add: bonus, chosen: picked.map((p) => p.change), rng }) : null;
  const plain = made ? null : rollAmount(`1d20 ${bonus < 0 ? '-' : '+'} ${Math.abs(bonus)}`, {}, NO_NAMES, rng);
  const kept = made ? made.result.groups[0].faces.find((f) => f.kept).value : plain.dice[0].rolls[0];
  const toHit = made ? { value: made.result.total, dice: [{ count: made.result.groups[0].faces.length, sides: 20, rolls: made.result.groups[0].faces.map((f) => f.value) }] } : plain;
  const toHitSaid = made ? made.working : `${workingOf(toHit.dice, toHit.value)} = ${toHit.value}`;
  // The game's criticals, read on no sheet: a typed NPC has none.
  const rule = criticalFor(definition, {});
  const judged = judgeHit(rule, { total: toHit.value, against: guard, face: kept, sides: 20, on: criticalOn(definition, on.map((c) => c.id), way) });
  const { hit } = judged;
  const { critical, more } = judged.critical ? struckBy(rule, way) : { critical: null, more: 0 };
  const bonusShown = bonus ? ` ${bonus < 0 ? '-' : '+'} ${Math.abs(bonus)}` : '';
  const rolls = [{ line: `${name} rolled TO HIT${made ? `${made.said.replace(/\)$/, '')} · ${[...new Set(picked.flatMap((p) => p.because))].join(', ')})` : ''} 1d20${bonusShown} [${toHitSaid}] → ${who} · VS ${guardWord} ${guard} · ${verdictOf(judged)}${becauseOf(judged)}`, value: toHit.value, dice: toHit.dice }];
  if (!hit) return { ok: true, hit: false, rolls };
  const types = new Map(damageTypesOf(definition).map((t) => [t.id, t.name]));
  const type = typeof a.type === 'string' && types.has(a.type) ? a.type : null;
  const damage = rollAmount(text, {}, NO_NAMES, rng, critical, more);
  // Its own dice may make it a critical too, what that adds read on no sheet either.
  const struck = criticalFromDice(definition, damage.dice, damage.value, { values: effectiveData(definition, {}), names: namesFor(definition), rng });
  const plainParts = [{ value: damage.value, ...(type ? { type } : {}) }];
  const parts = struck ? partsStruck(plainParts, struck) : plainParts;
  const taken = workedThrough(definition, parts, resistancesOf(definition, data, on.map((c) => c.id)), { data, critical: !!critical, rng });
  const said = underApply(definition, who, taken, a.apply);
  rolls.push({ line: `${name} rolled ${critical ? 'CRITICAL ' : ''}DAMAGE${critical ? doesSaid(critical, moreIn(damage.dice)) : ''} ${text}${type ? ` ${String(types.get(type)).toUpperCase()}` : ''} [${workingOf(damage.dice, damage.value, critical)} = ${damage.value}]${struck ? struck.words.map((w) => ` · ${w}`).join('') : ''} → ${said.words}`, value: damage.value + (struck ? struck.value : 0), dice: struck ? [...damage.dice, ...struck.dice] : damage.dice });
  return { ok: true, hit: true, rolls, taken: taken.taken, rolled: taken.rolled, apply: said.apply, words: said.words, ...againOf(parts, taken, { critical: !!critical }),
    // Taken at once, what it used up of their armor comes off their gear with it.
    ...(said.apply === 'auto' && taken.spend && taken.spend.length ? { data: spentOn(definition, data, taken.spend) } : {}) };
};

module.exports = { hitBack, workedThrough, againOf, underApply, TRY_WAITING, MOST_PARTS, BONUS, DAMAGE_TEXT };
