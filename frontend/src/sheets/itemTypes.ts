// The builder's ITEM TYPES as logic (8a2; approved mockup docs/mockups/item-types.html, 2026-11-14): what kind of
// thing an item is, and the columns that kind has. Every system starts with GEAR (WEIGHT, PRICE); a type comes from a
// preset or blank, each column one of six kinds, and an item of the type fills its columns. Read from the definition
// and written back; the server checks it (backend systemBuilder/itemTypes.js) and these mirror its limits.
//
// A type of spells (9d3b1; approved mockup docs/mockups/spells-at-the-table.html, 2026-12-09): CAST FROM THE CASTING POOLS and
// PREPARED IN one of the system's slots, set on the type; a CLASSES column of several of the game's classes (backend
// itemTypes.js classesOf: the options of its lists with levels), each item's value their ids. The SPELL preset is both.
//
// The first edit writes the whole list the page shows, GEAR included, so a WEAPONS type added to a system that had
// none keeps GEAR beside it. A column's id is made from its name when it is added and stays, as an item's does.

import type { Definition } from './systemsApi';
import type { Takes } from './actionKinds';
import type { Way } from './attackWays';
import type { AnimationId } from './attackPlays';
import type { Item } from './items';
import { idFor } from './setup';
import { tidyBrings } from './npcs';

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export type ColumnKind = 'number' | 'text' | 'damage' | 'heal' | 'dice' | 'count' | 'pick' | 'classes' | 'per_level' | 'mark' | 'items';
/** A column: its name and kind, with what its kind has (a NUMBER's unit, a COUNT's button, rest and reloads, PICK ONE's words). */
/** `usual` (8b2b): a DAMAGE column's MOST LINES ARE, the damage type a new line of it starts as. */
export interface ItemColumn { id: string; label: string; kind: ColumnKind; unit?: string; button?: string; refill?: string; reload?: string[]; /** What RELOAD TAKES of a turn (sheets/actionKinds.ts); unsaid, nothing. */ reload_takes?: Takes; options?: string[]; usual?: string }
export interface ItemType {
  id: string; label: string; one?: string; columns: ItemColumn[];
  /** Its band on the sheet's GEAR tab (G1): unsaid is PACK. */
  on_sheet?: Band;
  /** The kinds of shop its lines are sold at (8a7a2; ticked in the builder, 8a7b2): unsaid is the General Store. */
  sold_at?: string[];
  /** A type of spells (9d3b1): cast from the casting pools, and the slot each is prepared in (none: always ready). */
  cast?: 'pools';
  prepared?: string;
  /** Whether shops buy its lines back (9d3e): unsaid, not spells, and everything else. */
  buy_back?: boolean;
  /** What using one of them TAKES of a turn (sheets/actionKinds.ts): unsaid, nothing. */
  takes?: Takes;
  /** MELEE or RANGED (sheets/attackWays.ts): unsaid, RANGED for spells and what holds ammunition, else MELEE. */
  attacks?: Way;
  /** What a hit with one plays on the map; unsaid, as its way starts (attackPlays.ts). */
  animation?: AnimationId;
}

/** Where a type's lines sit on the sheet's GEAR tab (G1; approved mockup sheet-gear-layout.html), as the server checks them. */
export type Band = 'equipped' | 'usable' | 'pack';
export const BANDS: { id: Band; label: string; why: string }[] = [
  { id: 'equipped', label: 'EQUIPPED', why: 'EQUIPPED: worn or wielded, at the top of GEAR.' },
  { id: 'usable', label: 'USABLE', why: 'USABLE: used up or used often, like potions, ammo and kits.' },
  { id: 'pack', label: 'PACK', why: 'PACK: everything else that is carried.' },
];
/** A type's band: what it says, else PACK. */
export const bandOf = (type: { on_sheet?: unknown }): Band => (BANDS.some((b) => b.id === type.on_sheet) ? type.on_sheet as Band : 'pack');

