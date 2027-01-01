// The builder's CHOICES page as logic (7a2b1; approved mockup docs/mockups/builder-choices.html,
// 2026-10-27): a system's lists to pick from (classes, backgrounds, feats), each named one and many,
// how many a character picks, whether it is levelled and whether more can be added later; and their
// options, each with a name, words and an optional requirement; and each option's features (7a2b2):
// a name and words, the level it unlocks at in a levelled list, and what it does, any of modifiers,
// uses a rest refills, rolls it gives, changes it lets a roll take, and a list it opens. Mirrors
// backend/systemBuilder/choices.js,
// which checks what is written and works out what picks do; the tests hold the two together.
// 7a5a2: how a list is picked (on its own, through the features that open it, both, or everyone has
// it) and how many picks a feature opening a list gives. 7a5b: a list's table to roll on, each
// option's roll on it, and how players pick from it. 7d6a: an INCREASE, points the player spreads on
// stats as it unlocks.

import type { Resistance } from './resistances';
import type { CastingPool } from './castingPools';
import type { Reroll } from './rollAgain';
import { LEARN_LIMITS, withPaid, type LearnsSpells } from './learnsSpells';
import { leftOutNames, trainsWords } from './increaseTrains';
import type { Definition } from './systemsApi';
import type { Takes } from './actionKinds';
import { idFor } from './setup';
import { allStats, formulaList, statGroups } from './statsRules';
import { healthLayout } from './setup';
import { restList } from './rests';
import { rollList } from './rolls';
import { findWords, textHasEvery } from './findWords';

/** backend choices.js LIMITS, held equal by a test. */
export const LIMITS = { lists: 60, options: 100, features: 40, modifiers: 10, rolls: 10, changes: 20, level: 30, picks: 100, label: 40, description: 1000, opens: 10, dieLeast: 2, dieMost: 100, tableDice: 4, increase: 10, cap: 9999 } as const;

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * An option of a list; a levelled list's may have a die, by its sides (R1a: recovery dice, level-up
 * health); a list with a table's has the roll, or range, that gives it (7a5b: '4', '4-5').
 */
/** What holding an option gives a new character as they finish (7c4e). */
export interface OptionGives { items?: { name: string; qty: number }[]; money?: Record<string, { how: 'number'; amount: number } | { how: 'roll'; each: string }> }
/** An improvement's levels (8L2a, improvements.ts): LISTED, or EVERY n LEVELS FROM m. */
export type LevelsAt = number[] | { every: number; from: number };
export interface ChoiceOption {
  id: string; label: string; description?: string; requires?: string; die?: number; roll?: string; gives?: OptionGives; features?: unknown[];
  /** A class's levels for each improvement ON EACH CLASS (8L2a). */
  improvements?: Record<string, LevelsAt>;
  /** MAY SWAP n spells AT EACH LEVEL UP, from all it taught (2026-12-29, backend learning.js). */
  swaps?: number;
}
/** How a list is picked (backend choices.js PICKED); on its own when it says nothing. */
export type Picked = 'own' | 'features' | 'both' | 'everyone';
/** How players pick from a list with a table (backend choices.js PLAYERS): by hand, by hand or rolled, rolled only. */
export type Players = 'hand' | 'either' | 'roll';
export interface ChoiceList { id: string; one: string; many: string; picks?: number | 'any'; at_start?: number; levelled?: boolean; again?: boolean; picked?: Picked; table?: string; players?: Players; options: ChoiceOption[];
  /** ITS OPTIONS HAVE SPELL LISTS (9d4b3, set 9d4c): each a subclass with spells of its own; never with levels. */ spell_lists?: boolean }
/** A change to a list: `table: null` takes its table away, and its options' rolls with it. */
export type ListPatch = Partial<Pick<ChoiceList, 'one' | 'many' | 'picks' | 'at_start' | 'levelled' | 'again' | 'picked' | 'players' | 'spell_lists'>> & { table?: string | null };
/** A change to an option: `die: null` takes its die away; an empty roll takes its roll away. */
export type OptionPatch = Partial<Pick<ChoiceOption, 'label' | 'description' | 'requires' | 'roll' | 'gives'>> & { die?: number | null; swaps?: number | null };
/**
 * A feature's modifier: what it changes, by how much; 7e1: AT LEAST that much (`how: 'least'`) instead of adding, or an ADD
 * that STOPS AT `cap` ("+2 Con, no higher than 20").
 */
