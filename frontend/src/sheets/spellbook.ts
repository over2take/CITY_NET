// SPELLBOOK.EXE as logic (9d3d; approved mockup docs/mockups/spells-at-the-table.html, 2026-12-09, answers 3A and 5A): every
// spell in a character's book (a carried line of a type of spells, as the server lists them), in a folder per spell level
// (CANTRIPS, 1ST, 2ND…), FIND across them all, and the PREPARED meter. Each spell's button is its GEAR line's own
// (gearItems.ts spellRow): PREPARE, PREPARED · UNPREPARE, the GM's PREPARE ANYWAY, or ALWAYS READY. Pure, so the window only
// draws it; the server decides (the itemAction socket).

import { gearRow, itemLines, slotCounters, slotVerb, type GearRow, type ItemShown, type ItemsShown, type ItemWorked, type SlotWorked } from './gearItems';
import { lineColumns, shownCells, cellWords } from './gearTypes';
import { materialsOfLine, materialWords } from './materials';
import { levelWord, spellOfItem } from './casting';
import type { InventoryItem } from './inventory';

/** One spell in the book: its gear line, its item, its level, what it says, and its line's buttons. */
export interface BookSpell { index: number; item: ItemShown; level: number; words: string; row: GearRow; /** Its MARKs that are on (9d6c1), as tags. */ marks: string[] }
/** A folder of the book: one spell level, how many it holds. */
export interface BookFolder { id: string; label: string; count: number }
/** The book's meter: SPELLS · PREPARED 3 OF 8, amber when full; all ready where nothing is prepared. */
export interface BookMeter { text: string; full: boolean; verb: string | null }

/** What a spell says in the book: its words, then each column but LEVEL (RANGE 60 ft · DAMAGE 1d10 FIRE · COST 2). */
// And (9d6d3b) its MATERIALS, each carried or not.
const wordsOf = (shown: ItemsShown, lines: InventoryItem[], line: InventoryItem, item: ItemShown): string => {
  const columns = lineColumns(shown, line);
  const cells = columns ? shownCells(columns).filter((c) => c.column.id !== 'level').map((c) => `${c.column.label.toUpperCase()} ${cellWords(c)}`) : [];
  const materials = materialsOfLine(shown, lines, line);
  return [item.description?.trim(), ...cells, ...(materials.length ? [`MATERIALS ${materials.map(materialWords).join('; ')}`] : [])].filter(Boolean).join(' · ');
};

/** The spells in the book, by level and then as the gear lists them. */
export const bookOf = (
  shown: ItemsShown | undefined, lines: InventoryItem[], worked: { items: ItemWorked[]; slots: SlotWorked[] },
  { gm = false, readOnly = false }: { gm?: boolean; readOnly?: boolean } = {},
): BookSpell[] => {
  const spells: BookSpell[] = [];
  // No items, no lines drawn: nothing in the book.
  for (const [index, item] of itemLines(shown, lines)) {
    if (!worked.items.some((w) => w.id === item.id && w.spell)) continue;
    spells.push({ index, item, level: spellOfItem(item).level, words: wordsOf(shown!, lines, lines[index], item), row: gearRow(item, worked, shown!.slots, { gm, readOnly }),
      marks: lineColumns(shown, lines[index])?.marks ?? [] });
  }
  return spells.sort((a, b) => a.level - b.level || a.index - b.index);
};

/** A folder for each spell level the book has: CANTRIPS, 1ST, 2ND. */
export const bookFolders = (spells: BookSpell[]): BookFolder[] => [...new Set(spells.map((s) => s.level))]
  .map((level) => ({ id: String(level), label: level === 0 ? 'CANTRIPS' : levelWord(level), count: spells.filter((s) => s.level === level).length }));

/** The spells FIND matches, every word somewhere in a spell's name, words or level; none typed, none. */
export const bookFound = (spells: BookSpell[], text: string): BookSpell[] => {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return spells.filter((s) => { const all = `${s.item.label} ${s.words} ${levelWord(s.level)}`.toLowerCase(); return words.every((w) => all.includes(w)); });
};

/**
 * The meter: the slot the book's spells are prepared in, its use and count (SPELLS · PREPARED 3 OF 8), full when every one is
 * taken; with none to prepare (every spell always ready), SPELLS · ALL READY: NOTHING TO PREPARE. `verb` is the slot's
 * (PREPARE), for the words when it is full.
 */
export const bookMeter = (shown: ItemsShown | undefined, spells: BookSpell[], worked: { items: ItemWorked[]; slots: SlotWorked[] }): BookMeter => {
  if (!spells.length) return { text: 'SPELLS · NONE IN THE BOOK YET', full: false, verb: null };
  const slotIds = new Set(spells.map((s) => worked.items.find((w) => w.id === s.item.id)?.needs).filter((n): n is string => !!n));
  const counter = slotCounters(shown, worked).find((c) => slotIds.has(c.id));
  if (!counter) return { text: 'SPELLS · ALL READY: NOTHING TO PREPARE', full: false, verb: null };
  return { text: `SPELLS · ${counter.label} ${counter.used} OF ${counter.count}`, full: counter.full, verb: slotVerb(counter.label) };
};