export const KINDS: { id: ColumnKind; label: string; why: string }[] = [
  { id: 'number', label: 'NUMBER', why: 'NUMBER: a value, like a WEIGHT or an armor\'s DEFENSE, with a unit if you want one (LB).' },
  { id: 'text', label: 'TEXT', why: 'TEXT: words, like a range of "melee" or "30 ft".' },
  { id: 'damage', label: 'DAMAGE', why: 'DAMAGE: dice that are damage, rolled from the sheet (1d8 + @might_mod).' },
  // 2026-12-15; approved mockup healing-spells: who each item heals is set beside its dice.
  { id: 'heal', label: 'HEALING', why: 'HEALING: dice that give health back (2d4 + 2), rolled from the sheet and sent from the dice tray to who they heal: one person, each in full, or split between them, as each item says.' },
  { id: 'dice', label: 'DICE', why: 'DICE: any other roll from the sheet, a HIT or an effect (2d4 + 2); never damage or healing.' },
  { id: 'count', label: 'COUNT', why: 'COUNT: so many of so many, spent by a button you name and refilled by a rest, or by RELOAD from items carried.' },
  { id: 'pick', label: 'PICK ONE', why: 'PICK ONE: one of the words you list, like LIGHT, MEDIUM, HEAVY.' },
  { id: 'classes', label: 'CLASSES', why: 'CLASSES: several of the game\'s classes, ticked on each item: a spell\'s CLASSES are each class\'s list, and who may buy or cast it.' },
  // A spell's details (9d6b; approved mockup spell-details): dice for each level cast higher, and a mark on or off.
  { id: 'per_level', label: 'PER LEVEL ABOVE', why: 'PER LEVEL ABOVE: dice added to DAMAGE and HEALING for each level a spell is cast above its own, from a higher slot (1d6). Only on a type of spells.' },
  { id: 'mark', label: 'MARK', why: 'MARK: on or off on each item; on, its name shows as a tag on the line, like RITUAL or CONCENTRATION.' },
  // Material components (9d6d2a; approved mockup material-components, answer 5A): on any type.
  { id: 'items', label: 'ITEMS NEEDED', why: 'ITEMS NEEDED: items of this game each one needs, with how many, like a spell\'s materials; USED where using it takes them. The sheet shows whether they are carried; nothing is ever stopped.' },
];
/** The kinds a type's column may be (9d6b): PER LEVEL ABOVE only on a type of spells, unless the column is one already. */
export const kindsFor = (type: { cast?: string }, current?: ColumnKind) => KINDS.filter((k) => k.id !== 'per_level' || type.cast === 'pools' || current === 'per_level');

/**
 * The game's classes (9d3b1, backend itemTypes.js classesOf): each option of its lists with levels, once, by id and name; and
 * (9d4b3) of a list set ITS OPTIONS HAVE SPELL LISTS, a class's subclasses.
 */
export const classesOf = (def: Definition): { id: string; label: string }[] => {
  const seen = new Set<string>();
  return list(def.choices).filter((c): c is Obj => isObject(c) && (c.levelled === true || c.spell_lists === true)).flatMap((c) => list(c.options))
    .filter((o): o is Obj => isObject(o) && typeof o.id === 'string' && !seen.has(o.id) && !!seen.add(o.id))
    .map((o) => ({ id: o.id as string, label: typeof o.label === 'string' && o.label.trim() ? o.label : o.id as string }));
};
const KIND_IDS = KINDS.map((k) => k.id) as string[];

export const LIMITS = { types: 10, columns: 20, options: 20, word: 30, text: 200, /** DAMAGE, DICE and the like. */ dice: 400, count: 1000, reload: 10, unit: 12, label: 40, needs: 10, needed: 99 };

const weight: ItemColumn = { id: 'weight', label: 'WEIGHT', kind: 'number', unit: 'LB' };
const price: ItemColumn = { id: 'price', label: 'PRICE', kind: 'number' };
/** What a system with no types of its own has, as the server's GEAR. */
export const GEAR: ItemType = { id: 'gear', label: 'GEAR', one: 'Gear', columns: [weight, price] };

/**
 * The presets a type starts from: its name, one of it, its columns, and the shop it is suggested SOLD AT (8a7b2; approved
 * mockup types-in-shops.html): WEAPON the Gun Shop, ARMOR the Armorer, CONSUMABLE the Clinic, GEAR the General Store as
 * unsaid. SPELL is sold nowhere, a Magic Shop suggested under + NEW SHOP (PRESET_NEW_SHOP) for a game that sells them.
 */
