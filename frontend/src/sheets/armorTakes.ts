// What armor takes off a hit, as logic (approved mockup docs/mockups/armor.html, all A, 2026-12-29): what the DAMAGE TYPES page reads and
// writes, a worked example for each way, the rule in plain words, and how a sheet shows what is left. Mirrors
// backend/systemBuilder/armorTakes.js, which works every hit out; the tests hold the two together. Off until a GM turns it on, storing
// only what is said. Pure.

import type { Definition } from './systemsApi';
import type { LineColumns } from './gearTypes';
import { damageList, withDamage } from './damageTypes';
import { itemTypes, type ItemType } from './itemTypes';
import { allStats, formulaList } from './statsRules';

export type ArmorKind = 'count' | 'number' | 'dice' | 'stat';
export type Wears = 'through' | 'crit';
/** How a target's armor counts against a weapon, where it isn't in full. */
export type ArmorCounts = 'half' | 'none';
export interface Armor {
  /** What comes off each hit: '<type>.<column>', or a stat's or formula's id; blank not picked yet, null nothing. */ is: string | null;
  best: boolean; not: string[]; least: number; resistFirst: boolean; wears: Wears | null; by: number;
  /** What soaks first, a COUNT; blank not picked yet, null nothing. */ soak: string | null;
}
export const LIMITS = { least: 999, by: 99 } as const;
/** How REVEAL names an NPC's armor among its resistances. */
export const REVEAL_ARMOR = '_armor';

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const whole = (v: unknown, least: number, most: number) => (Number.isInteger(v) ? Math.max(least, Math.min(most, v as number)) : least);
const storedOf = (def: Definition): Obj => (isObject(def.damage) && isObject(def.damage.armor) ? def.damage.armor : {});
const upper = (s: string) => s.trim().toUpperCase();

/** The system's armor as the page shows it: `is` and `soak` null, nothing. */
export const armorOf = (def: Definition): Armor => {
  const a = storedOf(def);
  return {
    is: typeof a.is === 'string' ? a.is : null, best: a.several === 'best', not: Array.isArray(a.not) ? a.not.filter((t): t is string => typeof t === 'string') : [],
    least: whole(a.least, 0, LIMITS.least), resistFirst: a.order === 'resist', wears: a.wears === 'through' || a.wears === 'crit' ? a.wears : null,
    by: whole(a.by, 1, LIMITS.by), soak: typeof a.soak === 'string' ? a.soak : null,
  };
};

export interface ArmorChoice { id: string; label: string; kind: ArmorKind }
/** Where the words for a kind are said beside its name, so a GM knows what they pick. */
const KIND_SAID: Record<ArmorKind, string> = { count: 'WHAT IS LEFT', number: 'A NUMBER', dice: 'DICE', stat: '' };
const columnsOf = (def: Definition, kinds: ArmorKind[]): ArmorChoice[] => itemTypes(def).filter((t) => !t.cast).flatMap((t) => t.columns
  .filter((c) => (kinds as string[]).includes(c.kind))
  .map((c) => ({ id: `${t.id}.${c.id}`, label: `${upper(t.label || t.id)} · ${upper(c.label?.trim() || c.id)}`, kind: c.kind as ArmorKind })));
/** What may come off each hit: columns of what is worn, then formulas, then stats. */
export const takesChoices = (def: Definition): { group: string; items: ArmorChoice[] }[] => [
  { group: 'WHAT IS WORN', items: columnsOf(def, ['count', 'number', 'dice']) },
  { group: 'FORMULAS', items: formulaList(def).map((f) => ({ id: f.id, label: upper(f.label?.trim() || f.id), kind: 'stat' as const })) },
  { group: 'STATS', items: allStats(def).map((s) => ({ id: s.id, label: upper(s.label?.trim() || s.id), kind: 'stat' as const })) },
].filter((g) => g.items.length);
/** What may soak first: a COUNT, as it has a number to run out. */
export const soakChoices = (def: Definition): ArmorChoice[] => columnsOf(def, ['count']);
/** A choice as the list says it: "ARMOR · PLATE (WHAT IS LEFT)". */
export const choiceSaid = (c: ArmorChoice): string => (KIND_SAID[c.kind] ? `${c.label} (${KIND_SAID[c.kind]})` : c.label);

