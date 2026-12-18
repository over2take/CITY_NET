import React, { useState } from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, within, cleanup, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { InventorySection } from '../InventorySection';
import type { SheetSection } from '../../sheets/types';
import type { ItemsShown } from '../../sheets/gearItems';
import type { GearDiceRead } from '../../sheets/gearDice';
import type { GearCount } from '../../sheets/gearTypes';

/**
 * The GEAR tab by item type (8a3a; approved mockup docs/mockups/item-types.html, 2026-11-14), each thing a compact line
 * (8a3c1; approved mockup docs/mockups/gear-compact.html, 2026-11-15): name, how many, where, ✎ and × on top, only the
 * columns it has as words under it, ROLL beside a DAMAGE; ✎ opening every column as a box, an item's values faint under
 * a line's own, one line at a time; + to add a line of a type by hand, opened; and the one list without types.
 */

// Which bands are closed is kept in the browser (G2): each test starts from none kept.
afterEach(() => { cleanup(); localStorage.clear(); });

const SECTION: SheetSection = { id: 'gear', label: 'GEAR', layout: 'inventory', fields: [] };
const ITEMS: ItemsShown = {
  slots: [],
  list: [
    { id: 'pistol', label: 'Pistol', needs: 'carried', features: [], type: 'weapons', values: { damage: '2d6', range: '30 m', ammo: 6, weight: 2, grade: 'LIGHT' } },
    { id: 'ring', label: 'Ring of Might', needs: 'worn', features: [], type: 'gear', values: {} },
  ],
  types: [
    { id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [
      { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'range', label: 'RANGE', kind: 'text' },
      { id: 'ammo', label: 'AMMO', kind: 'count', button: 'FIRE', reload: ['Pistol Rounds', 'AP Rounds'] }, { id: 'weight', label: 'WEIGHT', kind: 'number', unit: 'LB' },
      { id: 'charges', label: 'CHARGES', kind: 'count', refill: 'short_rest' }, { id: 'grade', label: 'GRADE', kind: 'pick', options: ['LIGHT', 'HEAVY'] }] },
    { id: 'gear', label: 'GEAR', one: 'Gear', columns: [{ id: 'weight', label: 'WEIGHT', kind: 'number', unit: 'LB' }] },
  ],
};
const line = (name: string, more = {}) => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', ...more });

/** What the server sends next, from outside the sheet (a WEAR, a gift): set on the sheet shown. */
const outside: { set: (more: Record<string, unknown>) => void } = { set: () => {} };
/** In hand: equipped, so used without asking (2026-12-16). */
const HELD = { carry: 'readied' };
const show = (lines: object[], { readOnly = false, items = ITEMS as ItemsShown | undefined, onGearRoll = undefined as ((line: number, column: string) => void) | undefined,
  onReadGearDice = undefined as ((text: string) => Promise<GearDiceRead | null>) | undefined, onGearCount = undefined as GearCount | undefined,
  worked = undefined as object | undefined, columnsLocked = false, onReadGearLines = undefined as ((texts: string[]) => Promise<GearDiceRead[] | null>) | undefined } = {}) => {
  const writes: object[][] = [];
  const Harness = () => {
    // `worked`: what the server worked out of the items (_worked), which are worn.
    const [data, setData] = useState<Record<string, unknown>>({ inventory: JSON.stringify(lines), ...(worked ? { _worked: worked } : {}) });
    outside.set = (more) => setData((d) => ({ ...d, ...more }));
    return <InventorySection section={SECTION} data={data as never} readOnly={readOnly} itemsShown={items} columnsLocked={columnsLocked} onGearRoll={onGearRoll} onReadGearDice={onReadGearDice} onReadGearLines={onReadGearLines} onGearCount={onGearCount}
      onFieldChange={(id, v) => { writes.push(JSON.parse(v as string)); setData((d) => ({ ...d, [id]: v })); }} />;
  };
  render(<Harness />);
  return () => writes[writes.length - 1] as Record<string, unknown>[];
};
const table = (name: string) => within(screen.getByRole('region', { name: `${name} gear` }));
/** A line's name, the button opening its card (G3): "Pistol, item 2". */
const named = (i: number) => new RegExp(`, item ${i}$`);

