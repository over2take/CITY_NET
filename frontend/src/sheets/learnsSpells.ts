// LEARNS SPELLS on a feature or an improvement, as the builder sets it (9d4c; approved mockups magic-pools, answer 12A, and
// learning-spells, all A, with the user's calls of 2026-12-09): how a feature teaches (PICK A NUMBER, or THE WHOLE LIST), how
// many, whose lists (none ticked, its own class's), between which levels (the highest a number or a formula), how many may
// change at a level up (ANY, UP TO n, NONE), and whether its spells are ALWAYS PREPARED. The server reads and checks it
// (backend learns.js); this writes it as it reads, and says it in words. Pure, so LearnsSpellsEditor.tsx only draws.

import type { Definition } from './systemsApi';
import { itemTypes, classesOf, typeOf } from './itemTypes';
import { itemList } from './items';
import { findWords, textHasEvery } from './findWords';

export interface LearnsSpells { count?: number; classes?: string[]; least?: number; most?: number | string; change?: 'any' | 'none' | number; all?: true; always?: true;
  /** THESE SPELLS, named and always ready, and MORE TO PICK FROM, added to its class's lists (approved mockup features-and-dice, part 4, 2026-12-28): item ids. */
  these?: string[]; more?: string[];
  /** CAST WITH ITS OWN: what the spells it gives roll to hit, are saved against and add; unsaid, its class's. */
  with?: OwnCasting;
  /** PAID WITH (2026-12-29; approved mockup spells-attacks-rerolls, part 4; backend castFree.js): cast by its own uses, or by nothing, besides a slot; or a slot and one of its uses, each time. */
  paid?: 'uses' | 'free' | 'both';
  /** PICK FROM SPELLS THEY KNOW (2026-12-29): on a number picked, it teaches none but marks some already in their book. */ known?: true }
export interface OwnCasting { hit?: string; dc?: string; mod?: string }
export const LEARN_LIMITS = { count: 20, level: 20, named: 40, formula: 200 };
export type LearnWay = 'pick' | 'all' | 'these' | 'more';
export type ChangeWay = 'any' | 'upto' | 'none';

/** Whether a game has a type of spells to learn from (CAST FROM THE CASTING POOLS on one). */
export const hasSpells = (def: Definition): boolean => itemTypes(def).some((t) => t.cast === 'pools');

/** A new LEARNS SPELLS: two spells, 1st up to half the class's level (`level`, as a pool's presets read it: @mage_level). */
export const newLearns = (level: string): LearnsSpells => ({ count: 2, least: 1, most: `ceil(${level} / 2)` });

const whole = (n: number, least: number, most: number) => Math.max(least, Math.min(most, Math.trunc(n)));

/** How it teaches: a number picked, the whole list (no count, nothing to change at a level up), spells by name, or more on its class's lists. */
export const wayOf = (l: LearnsSpells): LearnWay => (l.these ? 'these' : l.more ? 'more' : l.all ? 'all' : 'pick');
export const withWay = (l: LearnsSpells, way: LearnWay): LearnsSpells => {
  const own = { ...(l.with ? { with: l.with } : {}), ...(l.paid ? { paid: l.paid } : {}) };
  // The spells named carry over between the two that name them; a list's settings mean nothing to either.
  if (way === 'these') return { these: l.these ?? l.more ?? [], ...own };
  if (way === 'more') return { more: l.more ?? l.these ?? [] };
  const { count, change, all, these, more, ...rest } = l;
  if (way === 'all') { delete rest.paid; delete rest.known; }
  void count; void change; void all; void these; void more;
  return way === 'all' ? { ...rest, all: true } : { ...rest, count: l.count ?? 2, ...(l.change !== undefined ? { change: l.change } : {}) };
};

