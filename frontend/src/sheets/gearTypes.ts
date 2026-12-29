// A custom system's gear as a table per item type (8a3a; approved mockup docs/mockups/item-types.html, 2026-11-14). The
// types come in the render copy (backend itemTypes.js typesShown); each line of the inventory is one: the type it says,
// else the type of the item of its name (as 7e matches by name), else the first. Its columns are its own values, else
// its item's, where the item is of the same type: the server's lineColumns (backend itemTypes.js), mirrored. A line
// made by hand ("a stick, 1d4") says its type and fills its own. Pure, so the table only draws.

import { NONE, takesParts, type Takes } from './actionKinds';
import type { KindShown, TakesShown } from './actionsTab';
import type { InventoryItem } from './inventory';
import type { ItemsShown, ItemShown } from './gearItems';
import { findWords, textHasEvery } from './findWords';
import { lineMore, ownSaid, type LineMore, type OwnSaid } from './lineMore';

export type ColumnKind = 'number' | 'text' | 'damage' | 'heal' | 'dice' | 'count' | 'pick' | 'per_level';
/** A column as the render copy says it: its name and kind, with a NUMBER's unit, PICK ONE's words, a COUNT's button. */
/** `usual` (8b2b): a DAMAGE column's MOST LINES ARE, by the name a hit says (FIRE). */
export interface ColumnShown { id: string; label: string; kind: ColumnKind; unit?: string; options?: string[]; button?: string; refill?: string; reload?: string[]; /** What RELOAD TAKES of a turn (2026-12-16). */ reload_takes?: import('./actionsTab').TakesShown; usual?: string }
/** A type as the render copy says it: its name, what one is called, its columns. */
export interface TypeShown {
  id: string; label: string; one: string; columns: ColumnShown[];
  /** The kinds of shop that sell its lines (8a7a2), as the server works them out: the General Store where the GM said none. */
  sold_at?: string[];
  /** Its band on the GEAR tab (G1), as the server works it out: PACK where unsaid. */
  on_sheet?: 'equipped' | 'usable' | 'pack';
  /** A type of spells (9d3a): cast from the casting pools, and the slot they are prepared in. Its lines are on ACTIONS, never GEAR. */
  cast?: 'pools';
  prepared?: string;
  /** What using one made by hand TAKES of a turn (2026-12-16); an item of the game's says its own. */
  takes?: import('./actionsTab').TakesShown;
  /** MELEE or RANGED (2026-12-22), where its things can attack; one of its items may say its own. */
  attacks?: import('./attackWays').Way;
  /** Its MARK columns (9d6c1; approved mockup spell-details), kept apart from the cells: each a tag beside a line's name. */
  marks: ColumnShown[];
  /** Its ITEMS NEEDED columns (9d6d), apart from the cells too: what its card asks of them is sheets/lineMore.ts. */
  needs?: ColumnShown[];
}

/** The type of a line that names none (9d3c), as the server's: the first that isn't a type of spells, or the first. */
export const defaultType = <T extends { cast?: string }>(types: T[]): T => types.find((t) => t.cast !== 'pools') ?? types[0];
export type Value = string | number;

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const KINDS = ['number', 'text', 'damage', 'heal', 'dice', 'count', 'pick', 'per_level'];
/** The most a COUNT holds, and the longest words, as the server's limits. */
export const LIMITS = { count: 1000, text: 200, /** DAMAGE, DICE and the like. */ dice: 400 };

/** The system's types, those well formed enough to draw; none where the render copy has none. */
export const typesOf = (shown: ItemsShown | null | undefined): TypeShown[] =>
  (Array.isArray(shown?.types) ? shown!.types : []).filter((t): t is TypeShown => isObject(t) && typeof t.id === 'string' && Array.isArray(t.columns))
    .map((t) => ({ ...t, label: t.label || t.id, one: t.one || t.label || t.id,
      columns: t.columns.filter((c): c is ColumnShown => isObject(c) && typeof c.id === 'string' && KINDS.includes(c.kind)),
      marks: t.columns.filter((c): c is ColumnShown => isObject(c) && typeof c.id === 'string' && (c as { kind?: string }).kind === 'mark'),
      needs: t.columns.filter((c): c is ColumnShown => isObject(c) && typeof c.id === 'string' && (c as { kind?: string }).kind === 'items') }));

