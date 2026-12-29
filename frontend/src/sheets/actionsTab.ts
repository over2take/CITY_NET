// The sheet's ACTIONS tab as logic (approved mockup docs/mockups/actions-tab.html, 2026-12-16, all A): everything a character can act with,
// in one place, on every sheet of a game made in the builder. Not part of the sheet's layout: each sheet gets it by itself, a customized
// one too, before the tab its gear is on. Its bands, each left out while it has nothing:
//
//   ATTACKS   equipped gear of the types that sit in EQUIPPED, with a button: HIT, DAMAGE, FIRE
//   SPELLS    CASTING, then every spell that can be cast now: its HIT, DC, DAMAGE, words and CAST; the rest wait in SPELLBOOK.EXE
//   ITEMS     other equipped gear with a button: a potion's HEALING, a kit's USE
//   USES      features with uses, that heal, that give a roll, or that TAKE a kind of action; a class's and a working item's
//   MOVES     the game's moves, to read (the builder's RULE LIBRARY)
//   CHECKS    every field with a roll
//
// Only what is equipped (gearItems.ts equippedLine; the user, 2026-12-16: the rest "would make the action list too long"); anything else
// is used from GEAR, which asks first. Pure; components/ActionsTab.tsx draws it.

import { NONE } from './actionKinds';
import type { FeatureShown, Worked } from './choicesShown';
import type { InventoryItem } from './inventory';
import { itemLines, type ItemsShown, type ItemShown, type ItemWorked } from './gearItems';
import type { SheetField, SheetTemplate } from './types';
import { gearTables, heldItem, isHitColumn, isSaveColumn, shownCells, countOf, rollsFrom, type Cell, type ColumnShown, type TableRow, type TypeShown } from './gearTypes';
import { levelWord, spellOfItem, type PoolWorked } from './casting';

/** What using something takes of a turn, as the server says it: a kind's id, and how many of it. */
export interface TakesShown { kind: string; count: number }
export interface KindShown { id: string; label: string; color: string }
export interface MoveShown { id: string; label: string; text?: string; takes?: TakesShown }
/** The game's kinds of action and its moves (backend moves.js actionsShown), each empty while its card is off. */
export interface ActionsShown { kinds: KindShown[]; moves: MoveShown[] }

export const ACTIONS_TAB = 'ACTIONS';

/** The kinds of column with something to press. */
const PRESSED = ['damage', 'heal', 'dice', 'count'];
const acts = (f: FeatureShown) => !!(f.uses || f.spends || f.putsOn || f.healing || f.takes || f.pool || f.rollIds?.length);

/** Whether a game has anything that could ever be on the tab: one with only numbers and notes isn't given it. */
export const hasActions = (template: SheetTemplate): boolean => !!template.actions && (
  template.actions.moves.length > 0
  || template.sections.some((s) => s.fields.some((f) => f.roll))
  || (template.choices ?? []).some((c) => c.options.some((o) => o.features.some(acts)))
  || (template.items?.list ?? []).some((i) => i.features.some(acts))
  || (template.items?.types ?? []).some((t) => t.cast === 'pools' || t.columns.some((c) => PRESSED.includes(c.kind))));

/**
 * The sheet's tabs with ACTIONS among them: before the one its gear is on (CHARACTER, STATS, ACTIONS, GEAR, NOTES), never first, as a
 * section without a tab of its own is on the first; after the rest on a sheet with no gear. A tab the GM called ACTIONS is that tab: it
 * gets the bands, above its own sections.
 */
export const withActionsTab = (tabs: string[], template: SheetTemplate): string[] => {
  if (tabs.includes(ACTIONS_TAB) || !hasActions(template)) return tabs;
  const gear = template.sections.find((s) => s.layout === 'inventory');
  const at = gear ? Math.max(1, tabs.indexOf(gear.tab ?? tabs[0])) : tabs.length;
  return [...tabs.slice(0, at), ACTIONS_TAB, ...tabs.slice(at)];
};

/** What a thing costs and weighs, by a column's id or name: GEAR's to say, not a turn's. */
const keeping = (c: ColumnShown) => ['price', 'weight'].some((w) => c.id === w || c.label.trim().toLowerCase() === w);

/** How tall the first line of a row is, in pixels: its name and every button stand on it, whatever else the row holds (2026-12-17). */
export const ROW_LINE = 24;