describe('a compact line per thing, by type', () => {
  const note = (name: string, label: string) => table(name).queryByRole('note', { name: new RegExp(`^${label}: `) });
  // Its card opened by a click on its name (G3).
  const edit = (name: string, i: number) => userEvent.click(table(name).getByRole('button', { name: named(i) }));

  it('each type\'s lines under its heading; on a line only the columns it has, as words, its item\'s faint, units said', () => {
    show([line('Rope'), line('Pistol'), line('A stick', { type: 'weapons', values: { damage: '1d4' } })]);
    expect(table('WEAPONS').getByText('WEAPONS · 3')).toBeTruthy();
    expect(table('WEAPONS').getByRole('button', { name: 'Pistol, item 2' })).toBeTruthy();
    // Rope is no item of the system: the first type... which is WEAPONS; it has no columns at all.
    expect(table('WEAPONS').getByRole('button', { name: 'Rope, item 1' })).toBeTruthy();
    expect(within(screen.getByTestId('gear-line-0')).queryAllByRole('note').filter((n) => /^Item [0-9]+ /.test(n.getAttribute('aria-label') ?? ''))).toHaveLength(0);
    // Every column blank: FILL IN says which (G3).
    expect(within(screen.getByTestId('gear-line-0')).getByRole('button', { name: 'Fill in item 1: DAMAGE, RANGE, AMMO, WEIGHT, CHARGES, GRADE' })).toBeTruthy();
    // The Pistol: its item's RANGE, WEIGHT with its unit, GRADE; its DAMAGE and AMMO are on ACTIONS (2026-12-17).
    expect(within(screen.getByTestId('gear-line-1')).getAllByRole('note').map((n) => n.getAttribute('aria-label')).filter((l) => /^Item [0-9]+ /.test(l ?? '')))
      .toEqual(['Item 2 RANGE: 30 m', 'Item 2 WEIGHT: 2 LB', 'Item 2 GRADE: LIGHT']);
    expect(within(note('WEAPONS', 'Item 2 RANGE')!).getByText('30 m').getAttribute('title')).toBe('As the item has it');
    // A stick: a DAMAGE and nothing else, so nothing to say here.
    expect(within(screen.getByTestId('gear-line-2')).queryAllByRole('note')).toEqual([]);
    // No head for what moved, in the table or the STASH.
    expect(table('WEAPONS').queryByText('DAMAGE')).toBeNull();
    // A type with no lines has no group in its band (G2): GEAR has none.
    expect(screen.queryByRole('region', { name: 'GEAR gear' })).toBeNull();
    // No boxes for the columns until ✎; no one list, and no + ITEM under it.
    expect(table('WEAPONS').queryByLabelText('Item 2 RANGE')).toBeNull();
    expect(screen.queryByRole('button', { name: '+ ITEM' })).toBeNull();
  });

  it('✎ opens every column as a box, its item\'s faint, "none" where it has none; typed, the line\'s own; blank, the item\'s again', async () => {
    const last = show([line('Pistol'), line('A stick', { type: 'weapons', values: { damage: '1d4' } })]);
    await edit('WEAPONS', 1);
    expect(table('WEAPONS').getByRole('button', { name: 'Pistol, item 1' }).getAttribute('aria-expanded')).toBe('true');
    // Its words stay over the boxes, as the mockup draws it.
    expect(note('WEAPONS', 'Item 1 RANGE')).toBeTruthy();
    const range = table('WEAPONS').getByLabelText('Item 1 RANGE') as HTMLInputElement;
    expect([range.value, range.placeholder]).toEqual(['', '30 m']);
    expect((table('WEAPONS').getByLabelText('Item 1 AMMO') as HTMLInputElement).placeholder).toBe('6');
    expect((table('WEAPONS').getByLabelText('Item 1 GRADE') as HTMLSelectElement).options[0].textContent).toBe('LIGHT');
    fireEvent.change(range, { target: { value: '50 m' } });
    expect(last()[0]).toMatchObject({ name: 'Pistol', values: { range: '50 m' } });
    fireEvent.change(table('WEAPONS').getByLabelText('Item 1 GRADE'), { target: { value: 'HEAVY' } });
    fireEvent.change(table('WEAPONS').getByLabelText('Item 1 WEIGHT'), { target: { value: '2.5' } });
    expect(last()[0].values).toEqual({ range: '50 m', grade: 'HEAVY', weight: 2.5 });
    fireEvent.change(table('WEAPONS').getByLabelText('Item 1 RANGE'), { target: { value: '' } });
    expect(last()[0].values).toEqual({ grade: 'HEAVY', weight: 2.5 });
    // One open at a time: the stick's ✎ closes the Pistol's; its empty columns say none.
    await edit('WEAPONS', 2);
    expect(table('WEAPONS').queryByLabelText('Item 1 RANGE')).toBeNull();
    expect((table('WEAPONS').getByLabelText('Item 2 RANGE') as HTMLInputElement).placeholder).toBe('none');
    expect((table('WEAPONS').getByLabelText('Item 2 GRADE') as HTMLSelectElement).options[0].textContent).toBe('none');
    // DONE closes it, as a click on the line again does.
    await userEvent.click(table('WEAPONS').getByRole('button', { name: 'DONE' }));
    expect(table('WEAPONS').queryByLabelText('Item 2 RANGE')).toBeNull();
    await edit('WEAPONS', 2);
    await edit('WEAPONS', 2);
    expect(table('WEAPONS').queryByLabelText('Item 2 RANGE')).toBeNull();
  });

  it('+ a type\'s one adds a line of it by hand, opened to fill, which stays in its table as it is named; a stashed one says where', async () => {
    const last = show([line('Pistol')]);
    // From the row of + at the top (G2).
    await userEvent.click(within(screen.getByRole('group', { name: 'Add by hand' })).getByRole('button', { name: 'Add a Gear by hand' }));
    expect(last()[1]).toEqual(line('', { type: 'gear' }));
    expect(table('GEAR').getByLabelText('Item 2 WEIGHT')).toBeTruthy();
    // Its NAME box ready to type in (G3).
    expect(document.activeElement).toBe(table('GEAR').getByLabelText('Item 2 name'));
    fireEvent.change(table('GEAR').getByLabelText('Item 2 name'), { target: { value: 'Pistol' } });
    // Named like the pistol, it is still GEAR: what was made by hand stays where it was made.
    expect((table('GEAR').getByLabelText('Item 2 name') as HTMLInputElement).value).toBe('Pistol');
    expect(table('GEAR').getByText('GEAR · 1')).toBeTruthy();
    fireEvent.change(table('GEAR').getByLabelText('Item 2 quantity'), { target: { value: '3' } });
    fireEvent.change(table('GEAR').getByLabelText('Item 2 carried'), { target: { value: 'stash' } });
    // Stashed, it moves to the STASH band, which opens so the line is still in sight (G2).
    const stashed = within(screen.getByTestId('gear-line-1'));
    fireEvent.change(stashed.getByLabelText('Item 2 location'), { target: { value: 'the van' } });
    expect(last()[1]).toEqual(line('Pistol', { type: 'gear', qty: 3, carry: 'stash', location: 'the van' }));
    await userEvent.click(stashed.getByRole('button', { name: 'DONE' }));
    expect(within(screen.getByTestId('gear-line-1')).getByText('the van')).toBeTruthy();
    expect(within(screen.getByTestId('gear-line-1')).getByText('STASHED')).toBeTruthy();
    // REMOVE is in the card (G3).
    await userEvent.click(within(screen.getByTestId('gear-line-1')).getByRole('button', { name: 'Pistol, item 2' }));
    await userEvent.click(within(screen.getByTestId('gear-line-1')).getByRole('button', { name: 'Remove item 2' }));
    expect(last()).toHaveLength(1);
  });

  it('read only: the words and nothing to change, no card to open, no + or REMOVE', () => {
    // A Rope, with nothing filled in: said only where it could be filled.
    show([line('Pistol'), line('Rope')], { readOnly: true });
    expect(within(screen.getByTestId('gear-line-0')).getByText('Pistol')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /, item \d+$/ })).toBeNull();
    expect((table('WEAPONS').getByLabelText('Item 1 carried') as HTMLSelectElement).disabled).toBe(true);
    expect(note('WEAPONS', 'Item 1 RANGE')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Edit item/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /by hand/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Remove item/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Fill in/ })).toBeNull();
  });

  it('a system without types keeps the one list', () => {
    show([line('Pistol')], { items: { slots: [], list: ITEMS.list } });
    expect(screen.queryByRole('region', { name: /gear$/ })).toBeNull();
    expect(screen.getByRole('button', { name: '+ ITEM' })).toBeTruthy();
  });
});

describe('a DAMAGE or DICE under ✎ (8a3c2)', () => {
  const NAMES = [{ token: '@might', label: 'MIGHT' }, { token: '@might_mod', label: 'MIGHT MOD' }];
  /** The server, as it reads: 1d8 + @might_mod is 3 to 10 on this character; @strength isn't a name. */
  const reader = () => {
    const asked: string[] = [];
    const read = async (text: string): Promise<GearDiceRead> => {
      asked.push(text);
      if (text.includes('@strength')) return { ok: false, error: "@strength isn't one of this system's names", names: NAMES };
      if (!text.trim()) return { ok: true, blank: true, names: NAMES };
      return { ok: true, low: 3, high: 10, used: text.includes('@might_mod') ? [{ token: '@might_mod', label: 'Might mod', value: 2 }] : [], names: NAMES };
    };
    return { asked, read };
  };

  it('says what it reads on this character, its item\'s while it has none of its own; a name the system hasn\'t got, flagged', async () => {
    const { asked, read } = reader();
    const last = show([line('Pistol', { values: { damage: '1d8 + @might_mod' } })], { onReadGearDice: read });
    await userEvent.click(table('WEAPONS').getByRole('button', { name: named(1) }));
    const words = () => table('WEAPONS').getByRole('status', { name: 'Item 1 DAMAGE on this character' });
    await waitFor(() => expect(words().textContent).toBe('ON THIS CHARACTER: 1d8 + Might mod (2): 3 to 10'));
    fireEvent.change(table('WEAPONS').getByLabelText('Item 1 DAMAGE'), { target: { value: '1d6 + @strength' } });
    expect(last()[0].values).toMatchObject({ damage: '1d6 + @strength' });
    // Until it is read, never the old text's words.
    expect(words().textContent).toBe('READING IT…');
    await waitFor(() => expect(words().textContent).toBe("@STRENGTH ISN'T ONE OF THIS SYSTEM'S NAMES: IT WON'T ROLL"));
    expect(table('WEAPONS').getByLabelText('Item 1 DAMAGE').getAttribute('aria-invalid')).toBe('true');
    // Cleared: its item's again (the Pistol's 2d6), read as that.
    fireEvent.change(table('WEAPONS').getByLabelText('Item 1 DAMAGE'), { target: { value: '' } });
    await waitFor(() => expect(asked[asked.length - 1]).toBe('2d6'));
    expect(asked).not.toContain('1d6 + @');
  });

  it('eˣ: SHAPE writes one, INSERT puts a name in; a DICE column too; without a reader, the plain box', async () => {
    const { read } = reader();
    const last = show([line('Pistol')], { onReadGearDice: read });
    await userEvent.click(table('WEAPONS').getByRole('button', { name: named(1) }));
    expect(table('WEAPONS').queryByRole('group', { name: 'Help writing Item 1 DAMAGE' })).toBeNull();
    await userEvent.click(table('WEAPONS').getByRole('button', { name: 'Help writing Item 1 DAMAGE' }));
    const help = within(table('WEAPONS').getByRole('group', { name: 'Help writing Item 1 DAMAGE' }));
    // The system's names, once read.
    await help.findByRole('button', { name: /^@might_mod/ });
    await userEvent.click(help.getByRole('button', { name: 'DICE AND A STAT' }));
    await waitFor(() => expect(last()[0].values).toMatchObject({ damage: '1d8 + @might' }));
    await userEvent.click(help.getByRole('button', { name: 'DICE' }));
    expect(last()[0].values).toMatchObject({ damage: '1d6' });
    await userEvent.click(await help.findByRole('button', { name: /^@might_mod/ }));
    expect(last()[0].values).toMatchObject({ damage: '1d6 + @might_mod' });
    cleanup();
    show([line('Pistol')]);
    await userEvent.click(table('WEAPONS').getByRole('button', { name: named(1) }));
    expect(table('WEAPONS').queryByRole('button', { name: 'Help writing Item 1 DAMAGE' })).toBeNull();
    expect(table('WEAPONS').getByLabelText('Item 1 DAMAGE')).toBeTruthy();
  });
});

