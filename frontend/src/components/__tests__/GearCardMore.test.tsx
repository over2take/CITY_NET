import React, { useState } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRequire } from 'module';
import { GearCard } from '../GearCard';
import { isUnique, lineColumns, lineWords, uniqueTitle } from '../../sheets/gearTypes';
import { materialsOfLine } from '../../sheets/materials';
import type { ItemsShown } from '../../sheets/gearItems';
import type { InventoryItem } from '../../sheets/inventory';

const { uniqueColumns } = createRequire(import.meta.url)('../../../../backend/systemBuilder/uniqueLines.js') as { uniqueColumns: (def: unknown, line: unknown) => string[] };

/**
 * What a line's card asks beside its columns' boxes (2026-12-17, the user: "we will need this for custom items and weapons too"): HEALS, its
 * MARKs, its ITEMS NEEDED and its WORDS, the builder's own pickers, on a spell, a potion, a weapon alike. Each the item's until changed, then
 * UNIQUE, as the server says it is.
 */
afterEach(cleanup);

const TYPES = [
  { id: 'gear', label: 'GEAR', one: 'Gear', columns: [] },
  { id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'silver', label: 'SILVER', kind: 'mark' }] },
  { id: 'potions', label: 'POTIONS', one: 'Potion', columns: [{ id: 'healing', label: 'HEALING', kind: 'heal' }, { id: 'holy', label: 'HOLY', kind: 'mark' }, { id: 'parts', label: 'MATERIALS', kind: 'items' }] },
];
const LIST = [
  { id: 'sulfur', label: 'Sulfur Pinch', type: 'gear' }, { id: 'chalk', label: 'Chalk', type: 'gear' }, { id: 'jar', label: 'Firefly Jar', type: 'gear' },
  { id: 'draught', label: 'Draught', type: 'potions', heals: 'each', description: 'Bitter.', values: { healing: '1d4', holy: true, parts: [{ item: 'chalk', count: 2 }] } },
];
const SHOWN = { slots: [], types: TYPES, list: LIST.map((i) => ({ needs: 'worn', features: [], ...i })) } as unknown as ItemsShown;
const line = (name: string, type: string, more = {}): InventoryItem => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type, ...more });

/** The card of the first of `lines`, kept as it is changed: each change as it is written. */
const open = (lines: InventoryItem[], props: Partial<React.ComponentProps<typeof GearCard>> = {}) => {
  let now = lines[0];
  const Card = () => {
    const [l, setL] = useState(lines[0]);
    const columns = lineColumns(SHOWN, l)!;
    return <GearCard line={l} index={0} columns={columns} itemsShown={SHOWN} lines={[l, ...lines.slice(1)]} onRemove={() => {}} onClose={() => {}} {...props}
      onLine={(next) => { now = JSON.parse(JSON.stringify(next)); setL(now); }} />;
  };
  render(<Card />);
  return () => {
    // The server says it is unique where the sheet does, and in the same things.
    const columns = lineColumns(SHOWN, now)!;
    const own = [...columns.cells.filter((c) => c.unique).map((c) => c.column.id), ...(columns.said ?? []).map((s) => s.id)];
    expect(uniqueColumns({ format: 1, name: 'x', items: { types: TYPES, list: LIST } }, now).sort()).toEqual(own.sort());
    return now;
  };
};
const group = (name: string) => within(screen.getByRole('group', { name }));
const on = (name: string) => screen.getByRole('switch', { name }).getAttribute('aria-checked') === 'true';