export interface Modifier { target: string; amount: string; how?: 'least'; cap?: number }
export interface Uses { count: string; refill?: string; /** GIVES BACK SOME (backend usesBack.js): how many that rest gives back, dice too; all of them when it doesn't say. */ back?: string; /** ALSO AT (2026-12-29): another rest that gives them back, all or some. */ also?: { rest: string; back?: string } }
/** A lowest number on a roll (2026-12-28; backend rollFloor.js), always on: each die, or the total, counts as at least so much, `if` it says when. */
export interface RollFloor { roll: string; least: string; of?: 'total'; if?: string }
/** One of CHANGES A ROLL: a change the roll has, for its player to pick, a lowest number, or dice that roll again (sheets/rollAgain.ts). */
export type RollChange = { roll: string; change: string } | RollFloor | Reroll;
export const isFloor = (c: RollChange): c is RollFloor => 'least' in c;
/** The most characters of a lowest number's boxes (backend rollFloor.js MOST_TEXT). */
export const LEAST_TEXT = 200;
/** What using a feature spends where that isn't its own uses: another feature's, so many (1 when it doesn't say), or a slot of this level or higher. */
export type Spends = { feature: string; count?: number; /** THEY PICK (2026-12-29): as many as they say, up to this, a formula. */ upto?: string } | { slot: number };
/** What a feature heals with (2026-12-15; backend featureHealing.js): dice, or its uses one for one; and who. */
export interface Healing { dice?: string; points?: true; how?: 'each' | 'split' | 'self'; /** As temporary health (2026-12-28). */ temp?: true }
/** A condition a feature puts on (2026-12-28; backend putsOn.js): on themselves, or on who they pick. */
export interface PutsOn { condition: string; who?: 'picked' }
/**
 * An INCREASE (7d6a; backend choices.js): points the player spreads on stats, at most `most` on one
 * (all the points when absent), from one group of stats (all when absent), none past `cap` (no cap).
 */
export interface Increase { points: number; most?: number; stats?: string; cap?: number;
  /** BUT NOT, the stats it leaves out, and ALSO TRAINS, what is tied to the stat raised held at a rank (2026-12-29; sheets/increaseTrains.ts). */
  not?: string[]; trains?: { group: string; step: number };
  /** OR A FEAT INSTEAD (7d6c): a list picked through features. */ instead?: string }
export interface Feature { id: string; label: string; text?: string; at?: number; modifiers?: Modifier[]; uses?: Uses; rolls?: string[]; /** Rolling one spends nothing (2026-12-28, backend givenRoll.js). */ roll_free?: true; changes?: RollChange[]; choice?: string; choice_count?: number; /** ONLY these of the list it opens (2026-12-28); every one when it says nothing. */ only?: string[]; /** ONLY FOR THEIR FIRST CLASS (2026-12-28). */ first?: true; increase?: Increase; /** 8b3b: RESIST, IMMUNE or VULNERABLE to a type or ALL (sheets/resistances.ts). */ resistances?: Resistance[];
  /** 9d2a: a CASTING POOL, what a class's magic is cast from (sheets/castingPools.ts). */ pool?: CastingPool;
  /** 9d4c: LEARNS SPELLS, how it teaches spells (sheets/learnsSpells.ts). */ learns?: LearnsSpells;
  /** HEALS (2026-12-15). */ healing?: Healing;
  /** SPENDS another's uses, or a slot (2026-12-28; backend featureCost.js), in place of uses of its own. */ spends?: Spends;
  /** PUTS ON a condition (2026-12-28). */ puts_on?: PutsOn;
  /** What doing it TAKES of a turn (sheets/actionKinds.ts). */ takes?: Takes;
  /** ONLY FOR A LATER CLASS (2026-12-29), what taking up a second one gives; and FROM CHARACTER LEVEL, not there until they have that many. */ later?: true; from_level?: number }
/** A change to a feature: `uses: null`, `choice: null`, `increase: null`, `pool: null` and `learns: null` take them away. */
export type FeaturePatch = Partial<Omit<Feature, 'id' | 'uses' | 'choice' | 'increase' | 'pool' | 'learns' | 'healing' | 'spends' | 'puts_on' | 'first' | 'later' | 'from_level'>> & { first?: true | null; later?: true | null; from_level?: number | null; spends?: Spends | null; puts_on?: PutsOn | null; healing?: Healing | null; uses?: Uses | null; choice?: string | null; increase?: Increase | null; pool?: CastingPool | null; learns?: LearnsSpells | null };

const text = (v: unknown) => (typeof v === 'string' ? v : '');

/** A definition's lists, those well formed enough to show, each with its options. */
export const choiceLists = (def: Definition): ChoiceList[] => (Array.isArray(def.choices) ? def.choices as unknown[] : [])
  .filter((c): c is Obj => isObject(c) && typeof c.id === 'string')
  .map((c) => ({
    ...c,
    id: c.id as string,
    one: text(c.one),
    many: text(c.many),
    options: (Array.isArray(c.options) ? c.options : []).filter((o): o is Obj => isObject(o) && typeof o.id === 'string')
      .map((o) => ({ ...o, id: o.id as string, label: text(o.label) })),
  }) as ChoiceList);

const withLists = (def: Definition, lists: ChoiceList[]): Definition => {
  const next: Definition = { ...def };
  if (lists.length) next.choices = lists; else delete next.choices;
  return next;
};