/** One type's lines that can be acted with, its columns only those some line of it fills. */
export interface ActionGear { type: TypeShown; rows: TableRow[] }

/** Whether a cell is something to press: dice, or a COUNT that holds any. */
export const pressed = (cell: Cell, line: InventoryItem): boolean =>
  PRESSED.includes(cell.column.kind) && cell.value !== undefined && (cell.column.kind !== 'count' || (countOf(line, cell)?.most ?? 0) > 0);

/**
 * A type as GEAR lists it (the user, 2026-12-16: "simplify gear"): without what ACTIONS has the buttons of, its dice, its counts and, with
 * one of those, its SAVE; the ✎ card still has every column. One with nothing to press, as it is.
 */
export const gearColumns = (type: TypeShown): TypeShown => {
  const buttons = (c: ColumnShown) => PRESSED.includes(c.kind);
  return !type.columns.some(buttons) ? type : { ...type, columns: type.columns.filter((c) => !buttons(c) && !isSaveColumn(c)) };
};

/** The gear with something to press, for ATTACKS and ITEMS, of the lines `equipped` says are; never a spell. */
export const actionGear = (shown: ItemsShown | null | undefined, lines: InventoryItem[], equipped: (index: number) => boolean): { attacks: ActionGear[]; items: ActionGear[] } => {
  const out: { attacks: ActionGear[]; items: ActionGear[] } = { attacks: [], items: [] };
  for (const { type, rows } of gearTables(shown, lines)) {
    if (type.cast === 'pools') continue;
    const can = rows.filter((r) => equipped(r.index) && r.columns.cells.some((c) => pressed(c, r.line)));
    if (!can.length) continue;
    const filled = new Set(can.flatMap((r) => shownCells(r.columns).map((c) => c.column.id)));
    out[type.on_sheet === 'equipped' ? 'attacks' : 'items'].push({
      type: { ...type, columns: type.columns.filter((c) => filled.has(c.id) && !keeping(c)) }, rows: can,
    });
  }
  return out;
};

/**
 * One spell ready to be cast: its line, its item (none until the server has seen it, or for a second copy), its level, and its cells by
 * where they are drawn: HIT, SAVE, what else rolls, and the rest as words (RANGE, DURATION), never its LEVEL, which its tag says, nor a COST of 0.
 */
export interface ActionSpell { row: TableRow; type: TypeShown; item?: ItemShown; level: number; high: boolean; hit?: Cell; save?: Cell; rolls: Cell[]; words: Cell[] }

/** The spells that can be cast now, by level: carried, and always ready or prepared; the rest counted, left to SPELLBOOK.EXE. */
export const actionSpells = (shown: ItemsShown | null | undefined, lines: InventoryItem[], stateOf: (index: number) => ItemWorked | undefined): { spells: ActionSpell[]; waiting: number } => {
  const spells: ActionSpell[] = [];
  const drawn = itemLines(shown ?? undefined, lines);
  let waiting = 0;
  for (const { type, rows } of gearTables(shown, lines)) {
    if (type.cast !== 'pools') continue;
    for (const row of rows) {
      if (row.line.carry === 'stash') continue;
      const state = stateOf(row.index);
      if (state && !state.ready && !state.attuned) { waiting += 1; continue; }
      // As this character has it: a LEVEL or COST made their own is what it is cast at (2026-12-17).
      const held = heldItem(row.columns) ?? drawn.get(row.index);
      const item = state ? held : undefined;
      const level = held?.values?.level ?? row.line.values?.level;
      const cells = shownCells(row.columns).filter((c) => c.column.id !== 'level' && !keeping(c.column) && !(c.column.id === 'cost' && c.value === 0));
      const hit = cells.find((c) => isHitColumn(c.column)), save = cells.find((c) => isSaveColumn(c.column));
      const rolls = cells.filter((c) => c !== hit && (rollsFrom(c.column.kind) || c.column.kind === 'count'));
      spells.push({ row, type, ...(item ? { item } : {}), level: item ? spellOfItem(item).level : typeof level === 'number' ? level : 1, high: !!state?.high,
        ...(hit ? { hit } : {}), ...(save ? { save } : {}), rolls, words: cells.filter((c) => c !== hit && c !== save && !rolls.includes(c)) });
    }
  }
  return { spells: spells.map((s, n) => ({ s, n })).sort((a, b) => a.s.level - b.s.level || a.n - b.n).map(({ s }) => s), waiting };
};

