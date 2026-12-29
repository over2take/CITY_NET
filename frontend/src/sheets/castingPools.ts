// A feature's CASTING POOL in the builder (9d2a; approved mockup docs/mockups/magic-pools.html, 2026-12-08): what a class's
// magic is cast from, as the server reads it (backend systemBuilder/castingPools.js). BY SPELL LEVEL (so many slots at each
// level, a formula each), ONE LEVEL (a few slots all cast at one level) or POINTS, each with its own refill: which rests,
// and ALL, HALF (at least 1) or BY an amount. The presets write a pool for a class's level, which the GM can change after.
// Pure: components/CastingPoolEditor.tsx draws it, and every change goes through the feature's patch.

export type PoolShape = 'level' | 'one' | 'points';
export type RefillHow = 'all' | 'half' | 'by';
export interface PoolRefill { rests?: string[]; how?: RefillHow; by?: string }
/** `prepares` (9d3b1): THIS CLASS PREPARES, its spells waiting in the book until PREPARED; unsaid, they are always ready. */
export interface CastingPool { name: string; shape: PoolShape; levels?: Record<string, string>; count?: string; at?: string; refill?: PoolRefill; prepares?: true;
  /** SPELL HIT and SAVE DC (9d6e1a; approved mockup class-spell-hit): what this class's spells roll to hit, and their saves are against. */
  hit?: string; dc?: string;
  /** MODIFIER (approved mockup features-and-dice, part 4, 2026-12-28): what its spells' dice read as @cast_mod. */
  mod?: string;
  /** How much of its class counts where casters share slots (sheets/sharedSlots.ts): unsaid, all of it. */
  shares?: 'half' | 'half_up' | 'third' | 'no' | 'all' }

/** As the server holds them (castingPools.js LIMITS). */
export const POOL_LIMITS = { name: 30, levels: 10, formula: 200 };

export const SHAPES: { id: PoolShape; label: string; words: string }[] = [
  { id: 'level', label: 'BY SPELL LEVEL', words: 'So many slots at each spell level. A spell is cast from a slot of its level or higher.' },
  { id: 'one', label: 'ONE LEVEL', words: 'One count, all cast at one level, the pool\'s own: any spell up to that level is cast at it.' },
  { id: 'points', label: 'POINTS', words: 'A number to spend. A spell costs its COST.' },
];
export const HOWS: { id: RefillHow; label: string }[] = [{ id: 'all', label: 'ALL' }, { id: 'half', label: 'HALF' }, { id: 'by', label: 'BY AN AMOUNT' }];

/** A count that rises with a level: `if(x >= 3, 4, if(x >= 2, 3, ...0))`, from [[at this level, so many], ...] highest first. */
const steps = (x: string, at: [number, number][]): string => at.reduceRight((rest, [lv, n]) => `if(${x} >= ${lv}, ${n}, ${rest})`, '0');

/** A full caster's slots at each spell level by its class level, 1 to 20. */
const FULL: [number, number][][] = [
  [[3, 4], [2, 3], [1, 2]], [[4, 3], [3, 2]], [[6, 3], [5, 2]], [[9, 3], [8, 2], [7, 1]], [[18, 3], [10, 2], [9, 1]],
  [[19, 2], [11, 1]], [[20, 2], [13, 1]], [[15, 1]], [[17, 1]],
];
/** A half caster's, its slots from class level 2. */
const HALF: [number, number][][] = [[[5, 4], [3, 3], [2, 2]], [[7, 3], [5, 2]], [[11, 3], [9, 2]], [[17, 3], [15, 2], [13, 1]], [[19, 2], [17, 1]]];

export type PresetId = 'full' | 'half' | 'pact' | 'mana';
export const PRESETS: { id: PresetId; label: string }[] = [
  { id: 'full', label: 'FULL CASTER' }, { id: 'half', label: 'HALF CASTER' }, { id: 'pact', label: 'PACT MAGIC' }, { id: 'mana', label: 'MANA' },
];

const longRest = (rests: string[]) => (rests.includes('long_rest') ? ['long_rest'] : rests.slice(0, 1));

/**
 * A preset's pool, sized by `level` (the class's level name, `@wizard_level`), refilled by the system's rests (`rests`, their
 * ids): a long rest, or for PACT MAGIC a short or a long one, where the system has them.
 */
export const presetPool = (id: PresetId, level: string, rests: string[]): CastingPool => {
  const table = (t: [number, number][][]) => Object.fromEntries(t.map((at, i) => [String(i + 1), steps(level, at)]));
  switch (id) {
    case 'full': return { name: 'SPELL SLOTS', shape: 'level', levels: table(FULL), refill: { rests: longRest(rests) } };
    case 'half': return { name: 'SPELL SLOTS', shape: 'level', levels: table(HALF), refill: { rests: longRest(rests) }, shares: 'half' };
    case 'pact': return {
      name: 'PACT MAGIC', shape: 'one', count: steps(level, [[17, 4], [11, 3], [2, 2], [1, 1]]), at: `min(5, ceil(${level} / 2))`,
      refill: { rests: ['short_rest', 'long_rest'].filter((r) => rests.includes(r)) },
    };
    default: return { name: 'MANA', shape: 'points', count: `${level} * 4`, refill: { rests: longRest(rests) } };
  }
};

