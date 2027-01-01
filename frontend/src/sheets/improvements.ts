// The builder's improvements as logic (8L2a; approved mockup docs/mockups/feature-at-levels.html, 2026-12-02): made once on
// LEVELS (an Ability Score Improvement, boosts, a talent), giving POINTS, A PICK or POINTS OR A PICK, their levels set ON EACH
// CLASS (each class's row on CHOICES, under HIT DIE) or ONE FOR ALL by character level. Pure, so the pages only draw it.
// The server's copy is backend systemBuilder/improvements.js; levelsAt is held to it by the test.

import type { Definition } from './systemsApi';
import { choiceLists, featureList, kindsOf, levelOf, pickedOf, takenIds, NEW_INCREASE, type ChoiceList, type Feature, type FeatureKind, type Increase, type LevelsAt } from './choices';
import { idFor } from './setup';
import type { LearnsSpells } from './learnsSpells';

export type { LevelsAt };
export type Gives = 'points' | 'pick' | 'either';
export type ImprovementOn = 'class' | 'all';
export interface Improvement {
  id: string; label: string; text?: string; increase?: Increase; choice?: string; choice_count?: number; on?: ImprovementOn; at?: LevelsAt;
  /** LEARNS SPELLS on each copy (9d4a; set here 9d4c): as a feature's, sheets/learnsSpells.ts. */
  learns?: LearnsSpells;
  /** The ids of the copies it was turned from (8L4), by class and level, kept for the sheets that hold them. */
  was?: Record<string, Record<string, string>>;
}

export const LIMITS = { improvements: 30, level: 30, label: 40 };

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const whole = (v: unknown, least: number, most: number): v is number => Number.isInteger(v) && (v as number) >= least && (v as number) <= most;
const levelsOf = (def: Definition): Obj => (isObject(def.levels) ? def.levels as Obj : {});

/** A definition's improvements, those well formed enough to show. */
export const improvementsOf = (def: Definition): Improvement[] => (Array.isArray(levelsOf(def).improvements) ? levelsOf(def).improvements as unknown[] : [])
  .filter((i): i is Obj => isObject(i) && typeof i.id === 'string')
  .map((i) => ({ ...i, id: i.id as string, label: typeof i.label === 'string' ? i.label : '' }) as Improvement);

/** Where an improvement's levels are set: on each class, as when it says nothing, or one for all. */
export const onOf = (imp: Improvement): ImprovementOn => (imp.on === 'all' ? 'all' : 'class');

/** What it gives: a pick, the points, or the points with a pick instead (OR INSTEAD). */
export const givesOf = (imp: Improvement): Gives => (imp.choice ? 'pick' : imp.increase?.instead ? 'either' : 'points');

/** The levels a placement names, low to high, each once (backend improvements.js levelsAt). */
export const levelsAt = (at: unknown, top = LIMITS.level): number[] => {
  if (Array.isArray(at)) return [...new Set(at.filter((n) => whole(n, 1, top)))].sort((a, b) => a - b);
  if (!isObject(at) || !whole(at.every, 1, LIMITS.level) || !whole(at.from, 1, LIMITS.level)) return [];
  const out: number[] = [];
  for (let n = at.from; n <= top; n += at.every) out.push(n);
  return out;
};

/** LISTED as typed, read: whole levels from 1 to 30 wherever they stand among commas and spaces. */
export const parseLevels = (text: string): number[] => [...new Set((text.match(/\d+/g) ?? []).map(Number).filter((n) => whole(n, 1, LIMITS.level)))].sort((a, b) => a - b);

