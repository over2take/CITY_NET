// Dice that roll again, as the builder sets them (2026-12-29; approved mockup docs/mockups/spells-attacks-rerolls.html, parts 13 and 14; backend
// systemBuilder/rollAgain.js): on CHANGES A ROLL, beside a change its player picks and COUNTS AT LEAST. ROLLS AGAIN, each die showing so much or
// less, once, on a roll or on DAMAGE; OFFERS A REROLL and ADDS A DIE, after seeing the roll, for one use of the feature. Pure, so
// components/RollChangeRow.tsx only draws.

import type { Definition } from './systemsApi';
import { itemTypes } from './itemTypes';

export type DamageWay = 'any' | 'melee' | 'ranged';
/** Each die of a roll showing `again` or less, once more. */
export interface RollAgain { roll: string; again: string; keep?: 'better'; if?: string }
/** The same of DAMAGE: any, melee or ranged, all of it or one item type's or DAMAGE column's ("weapons", "weapons.two_hands"). */
export interface DamageAgain { damage: DamageWay; again: string; keep?: 'better'; column?: string; if?: string }
/** The whole roll again, or dice added to it, after seeing it. */
export interface RollOffer { roll: string; offer: 'again' | 'die'; keep?: 'better'; add?: string; if?: string }
export type Reroll = RollAgain | DamageAgain | RollOffer;

export const isDamageAgain = (c: object): c is DamageAgain => 'damage' in c;
export const isAgain = (c: object): c is RollAgain | DamageAgain => 'again' in c;
export const isOffer = (c: object): c is RollOffer => 'offer' in c;

/** What a change does, past those the roll itself has: as its box says it. */
export type Does = 'least' | 'again' | 'offer' | 'die';
export const DOES_WORDS: Record<Does, string> = { least: 'COUNTS AT LEAST', again: 'ROLLS AGAIN', offer: 'OFFERS A REROLL', die: 'ADDS A DIE' };
export const doesOf = (c: object): Does | null => ('least' in c ? 'least' : isAgain(c) ? 'again' : isOffer(c) ? (c.offer === 'die' ? 'die' : 'offer') : null);

/** DAMAGE in the roll's box: which, by the value its option has. */
export const DAMAGE_ROLLS: [string, DamageWay, string][] = [['+any', 'any', 'DAMAGE, ANY'], ['+melee', 'melee', 'DAMAGE, MELEE'], ['+ranged', 'ranged', 'DAMAGE, RANGED']];
export const damageValue = (way: DamageWay): string => DAMAGE_ROLLS.find(([, w]) => w === way)![0];

/** One that does `does` on `roll`, keeping what the one before it said that still means something. */
export const madeTo = (does: Does, roll: string, was: object = {}): Reroll | { roll: string; least: string } => {
  const old = was as { keep?: 'better'; if?: string; again?: string; add?: string; least?: string };
  const when = old.if ? { if: old.if } : {};
  const keep = old.keep ? { keep: old.keep } : {};
  if (does === 'least') return { roll, least: old.least ?? '', ...when };
  if (does === 'again') return { roll, again: old.again ?? '1', ...keep, ...when };
  return does === 'die' ? { roll, offer: 'die', add: old.add ?? '1d6', ...when } : { roll, offer: 'again', ...keep, ...when };
};
/** One for DAMAGE instead of a roll: only dice that roll again. */
export const madeForDamage = (damage: DamageWay, was: object = {}): DamageAgain => {
  const old = was as Partial<DamageAgain>;
  return { damage, again: old.again ?? '1', ...(old.keep ? { keep: old.keep } : {}), ...(old.column ? { column: old.column } : {}), ...(old.if ? { if: old.if } : {}) };
};
/** One with a part of it said, or, blank, not said. */
export const withSaid = <T extends object>(c: T, key: 'if' | 'column' | 'keep', said: string | undefined): T => {
  const next = { ...c } as Record<string, unknown>;
  delete next[key];
  return (said?.trim() ? { ...next, [key]: said } : next) as T;
};

/** Whose DAMAGE: every item type with some, and each of its DAMAGE columns where it has several. */
export const damageColumns = (def: Definition): { id: string; label: string }[] => itemTypes(def).flatMap((t) => {
  const own = t.columns.filter((c) => c.kind === 'damage');
  const name = (t.label || t.id).toUpperCase();
  return own.length ? [{ id: t.id, label: name }, ...(own.length > 1 ? own.map((c) => ({ id: `${t.id}.${c.id}`, label: `${name}: ${(c.label || c.id).toUpperCase()}` })) : [])] : [];
});