/** Whether a value fits its column. Dice are any words here: the server says when one reads a name it hasn't. */
export const fits = (column: ColumnShown, v: unknown): v is Value => {
  switch (column.kind) {
    case 'number': return typeof v === 'number' && Number.isFinite(v);
    case 'text': return typeof v === 'string' && v.length <= LIMITS.text;
    case 'damage': case 'heal': case 'dice': case 'per_level': return typeof v === 'string' && !!v.trim() && v.length <= LIMITS.dice;
    case 'count': return Number.isInteger(v) && (v as number) >= 0 && (v as number) <= LIMITS.count;
    case 'pick': return typeof v === 'string' && (column.options ?? []).includes(v);
    default: return false;
  }
};

const key = (name: string) => name.trim().toLowerCase();
/**
 * The game's item a line is (backend itemTypes.js itemOfLine, mirrored): the one its `item` names, once renamed, and nothing else;
 * without one, the one named like it.
 */
export const itemOfLine = (shown: ItemsShown | null | undefined, line: InventoryItem): ItemShown | undefined =>
  (line.item ? (shown?.list ?? []).find((i) => i.id === line.item) : (shown?.list ?? []).find((i) => key(i.label || i.id) === key(line.name)));
/** Whether a line is an item, by the same rule. */
export const lineIsItem = (line: InventoryItem, item: { id: string; label: string }): boolean =>
  (line.item ? line.item === item.id : !!key(line.name) && key(line.name) === key(item.label || item.id));
/**
 * A line with a new name (2026-12-17): one of the game's items keeps which it is, so renamed it stays that item, UNIQUE by its name;
 * `item` what it is now.
 */
export const withLineName = (line: InventoryItem, name: string, item: ItemShown | undefined): InventoryItem =>
  ({ ...line, name, ...(item && !item.id.startsWith('own:') && !line.item ? { item: item.id } : {}) });

/**
 * One column of a line: its own value, its item's, and the one that counts (its own where it fits). `unique` where the line
 * is its item's, of its type, and its own isn't the item's (G5b; the server's uniqueLines.js, mirrored): the item made unique.
 */
export interface Cell {
  column: ColumnShown; own?: Value; given?: Value; value?: Value; unique?: true;
  /** A spell's HIT that is its caster's class's (9d6e3a): whose, in words for its "?"; `classless` where they cast with none. */
  why?: string; classless?: true;
  /** A spell's SAVE with its DC worked out (9d6e3a), said after its words. */
  dc?: number;
  /** What @cast_mod is in a spell's dice here (2026-12-28), worked out by the server (castMod.ts). */
  castMod?: number;
}
/**
 * What a line TAKES of a turn (2026-12-17, the user: "we are missing what action type it is"), in a game with kinds of action: its own,
 * what its item or its type gives it, each also in words, and `unique` as a cell's. NONE of its own is the kind 'none'.
 */