/**
 * Ids a new option may not take: every option's and feature's (they share one set, as has() will
 * read them), and any whose level name (@x_level) a stat or formula already has.
 */
/** Every id a new option, feature or item (7e2b) must not take: they share one set of names, as has() reads them. */
export const takenIds = (def: Definition): string[] => [
  ...choiceLists(def).flatMap((c) => c.options.flatMap((o) => [o.id, ...(o.features ?? []).filter(isObject).map((f) => f.id).filter((id): id is string => typeof id === 'string')])),
  // Items' ids and their features' (backend items.js).
  ...(isObject(def.items) && Array.isArray((def.items as Obj).list) ? ((def.items as Obj).list as unknown[]) : []).filter(isObject)
    .flatMap((i) => [i.id, ...(Array.isArray(i.features) ? i.features : []).filter(isObject).map((f) => f.id)]).filter((id): id is string => typeof id === 'string'),
  ...[...allStats(def).map((s) => s.id), ...formulaList(def).map((f) => f.id)].filter((id) => typeof id === 'string' && id.endsWith('_level')).map((id) => id.slice(0, -'_level'.length)),
  // Improvements' (8L2a): has(asi) reads them too.
  ...(isObject(def.levels) && Array.isArray((def.levels as Obj).improvements) ? ((def.levels as Obj).improvements as unknown[]) : []).filter(isObject)
    .map((i) => i.id).filter((id): id is string => typeof id === 'string'),
];

/** The lists the GRAPH shows (7a5c): one with levels, or a feature that changes a number. The rest stay off the map. */
export const listsOnMap = (def: Definition): ChoiceList[] => choiceLists(def).filter((c) => c.levelled === true
  || c.options.some((o) => featureList(o).some((f) => Array.isArray(f.modifiers) && f.modifiers.length > 0)));

/** How a list is picked: on its own when it says nothing. */
export const pickedOf = (c: ChoiceList): Picked => (c.picked === 'features' || c.picked === 'both' || c.picked === 'everyone' ? c.picked : 'own');

/** A list's table as dice (backend choices.js tableOf): { count, sides, low, high }, or null. */
export const tableOf = (c: Pick<ChoiceList, 'table'>): { count: number; sides: number; low: number; high: number } | null => {
  const m = typeof c.table === 'string' ? /^([1-9]\d*)?d(\d+)$/.exec(c.table.trim().toLowerCase()) : null;
  if (!m) return null;
  const count = m[1] ? Number(m[1]) : 1;
  const sides = Number(m[2]);
  if (count > LIMITS.tableDice || sides < LIMITS.dieLeast || sides > LIMITS.dieMost) return null;
  return { count, sides, low: count, high: count * sides };
};

/** An option's roll, `4` or `4-5`, as [from, to] (backend choices.js rollRangeOf), or null. */
export const rollRangeOf = (roll: unknown): [number, number] | null => {
  const m = typeof roll === 'string' ? /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(roll) : null;
  if (!m) return null;
  const from = Number(m[1]);
  const to = m[2] === undefined ? from : Number(m[2]);
  return from <= to ? [from, to] : null;
};

/** How players pick from a list (backend choices.js playersOf): by hand without a table, by hand or rolled when unsaid. */
export const playersOf = (c: ChoiceList): Players => (!tableOf(c) ? 'hand' : c.players === 'hand' || c.players === 'roll' ? c.players : 'either');

/** The dice a table may be, as the page offers them: d6, 2d6, d20, d100, and the system's own that a table can roll. */
export const tableDiceChoices = (def: Definition): string[] => {
  const own = isObject(def.core) && Array.isArray(def.core.dice) ? def.core.dice.filter((d): d is string => typeof d === 'string') : [];
  return [...new Set(['d6', '2d6', 'd20', 'd100', ...own.map((d) => d.trim().toLowerCase())])].filter((d) => tableOf({ table: d }));
};

/** Each option's roll on `table`, the rolls shared out evenly in order (the mockup's fill): d6 over three is 1-2, 3-4, 5-6. */
export const evenRolls = (options: Pick<ChoiceOption, 'id'>[], table: string): Record<string, string> => {
  const t = tableOf({ table });
  if (!t || !options.length) return {};
  const span = t.high - t.low + 1;
  const out: Record<string, string> = {};
  let at = t.low;
  options.forEach((o, i) => {
    const n = Math.floor(span / options.length) + (i < span % options.length ? 1 : 0);
    out[o.id] = n <= 0 ? '' : n === 1 ? `${at}` : `${at}-${at + n - 1}`;
    at += n;
  });
  return out;
};

/**
 * What is wrong with a list's table, in the server's words (backend choices.js checkTable), each
 * with the option it is about: a roll out of the dice, a roll on two options, and rolls on none.
 */
