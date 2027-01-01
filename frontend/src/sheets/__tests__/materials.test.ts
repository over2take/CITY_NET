import { describe, it, expect } from 'vitest';
import { materialsOfLine, materialWords, castUseBox, MATERIALS_KEY } from '../materials';
import type { ItemsShown } from '../gearItems';
import type { InventoryItem } from '../inventory';

/**
 * A spell's materials on the sheet (9d6d3b; approved mockup material-components): each item it needs with how many are carried,
 * as the server works it out on CAST (backend casting.js materialsOf); and the USE box on its CAST line, kept on the sheet.
 */

const SHOWN = {
  slots: [],
  list: [
    { id: 'fan', label: 'Ember Fan', needs: 'worn', features: [], type: 'spells', values: { level: 1, materials: [{ item: 'sulfur', count: 1, used: true }] } },
    { id: 'blink', label: 'Blink Step', needs: 'worn', features: [], type: 'spells', values: { level: 2, materials: [{ item: 'mirror', count: 1 }, { item: 'chalk', count: 2, used: true }] } },
    { id: 'spark', label: 'Spark', needs: 'worn', features: [], type: 'spells', values: { level: 0 } },
    { id: 'sulfur', label: 'Sulfur Pinch', needs: 'carried', features: [], type: 'gear' },
    { id: 'mirror', label: ' Silver Mirror ', needs: 'carried', features: [], type: 'gear' },
    { id: 'chalk', label: 'Chalk', needs: 'carried', features: [], type: 'gear' },
  ],
  types: [
    { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'materials', label: 'MATERIALS', kind: 'items' }] },
    { id: 'gear', label: 'GEAR', one: 'Gear', columns: [] },
  ],
} as unknown as ItemsShown;
const line = (name: string, more: Partial<InventoryItem> = {}): InventoryItem => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', ...more });

describe('a line\'s materials', () => {
  const LINES = [line('Ember Fan'), line('Blink Step'), line('Spark'), line('Sulfur Pinch', { qty: 2 }), line('chalk ', { carry: 'readied' }),
    line('Chalk', { qty: 4, carry: 'stash' }), line('Silver Mirror')];

  it('each item its ITEMS NEEDED names, by name, with how many carried: readied or stowed, every line\'s QTY, never the stash', () => {
    expect(materialsOfLine(SHOWN, LINES, LINES[0])).toEqual([{ item: 'sulfur', label: 'Sulfur Pinch', count: 1, used: true, has: 2 }]);
    expect(materialsOfLine(SHOWN, LINES, LINES[1])).toEqual([
      { item: 'mirror', label: 'Silver Mirror', count: 1, used: false, has: 1 },
      { item: 'chalk', label: 'Chalk', count: 2, used: true, has: 1 },
    ]);
    expect(materialsOfLine(SHOWN, LINES, LINES[2])).toEqual([]);
    expect(materialsOfLine(SHOWN, LINES, LINES[3])).toEqual([]);
  });

  it('a line\'s own value over its item\'s; one that doesn\'t fit (an item the game hasn\'t, too many) is none', () => {
    const own = line('Ember Fan', { values: { materials: [{ item: 'chalk', count: 1 }] } as never });
    expect(materialsOfLine(SHOWN, LINES, own).map((m) => m.item)).toEqual(['chalk']);
    const odd = line('Ember Fan', { values: { materials: [{ item: 'rope', count: 1 }] } as never });
    expect(materialsOfLine(SHOWN, LINES, odd).map((m) => m.item)).toEqual(['sulfur']);
    const many = line('Ember Fan', { values: { materials: [{ item: 'chalk', count: 100 }] } as never });
    expect(materialsOfLine(SHOWN, LINES, many).map((m) => m.item)).toEqual(['sulfur']);
    // An item's values count only on a line of its own type.
    // (A GEAR type with its own MATERIALS column: Ember Fan's spell values still aren't the line's.)
    const both = { ...SHOWN, types: [SHOWN.types![0], { id: 'gear', label: 'GEAR', one: 'Gear', columns: [{ id: 'materials', label: 'MATERIALS', kind: 'items' }] }] } as unknown as ItemsShown;
    const gear = line('Ember Fan', { type: 'gear' });
    expect(materialsOfLine(both, LINES, gear)).toEqual([]);
    expect(materialsOfLine(null, LINES, LINES[0])).toEqual([]);
  });

  it('said as the line says it: ✓ with enough, ✗ without, USED where a use takes them', () => {
    expect(materialWords({ item: 'sulfur', label: 'Sulfur Pinch', count: 1, used: true, has: 2 })).toBe('Sulfur Pinch ×1 ✓ (HAS 2) · USED');
    expect(materialWords({ item: 'chalk', label: 'Chalk', count: 2, used: false, has: 1 })).toBe('Chalk ×2 ✗ (HAS 1) · KEPT');
  });
});

describe('the USE box', () => {
  const sulfur = (has: number) => ({ item: 'sulfur', label: 'Sulfur Pinch', count: 1, used: true, has });
  const mirror = { item: 'mirror', label: 'Silver Mirror', count: 1, used: false, has: 1 };

  it('only for a spell whose materials a use takes', () => {
    expect(castUseBox([], {}, 'fan')).toBeNull();
    expect(castUseBox([mirror], {}, 'fan')).toBeNull();
  });

  it('on as the sheet keeps it, by spell: the same wherever the character is opened', () => {
    expect(castUseBox([sulfur(2)], {}, 'fan')).toEqual({ on: false, enough: true, words: 'SULFUR PINCH ×1' });
    expect(castUseBox([sulfur(2)], { [MATERIALS_KEY]: { fan: true } }, 'fan')!.on).toBe(true);
    expect(castUseBox([sulfur(2)], { [MATERIALS_KEY]: { blink: true } }, 'fan')!.on).toBe(false);
    expect(castUseBox([sulfur(2)], { [MATERIALS_KEY]: { fan: 'yes' } }, 'fan')!.on).toBe(false);
  });

  it('none carried: not enough, saying what is; a tick kept as it was', () => {
    expect(castUseBox([sulfur(0)], { [MATERIALS_KEY]: { fan: true } }, 'fan')).toEqual({ on: true, enough: false, words: 'SULFUR PINCH ×1 (HAS 0)' });
    // One of two to take is enough to tick.
    const chalk = { item: 'chalk', label: 'Chalk', count: 2, used: true, has: 1 };
    expect(castUseBox([sulfur(1), chalk], {}, 'blink')).toEqual({ on: false, enough: true, words: 'SULFUR PINCH ×1, CHALK ×2 (HAS 1)' });
  });
});
