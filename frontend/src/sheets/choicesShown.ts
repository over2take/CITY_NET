// A character's picks on their sheet, as logic (7a3b1; approved mockup docs/mockups/builder-choices.html,
// 2026-10-27). The lists come in the render copy, in words (backend choices.js choicesShown); the
// character's own picks, levels and uses come in their sheet, worked out by the server on every save
// (choices.js workedOf, under WORKED_KEY). Nothing here works a number out: the server does, and the
// sheet only draws what it says. Pure, so the CHOICES block (components/ChoicesSection.tsx) only draws.
//
// What the picks do to the numbers shows on the fields themselves (7a3b2, choiceEffects): the badge the
// sheet already draws for CWN chrome, the value with its bonuses and where each came from (14 → 16,
// Hardy +2), from what the server says each modifier came from.
//
// Lists inside lists (7a5a2; approved mockup docs/mockups/nested-choices.html, 2026-10-28): a list
// picked THROUGH FEATURES isn't a block of its own; its picks hang under the feature that opened them
// (underPick), with room for more while the server says so (worked.opens). A pick whose feature locked
// again is kept and shown waiting. A list EVERYONE HAS has nothing to pick: its options are held, at
// the character's level.

import { wordNumbers } from './wordFormulas';
import { spendsWords } from './featureCost';
import type { SheetEffects, FieldEffect, ModSource } from './cyberwareEffects';
import type { SheetTemplate } from './types';

/** An INCREASE as the server shows it (7d6b; backend choices.js increaseShown): its points, the most on one, its stats by name, where they stop. */
export interface IncreaseShown { points: number; most: number; /** A stat held as a rank (7f1c2) with its ranks by name. */ stats: { id: string; label: string; ranks?: string[] }[]; cap?: number; /** ALSO TRAINS (2026-12-29): the group and the rank, by name. */ trains?: { group: string; rank: string }; /** OR A FEAT INSTEAD (7d6c): the list offered. */ instead?: string }
export interface FeatureShown {
  id: string; label: string; text?: string; at?: number;
  modifies?: string[]; uses?: { refill: string | null; /** How many that rest gives back, where not all. */ back?: string; /** Another rest, by name, and how many it gives back. */ also?: { rest: string; back?: string } }; rolls?: string[]; changes?: string[]; opens?: string;
  /** The rolls it gives, by id in the same order, and whether rolling one spends nothing (2026-12-28; featureRolls.ts). */
  rollIds?: string[]; rollFree?: true;
  /** How many picks it opens (7a5a): 1 when it says nothing. */
  opensCount?: number;
  /** Only these of the list it opens (2026-12-28), by id; every one of it when it says nothing. */
  opensOnly?: string[];
  /** Only for their first class (2026-12-28), by what the list calls one. */
  first?: string;
  /** Only for a later class (2026-12-29), named the same; and the character's level it waits for. */
  later?: string; fromLevel?: number;
  increase?: IncreaseShown;
  /** An improvement's time (8L3): which improvement, made on LEVELS; its level is `at`. */
  improvement?: string;
  /** It gives a casting pool (2026-12-17), so the game has ACTIONS, where CASTING is. */
  pool?: true;
  /** It heals (2026-12-15): one, each in full, or split between them. */
  healing?: { how: 'one' | 'each' | 'split' | 'self'; temp?: true };
  /** The condition using it puts on (2026-12-28), on who they pick or on themselves. */
  putsOn?: { id: string; name: string; picked: boolean };
  /** What using it spends, where that isn't its own uses (2026-12-28; featureCost.ts). */
  spends?: import('./featureCost').SpendsShown;
  /** What doing it TAKES of a turn (2026-12-16), while the game has kinds of action on. */
  takes?: import('./actionsTab').TakesShown;
}
/** An option as the sheet draws it; on a list with a table, the roll that gives it (7a5b2). */
export interface OptionShown { id: string; label: string; description?: string; needs?: string; roll?: string; gives?: GiftsShown; features: FeatureShown[] }
/** What holding an option gives a new character (7c4e), as the server says it: money only with the bank on. */
export interface GiftsShown { items?: { name: string; qty: number }[]; money?: GiftMoneyShown[] }
export interface GiftMoneyShown { id: string; name: string; how: 'number' | 'roll'; amount?: number; each?: string }
/** How a list is picked (backend choices.js PICKED). */
export type Picked = 'own' | 'features' | 'both' | 'everyone';
/** How players pick from a list with a table (backend choices.js PLAYERS). */
export type Players = 'hand' | 'either' | 'roll';
/** A list as the sheet draws it; with a table to roll on, its dice, and how players pick (7a5b2). */
export interface ChoiceListShown { id: string; one: string; many: string; picks: number | 'any'; /** AT START: of a list of ANY, how many a new character may take. */ atStart?: number; again: boolean; levelled: boolean; picked?: Picked; table?: string; players?: Players; options: OptionShown[] }