/** A level's heading over its spells (the user, 2026-12-17): CANTRIPS, 1ST LEVEL, and what each pool has left of slots at it. */
export interface SpellLevel { level: number; label: string; slots: string; spells: ActionSpell[] }
/**
 * The spells by level, cantrips first, only the levels with something to cast; each spell once, under its own level, never again under a
 * higher one it could be cast at (that is asked at PAY WITH). `slots`: "2 OF 3 SPELL SLOTS", a pool of points having none.
 */
export const spellLevels = (spells: ActionSpell[], pools: PoolWorked[]): SpellLevel[] => [...new Set(spells.map((s) => s.level))].sort((a, b) => a - b).map((level) => ({
  level, label: level === 0 ? 'CANTRIPS' : `${levelWord(level)} LEVEL`, spells: spells.filter((s) => s.level === level),
  slots: pools.flatMap((p) => {
    const at = p.shape === 'level' ? p.levels?.find((l) => l.level === level) : p.shape === 'one' && (p.at ?? 1) === level ? { max: p.max ?? 0, spent: p.spent ?? 0 } : undefined;
    return at ? [`${at.max - at.spent} OF ${at.max} ${p.name.toUpperCase()}`] : [];
  }).join(' · '),
}));

/** What using a line takes: its own, where it says one (2026-12-17); its item's, where it is still that item's type; else its type's, as a thing made by hand. */
export const takesOfLine = (row: TableRow, type: TypeShown): TakesShown | undefined => row.columns.takes?.own ??
  (row.columns.item && (row.columns.item.type ?? type.id) === type.id ? row.columns.item.takes : type.takes);

/** Every kind of action a line of gear is under (the filter, 2026-12-17): what using it TAKES, and what RELOAD does where it has one. */
export const kindsOfLine = (row: TableRow, type: TypeShown): string[] => [takesOfLine(row, type)?.kind,
  ...row.columns.cells.filter((c) => c.column.kind === 'count' && c.value !== undefined && (c.column.reload?.length ?? 0) > 0).map((c) => c.column.reload_takes?.kind)].filter((k): k is string => !!k && k !== NONE);

/** What is on the tab, as the bands draw it. */
export interface OnTab { attacks: ActionGear[]; items: ActionGear[]; spells: ActionSpell[]; features: ActionFeature[]; moves: MoveShown[] }
/** The kinds anything on it takes: the rest have nothing to show. */
export const kindsOn = (on: OnTab): Set<string> => new Set([
  ...[...on.attacks, ...on.items].flatMap((g) => g.rows.flatMap((r) => kindsOfLine(r, g.type))), ...on.spells.flatMap((s) => kindsOfLine(s.row, s.type)),
  ...on.features.map((f) => f.feature.takes?.kind), ...on.moves.map((m) => m.takes?.kind),
].filter((k): k is string => !!k));
/** Only what takes `kind` (the user, 2026-12-17: "filter buttons ... by type of action"); null, all of it. */
export const onlyKind = (on: OnTab, kind: string | null): OnTab => {
  if (kind === null) return on;
  const gear = (all: ActionGear[]) => all.map((g) => ({ ...g, rows: g.rows.filter((r) => kindsOfLine(r, g.type).includes(kind)) })).filter((g) => g.rows.length > 0);
  return { attacks: gear(on.attacks), items: gear(on.items), spells: on.spells.filter((s) => kindsOfLine(s.row, s.type).includes(kind)),
    features: on.features.filter((f) => f.feature.takes?.kind === kind), moves: on.moves.filter((m) => m.takes?.kind === kind) };
};

/** A feature to act with: the working item it is of, for an item's. */
export interface ActionFeature { feature: FeatureShown; item?: ItemShown }
/** The features a character has to act with, as the last save worked them out: a class's in the game's order, then a working item's. */
export const actionFeatures = (template: SheetTemplate, worked: Worked): ActionFeature[] => {
  const has = (f: FeatureShown) => (worked.uses[f.id]?.max ?? 0) > 0 || !!worked.heals[f.id] || worked.acts.includes(f.id);
  return [
    ...(template.choices ?? []).flatMap((c) => c.options.flatMap((o) => o.features)).filter(has).map((feature) => ({ feature })),
    ...(template.items?.list ?? []).flatMap((item) => item.features.filter(has).map((feature) => ({ feature, item }))),
  ];
};

