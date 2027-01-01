import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within, act, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ShopWindow } from '../ShopWindow';
import { RefillPools } from '../RefillLuck';
import { loadUploaded, clearUploaded } from '../../sheets/uploadedCatalogues';
import { registerCustomTemplate, clearCustomTemplates, type CustomRender } from '../../sheets/customTemplates';

/**
 * Spells in SHOP.EXE and REFILL POOLS (9d3e; approved mockup docs/mockups/spells-in-shops.html, all A): why one can't be bought in its
 * button's place, FOR ME, one to a cart, what shops don't buy back; and every casting pool full again from the GAME tab.
 */

const sheetData: { data: Record<string, unknown> } = { data: {} };
vi.mock('../../hooks/usePlayerSheet', () => ({
  usePlayerSheet: () => ({ sheet: { system: 'sys_bbbbbbbbbbbbbbbb', data: sheetData.data }, handleFieldChange: vi.fn(), handleFieldsChange: vi.fn(), encumbranceEnforced: false, overdraftAllowed: true }),
}));
const INK = 'sys_bbbbbbbbbbbbbbbb';
const game = (over: Partial<CustomRender> = {}) => ({
  id: INK, name: 'Inkwell', words: {}, parts: {}, derived: [], sheet: { sections: [] },
  items: { slots: [], list: [{ id: 'chalk', label: 'Chalk', needs: 'worn', features: [] }], types: [
    { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', sold_at: ['general_store'], columns: [{ id: 'level', label: 'LEVEL', kind: 'number' },
      { id: 'classes', label: 'CLASSES', kind: 'classes', classes: [{ id: 'mage', label: 'Mage' }, { id: 'priest', label: 'Priest' }] }, { id: 'ritual', label: 'RITUAL', kind: 'mark' }, { id: 'materials', label: 'MATERIALS', kind: 'items' }] },
    { id: 'gear', label: 'GEAR', one: 'Gear', sold_at: ['general_store'], columns: [] },
  ] }, ...over,
}) as unknown as CustomRender;
const TRADE = {
  ok: true,
  buy: { glow: { classes: ['MAGE'], no: 'IN YOUR BOOK' }, 'frost dart': { classes: ['MAGE'] }, 'mend flesh': { classes: ['PRIEST'], no: 'PRIEST ONLY' }, starfall: { classes: ['MAGE'], warn: 'NO SLOT THAT HIGH YET' }, 'old tongue': { classes: [] } },
  sell: { glow: 'LEARNED FROM MAGE, NOT FOR SALE' },
};
let asked = 0;
let trade: unknown;
const listeners: Record<string, ((d: unknown) => void)[]> = {};
const socket = {
  on: (e: string, fn: (d: unknown) => void) => { (listeners[e] ||= []).push(fn); }, off: vi.fn(),
  emit: (e: string, _d?: unknown, ack?: (a: unknown) => void) => { if (e === 'shopTrade') { asked += 1; ack?.(trade); } },
};
const push = (e: string, d: unknown) => act(() => (listeners[e] || []).forEach((f) => f(d)));
const shop = () => <ShopWindow name="Ink" locationId={7} buildingType="general_store" system={INK} buybackPct={45} socket={socket} userName="JADE" onClose={vi.fn()} />;
const row = (name: string) => within(screen.getByRole('cell', { name }).closest('tr')!);
const names = () => screen.getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[0].textContent);

beforeEach(() => {
  asked = 0; trade = TRADE; Object.keys(listeners).forEach((k) => delete listeners[k]);
  sheetData.data = { inventory: JSON.stringify([{ name: 'Glow', qty: 1, type: 'spells' }, { name: 'Rope', qty: 1, type: 'gear' }]) };
  clearCustomTemplates(); clearUploaded(); registerCustomTemplate(game());
  loadUploaded({
    'type:spells': ([['glow', 'Glow', 0, ['mage']], ['dart', 'Frost Dart', 1, ['mage', 'priest']], ['mend', 'Mend Flesh', 1, ['priest']], ['star', 'Starfall', 5, ['mage']], ['tongue', 'Old Tongue', 1, undefined]] as [string, string, number, string[] | undefined][])
      .map(([id, name, level, classes]) => ({ id, name, price: 50, fields: { level, ...(classes ? { classes } : {}), ...(id === 'dart' ? { ritual: true, materials: [{ item: 'chalk', count: 2 }] } : {}) } })),
    'type:gear': [{ id: 'rope', name: 'Rope', price: 10, fields: {} }],
  } as never);
});
afterEach(() => { cleanup(); clearCustomTemplates(); clearUploaded(); });