/** What the server worked out of a character's picks on their last save (backend choices.js workedOf). */
export interface Worked {
  /** What each {formula} in words comes to (2026-12-22, wordFormulas.ts); `levelWords` at the level LEVEL_UP.EXE is raising. */
  words: import('./wordFormulas').WordNumbers;
  levelWords: import('./wordFormulas').WordNumbers;
  /** Every pick kept: `from` the feature it was picked under, `waiting` when that no longer counts, `later` a class taken after their first, `early` its features waiting for the character's level. */
  picks: { list: string; option: string; level?: number; from?: string; waiting?: true; later?: true; early?: string[]; locked?: true; roll?: number }[];
  /** Each unlocked feature opening a list picked through features, and how many it gives and has; `instead` a list an increase offers (7d6c). */
  opens: { feature: string; list: string; count: number; used: number; instead?: true }[];
  levels: Record<string, number>;
  /** 7e1: what a bonus really gave (`got`) where a cap (`stop`) cut it, and AT LEAST (`least`). */
  // A condition's line (8a5e1) says so, with its way where it isn't an ADD.
  from: Record<string, { feature: string; amount: number; got?: number; least?: true; stop?: number; condition?: true; way?: 'times' | 'set' | 'most' }[]>;
  /** Each stat something changes, by its lasting number (2026-12-15): typed, level points and picks, nothing worn or on the token. */
  base: Record<string, number>;
  uses: Record<string, { max: number; spent: number }>;
  /** How many of each kind of action they have a turn (2026-12-17, backend thisTurn.js), those they have any of. */
  turn: Record<string, number>;
  /** What each feature that heals rolls on this character (2026-12-15), or that its uses are the healing. */
  heals: Record<string, { text?: string | null; points?: true }>;
  /** The most of each feature's cost they may pick, where it lets them (2026-12-29, backend featureCost.js spendsMost). */
  spendsMost: Record<string, number>;
  /** Each feature they have that TAKES a kind of action (2026-12-16), or spends another's uses or a slot, for the ACTIONS tab. */
  acts: string[];
  unmet: string[];
  /** The recovery dice (R2b), in the sheet's words, with the character's pools; null without. */
  recovery: RecoveryWorked | null;
  /** Each unlocked INCREASE with nothing spent and no pick taken in its place (7d7b), by feature id. */
  increasesOpen: string[];
  /** 9d4b1: each unlocked feature that teaches spells, what it taught and offers (backend learning.js learningsShown). */
  learns: import('./learning').LearnWorked[];
  /** 9d4b2: while LEVEL_UP.EXE is open, what each teaches at the new level (backend levelUp.js nextLearnings). */
  levelLearns: import('./learning').LearnWorked[];
}

/** One pool of recovery dice: a class's die and how many, or a formula's count of the largest die. */
export interface RecoveryPool { id: string; label: string; die: number; total: number; spent: number }
/** The recovery dice as a save writes them (backend recovery.js recoveryShown, runtime.js). */
export interface RecoveryWorked { name: string; heals: string; spentAt: string[] | 'any'; spend: 'any' | 'gm'; pools: RecoveryPool[] }

/** Where a save writes it (backend choices.js WORKED_KEY). */
export const WORKED_KEY = '_worked';