describe('the GEAR list as long as the gear (2026-12-12, answer A)', () => {
  it('no height or scroll of its own: the tab scrolls as one, so a taller window shows more of it', () => {
    show([line('Pistol')]);
    const list = screen.getByTestId('gear-list');
    expect([list.style.maxHeight, list.style.height, list.style.overflowY, list.className]).toEqual(['', '', '', '']);
  });
});

describe('EQUIP (the user, 2026-12-16: answer A)', () => {
  const equip = (name: string) => screen.queryByRole('button', { name: `EQUIP ${name}` });

  it('on a thing not in hand with something to act with: one click, and it is READIED; nothing to press left on GEAR', async () => {
    const last = show([line('Pistol'), line('Rope'), line('Map', { type: 'weapons', values: { range: 'far' } })], { onGearRoll: () => undefined, onGearCount: async () => null });
    expect([equip('Rope'), equip('Map')]).toEqual([null, null]);
    expect(screen.queryByRole('button', { name: /^(Roll|FIRE|USE|Reload) / })).toBeNull();
    await userEvent.click(equip('Pistol')!);
    expect(last()[0]).toMatchObject({ name: 'Pistol', carry: 'readied' });
    expect(equip('Pistol')).toBeNull();
    // Its card not opened by it.
    expect(screen.queryByRole('group', { name: 'Item 1 columns' })).toBeNull();
  });

  it('from the STASH, landing in its band, opened if closed', async () => {
    const last = show([line('Pistol', { carry: 'stash' })], { items: { ...ITEMS, types: [{ ...ITEMS.types![0], on_sheet: 'equipped' }, ITEMS.types![1]] } as ItemsShown });
    await userEvent.click(screen.getByRole('button', { name: /EQUIPPED · 0/ }));
    await userEvent.click(screen.getByRole('button', { name: /STASH · 1/ }));
    await userEvent.click(equip('Pistol')!);
    expect(last()[0].carry).toBe('readied');
    expect(screen.getByRole('button', { name: /EQUIPPED · 1/ }).getAttribute('aria-expanded')).toBe('true');
  });

  it('none on what is worn or installed, nor where the gear can\'t be changed', () => {
    for (const opts of [{ worked: { items: [{ id: 'pistol', needs: 'worn', worn: true }] } }, { worked: { items: [{ id: 'pistol', needs: 'installs', installed: true }] } }, { readOnly: true }]) {
      show([line('Pistol')], opts);
      expect(equip('Pistol'), JSON.stringify(opts)).toBeNull();
      cleanup();
    }
  });

});

describe('in bands (G2)', () => {
  // WEAPONS EQUIPPED, POTIONS USABLE, GEAR unsaid (PACK).
  const BANDED: ItemsShown = {
    slots: [], list: [],
    types: [
      { id: 'weapons', label: 'WEAPONS', one: 'Weapon', on_sheet: 'equipped', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }] },
      { id: 'potions', label: 'POTIONS', one: 'Potion', on_sheet: 'usable', columns: [] },
      { id: 'gear', label: 'GEAR', one: 'Gear', columns: [] },
    ],
  };
  const typed = (name: string, type: string, more = {}) => line(name, { type, ...more });
  const band = (label: string) => screen.getByRole('region', { name: `${label} band` });
  const head = (label: string) => within(band(label)).getByRole('button', { name: new RegExp(`^[▸▾] ${label} · \\d+$`) });

  it('EQUIPPED, USABLE, PACK and STASH in order, each counted; a type\'s lines in its band, in hand first; STASH closed', () => {
    show([typed('Rope', 'gear'), typed('Sword', 'weapons'), typed('Pistol', 'weapons', { carry: 'readied' }), typed('Draught', 'potions'), typed('Spare Sword', 'weapons', { carry: 'stash' })], { items: BANDED });
    expect(screen.getAllByRole('button', { name: /^[▸▾] [A-Z]+ · \d+$/ }).map((b) => b.textContent)).toEqual(['▾ EQUIPPED · 2', '▾ USABLE · 1', '▾ PACK · 1', '▸ STASH · 1']);
    expect(within(band('EQUIPPED')).getAllByRole('button', { name: /, item \d+$/ }).map((b) => b.textContent)).toEqual(['Pistol', 'Sword']);
    expect(within(band('USABLE')).getByRole('region', { name: 'POTIONS gear' })).toBeTruthy();
    // POTIONS has no columns: nothing to fill in, so no FILL IN (G3).
    expect(within(band('USABLE')).queryByRole('button', { name: /^Fill in/ })).toBeNull();
    expect(within(band('PACK')).getByRole('region', { name: 'GEAR gear' })).toBeTruthy();
    expect(head('STASH').getAttribute('aria-expanded')).toBe('false');
    expect(within(band('STASH')).queryByRole('button', { name: /, item \d+$/ })).toBeNull();
  });

  it('a head closes and opens its band, remembered; the STASH says each line\'s type; an empty band says so', async () => {
    show([typed('Sword', 'weapons'), typed('Spare Sword', 'weapons', { carry: 'stash' })], { items: BANDED });
    await userEvent.click(head('STASH'));
    expect(head('STASH').getAttribute('aria-expanded')).toBe('true');
    expect(within(band('STASH')).getByText('WEAPONS')).toBeTruthy();
    expect(within(band('STASH')).getByRole('button', { name: 'Spare Sword, item 2' })).toBeTruthy();
    expect(within(band('USABLE')).getByText('Nothing here.')).toBeTruthy();
    await userEvent.click(head('EQUIPPED'));
    expect(within(band('EQUIPPED')).queryByRole('button', { name: 'Sword, item 1' })).toBeNull();
    // Shown again, as left.
    cleanup();
    show([typed('Sword', 'weapons'), typed('Spare Sword', 'weapons', { carry: 'stash' })], { items: BANDED });
    expect(head('EQUIPPED').getAttribute('aria-expanded')).toBe('false');
    expect(head('STASH').getAttribute('aria-expanded')).toBe('true');
  });

  it('a thing worn is EQUIPPED though its type is PACK (G3): the Cutlass, as the user found it', () => {
    const items: ItemsShown = { ...BANDED, list: [{ id: 'cutlass', label: 'Cutlass', needs: 'worn', features: [], type: 'gear', values: {} }] };
    show([typed('Cutlass', 'gear'), typed('Rope', 'gear')], { items, worked: { items: [{ id: 'cutlass', needs: 'worn', worn: true }] } });
    expect(within(band('EQUIPPED')).getByRole('button', { name: 'Cutlass, item 1' })).toBeTruthy();
    expect(within(band('PACK')).getByRole('button', { name: 'Rope, item 2' })).toBeTruthy();
    expect(head('EQUIPPED').textContent).toBe('▾ EQUIPPED · 1');
    cleanup();
    // Taken off: back in its type's band.
    show([typed('Cutlass', 'gear'), typed('Rope', 'gear')], { items, worked: { items: [{ id: 'cutlass', needs: 'worn' }] } });
    expect(within(band('PACK')).getByRole('button', { name: 'Cutlass, item 1' })).toBeTruthy();
  });

  it('something landing in a closed band: its head bright with a pulse until opened; not on opening the sheet, not in an open band', async () => {
    const items: ItemsShown = { ...BANDED, list: [{ id: 'cutlass', label: 'Cutlass', needs: 'worn', features: [], type: 'gear', values: {} }] };
    show([typed('Cutlass', 'gear'), typed('Rope', 'gear'), typed('Old Map', 'gear', { carry: 'stash' })], { items });
    // Opening the sheet: STASH closed with a line in it, nothing new.
    expect(head('STASH').className).toBe('');
    await userEvent.click(head('EQUIPPED'));
    // The Cutlass worn, by the server: EQUIPPED is closed, so it says so.
    act(() => outside.set({ _worked: { items: [{ id: 'cutlass', needs: 'worn', worn: true }] } }));
    expect(head('EQUIPPED').textContent).toBe('▸ EQUIPPED · 1');
    expect(head('EQUIPPED').className).toBe('gear-band-news');
    expect(head('EQUIPPED').title).toBe('Something new landed here: open to see');
    // Lit after the pulse, a tint of the theme's own color behind it.
    expect(head('EQUIPPED').style.background).toContain('var(--green) 20%');
    expect(head('PACK').style.background).toBe('none');
    // PACK, open, lost one: nothing.
    expect(head('PACK').className).toBe('');
    // Opened: seen; closed again, nothing new.
    await userEvent.click(head('EQUIPPED'));
    expect(head('EQUIPPED').className).toBe('');
    await userEvent.click(head('EQUIPPED'));
    expect(head('EQUIPPED').className).toBe('');
    expect(head('EQUIPPED').title).toBe('Open');
  });

  it('a thing made by hand opens its band if closed', async () => {
    show([typed('Sword', 'weapons')], { items: BANDED });
    await userEvent.click(head('EQUIPPED'));
    await userEvent.click(within(screen.getByRole('group', { name: 'Add by hand' })).getByRole('button', { name: 'Add a Weapon by hand' }));
    expect(head('EQUIPPED').getAttribute('aria-expanded')).toBe('true');
    expect(within(band('EQUIPPED')).getByLabelText('Item 2 name')).toBeTruthy();
    // Opened by the player's own hand: nothing to catch the eye.
    expect(head('EQUIPPED').className).toBe('');
  });
});

