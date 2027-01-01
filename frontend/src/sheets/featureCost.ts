import { levelWord, type PoolWorked } from './casting';
import type { FeatureShown, Worked } from './choicesShown';

// What using a feature costs where it isn't its own uses (2026-12-28; approved mockup docs/mockups/features-and-dice.html, part 2; backend
// featureCost.js): another feature's uses, so many of them, or a slot of a casting pool at a level or higher, the player picking which. One where THEY PICK spends as many as they say when they press it (2026-12-29). The
// server checks and pays; this says it, and offers what it would take.

/** What a feature spends, as the server shows it. */
export type SpendsShown = { feature: string; label: string; count: number; /** As many as they pick, from `count` (2026-12-29). */ pick?: true } | { slot: number };
/** The slot picked to pay with, as the server takes it. */
export interface SlotPaid { pool?: string; level?: number; /** How many uses, where they pick. */ spent?: number }
/** What it costs on this character: in words, why it can't be paid (null where it can), the slots that could where it takes one, and the fewest and most where they pick how many. */
export interface FeatureCost { words: string; short: string | null; ways?: { label: string; pays: SlotPaid }[]; pick?: { least: number; most: number; label: string } }

/** 1 FOCUS, 2 FOCUS, A SLOT, A SLOT OF 2ND LEVEL OR HIGHER. */
export const spendsWords = (s: SpendsShown): string => ('slot' in s ? `A SLOT${s.slot > 1 ? ` OF ${levelWord(s.slot)} LEVEL OR HIGHER` : ''}` : `${s.count}${s.pick ? ' OR MORE' : ''} ${s.label.toUpperCase()}`);

/** What a feature costs, or null for one that spends its own uses or nothing. */
export const costOn = (f: FeatureShown, worked: Worked, pools: PoolWorked[]): FeatureCost | null => {
  const s = f.spends;
  if (!s) return null;
  const words = spendsWords(s);
  if (!('slot' in s)) {
    const use = worked.uses[s.feature];
    const left = use ? use.max - use.spent : 0;
    if (s.pick && left >= s.count) {
      const most = Math.min(left, worked.spendsMost[f.id] ?? 0);
      return most < s.count ? { words, short: 'Not yet' } : { words, short: null, pick: { least: s.count, most, label: s.label.toUpperCase() } };
    }
    return { words, short: left >= s.count ? null : left > 0 ? `Only ${left} ${s.label.toUpperCase()} left` : `No ${s.label.toUpperCase()} left` };
  }
  const ways = pools.flatMap((p): NonNullable<FeatureCost['ways']> => {
    const slots = p.shape === 'level' ? p.levels ?? [] : p.shape === 'one' ? [{ level: p.at ?? 1, max: p.max ?? 0, spent: p.spent ?? 0 }] : [];
    return slots.filter((l) => l.level >= s.slot && l.max > l.spent)
      .map((l) => ({ label: `${p.name.toUpperCase()} · ${levelWord(l.level)} (${l.max - l.spent} LEFT)`, pays: { pool: p.feature, ...(p.shape === 'level' ? { level: l.level } : {}) } }));
  });
  return { words, ways, short: ways.length ? null : 'No slot left that high' };
};
