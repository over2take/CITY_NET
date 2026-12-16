import { describe, it, expect } from 'vitest';
import { withSpellsSaid, type ItemsShown, type ItemWorked } from '../gearItems';
import { cellWords, gearTables, hitWhy, lineColumns, lineWords, shownCells, uniqueCells } from '../gearTypes';
import { castHitColumn } from '../casting';
import type { InventoryItem } from '../inventory';

/**
 * A spell's HIT from its caster's class and its SAVE's DC on the sheet (9d6e3a; approved mockup docs/mockups/class-spell-hit.html,
 * all A): the server's working-out read into the game's items, so every line of the spell says what it will roll.
 */

const SHOWN = {
  slots: [], list: [
    { id: 'dart', label: 'Frost Dart', needs: 'worn', features: [], type: 'spells', values: { level: 1 } },
    { id: 'fan', label: 'Ember Fan', needs: 'worn', features: [], type: 'spells', values: { level: 1, save: 'MIGHT' } },
    { id: 'axe', label: 'Axe', needs: 'worn', features: [], type: 'gear', values: { hit: '1d20 + 1' } },
  ],
  types: [
    { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', marks: [], columns: [
      { id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'save', label: 'SAVE', kind: 'text' }, { id: 'notes', label: 'NOTES', kind: 'text' }] },
    { id: 'gear', label: 'GEAR', one: 'Gear', marks: [], columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'save', label: 'SAVE', kind: 'text' }] },
  ],
} as unknown as ItemsShown;
const HIT = { text: '1d20 + @wits + 8', of: 'MAGE', mod: 8, over: [] as string[] };
const worked = (over: Partial<ItemWorked>[] = [{ id: 'dart', hit: HIT }, { id: 'fan', dc: 14 }]) => ({ items: over.map((w) => ({ needs: 'carried', spell: true, ...w }) as ItemWorked) });
const said = withSpellsSaid(SHOWN, worked());
const line = (name: string, values?: Record<string, string>, type = 'spells') => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type, ...(values ? { values } : {}) }) as unknown as InventoryItem;
const cell = (shown: ItemsShown, l: InventoryItem, id: string) => lineColumns(shown, l)!.cells.find((c) => c.column.id === id)!;

describe('what a spell will roll, on its line', () => {
  it('its class\'s HIT as the item\'s value, saying whose; CAST finds it to roll', () => {
    expect(cell(said, line('Frost Dart'), 'hit')).toMatchObject({ given: HIT.text, value: HIT.text, why: 'MAGE\'S SPELL HIT + 8' });
    expect(cell(said, line('Frost Dart'), 'hit')).not.toHaveProperty('classless');
    expect(castHitColumn(said, line('Frost Dart'))).toBe('hit');
    // Before the server has said, or for a spell that rolls none: nothing to roll.
    expect(castHitColumn(SHOWN, line('Frost Dart'))).toBeNull();
    expect(castHitColumn(said, line('Ember Fan'))).toBeNull();
  });

  it('a HIT the line has of its own is the line\'s, unique, with no class to name', () => {
    const own = cell(said, line('Frost Dart', { hit: '1d20 + 1' }), 'hit');
    expect(own).toMatchObject({ value: '1d20 + 1', given: HIT.text, unique: true });
    expect(own).not.toHaveProperty('why');
    expect(uniqueCells(lineColumns(said, line('Frost Dart'))!)).toEqual([]);
  });

  it('its SAVE with the DC, in words, in FIND, and on a line with words of its own; none without a SAVE', () => {
    const words = (l: InventoryItem, id = 'save') => cellWords(cell(said, l, id));
    expect(words(line('Ember Fan'))).toBe('MIGHT · DC 14');
    expect(words(line('Ember Fan', { save: 'WITS' }))).toBe('WITS · DC 14');
    // Another TEXT column of it has none, nor a line with no SAVE.
    expect(words(line('Ember Fan', { notes: 'hot' }), 'notes')).toBe('hot');
    const bare = withSpellsSaid(SHOWN, worked([{ id: 'dart', dc: 14 }]));
    expect(shownCells(lineColumns(bare, line('Frost Dart'))!).map((c) => c.column.id)).toEqual(['level']);
    expect(cell(bare, line('Frost Dart'), 'save')).not.toHaveProperty('dc');
    const row = gearTables(said, [line('Ember Fan')]).flatMap((t) => t.rows.map((r) => ({ r, type: t.type })))[0];
    expect(lineWords(row.r, row.type, 'SPELLS')).toContain('might · dc 14');
  });

  it('things, and a spell on a line of another type, as they were; nothing worked out, the very same items', () => {
    expect(cell(said, line('Axe', undefined, 'gear'), 'hit')).toEqual({ column: expect.anything(), given: '1d20 + 1', value: '1d20 + 1' });
    expect(cell(said, line('Frost Dart', undefined, 'gear'), 'hit').value).toBeUndefined();
    expect(withSpellsSaid(SHOWN, worked([{ id: 'dart' }]))).toBe(SHOWN);
    expect(withSpellsSaid(undefined, worked())).toBeUndefined();
    // A HIT badly formed beside a DC that is fine: the DC alone.
    expect(withSpellsSaid(SHOWN, worked([{ id: 'fan', hit: { text: 3 } as never, dc: 14 }])).list[1]).toEqual({ ...SHOWN.list[1], dc: 14 });
    // Badly formed, or of something that is no spell: left out.
    expect(withSpellsSaid(SHOWN, worked([{ id: 'dart', hit: { text: 3 } as never }, { id: 'axe', spell: undefined, dc: 9 }]))).toBe(SHOWN);
  });

  it('whose it is, in words: the modifier either way, the higher of two or three, no casting class', () => {
    expect(hitWhy({ ...HIT, mod: 0 })).toBe('MAGE\'S SPELL HIT');
    expect(hitWhy({ ...HIT, of: 'BARD', mod: -2, over: ['MAGE'] })).toBe('BARD\'S SPELL HIT − 2, higher than MAGE\'S');
    expect(hitWhy({ ...HIT, mod: 0, over: ['BARD', 'PRIEST'] })).toBe('MAGE\'S SPELL HIT, higher than BARD\'S and PRIEST\'S');
    expect(hitWhy({ ...HIT, of: null })).toBe('NO CASTING CLASS + 8');
    const none = withSpellsSaid(SHOWN, worked([{ id: 'dart', hit: { text: '1d20 + 8', of: null, mod: 8, over: [] } }]));
    expect(cell(none, line('Frost Dart'), 'hit')).toMatchObject({ classless: true, value: '1d20 + 8' });
  });
});