/** The one picked, of either list; null where nothing is, or it is gone from the draft. */
export const pickedOf = (def: Definition, id: string | null): ArmorChoice | null => (id
  ? [...takesChoices(def).flatMap((g) => g.items)].find((c) => c.id === id) ?? null : null);
/** A choice's own name, without its type's. */
const nameOf = (c: ArmorChoice) => c.label.split(' · ').at(-1)!;

/** The definition with part of its armor changed: only what is said stored, what a way doesn't use gone with it, none at all with nothing. */
export const withArmor = (def: Definition, patch: Partial<Armor>): Definition => {
  const a = { ...armorOf(def), ...patch };
  const kind = pickedOf(def, a.is)?.kind;
  const armor: Obj = {
    ...(a.is !== null ? {
      is: a.is, ...(a.best && kind !== 'stat' ? { several: 'best' } : {}), ...(a.not.length ? { not: a.not } : {}), ...(a.least > 0 ? { least: whole(a.least, 0, LIMITS.least) } : {}),
      ...(a.resistFirst ? { order: 'resist' } : {}), ...(a.wears && kind === 'count' ? { wears: a.wears, ...(a.by > 1 ? { by: whole(a.by, 1, LIMITS.by) } : {}) } : {}),
    } : {}),
    ...(a.soak !== null ? { soak: a.soak } : {}),
  };
  const damage: Obj = { ...(isObject(def.damage) ? def.damage : {}) };
  if (Object.keys(armor).length) damage.armor = armor; else delete damage.armor;
  return withDamage(def, damage);
};

export interface Example { text: string; /** What the log would say of it, word for word. */ log: string }
/** The things an example is worn as, for each kind: what it stops, and the hit. */
const WORN: Record<ArmorKind, { on: (name: string) => string; armor: number; hit: number }> = {
  count: { on: (name) => `a vest with ${name} 11 of 11, and a hit of 18.`, armor: 11, hit: 18 },
  number: { on: (name) => `a helmet with ${name} 4, and a hit of 10.`, armor: 4, hit: 10 },
  dice: { on: (name) => `a coat with ${name} 1d6, and a hit of 10. It rolls a 3.`, armor: 3, hit: 10 },
  stat: { on: (name) => `${name} is 4 on their sheet, with nothing worn, and a hit of 10.`, armor: 4, hit: 10 },
};
/** A worked example of what comes off each hit, as the settings are now, with the log's own words. */
export const takesExample = (def: Definition): Example | null => {
  const a = armorOf(def);
  const picked = pickedOf(def, a.is);
  if (!picked) return null;
  const name = nameOf(picked);
  const { on, armor, hit } = WORN[picked.kind];
  // AT LEAST may have some more of it through than armor would.
  const through = Math.max(hit - armor, Math.min(hit, a.least));
  const held = through > hit - armor;
  const left = Math.max(0, 11 - a.by);
  const wears = picked.kind === 'count' && a.wears === 'through';
  const after = picked.kind === 'number' ? ' It is 4 for every hit.' : picked.kind === 'dice' ? ' It rolls again for every hit.' : picked.kind !== 'count' ? ''
    : wears ? ` The vest wears down to ${left}, so it stops less of the next hit.` : a.wears ? ' It stays at 11, as only a critical hit wears it down.' : ' It stays at 11 for the next hit.';
  const why = [...(picked.kind === 'dice' ? ['1d6 [3]'] : held ? [`UP TO ${armor}`] : []), ...(held ? [`AT LEAST ${a.least} GETS THROUGH`] : [])];
  return {
    text: `For example: ${on(name)} ${hit - through} is stopped and ${through} gets through${held ? `, as at least ${a.least} always does` : ''}.${after}`,
    log: `ARMOR STOPS ${hit - through}${why.length ? ` (${why.join(', ')})` : ''} · TAKES ${through}${through < hit ? ` OF ${hit}` : ''}${wears ? ` · ${name} WEARS DOWN 11 → ${left}` : ''}`,
  };
};
/** And of what soaks first. */
export const soakExample = (def: Definition): Example | null => {
  const picked = pickedOf(def, armorOf(def).soak);
  if (!picked) return null;
  const name = nameOf(picked);
  return {
    text: `For example: ${name} has 15 left, and a hit of 18. It takes 15 and is used up, and 3 goes on. A hit of 6 instead: it takes all 6 and has 9 left.`,
    log: `${name} STOPS 15: 15 → 0 · TAKES 3 OF 18`,
  };
};

