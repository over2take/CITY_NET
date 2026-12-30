// FROM THE DAMAGE DICE, under CRITICAL HITS, as logic (2026-12-29; approved mockup docs/mockups/rolls-that-change-things.html, part 3): enough of a
// damage's own dice showing their highest face, and it does more. Mirrors backend/systemBuilder/diceCriticals.js, which checks and works them out;
// the tests hold the two together. Off until a GM turns it on, storing only what is said, and kept while off. Pure.

import type { Definition } from './systemsApi';
import { withDamage } from './damageTypes';

export interface DiceCritical { on: boolean; many: number; /** Null: each die's own highest. */ face: number | null; adds: string; stops: boolean; says: string; with: string }
export const START = { many: 2, face: 5 };
export const LIMITS = { many: 20, face: 100, adds: 200, says: 200 };

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown) => (typeof v === 'string' ? v : '');
const whole = (v: unknown, most: number): number | null => (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= most ? v as number : null);

export const diceCriticalOf = (def: Definition): DiceCritical => {
  const c = isObject(def.damage) && isObject(def.damage.dice_critical) ? def.damage.dice_critical : {};
  return { on: c.on === true, many: whole(c.many, LIMITS.many) ?? START.many, face: whole(c.face, LIMITS.face), adds: text(c.adds), stops: c.armor === 'stops', says: text(c.says), with: text(c.only_with) };
};

/** The definition with part of it changed: only what is said stored, nothing at all where nothing is. */
export const withDiceCritical = (def: Definition, patch: Partial<DiceCritical>): Definition => {
  const c = { ...diceCriticalOf(def), ...patch };
  const held = (n: number, most: number) => Math.max(1, Math.min(most, Math.round(n)));
  const stored: Obj = {
    ...(c.on ? { on: true } : {}), ...(c.many !== START.many ? { many: held(c.many, LIMITS.many) } : {}), ...(c.face !== null ? { face: held(c.face, LIMITS.face) } : {}),
    ...(c.adds.trim() ? { adds: c.adds } : {}), ...(c.stops ? { armor: 'stops' } : {}), ...(c.says.trim() ? { says: c.says.slice(0, LIMITS.says) } : {}), ...(c.with ? { only_with: c.with } : {}),
  };
  const damage: Obj = { ...(isObject(def.damage) ? def.damage : {}) };
  if (Object.keys(stored).length) damage.dice_critical = stored; else delete damage.dice_critical;
  return withDamage(def, damage);
};

/** The example under it. */
export const diceCriticalWords = (def: Definition): string => {
  const c = diceCriticalOf(def);
  if (!c.on) return 'The damage\'s own dice make no critical.';
  const shows = `${c.face === null ? 'their highest face, a 6 on a d6' : `${c.face} or more`}`;
  const adds = c.adds.trim();
  const more = !adds ? '' : ` and does ${adds} more${c.stops ? ', before armor' : ', which armor doesn\'t stop'}`;
  return `For example: a rifle does 4d6. If ${c.many} or more of those dice show ${shows}, the hit is critical${more}.${c.says.trim() ? ` The log says "${c.says.trim()}".` : ''}`;
};
