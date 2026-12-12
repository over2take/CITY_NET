// LEARNS SPELLS on a feature or an improvement, as the builder sets it (9d4c; approved mockups magic-pools, answer 12A, and
// learning-spells, all A, with the user's calls of 2026-12-09): how a feature teaches (PICK A NUMBER, or THE WHOLE LIST), how
// many, whose lists (none ticked, its own class's), between which levels (the highest a number or a formula), how many may
// change at a level up (ANY, UP TO n, NONE), and whether its spells are ALWAYS PREPARED. The server reads and checks it
// (backend learns.js); this writes it as it reads, and says it in words. Pure, so LearnsSpellsEditor.tsx only draws.

import type { Definition } from './systemsApi';
import { itemTypes, classesOf } from './itemTypes';

export interface LearnsSpells { count?: number; classes?: string[]; least?: number; most?: number | string; change?: 'any' | 'none' | number; all?: true; always?: true }
export const LEARN_LIMITS = { count: 20, level: 20 };
export type LearnWay = 'pick' | 'all';
export type ChangeWay = 'any' | 'upto' | 'none';

/** Whether a game has a type of spells to learn from (CAST FROM THE CASTING POOLS on one). */
export const hasSpells = (def: Definition): boolean => itemTypes(def).some((t) => t.cast === 'pools');

/** A new LEARNS SPELLS: two spells, 1st up to half the class's level (`level`, as a pool's presets read it: @mage_level). */
export const newLearns = (level: string): LearnsSpells => ({ count: 2, least: 1, most: `ceil(${level} / 2)` });

const whole = (n: number, least: number, most: number) => Math.max(least, Math.min(most, Math.trunc(n)));

/** How it teaches: a number picked, or the whole list (no count, nothing to change at a level up). */
export const wayOf = (l: LearnsSpells): LearnWay => (l.all ? 'all' : 'pick');
export const withWay = (l: LearnsSpells, way: LearnWay): LearnsSpells => {
  const { count, change, all, ...rest } = l;
  void count; void change; void all;
  return way === 'all' ? { ...rest, all: true } : { ...rest, count: l.count ?? 2, ...(l.change !== undefined ? { change: l.change } : {}) };
};

/** How many, held to 1 to 20. */
export const withCount = (l: LearnsSpells, n: number): LearnsSpells => (Number.isFinite(n) ? { ...l, count: whole(n, 1, LEARN_LIMITS.count) } : l);

/** A class ticked or not on FROM; none ticked, the key goes (its own class's list). */
export const withClass = (l: LearnsSpells, id: string, on: boolean): LearnsSpells => {
  const classes = on ? [...new Set([...(l.classes ?? []), id])] : (l.classes ?? []).filter((c) => c !== id);
  const { classes: was, ...rest } = l;
  void was;
  return classes.length ? { ...rest, classes } : rest;
};

/** The lowest level: 0 (a cantrip) to 20; blank, none said (0). */
export const withLeast = (l: LearnsSpells, typed: string): LearnsSpells => {
  const { least, ...rest } = l;
  void least;
  if (typed.trim() === '') return rest;
  const n = Number(typed);
  return Number.isFinite(n) ? { ...rest, least: whole(n, 0, LEARN_LIMITS.level) } : l;
};

/** The highest level: a whole number kept as one, anything else as a formula; blank, any. */
export const withMost = (l: LearnsSpells, typed: string): LearnsSpells => {
  const { most, ...rest } = l;
  void most;
  const t = typed.trim();
  if (!t) return rest;
  return { ...rest, most: /^\d+$/.test(t) ? whole(Number(t), 0, LEARN_LIMITS.level) : typed };
};
/** The highest level as its box shows it. */
export const mostText = (l: LearnsSpells): string => (l.most === undefined ? '' : String(l.most));

/** CHANGE AT LEVEL UP as the switch shows it, and as it is written: ANY (nothing kept), UP TO n, NONE. */
export const changeWayOf = (l: LearnsSpells): ChangeWay => (l.change === 'none' ? 'none' : typeof l.change === 'number' ? 'upto' : 'any');
export const withChange = (l: LearnsSpells, way: ChangeWay, n = 1): LearnsSpells => {
  const { change, ...rest } = l;
  void change;
  if (way === 'any') return rest;
  return { ...rest, change: way === 'none' ? 'none' : whole(n, 1, LEARN_LIMITS.count) };
};

/** ALWAYS PREPARED on or off. */
export const withAlways = (l: LearnsSpells, on: boolean): LearnsSpells => {
  const { always, ...rest } = l;
  void always;
  return on ? { ...rest, always: true } : rest;
};

const ordinal = (n: number) => (n === 0 ? 'cantrips' : `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`);

/**
 * What it does, in words: "Teaches 2 spells from its own class's list (MAGE), 1st up to ceil(@mage_level / 2); at a level up,
 * any may change." `own` what none ticked means here: "its own class's list (MAGE)", "each class's own list" or "every list".
 */
export const learnsWords = (def: Definition, l: LearnsSpells, own: string): string => {
  const names = classesOf(def);
  const from = l.classes?.length ? `the ${l.classes.map((id) => (names.find((c) => c.id === id)?.label ?? id).toUpperCase()).join(', ')} list${l.classes.length > 1 ? 's' : ''}`
    : own;
  const least = l.least ?? 0;
  const levels = l.most === undefined ? `${ordinal(least)} and up` : String(l.most) === String(least) ? `${ordinal(least)} only` : `${ordinal(least)} up to ${typeof l.most === 'number' ? ordinal(l.most) : l.most}`;
  const what = l.all ? `Gives the whole of ${from}, ${levels}, nothing to pick` : `Teaches ${l.count ?? 1} ${(l.count ?? 1) === 1 ? 'spell' : 'spells'} from ${from}, ${levels}`;
  const change = l.all ? '' : l.change === 'none' ? '; kept as learned at a level up' : typeof l.change === 'number' ? `; at a level up, up to ${l.change} may change` : '; at a level up, any may change';
  return `${what}${change}${l.always ? '. ALWAYS PREPARED: ready without preparing, not counted.' : '.'}`;
};