export const tableProblems = (c: ChoiceList): { option?: string; message: string }[] => {
  const t = tableOf(c);
  if (!t) return [];
  const out: { option?: string; message: string }[] = [];
  const on = new Map<number, string>();
  for (const o of c.options.slice(0, LIMITS.options)) {
    const range = rollRangeOf(o.roll);
    const name = o.label.trim() || o.id;
    if (!range || range[0] < t.low || range[1] > t.high) { out.push({ option: o.id, message: `A roll from ${t.low} to ${t.high}, or a range like ${t.low}-${t.low + 1}` }); continue; }
    for (let n = range[0]; n <= range[1]; n += 1) {
      if (on.has(n)) out.push({ option: o.id, message: `${n} is both ${on.get(n)} and ${name}` });
      else on.set(n, name);
    }
  }
  const gaps: number[] = [];
  for (let n = t.low; n <= t.high; n += 1) if (!on.has(n)) gaps.push(n);
  if (gaps.length) out.push({ message: `Nothing on ${gaps.slice(0, 6).join(', ')}${gaps.length > 6 ? '…' : ''}` });
  return out;
};

/**
 * Whether a list's features unlock at a level (backend choices.js unlocksByLevelOf): a levelled list's,
 * by its pick's; one everyone has, by the character's; one picked through features and opened from one
 * of those, by the level of the pick that opened it (7a5d: Champion by the Fighter's).
 */
export const unlocksByLevel = (def: Definition, c: ChoiceList, seen: ReadonlySet<string> = new Set()): boolean => {
  if (c.levelled === true || pickedOf(c) === 'everyone') return true;
  if (pickedOf(c) === 'own' || seen.has(c.id)) return false;
  const next = new Set(seen).add(c.id);
  return openedBy(def, c.id).some((o) => unlocksByLevel(def, o.list, next));
};

/** The picks a list's levels follow, when it has none of its own (7a5d): the options opening it from a list with levels. */
export const followedBy = (def: Definition, c: ChoiceList): ChoiceOption[] => (c.levelled === true || pickedOf(c) === 'everyone' || pickedOf(c) === 'own' ? []
  : [...new Map(openedBy(def, c.id).filter((o) => unlocksByLevel(def, o.list, new Set([c.id]))).map((o) => [o.option.id, o.option])).values()]);

/** Every feature, in another list, that opens this one: OPENED BY on its page. */
export const openedBy = (def: Definition, listId: string): { list: ChoiceList; option: ChoiceOption; feature: Feature }[] => choiceLists(def)
  .filter((c) => c.id !== listId)
  .flatMap((c) => c.options.flatMap((option) => featureList(option).filter((feature) => feature.choice === listId).map((feature) => ({ list: c, option, feature }))));

/** How many a list lets a character pick, as the page shows it: 1 when it says nothing. */
export const picksOf = (c: ChoiceList): number | 'any' => (c.picks === 'any' ? 'any' : Number.isInteger(c.picks) ? c.picks as number : 1);

/** The definition with a new list, named to be renamed, and its id. Null at the limit. */
export const withNewList = (def: Definition): { definition: Definition; id: string } | null => {
  const lists = choiceLists(def);
  if (lists.length >= LIMITS.lists) return null;
  const id = idFor('new list', [...lists.map((c) => c.id), ...takenIds(def)]);
  return { definition: withLists(def, [...lists, { id, one: 'NEW CHOICE', many: 'NEW CHOICES', options: [] }]), id };
};

/**
 * The definition with one list changed; its id stays, so characters' picks stay theirs. Names are
 * kept as typed (blank is a problem to fix); one pick, not levelled and not again store nothing.
 */
export const withList = (def: Definition, id: string, patch: ListPatch): Definition => withLists(def, choiceLists(def).map((c) => {
  if (c.id !== id) return c;
  const { table, ...rest } = patch;
  const next: ChoiceList = { ...c, ...rest };
  // Spell lists of its own only on a list without levels (backend itemTypes.js classesOf): a class has its list already.
  if (next.spell_lists !== true || next.levelled === true) delete next.spell_lists;
  // A table picked (7a5b): its rolls shared out evenly over the options, as the mockup fills them;
  // taken away, or a list everyone has (never rolled for), the rolls and how players pick go too.
  if (typeof table === 'string' && tableOf({ table }) && table !== c.table) {
    const rolls = evenRolls(next.options, table);
    next.table = table;
    next.options = next.options.map((o) => ({ ...o, roll: rolls[o.id] }));
  }
  if (table === null || next.picked === 'everyone' || !tableOf(next)) {
    delete next.table;
    delete next.players;
    if (next.options.some((o) => o.roll !== undefined)) next.options = next.options.map((o) => { const copy = { ...o }; delete copy.roll; return copy; });
  } else if (next.players === 'either') delete next.players;
  if (next.picks !== 'any' && !(Number.isInteger(next.picks) && (next.picks as number) > 1)) delete next.picks;
  else if (typeof next.picks === 'number') next.picks = Math.min(next.picks, LIMITS.picks);
  // AT START only on a list of ANY, a whole number from 0; blank (undefined) is no limit.
  if (next.picks !== 'any' || !Number.isInteger(next.at_start) || (next.at_start as number) < 0) delete next.at_start;
  else next.at_start = Math.min(next.at_start as number, LIMITS.picks);
  if (next.levelled !== true) delete next.levelled;
  if (next.again !== true) delete next.again;
  // On its own stores nothing; a list everyone has has no levels of its own (the server refuses both).
  if (pickedOf(next) === 'own') delete next.picked;
  if (next.picked === 'everyone') delete next.levelled;
  // A list without levels has no dice (R1b): turning LEVELLED off takes its options' with it.
  if (next.levelled !== true && next.options.some((o) => o.die !== undefined)) next.options = next.options.map((o) => { const copy = { ...o }; delete copy.die; return copy; });
  // Nor a first one: what was ONLY FOR THEIR FIRST CLASS, or for a later one, is given as any feature is (2026-12-28).
  if (next.levelled !== true) next.options = next.options.map((o) => (Array.isArray(o.features) && o.features.some((f) => isObject(f) && (f.first !== undefined || f.later !== undefined))
    ? { ...o, features: o.features.map((f) => { if (!isObject(f)) return f; const copy = { ...f }; delete copy.first; delete copy.later; return copy; }) } : o));
  return next;
}));

