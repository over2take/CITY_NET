// What a character is carrying, item by item.
//
// This replaces a textarea. Prose is fine for "a photo of her daughter" and useless for
// anything the sheet has to count: ammunition, stims, rations, rope. Every system had the
// same free-text box, so this is one feature four sheets get - the first thing in a long
// while that is not Cities Without Number only.
//
// Weapons are deliberately NOT here. They carry combat stats, they feed the attack picker,
// and they have their own rows and their own stash. What they share is the vocabulary:
// an item is Readied, Stowed, or in the stash, and it means the same thing either place.
//
// Encumbrance is CWN's. Other systems get the table and no Enc column, because inventing a
// carrying rule for a game that does not have one would be worse than not counting.

/** The sheet field holding the array. Same on every system. */
import type { Takes } from './actionKinds';

export const INVENTORY_FIELD = 'inventory';

/** Where a thing is. The same three states weapons use. */
export type CarryState = 'readied' | 'stowed' | 'stash';

export const CARRY_STATES: { value: CarryState; label: string; title: string }[] = [
  { value: 'readied', label: 'R', title: 'Readied — in hand or immediately reachable' },
  { value: 'stowed', label: 'S', title: 'Stowed — packed away, a Main Action to reach' },
  { value: 'stash', label: '—', title: 'Stashed — not on you, and costs no Encumbrance' },
];

export interface InventoryItem {
  name: string;
  /** How many. Ammunition and stims are the reason this exists. */
  qty: number;
  /** Encumbrance of ONE of them. Blank where the system has no such rule. */
  enc: string;
  /**
   * Whether these bundle three-to-one (CWN p48).
   *
   * "Small, regularly-shaped objects such as grenades, pharmaceuticals, rations, and
   * firearm magazines can be wrapped into bundles... Three such items can be tied into a
   * bundle that only counts as one item of encumbrance." So it is not quantity times Enc,
   * and a stack of six stims is two, not six.
   */
  bundled: boolean;
  carry: CarryState;
  /** Where it is, for stashed things. The same note the weapon stash keeps. */
  location: string;
  /** A custom system's item type it is (8a1), where it says: a line made by hand. Else its item's, or the first. */
  type?: string;
  /** Its own column values (8a1), over its item's: { damage: '1d4' }. */
  values?: Record<string, string | number>;
  /** What using it TAKES of a turn (2026-12-17), over its item's or its type's: 'bonus', { kind: 'action', count: 2 } or 'none'. */
  takes?: Takes;
  /**
   * Which of the game's items it is, by id (2026-12-17, the user: a Cutlass renamed "should still be a cutlass just unique with a new
   * name"): set once one is renamed, so its name is its own (backend itemTypes.js itemOfLine). Without it, the item named like it.
   */
  item?: string;
  /** Its WORDS and who its HEALING heals (2026-12-17), over its item's. */
  description?: string;
  heals?: 'one' | 'each' | 'split';
  /** How it attacks and what its hit plays, over its item's or its type's: an NPC tier's own attack (2026-12-29). */
  attacks?: 'melee' | 'ranged';
  animation?: string;
  /** How many each COUNT column has left (8a1): { ammo: 4 }. Full where it says nothing. */
  counts?: Record<string, number>;
  /**
   * Who changed each column made its own, away from its item, and when (G5a): the server's, from what was stored; the sheet
   * only shows it (UNIQUE), and what it sends back is never taken.
   */
  changed?: Record<string, { by: string; gm?: true; at: string }>;
}

const str = (v: unknown): string =>
  typeof v === 'string' ? v : v === undefined || v === null ? '' : String(v);

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

const carryOf = (v: unknown): CarryState => {
  const s = str(v).trim().toLowerCase();
  return s === 'readied' || s === 'stowed' ? s : 'stash';
};

