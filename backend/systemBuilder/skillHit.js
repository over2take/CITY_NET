// A HIT that is one of the game's own rolls (approved mockup docs/mockups/weapon-rolls.html, all A, 2026-12-29). A HIT column's value is dice, as
// ever, or it says which stat's roll it is:
//
//   roll handgun                          // HANDGUN's own roll, as its die button on the sheet makes it
//   roll handgun as aimed_shot            // that one of its rolls, where it has several; unsaid, its first
//   roll melee with dexterity + 1         // with another stat than the one it is tied to; and PLUS a number, more dice where the roll counts them
//
// A stat or formula is said by its id, as the builder writes it, or by its name in any case, as a person types it on a line or in a file. The
// roll is the skill's whole: its dice that roll again, its matches, its changes, luck, conditions and IMPROVE BY USE (gearRolls.js rollSkill).
//
// HOW MUCH IT HIT BY, @hit_by, is what a DAMAGE may read, whatever its HIT was: what the hit beat its target's defense by; with no attack
// picked, what the last HIT with that line beat its roll's own number by, 0 with none. A stat or formula of the game's own with that name
// stays the game's. Pure; frontend sheets/skillHit.ts mirrors how it is read.

const HIT_BY = 'hit_by';
const HIT_BY_LABEL = 'How much it hit by';
/** The most a PLUS adds or takes away. */
const MOST_PLUS = 100;
const SAYS = /^\s*roll\s+(\S[\s\S]*?)\s*$/i;

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v.filter(isPlainObject) : []);
const plain = (v) => String(v ?? '').trim().replace(/^@/, '').replace(/\s+/g, ' ').toLowerCase();

/** Whether a HIT's value says a skill's roll rather than dice. */
const isSkillHit = (text) => typeof text === 'string' && SAYS.test(text);

const statsOf = (definition) => list(definition.stats).flatMap((g) => list(g.stats));
const formulasOf = (definition) => list(definition.derived);
const labelOf = (x) => String(x.label || x.id);
/** The one called `said`, by its id, else its name. */
const calledIn = (all, said) => all.find((x) => x.id === plain(said)) || all.find((x) => plain(labelOf(x)) === plain(said)) || null;
/** The rolls a stat or formula has that a sheet can make from it. */
const rollsOf = (definition, id) => require('./tableRolls').rollsFor(definition, id);
/** Whether a roll reads the stat its skill is tied to, so another in its place changes it. */
const readsTie = (roll) => /@tie(?:_mod)?\b/.test(JSON.stringify(roll));

/** Every way to cut a text at a word: the whole, then each side of it, the last first. */
const cuts = (text, word) => {
  const out = [[text, null]];
  const lower = text.toLowerCase();
  for (let at = lower.lastIndexOf(word); at > 0; at = lower.lastIndexOf(word, at - 1)) out.push([text.slice(0, at), text.slice(at + word.length)]);
  return out;
};

/**
 * What a HIT says it rolls: { field, label, roll, withId, withLabel, plus }, the roll as the game has it; or { error }, in words. Null where it says dice.
 * A name may itself have a sign, or "with" in it, so the whole is looked for before it is cut.
 */
const skillHitOf = (definition, text) => {
  const said = typeof text === 'string' ? SAYS.exec(text) : null;
  if (!said) return null;
  const all = [...statsOf(definition), ...formulasOf(definition)];
  const signed = /^([\s\S]*?\S)\s*([+-])\s*(\d{1,3})$/.exec(said[1]);
  const bodies = [[said[1], 0], ...(signed ? [[signed[1], Number(`${signed[2]}${signed[3]}`)]] : [])];
  let error = null;
  // The words left once the PLUS is off are the ones a mistake is said of.
  const wrong = (message) => { error = message; };
  for (const [body, plus] of bodies) {
    for (const [front, withSaid] of cuts(body, ' with ')) {
      for (const [name, asSaid] of cuts(front, ' as ')) {
        const field = calledIn(all, name);
        if (!field) { if (withSaid === null && asSaid === null) wrong(`No stat is called ${name.trim()}`); continue; }
        const rolls = rollsOf(definition, field.id);
        if (!rolls.length) { wrong(`${labelOf(field)} has no roll of its own`); continue; }
        const roll = asSaid === null ? rolls[0] : calledIn(rolls, asSaid);
        if (!roll) { wrong(`${labelOf(field)} has no roll called ${asSaid.trim()}`); continue; }
        const other = withSaid === null ? null : calledIn(statsOf(definition), withSaid);
        if (withSaid !== null && !other) { wrong(`WITH ${withSaid.trim()}: no stat is called that`); continue; }
        if (other && !readsTie(roll)) return { error: `${labelOf(field)}'s roll reads no other stat, so WITH changes nothing` };
        if (Math.abs(plus) > MOST_PLUS) return { error: `PLUS at most ${MOST_PLUS}` };
        return { field: field.id, label: labelOf(field), roll, withId: other ? other.id : null, withLabel: other ? labelOf(other) : null, plus };
      }
    }
  }
  return { error };
};
/** Why a HIT that says a skill's roll can't be made, or null. */
const skillHitProblem = (definition, text) => (skillHitOf(definition, text) || {}).error || null;