/** An action on the picks, as the socket takes it (backend systemBuilder/picking.js). */
export type ChoicesAction =
  | { kind: 'pick'; list: string; option: string; from?: string }
  | { kind: 'drop'; list: string; option: string }
  | { kind: 'clear'; list: string; option?: string; from?: string }
  | { kind: 'level'; list: string; option: string; level: number }
  | { kind: 'use'; feature: string; spent: number }
  // HEAL on a feature that heals (2026-12-15), `points` how many of its uses where those are the healing.
  // One that spends another's uses, or a slot (2026-12-28), says which slot.
  | { kind: 'heal'; feature: string; points?: number; pool?: string; level?: number; spent?: number }
  /** USE on a feature that spends another's uses or a slot, or puts a condition on (2026-12-28, backend featureCost.js). */
  | { kind: 'useFeature'; feature: string; pool?: string; level?: number; spent?: number }
  // A casting pool's spent count set by hand (9d1b's pool action; on the CASTING band 2026-12-09).
  | { kind: 'pool'; feature: string; level?: number; spent: number }
  | { kind: 'recovery'; pool: string; spent: number }
  /** THIS TURN (2026-12-17): how many of a kind of action are used now. */
  | { kind: 'turn'; of: string; spent: number }
  /** A thing used in a fight ticks what it takes, once a turn (2026-12-17). */
  | { kind: 'turnUse'; key: string; of: string; count: number }
  | { kind: 'roll'; list: string; from?: string; again?: string }
  /** Stress, sanity and the like (2026-12-23): − or + on the sheet, by a number or dice (backend gauges.js changeGauge). */
  | { kind: 'gauge'; gauge: string; way: 'more' | 'less'; amount: string }
  // 9d4b1: a spell learned through a feature that teaches them, or taken back (backend learning.js learnAction).
  | { kind: 'learn' | 'unlearn'; feature: string; item: string };

/** Where a sheet keeps what ROLL FOR IT last rolled on each list (backend choices.js ROLLED_KEY). */
export const ROLLED_KEY = '_rolled';

/** What ROLL FOR IT last rolled on a list (under the feature `from`), as the sheet keeps it, or null. */
export const rolledOf = (data: unknown, list: string, from?: string): { option: string | null; roll: number } | null => {
  const all = isObject(data) && isObject(data[ROLLED_KEY]) ? data[ROLLED_KEY] as Record<string, unknown> : {};
  const r = all[from ? `${list}@${from}` : list];
  return isObject(r) && Number.isInteger(r.roll) ? { option: typeof r.option === 'string' ? r.option : null, roll: r.roll as number } : null;
};

/**
 * What a list's table offers just now (7a5b2; the user's flow of 2026-11-06): whether there is a button and
 * what it says (ROLL AGAIN for the GM over a roll waiting), whether a player has used theirs, the option a
 * roll waiting landed on (marked TAKE IT, as only one they don't meet yet waits), whether a player is held to
 * rolling, and what to say of it. A roll that could be picked is a locked pick by now, not a roll waiting.
 */
export const rollOffer = (list: ChoiceListShown, rolled: { option: string | null; roll: number } | null, gm: boolean) => {
  const players = list.table ? list.players ?? 'either' : 'hand';
  const byRoll = !gm && players === 'roll';
  const hit = rolled && rolled.option ? list.options.find((o) => o.id === rolled.option) ?? null : null;
  return {
    roll: !!list.table && (gm || players !== 'hand'),
    label: gm && rolled ? 'ROLL AGAIN' : 'ROLL FOR IT',
    spent: !gm && !!rolled,
    marked: hit ? hit.id : null,
    byRoll,
    said: rolled ? `ROLLED ${rolled.roll} → ${hit ? hit.label.toUpperCase() : 'NOTHING ON THE TABLE'}` : null,
  };
};