/** Every field with a roll, by the section it is in. */
export const actionChecks = (template: SheetTemplate): { id: string; label: string; fields: SheetField[] }[] => template.sections
  .map((s) => ({ id: s.id, label: s.label, fields: s.fields.filter((f) => f.roll) })).filter((s) => s.fields.length > 0);

/** Where the sheet keeps THIS TURN (backend thisTurn.js TURN_KEY). */
export const TURN_KEY = '_turn';
/** One kind's pips on THIS TURN: how many they have a turn, and how many are used. */
export interface TurnPips { kind: KindShown; max: number; spent: number; /** A condition on them stops it (2026-12-17): its pips crossed out. */ stopped?: true }
/**
 * THIS TURN (2026-12-17; approved mockup actions-tab): while they are in a fight, as the initiative tracker says on the sheet, each of the
 * game's kinds they have any of, with how many are used, never more than they have; null out of a fight.
 */
export const turnPips = (kinds: KindShown[], max: Record<string, number>, data: unknown, stopped: Map<string, string[]> = new Map()): TurnPips[] | null => {
  const raw = data && typeof data === 'object' ? (data as Record<string, unknown>)[TURN_KEY] : undefined;
  const turn = raw && typeof raw === 'object' ? raw as { fight?: unknown; spent?: Record<string, unknown> } : null;
  if (!turn || turn.fight !== true) return null;
  return kinds.filter((k) => (max[k.id] ?? 0) > 0).map((kind) => {
    const n = Number(turn.spent?.[kind.id]);
    return { kind, max: max[kind.id], spent: Number.isInteger(n) ? Math.max(0, Math.min(max[kind.id], n)) : 0, ...(stopped.has(kind.id) ? { stopped: true as const } : {}) };
  });
};

/**
 * The kinds stopped while the conditions `onIds` are on (2026-12-17; approved mockup actions-tab, section 6; backend thisTurn.js stoppedBy,
 * mirrored): each kind to the names of what stops it. `list` the game's conditions, each with its STOPS.
 */
export const stoppedOn = (kinds: KindShown[], list: { id: string; name: string; stops?: 'all' | string[] }[], onIds: string[]): Map<string, string[]> => {
  const out = new Map<string, string[]>();
  for (const c of kinds.length ? list : []) {
    if (!onIds.includes(c.id) || !c.stops) continue;
    for (const k of c.stops === 'all' ? kinds.map((x) => x.id) : c.stops.filter((x) => kinds.some((y) => y.id === x))) out.set(k, [...(out.get(k) ?? []), c.name.toUpperCase()]);
  }
  return out;
};
/** What is stopped, in words, a line a condition: "STUNNED: NO ACTION, BONUS ACTION OR REACTION UNTIL IT ENDS". */
export const stoppedWords = (kinds: KindShown[], stopped: Map<string, string[]>): string[] => {
  const by = new Map<string, string[]>();
  for (const k of kinds) for (const name of stopped.get(k.id) ?? []) by.set(name, [...(by.get(name) ?? []), k.label.toUpperCase()]);
  const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} OR ${names[names.length - 1]}` : names[0]);
  return [...by].map(([name, which]) => `${name}: NO ${list(which)} UNTIL IT ENDS`);
};

/**
 * What a press ticks (2026-12-17): the kind the thing TAKES and how many, while in a fight and where they have that kind; null for none.
 * The server keeps it to once a thing a turn.
 */
export const tickOf = (pips: TurnPips[] | null, takes: TakesShown | undefined): { of: string; count: number } | null =>
  (pips && takes && pips.some((p) => p.kind.id === takes.kind) ? { of: takes.kind, count: takes.count } : null);

/** A TAKES as its tag: the kind's name and color, "ACTION ×2" for two. Null for none, or a kind the game no longer has. */
export const takesTag = (kinds: KindShown[], takes: TakesShown | undefined): { text: string; color: string } | null => {
  const kind = takes && kinds.find((k) => k.id === takes.kind);
  return kind ? { text: `${kind.label.toUpperCase()}${takes.count > 1 ? ` ×${takes.count}` : ''}`, color: kind.color } : null;
};
