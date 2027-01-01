import { HEALS, healsOf, type Heals } from './healTo';
import type { Need } from './itemTypes';
import type { InventoryItem } from './inventory';
import type { ColumnShown, TypeShown } from './gearTypes';
import type { ItemShown, ItemsShown } from './gearItems';

// What a line's card asks beside its columns' boxes (2026-12-17, the user: "we will need this for custom items and weapons too"): its WORDS,
// its MARKs, its ITEMS NEEDED and who its HEALING heals, as the builder asks of an item. Each is the line's own where it says, else its
// item's; the server's uniqueLines.js, healing.js and itemTypes.js lineColumns, mirrored. Pure, so the card only draws.

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** What counts, and what its item gives it. */
interface Said<T> { value: T; given: T }
export interface LineMore {
  words: Said<string>;
  /** Only where its type has a HEALING column. */
  heals?: Said<Heals>;
  marks: (Said<boolean> & { column: ColumnShown })[];
  needs: (Said<Need[]> & { column: ColumnShown })[];
}
/** The most of one item a line needs, the most items, and the longest WORDS, as the server checks an item's. */
export const LIMITS = { needed: 99, needs: 10, words: 1000 };

const fitsNeeds = (shown: ItemsShown | null | undefined, v: unknown): v is Need[] => Array.isArray(v) && v.length > 0 && v.every((n) => isObject(n) && typeof n.item === 'string'
  && (shown?.list ?? []).some((i) => i.id === n.item) && Number.isInteger(n.count) && (n.count as number) >= 1 && (n.count as number) <= LIMITS.needed);

/** `item`, the line's where it is of the line's type. */
export const lineMore = (shown: ItemsShown | null | undefined, line: InventoryItem, type: TypeShown, item: ItemShown | undefined): LineMore => {
  const own = isObject(line.values) ? line.values as Obj : {};
  const given = isObject(item?.values) ? item!.values as Obj : {};
  const words = item?.description ?? '';
  const heals = healsOf(item?.heals).id;
  return {
    words: { value: line.description ?? words, given: words },
    ...(type.columns.some((c) => c.kind === 'heal') ? { heals: { value: HEALS.find((h) => h.id === line.heals)?.id ?? heals, given: heals } } : {}),
    marks: type.marks.map((column) => ({ column, value: typeof own[column.id] === 'boolean' ? own[column.id] as boolean : given[column.id] === true, given: given[column.id] === true })),
    needs: (type.needs ?? []).map((column) => {
      const said = own[column.id], its = given[column.id];
      const gives = fitsNeeds(shown, its) ? its : [];
      // Emptied here, it needs nothing, whatever its item does.
      return { column, value: Array.isArray(said) && !said.length ? [] : fitsNeeds(shown, said) ? said : gives, given: gives };
    }),
  };
};

const nameOf = (shown: ItemsShown | null | undefined, id: string) => (shown?.list ?? []).find((x) => x.id === id)?.label.trim() || id;
/** ITEMS NEEDED in words: "Sulfur Pinch ×1 · USED; Chalk ×2 · KEPT"; none, "none". */
const needsWords = (shown: ItemsShown | null | undefined, needs: Need[]) => needs.map((n) => `${nameOf(shown, n.item)} ×${n.count}${n.used ? ' · USED' : ' · KEPT'}`).join('; ') || 'none';
const sameNeeds = (a: Need[], b: Need[]) => {
  const all = (needs: Need[]) => needs.map((n) => JSON.stringify([n.item, n.count, !!n.used])).sort().join();
  return all(a) === all(b);
};
const short = (words: string) => {
  const w = words.trim().replace(/\s+/g, ' ');
  return w ? `"${w.length > 60 ? `${w.slice(0, 60)}…` : w}"` : 'none';
};

/** One of these the line made its own, away from its item: by the name the server keeps who changed it under, in words, and what it was. */
export interface OwnSaid { id: string; label: string; words: string; was: string }
const columnName = (c: ColumnShown) => (c.label || c.id).toUpperCase();
export const ownSaid = (shown: ItemsShown | null | undefined, more: LineMore): OwnSaid[] => [
  ...(more.words.value.trim() !== more.words.given.trim() ? [{ id: '_description', label: 'WORDS', words: short(more.words.value), was: short(more.words.given) }] : []),
  ...(more.heals && more.heals.value !== more.heals.given ? [{ id: '_heals', label: 'HEALS', words: healsOf(more.heals.value).label, was: healsOf(more.heals.given).label }] : []),
  ...more.marks.filter((m) => m.value !== m.given).map((m) => ({ id: m.column.id, label: columnName(m.column), words: m.value ? 'ON' : 'OFF', was: m.given ? 'on' : 'off' })),
  ...more.needs.filter((n) => !sameNeeds(n.value, n.given)).map((n) => ({ id: n.column.id, label: columnName(n.column), words: needsWords(shown, n.value), was: needsWords(shown, n.given) })),
];

/** The items a line may still need, by name: the game's others. With nothing typed, only what is carried: the rest is found by its name. */
export const needsToPick = (shown: ItemsShown | null | undefined, lines: InventoryItem[], line: InventoryItem, held: Need[], typed: string): { id: string; label: string }[] => {
  const key = (s: string) => s.trim().toLowerCase();
  const q = key(typed);
  const carried = new Set(lines.filter((l) => l.carry !== 'stash').map((l) => key(l.name)));
  return (shown?.list ?? []).map((i) => ({ id: i.id, label: i.label.trim() || i.id }))
    .filter((i) => key(i.label) !== key(line.name) && !held.some((n) => n.item === i.id) && (q ? key(i.label).includes(q) : carried.has(key(i.label))));
};

// ─── CHANGED BY ITS CARD: what its item gives it is nothing of its own ───────

export const withLineWords = (line: InventoryItem, typed: string, given: string): InventoryItem => ({ ...line, description: typed === given ? undefined : typed.slice(0, LIMITS.words) });
export const withLineHeals = (line: InventoryItem, heals: Heals, given: Heals): InventoryItem => ({ ...line, heals: heals === given ? undefined : heals });
const withOwn = (line: InventoryItem, column: ColumnShown, value: unknown): InventoryItem => {
  const values = { ...(isObject(line.values) ? line.values : {}) } as Obj;
  if (value === undefined) delete values[column.id]; else values[column.id] = value;
  return { ...line, values: Object.keys(values).length ? values as InventoryItem['values'] : undefined };
};
export const withLineMark = (line: InventoryItem, column: ColumnShown, on: boolean, given: boolean): InventoryItem => withOwn(line, column, on === given ? undefined : on);
export const withLineNeeds = (line: InventoryItem, column: ColumnShown, needs: Need[], given: Need[]): InventoryItem => withOwn(line, column, sameNeeds(needs, given) ? undefined : needs);
