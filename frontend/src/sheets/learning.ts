// Learning spells under the feature that teaches them (9d4b1; approved mockup docs/mockups/learning-spells.html, 2026-12-09,
// all A): on the sheet's CHOICES and in the creator's class step, each unlocked feature with LEARNS SPELLS draws a picker:
// LEARNED 2 OF 3 and what it taught, FIND, a level filter, and the spells it offers with LEARN; one learned with × to take
// it back (the GM, or a player making their character); the next level's faint, "NOT YET: SPELLBOOK TEACHES UP TO 1ST",
// where the highest level grows. What it offers is the server's (backend learning.js learningsShown, under _worked.learns);
// this only lays it out. Pure, so LearnSpells.tsx only draws.

import type { ItemShown } from './gearItems';
import { levelWord, spellOfItem } from './casting';

/** One feature's learning as the server worked it out (backend learning.js learningsShown). */
export interface LearnWorked {
  feature: string; count: number; learned: string[]; left: number; classes: string[]; least: number; most: number | null;
  /** The spells it offers now, and those one level past its highest, coming. */
  offers: string[]; past: string[];
  /** CHANGE AT LEVEL UP (9d4b2): how many it taught may be traded at a level up; any where unsaid. */
  change?: 'any' | 'none' | number;
  /** MAY SWAP (2026-12-29): how many its class may give up at a level up, over all it taught, in place of `change`. */
  swaps?: { option: string; label: string; count: number };
  /** At LEVEL UP (9d4b2): the class it is a feature of, and whether it comes new with the level. */
  option?: string; fresh?: true;
  /** THE WHOLE LIST (9d4b3): every spell on its lists within its levels known (`learned`), nothing to pick; and ALWAYS PREPARED. */
  all?: true; always?: true;
  /** THESE SPELLS (2026-12-28): given by name, `all` too. */
  these?: true;
  /** PICK FROM SPELLS THEY KNOW (2026-12-29): it offers what is in their book, and one picked is only marked. */
  known?: true;
}
/** What a picker's row is: learned (take it back), on offer (LEARN), or not yet. */
export type LearnRowState = 'learned' | 'offer' | 'later';
export interface LearnRow { id: string; label: string; level: number; words: string; state: LearnRowState }

/** A spell's words in the picker: its level, then what it says or does (1ST · Three darts that never miss · 3d4 + 3). */
const wordsOf = (item: ItemShown, level: number): string => {
  const v = item.values ?? {};
  const damage = typeof v.damage === 'string' && v.damage.trim() ? v.damage.trim() : null;
  return [levelWord(level), item.description?.trim(), damage].filter(Boolean).join(' · ');
};

/** The picker's line over its rows: LEARNED 2 OF 3 · SPARK, MEND. */
export const learnedLine = (learn: LearnWorked, items: ItemShown[]): string => {
  const names = learn.learned.map((id) => (items.find((i) => i.id === id)?.label ?? id).toUpperCase());
  if (learn.these) return `GIVES ${names.join(', ') || 'NO SPELLS'} · ALWAYS PREPARED`;
  // Every spell of a whole list could be dozens: how many, all of them in the book.
  if (learn.all) return `KNOWS THE WHOLE LIST · ${learn.learned.length} ${learn.learned.length === 1 ? 'SPELL' : 'SPELLS'} IN THE BOOK${learn.always ? ' · ALWAYS PREPARED' : ''}`;
  return `${learn.known ? 'PICKED' : 'LEARNED'} ${learn.learned.length} OF ${learn.count}${names.length ? ` · ${names.join(', ')}` : ''}`;
};

/** Every row of a picker, by level then as the game lists them: what it taught, what it offers, and what is coming. */
export const learnRows = (learn: LearnWorked, items: ItemShown[]): LearnRow[] => {
  const state = (id: string): LearnRowState | null => (learn.learned.includes(id) ? 'learned' : learn.offers.includes(id) ? 'offer' : learn.past.includes(id) ? 'later' : null);
  return items.flatMap((item, at) => {
    const s = state(item.id);
    if (!s) return [];
    const level = spellOfItem(item).level;
    return [{ row: { id: item.id, label: item.label, level, words: wordsOf(item, level), state: s }, at }];
  }).sort((a, b) => a.row.level - b.row.level || a.at - b.at).map(({ row }) => row);
};

/** The levels a picker's filter offers: those of what it taught or offers, ANY first; none with only one level. */
export const learnLevels = (rows: LearnRow[]): number[] => {
  const levels = [...new Set(rows.filter((r) => r.state !== 'later').map((r) => r.level))].sort((a, b) => a - b);
  return levels.length > 1 ? levels : [];
};

/** The rows FIND and the level filter leave: every word somewhere in a row's name or words; `level` null for any. */
export const learnShown = (rows: LearnRow[], find: string, level: number | null): LearnRow[] => {
  const words = find.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((r) => (level === null || r.level === level) && words.every((w) => `${r.label} ${r.words}`.toLowerCase().includes(w)));
};

/** Why a spell coming isn't yet: NOT YET: SPELLBOOK TEACHES UP TO 1ST. */
export const notYetWords = (featureLabel: string, learn: LearnWorked): string =>
  `NOT YET: ${featureLabel.toUpperCase()} TEACHES UP TO ${learn.most === null ? 'ANY' : levelWord(learn.most)}`;

/** Whether a feature still owes spells a player can learn now: room left, and something on offer. */
export const owesLearning = (learn: LearnWorked | undefined): boolean => !!learn && learn.left > 0 && learn.offers.length > 0;