/** The definition without one list, and with no feature left opening it from another. */
export const withoutList = (def: Definition, id: string): Definition => withLists(def, choiceLists(def).filter((c) => c.id !== id).map((c) => ({
  ...c,
  options: c.options.map((o) => (Array.isArray(o.features)
    ? { ...o, features: o.features.map((f) => { if (!isObject(f) || f.choice !== id) return f; const rest = { ...f }; delete rest.choice; return rest; }) }
    : o)),
})));

/** The definition with a new option on a list, named to be renamed, and its id. Null at the limit. */
export const withNewOption = (def: Definition, listId: string): { definition: Definition; id: string } | null => {
  const list = choiceLists(def).find((c) => c.id === listId);
  if (!list || list.options.length >= LIMITS.options) return null;
  const id = idFor('new option', takenIds(def));
  return { definition: withLists(def, choiceLists(def).map((c) => (c.id === listId ? { ...c, options: [...c.options, { id, label: 'NEW OPTION' }] } : c))), id };
};

/**
 * The definition with one option changed; its id stays. Empty words and requirement store nothing;
 * a die is kept to its 2 to 100 sides, and only on a levelled list's option.
 */
export const withOption = (def: Definition, listId: string, optionId: string, patch: OptionPatch): Definition => withLists(def, choiceLists(def).map((c) => (c.id !== listId ? c : {
  ...c,
  options: c.options.map((o) => {
    if (o.id !== optionId) return o;
    const { die, swaps, ...rest } = patch;
    const next: ChoiceOption = { ...o, ...rest };
    if (swaps === null) delete next.swaps; else if (swaps !== undefined) next.swaps = Math.max(1, Math.min(LEARN_LIMITS.count, Math.trunc(swaps) || 1));
    if (typeof next.description === 'string' && !next.description.trim()) delete next.description;
    if (typeof next.requires === 'string' && !next.requires.trim()) delete next.requires;
    // What it gives: nothing stored once it says nothing.
    if (next.gives) {
      const gives: OptionGives = { ...next.gives };
      if (!gives.items?.length) delete gives.items;
      if (!Object.keys(gives.money ?? {}).length) delete gives.money;
      if (Object.keys(gives).length) next.gives = gives; else delete next.gives;
    }
    // A roll only on a list with a table (7a5b), trimmed; empty takes it away.
    if (typeof next.roll === 'string') next.roll = next.roll.trim();
    if (!tableOf(c) || next.roll === '') delete next.roll;
    if (die === null) delete next.die;
    else if (die !== undefined && c.levelled === true && Number.isInteger(die)) next.die = Math.min(Math.max(die, LIMITS.dieLeast), LIMITS.dieMost);
    return next;
  }),
})));

/** The definition without one option, its features with it. */
export const withoutOption = (def: Definition, listId: string, optionId: string): Definition => withLists(def, choiceLists(def)
  .map((c) => (c.id !== listId ? c : { ...c, options: c.options.filter((o) => o.id !== optionId) })));

/** How many + OPTION lists at once. */
export const OPTIONS_SHOWN = 12;
/** The options ONLY names, as the list calls them; one gone from it by its id. */
export const onlyNamed = (list: ChoiceList, only: string[] = []): { id: string; label: string }[] => only.map((id) => ({ id, label: list.options.find((o) => o.id === id)?.label || id }));
/** What + OPTION offers: those FIND leaves that aren't named yet, the first few, and how many more there are. */
export const optionsToName = (list: ChoiceList, only: string[] = [], find = ''): { shown: { id: string; label: string }[]; more: number } => {
  const words = findWords(find);
  const left = list.options.filter((o) => !only.includes(o.id) && textHasEvery((o.label || o.id).toLowerCase(), words)).map((o) => ({ id: o.id, label: o.label || o.id }));
  return { shown: left.slice(0, OPTIONS_SHOWN), more: Math.max(0, left.length - OPTIONS_SHOWN) };
};