const listed = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : names[0]);
/** The whole rule in plain words, in the order a hit meets it. */
export const armorWords = (def: Definition): string => {
  const a = armorOf(def);
  const takes = pickedOf(def, a.is);
  const soaks = pickedOf(def, a.soak);
  const missing = [...(a.is !== null && !takes ? ['Pick what comes off each hit.'] : []), ...(a.soak !== null && !soaks ? ['Pick what soaks first.'] : [])];
  if (a.is === null && a.soak === null) return 'Armor stops none of a hit\'s damage. It can still make somebody harder to hit.';
  if (missing.length) return missing.join(' ');
  const types = damageList(def).filter((t) => a.not.includes(t.id)).map((t) => upper(t.name || t.id));
  const said = [
    ...(soaks ? [`${nameOf(soaks)} takes the whole hit until it runs out.`] : []),
    ...(takes ? [
      `${soaks ? 'Whatever is left' : 'Each hit'} is then lowered by ${nameOf(takes)}${takes.kind === 'dice' ? ', rolled for each hit' : ''}${takes.kind === 'stat' ? '' : a.best ? ' of the best one worn' : ', everything worn added up'}${types.length ? `, but not ${listed(types)} damage` : ''}.`.replace('Each hit is then', 'Each hit is'),
      a.resistFirst ? 'Resistances count before it.' : 'Resistances count on what gets through.',
      ...(a.least > 0 ? [`At least ${a.least} always gets through.`] : []),
      ...(takes.kind === 'count' ? [a.wears ? `${nameOf(takes)} goes down by ${a.by} ${a.wears === 'through' ? 'each time any gets through' : 'on a critical hit'}.` : `${nameOf(takes)} never goes down by itself.`] : []),
    ] : ['Resistances count on what is left.']),
  ];
  return said.join(' ');
};

/** Whether armor takes something off each hit, so a weapon may halve or ignore it. */
export const armorTakes = (def: Definition): boolean => !!pickedOf(def, armorOf(def).is);
export const COUNTS_WORDS: [ArmorCounts | undefined, string][] = [[undefined, 'IN FULL'], ['half', 'HALF, ROUNDED UP'], ['none', 'NOT AT ALL']];
/** What an item's own does, for its card: "The target's armor of 11 stops 6 of a hit with this." */
export const countsWords = (counts: ArmorCounts | undefined): string => (counts === 'half' ? 'Armor that would stop 11 stops 6 of a hit with this.'
  : counts === 'none' ? 'Armor stops none of a hit with this, and doesn\'t wear down.' : 'Armor stops as much of a hit with this as of any other.');

/** The ITEMS file's column for it, as the server reads it. */
export const ARMOR_COUNTS = 'armor counts';
export const armorHeads = (def: Definition, type: Pick<ItemType, 'columns'>): string[] => (armorTakes(def) && type.columns.some((c) => c.kind === 'damage')
  && !type.columns.some((c) => (c.label?.trim() || c.id).toLowerCase() === ARMOR_COUNTS) ? [ARMOR_COUNTS] : []);

/** The tag under a weapon's name on ACTIONS and GEAR, only where armor doesn't count in full; its words on hover. */
export const armorTag = ({ item, type }: Pick<LineColumns, 'item' | 'type'>): { text: string; says: string } | null => {
  const counts = item && (item.type ?? type.id) === type.id ? item.armor_counts : undefined;
  return counts === 'half' ? { text: 'HALVES ARMOR', says: 'The target\'s armor stops half as much of a hit with this, rounded up' }
    : counts === 'none' ? { text: 'IGNORES ARMOR', says: 'The target\'s armor stops none of a hit with this' } : null;
};

/** What somebody's armor is, as the server works it out for a sheet (`_worked.armor`) and for HEALTH. */
export interface ArmorShown {
  soak?: { label: string; now: number; most: number };
  off?: { label: string; text: string; now?: number; most?: number };
}
/** A sheet's own; null with none. */
export const armorOn = (data: Obj): ArmorShown | null => {
  const armor = isObject(data._worked) ? data._worked.armor : undefined;
  return isObject(armor) && (isObject(armor.soak) || isObject(armor.off)) ? armor as ArmorShown : null;
};