const sign = (n) => (n ? ` ${n > 0 ? '+' : '-'} ${Math.abs(n)}` : '');
/** One as it is kept, by ids: the same however it was typed. Null where it isn't one, or can't be made. */
const skillHitKept = (definition, text) => {
  const hit = skillHitOf(definition, text);
  if (!hit || hit.error) return null;
  const first = rollsOf(definition, hit.field)[0];
  return `roll ${hit.field}${hit.roll.id === first.id ? '' : ` as ${hit.roll.id}`}${hit.withId ? ` with ${hit.withId}` : ''}${sign(hit.plus)}`;
};

/** One said by the names of what it rolls, as a file or a sheet shows it, "ROLL MELEE WITH DEXTERITY + 1"; by ids where two share a name. */
const skillHitSaid = (definition, text) => {
  const hit = skillHitOf(definition, text);
  if (!hit || hit.error) return text;
  const kept = skillHitKept(definition, text);
  const as = kept.includes(` as ${hit.roll.id}`) ? ` as ${hit.roll.label || hit.roll.id}` : '';
  const said = `roll ${hit.label}${as}${hit.withLabel ? ` with ${hit.withLabel}` : ''}${sign(hit.plus)}`.toUpperCase();
  return skillHitKept(definition, said) === kept ? said : kept;
};

/** Whether a roll says how many of its dice count, rather than a total, so a PLUS is more dice. */
const countsDice = (roll) => ['count', 'symbols'].includes(roll.read) || (roll.read === 'highest' && roll.add === undefined);
/** The roll with its PLUS in it: more dice, or more on its total; on the number to stay under where it is one, so a PLUS always helps. */
const rollWithPlus = ({ roll, plus }) => {
  if (!plus) return roll;
  if (roll.under) return { ...roll, against: `(${roll.against}) + ${plus}` };
  if (countsDice(roll)) return { ...roll, dice: roll.dice.map((d, i) => (i === 0 ? { ...d, count: `max(0, (${d.count}) + ${plus})` } : d)) };
  return { ...roll, add: roll.add === undefined ? String(plus) : `(${roll.add}) + ${plus}` };
};

/** What decides a critical on a roll: its own naturals and matches where any says so, or null for the game's rule. */
const criticalSaid = (roll, result) => ([...list(roll.natural), ...list(roll.matches)].some((x) => x.critical === 'success') ? result.critical === 'success' : null);
/**
 * The one die a to-hit goes by, { face, sides }, of what counted (`dice` [{ sides, rolls }]): its biggest, as a d4 beside a d20 is a bonus; none
 * where several are as big, 2d6 having no face of its own.
 */
const loneDie = (dice) => {
  const most = Math.max(0, ...dice.map((d) => (Number.isInteger(d.sides) ? d.sides : 0)));
  const faces = dice.filter((d) => d.sides === most).flatMap((d) => d.rolls);
  return most && faces.length === 1 ? { face: faces[0], sides: most } : {};
};

/** What the log calls one after its line: "HIT (HANDGUN)", "HIT (MELEE WITH DEXTERITY)", its roll named where it isn't the skill's first. */
const skillHitLabel = (definition, hit, label) => {
  const first = rollsOf(definition, hit.field)[0];
  return `${label} (${[`${hit.label}${hit.withLabel ? ` with ${hit.withLabel}` : ''}`, ...(hit.roll.id === first.id ? [] : [String(hit.roll.label || hit.roll.id)])].join(', ').toUpperCase()})`;
};

/**
 * What one comes to on a character, for its button on the sheet: { low, high, worked, skill }, `worked` its dice and what is added as any dice's
 * are (gearRolls.js workedOf), or `pool`, how many dice it throws to count, and `skill` whose roll it is.
 */