export interface LineTakes { own?: TakesShown; given?: TakesShown; words: string; was: string; ofItem: boolean; unique?: true }
/** A line's type, the item it is named like, its cells in its type's order, and (9d6c1) the names of its MARKs that are on. */
export interface LineColumns {
  type: TypeShown; item?: ItemShown; cells: Cell[]; marks: string[]; takes?: LineTakes;
  /** Its WORDS, MARKs, ITEMS NEEDED and HEALS (2026-12-17), and those it made its own, away from its item's. */
  more?: LineMore; said?: OwnSaid[];
  /** How it attacks, where the line itself says (an NPC tier's own attack, 2026-12-29). */
  attacks?: import('./attackWays').Way;
}
/** A line's own TAKES among who changed what, as the server keeps it (uniqueLines.js TAKES): no column's id starts with _. */
const TAKES = '_takes';
const lineTakes = (kinds: KindShown[], line: InventoryItem, given: TakesShown | undefined, ofItem: boolean): LineTakes => {
  const says = takesParts(line.takes);
  const own = says.kind === NONE || kinds.some((k) => k.id === says.kind) ? says : undefined;
  const words = (t: TakesShown | undefined) => { const kind = t && kinds.find((k) => k.id === t.kind); return kind ? `${kind.label.toUpperCase()}${t.count > 1 ? ` ×${t.count}` : ''}` : 'NONE'; };
  return { ...(own ? { own } : {}), ...(given ? { given } : {}), words: words(own ?? given), was: words(given), ofItem, ...(ofItem && own && words(own) !== words(given) ? { unique: true as const } : {}) };
};

/** The kinds that roll from the sheet. */
export const rollsFrom = (kind: string): boolean => kind === 'damage' || kind === 'heal' || kind === 'dice';

const named = (column: ColumnShown, id: string) => column.id === id || (column.label || '').trim().toUpperCase() === id.toUpperCase();
/** A type's HIT, DICE, and its SAVE, TEXT, by id or name, as the server finds them (spellHit.js isHit, itemTypes.js isSave). */
export const isHitColumn = (column: ColumnShown): boolean => column.kind === 'dice' && named(column, 'hit');
export const isSaveColumn = (column: ColumnShown): boolean => column.kind === 'text' && named(column, 'save');

/** Whose a class's HIT is, for its "?" (9d6e3a): "MAGE'S SPELL HIT + 8", "BARD'S SPELL HIT, higher than MAGE'S", "NO CASTING CLASS + 8". */
export const hitWhy = (hit: NonNullable<ItemShown['hit']>): string => {
  const mod = hit.mod ? ` ${hit.mod > 0 ? '+' : '−'} ${Math.abs(hit.mod)}` : '';
  if (!hit.of) return `NO CASTING CLASS${mod}`;
  return `${hit.of}'S SPELL HIT${mod}${hit.over.length ? `, higher than ${hit.over.map((n) => `${n}'S`).join(' and ')}` : ''}`;
};

/** A line's type and columns. Null where the system has no types. */
export const lineColumns = (shown: ItemsShown | null | undefined, line: InventoryItem): LineColumns | null => {
  const types = typesOf(shown);
  if (!types.length) return null;
  const item = itemOfLine(shown, line);
  const type = types.find((t) => t.id === line.type) ?? (item ? types.find((t) => t.id === item.type) : undefined) ?? defaultType(types);
  const own = isObject(line.values) ? line.values : {};
  // An item's values count only on a line of its own type: made a WEAPON, the Pistol Rounds keep none.
  const ofItem = !!item && (types.find((t) => t.id === item.type) ?? defaultType(types)).id === type.id;
  const given = ofItem && isObject(item.values) ? item.values : {};
  // Its SAVE's DC, worked out by the server: its item's here, or that of a spell they wrote.
  const dc = ofItem ? item.dc : item || line.item ? undefined : shown?.own_dc?.[`own:${key(line.name)}`];
  const castMod = ofItem ? item.cast_mod : item || line.item ? undefined : shown?.own_mod?.[`own:${key(line.name)}`];
  const more = lineMore(shown, line, type, ofItem ? item : undefined);
  // Renamed, its NAME is its own too.
  const said = ofItem ? [...(line.item && key(line.name) !== key(item.label) ? [{ id: '_name', label: 'NAME', words: line.name.trim() || 'none', was: item.label }] : []), ...ownSaid(shown, more)] : [];
  return {
    type, ...(item ? { item } : {}), ...(line.attacks ? { attacks: line.attacks } : {}), more, ...(said.length ? { said } : {}),
    ...(shown?.kinds?.length ? { takes: lineTakes(shown.kinds, line, ofItem ? item.takes : type.takes, ofItem) } : {}),
    // A MARK is on where the line or its item says so (9d6c1).
    marks: more.marks.filter((m) => m.value).map(({ column: m }) => (m.label || m.id).toUpperCase()),
    cells: type.columns.map((column) => {
      const o = fits(column, own[column.id]) ? own[column.id] as Value : undefined;
      // A spell's HIT from its class (9d6e3a) is what the item gives it here, as the server rolls it.
      const said = ofItem && item.hit && column.id === type.columns.find(isHitColumn)?.id ? item.hit : undefined;
      const g = said ? said.text : fits(column, given[column.id]) ? given[column.id] as Value : undefined;
      const value = o ?? g;
      // Read loosely, as the server does: 3 and "3", and spaces around, are the item's own; blank is nothing of its own.
      const unique = ofItem && o !== undefined && String(o).trim() !== String(g ?? '').trim();
      return { column, ...(o !== undefined ? { own: o } : {}), ...(g !== undefined ? { given: g } : {}), ...(value !== undefined ? { value } : {}), ...(unique ? { unique: true as const } : {}),
        ...(said && o === undefined ? { why: hitWhy(said), ...(said.of ? {} : { classless: true as const }) } : {}),
        ...(typeof dc === 'number' && value !== undefined && column.id === type.columns.find(isSaveColumn)?.id ? { dc } : {}), ...(typeof castMod === 'number' && rollsFrom(column.kind) ? { castMod } : {}) };
    }),
  };
};

