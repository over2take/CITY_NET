// A spell's materials on the sheet (9d6d3b; approved mockup docs/mockups/material-components.html, 2026-12-12, all A): each item
// its ITEMS NEEDED names, with how many the character carries, as the server works it out when cast (backend casting.js
// materialsOf), mirrored; and the USE box on its CAST line (answers 6A and 7A), ticked and kept by spell on the sheet
// (backend items.js MATERIALS_KEY). Nothing here stops a cast: CAST is never held for them. Pure, so the sheet only draws.

import type { InventoryItem } from './inventory';
import type { ItemsShown } from './gearItems';
import { lineColumns } from './gearTypes';

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const key = (name: string) => name.trim().toLowerCase();

/** Where the sheet keeps USE, by item (backend items.js MATERIALS_KEY). */
export const MATERIALS_KEY = '_use_materials';
/** The most of one item a spell needs, as the server checks it. */
const MOST = 99;

/** One item a line needs: which, by name, how many, whether a use takes them (USED), and how many are carried. */
export interface Material { item: string; label: string; count: number; used: boolean; has: number }

/** How many of an item by name the character carries: their readied or stowed lines of its name, each line's QTY. */
const carriedOf = (lines: InventoryItem[], label: string): number => lines
  .filter((l) => isObject(l) && (l.carry === 'readied' || l.carry === 'stowed') && typeof l.name === 'string' && key(l.name) === key(label))
  .reduce((n, l) => n + (Number.isInteger(l.qty) && l.qty >= 1 ? l.qty : 1), 0);

/**
 * A line's materials: each ITEMS NEEDED column of its type, the line's own value where it has one that fits, else its item's,
 * each item of the game once. None for a line with none.
 */
export const materialsOfLine = (shown: ItemsShown | null | undefined, lines: InventoryItem[], line: InventoryItem): Material[] => {
  const columns = lineColumns(shown, line);
  if (!columns) return [];
  const raw = (Array.isArray(shown?.types) ? shown!.types : []).find((t) => t.id === columns.type.id);
  const needs = (raw ? (raw.columns as unknown[]) : []).filter((c): c is { id: string; kind: string } => isObject(c) && c.kind === 'items' && typeof c.id === 'string');
  if (!needs.length) return [];
  const items = shown?.list ?? [];
  const sameType = !!columns.item && (columns.item.type ?? columns.type.id) === columns.type.id;
  const fits = (v: unknown): v is Obj[] => Array.isArray(v) && v.length > 0 && v.every((n) => isObject(n) && typeof n.item === 'string' && items.some((i) => i.id === n.item)
    && Number.isInteger(n.count) && (n.count as number) >= 1 && (n.count as number) <= MOST);
  const out: Material[] = [];
  for (const c of needs) {
    const own = isObject(line.values) ? (line.values as Obj)[c.id] : undefined;
    const given = sameType && isObject(columns.item!.values) ? (columns.item!.values as Obj)[c.id] : undefined;
    const value = fits(own) ? own : fits(given) ? given : [];
    for (const n of value) {
      if (out.some((m) => m.item === n.item)) continue;
      const found = items.find((i) => i.id === n.item)!;
      const label = found.label.trim() || found.id;
      out.push({ item: found.id, label, count: n.count as number, used: n.used === true, has: carriedOf(lines, label) });
    }
  }
  return out;
};

/** A material as the line says it: "Sulfur Pinch ×1 ✓ (HAS 2) · USED", or ✗ where too few are carried; KEPT, where a cast takes none (the user, 2026-12-17: not asked about a Firefly Jar). */
export const materialWords = (m: Material): string => `${m.label} ×${m.count} ${m.has >= m.count ? '✓' : '✗'} (HAS ${m.has})${m.used ? ' · USED' : ' · KEPT'}`;

/** The USE box on a CAST line: shown for a spell that USES something; on as the sheet keeps it; `enough` where one can be taken. */
export interface UseBox { on: boolean; enough: boolean; words: string }

/**
 * The USE box (answers 6A and 7A), or null for a line whose materials no use takes. Its words name what a cast takes, each one
 * short saying what is carried ("SULFUR PINCH ×1 (HAS 0)"); none can be taken, it can't be ticked, though a tick stays kept.
 */
export const castUseBox = (materials: Material[], data: unknown, itemId: string): UseBox | null => {
  const used = materials.filter((m) => m.used);
  if (!used.length) return null;
  const kept = isObject(data) && isObject(data[MATERIALS_KEY]) ? (data[MATERIALS_KEY] as Obj)[itemId] === true : false;
  return {
    on: kept,
    enough: used.some((m) => m.has >= m.count),
    words: used.map((m) => `${m.label.toUpperCase()} ×${m.count}${m.has >= m.count ? '' : ` (HAS ${m.has})`}`).join(', '),
  };
};