/** How a sheet rests (backend recovery.js restingShown): who finishes a called rest, each rest by name. */
export interface RestingShown { finish: 'call' | 'sheet'; rests: { id: string; name: string; spends: boolean }[] }

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** The sheet's worked-out view of its picks, or an empty one when it has none yet. */
export const workedOn = (data: Obj | null | undefined): Worked => {
  const w = isObject(data) && isObject(data[WORKED_KEY]) ? data[WORKED_KEY] as Obj : {};
  return {
    picks: Array.isArray(w.picks) ? (w.picks as unknown[]).filter((p): p is Worked['picks'][number] => isObject(p) && typeof p.list === 'string' && typeof p.option === 'string') : [],
    opens: Array.isArray(w.opens) ? (w.opens as unknown[]).filter((o): o is Worked['opens'][number] => isObject(o) && typeof o.feature === 'string' && typeof o.list === 'string') : [],
    levels: isObject(w.levels) ? w.levels as Worked['levels'] : {},
    from: isObject(w.from) ? w.from as Worked['from'] : {},
    base: isObject(w.base) ? Object.fromEntries(Object.entries(w.base).filter((e): e is [string, number] => typeof e[1] === 'number' && Number.isFinite(e[1]))) : {},
    uses: isObject(w.uses) ? w.uses as Worked['uses'] : {},
    turn: isObject(w.turn) ? Object.fromEntries(Object.entries(w.turn).filter(([, n]) => Number.isInteger(n) && (n as number) > 0)) as Worked['turn'] : {},
    heals: isObject(w.heals) ? w.heals as Worked['heals'] : {},
    spendsMost: isObject(w.spendsMost) ? w.spendsMost as Worked['spendsMost'] : {},
    acts: Array.isArray(w.acts) ? (w.acts as unknown[]).filter((x): x is string => typeof x === 'string') : [],
    unmet: Array.isArray(w.unmet) ? (w.unmet as unknown[]).filter((x): x is string => typeof x === 'string') : [],
    recovery: recoveryOn(w.recovery),
    increasesOpen: Array.isArray(w.increasesOpen) ? (w.increasesOpen as unknown[]).filter((x): x is string => typeof x === 'string') : [],
    learns: learnsOn(w.learns),
    levelLearns: learnsOn(w.levelLearns),
    words: wordNumbers(w.words),
    levelWords: wordNumbers(w.levelWords),
  };
};

const whole = (v: unknown, least: number) => (Number.isInteger(v) && (v as number) >= least ? v as number : null);
const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** The learnings a save wrote (9d4b1), those well formed enough to draw. */
const learnsOn = (v: unknown): import('./learning').LearnWorked[] => (Array.isArray(v) ? v : []).filter(isObject).flatMap((l) => {
  // THE WHOLE LIST (9d4b3) may be none yet, before its first level.
  const count = whole(l.count, l.all === true ? 0 : 1);
  if (typeof l.feature !== 'string' || count === null) return [];
  return [{
    feature: l.feature, count, learned: ids(l.learned), left: whole(l.left, 0) ?? 0, classes: ids(l.classes), least: whole(l.least, 0) ?? 0,
    most: whole(l.most, 0), offers: ids(l.offers), past: ids(l.past),
    ...(l.change === 'none' || (Number.isInteger(l.change) && (l.change as number) >= 1) ? { change: l.change as 'none' | number } : {}),
    ...(typeof l.option === 'string' ? { option: l.option } : {}), ...(l.fresh === true ? { fresh: true as const } : {}),
    ...(l.all === true ? { all: true as const } : {}), ...(l.these === true ? { these: true as const } : {}), ...(l.always === true ? { always: true as const } : {}), ...(l.known === true ? { known: true as const } : {}),
    ...(isObject(l.swaps) && typeof l.swaps.option === 'string' && whole(l.swaps.count, 1) !== null ? { swaps: l.swaps as unknown as { option: string; label: string; count: number } } : {}),
  }];
});

/** The recovery dice a save wrote, those pools well formed enough to draw; null when there are none. */
const recoveryOn = (v: unknown): RecoveryWorked | null => {
  if (!isObject(v) || !Array.isArray(v.pools)) return null;
  const pools = (v.pools as unknown[]).filter(isObject).flatMap((p) => {
    const die = whole(p.die, 2);
    const total = whole(p.total, 0);
    if (typeof p.id !== 'string' || die === null || total === null) return [];
    return [{ id: p.id, label: typeof p.label === 'string' ? p.label : p.id, die, total, spent: Math.min(total, whole(p.spent, 0) ?? 0) }];
  });
  if (!pools.length) return null;
  return {
    name: typeof v.name === 'string' && v.name.trim() ? v.name : 'Recovery dice',
    heals: typeof v.heals === 'string' ? v.heals : 'its die',
    spentAt: Array.isArray(v.spentAt) ? (v.spentAt as unknown[]).filter((x): x is string => typeof x === 'string') : 'any',
    spend: v.spend === 'gm' ? 'gm' : 'any',
    pools,
  };
};

/**
 * Whether a viewer may spend or tick recovery dice now: the GM always; a player unless the system
 * leaves it to the GM and spending is closed (backend recovery.js maySpend).
 */