export const PRESETS: { id: string; label: string; type: ItemType }[] = [
  // HIT first, empty: where a weapon's to-hit goes (1d20 + @might_mod), its +n button on GEAR (8e) before its DAMAGE.
  { id: 'weapon', label: 'WEAPON', type: { id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [
    { id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'range', label: 'RANGE', kind: 'text' },
    { id: 'ammo', label: 'AMMO', kind: 'count', button: 'FIRE' }, weight, price], on_sheet: 'equipped', sold_at: ['gun_shop'] } },
  { id: 'armor', label: 'ARMOR', type: { id: 'armor', label: 'ARMOR', one: 'Armor', columns: [
    { id: 'defense', label: 'DEFENSE', kind: 'number' }, { id: 'type', label: 'TYPE', kind: 'pick', options: ['LIGHT', 'MEDIUM', 'HEAVY'] }, weight, price], on_sheet: 'equipped', sold_at: ['armorer'] } },
  { id: 'gear', label: 'GEAR', type: GEAR },
  { id: 'consumable', label: 'CONSUMABLE', type: { id: 'consumables', label: 'CONSUMABLES', one: 'Consumable', columns: [
    { id: 'uses', label: 'USES', kind: 'count', button: 'USE' }, { id: 'healing', label: 'HEALING', kind: 'heal' }, { id: 'effect', label: 'EFFECT', kind: 'dice' }, weight, price], on_sheet: 'usable', sold_at: ['clinic'] } },
  // A type of spells (9d3b1): LEVEL (0 a cantrip), COST for a pool of points, CLASSES, cast from the pools. Its old CHARGES
  // went: a wand or a staff is an item with uses. PREPARED IN is picked from the system's slots once there is one. (9d6b;
  // approved mockup spell-details, answer 5A) HIT first, as a weapon's, then SAVE's words, AT HIGHER LEVELS, and RITUAL and
  // CONCENTRATION as marks, all empty: a GM deletes what their game doesn't use.
  { id: 'spell', label: 'SPELL', type: { id: 'spells', label: 'SPELLS', one: 'Spell', columns: [
    { id: 'hit', label: 'HIT', kind: 'dice' },
    { id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'cost', label: 'COST', kind: 'number' }, { id: 'classes', label: 'CLASSES', kind: 'classes' },
    { id: 'range', label: 'RANGE', kind: 'text' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'healing', label: 'HEALING', kind: 'heal' }, { id: 'save', label: 'SAVE', kind: 'text' },
    { id: 'higher', label: 'AT HIGHER LEVELS', kind: 'per_level' }, { id: 'ritual', label: 'RITUAL', kind: 'mark' },
    { id: 'concentration', label: 'CONCENTRATION', kind: 'mark' },
    // MATERIALS (9d6d2a; approved mockup material-components): the items a spell needs, empty until picked.
    { id: 'materials', label: 'MATERIALS', kind: 'items' }], on_sheet: 'usable', sold_at: [], cast: 'pools' } },
];
/** The shop + NEW SHOP is filled in with for a type made from a preset, ready to ADD (8a7b2, answered 3). */
export const PRESET_NEW_SHOP: Record<string, string> = { spell: 'Magic Shop' };

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const itemsPart = (def: Definition): Obj => (isObject(def.items) ? def.items : {});

/** Whether the system makes types of its own (none: it has GEAR). */
export const ownTypes = (def: Definition): boolean => list(itemsPart(def).types).some((t) => isObject(t) && typeof t.id === 'string');

/** The system's types, each with its columns of a known kind; GEAR where it makes none. */
export const itemTypes = (def: Definition): ItemType[] => {
  const own = list(itemsPart(def).types).filter((t): t is Obj => isObject(t) && typeof t.id === 'string').map((t) => ({
    ...t, id: t.id as string, label: typeof t.label === 'string' ? t.label : '',
    columns: list(t.columns).filter((c): c is Obj => isObject(c) && typeof c.id === 'string' && KIND_IDS.includes(c.kind as string))
      .map((c) => ({ ...c, id: c.id as string, label: typeof c.label === 'string' ? c.label : '', kind: c.kind as ColumnKind })),
  }) as ItemType);
  return own.length ? own : [copy(GEAR)];
};

/** The type an item is: the one it names, or (9d3c) the first that isn't a type of spells, as the server's. */
export const typeOf = (def: Definition, id: unknown): ItemType => { const types = itemTypes(def); return types.find((t) => t.id === id) ?? types.find((t) => t.cast !== 'pools') ?? types[0]; };

/** The items, as stored (each a record). */
const storedItems = (def: Definition): Obj[] => list(itemsPart(def).list).filter(isObject);

/** What only a spell says (9d6e2b): where its hit and its DC come from. */
const withoutSpellSays = (item: Obj): Obj => { const next = { ...item }; delete next.spell_hit; delete next.spell_dc; delete next.targets; return next; };
/** What an item says of a kind of column its type hasn't got: who it heals and whether it is temporary, and every how many levels its dice come. */
const withoutColumnSays = (item: Obj, type: ItemType): Obj => {
  const has = (kind: ColumnKind) => type.columns.some((c) => c.kind === kind);
  const gone = [...(has('heal') ? [] : ['heals', 'temp']), ...(has('per_level') ? [] : ['higher_every'])].filter((k) => item[k] !== undefined);
  return gone.length ? Object.fromEntries(Object.entries(item).filter(([k]) => !gone.includes(k))) : item;
};

