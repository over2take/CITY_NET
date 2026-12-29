// SHOW WHAT EACH ROLLS, on a group of stats (2026-12-29; backend rollTotals.js): what a stat adds to its one roll comes worked out on the
// sheet, under _worked.rolls, and is said by its ROLL. Here only read, and the group's switch kept.
import type { Definition } from './systemsApi';
import type { SheetData } from './types';
import { statGroups, type StatGroup } from './statsRules';

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** What a stat adds to its roll as the sheet says it, "+7" or "-1"; or null where the game doesn't show it. */
export const rollTotal = (data: SheetData, statId: string): string | null => {
  const worked: unknown = data._worked;
  const n = isObject(worked) && isObject(worked.rolls) ? worked.rolls[statId] : undefined;
  return typeof n === 'number' && Number.isFinite(n) ? `${n < 0 ? '-' : '+'}${Math.abs(Math.round(n * 100) / 100)}` : null;
};

/** Whether a group shows it. */
export const showsRolls = (g: StatGroup): boolean => (g as StatGroup & { rolls?: unknown }).rolls === true;

/** The definition with it switched for a group; off stores nothing. */
export const withShowsRolls = (def: Definition, groupId: string, on: boolean): Definition => ({
  ...def,
  stats: statGroups(def).map((g) => {
    if (g.id !== groupId) return g;
    const next: StatGroup & { rolls?: unknown } = { ...g, rolls: true };
    if (!on) delete next.rolls;
    return next;
  }),
});