/** The game's spells: its items of a type cast from the casting pools. */
export const spellsIn = (def: Definition) => itemList(def).filter((i) => typeOf(def, i.type).cast === 'pools');
/** The spells it names, as the game calls them; one gone from the game by its id. */
export const namedOn = (def: Definition, l: LearnsSpells): { id: string; label: string }[] => {
  const all = itemList(def);
  return (l.these ?? l.more ?? []).map((id) => ({ id, label: all.find((i) => i.id === id)?.label || id }));
};
/** How many + SPELL lists at once: a game may have hundreds. */
export const SPELLS_SHOWN = 8;
/** What + SPELL offers: the spells FIND leaves that aren't named yet, the first few, and how many more there are. */
export const spellsToName = (def: Definition, l: LearnsSpells, find: string): { shown: { id: string; label: string }[]; more: number } => {
  const had = new Set(l.these ?? l.more ?? []);
  const words = findWords(find);
  const left = spellsIn(def).filter((i) => !had.has(i.id) && textHasEvery((i.label || i.id).toLowerCase(), words)).map((i) => ({ id: i.id, label: i.label || i.id }));
  return { shown: left.slice(0, SPELLS_SHOWN), more: Math.max(0, left.length - SPELLS_SHOWN) };
};
/** A spell named, or no longer. */
export const withNamed = (l: LearnsSpells, id: string, on: boolean): LearnsSpells => {
  const key = l.more ? 'more' : 'these';
  const now = l[key] ?? [];
  return { ...l, [key]: on ? (now.includes(id) || now.length >= LEARN_LIMITS.named ? now : [...now, id]) : now.filter((x) => x !== id) };
};

/** PAID WITH: a slot is not said. */
export const withPaid = (l: LearnsSpells, paid: LearnsSpells['paid']): LearnsSpells => { const { paid: was, ...rest } = l; void was; return paid ? { ...rest, paid } : rest; };
/** PICK FROM: the spells they know, or its lists. */
export const withKnown = (l: LearnsSpells, on: boolean): LearnsSpells => { const { known, ...rest } = l; void known; return on ? { ...rest, known: true } : rest; };
/** CAST WITH: ITS OWN keeps what is written; ITS CLASS'S keeps nothing. */
export const withOwnCasting = (l: LearnsSpells, on: boolean): LearnsSpells => {
  const { with: was, ...rest } = l;
  return on ? { ...rest, with: was ?? {} } : rest;
};
/** One of ITS OWN written; blank, not said. */
export const withOwnSaid = (l: LearnsSpells, patch: OwnCasting): LearnsSpells => {
  const own: OwnCasting = { ...l.with, ...patch };
  for (const k of ['hit', 'dc', 'mod'] as const) if (!own[k]?.trim()) delete own[k];
  return { ...l, with: own };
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
  const free = l.paid === 'uses' ? ' Each can be cast with one of its uses, no slot.' : l.paid === 'free' ? ' Each can be cast with no slot, as often as they like.' : l.paid === 'both' ? ' Casting one takes a slot and one of its uses.' : '';
  const cast = free + (l.with ? ` Cast with its own ${[l.with.hit && 'HIT', l.with.dc && 'DC', l.with.mod && 'MODIFIER'].filter(Boolean).join(', ') || 'HIT and DC, once you say them'}.` : '');
  if (l.these || l.more) {
    const said = namedOn(def, l).map((s) => s.label.toUpperCase()).join(', ');
    if (!said) return `No spells named yet.${cast}`;
    return l.these ? `Gives ${said}: always ready, not counted.${cast}` : `Its class's other features that teach spells offer ${said} too, within their levels.`;
  }
  const names = classesOf(def);
  const from = l.classes?.length ? `the ${l.classes.map((id) => (names.find((c) => c.id === id)?.label ?? id).toUpperCase()).join(', ')} list${l.classes.length > 1 ? 's' : ''}`
    : own;
  const least = l.least ?? 0;
  const levels = l.most === undefined ? `${ordinal(least)} and up` : String(l.most) === String(least) ? `${ordinal(least)} only` : `${ordinal(least)} up to ${typeof l.most === 'number' ? ordinal(l.most) : l.most}`;
  const what = l.all ? `Gives the whole of ${from}, ${levels}, nothing to pick` : l.known ? `They pick ${l.count ?? 1} of the spells they know, on ${from}, ${levels}` : `Teaches ${l.count ?? 1} ${(l.count ?? 1) === 1 ? 'spell' : 'spells'} from ${from}, ${levels}`;
  const change = l.all ? '' : l.change === 'none' ? `; kept as ${l.known ? 'picked' : 'learned'} at a level up` : typeof l.change === 'number' ? `; at a level up, up to ${l.change} may change` : '; at a level up, any may change';
  return `${what}${change}${l.always ? '. ALWAYS PREPARED: ready without preparing, not counted.' : '.'}${cast}`;
};
