// What a hit comes to on its target (8b5a; approved mockup docs/mockups/damage-pipeline.html, answers 2 and 3, 2026-11-23):
// each part of it resisted on its own ("1d8 SLASHING + 2d6 FIRE" on a fire-resistant target halves the fire only), by
// what the target's resistances come to for that part's type (choices.js resistancesOf: features, worn and installed
// things, conditions, the GM by hand, ALL counted on every type) and what that word WORKS OUT AS in the system: HALF
// rounded down, NONE, DOUBLE, or WORDS ONLY (taken as rolled, said). A part with no type, or two that cancel, is taken as
// rolled. WORK IT OUT off takes every part as rolled and still says what it would have met.
//
// Armor that takes damage off (armorTakes.js, 2026-12-29) stands before or after the resistances: what soaks first, then what comes off. A part
// that is `past` it (diceCriticals.js) meets neither.
//
// Pure: the parts as rolled (gearRolls.js), the target's worked resistances, the system's WORKS OUT AS and the table's
// WORK IT OUT in, what each part and the whole come to out.

const { guardWords } = require('./armorTakes');

const HOW = { half: (n) => Math.floor(n / 2), none: () => 0, double: (n) => n * 2, words: (n) => n };
const VERB = { resist: 'RESISTS', immune: 'IMMUNE TO', vulnerable: 'VULNERABLE TO' };
const WORKS_WORDS = { half: 'HALF', none: 'NONE', double: 'DOUBLE', words: 'WORDS ONLY' };

/**
 * `parts` [{ value, type?, label? }], `worked` { [type]: { kind } } as resistancesOf gives it, `rules` { worksOut, workOut }.
 * Returns { parts: [{ value, type, label, kind, works?, taken }], rolled, taken }: `kind` what met the part (null none, or
 * two that cancel), `works` what that did where it was worked out. `guard` (armorTakes.js guardOf) the target's armor: each part then says
 * `from` and `to`, what its resistance met and left, and `stopped` where armor took some of it; `armor` says it for the log, `spend` what it
 * used up, by the table's WORK IT OUT as resistances are.
 */
const damageTaken = (parts, worked, { worksOut, workOut }, guard = null) => {
  const out = (Array.isArray(parts) ? parts : []).map((p) => {
    const value = Math.max(0, Math.floor(Number(p && p.value) || 0));
    const kind = (p && worked && worked[p.type] && worked[p.type].kind) || null;
    const works = kind && workOut ? worksOut[kind] : null;
    return {
      value, type: (p && p.type) || null, label: (p && p.label) || null, kind,
      ...(works ? { works } : {}), ...(p && p.past ? { past: true } : {}),
      taken: works ? HOW[works](value) : value,
    };
  });
  const rolled = out.reduce((n, p) => n + p.value, 0);
  if (!guard) return { parts: out, rolled, taken: out.reduce((n, p) => n + p.taken, 0) };
  return { rolled, ...throughGuard(out, guard, workOut) };
};

const sum = (list) => list.reduce((n, v) => n + v, 0);
/** `amount` taken off `values`, the first and then the next, only where `may` says. */
const takenFrom = (values, amount, may = () => true) => {
  let left = amount;
  return values.map((v, i) => { const by = may(i) ? Math.min(v, left) : 0; left -= by; return v - by; });
};

/** A hit's parts through the target's armor: what soaks takes all it can, then what comes off once, before or after the resistances. */
const throughGuard = (parts, guard, workOut) => {
  const stands = (i) => !parts[i].past;
  const counts = (i) => stands(i) && !guard.not.has(parts[i].type);
  const resisted = (values) => values.map((v, i) => (parts[i].works ? HOW[parts[i].works](v) : v));
  // Never so much that less than AT LEAST gets through.
  const most = (values) => sum(values) - Math.min(sum(values), guard.least);
  const start = parts.map((p) => p.value);
  const soakedTo = workOut ? takenFrom(start, guard.soak, stands) : start;
  const met = guard.resistFirst ? resisted(soakedTo) : soakedTo;
  const past = workOut ? takenFrom(met, Math.min(guard.off, most(met)), counts) : met;
  const last = guard.resistFirst ? past : resisted(past);
  const from = guard.resistFirst ? soakedTo : past;
  const to = guard.resistFirst ? met : last;
  const said = guardWords(guard, {
    worked: workOut, soaked: sum(start) - sum(soakedTo), stopped: sum(met) - sum(past),
    held: guard.off > most(met) && sum(takenFrom(met, guard.off, counts)) < sum(past),
    past: sum(start.filter((_, i) => !stands(i))), met: met.some((v, i) => v > 0 && counts(i)), through: last.some((v, i) => v > 0 && counts(i)),
  });
  return {
    parts: parts.map((p, i) => ({ ...p, from: from[i], to: to[i], ...(soakedTo[i] !== start[i] || past[i] !== met[i] ? { stopped: true } : {}), taken: last[i] })),
    taken: sum(last), armor: { ...said, resistFirst: guard.resistFirst }, spend: said.spend,
  };
};

