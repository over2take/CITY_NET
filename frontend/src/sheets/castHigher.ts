import type { Definition } from './systemsApi';
import { itemList, type Item } from './items';
import { itemTypes, withItemKeys, type ItemType } from './itemTypes';
import { takesTemp } from './healTo';

// What an item says beside its columns (2026-12-29; approved mockup docs/mockups/spells-attacks-rerolls.html, parts 2 and 3; backend
// castHigher.js): temporary health from its HEALING, PER LEVEL ABOVE once for every so many levels, and a spell's TARGETS, with how many more
// for each level above. Each where its type has what it is about, and nothing kept while it says nothing. Pure.

/** A spell's targets: how many, and how many more for each level it is cast above its own. */
export interface Targets { count: number; more?: number }
export const HIGHER_LIMITS = { every: 20, targets: 99 };
const held = (n: number, most: number) => Math.max(1, Math.min(most, Math.trunc(n) || 1));

/** Which of them an item of a type can say. */
export const higherOn = (def: Definition, type: Pick<ItemType, 'columns' | 'cast'>) => ({
  temp: type.columns.some((c) => c.kind === 'heal') && takesTemp(def), every: type.columns.some((c) => c.kind === 'per_level'), targets: type.cast === 'pools',
});

export const withTemp = (def: Definition, itemId: string, on: boolean): Definition => withItemKeys(def, itemId, { temp: on ? true : undefined });
/** Every 1 is at each, as when it says nothing. */
export const withEvery = (def: Definition, itemId: string, n: number): Definition => withItemKeys(def, itemId, { higher_every: held(n, HIGHER_LIMITS.every) > 1 ? held(n, HIGHER_LIMITS.every) : undefined });
/** Its targets as typed: none is not said, and no more of them for a level above isn't either. */
export const withTargets = (def: Definition, itemId: string, count: string, more: string): Definition => {
  const n = count.trim() ? held(Number(count), HIGHER_LIMITS.targets) : null;
  const m = Math.trunc(Number(more)) || 0;
  return withItemKeys(def, itemId, { targets: n === null ? undefined : { count: n, ...(m >= 1 ? { more: held(m, HIGHER_LIMITS.targets) } : {}) } });
};

/** How many targets it has cast `above` levels over its own, as it is said: 3 TARGETS; nothing where it doesn't say. */
export const targetsSaid = (t: Targets | undefined, above = 0): string => {
  const n = t ? t.count + (t.more ?? 0) * Math.max(0, above) : 0;
  return n ? `${n} TARGET${n === 1 ? '' : 'S'}` : '';
};

// A file's columns, only where an item of the type says one, so the files of a game without any stay as they were (backend castHigher.js reads them).
const mine = (def: Definition, t: ItemType) => { const only = itemTypes(def).length === 1; return itemList(def).filter((i) => only || i.type === t.id); };
export const higherHeads = (def: Definition, t: ItemType): string[] => {
  const named = new Set(t.columns.map((c) => (c.label.trim() || c.id).toLowerCase()));
  const can = higherOn(def, t);
  const items = mine(def, t);
  return [...(can.temp && items.some((i) => i.temp) ? ['temporary'] : []), ...(can.every && items.some((i) => i.higher_every) ? ['every'] : []),
    ...(can.targets && items.some((i) => i.targets) ? ['targets', 'targets more'] : [])].filter((h) => !named.has(h));
};
export const higherCells = (def: Definition, t: ItemType, item?: Pick<Item, 'temp' | 'higher_every' | 'targets'>): (string | number)[] => {
  const said: Record<string, string | number> = { temporary: item?.temp ? 'yes' : '', every: item?.higher_every ?? '', targets: item?.targets?.count ?? '', 'targets more': item?.targets?.more ?? '' };
  return higherHeads(def, t).map((h) => said[h]);
};
/** The file's notes on them. */
export const higherNotes = (def: Definition, types: ItemType[]): string[] => {
  const heads = new Set(types.flatMap((t) => higherHeads(def, t)));
  return [
    ...(heads.has('temporary') ? ['# temporary is yes where its HEALING gives temporary health.'] : []),
    ...(heads.has('every') ? ['# every is how many levels above its own it takes for its dice PER LEVEL ABOVE: 2 is every second level.'] : []),
    ...(heads.has('targets') ? ['# targets is how many it is cast on, and targets more how many more for each level above its own.'] : []),
  ];
};