export const maySpendRecovery = (r: RecoveryWorked, gm: boolean, open: boolean) => gm || r.spend !== 'gm' || open;

/** Where the dice are spent, as the sheet says it: "SPENT AT A SHORT REST OR CAMP", "SPENT ANY TIME". */
export const spentAtText = (r: RecoveryWorked) => (r.spentAt === 'any' || !r.spentAt.length ? 'SPENT ANY TIME'
  : `SPENT AT A ${r.spentAt.map((n) => n.toUpperCase()).join(' OR ')}`);

/**
 * Where a sheet keeps a rest the GM called on it (backend recovery.js REST_CALL_KEY). Once finished
 * it stays, marked done, for the GM's list (R4): only one not done waits on the sheet.
 */
export const REST_CALL_KEY = '_rest_call';

/**
 * The REST section as logic (R3b; approved mockup rest-on-sheet, and the user's calls of 2026-10-30
 * and -31): the rest buttons the viewer gets (players where rests are finished on each sheet, the
 * GM always), a rest the GM called on this sheet, waiting to be finished, and where the recovery
 * dice show: always when spent any time, else only in the panel of a rest they are spent at.
 */
export const restSection = (resting: RestingShown | undefined, data: Obj | null | undefined, gm: boolean) => {
  const rests = resting?.rests ?? [];
  const c = isObject(data) && isObject(data[REST_CALL_KEY]) ? data[REST_CALL_KEY] as Obj : null;
  const call = c && c.done !== true ? rests.find((r) => r.id === c.rest) ?? null : null;
  const recovery = workedOn(data).recovery;
  return {
    /** The rests this viewer may take from here. */
    buttons: gm || resting?.finish === 'sheet' ? rests : [],
    call,
    recovery,
    /**
     * The dice shown outside any panel: spent any time, or where rests are at the GM's call, which
     * has no panels on the sheet ("any time, trust the table").
     */
    diceAlways: !!recovery && (recovery.spentAt === 'any' || resting?.finish !== 'sheet'),
  };
};

/** How many a spend rolls, kept to what is left (and at least 1 while any are). */
export const spendCount = (wanted: number, left: number) => Math.max(left > 0 ? 1 : 0, Math.min(left, Math.trunc(wanted) || 0));

/** The level a feature unlocks at: 1 when it says none. */
const atOf = (f: FeatureShown) => (Number.isInteger(f.at) && (f.at as number) >= 1 ? f.at as number : 1);

/** One pick as the block draws it: its option, its level, the features it has and the next to come. */
export interface PickShown { option: OptionShown; level: number | null; unlocked: FeatureShown[]; next: FeatureShown | null; from?: string; locked?: boolean; roll?: number }

/** One list as the block draws it. */
export interface ListShown {
  list: ChoiceListShown;
  picks: PickShown[];
  /** Whether another can be picked: as many as it picks, or more when it allows more (again) or any. */
  room: boolean;
  /** The options not picked yet, each with what it needs when it isn't met. */
  open: { option: OptionShown; unmet: string | null }[];
  /** A levelled list's levels added up, and the line saying how: SOLDIER 3 + MAGE 1. */
  level: number | null;
  breakdown: string;
}

/** How a list is picked: on its own when it says nothing. */
export const pickedOf = (list: ChoiceListShown): Picked => list.picked ?? 'own';

/**
 * One pick as the block draws it. Its features unlock by its level: a levelled list's own, the
 * character's level for a list everyone has, or the level of the pick that opened it (7a5d; the server
 * sends both); a pick with no level has them all.
 */
