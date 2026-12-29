// GIVES BACK, on a feature's uses (2026-12-29; approved mockup docs/mockups/features-and-dice.html, part 9): how many come back at
// the rest that refills them. ALL to start, stored as nothing; or SOME, an amount with dice in it ("1d6 + 1"), as a wand's charges do:
//
//   uses: { count: '7', refill: 'long_rest', back: '1d6 + 1' }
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

/** Uses as they are kept: what refills them, and how many come back, only where they say. */
const usesMade = (count, refill, back) => ({ count, ...(refill ? { refill, ...(back ? { back } : {}) } : {}) });

/**
 * One feature's uses after a rest that refills them: how many are left, or null in a preview that waits on dice. `amountOf` works an
 * amount out. Never past the most, and an amount of 0 or less gives none.
 */
const leftAfter = (u, amountOf) => {
  if (!u.back) return u.max;
  const value = amountOf(u.back);
  return value === null ? null : Math.min(u.max, u.max - u.spent + Math.max(0, value));
};

module.exports = { checkBack, backFrom, usesMade, leftAfter };