/**
 * What the log says a hit did, after the roll (8b5a): the target, each part a resistance met, "RESISTS FIRE: 4 → 2", or as
 * rolled where it is words only or not worked out, "RESISTS FIRE (TAKEN AS ROLLED)", then `notes`, then what it took last
 * (8b5c; the user, 2026-11-25: "the total damage at the end and highlighted"): "TAKES 7 OF 10", or "TAKES 10" where that is
 * all of it. `verb` WOULD TAKE where it isn't taken; `total` false leaves the number out, for players who aren't to know it.
 */
const takenWords = (targetName, taken, { verb = 'TAKES', total = true, notes = [], lead = [], of = taken.rolled } = {}) => {
  // One that armor stopped before it got there met no resistance.
  const met = taken.parts.filter((p) => p.kind && p.from !== 0);
  const { soaks = [], armor = [], wears = [], resistFirst = false } = taken.armor || {};
  const each = met.map((p) => {
    const what = `${VERB[p.kind]} ${String(p.label || p.type).toUpperCase()}`;
    return p.works && p.works !== 'words' ? `${what}: ${p.from ?? p.value} → ${p.to ?? p.taken}` : `${what} (TAKEN AS ROLLED)`;
  });
  // `lead` said before the resistances (SEND TO's SAVED: HALF, 8b7a); `of` what "OF m" says, the roll's total where halved.
  const took = total ? [`${verb} ${taken.taken}${taken.taken !== of ? ` OF ${of}` : ''}`] : [];
  // What it wore down comes last, once it was taken: a hit still waiting, or not taken, wears nothing.
  const worn = verb === 'TAKES' ? wears : [];
  return [String(targetName).toUpperCase(), ...lead, ...soaks, ...(resistFirst ? [...each, ...armor] : [...armor, ...each]), ...notes, ...took, ...worn].join(' · ');
};

/**
 * A hit as the players may know it (8b5c; the user, 2026-11-25: an NPC's resistances hidden until the GM reveals them):
 * `shown` the target's resistances as players see them (resistancesShown.js revealedOnly), or null where they see all (a
 * player's character). A part met by what they don't know is said as a plain part, and where that changed its number the
 * total is theirs no more (`total: false`). `armor` whether they know its armor: where they don't, nothing is said of it, and a part it
 * stopped some of is a plain one, as a resistance's numbers would tell it.
 */
const seenBy = (taken, shown, armor = false) => {
  if (!shown) return { taken, total: true };
  const { armor: said, spend, ...rest } = taken;
  let total = armor || !taken.parts.some((p) => p.stopped);
  const parts = taken.parts.map((p) => {
    if (p.stopped && !armor) { const { works, ...plain } = p; return { ...plain, kind: null }; }
    if (!p.kind || (shown[p.type] && shown[p.type].kind === p.kind)) return p;
    if (p.taken !== p.value) total = false;
    const { works, ...plain } = p;
    return { ...plain, kind: null };
  });
  return { taken: { ...rest, parts, ...(armor && said ? { armor: said } : {}) }, total };
};

/** Why a hit wasn't taken (8b5c), said before what it would take. */
const NOT_APPLIED = { off: 'NOT APPLIED: APPLY DAMAGE IS OFF', confirm: 'NOT APPLIED: APPLY DAMAGE IS CONFIRM' };

/**
 * What ends a built-in game's hit under APPLY DAMAGE OFF (8b5d; the user, 2026-11-25: "like custom systems"), after its
 * own working: " · NOT APPLIED: APPLY DAMAGE IS OFF · WOULD TAKE 4", the number the tray draws larger.
 */
const notTakenTail = (n) => ` · ${NOT_APPLIED.off} · WOULD TAKE ${Math.max(0, Math.floor(Number(n) || 0))}`;

module.exports = { damageTaken, takenWords, seenBy, notTakenTail, NOT_APPLIED, WORKS_WORDS };