export const pickShown = (list: ChoiceListShown, p: Worked['picks'][number]): PickShown | null => {
  const option = list.options.find((o) => o.id === p.option);
  if (!option) return null;
  const gate = list.levelled ? (Number.isInteger(p.level) ? p.level as number : 1) : Number.isInteger(p.level) ? p.level as number : null;
  // What is only for their first class isn't here on one taken later.
  const sorted = option.features.filter((f) => !(f.first && p.later) && !(f.later && !p.later)).sort((a, b) => atOf(a) - atOf(b));
  // What waits for the character's own level isn't here yet (FROM LEVEL); the first to come is the next.
  const early = new Set(p.early ?? []);
  const soonest = sorted.filter((f) => early.has(f.id)).sort((a, b) => (a.fromLevel ?? 0) - (b.fromLevel ?? 0))[0];
  return {
    option,
    level: list.levelled ? gate : null,
    unlocked: sorted.filter((f) => !early.has(f.id) && (gate === null || atOf(f) <= gate)),
    next: (gate === null ? null : sorted.find((f) => atOf(f) > gate)) ?? (soonest ? { ...soonest, at: soonest.fromLevel } : null),
    ...(p.from ? { from: p.from } : {}), ...(p.locked ? { locked: true } : {}), ...(p.roll === undefined ? {} : { roll: p.roll }),
  };
};

/** Where a character is with NEW CHARACTER (8p): the system has none ('off'), it is being made ('going'), or it is made ('done'). */
export type Creation = 'off' | 'going' | 'done';

/**
 * Whether a player's own picks in `list` are only earned now (8p; the server's picking.js notEarned, the user, 2026-12-02: "only
 * when earned"): in a system with its own way up (`levelsFixed`), a character made picks a new class through LEVEL UP and
 * anything else where a feature opens it; with no NEW CHARACTER, a list's first pick of its own is free. The GM picks as before.
 */
export const onlyEarned = ({ gm, levelsFixed, creation, list, worked }: { gm: boolean; levelsFixed: boolean; creation: Creation; list: ChoiceListShown; worked: Worked }): boolean =>
  !gm && levelsFixed && creation !== 'going' && (creation === 'done' || worked.picks.some((p) => p.list === list.id && !p.from));

/** Said in a list's place of PICK A while only earned (8p): where the next one comes from. */
export const earnedWords = (list: ChoiceListShown): string => {
  const one = (list.one || list.many).toUpperCase();
  return list.levelled ? `A NEW ${one} COMES WITH LEVEL UP` : `A ${one} COMES WHEN A FEATURE OPENS ONE, OR FROM YOUR GM`;
};

/**
 * A list as the sheet shows it. `starting`: a player still making their character (fix, 2026-12-05), when a list that takes
 * more later (again) has room for only its PICKS, as the server's picking.js startFull says; more come with LEVEL UP. One of
 * ANY holds its AT START then, when it has one (the user, 2026-12-05).
 */
export const listShown = (list: ChoiceListShown, worked: Worked, starting = false): ListShown => {
  // A list's own picks: those under a feature hang there instead, and waiting ones are said apart.
  const picks = worked.picks.filter((p) => p.list === list.id && !p.from && !p.waiting)
    .map((p) => pickShown(list, p)).filter((p): p is PickShown => !!p);
  const taken = new Set(worked.picks.filter((p) => p.list === list.id).map((p) => p.option));
  const unmet = new Set(worked.unmet);
  const mode = pickedOf(list);
  return {
    list,
    picks,
    room: mode !== 'features' && mode !== 'everyone' && (list.picks === 'any'
      ? !(starting && list.atStart !== undefined) || picks.length < list.atStart
      : (list.again && !starting) || picks.length < list.picks),
    open: list.options.filter((o) => !taken.has(o.id)).map((option) => ({ option, unmet: unmet.has(option.id) ? option.needs ?? 'a requirement' : null })),
    level: list.levelled ? picks.reduce((n, p) => n + (p.level ?? 0), 0) : null,
    breakdown: picks.map((p) => `${p.option.label.toUpperCase()} ${p.level ?? ''}`.trim()).join(' + '),
  };
};

/** The lists drawn as blocks of their own: every one but those picked only under features. */
export const listsOnTheirOwn = (lists: ChoiceListShown[]): ChoiceListShown[] => lists.filter((l) => pickedOf(l) !== 'features');

/** What hangs under a feature that opens a list (7a5a2): its picks, those waiting, and the room for more. */
export interface UnderFeature {
  list: ChoiceListShown;
  picks: PickShown[];
  waiting: OptionShown[];
  /** Picks still to make there, when the feature is unlocked; 0 otherwise. */
  room: number;
  open: { option: OptionShown; unmet: string | null }[];
}

