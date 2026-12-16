import type { Definition } from './systemsApi';
import { choiceLists, featureList } from './choices';
import { presetPool, type CastingPool } from './castingPools';
import { restList } from './rests';

// The RULE LIBRARY's SHARED SPELL SLOTS card and a pool's SHARES row, as logic (approved mockup docs/mockups/shared-slots.html, 2026-12-16,
// all A): what a game's `shared_slots` says (backend systemBuilder/sharedSlots.js, which these mirror), read with what it starts with, and
// the definition with one thing changed. Off in every game until switched on; off again, the card is kept.

export type Shares = 'all' | 'half' | 'half_up' | 'third' | 'no';
export interface SharedSlots { name: string; refills: string[]; slots: number[][] }

/** How much of a class's level counts, as the row says it. */
export const SHARES: { id: Shares; label: string; words: string }[] = [
  { id: 'all', label: 'ALL ITS LEVELS', words: 'Every level counts: a full caster.' },
  { id: 'half', label: 'HALF', words: 'Half its levels, rounded down: a Paladin or a Ranger.' },
  { id: 'half_up', label: 'HALF, ROUNDED UP', words: 'Half its levels, rounded up: an Artificer.' },
  { id: 'third', label: 'A THIRD', words: 'A third of its levels, rounded down: a subclass that casts a little.' },
  { id: 'no', label: 'NOT SHARED', words: 'Keeps its own slots, beside the shared ones.' },
];
/** A pool of POINTS is all in, or not. */
export const POINT_SHARES: typeof SHARES = [
  { id: 'all', label: 'SHARED', words: 'Its points add to the other casting classes\' points, one pool to pay from, back as the first class\'s are.' },
  { id: 'no', label: 'NOT SHARED', words: 'Keeps its own points, beside the others.' },
];
export const sharesOf = (pool: CastingPool): Shares => (SHARES.some((s) => s.id === pool.shares) ? pool.shares as Shares : 'all');
/** SHARES set: ALL is said by nothing. */
export const withShares = (pool: CastingPool, shares: Shares): CastingPool => { const next = { ...pool, shares }; if (shares === 'all') delete (next as CastingPool).shares; return next; };

/** Mirrors FULL, LIMITS and START in backend/systemBuilder/sharedSlots.js. */
export const FULL: number[][] = [
  [2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1],
];
export const LIMITS = { name: 30, rows: 20, levels: 10, slots: 20 };
export const START = { name: 'SPELL SLOTS', refills: ['long_rest'] };

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** Whether the rule is on: the section written and not switched off. */
export const sharedOn = (def: Definition): boolean => isObject(def.shared_slots) && def.shared_slots.on !== false;

/** The section as the card shows it: what it says, and what a game starts with for the rest; always a row for each casting level. */
export const sharedOf = (def: Definition): SharedSlots => {
  const s = isObject(def.shared_slots) ? def.shared_slots : {};
  const said = Array.isArray(s.slots) && s.slots.length ? (s.slots as unknown[]).map((r) => (Array.isArray(r) ? r.map((n) => (Number.isInteger(n) ? n as number : 0)) : [])) : null;
  // A shorter table's last row goes on to the top, as the server reads it.
  const slots = said ? Array.from({ length: LIMITS.rows }, (_, i) => [...(said[i] ?? said[said.length - 1])]) : FULL.map((r) => [...r]);
  return {
    name: typeof s.name === 'string' ? s.name : START.name,
    refills: Array.isArray(s.refills) ? s.refills.filter((x): x is string => typeof x === 'string') : [...START.refills],
    slots,
  };
};

/** Whether the table is a FULL CASTER's. */
export const isFull = (slots: number[][]): boolean => JSON.stringify(slots) === JSON.stringify(FULL);

const write = (def: Definition, patch: Obj): Definition => {
  const next: Obj = { ...(isObject(def.shared_slots) ? def.shared_slots : {}), ...patch };
  // As it starts, nothing stored.
  if (Array.isArray(next.slots) && isFull(next.slots as number[][])) delete next.slots;
  if (next.on === true) delete next.on;
  return { ...def, shared_slots: next };
};

/** The class pools made by the HALF CASTER preset before it said so: counted as half. */
const withHalvesSaid = (def: Definition): Definition => {
  let found = false;
  const choices = choiceLists(def).map((c) => ({ ...c, options: c.options.map((o) => {
    const half = JSON.stringify(presetPool('half', `@${o.id}_level`, []).levels);
    const features = featureList(o).map((f) => {
      if (!f.pool || f.pool.shape !== 'level' || f.pool.shares !== undefined || JSON.stringify(f.pool.levels) !== half) return f;
      found = true;
      return { ...f, pool: { ...f.pool, shares: 'half' as const } };
    });
    return features.length ? { ...o, features } : o;
  }) }));
  return found ? { ...def, choices } as unknown as Definition : def;
};

/** The card's switch: on writes the section, off keeps it. */
export const withSharedOn = (def: Definition, on: boolean): Definition => (on ? withHalvesSaid(write(def, { on: true })) : write(def, { on: false }));
export const withSharedName = (def: Definition, name: string): Definition => write(def, { name });
/** REFILLED BY: one rest ticked or not, in the system's order. */
export const withSharedRefill = (def: Definition, restId: string, on: boolean): Definition => {
  const ticked = new Set(sharedOf(def).refills);
  if (on) ticked.add(restId); else ticked.delete(restId);
  return write(def, { refills: restList(def).map((r) => r.id).filter((id) => ticked.has(id)) });
};
/** The rests REFILLED BY offers: those on, and any it names that were turned off. */
export const sharedRests = (def: Definition): { id: string; label: string; on: boolean }[] => {
  const named = new Set(sharedOf(def).refills);
  return restList(def).filter((r) => r.on || named.has(r.id)).map((r) => ({ id: r.id, label: (r.name || r.id).toUpperCase(), on: r.on }));
};
/** One number of the table: how many slots of a spell level at a casting level (each from 1). None after the last left unsaid. */
export const withSlots = (def: Definition, casting: number, level: number, count: number): Definition => {
  const slots = sharedOf(def).slots;
  const row = Array.from({ length: Math.max(level, slots[casting - 1].length) }, (_, i) => slots[casting - 1][i] ?? 0);
  row[level - 1] = Math.max(0, Math.min(LIMITS.slots, Math.trunc(count)));
  while (row.length && row[row.length - 1] === 0) row.pop();
  return write(def, { slots: slots.map((r, i) => (i === casting - 1 ? row : r)) });
};
/** The table back to a FULL CASTER's. */
export const withFullTable = (def: Definition): Definition => write(def, { slots: FULL });

/** The classes whose pools share, by name, for the card to say; a class NOT SHARED, or with no pool that can, isn't one. */
export const sharingClasses = (def: Definition): string[] => choiceLists(def).flatMap((c) => c.options)
  .filter((o) => featureList(o).some((f) => f.pool && f.pool.shape !== 'one' && sharesOf(f.pool) !== 'no')).map((o) => (o.label.trim() || o.id).toUpperCase());