/** An item as this line has it (2026-12-17; backend items.js heldItem, mirrored): its values with those the line made its own. */
export const heldItem = (columns: LineColumns): ItemShown | undefined => {
  const { item } = columns;
  const own = columns.cells.filter((c) => c.unique);
  const held = item && own.length ? { ...item, values: { ...item.values, ...Object.fromEntries(own.map((c) => [c.column.id, c.own!])) } } : item;
  return held && columns.said ? { ...held, description: columns.more!.words.value, ...(columns.more!.heals ? { heals: columns.more!.heals.value } : {}) } : held;
};

/** One line in its table: where it is in the inventory, and its columns. */
export interface TableRow { index: number; line: InventoryItem; columns: LineColumns }
/** The gear as a table per type, in the system's order, every type there even with no lines. Empty where it has none. */
export const gearTables = (shown: ItemsShown | null | undefined, lines: InventoryItem[]): { type: TypeShown; rows: TableRow[] }[] => {
  const tables = typesOf(shown).map((type) => ({ type, rows: [] as TableRow[] }));
  lines.forEach((line, index) => {
    const columns = lineColumns(shown, line);
    if (columns) tables.find((t) => t.type.id === columns.type.id)!.rows.push({ index, line, columns });
  });
  return tables;
};

/**
 * The GEAR tab's bands (G2; approved mockup docs/mockups/sheet-gear-layout.html, layout A, 2026-11-20): EQUIPPED, USABLE and
 * PACK, each type's lines in its type's band (its ON THE SHEET, G1; PACK where unsaid), in hand first; and STASH, every line
 * left in the stash whatever its type. Within a band, a group per type that has lines. A line worn, attuned or installed
 * (`on`, by its place) is on you, so EQUIPPED whatever its type's band (the user, 2026-11-22: "my Cutlass is worn, should it
 * be in EQUIPPED?"); in the stash it is still the STASH's.
 */
