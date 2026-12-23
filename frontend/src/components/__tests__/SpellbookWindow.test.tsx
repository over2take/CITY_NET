import React, { useState } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { OnActions } from './helpers/OnActions';
import type { ItemsShown } from '../../sheets/gearItems';

/**
 * SPELLBOOK.EXE (9d3d; approved mockup spells-at-the-table): opened from ACTIONS' SPELLBOOK ▸, a folder per spell level, FIND
 * across them, the PREPARED meter, PREPARE and UNPREPARE asking the server, the GM's PREPARE ANYWAY. What each says is
 * sheets/spellbook.ts's, tested there.
 */

afterEach(cleanup);

const ITEMS: ItemsShown = {
  slots: [{ id: 'prepared', label: 'PREPARED', count: 2 }],
  list: [
    { id: 'spark', label: 'Spark', needs: 'worn', features: [], type: 'spells', values: { level: 0, damage: '1d10 FIRE' } },
    { id: 'bolt', label: 'Arc Bolt', needs: 'worn', features: [], type: 'spells', values: { level: 1 } },
    { id: 'ember', label: 'Ember Fan', needs: 'worn', features: [], type: 'spells', values: { level: 1 } },
    { id: 'blink', label: 'Blink Step', needs: 'worn', features: [], type: 'spells', values: { level: 2 } },
  ],
  types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
};
const line = (name: string) => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type: 'spells' });
const worked = (used: number) => ({
  items: [
    { id: 'spark', needs: 'carried', spell: true, ready: true }, { id: 'bolt', needs: 'prepared', spell: true, attuned: true },
    { id: 'ember', needs: 'prepared', spell: true, ...(used > 1 ? { attuned: true } : {}) }, { id: 'blink', needs: 'prepared', spell: true },
  ],
  slots: [{ id: 'prepared', count: 2, used }],
});

const show = ({ used = 1, gm = false, readOnly = false, name = 'Wren', lines = ['Spark', 'Arc Bolt', 'Ember Fan', 'Blink Step'] } = {}) => {
  const onItem = vi.fn();
  const data = { name, inventory: JSON.stringify(lines.map(line)), _worked: worked(used) };
  render(<OnActions data={data as never} readOnly={readOnly} onFieldChange={() => {}} itemsShown={ITEMS} gm={gm} onItem={onItem} />);
  return { onItem };
};
const openBook = () => {
  fireEvent.click(screen.getByRole('button', { name: 'SPELLBOOK ▸' }));
  return within(screen.getByText('SPELLBOOK.EXE · WREN').closest('.win95-window') as HTMLElement);
};