/** The options a feature offers of a list: those it names with ONLY (2026-12-28), or every one. */
export const offeredBy = (list: ChoiceListShown, only?: string[]): OptionShown[] => (only ? list.options.filter((o) => only.includes(o.id)) : list.options);
/** The lists picked under a feature: the one it opens, and the one its increase offers instead (7d6c). */
export const listsUnder = (feature: FeatureShown): string[] => [feature.opens, feature.increase?.instead].filter((id): id is string => !!id);

/**
 * Under `feature`, for a list picked through features or both: the one it opens, or another named (7d6c: the one its
 * increase offers instead). Null otherwise.
 */
export const underFeature = (feature: FeatureShown, lists: ChoiceListShown[], worked: Worked, listId = feature.opens): UnderFeature | null => {
  const list = lists.find((l) => l.id === listId);
  if (!list || (pickedOf(list) !== 'features' && pickedOf(list) !== 'both')) return null;
  const mine = worked.picks.filter((p) => p.list === list.id && p.from === feature.id);
  const opening = worked.opens.find((o) => o.feature === feature.id && o.list === list.id);
  const taken = new Set(worked.picks.filter((p) => p.list === list.id).map((p) => p.option));
  const unmet = new Set(worked.unmet);
  return {
    list,
    picks: mine.filter((p) => !p.waiting).map((p) => pickShown(list, p)).filter((p): p is PickShown => !!p),
    waiting: mine.filter((p) => p.waiting).map((p) => list.options.find((o) => o.id === p.option)).filter((o): o is OptionShown => !!o),
    room: opening ? Math.max(0, opening.count - opening.used) : 0,
    open: offeredBy(list, listId === feature.opens ? feature.opensOnly : undefined).filter((o) => !taken.has(o.id)).map((option) => ({ option, unmet: unmet.has(option.id) ? option.needs ?? 'a requirement' : null })),
  };
};

/**
 * Picks kept but shown nowhere else: waiting with nothing above them to wait under (the pick that
 * opened them taken away), or a list's own picks while it is picked only through features. The GM
 * can take them away; they count again if what they wait for comes back.
 */
export const keptAside = (lists: ChoiceListShown[], worked: Worked): { list: ChoiceListShown; option: OptionShown }[] => {
  const shownFeatures = new Set(worked.picks.filter((p) => !p.waiting).flatMap((p) => {
    const list = lists.find((l) => l.id === p.list);
    return list?.options.find((o) => o.id === p.option)?.features.map((f) => f.id) ?? [];
  }));
  return worked.picks.filter((p) => p.waiting && !(p.from && shownFeatures.has(p.from))).flatMap((p) => {
    const list = lists.find((l) => l.id === p.list);
    const option = list?.options.find((o) => o.id === p.option);
    return list && option ? [{ list, option }] : [];
  });
};

/** A use pip clicked: one spent up to it, or, clicked again on one already spent, back to before it. */
/** What a pick offer is called: Pick a Class, Pick an Archetype (by the first letter; Pick a Unit stays a guess). */
export const pickLabel = (one: string): string => `Pick ${/^[aeiou]/i.test(one.trim()) ? 'an' : 'a'} ${one}`;

export const spentAfterClick = (pip: number, spent: number): number => (pip < spent ? pip : pip + 1);

/** What a feature does, in a few words: MODIFIES DEFENSE, ROLL SPARK, ADVANTAGE ON MIND SAVE, OPENS SPECIALTY. */
export const featureDoes = (f: FeatureShown, lists: ChoiceListShown[]): string[] => [
  ...(f.first ? [`FIRST ${f.first.toUpperCase()} ONLY`] : []),
  ...(f.later ? [`A LATER ${f.later.toUpperCase()} ONLY`] : []),
  ...(f.fromLevel ? [`FROM LEVEL ${f.fromLevel}`] : []),
  ...(f.modifies?.length ? [`+ ${f.modifies.join(', ').toUpperCase()}`] : []),
  ...(f.increase ? [`RAISES STATS: ${f.increase.points} ${f.increase.points === 1 ? 'POINT' : 'POINTS'}${f.increase.instead ? `, OR A ${(lists.find((l) => l.id === f.increase!.instead)?.one ?? f.increase.instead).toUpperCase()}` : ''}`] : []),
  ...(f.rolls ?? []).map((r) => `ROLL ${r.toUpperCase()}`),
  ...(f.changes ?? []).map((c) => c.toUpperCase()),
  ...(f.spends ? [`SPENDS ${spendsWords(f.spends)}`] : []),
  ...(f.putsOn ? [`PUTS ON ${f.putsOn.name.toUpperCase()}`] : []),
  ...(f.opens ? [`PICK ${(lists.find((l) => l.id === f.opens)?.one ?? f.opens).toUpperCase()}`] : []),
];