/** An option's features, those well formed enough to show. */
export const featureList = (o: ChoiceOption): Feature[] => (Array.isArray(o.features) ? o.features : [])
  .filter((f): f is Obj => isObject(f) && typeof f.id === 'string')
  .map((f) => ({ ...f, id: f.id as string, label: text(f.label) }) as Feature);

/** The level a feature unlocks at: 1 when it says none, as the server reads it. */
export const levelOf = (f: Feature): number => (Number.isInteger(f.at) && (f.at as number) >= 1 ? f.at as number : 1);

/** Every feature with uses, by whose it is, for SPENDS: a list's options' and the items', never `but`. */
export const featuresWithUses = (def: Definition, but: string): { id: string; label: string; of: string }[] => [
  ...choiceLists(def).flatMap((c) => c.options.map((o) => ({ of: o.label, features: featureList(o) }))),
  ...(isObject(def.items) && Array.isArray(def.items.list) ? def.items.list as unknown[] : []).filter(isObject).map((i) => ({ of: text(i.label), features: featureList(i as unknown as ChoiceOption) })),
].flatMap(({ of, features }) => features.filter((f) => f.uses && f.id !== but).map((f) => ({ id: f.id, label: f.label.trim() || f.id, of })));
/** Whether any class or item gives slots to spend: a casting pool BY SPELL LEVEL or of ONE LEVEL. */
export const givesSlots = (def: Definition): boolean => [...choiceLists(def).flatMap((c) => c.options), ...(isObject(def.items) && Array.isArray(def.items.list) ? def.items.list as unknown[] : []).filter(isObject) as unknown as ChoiceOption[]]
  .some((o) => featureList(o).some((f) => f.pool && f.pool.shape !== 'points'));

/** What a feature does, in the order the page lists them; none is words only. */
export type FeatureKind = 'modifier' | 'resistance' | 'increase' | 'uses' | 'spends' | 'putsOn' | 'healing' | 'pool' | 'learns' | 'roll' | 'change' | 'choice' | 'text';
export const kindsOf = (f: Feature): FeatureKind[] => {
  const kinds: FeatureKind[] = [];
  if (f.modifiers?.length) kinds.push('modifier');
  if (f.resistances?.length) kinds.push('resistance');
  if (f.increase) kinds.push('increase');
  if (f.uses) kinds.push('uses');
  if (f.spends) kinds.push('spends');
  if (f.puts_on) kinds.push('putsOn');
  if (f.healing) kinds.push('healing');
  if (f.pool) kinds.push('pool');
  if (f.learns) kinds.push('learns');
  if (f.rolls?.length) kinds.push('roll');
  if (f.changes?.length) kinds.push('change');
  if (f.choice) kinds.push('choice');
  return kinds.length ? kinds : ['text'];
};

const withFeatures = (def: Definition, listId: string, optionId: string, change: (features: Feature[], list: ChoiceList) => Feature[]): Definition =>
  withLists(def, choiceLists(def).map((c) => (c.id !== listId ? c : {
    ...c,
    options: c.options.map((o) => {
      if (o.id !== optionId) return o;
      const features = change(featureList(o), c);
      const next: ChoiceOption = { ...o, features };
      if (!features.length) delete next.features;
      return next;
    }),
  })));

/** The definition with a new feature on an option, named to be renamed, and its id. Null at the limit. */
export const withNewFeature = (def: Definition, listId: string, optionId: string, at?: number): { definition: Definition; id: string } | null => {
  const option = choiceLists(def).find((c) => c.id === listId)?.options.find((o) => o.id === optionId);
  if (!option || featureList(option).length >= LIMITS.features) return null;
  const id = idFor('new feature', takenIds(def));
  return {
    definition: withFeatures(def, listId, optionId, (fs, c) => [...fs, { id, label: 'NEW FEATURE', ...(unlocksByLevel(def, c) && at && at > 1 ? { at: Math.min(at, LIMITS.level) } : {}) }]),
    id,
  };
};

/**
 * The definition with one feature changed; its id stays. Blank words, level 1 (or any level outside a
 * levelled list), no modifiers, rolls or changes, no uses, no list and no increase store nothing; a level past the
 * highest is the highest, and uses refilled by nothing keep no refill. An increase keeps its points
 * from 1 to the most, its most on one from 1 to its points (stored as nothing when it is all of them),
 * and stores no group for all stats and no cap for none.
 */
export const withFeature = (def: Definition, listId: string, optionId: string, featureId: string, patch: FeaturePatch): Definition =>
  withFeatures(def, listId, optionId, (fs, c) => fs.map((f) => (f.id !== featureId ? f : keptFeature(f, patch, unlocksByLevel(def, c)))));