export type GearBand = 'equipped' | 'usable' | 'pack' | 'stash';
export const GEAR_BANDS: { id: GearBand; label: string }[] = [
  { id: 'equipped', label: 'EQUIPPED' }, { id: 'usable', label: 'USABLE' }, { id: 'pack', label: 'PACK' }, { id: 'stash', label: 'STASH' },
];
export interface BandShown { band: GearBand; label: string; count: number; groups: { type: TypeShown; rows: TableRow[] }[]; loose: { type: TypeShown; row: TableRow }[]; }
/** Never a spell (2026-12-17, the user: "so no spells in gear"): those are on ACTIONS and in SPELLBOOK.EXE. */
export const gearBands = (shown: ItemsShown | null | undefined, lines: InventoryItem[], on: (index: number) => boolean = () => false): BandShown[] => {
  const bands: BandShown[] = GEAR_BANDS.map((b) => ({ band: b.id, label: b.label, count: 0, groups: [], loose: [] }));
  const at = (id: GearBand) => bands.find((b) => b.band === id)!;
  const inHand = (r: TableRow) => (r.line.carry === 'readied' ? 0 : 1);
  const inOrder = (rows: TableRow[]) => rows.map((r, n) => ({ r, n })).sort((a, b) => inHand(a.r) - inHand(b.r) || a.n - b.n).map(({ r }) => r);
  for (const { type, rows } of gearTables(shown, lines)) {
    if (type.cast === 'pools') continue;
    const here = rows.filter((r) => r.line.carry !== 'stash');
    for (const row of rows.filter((r) => r.line.carry === 'stash')) at('stash').loose.push({ type, row });
    const home: GearBand = type.on_sheet === 'equipped' || type.on_sheet === 'usable' ? type.on_sheet : 'pack';
    // Its type's band, and EQUIPPED for what is on you: a group each, in the system's order of types.
    const worn = here.filter((r) => on(r.index));
    const rest = here.filter((r) => !on(r.index));
    if (home === 'equipped') { if (here.length) at('equipped').groups.push({ type, rows: inOrder(here) }); }
    else {
      if (worn.length) at('equipped').groups.push({ type, rows: inOrder(worn) });
      if (rest.length) at(home).groups.push({ type, rows: inOrder(rest) });
    }
  }
  for (const b of bands) b.count = b.groups.reduce((n, g) => n + g.rows.length, 0) + b.loose.length;
  return bands;
};

/**
 * The closed bands something landed in between two drawings (G3; the user, 2026-11-22: the header's number tells people
 * there are things in it; a closed one a thing was just put into, worn or bought, should catch the eye): a closed band whose
 * count went up. Nothing before the first drawing, so opening the sheet says nothing new.
 */
export const landedIn = (before: Partial<Record<GearBand, number>> | null, after: Partial<Record<GearBand, number>>, shut: Set<GearBand>): GearBand[] =>
  before ? GEAR_BANDS.map((b) => b.id).filter((id) => shut.has(id) && (after[id] ?? 0) > (before[id] ?? 0)) : [];

/**
 * FIND on the GEAR tab (G4; approved mockup docs/mockups/sheet-gear-layout.html, decision 4, "as you type"; always shown,
 * the user 2026-11-22). A line is found by its name, its type, its band, where it is carried and where it is, and each
 * column it has with its words ("AMMO 4 / 6", "DAMAGE 2d6"), in any case; every word typed must be somewhere on it.
 */
export const lineWords = (row: TableRow, type: TypeShown, band: string): string =>
  [row.line.name, type.label, type.one, band, row.line.carry === 'stash' ? 'stash' : row.line.carry, row.line.location,
    // A line made unique (G5b): "unique" in FIND lists them.
    isUnique(row.columns) ? 'unique' : '', row.columns.more?.words.value ?? '', ...row.columns.marks,
    ...shownCells(row.columns).map((c) => `${c.column.label} ${cellWords(c, row.line)}`)].join(' ').toLowerCase();

/** The bands showing only what FIND matches, each counted by its matches; blank, the bands as they are. */
export const foundIn = (bands: BandShown[], text: string): BandShown[] => {
  // Matched as every FIND box matches (findWords.ts, 8a7c2): every word, anywhere on the line.
  const words = findWords(text);
  if (!words.length) return bands;
  const hit = (row: TableRow, type: TypeShown, band: string) => textHasEvery(lineWords(row, type, band), words);
  return bands.map((b) => {
    const groups = b.groups.map((g) => ({ type: g.type, rows: g.rows.filter((r) => hit(r, g.type, b.label)) })).filter((g) => g.rows.length > 0);
    const loose = b.loose.filter(({ type, row }) => hit(row, type, b.label));
    return { ...b, groups, loose, count: groups.reduce((n, g) => n + g.rows.length, 0) + loose.length };
  });
};

