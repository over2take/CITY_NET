import type { Increase } from './choices';
import type { Definition } from './systemsApi';
import { statGroups } from './statsRules';
import { rankListOf, type RankedStat } from './ranks';
import { findWords, textHasEvery } from './findWords';

// An INCREASE that leaves stats out, and one that trains what goes with the stat it raises (2026-12-29; approved mockup
// docs/mockups/spells-attacks-rerolls.html, part 6; backend increaseTrains.js), as the builder sets them. Pure.

/** The stats an increase is from, by id and name. */
const statsFrom = (def: Definition, inc: Increase) => statGroups(def).filter((g) => !inc.stats || g.id === inc.stats)
  .flatMap((g) => g.stats.filter((s) => !!s && typeof s.id === 'string')).map((s) => ({ id: s.id, label: s.label?.trim() || s.id }));

const SHOWN = 12;
/** What + STAT offers for BUT NOT: those it is from that aren't left out yet, by what is typed. */
export const statsToLeaveOut = (def: Definition, inc: Increase, find: string) => {
  const words = findWords(find);
  const left = statsFrom(def, inc).filter((s) => !inc.not?.includes(s.id) && textHasEvery(s.label.toLowerCase(), words));
  return { shown: left.slice(0, SHOWN), more: Math.max(0, left.length - SHOWN) };
};
/** The stats left out, by name; one gone from the game by its id. */
export const leftOutNames = (def: Definition, inc: Increase) => { const all = statsFrom(def, inc); return (inc.not ?? []).map((id) => all.find((s) => s.id === id) ?? { id, label: id }); };
export const withLeftOut = (inc: Increase, id: string, on: boolean): Increase => {
  const not = on ? [...new Set([...(inc.not ?? []), id])] : (inc.not ?? []).filter((x) => x !== id);
  return { ...inc, not: not.length ? not : undefined };
};

/** The groups with stats held as a rank and tied to another, each with the ranks above the lowest, by name. */
export const trainable = (def: Definition): { id: string; label: string; ranks: string[] }[] => statGroups(def).flatMap((g) => {
  const lists = g.stats.filter((s) => !!s && !!s.tie).map((s) => rankListOf(def, s as RankedStat)?.list ?? []).filter((l) => l.length > 1);
  if (!lists.length) return [];
  const longest = lists.reduce((a, b) => (b.length > a.length ? b : a));
  return [{ id: g.id, label: (g.label?.trim() || g.id).toUpperCase(), ranks: longest.slice(1).map((r) => r.name) }];
});
/** ALSO TRAINS in words: ALSO THE SAVES TIED TO IT, TO PROFICIENT. */
export const trainsWords = (def: Definition, inc: Increase): string => {
  if (!inc.trains) return '';
  const g = trainable(def).find((x) => x.id === inc.trains!.group);
  return `ALSO THE ${g?.label ?? inc.trains.group.toUpperCase()} TIED TO IT, TO ${(g?.ranks[inc.trains.step - 1] ?? `RANK ${inc.trains.step}`).toUpperCase()}`;
};