describe('one line a thing, its card on a click (G3)', () => {
  const at = (i: number) => within(screen.getByTestId(`gear-line-${i}`));

  it('a click on the line opens its card: NAME, HOW MANY, every column, LOCATION, REMOVE; its own buttons and where it is carried don\'t', async () => {
    show([line('Pistol', { ...HELD, qty: 2 }), line('A stick', { type: 'weapons', values: { damage: '1d4' } })]);
    // On the line: its name, how many where more than one, its columns as words, where it is carried; no boxes.
    expect(at(0).getByText('×2')).toBeTruthy();
    expect(at(1).queryByText(/^×/)).toBeNull();
    expect(at(0).queryByLabelText('Item 1 name')).toBeNull();
    expect(at(0).queryByRole('button', { name: 'Remove item 1' })).toBeNull();
    // The carried box does its own thing.
    fireEvent.click(at(0).getByLabelText('Item 1 carried'));
    expect(at(0).queryByRole('group', { name: 'Item 1 columns' })).toBeNull();
    // Anywhere else on the line opens it.
    await userEvent.click(at(0).getByText('30 m'));
    const card = within(at(0).getByRole('group', { name: 'Item 1 columns' }));
    expect([...card.getAllByRole('textbox'), ...card.getAllByRole('spinbutton'), ...card.getAllByRole('combobox')].map((b) => b.getAttribute('aria-label')))
      .toEqual(['Item 1 name', 'Item 1 DAMAGE', 'Item 1 RANGE', 'Item 1 words', 'Item 1 location', 'Item 1 quantity', 'Item 1 AMMO', 'Item 1 WEIGHT', 'Item 1 CHARGES', 'Item 1 GRADE']);
    expect((card.getByLabelText('Item 1 quantity') as HTMLInputElement).value).toBe('2');
    expect(card.getByRole('button', { name: 'Remove item 1' })).toBeTruthy();
    // Another line's opens it and closes this one; its name again closes it.
    await userEvent.click(at(1).getByRole('button', { name: 'A stick, item 2' }));
    expect(at(0).queryByRole('group', { name: 'Item 1 columns' })).toBeNull();
    expect(at(1).getByRole('group', { name: 'Item 2 columns' })).toBeTruthy();
    await userEvent.click(at(1).getByRole('button', { name: 'A stick, item 2' }));
    expect(at(1).queryByRole('group', { name: 'Item 2 columns' })).toBeNull();
  });

  it('FILL IN only where nothing is filled in, naming the columns, opening the card at the first, its box ready; none while open', async () => {
    const items: ItemsShown = { ...ITEMS, list: [...ITEMS.list, { id: 'rope', label: 'Rope', needs: 'carried', features: [], type: 'gear', values: { weight: 5 } }] };
    show([line('Pistol'), line('Rope', { type: 'gear' }), line('', { type: 'gear' }), line('Knife', { type: 'weapons' })], { items });
    // The Pistol's item has every column but CHARGES: a blank beside others filled doesn't apply, so no FILL IN (2026-11-22).
    expect(at(0).queryByRole('button', { name: /^Fill in/ })).toBeNull();
    // The Rope's item has its WEIGHT: nothing blank.
    expect(at(1).queryByRole('button', { name: /^Fill in/ })).toBeNull();
    // A line with no name says so.
    expect(at(2).getByRole('button', { name: 'UNNAMED, item 3' })).toBeTruthy();
    // A Knife made by hand, nothing filled in.
    const fill = at(3).getByRole('button', { name: 'Fill in item 4: DAMAGE, RANGE, AMMO, WEIGHT, CHARGES, GRADE' });
    expect(fill.title).toBe('Blank: DAMAGE, RANGE, AMMO, WEIGHT, CHARGES, GRADE');
    await userEvent.click(fill);
    expect(document.activeElement).toBe(at(3).getByLabelText('Item 4 DAMAGE'));
    expect(at(3).queryByRole('button', { name: /^Fill in/ })).toBeNull();
    // A line's own value fills it.
    await userEvent.click(at(2).getByRole('button', { name: 'Fill in item 3: WEIGHT' }));
    fireEvent.change(at(2).getByLabelText('Item 3 WEIGHT'), { target: { value: '1' } });
    await userEvent.click(at(2).getByRole('button', { name: 'DONE' }));
    expect(at(2).queryByRole('button', { name: /^Fill in/ })).toBeNull();
  });

  it('FILL IN at a blank DAMAGE, read as dice: that box ready to type', async () => {
    show([line('Knife', { type: 'weapons' })], { onReadGearDice: async () => ({ ok: true, blank: true, names: [] }) });
    await userEvent.click(at(0).getByRole('button', { name: /^Fill in item 1: DAMAGE/ }));
    expect(document.activeElement).toBe(at(0).getByLabelText('Item 1 DAMAGE'));
  });

  it('✎ at the end of every line opens its card and closes it, as the line does; none read only', async () => {
    show([line('Pistol'), line('Rope', { type: 'gear' })]);
    const pencil = at(0).getByRole('button', { name: 'Edit item 1' });
    expect(pencil.textContent).toBe('✎');
    expect(at(1).getByRole('button', { name: 'Edit item 2' })).toBeTruthy();
    await userEvent.click(pencil);
    expect(pencil.getAttribute('aria-expanded')).toBe('true');
    expect(at(0).getByRole('group', { name: 'Item 1 columns' })).toBeTruthy();
    await userEvent.click(pencil);
    expect(at(0).queryByRole('group', { name: 'Item 1 columns' })).toBeNull();
    cleanup();
    show([line('Pistol')], { readOnly: true });
    expect(screen.queryByRole('button', { name: /^Edit item/ })).toBeNull();
  });

  it('a PICK ONE box as wide as its words, a number box 90 wide', async () => {
    show([line('Pistol')]);
    await userEvent.click(screen.getByRole('button', { name: named(1) }));
    expect((screen.getByLabelText('Item 1 GRADE') as HTMLSelectElement).style.width).toBe('auto');
    expect((screen.getByLabelText('Item 1 WEIGHT') as HTMLInputElement).style.width).toBe('90px');
    expect((screen.getByLabelText('Item 1 RANGE') as HTMLInputElement).style.width).toBe('100%');
  });
});