/**
 * The definition with these types and items; an empty list stores nothing. An item that is no longer a spell (another type,
 * or its type no longer cast from the pools) says nothing of a hit, a DC or its targets, as the server refuses it there (9d6e2b); nor one with no
 * HEALING column any more of who it heals (2026-12-15).
 */
const withPart = (def: Definition, types: ItemType[], stored: Obj[] = storedItems(def)): Definition => {
  const typed = { ...def, items: { types } } as Definition;
  const items = stored.map((i) => ((i.spell_hit !== undefined || i.spell_dc !== undefined || i.targets !== undefined) && typeOf(typed, i.type).cast !== 'pools' ? withoutSpellSays(i) : i))
    .map((i) => withoutColumnSays(i, typeOf(typed, i.type)));
  const rest: Obj = { ...itemsPart(def) };
  delete rest.types; delete rest.list;
  const part = { ...rest, ...(types.length ? { types } : {}), ...(items.length ? { list: items } : {}) };
  const next: Definition = { ...def };
  if (Object.keys(part).length) next.items = part; else delete next.items;
  return next;
};

/** A type's name, or a column's, as the pages say it. */
export const nameOf = (t: ItemType) => t.label.trim() || t.id;
export const columnName = (c: ItemColumn) => c.label.trim() || c.id;

/** What the NPC tiers bring, kept to the items, types and columns there are (npcs.ts tidyBrings). */
export const tidied = (def: Definition): Definition => tidyBrings(def, storedItems(def).map((i) => String(i.id)), ownTypes(def) ? itemTypes(def) : []);

/** An item with its type and values: `type` written, `values` only the ones it has. */
const itemWith = (item: Obj, type: string | undefined, values: Obj): Obj => {
  const next: Obj = { ...item };
  if (type === undefined) delete next.type; else next.type = type;
  if (Object.keys(values).length) next.values = values; else delete next.values;
  return next;
};
const valuesOf = (item: Obj): Obj => (isObject(item.values) ? item.values : {});

/** Each item's values kept where `keep` says, for the items of `typeId` as they are now. */
const keepValues = (def: Definition, typeId: string, keep: (columnId: string, value: unknown) => boolean): Obj[] =>
  storedItems(def).map((i) => (typeOf(def, i.type).id !== typeId ? i
    : itemWith(i, i.type as string | undefined, Object.fromEntries(Object.entries(valuesOf(i)).filter(([c, v]) => keep(c, v))))));

// ─── TYPES ──────────────────────────────────────────────────────────────────

/** A new type at the end, from a preset or blank (NEW TYPE, a WEIGHT), its id its own. Null at the most. */
export const withNewType = (def: Definition, preset?: string): { definition: Definition; id: string } | null => {
  const types = itemTypes(def);
  if (types.length >= LIMITS.types) return null;
  const from = PRESETS.find((p) => p.id === preset)?.type ?? { id: 'new_type', label: 'NEW TYPE', one: 'Thing', columns: [weight] };
  const made = copy(from);
  // A CLASSES column only where the game has classes to pick from, as the server refuses one without (9d3b1).
  if (!classesOf(def).length) made.columns = made.columns.filter((c) => c.kind !== 'classes');
  const id = idFor(made.id, types.map((t) => t.id));
  return { definition: withPart(def, [...types, { ...made, id }]), id };
};

/** A type's name or what one of it is called; its id stays. A blank ONE stores nothing. */
export const withType = (def: Definition, id: string, patch: { label?: string; one?: string; on_sheet?: Band; sold_at?: string[]; cast?: 'pools' | null; prepared?: string | null; buy_back?: boolean; takes?: Takes; attacks?: Way; animation?: AnimationId }): Definition =>
  withPart(def, itemTypes(def).map((t) => {
    if (t.id !== id) return t;
    const next = { ...t, ...patch } as ItemType;
    if (typeof next.one === 'string' && !next.one.trim()) delete next.one;
    if (next.animation === undefined) delete next.animation;
    // PACK, as unsaid, stores nothing (G1).
    if (next.on_sheet === 'pack') delete next.on_sheet;
    // Not cast from the pools, or prepared in no slot (9d3b1): nothing stored. Off, nothing is prepared either.
    if (next.cast !== 'pools') { delete next.cast; delete next.prepared; }
    if (typeof next.prepared !== 'string' || !next.prepared) delete next.prepared;
    // As it starts (9d3e), nothing stored.
    if (next.buy_back === (next.cast !== 'pools')) delete next.buy_back;
    if (next.takes === undefined) delete next.takes;
    return next;
  }));