describe('a shelf of spells', () => {
  it('whose each is, a cantrip by name; why not in its button\'s place; one too high warned of and sold', async () => {
    render(shop());
    await userEvent.click(screen.getByRole('tab', { name: /^SPELLS/ }));
    expect(screen.getByText('GOES INTO YOUR SPELLBOOK, NOT PREPARED')).toBeTruthy();
    expect(row('Glow').getByText('CANTRIP')).toBeTruthy();
    expect(row('Glow').getByText('IN YOUR BOOK')).toBeTruthy();
    expect(row('Mend Flesh').getByText('PRIEST ONLY')).toBeTruthy();
    expect(row('Mend Flesh').queryByRole('button')).toBeNull();
    expect(row('Old Tongue').getByText('ANYONE')).toBeTruthy();
    // Its columns in words, never an id or [object Object].
    for (const words of ['MAGE, PRIEST', 'YES', 'Chalk ×2']) expect(row('Frost Dart').getByText(words)).toBeTruthy();
    expect(row('Starfall').getByText('NO SLOT THAT HIGH YET')).toBeTruthy();
    expect(row('Starfall').getByRole('button', { name: 'Add Starfall to the cart' })).toBeTruthy();
    const add = row('Frost Dart').getByRole('button', { name: 'Add Frost Dart to the cart' });
    await userEvent.click(add);
    expect(add.textContent).toBe('IN CART');
    expect((add as HTMLButtonElement).disabled).toBe(true);
  });

  it('FOR ME leaves only what they may buy; not on a shelf of anything else', async () => {
    render(shop());
    await userEvent.click(screen.getByRole('tab', { name: /^SPELLS/ }));
    expect(names()).toHaveLength(5);
    await userEvent.click(screen.getByRole('switch', { name: 'Only spells for me' }));
    expect(names()).toEqual(['Frost Dart', 'Starfall', 'Old Tongue']);
    await userEvent.click(screen.getByRole('tab', { name: /^GEAR/ }));
    expect(screen.queryByRole('switch', { name: 'Only spells for me' })).toBeNull();
    expect(names()).toEqual(['Rope']);
  });

  it('found by QUICK FIND, the same is said', async () => {
    render(shop());
    await userEvent.type(screen.getByRole('textbox', { name: 'Find in this shop' }), 'mend');
    expect(within(screen.getByRole('table', { name: 'Found in this shop' })).getByText('PRIEST ONLY')).toBeTruthy();
  });

  it('SELL: what shops don\'t buy back says why, with no button; the rest as before', async () => {
    render(shop());
    await userEvent.click(screen.getByRole('tab', { name: 'SELL' }));
    expect(row('Glow').getByText('LEARNED FROM MAGE, NOT FOR SALE')).toBeTruthy();
    expect(row('Glow').queryByRole('button')).toBeNull();
    expect(row('Rope').getByRole('button', { name: 'Add Rope to the cart' })).toBeTruthy();
  });

  it('asked again when the sheet changes; unanswered, nothing is held back here, and the checkout\'s refusal is said', async () => {
    const view = render(shop());
    expect(asked).toBe(1);
    sheetData.data = { inventory: '[]' };
    view.rerender(shop());
    expect(asked).toBe(2);
    cleanup();
    trade = { ok: false };
    render(shop());
    await userEvent.click(screen.getByRole('tab', { name: /^SPELLS/ }));
    expect(row('Mend Flesh').getByRole('button')).toBeTruthy();
    expect(screen.queryByRole('switch', { name: 'Only spells for me' })).toBeNull();
    push('shopCheckout', { ok: false, reason: 'not_for_them', message: 'Glow is in your book already.' });
    expect(screen.getByText('Glow is in your book already. Nothing was bought or sold.')).toBeTruthy();
  });
});

describe('REFILL POOLS', () => {
  it('only in a game with casting pools; says how many were filled', async () => {
    const emit = vi.fn((_e: string, ack: (a: unknown) => void) => ack({ ok: true, refilled: 2 }));
    const { container } = render(<RefillPools system={INK} socketOf={() => ({ emit }) as never} />);
    expect(container.textContent).toBe('');
    cleanup();
    registerCustomTemplate(game({ casting: true } as never));
    render(<RefillPools system={INK} socketOf={() => ({ emit }) as never} />);
    await userEvent.click(screen.getByRole('button', { name: 'REFILL POOLS' }));
    expect(emit).toHaveBeenCalledWith('refillPools', expect.any(Function));
    expect(screen.getByRole('status').textContent).toBe('2 CHARACTERS BACK TO FULL');
  });
});