/** A line's unique cells (G5b): the columns it made its own, away from its item's. */
export const uniqueCells = (columns: LineColumns): Cell[] => columns.cells.filter((c) => c.unique);
/** Whether a line is its item made unique: a column of its own, or what it TAKES. */
export const isUnique = (columns: LineColumns): boolean => uniqueCells(columns).length > 0 || !!columns.takes?.unique || !!columns.said;

/** Who changed a column, and when, as words (G5b): "changed by kes, 2026-11-20", "changed by the GM, …"; none where no one did. */
export const changedWords = (changed: InventoryItem['changed'], column: string): string => {
  const c = changed?.[column];
  return c ? `changed by ${c.gm ? 'the GM' : c.by}, ${c.at.slice(0, 10)}` : '';
};

/** What a unique column was (G5b): "the item's: 1d8 + @might · changed by kes, 2026-11-20"; "the item's: none" where it had none. */
export const itemWas = (cell: Cell, line: InventoryItem): string => wasWords(cell.given !== undefined ? valueText(cell.given) : 'none', changedWords(line.changed, cell.column.id));
const wasWords = (was: string, who: string) => `the item's: ${was}${who ? ` · ${who}` : ''}`;
/** The same of its WORDS, a MARK, its ITEMS NEEDED or its HEALS. */
export const saidWas = (said: OwnSaid, line: InventoryItem): string => wasWords(said.was, changedWords(line.changed, said.id));
/** The same of its TAKES. */
export const takesWas = (takes: LineTakes, line: InventoryItem): string => wasWords(takes.was, changedWords(line.changed, TAKES));

/** The hover on a unique line (G5b): each column it made its own, what the item's was, who changed it and when. */
export const uniqueTitle = (row: TableRow): string =>
  ['Unique: changed from its item', ...uniqueCells(row.columns).map((c) => `${c.column.label.toUpperCase()} ${valueText(c.own)}, ${itemWas(c, row.line)}`),
    ...(row.columns.takes?.unique ? [`TAKES ${row.columns.takes.words}, ${takesWas(row.columns.takes, row.line)}`] : []),
    ...(row.columns.said ?? []).map((s) => `${s.label} ${s.words}, ${saidWas(s, row.line)}`)].join('\n');

/** A value as a box shows it. */
export const valueText = (v: Value | undefined): string => (v === undefined ? '' : String(v));
/** Dice as this character reads them (2026-12-28): @cast_mod its caster's number, a different one for each class, where the server said one. */
export const withCastMod = (text: string, mod: number | undefined): string =>
  (mod === undefined ? text : text.replace(/@cast_mod\b/g, mod < 0 ? `(${mod})` : String(mod)));
/** What ROLL would read in a cell of dice: its text, with its caster's MODIFIER as this character has it. */
export const diceRead = (cell: Cell): string => withCastMod(valueText(cell.value), cell.castMod);

/**
 * The cells a compact line shows (8a3c1; approved mockup docs/mockups/gear-compact.html): only those it has, its own value
 * or its item's. A column with neither is one it doesn't have (no AMMO on a Cutlass), with no separate N/A to set.
 */
export const shownCells = (columns: LineColumns): Cell[] => columns.cells.filter((c) => c.value !== undefined);

/**
 * A COUNT on a line (8a4b): how many are left and the most it holds. Left is the line's own (`counts`, written by the
 * server's FIRE and RELOAD), held to 0 to the most, as many as it holds where unsaid: the server's lineColumns, mirrored.
 */