const skillHitWorked = (definition, data, hit) => {
  const { valueFor } = require('./tableRolls');
  const roll = rollWithPlus(hit);
  const value = valueFor(definition, data, hit.field, { tie: hit.withId });
  const num = (text) => { const n = value(text); return Number.isFinite(n) ? Math.floor(n) : 0; };
  const dice = roll.dice.map((d) => ({ count: Math.max(0, num(d.count)), sides: d.sides })).filter((d) => d.count > 0);
  const thrown = dice.reduce((n, d) => n + d.count, 0);
  const add = roll.add === undefined ? 0 : num(roll.add);
  const plain = (roll.read === undefined || roll.read === 'sum') && dice.every((d) => Number.isInteger(d.sides));
  const skill = { field: hit.field, roll: hit.roll.id, label: hit.label, ...(hit.withLabel ? { with: hit.withLabel } : {}) };
  return {
    low: (plain ? thrown : 0) + add, high: (plain ? dice.reduce((n, d) => n + d.count * d.sides, 0) : thrown) + add,
    worked: [{ dice: plain ? dice : [], add, type: null, ...(plain ? {} : { pool: thrown }) }], skill,
  };
};

/** Whether a DAMAGE reads how much its hit won by: @hit_by, and no name of the game's own. */
const readsHitBy = (definition, text) => typeof text === 'string' && /@hit_by\b/.test(text) && !require('./choices').namesOf(definition).has(HIT_BY);
/** Dice's names (`known`, `refused`), with @hit_by among them: a DAMAGE's alone. */
const withHitBy = (names) => ({ ...names, known: (n) => n === HIT_BY || names.known(n) });

/** How much a hit won by, as its DAMAGE says it: `why` 'target' (it hit one), 'own' (it beat its roll's own number), 'missed', or none to go by. */
const hitBySaid = ({ by = 0, why = null } = {}) => (why === 'target' ? `HIT BY ${by}` : why === 'own' ? `ROLL WON BY ${by}` : why === 'missed' ? 'IT MISSED: HIT BY 0' : 'NO HIT TO GO BY: HIT BY 0');

/** The same on the builder's sample character, for the line under it: what it is worked out from, and the number it is to reach or stay under. */
const skillHitSample = (definition, sample, hit) => {
  const { low, high, worked: [{ dice, add, pool }] } = skillHitWorked(definition, sample, hit);
  const value = require('./tableRolls').valueFor(definition, sample, hit.field, { tie: hit.withId });
  const roll = rollWithPlus(hit);
  const stats = statsOf(definition);
  const tie = hit.withId || (stats.find((s) => s.id === hit.field) || {}).tie;
  const read = [hit.field, ...(tie && readsTie(hit.roll) ? [tie] : [])].map((id) => ({ id, label: labelOf([...stats, ...formulasOf(definition)].find((x) => x.id === id) || { id }), value: Number(sample[id]) || 0 }));
  return { ok: true, value: low, most: high, reads: read, skill: { dice, add, ...(pool === undefined ? {} : { pool, ...(roll.read === 'count' ? { at: roll.at } : {}) }), ...(roll.under ? { under: value(roll.against) } : {}) } };
};

/**
 * What a HIT made says to the attack it answers: `die` the face it goes by, `says` whether it was a critical success, where its roll says such
 * things, and `won` whether it made its own number, where it is one to stay under and so no defense's to decide; null for either, the game's rule.
 */
const hitSays = (made) => {
  const { result, under, says } = made.skill || {};
  return { die: under || (result && result.read === 'count') ? {} : loneDie(made.dice), says: result ? says : null, won: under ? result.success === true : null };
};
/** What a HIT beat what it was against by, 0 where it didn't: `against` its target's defense, its own number to stay under, or, aimed at nobody, its roll's own. */
const wonBy = (made, against = null) => {
  const { result, under } = made.skill || {};
  const own = result && result.target !== null ? result.target : null;
  const [mine, theirs] = under ? [own, made.value] : [made.value, against ?? own];
  return Number.isFinite(mine) && Number.isFinite(theirs) ? Math.max(0, Math.floor(mine - theirs)) : 0;
};
/** The last HIT with a line, as its DAMAGE reads it: `hit` whether it hit who it was aimed at, null for nobody. */
const hitKept = (made, { hit = null, against = null } = {}) => {
  const { result } = made.skill || {};
  if (hit !== null) return { by: hit ? wonBy(made, against) : 0, why: hit ? 'target' : 'missed' };
  if (!result || result.target === null) return { by: 0, why: null };
  return result.success ? { by: wonBy(made), why: 'own' } : { by: 0, why: 'missed' };
};

module.exports = { hitSays, wonBy, hitKept, skillHitLabel, skillHitWorked, HIT_BY, HIT_BY_LABEL, MOST_PLUS, isSkillHit, skillHitOf, skillHitProblem, skillHitKept, countsDice, rollWithPlus, criticalSaid, loneDie, readsHitBy, withHitBy, hitBySaid, skillHitSaid, skillHitSample };