/** The pool with THIS CLASS PREPARES on or off (9d3b1): off stores nothing. */
export const withPrepares = (pool: CastingPool, on: boolean): CastingPool => {
  const next: CastingPool = { ...pool };
  if (on) next.prepares = true; else delete next.prepares;
  return next;
};

/** The pool's SPELL HIT, SAVE DC or MODIFIER written (9d6e2a; approved mockup class-spell-hit, answer 3A): blank stores nothing. */
export const withCasting = (pool: CastingPool, patch: { hit?: string; dc?: string; mod?: string }): CastingPool => {
  const next: CastingPool = { ...pool, ...patch };
  if (!next.hit?.trim()) delete next.hit;
  if (!next.dc?.trim()) delete next.dc;
  if (!next.mod?.trim()) delete next.mod;
  return next;
};

/** What a class's magic keeps whatever its pool's size: whether it PREPARES, its SPELL HIT, its SAVE DC and its MODIFIER. */
const castingKept = (pool: CastingPool): Partial<CastingPool> => ({
  ...(pool.prepares ? { prepares: true } : {}), ...(pool.hit !== undefined ? { hit: pool.hit } : {}), ...(pool.dc !== undefined ? { dc: pool.dc } : {}), ...(pool.mod !== undefined ? { mod: pool.mod } : {}),
});

/** A preset picked on a pool that is there: its name, shape, size and refill written over, the rest kept (9d6e2a). */
export const withPreset = (pool: CastingPool, id: PresetId, level: string, rests: string[]): CastingPool => ({ ...presetPool(id, level, rests), ...castingKept(pool) });

/** A new pool, before a preset is picked: a full caster's. */
export const newPool = (level: string, rests: string[]): CastingPool => presetPool('full', level, rests);

/** The pool in another shape: its name, refill, PREPARES, SPELL HIT and SAVE DC kept, its size started again for the shape. */
export const withShape = (pool: CastingPool, shape: PoolShape): CastingPool => {
  if (pool.shape === shape) return pool;
  // Its SHARES is the shape's: a half caster's slots aren't half a pool of points.
  const kept: CastingPool = { name: pool.name, shape, ...(pool.refill ? { refill: pool.refill } : {}), ...castingKept(pool) };
  if (shape === 'level') return { ...kept, shape, levels: { 1: '2' } };
  return { ...kept, shape, count: '2', ...(shape === 'one' ? { at: '1' } : {}) };
};

/** The spell levels it has slots at, lowest first: an object lists its whole-number keys from the lowest already. */
export const levelsOf = (pool: CastingPool): number[] => Object.keys(pool.levels ?? {}).map(Number).filter(Number.isInteger);

/** One more spell level, the next above the highest, with its own count; none past the most. */
export const withNextLevel = (pool: CastingPool): CastingPool => {
  const have = levelsOf(pool);
  const next = (have.length ? have[have.length - 1] : 0) + 1;
  if (next > POOL_LIMITS.levels) return pool;
  return { ...pool, levels: { ...pool.levels, [String(next)]: '1' } };
};

/** Without one spell level; the last is never taken away (a pool BY SPELL LEVEL has at least one). */
export const withoutLevel = (pool: CastingPool, level: number): CastingPool => {
  if (levelsOf(pool).length <= 1) return pool;
  const levels = { ...pool.levels };
  delete levels[String(level)];
  return { ...pool, levels };
};

/**
 * The pool with a change to its refill, kept as the server reads it: no rests ticked stores none, ALL is said by nothing,
 * and BY keeps its amount (1 to start) only while it is BY.
 */
export const withRefill = (pool: CastingPool, patch: PoolRefill): CastingPool => {
  const r = { ...pool.refill, ...patch };
  const next: PoolRefill = {};
  if (r.rests?.length) next.rests = r.rests;
  if (r.how && r.how !== 'all') next.how = r.how;
  if (r.how === 'by') next.by = r.by ?? '1';
  const rest = { ...pool };
  delete rest.refill;
  return Object.keys(next).length ? { ...rest, refill: next } : rest;
};

/** A rest ticked or not. */
export const withRest = (pool: CastingPool, rest: string, on: boolean): CastingPool => {
  const now = pool.refill?.rests ?? [];
  return withRefill(pool, { rests: on ? (now.includes(rest) ? now : [...now, rest]) : now.filter((r) => r !== rest) });
};

/** The refill in words, under its boxes: "All back at a LONG REST or a SHORT REST.", or that only the GM puts it back. */
export const refillWords = (pool: CastingPool, rests: { id: string; label: string }[]): string => {
  const ticked = (pool.refill?.rests ?? []).map((id) => rests.find((r) => r.id === id)?.label ?? id.toUpperCase());
  if (!ticked.length) return 'No rest ticked: only the GM\'s REFILL puts it back.';
  const how = pool.refill?.how ?? 'all';
  const much = how === 'half' ? 'Half the most (at least 1)' : how === 'by' ? `${pool.refill?.by || '?'}` : 'All';
  return `${much} back at a ${ticked.join(' or a ')}.`;
};