/** A type removed; its items go to the first type left, their values gone. The last type stays. */
export const withoutType = (def: Definition, id: string): Definition => {
  const types = itemTypes(def);
  if (types.length <= 1) return def;
  // An item that said nothing was the first type: with the first gone, it is the new first and keeps no values either.
  return tidied(withPart(def, types.filter((t) => t.id !== id), storedItems(def).map((i) => (typeOf(def, i.type).id !== id ? i : itemWith(i, undefined, {})))));
};

/**
 * A type made the DEFAULT (8aL1; approved mockup docs/mockups/items-layout.html, 2026-11-14): moved to the top, where a
 * line that is no item lands and a new item starts. An item that said nothing was the old default, and is said to be it,
 * so none changes type. Already the default, or gone: as it was.
 */
export const withDefaultType = (def: Definition, id: string): Definition => {
  const types = itemTypes(def);
  const at = types.findIndex((t) => t.id === id);
  if (at <= 0) return def;
  const was = types[0].id;
  return withPart(def, [types[at], ...types.filter((t) => t.id !== id)],
    storedItems(def).map((i) => (typeof i.type === 'string' && types.some((t) => t.id === i.type) ? i : itemWith(i, was, valuesOf(i)))));
};

// ─── COLUMNS ────────────────────────────────────────────────────────────────

const withColumns = (def: Definition, typeId: string, change: (columns: ItemColumn[]) => ItemColumn[], items?: Obj[]): Definition =>
  withPart(def, itemTypes(def).map((t) => (t.id !== typeId ? t : { ...t, columns: change(t.columns) })), items);

/** A new NUMBER column at the end of a type. Null at the most. */
export const withNewColumn = (def: Definition, typeId: string): { definition: Definition; id: string } | null => {
  const type = itemTypes(def).find((t) => t.id === typeId);
  if (!type || type.columns.length >= LIMITS.columns) return null;
  const id = idFor('new column', type.columns.map((c) => c.id));
  return { definition: withColumns(def, typeId, (cs) => [...cs, { id, label: 'NEW COLUMN', kind: 'number' }]), id };
};

/** Only the parts a kind has, each kept as the server checks it. */
const kept = (c: ItemColumn): ItemColumn => {
  const next: ItemColumn = { id: c.id, label: c.label, kind: c.kind };
  if (c.kind === 'number' && typeof c.unit === 'string' && c.unit.trim()) next.unit = c.unit.slice(0, LIMITS.unit);
  if (c.kind === 'count') {
    if (typeof c.button === 'string' && c.button.trim()) next.button = c.button.slice(0, LIMITS.word);
    if (typeof c.refill === 'string' && c.refill) next.refill = c.refill;
    const reload = [...new Set((c.reload ?? []).filter((r) => typeof r === 'string'))].slice(0, LIMITS.reload);
    if (reload.length) next.reload = reload;
    // With nothing to reload from there is no RELOAD to take anything.
    if (reload.length && c.reload_takes !== undefined) next.reload_takes = c.reload_takes;
  }
  if (c.kind === 'pick') next.options = (c.options ?? []).slice(0, LIMITS.options);
  if (c.kind === 'damage' && typeof c.usual === 'string' && c.usual) next.usual = c.usual;
  return next;
};

/**
 * A column's name, kind or what its kind has; its id stays. A new kind keeps only its own parts (PICK ONE starting
 * with no words) and the items of the type lose their value for it, which no longer fits; PICK ONE's words changed,
 * an item's word that is gone goes too.
 */
export const withColumn = (def: Definition, typeId: string, columnId: string,
  patch: { label?: string; kind?: ColumnKind; unit?: string; button?: string; refill?: string; reload?: string[]; reload_takes?: Takes; options?: string[]; usual?: string }): Definition => {
  const was = itemTypes(def).find((t) => t.id === typeId)?.columns.find((c) => c.id === columnId);
  if (!was) return def;
  const next = kept({ ...was, ...patch });
  const items = next.kind !== was.kind ? keepValues(def, typeId, (c) => c !== columnId)
    : next.kind === 'pick' ? keepValues(def, typeId, (c, v) => c !== columnId || (next.options ?? []).includes(v as string))
      : undefined;
  return withColumns(def, typeId, (cs) => cs.map((c) => (c.id === columnId ? next : c)), items);
};