describe('one written by hand', () => {
  it('a potion: who it heals, a MARK, what it needs and its WORDS; nothing of it UNIQUE', async () => {
    const now = open([line('My Brew', 'potions', { values: { healing: '6' } }), line('Chalk', 'gear')]);
    expect(group('Item 1 heals').getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent)).toEqual(['ONE']);
    await userEvent.click(group('Item 1 heals').getByRole('button', { name: 'SPLIT BETWEEN THEM' }));
    await userEvent.click(screen.getByRole('switch', { name: 'Item 1 HOLY' }));
    await userEvent.type(screen.getByLabelText('Item 1 words'), 'Mends.');
    // Nothing typed, what is carried; typed, any of the game's by its name.
    const find = screen.getByLabelText('Item 1 MATERIALS: add an item it needs');
    await userEvent.click(find);
    expect(group('Items Item 1 MATERIALS could need').getAllByRole('button').map((b) => b.textContent)).toEqual(['Chalk']);
    await userEvent.type(find, 'sulf{Enter}');
    await userEvent.click(screen.getByRole('button', { name: 'Sulfur Pinch: used by each use' }));
    expect(now()).toMatchObject({ heals: 'split', description: 'Mends.', values: { healing: '6', holy: true, parts: [{ item: 'sulfur', count: 1, used: true }] } });
    expect(isUnique(lineColumns(SHOWN, now())!)).toBe(false);
    // Off again: nothing kept of it.
    await userEvent.click(screen.getByRole('switch', { name: 'Item 1 HOLY' }));
    await userEvent.click(screen.getByRole('button', { name: 'Item 1 MATERIALS no longer needs Sulfur Pinch' }));
    expect(now().values).toEqual({ healing: '6' });
  });

  it('a weapon has WORDS and its MARK, and no HEALS or ITEMS NEEDED its type has no column for', async () => {
    const now = open([line('My Dagger', 'weapons')]);
    await userEvent.click(screen.getByRole('switch', { name: 'Item 1 SILVER' }));
    await userEvent.type(screen.getByLabelText('Item 1 words'), 'Cold');
    expect(now()).toMatchObject({ description: 'Cold', values: { silver: true } });
    expect([screen.queryByRole('group', { name: 'Item 1 heals' }), screen.queryByLabelText(/add an item it needs/)]).toEqual([null, null]);
  });
});