export const countOf = (line: InventoryItem, cell: Cell): { now: number; most: number } => {
  const most = typeof cell.value === 'number' ? cell.value : 0;
  const left = isObject(line.counts) ? line.counts[cell.column.id] : undefined;
  return { now: Number.isInteger(left) ? Math.max(0, Math.min(most, left as number)) : most, most };
};

/** A SAVE in its parts (2026-12-17): what to roll with its DC, "WITS · DC 31", and the rest of its words, "HALF" (backend gearRolls.js saveSays). */
export const saveParts = (words: string, dc?: number): { roll: string; rest: string } => {
  const [first = '', ...rest] = words.split('·').map((w) => w.trim()).filter(Boolean);
  // A DC typed into it stands where a worked-out one would (2026-12-17).
  const said = dc !== undefined ? `DC ${dc}` : /^dc\b/i.test(rest[0] ?? '') ? rest.shift() : undefined;
  return { roll: `${first}${said ? ` · ${said}` : ''}`, rest: rest.join(' · ') };
};

/** A cell as words on its line: its value, with a NUMBER's unit; a COUNT as so many of so many ("4 / 6"). */
export const cellWords = (cell: Cell, line?: InventoryItem): string => {
  if (cell.column.kind === 'count' && line) { const { now, most } = countOf(line, cell); return `${now} / ${most}`; }
  // AT HIGHER LEVELS (9d6c1): what each level above adds.
  if (cell.column.kind === 'per_level' && cell.value !== undefined) return `+${valueText(cell.value)} PER LEVEL`;
  // A spell's SAVE with its DC (9d6e3a): MIGHT · DC 14, as the log says it.
  if (cell.dc !== undefined) { const { roll, rest } = saveParts(valueText(cell.value), cell.dc); return rest ? `${roll} · ${rest}` : roll; }
  return `${valueText(cell.value)}${cell.column.kind === 'number' && cell.column.unit ? ` ${cell.column.unit}` : ''}`;
};

/** What the server answers FIRE or RELOAD (sockets countAction): done, the carried lines to ask between, or why not. */
export type CountAnswer =
  | { ok: true; now: number; most: number }
  | { ok: false; ask: { line: number; name: string; qty: number }[] }
  | { ok: false; error: string };
/** FIRE (the column's button) or RELOAD, from the line named once asked. */
export type CountKind = 'spend' | 'reload';
/** A sheet's way to FIRE or RELOAD a line's COUNT: the server's answer, or null where none came. */
export type GearCount = (line: number, column: string, kind: CountKind, from?: number) => Promise<CountAnswer | null>;

/**
 * A line with one of its own values as typed: blank takes it away (its item's shows again); a NUMBER a number, a COUNT
 * whole from 0 to the most; anything that doesn't read as its kind leaves the line as it was.
 */
export const withLineValue = (line: InventoryItem, column: ColumnShown, typed: string): InventoryItem => {
  const values: Record<string, Value> = { ...(isObject(line.values) ? line.values as Record<string, Value> : {}) };
  if (!typed.trim()) delete values[column.id];
  else if (column.kind === 'number' || column.kind === 'count') {
    const n = Number(typed);
    if (!Number.isFinite(n)) return line;
    values[column.id] = column.kind === 'count' ? Math.min(LIMITS.count, Math.max(0, Math.trunc(n))) : n;
  } else values[column.id] = typed.slice(0, column.kind === 'text' ? LIMITS.text : LIMITS.dice);
  const next: InventoryItem = { ...line, values };
  if (!Object.keys(values).length) delete next.values;
  return next;
};

/** A line with a TAKES of its own, or none of its own again (undefined, left out as it is written). */
export const withLineTakes = (line: InventoryItem, takes: Takes | undefined): InventoryItem => ({ ...line, takes });

/** A new line of a type, made by hand: one of it, stowed, its type said. */
export const newLineOf = (type: TypeShown): InventoryItem => ({ name: '', qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type: type.id });