/**
 * What the picks do to each field, for the sheet's badge (SheetRenderer's ChromeBadge): a stat as
 * typed and with its bonuses, a formula as the server saved it (bonuses already in) and without them,
 * each bonus named by its feature. The token's maximum reads like a formula: the server puts its
 * bonuses on the token (7a5a3), and with no token there is nothing to show. Fields the sheet doesn't
 * show are left out.
 */
/**
 * One bonus as the badge names it (7e1): an AT LEAST as "Amulet → 19", or "(already higher)" where it did nothing; one
 * a cap cut as "Ring (+2, stops at 20) +1".
 */
export const sourceOf = (s: { feature: string; amount: number; got?: number; least?: true; stop?: number }): ModSource => {
  if (s.least) return s.got === 0 ? { name: `${s.feature} (already higher)`, value: 0, kind: 'stat' } : { name: s.feature, value: s.amount, kind: 'statFloor' };
  // The server says what it gave only where that differs (backend choices.js lineShown).
  if (s.got !== undefined) return { name: `${s.feature} (${s.amount >= 0 ? '+' : ''}${s.amount}${s.stop !== undefined ? `, stops at ${s.stop}` : ''})`, value: s.got, kind: 'stat' };
  return { name: s.feature, value: s.amount, kind: 'stat' };
};

/**
 * A condition's change in the sheet's words (8a5e3; the user, 2026-11-18: "we just need to show the effect SLOWED: Speed ×0.5"):
 * its name in capitals, the number it changes, and how: +2, −2, ×0.5, to 0, at most 10.
 */
export const conditionWords = (line: { feature: string; amount: number; least?: true; way?: 'times' | 'set' | 'most' }, label: string): string => {
  const n = Math.round(line.amount * 100) / 100;
  const how = line.least ? `at least ${n}` : line.way === 'times' ? `×${n}` : line.way === 'set' ? `to ${n}` : line.way === 'most' ? `at most ${n}` : `${n >= 0 ? '+' : '−'}${Math.abs(n)}`;
  return `${line.feature.toUpperCase()}: ${label} ${how}`;
};

/** Whether a sheet's bonuses are the server's (choiceEffects): a custom system with lists to pick from, or items (7e3b). */
export const effectsWorked = (template: SheetTemplate, data?: Obj | null): boolean => !!template.choices?.length || !!template.items
  // Or whatever the server has worked out for it (8a5e3): a condition APPLIED, in a system with no picks or items.
  || Object.keys(workedOn(data).from).length > 0;

export const choiceEffects = (data: Obj | null | undefined, template: SheetTemplate): SheetEffects => {
  const worked = workedOn(data);
  const fields = new Map(template.sections.flatMap((s) => s.fields).map((f) => [f.id, f]));
  const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const out: Record<string, FieldEffect> = {};
  for (const [id, from] of Object.entries(worked.from)) {
    const field = fields.get(id);
    if (!field || !Array.isArray(from) || !from.length) continue;
    const onToken = field.source === 'token_hp_max';
    if (onToken && (!isObject(data) || data[id] === null || data[id] === undefined)) continue;
    // What each really gave (7e1): a cut bonus less, an AT LEAST what it lifted.
    const gave = (s: (typeof from)[number]) => (s.got === undefined ? num(s.amount) : num(s.got));
    const delta = from.reduce((n, s) => n + gave(s), 0);
    const stored = num(isObject(data) ? data[id] : 0);
    // A formula is saved with its bonuses in, the token's maximum holds them; a stat keeps what the player typed.
    const base = field.derived || onToken ? stored - delta : stored;
    // The conditions changing it (8a5e3), said under the number.
    const conditions = from.filter((s) => s.condition).map((s) => conditionWords(s, field.label || id));
    out[id] = { id, base, value: base + delta, delta, sources: from.map(sourceOf), ...(conditions.length ? { conditions } : {}) };
  }
  return { fields: out, unmatched: [] };
};