describe('the game\'s own, changed', () => {
  it('the item\'s until then; each UNIQUE, with what it was, and THE ITEM\'S puts it back', async () => {
    const now = open([line('Draught', 'potions'), line('Chalk', 'gear', { qty: 3 })]);
    expect([(screen.getByLabelText('Item 1 words') as HTMLTextAreaElement).value, on('Item 1 HOLY'), screen.queryByText('UNIQUE')]).toEqual(['Bitter.', true, null]);
    await userEvent.click(group('Item 1 heals').getByRole('button', { name: 'ONE' }));
    await userEvent.click(screen.getByRole('switch', { name: 'Item 1 HOLY' }));
    await userEvent.click(screen.getByRole('button', { name: 'Item 1 MATERIALS no longer needs Chalk' }));
    await userEvent.clear(screen.getByLabelText('Item 1 words'));
    expect(now()).toMatchObject({ heals: 'one', description: '', values: { holy: false, parts: [] } });
    const said = lineColumns(SHOWN, now())!;
    expect([said.marks, materialsOfLine(SHOWN, [now()], now())]).toEqual([[], []]);
    expect(uniqueTitle({ index: 0, line: { ...now(), changed: { _heals: { by: 'kes', at: '2026-12-17T10:00:00Z' } } }, columns: said }).split('\n').slice(1)).toEqual([
      'WORDS none, the item\'s: "Bitter."', "HEALS ONE, the item's: EACH, IN FULL · changed by kes, 2026-12-17", "HOLY OFF, the item's: on", "MATERIALS none, the item's: Chalk ×2 · KEPT"]);
    for (const what of ['HEALS', 'HOLY', 'MATERIALS', 'WORDS']) await userEvent.click(screen.getByRole('button', { name: `Item 1 ${what}: the item's` }));
    expect(now()).toEqual(line('Draught', 'potions'));
    expect((screen.getByLabelText('Item 1 words') as HTMLTextAreaElement).value).toBe('Bitter.');
  });

  it('put back by hand, it is the item\'s again, so a change to the item is followed', async () => {
    const now = open([line('Draught', 'potions')]);
    const heals = (name: string) => userEvent.click(group('Item 1 heals').getByRole('button', { name }));
    await heals('ONE');
    await heals('EACH, IN FULL');
    await userEvent.type(screen.getByLabelText('Item 1 words'), '!');
    expect(now().description).toBe('Bitter.!');
    await userEvent.type(screen.getByLabelText('Item 1 words'), '{Backspace}');
    expect(now()).toEqual(line('Draught', 'potions'));
  });

  it('only the GM changes gear: all of it shown, none changed', () => {
    open([line('Draught', 'potions')], { columnsLocked: true });
    expect((screen.getByRole('switch', { name: 'Item 1 HOLY' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText('Item 1 words') as HTMLTextAreaElement).readOnly).toBe(true);
    expect(group('Item 1 heals').getAllByRole('button').every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
    expect(screen.getByLabelText('How many Chalk')).toHaveProperty('readOnly', true);
    expect([screen.queryByLabelText(/add an item it needs/), screen.queryByRole('button', { name: /no longer needs/ })]).toEqual([null, null]);
  });
});

describe('renamed (the user, 2026-12-17: "should still be a cutlass just unique with a new name")', () => {
  it('one of the game\'s keeps which it is: every value its item\'s, its NAME UNIQUE with what it was; THE ITEM\'S gives the name back', async () => {
    const now = open([line('Draught', 'potions')]);
    const name = screen.getByLabelText('Item 1 name');
    await userEvent.clear(name);
    await userEvent.type(name, 'Mother\'s Tonic');
    expect(now()).toMatchObject({ name: 'Mother\'s Tonic', item: 'draught' });
    expect(now().values).toBeUndefined();
    const columns = lineColumns(SHOWN, now())!;
    expect([columns.item?.id, columns.type.id, columns.cells.find((c) => c.column.id === 'healing')?.value, (screen.getByLabelText('Item 1 words') as HTMLTextAreaElement).value]).toEqual(['draught', 'potions', '1d4', 'Bitter.']);
    expect(uniqueTitle({ index: 0, line: now(), columns }).split('\n')).toContain("NAME Mother's Tonic, the item's: Draught");
    expect(group('Item 1 NAME is unique')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: "Item 1 NAME: the item's" }));
    expect(now()).toMatchObject({ name: 'Draught', item: 'draught' });
    expect(isUnique(lineColumns(SHOWN, now())!)).toBe(false);
  });

  it('one written by hand is only renamed, linked to nothing', async () => {
    const now = open([line('My Brew', 'potions')]);
    await userEvent.type(screen.getByLabelText('Item 1 name'), ' II');
    expect(now()).not.toHaveProperty('item');
    expect(now().name).toBe('My Brew II');
  });

  it('renamed by any name, even another item\'s, it is still the one it was', () => {
    const columns = lineColumns(SHOWN, line('Chalk', 'potions', { item: 'draught' }))!;
    expect(columns.item?.id).toBe('draught');
    // A Sulfur Pinch renamed is counted as one.
    const potion = { ...line('My Brew', 'potions'), values: { parts: [{ item: 'sulfur', count: 1 }] } };
    expect(materialsOfLine(SHOWN, [potion, line('Brimstone', 'gear', { item: 'sulfur', qty: 2 })], potion)[0]).toMatchObject({ item: 'sulfur', has: 2 });
  });
});

it('FIND has a line by its WORDS and its MARKs', () => {
  const l = line('My Brew', 'potions', { description: 'Smells of mint', values: { holy: true } });
  const columns = lineColumns(SHOWN, l)!;
  expect(lineWords({ index: 0, line: l, columns }, columns.type, 'PACK')).toMatch(/smells of mint holy/);
});