/** A feature with a change, kept as withFeature says; `levelled` where it unlocks by level. An item's (7e2b) never does. */
export const keptFeature = (f: Feature, patch: FeaturePatch, levelled: boolean): Feature => {
    const next = { ...f, ...patch } as Feature & { uses?: Uses | null; choice?: string | null; increase?: Increase | null; pool?: CastingPool | null; learns?: LearnsSpells | null; healing?: Healing | null };
    // Uses of its own, or another's: the one just asked for.
    if (next.spends && next.uses) { if (patch.uses) delete next.spends; else delete next.uses; }
    if (!next.spends) delete next.spends;
    if (!next.puts_on) delete next.puts_on;
    if (typeof next.text === 'string' && !next.text.trim()) delete next.text;
    if (!levelled || !(Number.isInteger(next.at) && (next.at as number) > 1)) delete next.at;
    else next.at = Math.min(next.at as number, LIMITS.level);
    for (const k of ['modifiers', 'rolls', 'changes', 'resistances'] as const) if (!next[k]?.length) delete next[k];
    if (!next.pool) delete next.pool;
    if (!next.learns) delete next.learns;
    // Its spells were cast with its own uses, and it has none now: a slot.
    else if (next.learns.paid && next.learns.paid !== 'free' && !next.uses) next.learns = withPaid(next.learns, undefined);
    if (next.takes === undefined) delete next.takes;
    if (!next.healing) delete next.healing;
    // Its uses were the healing, and it has none now: dice again, to write.
    else if (next.healing.points && !next.uses) next.healing = { dice: '', ...(next.healing.how ? { how: next.healing.how } : {}), ...(next.healing.temp ? { temp: true } : {}) };
    // ROLLING IT SPENDS NOTHING: only where it gives a roll and has something to spend.
    if (!next.roll_free || !next.rolls?.length || !(next.uses || next.spends)) delete next.roll_free;
    if (!next.uses) delete next.uses;
    else if (!next.uses.refill) next.uses = { count: next.uses.count };
    else {
      next.uses = { ...next.uses };
      if (next.uses.back === undefined) delete next.uses.back;
      // Another rest than the one that refills them, or none.
      if (!next.uses.also || next.uses.also.rest === next.uses.refill) delete next.uses.also;
      else if (next.uses.also.back === undefined) next.uses.also = { rest: next.uses.also.rest };
    }
    // ONLY names options of the list it opens: gone with it, or for another; none named is all of it.
    if (!next.choice || next.choice !== f.choice || !next.only?.length) delete next.only;
    // For their first one, or for a later one: the one just asked for.
    if (next.first && next.later) { if (patch.later) delete next.first; else delete next.later; }
    if (!next.first) delete next.first;
    if (!next.later) delete next.later;
    // The character's own level it waits for: from 2, as at 1 everyone has it.
    if (!Number.isInteger(next.from_level) || (next.from_level as number) < 2) delete next.from_level;
    else next.from_level = Math.min(next.from_level as number, LIMITS.level);
    if (!next.choice) delete next.choice;
    // How many it opens: only with a list, 1 stored as nothing, no more than the most.
    if (!next.choice || !Number.isInteger(next.choice_count) || (next.choice_count as number) <= 1) delete next.choice_count;
    else next.choice_count = Math.min(next.choice_count as number, LIMITS.opens);
    if (!next.increase) delete next.increase;
    else next.increase = increaseKept(next.increase);
    return next as Feature;
};

/** An increase as it is stored (7d6a): whole numbers within their limits, nothing for what is all or none. */
const increaseKept = (inc: Increase): Increase => {
  const whole = (n: unknown, least: number, most: number, none: number) => (Number.isFinite(n) ? Math.min(most, Math.max(least, Math.trunc(n as number))) : none);
  const points = whole(inc.points, 1, LIMITS.increase, 1);
  const most = whole(inc.most, 1, points, points);
  return {
    points,
    ...(most < points ? { most } : {}),
    ...(typeof inc.stats === 'string' && inc.stats ? { stats: inc.stats } : {}),
    ...(inc.not?.length ? { not: inc.not } : {}),
    ...(inc.trains ? { trains: inc.trains } : {}),
    ...(Number.isFinite(inc.cap) ? { cap: whole(inc.cap, -LIMITS.cap, LIMITS.cap, 0) } : {}),
    ...(typeof inc.instead === 'string' && inc.instead ? { instead: inc.instead } : {}),
  };
};

/** What a new INCREASE starts as: D&D's, 2 points and at most 2 on one, from every stat, with no cap. */
export const NEW_INCREASE: Increase = { points: 2 };