/** A column removed, with each item's value for it. */
export const withoutColumn = (def: Definition, typeId: string, columnId: string): Definition =>
  tidied(withColumns(def, typeId, (cs) => cs.filter((c) => c.id !== columnId), keepValues(def, typeId, (c) => c !== columnId)));

/** PICK ONE's words from what the GM types: split at commas, trimmed, each once, the blanks dropped. */
export const wordsFrom = (text: string): string[] => [...new Set(text.split(',').map((w) => w.trim()).filter(Boolean))];

// ─── AN ITEM'S TYPE AND VALUES ──────────────────────────────────────────────

/** An item made another type: the values of columns the new type has too, of the same kind, are kept. */
export const withItemType = (def: Definition, itemId: string, typeId: string): Definition => {
  const to = itemTypes(def).find((t) => t.id === typeId);
  if (!to) return def;
  return withPart(def, ownTypes(def) ? itemTypes(def) : [], storedItems(def).map((i) => {
    if (i.id !== itemId) return i;
    const from = typeOf(def, i.type);
    const same = (c: string) => { const a = from.columns.find((x) => x.id === c); const b = to.columns.find((x) => x.id === c); return !!a && !!b && a.kind === b.kind; };
    const moved = itemWith(i, typeId, Object.fromEntries(Object.entries(valuesOf(i)).filter(([c]) => same(c))));
    // Its price goes with it (8a7a3b1): into the new type's PRICE column, or its own where the new type has none.
    const price = rawPrice(def, i);
    if (!isPrice(price)) return moved;
    delete moved.price;
    if (to.columns.some(isPriceColumn)) return itemWith(moved, typeId, { ...valuesOf(moved), [PRICE_COLUMN]: price });
    return { ...moved, price };
  }));
};

/** One of an item's values; undefined, blank words or no classes takes it away. */
/** One of an item's values set: blank, none, false (a MARK off, 9d6b) or an empty list takes it away. */
export const withItemValue = (def: Definition, itemId: string, columnId: string, value: string | number | string[] | boolean | Need[] | undefined): Definition =>
  withPart(def, ownTypes(def) ? itemTypes(def) : [], storedItems(def).map((i) => {
    if (i.id !== itemId) return i;
    const values = { ...valuesOf(i) };
    if (value === undefined || value === false || (typeof value === 'string' && !value.trim()) || (Array.isArray(value) && !value.length)) delete values[columnId]; else values[columnId] = value;
    return itemWith(i, i.type as string | undefined, values);
  }));

/** What a spell says of its hit or its DC (9d6e2b; sheets/spellCasting.ts): undefined takes it away. */
export const withSpellSays = (def: Definition, itemId: string, patch: { spell_hit?: object; spell_dc?: object | undefined }): Definition =>
  withPart(def, ownTypes(def) ? itemTypes(def) : [], storedItems(def).map((i) => {
    if (i.id !== itemId) return i;
    const next: Obj = { ...i, ...patch };
    for (const k of ['spell_hit', 'spell_dc']) if (next[k] === undefined) delete next[k];
    return next;
  }));

/** Who a HEALING item heals (2026-12-15): ONE is unsaid. */
/** An item with some of its own keys set; one undefined taken off. */
export const withItemKeys = (def: Definition, itemId: string, patch: Obj): Definition => withPart(def, ownTypes(def) ? itemTypes(def) : [], storedItems(def).map((i) => (i.id !== itemId ? i
  : Object.fromEntries(Object.entries({ ...i, ...patch }).filter(([, v]) => v !== undefined)))));
export const withHeals = (def: Definition, itemId: string, heals: 'one' | 'each' | 'split'): Definition =>
  withPart(def, ownTypes(def) ? itemTypes(def) : [], storedItems(def).map((i) => {
    if (i.id !== itemId) return i;
    const next: Obj = { ...i };
    if (heals === 'one') delete next.heals; else next.heals = heals;
    return next;
  }));

// ─── ITEMS NEEDED (9d6d2a; approved mockup material-components, 2026-12-12) ──

/** One item an ITEMS NEEDED value names (backend itemTypes.js): which, how many (1 to 99), and whether a use takes them. */
export interface Need { item: string; count: number; used?: true }

