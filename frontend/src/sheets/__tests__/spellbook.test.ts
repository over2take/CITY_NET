import { describe, it, expect } from 'vitest';
import { bookOf, bookFolders, bookFound, bookMeter } from '../spellbook';
import { itemLines, type ItemsShown, type ItemWorked } from '../gearItems';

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
    expect(book.map((s) => [s.item?.id, s.index, s.level])).toEqual([['spark', 2, 0], ['bolt', 3, 1], ['hex', 4, 1], ['ward', 1, 2]]);
    expect(book[0].words).toBe('A crackle of light. · DAMAGE 1d10 FIRE');
    expect(book[1].words).toBe('RANGE 120 ft · DAMAGE 3d4 + 3');
    expect(book[3].words).toBe('');
    expect(book[1].row.buttons.map((b) => b.label)).toEqual(['PREPARED · UNPREPARE']);
    expect(book[3].row.buttons[0]).toEqual({ label: 'PREPARE', action: { kind: 'attune', item: 'ward' } });
    expect(book[0].row.tag).toBe('CANTRIP · ALWAYS READY');
  });

  it('every other line of a type of spells too (2026-12-17), with nothing to prepare: not saved yet, stashed, not named, a second copy', () => {
    const more = [...LINES, { ...line('Glass Ward', 'spells'), carry: 'stash' as const }, { ...line('My Own', 'spells'), values: { level: 3 } }, { ...line('', 'spells') }, { ...line('Hex', 'spells'), values: { level: 2 } }];
    const book = bookOf(SHOWN, more, { items: ITEMS.filter((i) => i.id !== 'bolt'), slots: [] });
    expect(book.filter((s) => [3, 5, 6, 7, 8].includes(s.index)).map((s) => [s.index, s.name, s.level, s.row.tag, s.row.buttons.length]))
      .toEqual([[3, 'Arc Bolt', 1, null, 0], [7, 'UNNAMED', 1, null, 0], [5, 'Glass Ward', 2, 'STASHED', 0], [8, 'Hex', 2, 'ANOTHER COPY', 0], [6, 'My Own', 3, null, 0]]);
    expect(book.filter((s) => s.byHand).map((s) => s.index)).toEqual([7, 6]);
    expect(bookOf(undefined, LINES, worked())).toEqual([]);
  });

  it('one written by hand is prepared as any other, by the id the server has it under; the carried line of its name', () => {
    const mine = [{ ...line(' Moth Light ', 'spells'), carry: 'stash' as const }, { ...line('moth light', 'spells'), values: { level: 2 } }];
    const say = (more: object) => bookOf(SHOWN, mine, { items: [{ id: 'own:moth light', needs: 'prepared', spell: true, ...more }], slots: [{ id: 'prepared', count: 2, used: 0 }] });
    const book = say({});
    expect(book.map((s) => [s.index, s.name, s.level, s.byHand, s.row.tag])).toEqual([[0, 'Moth Light', 1, true, 'STASHED'], [1, 'moth light', 2, true, null]]);
    expect(book[1].row.buttons).toEqual([{ label: 'PREPARE', action: { kind: 'attune', item: 'own:moth light' } }]);
    expect(say({ attuned: true })[1].row.buttons[0]).toMatchObject({ label: 'PREPARED · UNPREPARE', action: { kind: 'end', item: 'own:moth light' } });
  });

  it('a thing made by hand of another type is nothing of theirs to prepare', () => {
    expect([...itemLines(SHOWN, [line('Odd Sword', 'gear'), line('Moth', 'spells'), line('Rope', 'gear')])].map(([i, item]) => [i, item.id])).toEqual([[2, 'rope'], [1, 'own:moth']]);
  });

  it('one changed from its item: at its own LEVEL, UNIQUE with what it was and who changed it, found by the word', () => {
    const mine = LINES.map((l) => (l.name === 'Hex' ? { ...l, values: { level: 3 }, changed: { level: { by: 'kes', at: '2026-12-17T10:00:00Z' } } } : l));
    const book = bookOf(SHOWN, mine, worked());
    const hex = book.find((s) => s.item?.id === 'hex')!;
    expect([hex.level, hex.item!.values!.level, hex.unique]).toEqual([3, 3, "Unique: changed from its item\nLEVEL 3, the item's: 1 · changed by kes, 2026-12-17"]);
    expect(book.filter((s) => s.unique)).toHaveLength(1);
    expect(bookFound(book, 'unique').map((s) => s.name)).toEqual(['Hex']);
    expect(bookFolders(book).map((f) => f.label)).toEqual(['CANTRIPS', '1ST', '2ND', '3RD']);
  });

  it('full: a player\'s PREPARE held, the GM\'s ANYWAY; read-only, nothing to press', () => {
    expect(bookOf(SHOWN, LINES, worked(2)).find((s) => s.item?.id === 'ward')!.row.buttons[0].action).toBeNull();
    expect(bookOf(SHOWN, LINES, worked(2), { gm: true }).find((s) => s.item?.id === 'ward')!.row.buttons[0].label).toBe('PREPARE ANYWAY');
    expect(bookOf(SHOWN, LINES, worked(), { readOnly: true }).find((s) => s.item?.id === 'ward')!.row.buttons[0].action).toBeNull();
  });
});

describe('its folders and FIND', () => {
  const book = bookOf(SHOWN, LINES, worked());
  it('a folder per level it has, with how many', () => {
    expect(bookFolders(book)).toEqual([{ id: '0', label: 'CANTRIPS', count: 1 }, { id: '1', label: '1ST', count: 2 }, { id: '2', label: '2ND', count: 1 }]);
    expect(bookFolders([])).toEqual([]);
  });

  it('every word somewhere in a name, the words or the level; nothing typed, nothing', () => {
    expect(bookFound(book, 'fire').map((s) => s.item?.id)).toEqual(['spark']);
    expect(bookFound(book, '1st').map((s) => s.item?.id)).toEqual(['bolt', 'hex']);
    expect(bookFound(book, 'ARC 120').map((s) => s.item?.id)).toEqual(['bolt']);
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
    const bolt = book.find((s) => s.item?.id === 'bolt')!;
    expect(bolt.marks).toEqual(['CONCENTRATION']);
    expect(bolt.words).toBe('RANGE 120 ft · DAMAGE 3d4 + 3 · AT HIGHER LEVELS +1d4 + 1 PER LEVEL');
    expect(book.find((s) => s.item?.id === 'hex')!.marks).toEqual([]);
  });
});