/** The groups of stats an INCREASE may raise (7d6a): those with a stat in them, by name. */
export const increaseGroups = (def: Definition): { id: string; label: string }[] => statGroups(def)
  .filter((g) => g.stats.some((s) => isObject(s) && typeof s.id === 'string'))
  .map((g) => ({ id: g.id, label: (g.label || g.id).toUpperCase() }));

/** An increase in words, as the CHOICES page says it under its rows: 2 POINTS · AT MOST 1 ON ONE · FROM ABILITIES · STOPS AT 20. */
export const increaseWords = (def: Definition, inc: Increase): string => {
  const group = increaseGroups(def).find((g) => g.id === inc.stats);
  const most = inc.most ?? inc.points;
  const other = inc.instead ? choiceLists(def).find((c) => c.id === inc.instead) : undefined;
  return [
    `${inc.points} ${inc.points === 1 ? 'POINT' : 'POINTS'}`,
    ...(inc.points > 1 ? [most < inc.points ? `AT MOST ${most} ON ONE` : 'ALL ON ONE IF THEY LIKE'] : []),
    `${group ? `FROM ${group.label}` : 'ANY STAT'}${inc.not?.length ? ` BUT ${leftOutNames(def, inc).map((s) => s.label.toUpperCase()).join(', ')}` : ''}`,
    inc.cap === undefined ? 'NO LIMIT' : `STOPS AT ${inc.cap}`,
    ...(inc.trains ? [trainsWords(def, inc)] : []),
    ...(inc.instead ? [`OR A ${(other?.one || inc.instead).toUpperCase()} INSTEAD`] : []),
  ].join(' · ');
};

/** The definition without one feature. */
export const withoutFeature = (def: Definition, listId: string, optionId: string, featureId: string): Definition =>
  withFeatures(def, listId, optionId, (fs) => fs.filter((f) => f.id !== featureId));

/** What a modifier can change, as the page offers it: the system's stats, formulas and health fields. */
export const modifierTargets = (def: Definition): { group: string; items: { id: string; label: string }[] }[] => {
  const named = (id: string, label: unknown) => ({ id, label: (typeof label === 'string' && label.trim() ? label : id).toUpperCase() });
  const health = healthLayout(isObject(def.core) ? (def.core as Obj).health : undefined).sections.flatMap((s) => s.fields);
  return [
    { group: 'STATS', items: allStats(def).map((s) => named(s.id, s.label)) },
    { group: 'FORMULAS', items: formulaList(def).map((f) => named(f.id, f.label)) },
    { group: 'HEALTH', items: health.map((f) => named(f.id, f.label)) },
  ].filter((g) => g.items.length);
};

/** The health field the token's maximum is (HP MAX, WOUNDS), or null: it is only ever added to (7e1; backend choices.js). */
export const tokenMaxTarget = (def: Definition): string | null =>
  healthLayout(isObject(def.core) ? (def.core as Obj).health : undefined).sections.flatMap((s) => s.fields).find((f) => f.source === 'token_hp_max')?.id ?? null;

/** A modifier with its way: ADD (nothing said, keeping where it stops) or AT LEAST (7e1), which never stops anywhere. */
export const withHow = (m: Modifier, least: boolean): Modifier => {
  const plain: Modifier = { target: m.target, amount: m.amount };
  return least ? { ...plain, how: 'least' } : { ...plain, ...(m.cap === undefined ? {} : { cap: m.cap }) };
};

/** An ADD with where it STOPS AT (7e1), or none (null). */
export const withCap = (m: Modifier, cap: number | null): Modifier => {
  const rest: Modifier = { target: m.target, amount: m.amount, ...(m.how ? { how: m.how } : {}) };
  return cap === null ? rest : { ...rest, cap };
};

/** The rests that can refill uses, by name, the off ones said so (the server takes any of them). */
export const refillRests = (def: Definition): { id: string; label: string }[] => restList(def)
  .map((r) => ({ id: r.id, label: `${(r.name.trim() || r.id).toUpperCase()}${r.on ? '' : ' (OFF)'}` }));

/** The system's rolls a feature can give, and each one's changes for one it lets a roll take. */
export const rollChoices = (def: Definition): { id: string; label: string; changes: { id: string; label: string }[] }[] => rollList(def)
  .map((r) => ({ id: r.id, label: (r.label || r.id).toUpperCase(), changes: (r.changes ?? []).map((ch) => ({ id: ch.id, label: (ch.label || ch.id).toUpperCase() })) }));

/** Whether a character has a level in this game: a list with levels, or a stat or formula called level. */
export const hasLevels = (def: Definition): boolean => choiceLists(def).some((c) => c.levelled === true) || [...allStats(def), ...formulaList(def)].some((s) => s.id === 'level');

/** The names a levelled list's levels are read by in formulas: each option's, and the list's sum. */
export const levelNames = (c: ChoiceList): { list: string; options: Record<string, string> } => ({
  list: `@${c.id}_level`,
  options: Object.fromEntries(c.options.map((o) => [o.id, `@${o.id}_level`])),
});
