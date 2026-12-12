import { describe, it, expect } from 'vitest';
import { bookOf, bookFolders, bookFound, bookMeter } from '../spellbook';
import type { ItemsShown, ItemWorked } from '../gearItems';

/**
 * SPELLBOOK.EXE as logic (9d3d; approved mockup spells-at-the-table, 3A and 5A): the spells in the book by level, a folder
 * per level, FIND across all, the PREPARED meter.
 */

const SHOWN: ItemsShown = {
  slots: [{ id: 'prepared', label: 'Prepared', count: 2 }],
  list: [
    { id: 'spark', label: 'Spark', description: 'A crackle of light.', needs: 'worn', features: [], type: 'spells', values: { level: 0, damage: '1d10 FIRE' } },
    { id: 'ward', label: 'Glass Ward', needs: 'worn', features: [], type: 'spells', values: { level: 2 } },
    // Listed after Hex in the game, before it in the gear: the book follows the gear.
    { id: 'hex', label: 'Hex', needs: 'worn', features: [], type: 'spells', values: { level: 1 } },
    { id: 'bolt', label: 'Arc Bolt', needs: 'worn', features: [], type: 'spells', values: { level: 1, damage: '3d4 + 3', range: '120 ft' } },
    { id: 'rope', label: 'Rope', needs: 'carried', features: [], type: 'gear' },
  ],
  types: [
    { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'range', label: 'RANGE', kind: 'text' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] },
    { id: 'gear', label: 'GEAR', one: 'Gear', columns: [] },
  ],
};
const line = (name: string, type: string) => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed' as const, location: '', type });
const LINES = [line('Rope', 'gear'), line('Glass Ward', 'spells'), line('Spark', 'spells'), line('Arc Bolt', 'spells'), line('Hex', 'spells')];
const ITEMS: ItemWorked[] = [
  { id: 'rope', needs: 'carried', working: true },
  { id: 'spark', needs: 'carried', spell: true, ready: true }, { id: 'ward', needs: 'prepared', spell: true },
  { id: 'bolt', needs: 'prepared', spell: true, attuned: true }, { id: 'hex', needs: 'carried', spell: true, ready: true },
];
const worked = (used = 1) => ({ items: ITEMS, slots: [{ id: 'prepared', count: 2, used }] });

describe('the book', () => {
  it('only the spells the server lists, by level then as the gear has them; each with its words and its line\'s buttons', () => {
    const book = bookOf(SHOWN, LINES, worked());
    expect(book.map((s) => [s.item.id, s.index, s.level])).toEqual([['spark', 2, 0], ['bolt', 3, 1], ['hex', 4, 1], ['ward', 1, 2]]);
    expect(book[0].words).toBe('A crackle of light. · DAMAGE 1d10 FIRE');
    expect(book[1].words).toBe('RANGE 120 ft · DAMAGE 3d4 + 3');
    expect(book[3].words).toBe('');
    expect(book[1].row.buttons.map((b) => b.label)).toEqual(['PREPARED · UNPREPARE']);
    expect(book[3].row.buttons[0]).toEqual({ label: 'PREPARE', action: { kind: 'attune', item: 'ward' } });
    expect(book[0].row.tag).toBe('CANTRIP · ALWAYS READY');
  });

  it('a stashed spell, one not saved yet, or no items: not in it', () => {
    expect(bookOf(SHOWN, LINES, { items: ITEMS.filter((i) => i.id !== 'hex'), slots: [] }).map((s) => s.item.id)).not.toContain('hex');
    expect(bookOf(undefined, LINES, worked())).toEqual([]);
  });

  it('full: a player\'s PREPARE held, the GM\'s ANYWAY; read-only, nothing to press', () => {
    expect(bookOf(SHOWN, LINES, worked(2)).find((s) => s.item.id === 'ward')!.row.buttons[0].action).toBeNull();
    expect(bookOf(SHOWN, LINES, worked(2), { gm: true }).find((s) => s.item.id === 'ward')!.row.buttons[0].label).toBe('PREPARE ANYWAY');
    expect(bookOf(SHOWN, LINES, worked(), { readOnly: true }).find((s) => s.item.id === 'ward')!.row.buttons[0].action).toBeNull();
  });
});

describe('its folders and FIND', () => {
  const book = bookOf(SHOWN, LINES, worked());
  it('a folder per level it has, with how many', () => {
    expect(bookFolders(book)).toEqual([{ id: '0', label: 'CANTRIPS', count: 1 }, { id: '1', label: '1ST', count: 2 }, { id: '2', label: '2ND', count: 1 }]);
    expect(bookFolders([])).toEqual([]);
  });

  it('every word somewhere in a name, the words or the level; nothing typed, nothing', () => {
    expect(bookFound(book, 'fire').map((s) => s.item.id)).toEqual(['spark']);
    expect(bookFound(book, '1st').map((s) => s.item.id)).toEqual(['bolt', 'hex']);
    expect(bookFound(book, 'ARC 120').map((s) => s.item.id)).toEqual(['bolt']);
    expect(bookFound(book, 'arc fire')).toEqual([]);
    expect(bookFound(book, '   ')).toEqual([]);
  });
});

describe('the meter', () => {
  it('the slot the spells are prepared in, amber when full, its verb', () => {
    const book = bookOf(SHOWN, LINES, worked());
    expect(bookMeter(SHOWN, book, worked())).toEqual({ text: 'SPELLS · PREPARED 1 OF 2', full: false, verb: 'PREPARE' });
    expect(bookMeter(SHOWN, book, worked(2))).toEqual({ text: 'SPELLS · PREPARED 2 OF 2', full: true, verb: 'PREPARE' });
  });

  it('an empty book says so', () => {
    expect(bookMeter(SHOWN, [], worked())).toEqual({ text: 'SPELLS · NONE IN THE BOOK YET', full: false, verb: null });
  });

  it('every spell always ready: nothing to prepare', () => {
    const ready = ITEMS.map((i) => (i.spell ? { ...i, needs: 'carried', ready: true as const } : i));
    const w = { items: ready, slots: [{ id: 'prepared', count: 2, used: 0 }] };
    expect(bookMeter(SHOWN, bookOf(SHOWN, LINES, w), w)).toEqual({ text: 'SPELLS · ALL READY: NOTHING TO PREPARE', full: false, verb: null });
  });
});

describe('a spell\'s details in the book (9d6c1)', () => {
  it('its MARKs that are on, and AT HIGHER LEVELS in its words', () => {
    const shown = { ...SHOWN, list: SHOWN.list.map((i) => (i.id === 'bolt' ? { ...i, values: { ...i.values, higher: '1d4 + 1', concentration: true } } : i)),
      types: [{ ...SHOWN.types![0], columns: [...SHOWN.types![0].columns, { id: 'higher', label: 'AT HIGHER LEVELS', kind: 'per_level' }, { id: 'concentration', label: 'CONCENTRATION', kind: 'mark' }] }, SHOWN.types![1]] } as unknown as ItemsShown;
    const book = bookOf(shown, LINES, worked());
    const bolt = book.find((s) => s.item.id === 'bolt')!;
    expect(bolt.marks).toEqual(['CONCENTRATION']);
    expect(bolt.words).toBe('RANGE 120 ft · DAMAGE 3d4 + 3 · AT HIGHER LEVELS +1d4 + 1 PER LEVEL');
    expect(book.find((s) => s.item.id === 'hex')!.marks).toEqual([]);
  });
});