describe('FIND on GEAR (G4)', () => {
  const TYPES: ItemsShown = {
    slots: [], list: [],
    types: [
      { id: 'weapons', label: 'WEAPONS', one: 'Weapon', on_sheet: 'equipped', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }] },
      { id: 'gear', label: 'GEAR', one: 'Gear', columns: [] },
    ],
  };
  const lines = [line('Sword', { type: 'weapons', values: { damage: '1d8' } }), line('Rope', { type: 'gear' }), line('Spare Sword', { type: 'weapons', carry: 'stash', values: { damage: '1d8' } })];
  const box = () => screen.getByRole('searchbox', { name: 'Find in your gear' }) as HTMLInputElement;
  const band = (label: string) => screen.getByRole('region', { name: `${label} band` });
  const head = (label: string) => within(band(label)).getByRole('button', { name: new RegExp(`^[▸▾] ${label} · \\d+$`) });

  it('always there; as you type only what matches, counted, every band open; cleared, as left', async () => {
    show(lines, { items: TYPES });
    expect(box().placeholder).toBe('Find on your sheet: a name, a type, 2d6, AMMO…');
    expect(head('STASH').textContent).toBe('▸ STASH · 1');
    await userEvent.type(box(), 'sword');
    expect(screen.getAllByRole('button', { name: /^[▸▾] [A-Z]+ · \d+$/ }).map((b) => b.textContent)).toEqual(['▾ EQUIPPED · 1', '▾ USABLE · 0', '▾ PACK · 0', '▾ STASH · 1']);
    expect(within(band('STASH')).getByRole('button', { name: 'Spare Sword, item 3' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Rope, item 2' })).toBeNull();
    // A band with no match: its · 0 alone, no "Nothing here." under it.
    expect(within(band('PACK')).queryByText('Nothing here.')).toBeNull();
    // Heads can't open or close while it shows what it found, but stay readable (not disabled, which is drawn faint).
    expect(head('STASH').getAttribute('aria-disabled')).toBe('true');
    expect((head('STASH') as HTMLButtonElement).disabled).toBe(false);
    expect(head('STASH').title).toBe('Showing what FIND matched: clear it to open or close bands');
    await userEvent.click(head('STASH'));
    // Its own × clears it.
    await userEvent.click(screen.getByRole('button', { name: 'Clear FIND' }));
    expect(box().value).toBe('');
    expect(screen.queryByRole('button', { name: 'Clear FIND' })).toBeNull();
    // As left: the click while finding changed nothing.
    expect(head('STASH').textContent).toBe('▸ STASH · 1');
    expect(head('STASH').getAttribute('aria-disabled')).toBeNull();
    expect(within(band('USABLE')).getByText('Nothing here.')).toBeTruthy();
    // Esc clears it too.
    await userEvent.type(box(), 'rope{Escape}');
    expect(box().value).toBe('');
    expect(screen.getByRole('button', { name: 'Rope, item 2' })).toBeTruthy();
    // Cleared, nothing lit: nothing landed anywhere.
    expect(screen.getAllByRole('button', { name: /^[▸▾] [A-Z]+ · \d+$/ }).filter((b) => b.className)).toEqual([]);
  });

  it('by a value and a column; nothing found says so, with no bands; read only too', async () => {
    show(lines, { items: TYPES, readOnly: true });
    await userEvent.type(box(), 'damage 1d8');
    expect(head('EQUIPPED').textContent).toBe('▾ EQUIPPED · 1');
    expect(head('STASH').textContent).toBe('▾ STASH · 1');
    await userEvent.clear(box());
    await userEvent.type(box(), 'lantern');
    expect(screen.getByRole('status', { name: 'What FIND found' }).textContent).toBe('Nothing on this sheet matches \u201clantern\u201d.');
    expect(screen.queryByRole('region', { name: /band$/ })).toBeNull();
  });
});

describe('the slot and install counters (2026-11-22)', () => {
  const COUNTED: ItemsShown = {
    slots: [{ id: 'attuned', label: 'Attuned', count: 3 }],
    installs: [{ id: 'cyberware', label: 'Cyberware', against: 'Strain', way: 'adds' }],
    list: [{ id: 'ring', label: 'Ring', needs: 'attuned', features: [], type: 'gear' }, { id: 'jack', label: 'Jack', needs: 'cyberware', features: [], type: 'gear' }],
    types: [{ id: 'gear', label: 'GEAR', one: 'Gear', columns: [] }],
  };
  const counters = () => [...screen.queryAllByRole('group', { name: / slots$/ }), ...screen.queryAllByRole('group', { name: / installs$/ })].map((g) => g.getAttribute('aria-label'));

  it('only those something on the sheet uses: none for a sheet of rope, the slot with a ring, the install with a jack', () => {
    show([line('Rope', { type: 'gear' })], { items: COUNTED });
    expect(counters()).toEqual([]);
    cleanup();
    show([line('Rope', { type: 'gear' }), line('Ring', { type: 'gear' })], { items: COUNTED });
    expect(counters()).toEqual(['ATTUNED slots']);
    cleanup();
    show([line('Jack', { type: 'gear' })], { items: COUNTED, worked: { items: [], slots: [], installs: [{ id: 'cyberware', used: 0, value: 0, limit: 2 }] } });
    expect(counters()).toEqual(['CYBERWARE installs']);
  });
});

describe('UNIQUE on the line and in its card (G5b)', () => {
  const AT = '2026-11-20T10:00:00.000Z';
  const at = (i: number) => within(screen.getByTestId(`gear-line-${i}`));
  // ITEMS' Pistol: DAMAGE 2d6, RANGE 30 m.
  const made = line('Pistol', { values: { damage: '3d6' }, changed: { damage: { by: 'kes', at: AT } } });

  it('the line says UNIQUE, the item\'s and who changed it on hover; a Pistol as the item has it says nothing', () => {
    show([made, line('Pistol')]);
    const tag = at(0).getByRole('note', { name: 'Item 1 is unique' });
    expect(tag.textContent).toBe('UNIQUE');
    expect(tag.title).toBe("Unique: changed from its item\nDAMAGE 3d6, the item's: 2d6 · changed by kes, 2026-11-20");
    expect(at(1).queryByRole('note', { name: 'Item 2 is unique' })).toBeNull();
  });

  it('in the card, each column made its own: UNIQUE, what the item had, who changed it; THE ITEM\'S puts it back', async () => {
    const last = show([made]);
    await userEvent.click(at(0).getByRole('button', { name: 'Edit item 1' }));
    const damage = within(at(0).getByRole('group', { name: 'Item 1 DAMAGE is unique' }));
    expect(damage.getByText("the item's: 2d6 · changed by kes, 2026-11-20")).toBeTruthy();
    // RANGE is the item's: nothing said of it.
    expect(at(0).queryByRole('group', { name: 'Item 1 RANGE is unique' })).toBeNull();
    await userEvent.click(damage.getByRole('button', { name: "Item 1 DAMAGE: the item's" }));
    expect(last()[0].values).toBeUndefined();
    expect(at(0).queryByRole('note', { name: 'Item 1 is unique' })).toBeNull();
    expect(at(0).queryByRole('group', { name: 'Item 1 DAMAGE is unique' })).toBeNull();
  });

  it('"unique" in FIND lists them; no count at the top (the user: FIND is enough)', async () => {
    show([made, line('Rope'), line('Pistol', { values: { range: '50 m' } })]);
    expect(screen.queryByRole('button', { name: /UNIQUE$/ })).toBeNull();
    await userEvent.type(screen.getByRole('searchbox', { name: 'Find in your gear' }), 'unique');
    expect(screen.getByRole('button', { name: 'Pistol, item 1' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pistol, item 3' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Rope, item 2' })).toBeNull();
  });
});

describe('PLAYERS CHANGE GEAR off, for a player (G6b)', () => {
  const at = (i: number) => within(screen.getByTestId(`gear-line-${i}`));
  const read = async () => ({ ok: true as const, blank: true as const, names: [] });

  it('the card shows every column without changing it, said once; no eˣ, THE ITEM\'S or FILL IN; name, how many and REMOVE still theirs', async () => {
    const made = line('Pistol', { values: { damage: '3d6' } });
    show([made, line('Knife', { type: 'weapons' })], { columnsLocked: true, onReadGearDice: read });
    // Nothing filled in on the Knife, but nothing to fill either.
    expect(at(1).queryByRole('button', { name: /^Fill in/ })).toBeNull();
    await userEvent.click(at(0).getByRole('button', { name: 'Edit item 1' }));
    const card = within(at(0).getByRole('group', { name: 'Item 1 columns' }));
    expect(card.getByRole('note', { name: 'Item 1 columns' }).textContent).toBe('ONLY THE GM CHANGES THESE AT THIS TABLE');
    expect((card.getByLabelText('Item 1 DAMAGE') as HTMLInputElement).readOnly).toBe(true);
    expect(card.queryByRole('button', { name: 'Help writing Item 1 DAMAGE' })).toBeNull();
    expect((card.getByLabelText('Item 1 RANGE') as HTMLInputElement).readOnly).toBe(true);
    expect((card.getByLabelText('Item 1 GRADE') as HTMLSelectElement).disabled).toBe(true);
    // Still UNIQUE, with what the item had; nothing to put it back with.
    expect(card.getByRole('group', { name: 'Item 1 DAMAGE is unique' })).toBeTruthy();
    expect(card.queryByRole('button', { name: "Item 1 DAMAGE: the item's" })).toBeNull();
    expect((card.getByLabelText('Item 1 name') as HTMLInputElement).readOnly).toBe(false);
    expect((card.getByLabelText('Item 1 quantity') as HTMLInputElement).readOnly).toBe(false);
    expect(card.getByRole('button', { name: 'Remove item 1' })).toBeTruthy();
  });

  it('on: none of that; a type with no columns says nothing either', async () => {
    show([line('Pistol')], { onReadGearDice: read });
    await userEvent.click(at(0).getByRole('button', { name: 'Edit item 1' }));
    expect(at(0).queryByRole('note', { name: 'Item 1 columns' })).toBeNull();
    expect(at(0).getByRole('button', { name: 'Help writing Item 1 DAMAGE' })).toBeTruthy();
    cleanup();
    const bare: ItemsShown = { slots: [], list: [], types: [{ id: 'gear', label: 'GEAR', one: 'Gear', columns: [] }] };
    show([line('Rope', { type: 'gear' })], { items: bare, columnsLocked: true });
    await userEvent.click(at(0).getByRole('button', { name: 'Edit item 1' }));
    expect(at(0).queryByRole('note', { name: 'Item 1 columns' })).toBeNull();
  });
});

describe('a DAMAGE as rows under ✎ (8b2c)', () => {
  const TYPED: ItemsShown = {
    ...ITEMS,
    types: [{ ...ITEMS.types![0], columns: ITEMS.types![0].columns.map((c) => (c.id === 'damage' ? { ...c, usual: 'COLD' } : c)) }, ITEMS.types![1]],
    damage_types: [{ id: 'fire', name: 'Fire', icon: 'flame' }, { id: 'cold', name: 'Cold', icon: 'snow' }, { id: 'slashing', name: 'Slashing', icon: 'blade' }],
  };
  const reads: string[] = [];
  const onRead = async (text: string): Promise<GearDiceRead> => { reads.push(text); return { ok: true, low: 3, high: 16, used: [], names: [] }; };
  const open = (i: number) => userEvent.click(table('WEAPONS').getByRole('button', { name: named(i) }));
  const parts = (i: number) => within(table('WEAPONS').getByRole('group', { name: `Item ${i} DAMAGE parts` }));
  const damageOf = (last: () => Record<string, unknown>[], i: number) => (last()[i] as { values?: { damage?: string } }).values?.damage;

  it('the item\'s faint in the first part until typed over; a TYPE picked and dice typed, kept as the text ROLL reads', async () => {
    const last = show([line('Pistol')], { items: TYPED, onReadGearDice: onRead });
    await open(1);
    const box = parts(1).getByRole('textbox', { name: 'Item 1 DAMAGE' }) as HTMLInputElement;
    expect([box.value, box.placeholder]).toEqual(['', '2d6']);
    // Its words read the item's, as ROLL would.
    await waitFor(() => expect(reads).toContain('2d6'));
    fireEvent.change(parts(1).getByRole('combobox', { name: 'Item 1 DAMAGE type' }), { target: { value: 'fire' } });
    fireEvent.change(box, { target: { value: '1d8' } });
    expect(damageOf(last, 0)).toBe('1d8 FIRE DMG');
  });

  /** The type picker's chosen words. */
  const chosen = (el: HTMLElement) => (el as HTMLSelectElement).selectedOptions[0].textContent;

  it('a line using its item\'s typed dice: the item\'s type shown, faint and said to be the item\'s; dice typed keep it (found 2026-11-25)', async () => {
    // Before, it said NO TYPE (or the column's MOST LINES ARE) though the item's dice were SLASHING, and dice typed lost it.
    const items: ItemsShown = { ...TYPED, list: [...TYPED.list, { id: 'saber', label: 'Saber', needs: 'carried', features: [], type: 'weapons', values: { damage: '1d8 SLASHING DMG' } }] };
    const last = show([line('Saber')], { items, onReadGearDice: onRead });
    await open(1);
    const picker = parts(1).getByRole('combobox', { name: 'Item 1 DAMAGE type' }) as HTMLSelectElement;
    expect(picker.value).toBe('slashing');
    expect(chosen(picker)).toBe('SLASHING');
    // Said beside the picker, which a card's narrow one would cut short.
    expect(parts(1).getByRole('note', { name: "Item 1 DAMAGE type is the item's" }).textContent).toBe("THE ITEM'S");
    expect(picker.style.color).toBe('color-mix(in srgb, var(--green) 55%, transparent)');
    expect(picker.title).toBe("The item's, until this line has its own");
    fireEvent.change(parts(1).getByRole('textbox', { name: 'Item 1 DAMAGE' }), { target: { value: '1d6' } });
    expect(damageOf(last, 0)).toBe('1d6 SLASHING DMG');
    // Its own now: said plainly.
    const own = parts(1).getByRole('combobox', { name: 'Item 1 DAMAGE type' }) as HTMLSelectElement;
    expect(chosen(own)).toBe('SLASHING');
    expect(parts(1).queryByRole('note', { name: "Item 1 DAMAGE type is the item's" })).toBeNull();
    expect(own.style.color).toBe('var(--green)');
    expect(own.title).toBe('');
  });

  it('a type picked on the item\'s faint dice keeps them, so it is saved and still there at DONE (found 2026-12-18, a player\'s unique item)', async () => {
    const last = show([line('Pistol', { name: 'Old Faithful', item: 'pistol' })], { items: TYPED, onReadGearDice: onRead });
    await open(1);
    fireEvent.change(parts(1).getByRole('combobox', { name: 'Item 1 DAMAGE type' }), { target: { value: 'fire' } });
    expect(damageOf(last, 0)).toBe('2d6 FIRE DMG');
    await userEvent.click(screen.getByRole('button', { name: 'DONE' }));
    await open(1);
    expect(chosen(parts(1).getByRole('combobox', { name: 'Item 1 DAMAGE type' }))).toBe('FIRE');
  });

  it('an item\'s dice with no type: NO TYPE, the item\'s, not MOST LINES ARE; several parts: THE ITEM\'S', async () => {
    const last = show([line('Pistol')], { items: TYPED, onReadGearDice: onRead });
    await open(1);
    const picker = parts(1).getByRole('combobox', { name: 'Item 1 DAMAGE type' }) as HTMLSelectElement;
    expect(picker.value).toBe('');
    expect(chosen(picker)).toBe('NO TYPE');
    expect(parts(1).getByRole('note', { name: "Item 1 DAMAGE type is the item's" })).toBeTruthy();
    fireEvent.change(parts(1).getByRole('textbox', { name: 'Item 1 DAMAGE' }), { target: { value: '1d8' } });
    expect(damageOf(last, 0)).toBe('1d8');
    cleanup();
    const items: ItemsShown = { ...TYPED, list: [...TYPED.list, { id: 'tongue', label: 'Flame Tongue', needs: 'carried', features: [], type: 'weapons', values: { damage: '1d8 SLASHING + 2d6 FIRE DMG' } }] };
    const last2 = show([line('Flame Tongue')], { items, onReadGearDice: onRead });
    await open(1);
    const several = parts(1).getByRole('combobox', { name: 'Item 1 DAMAGE type' }) as HTMLSelectElement;
    expect([several.value, chosen(several)]).toEqual(['', "THE ITEM'S"]);
    expect(parts(1).queryByRole('note', { name: "Item 1 DAMAGE type is the item's" })).toBeNull();
    // THE ITEM'S again: nothing written. A type picked: every one of the item's dice that type, the line's own, said plainly.
    fireEvent.change(several, { target: { value: '' } });
    expect(chosen(parts(1).getByRole('combobox', { name: 'Item 1 DAMAGE type' }))).toBe("THE ITEM'S");
    fireEvent.change(several, { target: { value: 'fire' } });
    expect(damageOf(last2, 0)).toBe('1d8 + 2d6 FIRE DMG');
    expect(chosen(parts(1).getByRole('combobox', { name: 'Item 1 DAMAGE type' }))).toBe('FIRE');
    // Its own now: NO TYPE is NO TYPE again.
    expect(parts(1).getByRole('combobox', { name: 'Item 1 DAMAGE type' }).querySelector('option[value=""]')!.textContent).toBe('NO TYPE');
  });

  it('+ PART, its own eˣ, ×; IN ALL under several, read on this character', async () => {
    const last = show([line('Torch', { type: 'weapons', values: { damage: '2d6 FIRE DMG' } })], { items: TYPED, onReadGearDice: onRead });
    await open(1);
    await userEvent.click(parts(1).getByRole('button', { name: 'Add a part to Item 1 DAMAGE' }));
    // A new part takes the column's MOST LINES ARE.
    expect((parts(1).getByRole('combobox', { name: 'Item 1 DAMAGE part 2 type' }) as HTMLSelectElement).value).toBe('cold');
    fireEvent.change(parts(1).getByRole('textbox', { name: 'Item 1 DAMAGE part 2' }), { target: { value: '1d4' } });
    expect(damageOf(last, 0)).toBe('2d6 FIRE + 1d4 COLD DMG');
    expect(parts(1).getByRole('button', { name: 'Help writing Item 1 DAMAGE part 2' })).toBeTruthy();
    // Its words under the row of its box and TYPE, not beside the TYPE (8b2c: they wrapped there).
    const picker = parts(1).getByRole('combobox', { name: 'Item 1 DAMAGE part 2 type' });
    const words = parts(1).getByRole('status', { name: 'Item 1 DAMAGE part 2 on this character' });
    const boxRow = picker.parentElement!.parentElement!;
    expect(boxRow.contains(parts(1).getByRole('textbox', { name: 'Item 1 DAMAGE part 2' }))).toBe(true);
    expect(boxRow.contains(words)).toBe(false);
    expect(boxRow.parentElement!.contains(words)).toBe(true);
    expect((await parts(1).findByRole('status', { name: 'Item 1 DAMAGE in all' })).textContent).toBe('IN ALL: 3 to 16');
    expect(reads).toContain('2d6 FIRE + 1d4 COLD DMG');
    await userEvent.click(parts(1).getByRole('button', { name: 'Remove Item 1 DAMAGE' }));
    expect(damageOf(last, 0)).toBe('1d4 COLD DMG');
    // One part: no IN ALL, even once a reading could have come.
    await act(async () => { await new Promise((r) => setTimeout(r, 450)); });
    expect(parts(1).queryByRole('status', { name: 'Item 1 DAMAGE in all' })).toBeNull();
    // The sheet's size: its pickers small, as a gear card's boxes.
    expect((parts(1).getByRole('combobox', { name: 'Item 1 DAMAGE type' }) as HTMLSelectElement).style.fontSize).toBe('0.6rem');
  });

  it('a line made by hand starts as MOST LINES ARE; a word that is no type, one box; a DICE, one box', async () => {
    show([line('Wand', { type: 'weapons', values: { damage: '2d6 sonic' } })], { items: TYPED, onReadGearDice: onRead });
    await open(1);
    expect(table('WEAPONS').queryByRole('group', { name: 'Item 1 DAMAGE parts' })).toBeNull();
    expect((table('WEAPONS').getByRole('textbox', { name: 'Item 1 DAMAGE' }) as HTMLInputElement).value).toBe('2d6 sonic');
    cleanup();
    show([], { items: TYPED, onReadGearDice: onRead });
    await userEvent.click(within(screen.getByRole('group', { name: 'Add by hand' })).getByRole('button', { name: 'Add a Weapon by hand' }));
    expect((parts(1).getByRole('combobox', { name: 'Item 1 DAMAGE type' }) as HTMLSelectElement).value).toBe('cold');
  });

  it('a DICE column stays one box; a whole that won\'t read says no IN ALL', async () => {
    const withHeals: ItemsShown = { ...TYPED, types: [{ ...TYPED.types![0], columns: [...TYPED.types![0].columns, { id: 'heals', label: 'HEALS', kind: 'dice' }] }, TYPED.types![1]] };
    const refuses = async (text: string): Promise<GearDiceRead> => (text.includes('+') ? { ok: false, error: 'Nope', names: [] } : { ok: true, low: 1, high: 6, used: [], names: [] });
    show([line('Torch', { type: 'weapons', values: { damage: '1d6 FIRE + 1d4 COLD DMG', heals: '1d4' } })], { items: withHeals, onReadGearDice: refuses });
    await open(1);
    expect(table('WEAPONS').queryByRole('group', { name: 'Item 1 HEALS parts' })).toBeNull();
    expect((table('WEAPONS').getByRole('textbox', { name: 'Item 1 HEALS' }) as HTMLInputElement).value).toBe('1d4');
    expect(parts(1).getByRole('textbox', { name: 'Item 1 DAMAGE part 2' })).toBeTruthy();
    await act(async () => { await new Promise((r) => setTimeout(r, 450)); });
    expect(parts(1).queryByRole('status', { name: 'Item 1 DAMAGE in all' })).toBeNull();
  });

  it('columns locked: shown, never changed; a game without damage types, the one box as before', async () => {
    show([line('Torch', { type: 'weapons', values: { damage: '2d6 FIRE DMG' } })], { items: TYPED, onReadGearDice: onRead, columnsLocked: true });
    await open(1);
    expect((parts(1).getByRole('combobox', { name: 'Item 1 DAMAGE type' }) as HTMLSelectElement).disabled).toBe(true);
    expect(parts(1).queryByRole('button', { name: 'Add a part to Item 1 DAMAGE' })).toBeNull();
    cleanup();
    show([line('Torch', { type: 'weapons', values: { damage: '2d6 FIRE DMG' } })], { onReadGearDice: onRead });
    await open(1);
    expect(table('WEAPONS').queryByRole('group', { name: 'Item 1 DAMAGE parts' })).toBeNull();
    expect((table('WEAPONS').getByRole('textbox', { name: 'Item 1 DAMAGE' }) as HTMLInputElement).value).toBe('2d6 FIRE DMG');
  });
});

describe('each type a table (8e2a; mockup gear-table, answered 2026-11-25)', () => {
  /** The browser saying the GEAR tab is `width` wide. */
  const drawnAt = (width: number) => {
    class Seen { constructor(private fn: (e: { contentRect: { width: number } }[]) => void) {} observe() { this.fn([{ contentRect: { width } }]); } disconnect() {} }
    vi.stubGlobal('ResizeObserver', Seen);
  };
  afterEach(() => vi.unstubAllGlobals());
  const at = (i: number) => within(screen.getByTestId(`gear-line-${i}`));
  const heads = (name: string) => within(screen.getByRole('region', { name: `${name} gear` })).getAllByText((_, el) => !!el && el.tagName === 'SPAN' && (el as HTMLElement).style.alignSelf === 'end').map((h) => h.textContent);

  it('wide: heads once, the name\'s first; a cell each, a dim dash where a line has none; no words beside a cell', () => {
    drawnAt(900);
    show([line('Pistol'), line('Rope', { type: 'weapons', values: { range: '50 ft.' } })], { items: ITEMS });
    expect(heads('WEAPONS')).toEqual(['WEAPON', 'RANGE', 'WEIGHT', 'GRADE']);
    expect(heads('WEAPONS')).toHaveLength(4);
    // The Pistol's RANGE its own cell, its head saying what it is: no RANGE word on the line.
    const pistol = at(0);
    expect(pistol.getByRole('note', { name: 'Item 1 RANGE: 30 m' }).textContent).toBe('30 m');
    // The Rope has no GRADE: a dash in its cell.
    expect(at(1).getAllByText('—').length).toBeGreaterThan(0);
  });

  it('narrow: what fits in the row, the rest folded under it, named, each on a line of its own', () => {
    drawnAt(480);
    show([line('Pistol')], { items: ITEMS });
    expect(heads('WEAPONS')).toEqual(['WEAPON']);
    const range = at(0).getByRole('note', { name: 'Item 1 RANGE: 30 m' });
    expect(range.textContent).toBe('RANGE30 m');
    expect((range.parentElement as HTMLElement).style.flexDirection).toBe('column');
  });

  it('the name\'s cell: how many, where carried and ✎ under it; ✎ and a click on the row open the card under it', async () => {
    drawnAt(900);
    show([line('Pistol', { qty: 2 })], { items: ITEMS });
    expect(at(0).getByText('×2')).toBeTruthy();
    expect(at(0).getByRole('combobox', { name: 'Item 1 carried' })).toBeTruthy();
    await userEvent.click(at(0).getByRole('button', { name: 'Edit item 1' }));
    const card = at(0).getByRole('group', { name: 'Item 1 columns' });
    expect(card.style.gridColumn).toBe('1 / -1');
    await userEvent.click(at(0).getByRole('button', { name: 'Edit item 1' }));
    expect(at(0).queryByRole('group', { name: 'Item 1 columns' })).toBeNull();
    await userEvent.click(at(0).getByRole('note', { name: 'Item 1 RANGE: 30 m' }));
    expect(at(0).getByRole('group', { name: 'Item 1 columns' })).toBeTruthy();
  });

  it('the STASH, its types mixed: each line as before, its type said and each column named', async () => {
    drawnAt(900);
    show([line('Pistol', { carry: 'stash' })], { items: ITEMS });
    await userEvent.click(screen.getByRole('button', { name: /STASH · 1/ }));
    const stashed = at(0);
    expect(stashed.getByText('WEAPONS')).toBeTruthy();
    expect(stashed.getByRole('note', { name: 'Item 1 RANGE: 30 m' }).textContent).toBe('RANGE30 m');
    // What is on ACTIONS isn't said here either.
    expect(stashed.queryByRole('note', { name: /DAMAGE|AMMO/ })).toBeNull();
  });
});

describe('the card under its row (8e2b; mockup gear-table, answer 7 A)', () => {
  const drawnAt = (width: number) => {
    class Seen { constructor(private fn: (e: { contentRect: { width: number } }[]) => void) {} observe() { this.fn([{ contentRect: { width } }]); } disconnect() {} }
    vi.stubGlobal('ResizeObserver', Seen);
  };
  afterEach(() => vi.unstubAllGlobals());
  const at = (i: number) => within(screen.getByTestId(`gear-line-${i}`));
  const TWO: ItemsShown = {
    ...ITEMS,
    types: [{ ...ITEMS.types![0], columns: [{ id: 'one', label: 'One handed', kind: 'damage' }, { id: 'two', label: 'Two handed', kind: 'damage' }, ...ITEMS.types![0].columns.filter((c) => c.id !== 'damage')] }, ITEMS.types![1]],
    list: [{ id: 'striker', label: 'Bone Striker', needs: 'carried', features: [], type: 'weapons', values: { one: '1d8', two: '1d10', range: '5 ft.' } }, ...ITEMS.list],
  };
  const open = async () => { await userEvent.click(at(0).getByRole('button', { name: 'Edit item 1' })); return at(0).getByRole('group', { name: 'Item 1 columns' }); };

  it('narrow: one column as before, two or more DAMAGE boxes together under DAMAGE where the first is', async () => {
    drawnAt(480);
    show([line('Bone Striker')], { items: TWO });
    const card = await open();
    expect(card.style.gridTemplateColumns).toBe('90px minmax(0, 1fr)');
    const damage = within(card).getByRole('group', { name: 'Item 1 damage' });
    expect(within(damage).getByText('DAMAGE')).toBeTruthy();
    expect(within(damage).getByLabelText('Item 1 One handed')).toBeTruthy();
    expect(within(damage).getByLabelText('Item 1 Two handed')).toBeTruthy();
    // In its place: before RANGE, after HOW MANY.
    const order = [...card.querySelectorAll('input')].map((el) => el.getAttribute('aria-label'));
    expect(order.indexOf('Item 1 One handed')).toBeGreaterThan(order.indexOf('Item 1 quantity'));
    expect(order.indexOf('Item 1 One handed')).toBeLessThan(order.indexOf('Item 1 RANGE'));
    expect(within(card).getByRole('button', { name: 'DONE' })).toBeTruthy();
  });

  it('one DAMAGE: a box like any other, no group', async () => {
    drawnAt(480);
    show([line('Pistol')], { items: ITEMS });
    const card = await open();
    expect(within(card).queryByRole('group', { name: 'Item 1 damage' })).toBeNull();
    expect(within(card).getByLabelText('Item 1 DAMAGE')).toBeTruthy();
  });

  it('wide: two columns, NAME, the rest and LOCATION on the left, the DAMAGE boxes on the right; DONE and REMOVE across both', async () => {
    drawnAt(900);
    show([line('Bone Striker')], { items: TWO });
    const card = await open();
    expect(card.style.gridTemplateColumns).toBe('minmax(0, 1fr) minmax(0, 1fr)');
    const [left, right, foot] = [...card.children] as HTMLElement[];
    expect(within(left).getByLabelText('Item 1 name')).toBeTruthy();
    expect(within(left).getByLabelText('Item 1 RANGE')).toBeTruthy();
    expect(within(left).getByLabelText('Item 1 location')).toBeTruthy();
    expect(within(left).queryByLabelText('Item 1 One handed')).toBeNull();
    expect(right.getAttribute('aria-label')).toBe('Item 1 damage');
    expect(within(right).getByLabelText('Item 1 One handed')).toBeTruthy();
    expect(within(right).getByLabelText('Item 1 Two handed')).toBeTruthy();
    expect(foot.style.gridColumn).toBe('1 / -1');
    expect(within(foot).getByRole('button', { name: 'DONE' })).toBeTruthy();
    expect(within(foot).getByRole('button', { name: 'Remove item 1' })).toBeTruthy();
    // One DAMAGE: still on the right, under DAMAGE.
    cleanup();
    drawnAt(900);
    show([line('Pistol')], { items: ITEMS });
    const one = await open();
    expect(within(within(one).getByRole('group', { name: 'Item 1 damage' })).getByLabelText('Item 1 DAMAGE')).toBeTruthy();
  });

  it('wide with no DAMAGE: one column; the STASH\'s card one column whatever the width', async () => {
    drawnAt(900);
    show([line('Rope', { type: 'gear' })], { items: ITEMS });
    const card = await open();
    expect(card.style.gridTemplateColumns).toBe('90px minmax(0, 1fr)');
    cleanup();
    drawnAt(900);
    show([line('Bone Striker', { carry: 'stash' })], { items: TWO });
    await userEvent.click(screen.getByRole('button', { name: /STASH · 1/ }));
    const stashed = await open();
    expect(stashed.style.gridTemplateColumns).toBe('90px minmax(0, 1fr)');
    expect(within(stashed).getByRole('group', { name: 'Item 1 damage' })).toBeTruthy();
  });
});

describe('− and + on a line (9d6d3c; approved mockup material-components, answers 8A and 9A)', () => {
  const qty = (last: () => Record<string, unknown>[], i: number) => last()[i].qty;

  it('one more, one fewer, the number between them; the line\'s card not opened by either', () => {
    const last = show([line('Pistol'), line('Rations', { qty: 3, type: 'gear' })]);
    const rations = within(screen.getByRole('group', { name: 'How many Rations' }));
    expect(rations.getByText('3')).toBeTruthy();
    fireEvent.click(rations.getByRole('button', { name: 'One more Rations' }));
    expect(qty(last, 1)).toBe(4);
    fireEvent.click(within(screen.getByRole('group', { name: 'How many Rations' })).getByRole('button', { name: 'One fewer Rations' }));
    expect(qty(last, 1)).toBe(3);
    expect(screen.queryByRole('button', { name: 'Edit item 2', expanded: true })).toBeNull();
  });

  it('− on the last one asks on the line: KEEP leaves it, REMOVE takes it off', () => {
    const last = show([line('Pistol'), line('Rations', { type: 'gear' })]);
    fireEvent.click(screen.getByRole('button', { name: 'One fewer Rations' }));
    const ask = within(screen.getByRole('group', { name: 'Take off the last Rations?' }));
    expect(ask.getByText(/TAKE OFF THE LAST\?/)).toBeTruthy();
    fireEvent.click(ask.getByRole('button', { name: 'KEEP' }));
    expect(screen.queryByRole('group', { name: 'Take off the last Rations?' })).toBeNull();
    expect(screen.getByRole('button', { name: 'One fewer Rations' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'One fewer Rations' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Take off the last Rations?' })).getByRole('button', { name: 'REMOVE' }));
    expect(last().map((l) => l.name)).toEqual(['Pistol']);
  });

  it('none to a reader, none on a spell, none on an item installed', () => {
    show([line('Pistol')], { readOnly: true });
    expect(screen.queryByRole('group', { name: 'How many Pistol' })).toBeNull();
    cleanup();
    const SPELLS = { ...ITEMS, list: [...ITEMS.list, { id: 'spark', label: 'Spark', needs: 'worn', features: [], type: 'spells', values: {} }],
      types: [...ITEMS.types!, { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [] }] } as unknown as ItemsShown;
    show([line('Pistol'), line('Spark', { type: 'spells' })], { items: SPELLS, worked: { items: [{ id: 'spark', needs: 'worn', spell: true, ready: true }], slots: [] } });
    expect(screen.getByRole('group', { name: 'How many Pistol' })).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'How many Spark' })).toBeNull();
    cleanup();
    show([line('Pistol')], { worked: { items: [{ id: 'pistol', needs: 'carried', installed: true }], slots: [] } });
    expect(screen.queryByRole('group', { name: 'How many Pistol' })).toBeNull();
  });
});