/** What an item's ITEMS NEEDED column holds, as the builder shows it: each of the game's items once, how many held 1 to 99. */
export const needsOf = (def: Definition, item: { type?: unknown; values?: unknown }, columnId: string): Need[] => {
  const value = itemValues(def, item)[columnId];
  const known = new Set(storedItems(def).map((i) => i.id));
  const seen = new Set<string>();
  return (Array.isArray(value) ? value : []).filter((n): n is Obj => isObject(n) && typeof n.item === 'string' && known.has(n.item) && !seen.has(n.item) && !!seen.add(n.item))
    .map((n) => ({ item: n.item as string, count: Number.isInteger(n.count) ? Math.min(LIMITS.needed, Math.max(1, n.count as number)) : 1, ...(n.used === true ? { used: true as const } : {}) }));
};

/** The items an item may still need: the game's others, not already needed, by name. */
export const needChoices = (def: Definition, itemId: string, held: Need[]): { id: string; label: string }[] =>
  storedItems(def).filter((i) => typeof i.id === 'string' && i.id !== itemId && !held.some((n) => n.item === i.id))
    .map((i) => ({ id: i.id as string, label: typeof i.label === 'string' && i.label.trim() ? i.label.trim() : i.id as string }));

/** ITEMS NEEDED as words, for a line shown: "Sulfur Pinch ×1 · USED; Chalk ×2 · KEPT". */
export const needsWords = (def: Definition, needs: Need[]): string => needs.map((n) => {
  const found = storedItems(def).find((i) => i.id === n.item);
  const name = found && typeof found.label === 'string' && found.label.trim() ? found.label.trim() : n.item;
  return `${name} ×${n.count}${n.used ? ' · USED' : ' · KEPT'}`;
}).join('; ');

/** An item deleted (9d6d2a): taken out of every other item's ITEMS NEEDED, as RELOADS FROM lets it go. */
export const withoutNeedOf = (def: Definition, itemId: string): Definition => {
  const columns = new Set(itemTypes(def).flatMap((t) => t.columns.filter((c) => c.kind === 'items').map((c) => c.id)));
  const named = (i: Obj) => Object.entries(valuesOf(i)).some(([c, v]) => columns.has(c) && Array.isArray(v) && v.some((n) => isObject(n) && n.item === itemId));
  if (!columns.size || !storedItems(def).some(named)) return def;
  return withPart(def, ownTypes(def) ? itemTypes(def) : [], storedItems(def).map((i) => {
    if (!named(i)) return i;
    const values = { ...valuesOf(i) };
    for (const c of columns) {
      if (!Array.isArray(values[c])) continue;
      const left = (values[c] as unknown[]).filter((n) => !(isObject(n) && n.item === itemId));
      if (left.length) values[c] = left; else delete values[c];
    }
    return itemWith(i, i.type as string | undefined, values);
  }));
};

/** An item's values for its type's columns, those it has. */
export const itemValues = (def: Definition, item: { type?: unknown; values?: unknown }): Obj => {
  const values = isObject(item.values) ? item.values : {};
  return Object.fromEntries(typeOf(def, item.type).columns.filter((c) => Object.prototype.hasOwnProperty.call(values, c.id)).map((c) => [c.id, values[c.id]]));
};

// ─── AN ITEM'S PRICE AND IN SHOPS (8a7a3b1) ─────────────────────────────────

/** A type's own column read as an item's price (backend itemTypes.js, 8a7a3a): a NUMBER column called `price`. */
export const PRICE_COLUMN = 'price';
/** The most an item can cost, as the server checks it. */
export const MOST_PRICE = 1000000000;
const isPrice = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MOST_PRICE;
const isPriceColumn = (c: ItemColumn) => c.id === PRICE_COLUMN && c.kind === 'number';

/** The type's PRICE column an item's price is kept in, or undefined: then the item keeps its own `price`. */
export const priceColumnOf = (def: Definition, item: { type?: unknown }): ItemColumn | undefined => typeOf(def, item.type).columns.find(isPriceColumn);

/** An item's price as the server reads it (itemPrice): its own, else its type's PRICE column's value; undefined with neither. */
const rawPrice = (def: Definition, item: Obj): unknown => {
  if (item.price !== undefined) return item.price;
  const value = valuesOf(item)[PRICE_COLUMN];
  return priceColumnOf(def, item) && isPrice(value) ? value : undefined;
};

/** An item's price, for its PRICE box: undefined where it has none (or one the server would refuse). */
export const itemPriceOf = (def: Definition, item: Item): number | undefined => { const p = rawPrice(def, item as unknown as Obj); return isPrice(p) ? p : undefined; };

/** Whether the shops sell it (backend inShops): as its switch says; one saved before the switch was, by whether it has a price. */
export const inShopsOf = (def: Definition, item: Item): boolean =>
  (typeof item.in_shops === 'boolean' ? item.in_shops : rawPrice(def, item as unknown as Obj) !== undefined);