/** Who changed which column (G5a), those well formed: a name and a time; none where none are. */
const changedOf = (v: unknown): { changed?: InventoryItem['changed'] } => {
  if (!isObject(v)) return {};
  const out: NonNullable<InventoryItem['changed']> = {};
  for (const [id, c] of Object.entries(v)) {
    if (isObject(c) && typeof c.by === 'string' && typeof c.at === 'string') out[id] = { by: c.by, ...(c.gm === true ? { gm: true as const } : {}), at: c.at };
  }
  return Object.keys(out).length ? { changed: out } : {};
};

/** An item with every field present, whatever it was handed. */
export const normaliseItem = (raw: unknown): InventoryItem => {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    name: str(r.name),
    // At least one: a row that exists is a thing you have, and zero of something is not
    // an inventory entry, it is a deleted one.
    qty: Math.max(1, Math.floor(num(r.qty)) || 1),
    enc: str(r.enc),
    bundled: r.bundled === true,
    carry: carryOf(r.carry),
    location: str(r.location),
    // A custom system's type, values and counts (8a1), kept as they are where a line has them; the server reads them.
    ...(typeof r.type === 'string' && r.type ? { type: r.type } : {}),
    ...(isObject(r.values) ? { values: { ...r.values } as Record<string, string | number> } : {}),
    ...(isObject(r.counts) ? { counts: { ...r.counts } as Record<string, number> } : {}),
    ...(typeof r.takes === 'string' && r.takes ? { takes: r.takes }
      : isObject(r.takes) && typeof r.takes.kind === 'string' && typeof r.takes.count === 'number' ? { takes: { kind: r.takes.kind, count: r.takes.count } } : {}),
    ...(typeof r.item === 'string' && r.item ? { item: r.item } : {}),
    ...(typeof r.description === 'string' ? { description: r.description } : {}),
    ...(r.heals === 'one' || r.heals === 'each' || r.heals === 'split' ? { heals: r.heals } : {}),
    // How an NPC's own attack attacks and what it plays (2026-12-29); one that is neither is left out.
    ...(r.attacks === 'melee' || r.attacks === 'ranged' ? { attacks: r.attacks } : {}),
    ...(typeof r.animation === 'string' && r.animation ? { animation: r.animation } : {}),
    ...changedOf(r.changed),
  };
};

/**
 * Whatever the sheet holds, as items.
 *
 * Defensive like every other list here: free-form JSON on a sheet people import into and
 * hand-edit, and a table that throws is worse than one that is empty.
 */
export const readInventory = (
  data: Record<string, unknown> | undefined | null,
): InventoryItem[] => {
  let value: unknown = data?.[INVENTORY_FIELD];
  if (typeof value === 'string') {
    if (!value.trim()) return [];
    try { value = JSON.parse(value); } catch { return []; }
  }
  if (!Array.isArray(value)) return [];
  return value.filter((r) => r && typeof r === 'object').map(normaliseItem);
};

export const writeInventory = (items: InventoryItem[]): string => JSON.stringify(items);

/**
 * What one stack costs against Encumbrance.
 *
 * Nothing at all while it is stashed - the stash is not on you. Nothing for an Enc 0 item
 * either: the book says any reasonable number of pocket-sized things can be carried.
 *
 * Bundled stacks divide by three and round up, which is the rule rather than a
 * simplification: three grenades are one item of Encumbrance, and four are two.
 */
export const itemEnc = (item: InventoryItem): number => {
  if (item.carry === 'stash') return 0;
  const each = num(item.enc);
  if (each <= 0) return 0;
  const units = item.bundled ? Math.ceil(item.qty / 3) : item.qty;
  return units * each;
};

/** What the whole inventory adds to each track. */
export const inventoryEnc = (
  data: Record<string, unknown> | undefined | null,
): { readied: number; stowed: number } => {
  let readied = 0;
  let stowed = 0;
  for (const item of readInventory(data)) {
    const cost = itemEnc(item);
    if (item.carry === 'readied') readied += cost;
    else if (item.carry === 'stowed') stowed += cost;
  }
  return { readied, stowed };
};

/** A blank row, for the + button. */
export const blankItem = (): InventoryItem =>
  ({ name: '', qty: 1, enc: '', bundled: false, carry: 'stowed', location: '' });
