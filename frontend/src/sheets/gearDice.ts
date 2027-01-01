// A gear line's DAMAGE or DICE as typed under ✎, said in words (8a3c2; approved mockup docs/mockups/gear-compact.html,
// decision 4): what it reads on this character ("ON THIS CHARACTER: 1d8 + Might mod (2): 3 to 10"), worked out by the
// server as ROLL would (backend gearRolls.js readGearDice), or what is wrong with it, a name the system hasn't got said
// as typed rather than skipped at the roll. And the box's eˣ: SHAPE, a common one written for you, and INSERT, the
// system's names. Pure; GearTypeTables draws it.

import { partWords } from './gearWorked';
import { HIT_BY_TOKEN } from './skillHit';

/** What the server read (sockets readGearDice). */
export type GearDiceRead =
  | { ok: true; blank: true; names: DiceName[] }
  | { ok: true; blank?: undefined; low: number; high: number; used: UsedName[]; names: DiceName[]; worked?: import('./gearWorked').WorkedPart[] | null;
    /** A HIT that is a skill's roll (2026-12-29, skillHit.ts): whose, which of its rolls, and with what other stat. */ skill?: SkillRead }
  | { ok: false; error: string; names?: DiceName[] };
export interface DiceName { token: string; label: string }
/** A name some dice read, and what it is on this character: nothing yet for how much a hit hit by. */
export interface UsedName { token: string; label: string; value: number | null }
/** Whether some dice read how much their hit hit by: what they come to isn't known before it. */
export const afterHit = (used: UsedName[]): boolean => used.some((u) => u.value === null);
export interface SkillRead { field: string; roll: string; label: string; with?: string }

/** A name a DAMAGE alone may read is offered in no other box. */
export const namesFor = (names: DiceName[], damage: boolean): DiceName[] => (damage ? names : names.filter((n) => n.token !== HIT_BY_TOKEN));

/** The text with each name it reads said by its label and what it is on this character: "@might_mod" as "Might mod (2)". A whole name at a time: @shoot is no part of @shoot_hit. */
export const namesSaid = (text: string, used: UsedName[]): string => {
  const by = new Map(used.map((u) => [u.token, u.value === null ? u.label.toLowerCase() : `${u.label} (${u.value})`]));
  return text.trim().replace(/@[a-z][a-z0-9_]*/g, (token) => by.get(token) ?? token);
};

/** The box's line under it: what it reads on this character, or what is wrong; blank, what an empty box means. */
export const diceWords = (text: string, read: GearDiceRead | null, column: string): { words: string; bad: boolean } => {
  if (!text.trim()) return { words: `NONE: THIS LINE HAS NO ${column.toUpperCase()}`, bad: false };
  if (!read) return { words: 'READING IT…', bad: false };
  if (!read.ok) return { words: `${read.error.toUpperCase()}: IT WON'T ROLL`, bad: true };
  if ('blank' in read && read.blank) return { words: `NONE: THIS LINE HAS NO ${column.toUpperCase()}`, bad: false };
  const r = read as Extract<GearDiceRead, { low: number }>;
  const named = namesSaid(text, r.used);
  if (r.skill && r.worked?.length) return { words: `ON THIS CHARACTER: ${named.toUpperCase()}: ${partWords(r.worked[0])}`, bad: false };
  if (afterHit(r.used)) return { words: `ON THIS CHARACTER: ${named}${r.worked?.length ? `: ${r.worked.map(partWords).join(' + ')}` : ''}`, bad: false };
  const range = r.low === r.high ? `${r.low}` : `${r.low} to ${r.high}`;
  return { words: `ON THIS CHARACTER: ${named}: ${range}`, bad: false };
};

/** The shapes the box's eˣ writes, as the mockup has them. */
export const SHAPES = ['A NUMBER', 'DICE', 'DICE AND A STAT'] as const;
export type Shape = typeof SHAPES[number];

/** A shape written out: a number, a die, or a die and the system's first name. */
export const shapeText = (shape: Shape, names: DiceName[]): string =>
  shape === 'A NUMBER' ? '3' : shape === 'DICE' ? '1d6' : `1d8 + ${names[0]?.token ?? '@level'}`;

/** A name put in at the cursor, joined with " + " to what is there; the text and where the cursor goes after it. */
export const insertName = (text: string, at: number, token: string): { text: string; cursor: number } => {
  const before = text.slice(0, at).replace(/\s+$/, '');
  const after = text.slice(at).replace(/^\s+/, '');
  const join = before ? (/[+\-*/(]$/.test(before) ? ' ' : ' + ') : '';
  const put = `${before}${join}${token}`;
  return { text: `${put}${after ? ` ${after}` : ''}`, cursor: put.length };
};
