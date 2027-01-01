// GIVES BACK, on a feature's uses (2026-12-29; approved mockup docs/mockups/features-and-dice.html, part 9): how many come back at
// the rest that refills them. ALL to start, stored as nothing; or SOME, an amount with dice in it ("1d6 + 1"), as a wand's charges do:
//
//   uses: { count: '7', refill: 'long_rest', back: '1d6 + 1' }
//
// ALSO AT (approved mockup docs/mockups/spells-attacks-rerolls.html, part 1, 2026-12-29): a second rest that gives them back too, ALL or
// SOME, as one back at a short rest and all of them at a long one. At a rest that is both, what REFILLED BY says:
//
//   uses: { count: '3', refill: 'long_rest', also: { rest: 'short_rest', back: '1' } }
//
// Only where a rest refills them. Pure: checked for CHOICES and ITEMS, read from their files' `back` column, and worked out by
// resting.js, which rolls it.
const { boxProblem } = require('./tierRolls');

const MOST = 200;

/** What is wrong with it, or null. */
const backProblem = (back, names) => {
  if (typeof back !== 'string' || !back.trim()) return 'How many come back, or leave it out for all of them';
  if (back.length > MOST) return `At most ${MOST} characters`;
  return boxProblem(back, names);
};

/** A feature's uses held to it, in the definition's check. */
const checkBack = (uses, where, problems, names) => {
  if (uses.back === undefined) return;
  if (typeof uses.refill !== 'string') { problems.push({ where, message: 'Only where a rest refills them' }); return; }
  const problem = backProblem(uses.back, names);
  if (problem) problems.push({ where, message: problem });
};

/** ALSO AT held to it: `rests` the ids of the system's. */
const checkAlso = (uses, where, problems, names, rests, keys) => {
  if (uses.also === undefined) return;
  const also = uses.also;
  if (!also || typeof also !== 'object' || Array.isArray(also)) { problems.push({ where, message: 'Must say which rest' }); return; }
  keys(also, new Set(['rest', 'back']), where, 'the other rest');
  if (typeof uses.refill !== 'string') problems.push({ where, message: 'Only where a rest refills them' });
  if (typeof also.rest !== 'string' || !rests.has(also.rest)) problems.push({ where: `${where}, rest`, message: 'Not one of this system\'s rests' });
  else if (also.rest === uses.refill) problems.push({ where: `${where}, rest`, message: 'Another rest than the one that refills them' });
  if (also.back === undefined) return;
  const problem = backProblem(also.back, names);
  if (problem) problems.push({ where: `${where}, gives back`, message: problem });
};

/**
 * A file's `back` cell on a feature: { back } as it will be, or { problem }. Empty leaves it as it is (`had`), - clears it; gone with the
 * rest that refilled them.
 */
const backFrom = (cell, had, refill, { clear, names }) => {
  if (!cell || cell === clear) return { back: cell === clear || typeof had !== 'string' ? null : had };
  if (!refill) return { problem: 'back needs a refill' };
  const problem = backProblem(cell, names);
  return problem ? { problem: `back: ${problem}` } : { back: cell };
};

/**
 * A file's `also` and `also back` cells on a feature: { also } as it will be (null for none), or { problem }. `rests` finds one by its
 * name (choicesImport.js refillsOf). Empty leaves it as it is, - clears it.
 */
const alsoFrom = (restCell, backCell, had, refill, { clear, names, rests }) => {
  const now = had && typeof had === 'object' && !Array.isArray(had) ? had : null;
  if (restCell === clear || (!restCell && !now)) return backCell && backCell !== clear ? { problem: 'also back needs an also' } : { also: null };
  // Gone with the rest that refilled them, unless the file says it again.
  if (!refill) return restCell ? { problem: 'also needs a refill' } : { also: null };
  const rest = restCell ? rests.find(restCell) : now.rest;
  if (!rest) return { problem: `also: "${restCell}" isn't one of this system's rests (${rests.names})` };
  if (rest === refill) return { problem: 'also is another rest than refill' };
  const back = backCell === clear ? null : backCell || (now && typeof now.back === 'string' ? now.back : null);
  const problem = back ? backProblem(back, names) : null;
  return problem ? { problem: `also back: ${problem}` } : { also: { rest, ...(back ? { back } : {}) } };
};
/** What changed of it, for a file's preview: [{ part, from, to }]. `said` names a rest. */
const alsoParts = (had, to) => {
  const [a, b] = [had || {}, to || {}];
  return [['also', 'rest'], ['also back', 'back']].filter(([, k]) => (a[k] || '') !== (b[k] || '')).map(([part, k]) => ({ part, from: a[k] || '', to: b[k] || '' }));
};

/** Uses as they are kept: what refills them, how many come back, and the other rest, only where they say. */
const usesMade = (count, refill, back, also) => ({ count, ...(refill ? { refill, ...(back ? { back } : {}), ...(also ? { also } : {}) } : {}) });

/** Whether one feature's uses (choices.js usesOf) come back at a rest, `ends` every rest it counts as; and how many do: `back`, or undefined for all. */
const comesBack = (u, ends) => (u.refill && ends.has(u.refill) ? { back: u.back } : u.also && ends.has(u.also.rest) ? { back: u.also.back } : null);

/**
 * One feature's uses after a rest that gives them back (`back`, comesBack's): how many are left, or null in a preview that waits on dice. `amountOf` works an
 * amount out. Never past the most, and an amount of 0 or less gives none.
 */
const leftAfter = (u, back, amountOf) => {
  if (!back) return u.max;
  const value = amountOf(back);
  return value === null ? null : Math.min(u.max, u.max - u.spent + Math.max(0, value));
};

module.exports = { checkBack, checkAlso, backFrom, alsoFrom, alsoParts, usesMade, comesBack, leftAfter };