describe('SPELLBOOK.EXE', () => {
  it('opens from ACTIONS, a folder per level, the first open; UP and DOWN move between them', () => {
    show();
    const book = openBook();
    expect(book.getAllByRole('tab').map((t) => t.textContent)).toEqual(['CANTRIPS · 1', '1ST · 2', '2ND · 1']);
    expect(book.getByTestId('book-spell-spark').textContent).toContain('DAMAGE 1d10 FIRE');
    expect(book.getByText('CANTRIP · ALWAYS READY')).toBeTruthy();
    fireEvent.keyDown(book.getByLabelText('Spellbook'), { key: 'ArrowDown' });
    expect(book.getByTestId('book-spell-bolt')).toBeTruthy();
    expect(book.queryByTestId('book-spell-spark')).toBeNull();
  });

  it('a spell\'s {formula} read on the character (2026-12-22)', () => {
    const items = { ...ITEMS, list: ITEMS.list.map((i) => (i.id === 'spark' ? { ...i, description: 'You throw {1 + 1} sparks.' } : i)) };
    render(<OnActions data={{ name: 'Wren', inventory: JSON.stringify([line('Spark')]), _worked: { ...worked(1), words: { '1 + 1': 2 } } } as never} onFieldChange={() => {}} itemsShown={items} onItem={() => {}} />);
    expect(openBook().getByTestId('book-spell-spark').textContent).toContain('You throw 2 sparks.');
  });

  it('the meter and PREPARE, UNPREPARE asking the server', () => {
    const { onItem } = show();
    const book = openBook();
    expect(book.getByRole('status', { name: 'Prepared' }).textContent).toBe('SPELLS · PREPARED 1 OF 2');
    fireEvent.click(book.getByRole('tab', { name: '1ST' }));
    fireEvent.click(book.getByRole('button', { name: 'PREPARE Ember Fan' }));
    expect(onItem).toHaveBeenLastCalledWith({ kind: 'attune', item: 'ember' });
    fireEvent.click(book.getByRole('button', { name: 'PREPARED · UNPREPARE Arc Bolt' }));
    expect(onItem).toHaveBeenLastCalledWith({ kind: 'end', item: 'bolt' });
    expect(book.getByRole('note', { name: 'Spellbook note' }).textContent).toBe('Change what is prepared at any time.');
  });

  it('full: a player\'s PREPARE held and why, the GM\'s ANYWAY', () => {
    show({ used: 2 });
    let book = openBook();
    expect(book.getByRole('status', { name: 'Prepared' }).style.color).toBe('var(--warning)');
    fireEvent.click(book.getByRole('tab', { name: '2ND' }));
    expect((book.getByRole('button', { name: 'PREPARE Blink Step' }) as HTMLButtonElement).disabled).toBe(true);
    expect(book.getByRole('note', { name: 'Spellbook note' }).textContent).toBe('Every slot is taken: UNPREPARE one to prepare another.');
    cleanup();
    const { onItem } = show({ used: 2, gm: true });
    book = openBook();
    fireEvent.click(book.getByRole('tab', { name: '2ND' }));
    fireEvent.click(book.getByRole('button', { name: 'PREPARE ANYWAY Blink Step' }));
    expect(onItem).toHaveBeenLastCalledWith({ kind: 'attune', item: 'blink' });
    expect(book.getByRole('note', { name: 'Spellbook note' }).textContent).toBe('Change what is prepared at any time.');
  });

  it('FIND across every folder, the level said; nothing matching says so; a folder clears it', () => {
    show();
    const book = openBook();
    fireEvent.change(book.getByRole('searchbox', { name: 'Find a spell' }), { target: { value: 'step' } });
    expect(book.getByTestId('book-spell-blink').textContent).toContain('2ND');
    expect(book.queryByTestId('book-spell-spark')).toBeNull();
    fireEvent.change(book.getByRole('searchbox', { name: 'Find a spell' }), { target: { value: 'zzz' } });
    expect(book.getByText('Nothing in the book matches.')).toBeTruthy();
    fireEvent.click(book.getByRole('tab', { name: 'CANTRIPS' }));
    expect((book.getByRole('searchbox', { name: 'Find a spell' }) as HTMLInputElement).value).toBe('');
    expect(book.getByTestId('book-spell-spark')).toBeTruthy();
  });

  it('read-only: nothing to press; closed with ×; no button without spells', () => {
    show({ readOnly: true });
    const book = openBook();
    fireEvent.click(book.getByRole('tab', { name: '1ST' }));
    expect((book.getByRole('button', { name: 'PREPARE Ember Fan' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'SPELLBOOK ▸' }));
    expect(screen.queryByText('SPELLBOOK.EXE · WREN')).toBeNull();
    cleanup();
    show({ lines: [] });
    expect(screen.queryByRole('button', { name: 'SPELLBOOK ▸' })).toBeNull();
  });

  it('a spell too high (9d3d): faint, marked, PREPARE held', () => {
    const onItem = vi.fn();
    const w = worked(1);
    const data = { name: 'Wren', inventory: JSON.stringify(['Spark', 'Arc Bolt', 'Ember Fan', 'Blink Step'].map(line)), _worked: { ...w, items: w.items.map((i) => (i.id === 'blink' ? { ...i, high: true } : i)) } };
    render(<OnActions data={data as never} readOnly={false} onFieldChange={() => {}} itemsShown={ITEMS} onItem={onItem} />);
    const book = openBook();
    fireEvent.click(book.getByRole('tab', { name: '2ND' }));
    const blink = book.getByTestId('book-spell-blink');
    expect(blink.style.opacity).toBe('0.6');
    expect(within(blink).getByText('2ND LEVEL: NO SLOT THAT HIGH YET')).toBeTruthy();
    expect((within(blink).getByRole('button', { name: 'PREPARE Blink Step' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(book.getByRole('tab', { name: '1ST' }));
    expect(book.getByTestId('book-spell-ember').style.opacity).toBe('');
  });

  it('a casting pool and no spells yet: the button, and an empty book saying how to fill it', () => {
    const data = { name: 'Sam', inventory: '[]', _worked: { items: [], slots: [], pools: [{ feature: 'f', name: 'Spell Slots', shape: 'level', refill: { rests: [], how: 'all' }, levels: [{ level: 1, max: 2, spent: 0 }] }] } };
    render(<OnActions data={data as never} readOnly={false} onFieldChange={() => {}} itemsShown={ITEMS} onItem={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'SPELLBOOK ▸' }));
    const book = within(screen.getByText('SPELLBOOK.EXE · SAM').closest('.win95-window') as HTMLElement);
    expect(book.queryAllByRole('tab')).toHaveLength(0);
    expect(book.getByText('No spells in the book yet: + SPELL writes one in, or your GM gives them.')).toBeTruthy();
    expect(book.getByRole('status', { name: 'Prepared' }).textContent).toBe('SPELLS · NONE IN THE BOOK YET');
  });

  describe('written in and changed (2026-12-17)', () => {
    const open = (props: object = {}, lines: object[] = ['Spark', 'Arc Bolt', 'Ember Fan', 'Blink Step'].map(line)) => {
      const writes: Record<string, unknown>[][] = [];
      const Sheet = () => {
        const [data, setData] = useState<Record<string, unknown>>({ name: 'Wren', inventory: JSON.stringify(lines), _worked: worked(1) });
        return <OnActions data={data as never} readOnly={false} itemsShown={ITEMS} onItem={vi.fn()} onReadGearDice={async () => null} {...props}
          onFieldChange={(id, v) => { writes.push(JSON.parse(v as string)); setData((d) => ({ ...d, [id]: v })); }} />;
      };
      render(<Sheet />);
      return { book: openBook(), last: () => writes.at(-1)! };
    };
    const folder = (book: ReturnType<typeof openBook>, name: string) => fireEvent.click(book.getByRole('tab', { name }));

    it('✎ opens its card; a LEVEL of its own is kept on the line, says UNIQUE, and stays in sight until DONE shows its folder', () => {
      const { book, last } = open();
      folder(book, '1ST');
      fireEvent.click(book.getByRole('button', { name: 'Edit Arc Bolt' }));
      const card = within(book.getByRole('group', { name: 'Item 2 columns' }));
      expect(card.queryByLabelText('Item 2 quantity')).toBeNull();
      fireEvent.change(card.getByLabelText('Item 2 LEVEL'), { target: { value: '2' } });
      expect(last()[1]).toMatchObject({ name: 'Arc Bolt', values: { level: 2 } });
      const row = within(book.getByTestId('book-spell-bolt'));
      expect(row.getByRole('note', { name: 'Arc Bolt is unique' }).title).toContain("LEVEL 2, the item's: 1");
      expect(book.getByRole('tab', { name: '2ND' }).textContent).toBe('2ND · 2');
      expect(book.getByRole('tab', { name: '1ST' }).getAttribute('aria-selected')).toBe('true');
      // THE ITEM'S, as on GEAR, puts it back.
      fireEvent.click(row.getByRole('button', { name: "Item 2 LEVEL: the item's" }));
      expect(last()[1].values ?? {}).toEqual({});
      expect(row.queryByRole('note', { name: 'Arc Bolt is unique' })).toBeNull();
      fireEvent.change(row.getByLabelText('Item 2 LEVEL'), { target: { value: '2' } });
      fireEvent.click(row.getByRole('button', { name: 'DONE' }));
      expect(book.queryByRole('group', { name: 'Item 2 columns' })).toBeNull();
      expect(book.getByRole('tab', { name: '2ND' }).getAttribute('aria-selected')).toBe('true');
      expect(book.getByTestId('book-spell-bolt')).toBeTruthy();
    });

    it('+ SPELL writes one in, its card open at its name; named like a spell, it is that spell; REMOVE takes it out', () => {
      const { book, last } = open({}, [line('Spark')]);
      fireEvent.click(book.getByRole('button', { name: 'Write a Spell in' }));
      expect(last()).toHaveLength(2);
      expect(last()[1]).toMatchObject({ name: '', type: 'spells', carry: 'stowed' });
      const name = book.getByLabelText('Item 2 name');
      expect(document.activeElement).toBe(name);
      fireEvent.change(name, { target: { value: 'Mine' } });
      expect(within(book.getByTestId('book-spell-own:mine')).getByText('WRITTEN BY HAND')).toBeTruthy();
      fireEvent.change(book.getByLabelText('Item 2 name'), { target: { value: 'Ember Fan' } });
      expect(book.getByTestId('book-spell-ember')).toBeTruthy();
      fireEvent.click(book.getByRole('button', { name: 'Remove item 2' }));
      expect(last().map((l) => l.name)).toEqual(['Spark']);
      expect(book.queryByRole('group', { name: /columns$/ })).toBeNull();
    });

    it('REMOVE closes the card, never opening the spell that takes its place', () => {
      const { book, last } = open();
      folder(book, '1ST');
      fireEvent.click(book.getByRole('button', { name: 'Edit Arc Bolt' }));
      fireEvent.click(book.getByRole('button', { name: 'Remove item 2' }));
      expect(last().map((l) => l.name)).toEqual(['Spark', 'Ember Fan', 'Blink Step']);
      expect(book.getByTestId('book-spell-ember')).toBeTruthy();
      expect(book.queryByRole('group', { name: /columns$/ })).toBeNull();
    });

    it('put away with the STASH from its card, and still in the book to take out again', () => {
      const { book, last } = open();
      fireEvent.click(book.getByRole('button', { name: 'Edit Spark' }));
      fireEvent.change(book.getByLabelText('Item 1 carried'), { target: { value: 'stash' } });
      expect(last()[0].carry).toBe('stash');
      expect(within(book.getByTestId('book-spell-spark')).getByText(/STASHED/)).toBeTruthy();
    });

    it('PLAYERS CHANGE GEAR off: every column shown, none changed; read only: no ✎, no + SPELL', () => {
      const { book } = open({ playersChangeGear: false });
      fireEvent.click(book.getByRole('button', { name: 'Edit Spark' }));
      expect((book.getByLabelText('Item 1 LEVEL') as HTMLInputElement).readOnly).toBe(true);
      expect(book.getByText('ONLY THE GM CHANGES THESE AT THIS TABLE')).toBeTruthy();
      cleanup();
      const read = open({ readOnly: true }).book;
      expect(read.queryByRole('button', { name: /^(Edit|Write) / })).toBeNull();
    });
  });

  it('a character with no name: SPELLBOOK.EXE alone', () => {
    show({ name: '' });
    fireEvent.click(screen.getByRole('button', { name: 'SPELLBOOK ▸' }));
    expect(screen.getByText('SPELLBOOK.EXE', { exact: true })).toBeTruthy();
  });
});

describe('a spell\'s marks in SPELLBOOK.EXE (9d6c1)', () => {
  it('a MARK that is on is a tag beside its name; a spell without one has none', () => {
    const marked: ItemsShown = {
      ...ITEMS,
      list: ITEMS.list.map((i) => (i.id === 'bolt' ? { ...i, values: { ...i.values, ritual: true } } : i)),
      types: [{ ...ITEMS.types![0], columns: [...ITEMS.types![0].columns, { id: 'ritual', label: 'RITUAL', kind: 'mark' }] } as never],
    };
    const data = { name: 'Wren', inventory: JSON.stringify(['Spark', 'Arc Bolt', 'Ember Fan', 'Blink Step'].map(line)), _worked: worked(1) };
    render(<OnActions data={data as never} onFieldChange={() => {}} itemsShown={marked} onItem={vi.fn()} />);
    const book = openBook();
    fireEvent.click(book.getByRole('tab', { name: '1ST' }));
    expect(within(book.getByTestId('book-spell-bolt')).getByRole('note', { name: 'Arc Bolt is RITUAL' }).textContent).toBe('RITUAL');
    expect(within(book.getByTestId('book-spell-ember')).queryByRole('note')).toBeNull();
  });
});