/** Whether it is IN SHOPS with no price: a problem until it has one or is turned off, as the server lists it. */
export const priceNeeded = (def: Definition, item: Item): boolean => item.in_shops === true && rawPrice(def, item as unknown as Obj) === undefined;

/** An item's price: in its type's PRICE column where it has one, else its own; undefined takes it away. */
export const withItemPrice = (def: Definition, itemId: string, price: number | undefined): Definition =>
  withPart(def, ownTypes(def) ? itemTypes(def) : [], storedItems(def).map((i) => {
    if (i.id !== itemId) return i;
    const next: Obj = { ...i };
    delete next.price;
    if (priceColumnOf(def, i)) {
      const values = { ...valuesOf(i) };
      if (price === undefined) delete values[PRICE_COLUMN]; else values[PRICE_COLUMN] = price;
      return itemWith(next, i.type as string | undefined, values);
    }
    return price === undefined ? next : { ...next, price };
  }));

/** Whether the shops sell an item, as it is switched. */
export const withInShops = (def: Definition, itemId: string, on: boolean): Definition =>
  withPart(def, ownTypes(def) ? itemTypes(def) : [], storedItems(def).map((i) => (i.id === itemId ? { ...i, in_shops: on } : i)));

/** Whether shops buy a type's lines back (9d3e; backend itemTypes.js buysBack): as it says, else all but spells. */
export const typeBuysBack = (type: ItemType): boolean => type.buy_back ?? type.cast !== 'pools';
/** One thing an item says over its type; undefined, as its type. */
const withOwn = (def: Definition, itemId: string, key: 'buy_back' | 'takes' | 'attacks' | 'animation' | 'critical' | 'armor_counts', said: unknown): Definition =>
  withPart(def, ownTypes(def) ? itemTypes(def) : [], storedItems(def).map((i) => {
    if (i.id !== itemId) return i;
    const next: Obj = { ...i, [key]: said };
    if (said === undefined) delete next[key];
    return next;
  }));
/** An item's own BUY BACK: yes, no, or (undefined) as its type. */
export const withBuyBack = (def: Definition, itemId: string, back: boolean | undefined): Definition => withOwn(def, itemId, 'buy_back', back);
/** What using an item TAKES: a kind of action, 'none', or (undefined) as its type. */
export const withItemTakes = (def: Definition, itemId: string, takes: Takes | undefined): Definition => withOwn(def, itemId, 'takes', takes);
/** How an item attacks: MELEE, RANGED, or (undefined) as its type. */
export const withItemAttacks = (def: Definition, itemId: string, attacks: Way | undefined): Definition => withOwn(def, itemId, 'attacks', attacks);
/** What a hit with an item plays: its own, or (undefined) as it starts. */
export const withItemAnimation = (def: Definition, itemId: string, animation: AnimationId | undefined): Definition => withOwn(def, itemId, 'animation', animation);
/** An item's own THIS OR HIGHER for a critical; blank, the game's. */
export const withItemCritical = (def: Definition, itemId: string, text: string): Definition => withOwn(def, itemId, 'critical', text.trim() ? text : undefined);
/** How a target's armor counts against an item, HALF or NOT AT ALL; undefined, in full. */
export const withItemArmorCounts = (def: Definition, itemId: string, counts: import('./armorTakes').ArmorCounts | undefined): Definition => withOwn(def, itemId, 'armor_counts', counts);

// ─── WHAT ELSE GOES WITH A REST OR AN ITEM ──────────────────────────────────

/** Every COUNT that a rest refilled refilled by nothing: the rest is gone. */
export const withoutRefillBy = (def: Definition, restId: string): Definition => {
  if (!ownTypes(def) || !itemTypes(def).some((t) => t.columns.some((c) => c.refill === restId))) return def;
  return withPart(def, itemTypes(def).map((t) => ({ ...t, columns: t.columns.map((c) => (c.refill === restId ? kept({ ...c, refill: undefined }) : c)) })));
};

/** Every COUNT reloaded from an item no longer reloaded from it: the item is gone. */
export const withoutReloadFrom = (def: Definition, itemId: string): Definition => {
  if (!ownTypes(def) || !itemTypes(def).some((t) => t.columns.some((c) => (c.reload ?? []).includes(itemId)))) return def;
  return withPart(def, itemTypes(def).map((t) => ({ ...t, columns: t.columns.map((c) => (!(c.reload ?? []).includes(itemId) ? c
    : kept({ ...c, reload: (c.reload ?? []).filter((r) => r !== itemId) }))) })));
};
