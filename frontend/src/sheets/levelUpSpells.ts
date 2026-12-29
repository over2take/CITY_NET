// LEVEL_UP.EXE's SPELLS step as logic (9d4b2b; approved mockup docs/mockups/learning-spells.html, section 4, and the user's calls of
// 2026-12-09): each feature that teaches spells, as it stands at the new level (backend levelUp.js nextLearnings, under
// _worked.levelLearns), its whole list ticked: what it taught, what it offers now, the next level faint. The player unticks
// old and ticks new, to its count, within its CHANGE AT LEVEL UP (any, none, or up to a number; the GM past it), then
// confirms: KEEP MY SPELLS, or CONFIRM THESE CHANGES. FINISH waits for each confirm. A feature with nothing to decide (NONE,
// nothing new to learn) is skipped, and with none left the step isn't there. Pure, so LevelUpSpells.tsx only draws.

import type { LearnWorked } from './learning';

/** The ticked lists, by feature: what each should know after FINISH (sent with 'up', kept with 'place'). */
export type SpellsTicked = Record<string, string[]>;

/** How many of what it taught a feature may give up at this level: none, a number, or any. */
export const mayGiveUp = (learn: LearnWorked, gm: boolean): number => (gm ? Infinity : learn.change === 'none' ? 0 : learn.swaps ? learn.swaps.count
  : learn.change === undefined || learn.change === 'any' ? Infinity : learn.change);

/** What a class that MAY SWAP so many has swapped in all, at these ticks: 1 OF 1; null for a feature that says for itself. */
export const swappedIn = (learns: LearnWorked[], kept: SpellsTicked | undefined, learn: LearnWorked): { out: number; of: number; label: string } | null => {
  const by = learn.swaps;
  if (!by) return null;
  const out = learns.filter((l) => l.swaps?.option === by.option).reduce((n, l) => { const t = tickedOf(l, kept); return n + l.learned.filter((id) => !t.includes(id)).length; }, 0);
  return { out, of: by.count, label: by.label };
};

/** Whether a feature asks anything at this level: something new to learn, or what it taught may change. */
export const asksAtLevelUp = (learn: LearnWorked, gm = false): boolean => {
  const canLearn = learn.left > 0 && learn.offers.length > 0;
  const canChange = mayGiveUp(learn, gm) > 0 && learn.learned.length > 0 && learn.offers.length > 0;
  return canLearn || canChange;
};

/** The features the SPELLS step shows; none, and the step isn't there. */
export const spellSteps = (levelLearns: LearnWorked[], gm = false): LearnWorked[] => levelLearns.filter((l) => asksAtLevelUp(l, gm));

/** A feature's ticked list: as the place kept it, else what it taught. */
export const tickedOf = (learn: LearnWorked, kept: SpellsTicked | undefined): string[] => kept?.[learn.feature] ?? learn.learned;

/** How many it can know after FINISH: its count, or all it taught and offers where that is fewer. */
export const wantedOf = (learn: LearnWorked): number => Math.min(learn.count, new Set([...learn.learned, ...learn.offers]).size);

/** What the ticks come to: given up, new, whether it is full, and the line over the list. */
export interface TickState { out: string[]; inn: string[]; full: boolean; changed: boolean; line: string }
export const tickState = (learn: LearnWorked, ticked: string[], names: (id: string) => string): TickState => {
  const out = learn.learned.filter((id) => !ticked.includes(id));
  const inn = ticked.filter((id) => !learn.learned.includes(id));
  const say = (ids: string[]) => ids.map((id) => names(id).toUpperCase()).join(', ');
  const line = `${learn.known ? 'PICKED' : 'KNOWN'} ${ticked.length} OF ${learn.count}${out.length ? ` · OUT: ${say(out)}` : ''}${inn.length ? ` · IN: ${say(inn)}` : ''}`;
  return { out, inn, full: ticked.length >= wantedOf(learn), changed: out.length > 0 || inn.length > 0, line };
};

/** Whether a row's box may be clicked, and if not why: unticking what it taught within its change, ticking to its count. */
export const canToggle = (learn: LearnWorked, ticked: string[], id: string, gm: boolean, swapped: ReturnType<typeof swappedIn> = null): { ok: boolean; why?: string } => {
  if (ticked.includes(id)) {
    // A new one ticked can always go back.
    if (!learn.learned.includes(id)) return { ok: true };
    const allowed = mayGiveUp(learn, gm);
    const out = swapped ? swapped.out : learn.learned.filter((x) => !ticked.includes(x)).length;
    if (allowed === 0) return { ok: false, why: 'This class keeps what it learned' };
    if (out >= allowed) return { ok: false, why: swapped ? `${swapped.label} may swap ${allowed} at a level up, from all it taught: put one back first` : `${allowed} may change at a level up: put one back first` };
    return { ok: true };
  }
  if (!learn.offers.includes(id) && !learn.learned.includes(id)) return { ok: false };
  if (ticked.length >= learn.count) return { ok: false, why: `${learn.count} ${learn.known ? 'picked' : 'known'}: untick one first` };
  return { ok: true };
};

/** A box clicked: in or out of the list. */
export const withToggled = (ticked: string[], id: string): string[] => (ticked.includes(id) ? ticked.filter((x) => x !== id) : [...ticked, id]);

/** The confirm's words: KEEP MY SPELLS with nothing changed, CONFIRM THESE CHANGES with something. */
export const confirmWords = (state: TickState): string => (state.changed ? '✓ CONFIRM THESE CHANGES' : '✓ KEEP MY SPELLS');

/** What FINISH sends: each shown feature's ticked list. */
export const spellsToSend = (shown: LearnWorked[], kept: SpellsTicked | undefined): SpellsTicked =>
  Object.fromEntries(shown.map((l) => [l.feature, tickedOf(l, kept)]));