/** A list of levels in words: 4, 8 and 12. */
const and = (xs: number[]): string => (xs.length < 2 ? String(xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** A placement in words, up to the highest level: "At levels 4, 8 and 12: 3 times by level 20." */
export const atWords = (at: unknown, top: number, whose = ''): string => {
  const ls = levelsAt(at, top);
  if (!ls.length) return isObject(at) && whole(at.from, 1, LIMITS.level) && at.from > top ? `From level ${at.from}: past the highest level, ${top}.` : 'No levels yet.';
  const lead = isObject(at) ? `Every ${at.every === 1 ? 'level' : `${at.every} levels`} from ${whose}level ${at.from}` : `At ${whose}level${ls.length > 1 ? 's' : ''} ${and(ls)}`;
  return ls.length === 1 && !isObject(at) ? `${lead}, once.` : `${lead}: ${ls.length} ${ls.length === 1 ? 'time' : 'times'} by level ${top}${isObject(at) ? ` (${and(ls)})` : ''}.`;
};

/** What it gives in words, as the section says under it. */
export const givesWords = (def: Definition, imp: Improvement, groups: { id: string; label: string }[]): string => {
  const list = (id?: string) => choiceLists(def).find((c) => c.id === id);
  const one = (id?: string) => (list(id)?.one || id || 'nothing').trim();
  if (givesOf(imp) === 'pick') return `${imp.choice_count && imp.choice_count > 1 ? `${imp.choice_count} picks` : 'A pick'} from ${(list(imp.choice)?.many || imp.choice || 'a list').trim()}.`;
  const inc = imp.increase ?? NEW_INCREASE;
  const most = inc.most ?? inc.points;
  const group = groups.find((g) => g.id === inc.stats);
  return `${inc.points} ${inc.points === 1 ? 'point' : 'points'} across ${group ? group.label[0] + group.label.slice(1).toLowerCase() : 'any stat'}${most < inc.points ? `, at most ${most} on one` : ''}${inc.cap === undefined ? '' : `, up to ${inc.cap}`}${inc.instead ? `, or a ${one(inc.instead)} instead` : ''}.`;
};

/** The lists an improvement may give a pick from: any without levels of its own (a class's would loop). */
export const pickLists = (def: Definition): ChoiceList[] => choiceLists(def).filter((c) => c.levelled !== true);
/** Whether a list gives a pick here: one picked on its own never does (picked THROUGH FEATURES or BOTH). */
export const picksHere = (c: ChoiceList): boolean => pickedOf(c) === 'features' || pickedOf(c) === 'both';

/** The classes: the options of a levelled list, each with its list. */
export const classesOf = (def: Definition): { list: ChoiceList; option: ChoiceList['options'][number] }[] =>
  choiceLists(def).filter((c) => c.levelled === true).flatMap((list) => list.options.map((option) => ({ list, option })));

/** Where a class places an improvement: its levels, or null for none. */
export const classLevels = (option: ChoiceList['options'][number], impId: string): LevelsAt | null => {
  const placed = isObject(option.improvements) ? (option.improvements as Obj)[impId] : undefined;
  return Array.isArray(placed) || isObject(placed) ? placed as LevelsAt : null;
};

/** The improvements a class places, ON EACH CLASS. */
export const classImprovements = (def: Definition): Improvement[] => improvementsOf(def).filter((i) => onOf(i) === 'class');

/**
 * A class's improvements in one cell of CHOICES' files (8L2b; backend improvements.js improvementsText, held equal by a test):
 * "Ability Score Improvement: 4 8 12 16 19; Talent: every 2 from 2", in the order LEVELS has them.
 */
export const improvementsText = (def: Definition, placed: unknown): string => classImprovements(def)
  .filter((i) => isObject(placed) && placed[i.id] !== undefined)
  .map((i) => {
    const at = (placed as Obj)[i.id];
    return `${i.label || i.id}: ${Array.isArray(at) ? at.join(' ') : isObject(at) ? `every ${at.every} from ${at.from}` : ''}`;
  }).join('; ');

/** Each class's levels for an improvement ON EACH CLASS, in words: FIGHTER 4 6 8 · ROGUE 4 8 10. */
export const eachClassWords = (def: Definition, imp: Improvement, top: number): string => {
  const placed = classesOf(def).map(({ option }) => ({ name: (option.label || option.id).toUpperCase(), ls: levelsAt(classLevels(option, imp.id), top) })).filter((c) => c.ls.length);
  return placed.length ? placed.map((c) => `${c.name} ${c.ls.join(' ')}`).join(' · ') : 'No class places it yet: set its levels on each class on CHOICES, under HIT DIE.';
};

const withImprovements = (def: Definition, imps: Improvement[]): Definition => {
  const levels: Obj = { ...levelsOf(def) };
  if (imps.length) levels.improvements = imps; else delete levels.improvements;
  const next: Definition = { ...def };
  if (Object.keys(levels).length) next.levels = levels; else delete next.levels;
  return next;
};

/** A new improvement: D&D's, 2 points with at most 2 on one, ON EACH CLASS. Null at the most. */
export const withNewImprovement = (def: Definition): { definition: Definition; id: string } | null => {
  const imps = improvementsOf(def);
  if (imps.length >= LIMITS.improvements) return null;
  const id = idFor('improvement', [...takenIds(def), ...imps.map((i) => i.id)]);
  return { definition: withImprovements(def, [...imps, { id, label: 'IMPROVEMENT', increase: { ...NEW_INCREASE } }]), id };
};

/** One improvement changed; its id stays. ON EACH CLASS keeps no levels of its own; ONE FOR ALL starts at every 4 from 4. */
export const withImprovement = (def: Definition, id: string, patch: Partial<Omit<Improvement, 'id'>>): Definition =>
  withImprovements(def, improvementsOf(def).map((imp) => {
    if (imp.id !== id) return imp;
    const next = { ...imp, ...patch };
    if (onOf(next) === 'class') { delete next.at; delete next.on; } else if (next.at === undefined) next.at = { every: 4, from: 4 };
    if (!next.text) delete next.text;
    if (!next.learns) delete next.learns;
    return next;
  }));

/** What it gives switched: the points kept for POINTS OR A PICK, the first list that gives a pick offered. */
export const withGives = (def: Definition, id: string, gives: Gives): Definition => {
  const imp = improvementsOf(def).find((i) => i.id === id);
  if (!imp) return def;
  const list = imp.choice ?? imp.increase?.instead ?? pickLists(def).find(picksHere)?.id ?? pickLists(def)[0]?.id;
  const inc = { ...(imp.increase ?? NEW_INCREASE) };
  delete inc.instead;
  const rest: Improvement = { ...imp };
  delete rest.choice; delete rest.choice_count; delete rest.increase;
  const next: Improvement = gives === 'pick' ? { ...rest, ...(list ? { choice: list } : {}) }
    : gives === 'either' ? { ...rest, increase: { ...inc, ...(list ? { instead: list } : {}) } } : { ...rest, increase: inc };
  return withImprovements(def, improvementsOf(def).map((i) => (i.id === id ? next : i)));
};

/** Without one improvement, and every class's levels for it. */
export const withoutImprovement = (def: Definition, id: string): Definition => {
  const lists = choiceLists(def).map((c) => (c.levelled !== true ? c : {
    ...c, options: c.options.map((o) => (classLevels(o, id) === null ? o : withPlacement(o, id, null))),
  }));
  return withImprovements({ ...def, ...(Array.isArray(def.choices) ? { choices: lists } : {}) }, improvementsOf(def).filter((i) => i.id !== id));
};

const withPlacement = <O extends ChoiceList['options'][number]>(option: O, impId: string, at: LevelsAt | null): O => {
  const placed: Record<string, LevelsAt> = { ...(isObject(option.improvements) ? option.improvements as Record<string, LevelsAt> : {}) };
  if (at === null) delete placed[impId]; else placed[impId] = at;
  const next = { ...option };
  if (Object.keys(placed).length) next.improvements = placed; else delete next.improvements;
  return next;
};

/** A class's levels for an improvement set, or taken off with null. */
export const withClassLevels = (def: Definition, listId: string, optionId: string, impId: string, at: LevelsAt | null): Definition => ({
  ...def,
  choices: choiceLists(def).map((c) => (c.id !== listId ? c : { ...c, options: c.options.map((o) => (o.id === optionId ? withPlacement(o, impId, at) : o)) })),
});

// TURN INTO AN IMPROVEMENT (8L4; approved mockup feature-at-levels, section 2B): copies of one feature with an INCREASE, a class's
// at each level, made one improvement ON EACH CLASS at those levels. Each copy's id is kept by class and level (was), so the time
// there runs under it on the server and every point spent and feat picked on a sheet stays where it is: nothing on a sheet is
// written. A copy with another increase, or more than its increase, is left as it is, and said.

/** A copy found: where it is, and its level. */
export interface Copy { list: string; option: string; name: string; feature: string; at: number }
/** One left as it is: where, and why. */
export interface Left { name: string; at: number; why: string }

const ALSO: Partial<Record<FeatureKind, string>> = { modifier: 'modifiers', resistance: 'resistances', uses: 'uses', spends: 'what it spends', putsOn: 'the condition it puts on', healing: 'healing', pool: 'a casting pool', roll: 'rolls', change: 'roll changes', choice: 'a list it opens' };
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** An increase as it counts, what it says nothing about filled in, to compare two. */
const increaseKey = (inc: Increase | undefined) => (inc ? JSON.stringify([inc.points, inc.most ?? inc.points, inc.stats ?? '', [...(inc.not ?? [])].sort(), inc.trains?.group ?? '', inc.trains?.step ?? 0, inc.cap ?? null, inc.instead ?? '']) : '');

/** The copies a feature has across the classes: those turned, and those left with why. Null for a feature that is no class's increase. */
export const copiesOf = (def: Definition, featureId: string): { feature: Feature; turned: Copy[]; left: Left[] } | null => {
  const all = classesOf(def).flatMap(({ list, option }) => featureList(option).map((f) => ({ list: list.id, option: option.id, name: (option.label || option.id).toUpperCase(), f })));
  const own = all.find((c) => c.f.id === featureId);
  if (!own || !own.f.increase) return null;
  const turned: Copy[] = [];
  const left: Left[] = [];
  for (const c of all.filter((x) => sameName(x.f.label, own.f.label))) {
    const at = levelOf(c.f);
    const also = kindsOf(c.f).map((k) => ALSO[k]).filter((w): w is string => !!w);
    const why = increaseKey(c.f.increase) !== increaseKey(own.f.increase) ? 'another increase'
      : also.length ? `it also has ${also.join(', ')}`
        : turned.some((t) => t.option === c.option && t.at === at) ? 'a second at that level' : '';
    if (why) left.push({ name: c.name, at, why }); else turned.push({ list: c.list, option: c.option, name: c.name, feature: c.f.id, at });
  }
  return { feature: own.f, turned, left };
};

/** The copies in words, by class: FIGHTER 4 6 8 · ROGUE 4 8 10. */
export const copiesWords = (turned: Copy[]): string => [...new Set(turned.map((c) => c.name))]
  .map((name) => `${name} ${turned.filter((c) => c.name === name).map((c) => c.at).sort((a, b) => a - b).join(' ')}`).join(' · ');

/** The copies turned into one improvement ON EACH CLASS, each class at its copies' levels, the copies gone, their ids kept. */
export const withTurnedIntoImprovement = (def: Definition, featureId: string): { definition: Definition; id: string } | null => {
  const found = copiesOf(def, featureId);
  if (!found || improvementsOf(def).length >= LIMITS.improvements) return null;
  const { feature, turned } = found;
  const id = idFor(feature.label || 'improvement', [...takenIds(def), ...improvementsOf(def).map((i) => i.id)]);
  const was: Record<string, Record<string, string>> = {};
  for (const c of turned) was[c.option] = { ...was[c.option], [String(c.at)]: c.feature };
  const gone = new Set(turned.map((c) => c.feature));
  const choices = choiceLists(def).map((c) => (c.levelled !== true ? c : {
    ...c,
    options: c.options.map((o) => {
      const levels = turned.filter((t) => t.list === c.id && t.option === o.id).map((t) => t.at).sort((a, b) => a - b);
      if (!levels.length) return o;
      const kept = featureList(o).filter((f) => !gone.has(f.id));
      return withPlacement({ ...o, features: kept }, id, levels);
    }),
  }));
  const imp: Improvement = { id, label: feature.label, ...(feature.text ? { text: feature.text } : {}), increase: { ...feature.increase! }, was };
  return { definition: withImprovements({ ...def, choices }, [...improvementsOf(def), imp]), id };
};
