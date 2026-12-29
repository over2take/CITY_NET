// A roll rolled again, or added to, after it is seen (2026-12-29; approved mockup docs/mockups/spells-attacks-rerolls.html, part 14, answer 6A):
// what a feature OFFERS on a roll (rollAgain.js), taken by whoever made it, on their last one, for one use of the feature, each feature once.
//
// A roll made keeps how it was made: `remake(rng, { terms, verb })`, the same roll off the sheet as it was before it, so its changes, luck and
// conditions are in it and never paid twice; and `draws`, what its dice drew, so a die added falls on the same dice. Shared by the table's
// socket and TRY IT. Pure: the sheet as it is now is handed in, and the sheet to store comes back.

const { payFor } = require('./featureCost');
const { rollAmount } = require('./tierRolls');

/** A source of dice that keeps what it gave. */
const keeping = (rng) => { const draws = []; return { draws, rng: () => { const n = rng(); draws.push(n); return n; } }; };
/** One that gives those again, then goes on. */
const replaying = (draws, rng) => { let i = 0; return () => { i += 1; return i <= draws.length ? draws[i - 1] : rng(); }; };

const nameOf = (f) => (typeof f.label === 'string' && f.label.trim() ? f.label.trim() : f.id);
const hadBy = (definition, sheet, id) => require('./choices').featuresHad(definition, sheet).find((f) => f.id === id);
/** A roll's total: a field's, or a gear line's. */
const totalOf = (made) => made.total ?? made.value;

/** A roll just made, kept to be taken again: null where nothing is offered on it. */
const keptRoll = (made, remake, draws) => (Array.isArray(made.offers) && made.offers.length ? { made, remake, draws, terms: [], taken: [] } : null);

/** What dice typed on a feature read on this sheet: the values, and which names the game has. */
const readBy = (definition, sheet) => {
  const { effectiveData, namesOf } = require('./choices');
  return [effectiveData(definition, sheet), { known: (n) => namesOf(definition).has(n), refused: (n) => `@${n} isn't one of this system's names` }];
};

/**
 * What a kept roll's roller is offered now, [{ feature, label, does, left }]: what isn't taken yet and `sheet`, as it is now, can pay for. A die added is said as it would fall now, "1d8", whatever the formula that picks it.
 */
const offersShown = (definition, sheet, last) => {
  if (!last) return [];
  const uses = require('./choices').usesOf(definition, sheet);
  return last.made.offers.filter((o) => !last.taken.includes(o.feature)).flatMap((o) => {
    const f = hadBy(definition, sheet, o.feature);
    if (!f || !payFor(definition, sheet, f).ok) return [];
    const from = uses.find((u) => u.feature.id === (f.spends ? f.spends.feature : f.id));
    return [{ feature: f.id, label: nameOf(f), does: o.does, ...(o.add ? { add: require('./gearRolls').shortOf(o.add, ...readBy(definition, sheet)) } : {}), left: from.max - from.spent }];
  });
};

/**
 * One taken on the `last` roll kept. Gives { ok: true, data, last, made, counts, words, extra? }: `data` the sheet paid, `last` as it is
 * kept now, `made` the roll to say, `counts` whether it is the one that stands, `words` what its line ends with, and `extra` the dice added,
 * where it adds some. Or { ok: false, error }, nothing rolled and nothing paid.
 */
const takeOffer = (definition, sheet, last, featureId, rng) => {
  const offer = last && !last.taken.includes(featureId) ? last.made.offers.find((o) => o.feature === featureId) : null;
  const feature = offer && hadBy(definition, sheet, featureId);
  if (!feature) return { ok: false, error: 'That isn\'t offered on this roll any more' };
  const paid = payFor(definition, sheet, feature);
  if (!paid.ok) return paid;
  const name = nameOf(feature).toUpperCase();
  const taken = [...last.taken, featureId];
  if (offer.does === 'die') {
    const extra = rollAmount(offer.add, ...readBy(definition, sheet), rng);
    if (!('value' in extra)) return { ok: false, error: extra.error || 'Nothing to roll' };
    const terms = [...last.terms, { label: name, amount: extra.value }];
    const made = last.remake(replaying(last.draws, rng), { terms, verb: `added ${name} to` });
    return made.ok ? { ok: true, data: paid.data, last: { ...last, made, terms, taken }, made, counts: true, words: [paid.paid], extra } : made;
  }
  const source = keeping(rng);
  const made = last.remake(source.rng, { terms: last.terms, verb: `rolled again, ${name}:` });
  if (!made.ok) return made;
  const [was, now] = [totalOf(last.made), totalOf(made)];
  const counts = !(offer.better && (offer.under ? was < now : was > now));
  return {
    ok: true, data: paid.data, made, counts, last: { ...last, ...(counts ? { made, draws: source.draws } : {}), taken },
    words: [...(counts ? [] : [`KEPT ${was}`]), paid.paid],
  };
};

/** The last roll each person made that something is offered on, by who they are: gone once they roll anything else. Each kept under a number of its own. */
const createLastRolls = () => {
  const byPerson = new Map();
  let n = 0;
  return {
    /** `last` kept as theirs, or none: its number. */
    keep(user, last) {
      if (!last) { byPerson.delete(user); return null; }
      n += 1;
      byPerson.set(user, { ...last, id: n, told: null });
      return n;
    },
    /** Theirs, where it is still the one numbered `id`. */
    of(user, id) { const last = byPerson.get(user); return last && last.id === id ? last : null; },
    /** The line of the log it is on, `line` its number there, and what it offers, for a tray opened after it was made. */
    told(user, offering, line) { const last = offering && this.of(user, offering.offer.id); if (last) last.told = { line, offer: offering.offer }; },
    /** What the line numbered `line` still offers `user`, or null. */
    on(user, line) { const last = byPerson.get(user); return last && last.told && last.told.line === line ? last.told.offer : null; },
    drop(user) { byPerson.delete(user); },
  };
};

/** The dice added, as the tray throws them: those alone, the roll's own having landed. */
const extraHeard = (heard, extra) => ({ ...heard, results: extra.dice.flatMap((d) => d.rolls), diceSides: extra.dice.flatMap((d) => d.rolls.map(() => d.sides)), modifiers: [] });

module.exports = { createLastRolls, keeping, replaying, keptRoll, offersShown, takeOffer, extraHeard };
