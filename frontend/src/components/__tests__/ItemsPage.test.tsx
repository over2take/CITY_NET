import React, { useState } from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, within, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ItemsPage } from '../ItemsPage';
import type { Definition, systemsApi } from '../../sheets/systemsApi';
import { LIMITS } from '../../sheets/items';
import { HINTS, TOPICS } from '../../sheets/builderHelp';
import { BUILDER_PAGES } from '../../sheets/builderSession';
import { forgetBuilderPlaces } from '../../hooks/useBuilderPlace';

/**
 * The builder's ITEMS page (7e2b; approved mockup docs/mockups/items.html, 2026-11-10): SLOTS, each with its name and how
 * many each character has, and ITEMS, each opening to its name, words, what its features need, and its features, the
 * CHOICES form without a level, a list or an increase.
 */

afterEach(() => { cleanup(); forgetBuilderPlaces(); });

const WORN = {
  format: 1, name: 'Worn', core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'con', label: 'Con' }] }],
  choices: [{ id: 'feats', one: 'Feat', many: 'Feats', options: [] }],
  items: {
    slots: [{ id: 'attuned', label: 'ATTUNED', count: 3 }],
    list: [{ id: 'ring', label: 'Ring', needs: 'attuned', features: [{ id: 'hardy', label: 'Hardy', modifiers: [{ target: 'con', amount: '2', cap: 20 }] }] }],
  },
} as unknown as Definition;

type ItemsTab = 'TYPES' | 'SLOTS & INSTALLS' | 'ENCUMBRANCE' | 'ITEMS';
const open = (start: Definition = WORN, tab: ItemsTab = 'TYPES') => {
  const edits: Definition[] = [];
  const Harness = () => {
    const [def, setDef] = useState(start);
    return <ItemsPage definition={def} edit={(next) => { edits.push(next); setDef(next); }} />;
  };
  render(<Harness />);
  if (tab !== 'TYPES') fireEvent.click(screen.getByRole('tab', { name: tab }));
  return () => edits[edits.length - 1] as unknown as { items?: { slots?: object[]; list?: object[] } };
};
const slot = (id: string) => within(screen.getByTestId(`slot-${id}`));
const ring = () => within(screen.getByRole('region', { name: 'Ring item' }));
/** An item's line in the list (8aL2), by the start of its name. */
const listed = (name: string) => within(screen.getByRole('region', { name: 'Items' })).getByRole('button', { name: new RegExp(`^${name}`) });
const TWO_ITEMS = { ...WORN, items: { ...(WORN as unknown as { items: object }).items, list: [{ id: 'ring', label: 'Ring', needs: 'attuned' }, { id: 'boots', label: 'Boots' }] } } as unknown as Definition;

describe('SLOTS', () => {
  it('each with its name and how many each character has; + SLOT; × removes it', async () => {
    const last = open(WORN, 'SLOTS & INSTALLS');
    expect((slot('attuned').getByLabelText('ATTUNED slot name') as HTMLInputElement).value).toBe('ATTUNED');
    expect((slot('attuned').getByLabelText('ATTUNED each character has') as HTMLInputElement).value).toBe('3');
    expect(screen.getByText('SLOTS · 1 OF 10')).toBeTruthy();
    fireEvent.change(slot('attuned').getByLabelText('ATTUNED each character has'), { target: { value: '2' } });
    expect(last().items!.slots).toEqual([{ id: 'attuned', label: 'ATTUNED', count: 2 }]);
    // A formula (9d2b), read on each sheet; emptied, it is kept empty for the server to say so.
    fireEvent.change(slot('attuned').getByLabelText('ATTUNED each character has'), { target: { value: '@con + 1' } });
    expect(last().items!.slots).toEqual([{ id: 'attuned', label: 'ATTUNED', count: '@con + 1' }]);
    expect(slot('attuned').getByRole('button', { name: 'Help writing ATTUNED each character has' })).toBeTruthy();
    fireEvent.change(slot('attuned').getByLabelText('ATTUNED each character has'), { target: { value: '' } });
    expect(last().items!.slots).toEqual([{ id: 'attuned', label: 'ATTUNED', count: '' }]);
    fireEvent.change(slot('attuned').getByLabelText('ATTUNED each character has'), { target: { value: '2' } });
    fireEvent.change(slot('attuned').getByLabelText('ATTUNED slot name'), { target: { value: 'BOUND' } });
    expect(last().items!.slots).toEqual([{ id: 'attuned', label: 'BOUND', count: 2 }]);
    await userEvent.click(screen.getByRole('button', { name: '+ SLOT' }));
    expect(last().items!.slots).toEqual([{ id: 'attuned', label: 'BOUND', count: 2 }, { id: 'new_slot', label: 'NEW SLOT', count: 1 }]);
    await userEvent.click(screen.getByRole('button', { name: 'Remove the BOUND slot' }));
    expect(last().items!.slots).toEqual([{ id: 'new_slot', label: 'NEW SLOT', count: 1 }]);
    // The ring needed it: back to worn.
    expect(last().items!.list![0]).not.toHaveProperty('needs');
  });

  it('the page is four tabs in the order a system is set up (8aL1, ENCUMBRANCE 8a5c), each with a line saying what it is for', async () => {
    open();
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['TYPES', 'SLOTS & INSTALLS', 'ENCUMBRANCE', 'ITEMS']);
    expect(screen.getByRole('tab', { name: 'TYPES' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText(/^What kinds of thing your game has/)).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Slots' })).toBeNull();
    await userEvent.click(screen.getByRole('tab', { name: 'SLOTS & INSTALLS' }));
    expect(screen.getByText(/^For the few games that need them/)).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Slots' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Installs' })).toBeTruthy();
    await userEvent.click(screen.getByRole('tab', { name: 'ENCUMBRANCE' }));
    expect(screen.getByText(/^What each character carries against what they can/)).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Encumbrance' })).toBeTruthy();
    await userEvent.click(screen.getByRole('tab', { name: 'ITEMS' }));
    expect(screen.getByText(/^The things a character carries, wears or installs/)).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Item types' })).toBeNull();
  });

  it('the tab and the open item are where they were left, while the builder is open; another system starts on TYPES', async () => {
    open(TWO_ITEMS, 'ITEMS');
    await userEvent.click(listed('Boots'));
    cleanup();
    open(TWO_ITEMS);
    expect(screen.getByRole('tab', { name: 'ITEMS' }).getAttribute('aria-selected')).toBe('true');
    expect(listed('Boots').getAttribute('aria-current')).toBe('true');
    expect(screen.getByRole('region', { name: 'Boots item' })).toBeTruthy();
    cleanup();
    render(<ItemsPage definition={WORN} edit={() => {}} place="items:another" />);
    expect(screen.getByRole('tab', { name: 'TYPES' }).getAttribute('aria-selected')).toBe('true');
    // The open type too.
    cleanup();
    const TWO = { ...WORN, items: { types: [{ id: 'gear', label: 'GEAR', columns: [] }, { id: 'relics', label: 'RELICS', columns: [] }] } } as unknown as Definition;
    render(<ItemsPage definition={TWO} edit={() => {}} place="items:two" />);
    await userEvent.click(within(screen.getByRole('group', { name: 'The item types' })).getByRole('button', { name: 'RELICS' }));
    cleanup();
    render(<ItemsPage definition={TWO} edit={() => {}} place="items:two" />);
    expect(screen.getByRole('region', { name: 'RELICS type' })).toBeTruthy();
  });

  it('none: says what one is for', () => {
    open({ ...WORN, items: { list: [] } } as unknown as Definition, 'SLOTS & INSTALLS');
    expect(screen.getByText(/None: every item counts carried or worn/)).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'Slots' })).queryByRole('table')).toBeNull();
  });
});

describe('ITEMS (beside their list since 8aL2)', () => {
  it('a list grouped by type beside the open item, the first open to start; each line saying what it needs', async () => {
    open(TWO_ITEMS, 'ITEMS');
    const gear = within(screen.getByRole('group', { name: 'GEAR items' }));
    expect(gear.getByText('GEAR · 2')).toBeTruthy();
    expect(listed('Ring').getAttribute('aria-current')).toBe('true');
    expect(listed('Ring').textContent).toBe('RingATTUNED');
    expect(listed('Ring').title).toBe('WORN AND ATTUNED');
    // WORN says nothing in the list.
    expect(listed('Boots').textContent).toBe('Boots');
    expect(screen.getByRole('region', { name: 'Ring item' })).toBeTruthy();
    await userEvent.click(listed('Boots'));
    expect(listed('Boots').getAttribute('aria-current')).toBe('true');
    expect(screen.queryByRole('region', { name: 'Ring item' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Boots item' })).toBeTruthy();
  });

  it('the open item: NAME, TYPE and its columns first, then what it needs, its cost and words; each written', async () => {
    const last = open(WORN, 'ITEMS');
    const labels = [...screen.getByRole('region', { name: 'Ring item' }).querySelectorAll('label')].map((l) => l.textContent);
    expect(labels.slice(0, 6)).toEqual(['NAME', 'TYPE', 'WEIGHT', 'PRICE', 'ITS FEATURES NEED', 'WORDS']);
    fireEvent.change(ring().getByLabelText('NAME'), { target: { value: 'Ring of Constitution' } });
    expect(last().items!.list![0]).toMatchObject({ label: 'Ring of Constitution' });
    expect(listed('Ring of Constitution')).toBeTruthy();
    const card = within(screen.getByRole('region', { name: 'Ring of Constitution item' }));
    fireEvent.change(card.getByLabelText('WORDS'), { target: { value: 'A plain band.' } });
    expect(last().items!.list![0]).toMatchObject({ description: 'A plain band.' });
    expect([...(card.getByLabelText('ITS FEATURES NEED') as HTMLSelectElement).options].map((o) => o.textContent)).toEqual(['CARRIED', 'WORN', 'WORN AND ATTUNED']);
    await userEvent.selectOptions(card.getByLabelText('ITS FEATURES NEED'), 'worn');
    expect(last().items!.list![0]).not.toHaveProperty('needs');
    await userEvent.selectOptions(card.getByLabelText('ITS FEATURES NEED'), 'carried');
    expect(last().items!.list![0]).toMatchObject({ needs: 'carried' });
    expect(listed('Ring of Constitution').textContent).toContain('CARRIED');
  });

  it('a line says a slot or install by its name, not its id', () => {
    open({ ...WORN, items: { slots: [{ id: 'bond', label: 'Bonded', count: 1 }], installs: [{ id: 'cyber', label: 'Cyberware', against: 'con', limit: '1' }],
      list: [{ id: 'ring', label: 'Ring', needs: 'bond' }, { id: 'jack', label: 'Jack', needs: 'cyber', cost: 1 }] } } as unknown as Definition, 'ITEMS');
    expect(listed('Ring').textContent).toBe('RingBONDED');
    expect(listed('Jack').textContent).toBe('JackCYBERWARE');
  });

  it('its features: the CHOICES form without a level, a list or an increase', async () => {
    open(WORN, 'ITEMS');
    await userEvent.click(ring().getByRole('button', { name: /HARDY/ }));
    const form = within(ring().getByRole('group', { name: 'Feature Hardy' }));
    expect(form.getByRole('group', { name: 'Modifiers' })).toBeTruthy();
    // RESISTANCES (8b3b): while the item counts.
    await userEvent.click(within(form.getByRole('group', { name: 'Resistances' })).getByRole('button', { name: '+ RESISTANCE' }));
    expect(form.getByText('while the item counts: worn, attuned or installed')).toBeTruthy();
    expect(form.getByRole('combobox', { name: 'Resistance 1: type' })).toBeTruthy();
    expect(form.queryByText('INCREASE')).toBeNull();
    expect(form.queryByText('OPENS A LIST')).toBeNull();
    expect(form.queryByText('AT LEVEL')).toBeNull();
    expect(form.getByText('USES')).toBeTruthy();
    // An item's own limit, not a class's.
    expect(ring().getByText('FEATURES · 1 OF 20')).toBeTruthy();
  });

  it('+ beside a type makes one of it, opened with its name selected to type over; + FEATURE; DELETE ITEM asks first', async () => {
    const last = open(WORN, 'ITEMS');
    await userEvent.click(screen.getByRole('button', { name: 'Add a Gear' }));
    // No types of its own: GEAR, unsaid.
    expect(last().items!.list![1]).toEqual({ id: 'new_item', label: 'NEW GEAR' });
    const fresh = within(screen.getByRole('region', { name: 'NEW GEAR item' }));
    const name = fresh.getByLabelText('NAME') as HTMLInputElement;
    expect(document.activeElement).toBe(name);
    expect([name.selectionStart, name.selectionEnd]).toEqual([0, 'NEW GEAR'.length]);
    expect(listed('NEW GEAR').getAttribute('aria-current')).toBe('true');
    await userEvent.click(fresh.getByRole('button', { name: '+ FEATURE' }));
    expect(last().items!.list![1]).toEqual({ id: 'new_item', label: 'NEW GEAR', features: [{ id: 'new_feature', label: 'NEW FEATURE' }] });
    await userEvent.click(fresh.getByRole('button', { name: 'DELETE ITEM' }));
    expect(fresh.getByText(/Delete NEW GEAR\? Its features go with it\./)).toBeTruthy();
    await userEvent.click(fresh.getByRole('button', { name: 'KEEP' }));
    await userEvent.click(fresh.getByRole('button', { name: 'DELETE ITEM' }));
    await userEvent.click(fresh.getByRole('button', { name: 'DELETE' }));
    expect(last().items!.list).toHaveLength(1);
    // Gone, the first opens again.
    expect(screen.getByRole('region', { name: 'Ring item' })).toBeTruthy();
  });

  it('+ beside a type of its own says the type; opening another item leaves nothing selected', async () => {
    const TYPED = { ...WORN, items: { types: [{ id: 'gear', label: 'GEAR', columns: [] }, { id: 'arms', label: 'ARMS', one: 'Arm', columns: [] }], list: [{ id: 'ring', label: 'Ring' }] } } as unknown as Definition;
    const last = open(TYPED, 'ITEMS');
    await userEvent.click(screen.getByRole('button', { name: 'Add a Arm' }));
    // IN SHOPS from the start (8a7a3b1): the GM gives it a price as it is made.
    expect(last().items!.list![1]).toEqual({ id: 'new_item', label: 'NEW ARM', type: 'arms', in_shops: true });
    expect(within(screen.getByRole('group', { name: 'ARMS items' })).getByText('ARMS · 1')).toBeTruthy();
    await userEvent.click(listed('Ring'));
    expect(document.activeElement).not.toBe(ring().getByLabelText('NAME'));
    // Back to the new one: it is no longer new, so nothing is selected.
    await userEvent.click(listed('NEW ARM'));
    expect(document.activeElement).not.toBe(within(screen.getByRole('region', { name: 'NEW ARM item' })).getByLabelText('NAME'));
  });

  it('FIND filters as it is typed into, anywhere in a name; a type with none left folds away; the count said', async () => {
    const MANY = { ...WORN, items: { types: [{ id: 'gear', label: 'GEAR', columns: [] }, { id: 'arms', label: 'ARMS', one: 'Arm', columns: [] }],
      list: [{ id: 'rope', label: 'Rope' }, { id: 'pistol', label: 'Pistol', type: 'arms' }, { id: 'rounds', label: 'Pistol Rounds' }] } } as unknown as Definition;
    open(MANY, 'ITEMS');
    const find = screen.getByRole('searchbox', { name: 'Find an item' });
    await userEvent.type(find, 'pis');
    const items = within(screen.getByRole('region', { name: 'Items' }));
    // Each by its name (unpriced, each says NOT SOLD beside it since 8a7a3b1).
    expect(items.getAllByRole('button').filter((b) => !b.textContent!.startsWith('+')).map((b) => b.firstElementChild?.textContent)).toEqual(['Pistol Rounds', 'Pistol']);
    expect(items.getByRole('status').textContent).toBe('2 OF 3');
    await userEvent.clear(find);
    await userEvent.type(find, 'rounds');
    expect(screen.queryByRole('group', { name: 'ARMS items' })).toBeNull();
    expect(items.getByRole('group', { name: 'GEAR items' })).toBeTruthy();
    await userEvent.clear(find);
    expect(items.queryByRole('status')).toBeNull();
    expect(screen.getByRole('group', { name: 'ARMS items' })).toBeTruthy();
  });

  it('one needing a slot that is gone keeps saying so, to be set again', async () => {
    open({ ...WORN, items: { list: [{ id: 'ring', label: 'Ring', needs: 'bound' }] } } as unknown as Definition, 'ITEMS');
    expect(listed('Ring').textContent).toContain('BOUND');
    const needs = ring().getByLabelText('ITS FEATURES NEED') as HTMLSelectElement;
    expect(needs.value).toBe('bound');
    expect([...needs.options].map((o) => o.textContent)).toEqual(['WORN AND BOUND', 'CARRIED', 'WORN']);
  });

  it('a nameless one says so', async () => {
    open({ ...WORN, items: { list: [{ id: 'x', label: '' }] } } as unknown as Definition, 'ITEMS');
    expect(listed('NEEDS A NAME')).toBeTruthy();
  });

  it('none: says what one is, and the + to make one', () => {
    open({ ...WORN, items: { slots: WORN.items } } as unknown as Definition, 'ITEMS');
    expect(screen.getByText(/^None yet\. \+ beside a type makes one/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add a Gear' })).toBeTruthy();
  });

  it('at the most, no + makes another', () => {
    open({ ...WORN, items: { list: Array.from({ length: LIMITS.items }, (_, i) => ({ id: `i${i}`, label: `I${i}` })) } } as unknown as Definition, 'ITEMS');
    expect((screen.getByRole('button', { name: 'Add a Gear' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('on the rail, in HELP and the "?"s', () => {
  it('ITEMS comes after CHOICES, with a HELP topic and a hint for each name', () => {
    const ids = BUILDER_PAGES.map((p) => p.id);
    expect(ids.indexOf('items')).toBe(ids.indexOf('choices') + 1);
    expect(TOPICS.find((t) => t.id === 'items')?.title).toBe('ITEMS');
    for (const k of ['items.slots', 'items.count', 'items.items', 'items.name', 'items.words', 'items.needs'] as const) expect(HINTS[k], k).toBeTruthy();
  });
});

describe('INSTALLS (7e4b)', () => {
  const WIRED = {
    ...(WORN as unknown as object),
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'con', label: 'Con' }, { id: 'strain', label: 'Strain' }] }],
    items: { ...(WORN as unknown as { items: object }).items, installs: [{ id: 'cyberware', label: 'CYBERWARE', against: 'strain', limit: '@con' }] },
  } as unknown as Definition;
  type Wired = { items?: { installs?: object[]; list?: { id: string; needs?: string; cost?: number }[] } };
  const cyber = () => within(screen.getByTestId('install-cyberware'));

  it('each with its name, what it costs against, which way and its limit; + INSTALL; × removes it', async () => {
    const last = open(WIRED, 'SLOTS & INSTALLS') as unknown as () => Wired;
    expect(screen.getByText('INSTALLS · 1 OF 10')).toBeTruthy();
    expect((cyber().getByLabelText('NAME') as HTMLInputElement).value).toBe('CYBERWARE');
    const against = cyber().getByLabelText('COSTS AGAINST') as HTMLSelectElement;
    expect(against.value).toBe('strain');
    // The token's maximum is never offered: its bonuses live on the token.
    expect([...against.options].map((o) => o.value)).not.toContain('hp_max');
    fireEvent.change(against, { target: { value: 'con' } });
    expect(last().items!.installs).toEqual([{ id: 'cyberware', label: 'CYBERWARE', against: 'con', limit: '@con' }]);
    expect(cyber().getByText('NEVER PAST')).toBeTruthy();
    await userEvent.click(cyber().getByRole('button', { name: 'TAKES FROM IT' }));
    expect(last().items!.installs![0]).toMatchObject({ way: 'takes' });
    expect(cyber().getByText('NEVER BELOW')).toBeTruthy();
    expect(cyber().getByRole('button', { name: 'TAKES FROM IT' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.change(cyber().getByLabelText('CYBERWARE limit'), { target: { value: '0' } });
    expect(last().items!.installs![0]).toMatchObject({ limit: '0' });
    fireEvent.change(cyber().getByLabelText('NAME'), { target: { value: 'BIOWARE' } });
    expect(last().items!.installs![0]).toMatchObject({ label: 'BIOWARE' });
    await userEvent.click(screen.getByRole('button', { name: '+ INSTALL' }));
    expect(screen.getByText('INSTALLS · 2 OF 10')).toBeTruthy();
    expect((within(screen.getByTestId('install-new_install')).getByLabelText('COSTS AGAINST') as HTMLSelectElement).value).toBe('');
    await userEvent.click(screen.getByRole('button', { name: 'Remove the BIOWARE install' }));
    expect(last().items!.installs!.map((s) => (s as { id: string }).id)).toEqual(['new_install']);
  });

  it('an item INSTALLED AS one gets a COST, naming what it counts on; worn again, none', async () => {
    const last = open(WIRED, 'ITEMS') as unknown as () => Wired;
    expect(ring().queryByLabelText('COST')).toBeNull();
    fireEvent.change(ring().getByLabelText('ITS FEATURES NEED'), { target: { value: 'cyberware' } });
    expect(last().items!.list![0]).toMatchObject({ needs: 'cyberware', cost: 1 });
    expect(ring().getByText('STRAIN · FRACTIONS ARE FINE: 0.25')).toBeTruthy();
    fireEvent.change(ring().getByLabelText('COST'), { target: { value: '0.25' } });
    expect(last().items!.list![0].cost).toBe(0.25);
    // Emptied, it keeps what it had until a number is typed.
    fireEvent.change(ring().getByLabelText('COST'), { target: { value: '' } });
    expect(last().items!.list![0].cost).toBe(0.25);
    fireEvent.change(ring().getByLabelText('ITS FEATURES NEED'), { target: { value: 'worn' } });
    expect(last().items!.list![0]).not.toHaveProperty('cost');
    expect(ring().queryByLabelText('COST')).toBeNull();
  });

  it('none: said what one is; every hint written', () => {
    open(WORN, 'SLOTS & INSTALLS');
    expect(screen.getByText(/^None: no item can need installing/)).toBeTruthy();
    for (const k of ['items.installs', 'items.against', 'items.way', 'items.limit', 'items.cost']) expect(HINTS[k], k).toBeTruthy();
  });
});

describe('ITEM TYPES (8a2)', () => {
  type Typed = { items?: { types?: { id: string; label: string; one?: string; columns: Record<string, unknown>[] }[]; list?: Record<string, unknown>[] } };
  const section = () => within(screen.getByRole('region', { name: 'Item types' }));
  const type = (name: string) => within(screen.getByRole('region', { name: `${name} type` }));
  const tab = (name: string) => within(section().getByRole('group', { name: 'The item types' })).getByRole('button', { name });
  const preset = (name: string) => within(section().getByRole('group', { name: 'Add an item type' })).getByRole('button', { name });

  it('GEAR to start, said so; a preset beside it, opened; its name, ONE and columns', async () => {
    const last = open() as unknown as () => Typed;
    expect(section().getByText('ITEM TYPES · 1 OF 10')).toBeTruthy();
    expect(section().getByText(/^Every system starts with GEAR/)).toBeTruthy();
    expect(tab('GEAR').getAttribute('aria-pressed')).toBe('true');
    expect((type('GEAR').getByLabelText('WEIGHT column name') as HTMLInputElement).value).toBe('WEIGHT');
    await userEvent.click(preset('WEAPON'));
    expect(last().items!.types!.map((t) => t.id)).toEqual(['gear', 'weapons']);
    expect(tab('WEAPONS').getAttribute('aria-pressed')).toBe('true');
    expect(section().queryByText(/^Every system starts with GEAR/)).toBeNull();
    fireEvent.change(type('WEAPONS').getByLabelText('NAME'), { target: { value: 'ARMS' } });
    fireEvent.change(type('ARMS').getByLabelText('ONE'), { target: { value: 'Arm' } });
    expect(last().items!.types![1]).toMatchObject({ id: 'weapons', label: 'ARMS', one: 'Arm' });
    expect(type('ARMS').getAllByTestId(/^column-/).map((r) => (within(r).getAllByRole('textbox')[0] as HTMLInputElement).value)).toEqual(['HIT', 'DAMAGE', 'RANGE', 'AMMO', 'WEIGHT', 'PRICE']);
    // GEAR again, by its tab.
    await userEvent.click(tab('GEAR'));
    expect(type('GEAR').getByLabelText('PRICE kind')).toBeTruthy();
  });

  it('each column: its name, its kind (what it is said under), what its kind has, ×; + COLUMN', async () => {
    const last = open() as unknown as () => Typed;
    const gear = () => type('GEAR');
    fireEvent.change(gear().getByLabelText('WEIGHT unit'), { target: { value: 'KG' } });
    expect(last().items!.types![0].columns[0]).toEqual({ id: 'weight', label: 'WEIGHT', kind: 'number', unit: 'KG' });
    await userEvent.click(gear().getByRole('button', { name: '+ COLUMN' }));
    expect(last().items!.types![0].columns[2]).toEqual({ id: 'new_column', label: 'NEW COLUMN', kind: 'number' });
    expect(gear().getByRole('status').textContent).toMatch(/^NUMBER: a value/);
    fireEvent.change(gear().getByLabelText('NEW COLUMN column name'), { target: { value: 'GRADE' } });
    fireEvent.change(gear().getByLabelText('GRADE kind'), { target: { value: 'pick' } });
    expect(gear().getByRole('status').textContent).toMatch(/^PICK ONE: one of the words you list/);
    const words = gear().getByLabelText('GRADE words') as HTMLInputElement;
    expect(words.getAttribute('aria-invalid')).toBe('true');
    // Typed with commas, what is typed stays while typing.
    await userEvent.click(words);
    await userEvent.type(words, 'LIGHT, ');
    expect(words.value).toBe('LIGHT, ');
    await userEvent.type(words, 'HEAVY');
    expect(last().items!.types![0].columns[2]).toEqual({ id: 'new_column', label: 'GRADE', kind: 'pick', options: ['LIGHT', 'HEAVY'] });
    fireEvent.change(gear().getByLabelText('GRADE kind'), { target: { value: 'count' } });
    fireEvent.change(gear().getByLabelText('GRADE button'), { target: { value: 'FIRE' } });
    fireEvent.change(gear().getByLabelText('GRADE refilled by'), { target: { value: 'long_rest' } });
    expect(last().items!.types![0].columns[2]).toEqual({ id: 'new_column', label: 'GRADE', kind: 'count', button: 'FIRE', refill: 'long_rest' });
    expect([...(gear().getByLabelText('GRADE refilled by') as HTMLSelectElement).options].map((o) => o.textContent)).toEqual(['NO REST', 'SHORT REST', 'LONG REST', 'END OF SCENE', 'END OF SESSION']);
    fireEvent.change(gear().getByLabelText('GRADE: reload from an item'), { target: { value: 'ring' } });
    expect(last().items!.types![0].columns[2]).toMatchObject({ reload: ['ring'] });
    // Every item is one it reloads from: no more to add.
    expect((gear().getByLabelText('GRADE: reload from an item') as HTMLSelectElement).disabled).toBe(true);
    await userEvent.click(gear().getByRole('button', { name: 'GRADE no longer reloads from Ring' }));
    expect(last().items!.types![0].columns[2]).not.toHaveProperty('reload');
    // What a kind is, said for the column changed, wherever it is; + COLUMN says NUMBER again.
    fireEvent.change(gear().getByLabelText('WEIGHT kind'), { target: { value: 'dice' } });
    expect(gear().getByRole('status').textContent).toMatch(/^DICE: any other roll/);
    await userEvent.click(gear().getByRole('button', { name: '+ COLUMN' }));
    expect(gear().getByRole('status').textContent).toMatch(/^NUMBER: a value/);
    await userEvent.click(gear().getByRole('button', { name: 'Remove the GRADE column' }));
    expect(last().items!.types![0].columns.map((c) => c.id)).toEqual(['weight', 'price', 'new_column_2']);
  });

  it('DELETE TYPE asks, saying what its items become; never the last', async () => {
    const last = open({ ...WORN, items: { ...(WORN as unknown as { items: object }).items, types: [
      { id: 'gear', label: 'GEAR', columns: [] }, { id: 'relics', label: 'RELICS', columns: [{ id: 'age', label: 'AGE', kind: 'number' }] }] } } as unknown as Definition) as unknown as () => Typed;
    expect(type('GEAR').getByText('No columns: its items have only a name and how many.')).toBeTruthy();
    await userEvent.click(tab('RELICS'));
    await userEvent.click(type('RELICS').getByRole('button', { name: 'DELETE TYPE' }));
    expect(type('RELICS').getByText('Delete RELICS? No item is one.')).toBeTruthy();
    await userEvent.click(type('RELICS').getByRole('button', { name: 'KEEP' }));
    await userEvent.click(tab('GEAR'));
    await userEvent.click(type('GEAR').getByRole('button', { name: 'DELETE TYPE' }));
    expect(type('GEAR').getByText('Delete GEAR? Its item becomes RELICS, with nothing filled in.')).toBeTruthy();
    await userEvent.click(type('GEAR').getByRole('button', { name: 'DELETE' }));
    expect(last().items!.types!.map((t) => t.id)).toEqual(['relics']);
    expect(type('RELICS').queryByRole('button', { name: 'DELETE TYPE' })).toBeNull();
  });

  it('at the most, no preset and no BLANK', async () => {
    open();
    for (let i = 1; i < 10; i += 1) await userEvent.click(preset('+ BLANK'));
    expect(section().getByText('ITEM TYPES · 10 OF 10')).toBeTruthy();
    expect((preset('+ BLANK') as HTMLButtonElement).disabled).toBe(true);
    expect((preset('SPELL') as HTMLButtonElement).disabled).toBe(true);
  });

  it('an item: its TYPE, said on its line, and a field for each column by its kind', async () => {
    const last = open() as unknown as () => Typed;
    await userEvent.click(preset('WEAPON'));
    await userEvent.click(preset('ARMOR'));
    await userEvent.click(screen.getByRole('tab', { name: 'ITEMS' }));
    expect(within(screen.getByRole('group', { name: 'GEAR items' })).getByRole('button', { name: /^Ring/ })).toBeTruthy();
    const typeBox = () => ring().getByLabelText('TYPE', { selector: '#item-ring-type' }) as HTMLSelectElement;
    expect([...typeBox().options].map((o) => o.textContent)).toEqual(['GEAR', 'WEAPONS', 'ARMOR']);
    fireEvent.change(ring().getByLabelText('WEIGHT'), { target: { value: '0.5' } });
    fireEvent.change(ring().getByLabelText('PRICE'), { target: { value: '15' } });
    expect(last().items!.list![0]).toMatchObject({ values: { weight: 0.5, price: 15 } });
    fireEvent.change(typeBox(), { target: { value: 'weapons' } });
    expect(last().items!.list![0]).toMatchObject({ type: 'weapons', values: { weight: 0.5, price: 15 } });
    // Made a WEAPON, it moves to that list.
    expect(within(screen.getByRole('group', { name: 'WEAPONS items' })).getByRole('button', { name: /^Ring/ })).toBeTruthy();
    fireEvent.change(ring().getByLabelText('DAMAGE'), { target: { value: '1d8 + @con' } });
    fireEvent.change(ring().getByLabelText('RANGE'), { target: { value: 'melee' } });
    fireEvent.change(ring().getByLabelText('AMMO'), { target: { value: '6.7' } });
    expect(ring().getByText('IT HOLDS · FIRE SPENDS ONE')).toBeTruthy();
    expect(last().items!.list![0].values).toEqual({ weight: 0.5, price: 15, damage: '1d8 + @con', range: 'melee', ammo: 6 });
    fireEvent.change(ring().getByLabelText('AMMO'), { target: { value: '5000' } });
    expect((last().items!.list![0].values as { ammo: number }).ammo).toBe(1000);
    fireEvent.change(ring().getByLabelText('RANGE'), { target: { value: '' } });
    fireEvent.change(ring().getByLabelText('WEIGHT'), { target: { value: '' } });
    expect(last().items!.list![0].values).toEqual({ price: 15, damage: '1d8 + @con', ammo: 1000 });
    fireEvent.change(typeBox(), { target: { value: 'armor' } });
    const grade = ring().getByLabelText('TYPE', { selector: '#item-ring-value-type' }) as HTMLSelectElement;
    expect([...grade.options].map((o) => o.textContent)).toEqual(['— (it has none)', 'LIGHT', 'MEDIUM', 'HEAVY']);
    fireEvent.change(grade, { target: { value: 'HEAVY' } });
    expect(last().items!.list![0]).toMatchObject({ type: 'armor', values: { price: 15, type: 'HEAVY' } });
  });

  it('the DEFAULT first, said so; MAKE DEFAULT moves one to the top, an item saying nothing kept as it was', async () => {
    const last = open() as unknown as () => Typed;
    expect(tab('GEAR').textContent).toContain('DEFAULT');
    expect(type('GEAR').getByText(/^THE DEFAULT: a line that is no item lands here/)).toBeTruthy();
    expect(type('GEAR').queryByRole('button', { name: 'MAKE DEFAULT' })).toBeNull();
    await userEvent.click(preset('WEAPON'));
    expect(tab('WEAPONS').textContent).not.toContain('DEFAULT');
    await userEvent.click(type('WEAPONS').getByRole('button', { name: 'MAKE DEFAULT' }));
    expect(last().items!.types!.map((t) => t.id)).toEqual(['weapons', 'gear']);
    // The ring said nothing, so it was GEAR: it is said to be, still GEAR.
    expect(last().items!.list![0]).toMatchObject({ id: 'ring', type: 'gear' });
    expect(tab('WEAPONS').textContent).toContain('DEFAULT');
    // How many of each, beside each.
    expect(tab('GEAR').textContent).toMatch(/1$/);
    expect(tab('WEAPONS').textContent).toMatch(/0$/);
  });

  it('ON THE SHEET: the open type\'s table as a player sees it, its first item the line', async () => {
    open({ ...WORN, items: { types: [{ id: 'arms', label: 'ARMS', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'weight', label: 'WEIGHT', kind: 'number', unit: 'LB' }] }],
      list: [{ id: 'axe', label: 'Axe', type: 'arms', values: { damage: '1d8' } }] } } as unknown as Definition);
    const sheet = within(screen.getByRole('group', { name: 'ARMS on the sheet' }));
    expect(sheet.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['NAME', 'QTY', 'DAMAGE', 'WEIGHT (LB)', 'WHERE']);
    expect(sheet.getAllByRole('cell').map((c) => c.textContent)).toEqual(['Axe', '1', '1d8', '—', 'STOWED']);
    await userEvent.click(preset('+ BLANK'));
    expect(within(screen.getByRole('group', { name: 'NEW TYPE on the sheet' })).getAllByRole('cell')[0].textContent).toBe('A line by hand');
  });

  it('every hint written', () => {
    for (const k of ['items.types', 'items.typeName', 'items.one', 'items.column', 'items.kind', 'items.and', 'items.type', 'items.onSheet']) expect(HINTS[k], k).toBeTruthy();
  });
});

describe('ENCUMBRANCE (8a5c)', () => {
  type Counted = { items?: { encumbrance?: Record<string, unknown>; installs?: Record<string, unknown>[] } };
  const TYPED = {
    ...(WORN as unknown as object),
    items: {
      types: [
        { id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'weight', label: 'WEIGHT', kind: 'number', unit: 'LB' }] },
        { id: 'armor', label: 'ARMOR', one: 'Armor', columns: [{ id: 'defense', label: 'DEFENSE', kind: 'number' }, { id: 'weight', label: 'WEIGHT', kind: 'number', unit: 'LB' }] },
        { id: 'spells', label: 'SPELLS', one: 'Spell', columns: [{ id: 'range', label: 'RANGE', kind: 'text' }] },
      ],
      installs: [{ id: 'cyberware', label: 'CYBERWARE', against: 'con', limit: '10' }],
    },
  } as unknown as Definition;
  const COUNTING = { ...TYPED, items: { ...(TYPED as unknown as { items: object }).items,
    encumbrance: { column: 'weight', unit: 'LB', capacity: '@con * 10', bands: [{ word: 'LIGHT', upto: 50 }, { word: 'ENCUMBERED', upto: 100 }], past: 'OVERLOADED' } } } as unknown as Definition;
  const panel = () => within(screen.getByRole('region', { name: 'Encumbrance' }));
  const counted = (last: () => unknown) => (last() as Counted).items!.encumbrance;

  it('not counted, said so; COUNT ENCUMBRANCE starts on WEIGHT in LB, ten times the first stat, LIGHT, ENCUMBERED, OVERLOADED', async () => {
    const last = open(TYPED, 'ENCUMBRANCE');
    expect(panel().getByText(/^Not counted: nothing is weighed/)).toBeTruthy();
    await userEvent.click(panel().getByRole('button', { name: 'COUNT ENCUMBRANCE' }));
    expect(counted(last)).toEqual({ column: 'weight', unit: 'LB', capacity: '@con * 10', bands: [{ word: 'LIGHT', upto: 50 }, { word: 'ENCUMBERED', upto: 100 }], past: 'OVERLOADED' });
    expect(panel().getByText('WEAPONS, ARMOR count WEIGHT, one of each times how many; SPELLS weighs nothing.')).toBeTruthy();
    expect((panel().getByLabelText('Can carry') as HTMLInputElement).value).toBe('@con * 10');
  });

  it('nothing to count: no COUNT, said why', () => {
    const words = { ...TYPED, items: { types: [{ id: 'notes', label: 'NOTES', columns: [{ id: 'text', label: 'TEXT', kind: 'text' }] }] } } as unknown as Definition;
    open(words, 'ENCUMBRANCE');
    expect((panel().getByRole('button', { name: 'COUNT ENCUMBRANCE' }) as HTMLButtonElement).disabled).toBe(true);
    expect(panel().getByText('Give a type a NUMBER column first, like WEIGHT, on TYPES.')).toBeTruthy();
  });

  it('COUNTED BY each NUMBER column once, IN its unit; CAN CARRY typed; a column gone, said', async () => {
    const last = open(COUNTING, 'ENCUMBRANCE');
    const by = within(panel().getByRole('group', { name: 'Counted by' }));
    expect(by.getAllByRole('button').map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([['WEIGHT', 'true'], ['DEFENSE', 'false']]);
    await userEvent.click(by.getByRole('button', { name: 'DEFENSE' }));
    expect(counted(last)).toMatchObject({ column: 'defense', unit: 'LB' });
    expect(panel().getByText('ARMOR counts DEFENSE, one of each times how many; WEAPONS, SPELLS weigh nothing.')).toBeTruthy();
    fireEvent.change(panel().getByLabelText('IN'), { target: { value: 'PTS' } });
    expect(counted(last)).toMatchObject({ unit: 'PTS' });
    fireEvent.change(panel().getByLabelText('IN'), { target: { value: '' } });
    expect(counted(last)).not.toHaveProperty('unit');
    fireEvent.change(panel().getByLabelText('Can carry'), { target: { value: '@con * 15' } });
    expect(counted(last)).toMatchObject({ capacity: '@con * 15' });
    cleanup();
    open({ ...COUNTING, items: { ...(COUNTING as unknown as { items: object }).items, encumbrance: { column: 'bulk' } } } as unknown as Definition, 'ENCUMBRANCE');
    expect(panel().getByRole('alert').textContent).toBe('No type has a NUMBER column called bulk any more: pick what it counts.');
    // Picking a column brings its unit.
    cleanup();
    const pick = open({ ...COUNTING, items: { ...(COUNTING as unknown as { items: object }).items, encumbrance: { column: 'defense', unit: 'PTS' } } } as unknown as Definition, 'ENCUMBRANCE');
    await userEvent.click(panel().getByRole('button', { name: 'WEIGHT' }));
    expect(counted(pick)).toEqual({ column: 'weight', unit: 'LB' });
  });

  it('BANDS: each word and share the GM\'s, + BAND, ×, the word past them; a share out of order said; none, the number alone', async () => {
    const last = open(COUNTING, 'ENCUMBRANCE');
    expect(panel().getByText('BANDS · 2 OF 5')).toBeTruthy();
    fireEvent.change(panel().getByLabelText('Band 1 word'), { target: { value: 'EASY' } });
    fireEvent.change(panel().getByLabelText('Band 2 up to'), { target: { value: '40' } });
    expect(counted(last)).toMatchObject({ bands: [{ word: 'EASY', upto: 50 }, { word: 'ENCUMBERED', upto: 40 }] });
    expect(panel().getByLabelText('Band 2 up to').getAttribute('aria-invalid')).toBe('true');
    expect(within(panel().getByRole('group', { name: 'Band 2' })).getByText('Each band goes further than the one before')).toBeTruthy();
    fireEvent.change(panel().getByLabelText('Band 2 up to'), { target: { value: '' } });
    expect(counted(last)).toMatchObject({ bands: [{ word: 'EASY', upto: 50 }, { word: 'ENCUMBERED', upto: 40 }] });
    await userEvent.click(panel().getByRole('button', { name: '+ BAND' }));
    expect(counted(last)).toMatchObject({ bands: [{ word: 'EASY' }, { word: 'ENCUMBERED' }, { word: 'NEW BAND', upto: 80 }] });
    fireEvent.change(panel().getByLabelText('Past the last band'), { target: { value: 'CRUSHED' } });
    expect(counted(last)).toMatchObject({ past: 'CRUSHED' });
    for (let i = 0; i < 3; i += 1) await userEvent.click(panel().getByRole('button', { name: 'Remove band 1' }));
    expect(counted(last)).toEqual({ column: 'weight', unit: 'LB', capacity: '@con * 10' });
    expect(panel().getByText(/^None: the sheet says how much is carried/)).toBeTruthy();
    expect(panel().queryByLabelText('Past the last band')).toBeNull();
  });

  it('under each band and past them (8a5d2): WHAT IT MEANS, and a CONDITION, NONE first, the game\'s conditions after', async () => {
    const last = open(COUNTING, 'ENCUMBRANCE');
    const band2 = within(panel().getByRole('group', { name: 'Band 2' }));
    fireEvent.change(band2.getByLabelText('Band 2 means'), { target: { value: 'Speed -10 ft.' } });
    expect(counted(last)).toMatchObject({ bands: [{ word: 'LIGHT', upto: 50 }, { word: 'ENCUMBERED', upto: 100, says: 'Speed -10 ft.' }] });
    const pick = band2.getByLabelText('Band 2 condition') as HTMLSelectElement;
    expect(pick.value).toBe('');
    expect([...pick.options].slice(0, 3).map((o) => o.textContent)).toEqual(['NONE', 'BLINDED', 'BLEEDING']);
    expect(band2.queryByText('Make one on CONDITIONS to pick it here.')).toBeNull();
    fireEvent.change(pick, { target: { value: 'exhausted' } });
    expect((counted(last) as { bands: object[] }).bands[1]).toEqual({ word: 'ENCUMBERED', upto: 100, says: 'Speed -10 ft.', condition: 'exhausted' });
    expect(band2.getByText('On the token while in this band, off when lighter.')).toBeTruthy();
    // Back to NONE, and the words wiped: nothing kept of either.
    fireEvent.change(pick, { target: { value: '' } });
    fireEvent.change(band2.getByLabelText('Band 2 means'), { target: { value: ' ' } });
    expect((counted(last) as { bands: object[] }).bands[1]).toEqual({ word: 'ENCUMBERED', upto: 100 });
    const past = within(panel().getByRole('group', { name: 'Past the bands' }));
    fireEvent.change(past.getByLabelText('Past the last band means'), { target: { value: 'Speed -20 ft.' } });
    fireEvent.change(past.getByLabelText('Past the last band condition'), { target: { value: 'exhausted' } });
    expect(counted(last)).toMatchObject({ past: 'OVERLOADED', past_says: 'Speed -20 ft.', past_condition: 'exhausted' });
  });

  it('a band\'s condition no longer made: said gone, to pick again; a game with none: said where to make one', () => {
    const gone = { ...COUNTING, items: { ...(COUNTING as unknown as { items: object }).items,
      encumbrance: { column: 'weight', capacity: '10', bands: [{ word: 'LIGHT', upto: 50, condition: 'webbed' }], past: 'OVER' } } } as unknown as Definition;
    open(gone, 'ENCUMBRANCE');
    const band1 = within(panel().getByRole('group', { name: 'Band 1' }));
    expect((band1.getByLabelText('Band 1 condition') as HTMLSelectElement).selectedOptions[0].textContent).toBe('webbed · GONE');
    expect(band1.getByLabelText('Band 1 condition').getAttribute('aria-invalid')).toBe('true');
    expect(band1.getByRole('alert').textContent).toBe('No condition is called webbed any more: pick another, or NONE.');
    cleanup();
    const STANDARD = ['blinded', 'bleeding', 'poisoned', 'prone', 'stunned', 'grappled', 'frightened', 'unconscious', 'restrained', 'exhausted'];
    const none = { ...gone, conditions: Object.fromEntries(STANDARD.map((id) => [id, { on: false }])) } as unknown as Definition;
    open({ ...none, items: { ...(gone as unknown as { items: object }).items, encumbrance: { column: 'weight', capacity: '10', bands: [{ word: 'LIGHT', upto: 50 }], past: 'OVER' } } } as unknown as Definition, 'ENCUMBRANCE');
    const only = within(panel().getByRole('group', { name: 'Band 1' }));
    expect([...(only.getByLabelText('Band 1 condition') as HTMLSelectElement).options].map((o) => o.textContent)).toEqual(['NONE']);
    expect(only.getByText('Make one on CONDITIONS to pick it here.')).toBeTruthy();
  });

  it('bands with CAN CARRY blank: said to fill it or take them away; at five, no + BAND', () => {
    open({ ...COUNTING, items: { ...(COUNTING as unknown as { items: object }).items, encumbrance: { column: 'weight', bands: [10, 20, 30, 40, 50].map((upto) => ({ word: 'B', upto })), past: 'X' } } } as unknown as Definition, 'ENCUMBRANCE');
    expect(panel().getByRole('alert').textContent).toBe('A band is a share of CAN CARRY: say what can be carried, or take the bands away.');
    expect((panel().getByRole('button', { name: '+ BAND' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('what counts as carried, the names formulas read; STOP COUNTING asks first', async () => {
    const last = open(COUNTING, 'ENCUMBRANCE');
    expect(panel().getByText(/^READIED and STOWED count; STASHED is not on them/).textContent).toContain('WEIGHS WHILE INSTALLED');
    expect(panel().getAllByText(/^@/).map((t) => t.textContent)).toEqual(['@carried', '@capacity', '@weapons_weight', '@armor_defense', '@armor_weight']);
    await userEvent.click(panel().getByRole('button', { name: 'STOP COUNTING' }));
    await userEvent.click(panel().getByRole('button', { name: 'KEEP' }));
    // KEEP changes nothing.
    expect(last()).toBeUndefined();
    await userEvent.click(panel().getByRole('button', { name: 'STOP COUNTING' }));
    await userEvent.click(panel().getByRole('button', { name: 'STOP' }));
    expect(counted(last)).toBeUndefined();
    expect((last() as Counted).items).not.toHaveProperty('encumbrance');
    expect(panel().getByRole('button', { name: 'COUNT ENCUMBRANCE' })).toBeTruthy();
  });

  it('an install WEIGHS WHILE INSTALLED only while it counts: STILL WEIGHS written, WEIGHS NOTHING unsaid', async () => {
    open(TYPED, 'SLOTS & INSTALLS');
    expect(screen.queryByRole('group', { name: 'CYBERWARE: while installed' })).toBeNull();
    cleanup();
    forgetBuilderPlaces();
    const last = open(COUNTING, 'SLOTS & INSTALLS');
    const weighs = within(screen.getByRole('group', { name: 'CYBERWARE: while installed' }));
    expect(weighs.getByRole('button', { name: 'WEIGHS NOTHING' }).getAttribute('aria-pressed')).toBe('true');
    await userEvent.click(weighs.getByRole('button', { name: 'STILL WEIGHS' }));
    expect((last() as Counted).items!.installs![0]).toMatchObject({ weighs: true });
    await userEvent.click(weighs.getByRole('button', { name: 'WEIGHS NOTHING' }));
    expect((last() as Counted).items!.installs![0]).not.toHaveProperty('weighs');
  });

  it('every hint written', () => {
    for (const k of ['items.encumbrance', 'items.countedBy', 'items.canCarry', 'items.bands', 'items.weighs', 'items.bandMeans', 'items.bandCondition'] as const) expect(HINTS[k], k).toBeTruthy();
  });
});

describe('an item\'s PRICE and IN SHOPS (8a7a3b1)', () => {
  const PRICED = {
    ...WORN,
    items: {
      types: [
        { id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'price', label: 'PRICE', kind: 'number' }] },
        { id: 'armor', label: 'ARMOR', one: 'Armor', columns: [{ id: 'defense', label: 'DEFENSE', kind: 'number' }] },
      ],
      list: [
        { id: 'pistol', label: 'Pistol', type: 'weapons', values: { damage: '2d6', price: 200 } },
        { id: 'ring', label: 'Ring of Might', type: 'armor', price: 5000, in_shops: false },
        { id: 'rope', label: 'Rope', type: 'armor' },
      ],
    },
  } as unknown as Definition;
  const panel = (name: string) => within(screen.getByRole('region', { name: `${name} item` }));
  const listOf = (last: ReturnType<typeof open>) => last().items!.list as Record<string, unknown>[];

  it('under TYPE: the PRICE, its type\'s PRICE column shown there once, kept in it', () => {
    const last = open(PRICED, 'ITEMS');
    const names = panel('Pistol').getAllByText(/^[A-Z ]+$/).map((n) => n.textContent).filter((t) => ['NAME', 'TYPE', 'PRICE', 'IN SHOPS', 'DAMAGE'].includes(t ?? ''));
    expect(names).toEqual(['NAME', 'TYPE', 'PRICE', 'IN SHOPS', 'DAMAGE']);
    const price = panel('Pistol').getByLabelText('PRICE') as HTMLInputElement;
    expect(price.value).toBe('200');
    fireEvent.change(price, { target: { value: '180' } });
    expect(listOf(last)[0]).toEqual({ id: 'pistol', label: 'Pistol', type: 'weapons', values: { damage: '2d6', price: 180 } });
    // Not a price: kept as it was.
    fireEvent.change(price, { target: { value: '-3' } });
    expect(listOf(last)[0].values).toEqual({ damage: '2d6', price: 180 });
  });

  it('a type without a PRICE column: the item\'s own; blank, none', async () => {
    const last = open(PRICED, 'ITEMS');
    await userEvent.click(listed('Rope'));
    fireEvent.change(panel('Rope').getByLabelText('PRICE'), { target: { value: '3' } });
    expect(listOf(last)[2]).toEqual({ id: 'rope', label: 'Rope', type: 'armor', price: 3 });
    fireEvent.change(panel('Rope').getByLabelText('PRICE'), { target: { value: '' } });
    expect(listOf(last)[2]).toEqual({ id: 'rope', label: 'Rope', type: 'armor' });
  });

  it('IN SHOPS: as switched, said what it means; off, NOT SOLD in the list', async () => {
    const last = open(PRICED, 'ITEMS');
    const on = panel('Pistol').getByRole('switch', { name: 'Pistol in shops' });
    expect(on.getAttribute('aria-checked')).toBe('true');
    expect(panel('Pistol').getByText('Sold at its price, in the shops its type is sold at')).toBeTruthy();
    expect(within(listed('Pistol')).queryByText('NOT SOLD')).toBeNull();
    expect(within(listed('Ring of Might')).getByText('NOT SOLD')).toBeTruthy();
    // Saved before IN SHOPS was, and unpriced: not sold.
    expect(within(listed('Rope')).getByText('NOT SOLD')).toBeTruthy();
    await userEvent.click(on);
    expect(listOf(last)[0].in_shops).toBe(false);
    expect(panel('Pistol').getByText('Never sold in any shop; only given, from GIVE.EXE')).toBeTruthy();
    expect(within(listed('Pistol')).getByText('NOT SOLD')).toBeTruthy();
  });

  it('a new item: IN SHOPS, its price asked for until it has one', async () => {
    const last = open(PRICED, 'ITEMS');
    await userEvent.click(screen.getByRole('button', { name: 'Add a Armor' }));
    expect(listOf(last)[3]).toMatchObject({ label: 'NEW ARMOR', type: 'armor', in_shops: true });
    const box = panel('NEW ARMOR').getByLabelText('PRICE');
    expect(box.getAttribute('aria-invalid')).toBe('true');
    expect(panel('NEW ARMOR').getByText(/A PRICE IS NEEDED: it.s IN SHOPS/)).toBeTruthy();
    fireEvent.change(box, { target: { value: '40' } });
    expect(panel('NEW ARMOR').queryByText(/A PRICE IS NEEDED/)).toBeNull();
    expect(listOf(last)[3]).toMatchObject({ price: 40, in_shops: true });
  });

  it('a game without types of its own, whose shops have no type shelves: no IN SHOPS, no NOT SOLD; GEAR\'s PRICE column as ever', () => {
    open(TWO_ITEMS, 'ITEMS');
    expect(ring().queryByRole('switch', { name: /in shops/ })).toBeNull();
    expect(screen.queryByText('NOT SOLD')).toBeNull();
    expect(ring().getByLabelText('PRICE').id).toBe('item-ring-value-price');
  });

  it('every hint written', () => {
    for (const k of ['items.price', 'items.inShops'] as const) expect(HINTS[k], k).toBeTruthy();
  });
});

describe('ON THE SHEET on a type (G1)', () => {
  it('its band pressed, said what it means; another picked, stored; PACK stores nothing', async () => {
    const TYPED = { ...WORN, items: { types: [{ id: 'gear', label: 'GEAR', columns: [] }, { id: 'arms', label: 'ARMS', one: 'Arm', columns: [], on_sheet: 'equipped' }], list: [] } } as unknown as Definition;
    const last = open(TYPED, 'TYPES');
    const group = () => within(screen.getByRole('group', { name: 'GEAR band' }));
    expect(group().getByRole('button', { name: 'PACK' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('PACK: everything else that is carried.')).toBeTruthy();
    await userEvent.click(group().getByRole('button', { name: 'USABLE' }));
    expect((last().items as unknown as { types: { on_sheet?: string }[] }).types[0].on_sheet).toBe('usable');
    expect(screen.getByText('USABLE: used up or used often, like potions, ammo and kits.')).toBeTruthy();
    expect(group().getByRole('button', { name: 'USABLE' }).getAttribute('aria-pressed')).toBe('true');
    expect(group().getByRole('button', { name: 'PACK' }).getAttribute('aria-pressed')).toBe('false');
    await userEvent.click(group().getByRole('button', { name: 'PACK' }));
    expect((last().items as unknown as { types: object[] }).types[0]).not.toHaveProperty('on_sheet');
  });
});

describe('SOLD AT on a type (8a7b2)', () => {
  type Saved = { items: { types: { id: string; sold_at?: string[] }[] }; buildings?: { types?: object; shops?: object[] } };
  const GAME = { ...WORN, buildings: { types: { gun_shop: { name: 'Blacksmith' }, garage: { on: false } } },
    items: { types: [{ id: 'gear', label: 'GEAR', columns: [] }], list: [] } } as unknown as Definition;
  const says = () => screen.getByText(/^Sold (at|nowhere)/);
  const chips = (type = 'GEAR') => within(screen.getByRole('group', { name: `${type} sold at` }));

  it('the game\'s shops by their names here, one turned off left out; unsaid, the General Store; a tick stored, said', async () => {
    const last = open(GAME, 'TYPES');
    expect(chips().getAllByRole('button').map((b) => b.textContent)).toEqual(['Ripperdoc', 'Blacksmith', 'Clinic', 'Armorer', 'General Store']);
    expect(chips().getByRole('button', { name: 'General Store' }).getAttribute('aria-pressed')).toBe('true');
    expect(says()).toHaveTextContent('Sold at every General Store in this game.');
    await userEvent.click(chips().getByRole('button', { name: 'Blacksmith' }));
    expect((last() as unknown as Saved).items.types[0].sold_at).toEqual(['gun_shop', 'general_store']);
    expect(says()).toHaveTextContent('Sold at every Blacksmith, every General Store in this game.');
    await userEvent.click(chips().getByRole('button', { name: 'Blacksmith' }));
    await userEvent.click(chips().getByRole('button', { name: 'General Store' }));
    expect((last() as unknown as Saved).items.types[0].sold_at).toEqual([]);
    expect(says()).toHaveTextContent('Sold nowhere: only given, from GIVE.EXE.');
  });

  it('+ NEW SHOP: made, dashed, ticked, by ADD or Enter; a name already a shop ticks that one', async () => {
    const last = open(GAME, 'TYPES');
    const box = screen.getByRole('textbox', { name: 'New shop name' });
    expect(screen.getByRole('button', { name: 'ADD' })).toBeDisabled();
    await userEvent.type(box, '  Apothecary ');
    await userEvent.click(screen.getByRole('button', { name: 'ADD' }));
    const saved = last() as unknown as Saved;
    expect(saved.buildings?.shops).toEqual([{ id: 'apothecary', name: 'Apothecary' }]);
    expect(saved.buildings?.types).toEqual({ gun_shop: { name: 'Blacksmith' }, garage: { on: false } });
    expect(saved.items.types[0].sold_at).toEqual(['general_store', 'apothecary']);
    expect(chips().getByRole('button', { name: 'Apothecary' }).style.borderStyle).toBe('dashed');
    expect(chips().getByRole('button', { name: 'Apothecary' }).style.outline).toMatch(/dashed/);
    expect(chips().getByRole('button', { name: 'Clinic' }).style.borderStyle).toBe('solid');
    expect(box).toHaveValue('');
    expect(says()).toHaveTextContent('Sold at every General Store, every Apothecary in this game. Dashed: shops this game made.');
    // By Enter; and a name that is already one of the game's shops ticks it, making nothing.
    await userEvent.type(box, 'blacksmith{Enter}');
    expect((last() as unknown as Saved).items.types[0].sold_at).toEqual(['gun_shop', 'general_store', 'apothecary']);
    expect((last() as unknown as Saved).buildings?.shops).toHaveLength(1);
    // One already ticked stays ticked.
    await userEvent.type(box, 'Apothecary{Enter}');
    expect((last() as unknown as Saved).items.types[0].sold_at).toEqual(['gun_shop', 'general_store', 'apothecary']);
  });

  it('a type from a preset starts at its shop; SPELL at none, a Magic Shop filled in, ready to ADD; another type, an empty box', async () => {
    const last = open(GAME, 'TYPES');
    const presets = within(screen.getByRole('group', { name: 'Add an item type' }));
    await userEvent.click(presets.getByRole('button', { name: 'WEAPON', exact: true }));
    expect(chips('WEAPONS').getByRole('button', { name: 'Blacksmith' }).getAttribute('aria-pressed')).toBe('true');
    await userEvent.click(presets.getByRole('button', { name: 'SPELL', exact: true }));
    expect(chips('SPELLS').getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true')).toEqual([]);
    expect(screen.getByRole('textbox', { name: 'New shop name' })).toHaveValue('Magic Shop');
    await userEvent.click(screen.getByRole('button', { name: 'ADD' }));
    expect((last() as unknown as Saved).items.types.find((t) => t.id === 'spells')?.sold_at).toEqual(['magic_shop']);
    await userEvent.click(presets.getByRole('button', { name: 'SPELL', exact: true }));
    await userEvent.click(within(screen.getByRole('group', { name: 'The item types' })).getByRole('button', { name: 'GEAR' }));
    expect(screen.getByRole('textbox', { name: 'New shop name' })).toHaveValue('');
    for (const k of ['items.soldAt'] as const) expect(HINTS[k], k).toBeTruthy();
  });
});

describe('an item\'s DAMAGE with its types (8b2a)', () => {
  it('as rows (8b2b): each part\'s dice read as a rest\'s amount, the whole as DAMAGE; a DICE column read as before', async () => {
    const asked: { text: string; kind: string }[] = [];
    const api = { previewFormulas: vi.fn(async (_d: Definition, fs: { text: string; kind: string }[]) => {
      asked.push(...fs);
      return { ok: true, value: { results: fs.map((x) => (x.kind === 'damage'
        ? { ok: true, value: 3, most: 20, reads: [], parts: [{ label: 'SLASHING', value: 1, most: 8 }, { label: 'FIRE', value: 2, most: 12 }] }
        : { ok: true, value: 2, most: 8, reads: [] })), sampleLevel: 3 } };
    }) } as unknown as ReturnType<typeof systemsApi>;
    const def = { ...WORN, items: { ...((WORN as unknown as { items: object }).items), types: [
      { id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'heals', label: 'HEALS', kind: 'dice' }] },
    ], list: [{ id: 'tongue', label: 'Flame Tongue', type: 'weapons', values: { damage: '1d8 SLASHING + 2d6 FIRE', heals: '2d4' } }] } } as unknown as Definition;
    render(<ItemsPage definition={def} edit={() => {}} api={api} />);
    fireEvent.click(screen.getByRole('tab', { name: 'ITEMS' }));
    const item = within(await screen.findByRole('region', { name: 'Flame Tongue item' }));
    expect((await item.findByRole('status', { name: 'Flame Tongue DAMAGE in all' })).textContent).toBe('IN ALL: 3 to 20');
    expect(asked).toEqual(expect.arrayContaining([{ text: '1d8', kind: 'refill', cast: true, won: true }, { text: '2d6', kind: 'refill', cast: true, won: true }, { text: '1d8 SLASHING + 2d6 FIRE', kind: 'damage' }, { text: '2d4', kind: 'refill', cast: true }]));
  });
});

describe('an item\'s DAMAGE as rows (8b2b)', () => {
  const ARMS = (values: object, usual?: string) => ({ ...WORN, items: { ...((WORN as unknown as { items: object }).items), types: [
    { id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage', ...(usual ? { usual } : {}) }] },
  ], list: [{ id: 'tongue', label: 'Flame Tongue', type: 'weapons', values }] } } as unknown as Definition);
  const openArms = (def: Definition, api?: ReturnType<typeof systemsApi>) => {
    const edits: Definition[] = [];
    const Harness = () => { const [d, setD] = useState(def); return <ItemsPage definition={d} edit={(next) => { edits.push(next); setD(next); }} api={api} />; };
    render(<Harness />);
    fireEvent.click(screen.getByRole('tab', { name: 'ITEMS' }));
    return () => (edits[edits.length - 1] as unknown as { items: { list: { values: { damage?: string } }[]; types: { columns: { usual?: string }[] }[] } });
  };
  const item = () => within(screen.getByRole('region', { name: 'Flame Tongue item' }));
  const damageOf = (last: ReturnType<typeof openArms>) => last().items.list[0].values.damage;

  it('each part its dice and its TYPE, + PART, ×: kept as the text the server reads', async () => {
    const last = openArms(ARMS({ damage: '1d8' }));
    const parts = within(item().getByRole('group', { name: 'Flame Tongue DAMAGE parts' }));
    fireEvent.change(parts.getByRole('combobox', { name: 'Flame Tongue DAMAGE type' }), { target: { value: 'slashing' } });
    expect(damageOf(last)).toBe('1d8 SLASHING DMG');
    await userEvent.click(parts.getByRole('button', { name: 'Add a part to Flame Tongue DAMAGE' }));
    // A new part takes the last one's type, and waits for its dice.
    expect((parts.getByRole('combobox', { name: 'Flame Tongue DAMAGE part 2 type' }) as HTMLSelectElement).value).toBe('slashing');
    fireEvent.change(parts.getByRole('combobox', { name: 'Flame Tongue DAMAGE part 2 type' }), { target: { value: 'fire' } });
    expect(damageOf(last)).toBe('1d8 SLASHING DMG');
    fireEvent.change(parts.getByRole('textbox', { name: 'Flame Tongue DAMAGE part 2' }), { target: { value: '2d6' } });
    expect(damageOf(last)).toBe('1d8 SLASHING + 2d6 FIRE DMG');
    // The first part's box is still DAMAGE's own, by its name.
    expect(item().getByLabelText('DAMAGE')).toBe(parts.getByRole('textbox', { name: 'Flame Tongue DAMAGE' }));
    await userEvent.click(parts.getByRole('button', { name: 'Remove Flame Tongue DAMAGE' }));
    expect(damageOf(last)).toBe('2d6 FIRE DMG');
    expect(parts.queryByRole('button', { name: /^Remove/ })).toBeNull();
    fireEvent.change(parts.getByRole('combobox', { name: 'Flame Tongue DAMAGE type' }), { target: { value: '' } });
    expect(damageOf(last)).toBe('2d6');
  });

  it('each part its own eˣ; under several, what they come to in all', async () => {
    const api = { previewFormulas: vi.fn(async (_d: Definition, fs: { text: string; kind: string }[]) => ({ ok: true, value: { sampleLevel: 3, results: fs.map((x) => (x.kind === 'damage'
      ? { ok: true, value: 3, most: 20, reads: [], parts: [] } : { ok: true, value: 1, most: 8, reads: [] })) } })) } as unknown as ReturnType<typeof systemsApi>;
    openArms(ARMS({ damage: '1d8 SLASHING + 2d6 FIRE DMG' }), api);
    const parts = within(item().getByRole('group', { name: 'Flame Tongue DAMAGE parts' }));
    expect(parts.getByRole('button', { name: 'Help writing Flame Tongue DAMAGE' })).toBeTruthy();
    expect(parts.getByRole('button', { name: 'Help writing Flame Tongue DAMAGE part 2' })).toBeTruthy();
    // Its sample under the row of its box and TYPE, the whole width (8b2c).
    const picker = parts.getByRole('combobox', { name: 'Flame Tongue DAMAGE part 2 type' });
    // Both parts' samples read before taking part 2's, the last: on a slow machine part 1's alone can be there first.
    await waitFor(() => expect(parts.getAllByText(/1 to 8/)).toHaveLength(2));
    const sample = parts.getAllByText(/1 to 8/).at(-1)!;
    const boxRow = picker.parentElement!.parentElement!;
    expect(boxRow.contains(parts.getByRole('textbox', { name: 'Flame Tongue DAMAGE part 2' }))).toBe(true);
    expect(boxRow.contains(sample)).toBe(false);
    expect(boxRow.parentElement!.contains(sample)).toBe(true);
    expect((await parts.findByRole('status', { name: 'Flame Tongue DAMAGE in all' })).textContent).toBe('IN ALL: 3 to 20');
    expect(api.previewFormulas).toHaveBeenCalledWith(expect.anything(), [{ text: '1d8 SLASHING + 2d6 FIRE DMG', kind: 'damage' }]);
  });

  it('one part: no IN ALL, its own sample enough', async () => {
    const api = { previewFormulas: vi.fn(async (_d: Definition, fs: { text: string; kind: string }[]) => ({ ok: true, value: { sampleLevel: 3, results: fs.map(() => ({ ok: true, value: 1, most: 8, reads: [] })) } })) } as unknown as ReturnType<typeof systemsApi>;
    openArms(ARMS({ damage: '1d8 FIRE DMG' }), api);
    await item().findByText(/1 to 8/);
    expect(item().queryByRole('status', { name: 'Flame Tongue DAMAGE in all' })).toBeNull();
    expect(api.previewFormulas.mock.calls.flatMap((c) => c[1]).some((f: { kind: string }) => f.kind === 'damage')).toBe(false);
  });

  it('+ PART with MOST LINES ARE: the new part starts as it, not as the last', async () => {
    const last = openArms(ARMS({ damage: '1d8 SLASHING DMG' }, 'piercing'));
    const parts = within(item().getByRole('group', { name: 'Flame Tongue DAMAGE parts' }));
    await userEvent.click(parts.getByRole('button', { name: 'Add a part to Flame Tongue DAMAGE' }));
    expect((parts.getByRole('combobox', { name: 'Flame Tongue DAMAGE part 2 type' }) as HTMLSelectElement).value).toBe('piercing');
    fireEvent.change(parts.getByRole('textbox', { name: 'Flame Tongue DAMAGE part 2' }), { target: { value: '1d4' } });
    expect(damageOf(last)).toBe('1d8 SLASHING + 1d4 PIERCING DMG');
  });

  it('a word that is no type stays one box, its eˣ offering the game\'s DAMAGE TYPES', async () => {
    openArms(ARMS({ damage: '2d6 sonic' }));
    expect(item().queryByRole('group', { name: 'Flame Tongue DAMAGE parts' })).toBeNull();
    expect((item().getByLabelText('DAMAGE') as HTMLInputElement).value).toBe('2d6 sonic');
    await userEvent.click(item().getByRole('button', { name: 'Help writing Flame Tongue DAMAGE' }));
    expect(item().getByRole('group', { name: 'Help writing Flame Tongue DAMAGE' }).textContent).toContain('DAMAGE TYPES');
  });

  it('the column\'s MOST LINES ARE: kept on the column; an item with no DAMAGE starts as it', () => {
    const last = openArms(ARMS({}));
    fireEvent.click(screen.getByRole('tab', { name: 'TYPES' }));
    const most = screen.getByRole('combobox', { name: 'DAMAGE most lines are' }) as HTMLSelectElement;
    expect([...most.options].slice(0, 3).map((o) => o.textContent)).toEqual(['NO TYPE', 'FIRE', 'COLD']);
    fireEvent.change(most, { target: { value: 'piercing' } });
    expect(last().items.types[0].columns[0].usual).toBe('piercing');
    fireEvent.click(screen.getByRole('tab', { name: 'ITEMS' }));
    const parts = within(item().getByRole('group', { name: 'Flame Tongue DAMAGE parts' }));
    expect((parts.getByRole('combobox', { name: 'Flame Tongue DAMAGE type' }) as HTMLSelectElement).value).toBe('piercing');
    fireEvent.change(parts.getByRole('textbox', { name: 'Flame Tongue DAMAGE' }), { target: { value: '1d6' } });
    expect(damageOf(last)).toBe('1d6 PIERCING DMG');
    // Back to none.
    fireEvent.click(screen.getByRole('tab', { name: 'TYPES' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'DAMAGE most lines are' }), { target: { value: '' } });
    expect(last().items.types[0].columns[0].usual).toBeUndefined();
  });
});

describe('a type of spells (9d3b1; approved mockup spells-at-the-table)', () => {
  type Spelled = { items?: { types?: { id: string; cast?: string; prepared?: string; columns: Record<string, unknown>[] }[]; list?: Record<string, unknown>[] } };
  const ARCANE = {
    ...WORN,
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'wizard', label: 'Wizard' }, { id: 'warlock', label: 'Warlock' }] }],
    items: { ...(WORN as unknown as { items: object }).items, slots: [{ id: 'attuned', label: 'ATTUNED', count: 3 }, { id: 'prepared', label: 'PREPARED', count: '@con' }] },
  } as unknown as Definition;
  const type = (name: string) => within(screen.getByRole('region', { name: `${name} type` }));
  const preset = (name: string) => within(within(screen.getByRole('region', { name: 'Item types' })).getByRole('group', { name: 'Add an item type' })).getByRole('button', { name });
  const spells = (last: () => Spelled) => last().items!.types!.find((t) => t.id === 'spells')!;

  it('the SPELL preset: cast from the pools, CLASSES from the game\'s classes; PREPARED IN a slot; off, neither', async () => {
    const last = open(ARCANE) as unknown as () => Spelled;
    await userEvent.click(preset('SPELL'));
    expect(spells(last)).toMatchObject({ cast: 'pools' });
    expect(type('SPELLS').getByRole('switch', { name: 'THE CASTING POOLS' }).getAttribute('aria-checked')).toBe('true');
    expect(type('SPELLS').getByText('FROM WIZARD, WARLOCK')).toBeTruthy();
    const box = () => type('SPELLS').getByLabelText('PREPARED IN') as HTMLSelectElement;
    expect([...box().options].map((o) => o.textContent)).toEqual(['NOT PREPARED: ALWAYS READY', 'ATTUNED', 'PREPARED']);
    expect(type('SPELLS').getByText('Every spell is ready once known.')).toBeTruthy();
    fireEvent.change(box(), { target: { value: 'prepared' } });
    expect(spells(last).prepared).toBe('prepared');
    expect(type('SPELLS').getByText(/^Each waits in the book until PREPARED/)).toBeTruthy();
    fireEvent.change(box(), { target: { value: '' } });
    expect(spells(last)).not.toHaveProperty('prepared');
    fireEvent.change(box(), { target: { value: 'prepared' } });
    await userEvent.click(type('SPELLS').getByRole('switch', { name: 'THE CASTING POOLS' }));
    expect(spells(last)).not.toHaveProperty('cast');
    expect(spells(last)).not.toHaveProperty('prepared');
    expect(type('SPELLS').queryByLabelText('PREPARED IN')).toBeNull();
    expect(type('SPELLS').getByText('Off: its lines are things, not spells.')).toBeTruthy();
    expect(HINTS['items.cast']).toMatch(/CAST/);
    expect(HINTS['items.prepared']).toMatch(/PREPARED/);
  });

  it('with no slot, PREPARED IN says to make one; with no classes, a CLASSES column says so', async () => {
    open(WORN);
    await userEvent.click(preset('SPELL'));
    // WORN has ATTUNED: there is a slot to pick, so nothing to make.
    expect(type('SPELLS').getByText('Every spell is ready once known.')).toBeTruthy();
    const bare = { ...WORN, items: { list: [] } } as unknown as Definition;
    cleanup();
    open(bare);
    await userEvent.click(preset('SPELL'));
    expect(type('SPELLS').getByText('Every spell is ready once known. To prepare them, add a slot like PREPARED on SLOTS & INSTALLS.')).toBeTruthy();
    fireEvent.change(type('SPELLS').getByLabelText('LEVEL kind'), { target: { value: 'classes' } });
    expect(type('SPELLS').getByRole('alert').textContent).toBe('No classes yet: a list with levels on CHOICES');
  });

  it('an item\'s CLASSES ticked, kept in the game\'s order; none ticked, none kept', async () => {
    const last = open(ARCANE) as unknown as () => Spelled;
    await userEvent.click(preset('SPELL'));
    await userEvent.click(screen.getByRole('tab', { name: 'ITEMS' }));
    fireEvent.change(ring().getByLabelText('TYPE', { selector: '#item-ring-type' }), { target: { value: 'spells' } });
    const classes = () => within(ring().getByRole('group', { name: 'Ring CLASSES' }));
    await userEvent.click(classes().getByLabelText('WARLOCK'));
    await userEvent.click(classes().getByLabelText('WIZARD'));
    expect(last().items!.list![0]).toMatchObject({ type: 'spells', values: { classes: ['wizard', 'warlock'] } });
    await userEvent.click(classes().getByLabelText('WIZARD'));
    expect((last().items!.list![0].values as Record<string, unknown>).classes).toEqual(['warlock']);
    await userEvent.click(classes().getByLabelText('WARLOCK'));
    expect(last().items!.list![0]).not.toHaveProperty('values.classes');
  });
});

describe('a spell\'s details on ITEMS (9d6b; approved mockup spell-details)', () => {
  type Spelled = { items?: { types?: { id: string; cast?: string; columns: Record<string, unknown>[] }[]; list?: Record<string, unknown>[] } };
  const type = (name: string) => within(screen.getByRole('region', { name: `${name} type` }));
  const preset = (name: string) => within(within(screen.getByRole('region', { name: 'Item types' })).getByRole('group', { name: 'Add an item type' })).getByRole('button', { name });
  const kinds = (name: string, column: string) => [...(type(name).getByLabelText(`${column} kind`) as HTMLSelectElement).options].map((o) => o.textContent);

  it('PER LEVEL ABOVE offered on a type of spells only, MARK on any; each column says what it does', async () => {
    open(WORN);
    await userEvent.click(preset('SPELL'));
    expect(kinds('SPELLS', 'LEVEL')).toEqual(['NUMBER', 'TEXT', 'DAMAGE', 'HEALING', 'DICE', 'COUNT', 'PICK ONE', 'CLASSES', 'PER LEVEL ABOVE', 'MARK', 'ITEMS NEEDED']);
    expect(within(type('SPELLS').getByTestId('column-spells-higher')).getByText('ADDED TO DAMAGE AND HEALING FOR EACH LEVEL CAST ABOVE')).toBeTruthy();
    expect(within(type('SPELLS').getByTestId('column-spells-ritual')).getByText('ON OR OFF ON EACH · ITS NAME A TAG')).toBeTruthy();
    cleanup();
    open(WORN);
    await userEvent.click(preset('WEAPON'));
    expect(kinds('WEAPONS', 'HIT')).toEqual(['NUMBER', 'TEXT', 'DAMAGE', 'HEALING', 'DICE', 'COUNT', 'PICK ONE', 'CLASSES', 'MARK', 'ITEMS NEEDED']);
  });

  it('casting turned off, AT HIGHER LEVELS stays and says why it no longer fits; the kind still offered on it', async () => {
    open(WORN);
    await userEvent.click(preset('SPELL'));
    await userEvent.click(type('SPELLS').getByRole('switch', { name: 'THE CASTING POOLS' }));
    expect(within(type('SPELLS').getByTestId('column-spells-higher')).getByRole('alert').textContent).toBe('Only on a type of spells: turn on CAST FROM THE CASTING POOLS');
    expect(kinds('SPELLS', 'AT HIGHER LEVELS')).toContain('PER LEVEL ABOVE');
    expect(kinds('SPELLS', 'LEVEL')).not.toContain('PER LEVEL ABOVE');
  });

  it('on an item: a MARK switched on and off, AT HIGHER LEVELS typed as dice', async () => {
    const last = open(WORN) as unknown as () => Spelled;
    await userEvent.click(preset('SPELL'));
    await userEvent.click(screen.getByRole('tab', { name: 'ITEMS' }));
    fireEvent.change(ring().getByLabelText('TYPE', { selector: '#item-ring-type' }), { target: { value: 'spells' } });
    const ritual = ring().getByRole('switch', { name: 'Ring RITUAL' });
    expect(ritual.getAttribute('aria-checked')).toBe('false');
    expect(ritual.textContent).toContain('RITUAL');
    await userEvent.click(ritual);
    expect(last().items!.list![0]).toMatchObject({ type: 'spells', values: { ritual: true } });
    expect(ring().getByRole('switch', { name: 'Ring RITUAL' }).getAttribute('aria-checked')).toBe('true');
    await userEvent.click(ring().getByRole('switch', { name: 'Ring RITUAL' }));
    expect(last().items!.list![0]).not.toHaveProperty('values.ritual');
    const higher = ring().getByRole('textbox', { name: 'Ring AT HIGHER LEVELS' }) as HTMLInputElement;
    expect(higher.placeholder).toBe('1d6');
    fireEvent.change(higher, { target: { value: '1d8' } });
    expect(last().items!.list![0]).toMatchObject({ values: { higher: '1d8' } });
  });
});

describe('ITEMS NEEDED on ITEMS (9d6d2a; approved mockup material-components)', () => {
  type Needing = { items?: { list?: { id: string; values?: Record<string, unknown> }[] } };
  const NEEDING = { ...WORN, items: {
    types: [
      { id: 'gear', label: 'GEAR', one: 'Gear', columns: [{ id: 'weight', label: 'WEIGHT', kind: 'number' }] },
      { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'materials', label: 'MATERIALS', kind: 'items' }] },
    ],
    list: [
      { id: 'fan', label: 'Ember Fan', type: 'spells', values: { level: 1 } },
      { id: 'sulfur', label: 'Sulfur Pinch', type: 'gear' },
      { id: 'chalk', label: 'Chalk', type: 'gear' },
      { id: 'mirror', label: 'Silver Mirror', type: 'gear' },
    ],
  } } as unknown as Definition;
  const fan = () => within(screen.getByRole('region', { name: 'Ember Fan item' }));
  const box = () => fan().getByRole('textbox', { name: 'Ember Fan: add an item it needs' }) as HTMLInputElement;
  const offered = () => within(fan().getByRole('group', { name: 'Items Ember Fan could need' })).getAllByRole('button').map((b) => b.textContent);
  const needs = (last: () => Needing) => last().items!.list!.find((i) => i.id === 'fan')!.values!.materials;
  const spellsTab = () => within(within(screen.getByRole('region', { name: 'Item types' })).getByRole('group', { name: 'The item types' })).getByRole('button', { name: 'SPELLS' });
  const openFan = async () => {
    const last = open(NEEDING, 'ITEMS') as unknown as () => Needing;
    await userEvent.click(listed('Ember Fan'));
    return last;
  };

  it('the column on TYPES says what it is; the preset SPELL has MATERIALS', async () => {
    open(NEEDING);
    await userEvent.click(spellsTab());
    const spells = within(screen.getByRole('region', { name: 'SPELLS type' }));
    expect(within(spells.getByTestId('column-spells-materials')).getByText('PICKED ON EACH · CARRIED OR NOT, SHOWN · NEVER STOPS ANYTHING')).toBeTruthy();
  });

  it('the box finds the game\'s other items as it is typed into; one clicked is needed, once, x1', async () => {
    const last = await openFan();
    expect(fan().getByText('NOTHING NEEDED')).toBeTruthy();
    await userEvent.click(box());
    // Itself is never offered.
    expect(offered()).toEqual(['Sulfur Pinch', 'Chalk', 'Silver Mirror']);
    await userEvent.type(box(), 'cha');
    // And (9d6d2b) a name no item has, to make.
    expect(offered()).toEqual(['Chalk', '+ MAKE IT: CHA']);
    fireEvent.mouseDown(within(fan().getByRole('group', { name: 'Items Ember Fan could need' })).getByRole('button', { name: 'Chalk' }));
    expect(needs(last)).toEqual([{ item: 'chalk', count: 1 }]);
    expect(box().value).toBe('');
    await userEvent.click(box());
    expect(offered()).toEqual(['Sulfur Pinch', 'Silver Mirror']);
    // Enter takes the first found.
    await userEvent.type(box(), 'sul{Enter}');
    expect(needs(last)).toEqual([{ item: 'chalk', count: 1 }, { item: 'sulfur', count: 1 }]);
    await userEvent.type(box(), 'zzz');
    expect(offered()).toEqual(['+ MAKE IT: ZZZ']);
  });

  it('a chip\'s count, USED on and off, and × taking it off, the last leaving nothing', async () => {
    const last = await openFan();
    await userEvent.click(box());
    await userEvent.type(box(), 'Sulfur{Enter}');
    const group = () => within(fan().getByRole('group', { name: 'Ember Fan needs' }));
    fireEvent.change(group().getByRole('spinbutton', { name: 'How many Sulfur Pinch' }), { target: { value: '3' } });
    expect(needs(last)).toEqual([{ item: 'sulfur', count: 3 }]);
    // Out of 1 to 99 is left as it was.
    fireEvent.change(group().getByRole('spinbutton', { name: 'How many Sulfur Pinch' }), { target: { value: '0' } });
    fireEvent.change(group().getByRole('spinbutton', { name: 'How many Sulfur Pinch' }), { target: { value: '100' } });
    expect(needs(last)).toEqual([{ item: 'sulfur', count: 3 }]);
    const used = () => group().getByRole('button', { name: 'Sulfur Pinch: used by each use' });
    expect(used().getAttribute('aria-pressed')).toBe('false');
    await userEvent.click(used());
    expect(needs(last)).toEqual([{ item: 'sulfur', count: 3, used: true }]);
    expect(used().getAttribute('aria-pressed')).toBe('true');
    await userEvent.click(used());
    expect(needs(last)).toEqual([{ item: 'sulfur', count: 3 }]);
    await userEvent.click(group().getByRole('button', { name: 'Ember Fan no longer needs Sulfur Pinch' }));
    expect(last().items!.list!.find((i) => i.id === 'fan')!.values).not.toHaveProperty('materials');
  });

  it('at most 10: the box says so and takes no more', async () => {
    const many = { ...NEEDING, items: { ...(NEEDING as unknown as { items: object }).items,
      list: [{ id: 'fan', label: 'Ember Fan', type: 'spells', values: { materials: Array.from({ length: 10 }, (_, k) => ({ item: `i${k}`, count: 1 })) } },
        ...Array.from({ length: 11 }, (_, k) => ({ id: `i${k}`, label: `Thing ${k}`, type: 'gear' }))] } } as unknown as Definition;
    open(many, 'ITEMS');
    await userEvent.click(listed('Ember Fan'));
    expect(box().disabled).toBe(true);
    expect(box().placeholder).toBe('AT MOST 10');
  });

  it('deleting an item takes it off what needed it', async () => {
    const start = { ...NEEDING, items: { ...(NEEDING as unknown as { items: { list: object[] } }).items,
      list: (NEEDING as unknown as { items: { list: { id: string }[] } }).items.list.map((i) => (i.id === 'fan' ? { ...i, values: { level: 1, materials: [{ item: 'chalk', count: 2 }, { item: 'sulfur', count: 1 }] } } : i)) } } as unknown as Definition;
    const last = open(start, 'ITEMS') as unknown as () => Needing;
    await userEvent.click(listed('Chalk'));
    const chalk = within(screen.getByRole('region', { name: 'Chalk item' }));
    await userEvent.click(chalk.getByRole('button', { name: 'DELETE ITEM' }));
    await userEvent.click(chalk.getByRole('button', { name: 'DELETE' }));
    expect(needs(last)).toEqual([{ item: 'sulfur', count: 1 }]);
  });

  it('ON THE SHEET says them by name', async () => {
    const start = { ...NEEDING, items: { ...(NEEDING as unknown as { items: { list: object[] } }).items,
      list: (NEEDING as unknown as { items: { list: { id: string }[] } }).items.list.map((i) => (i.id === 'fan' ? { ...i, values: { level: 1, materials: [{ item: 'sulfur', count: 1, used: true }] } } : i)) } } as unknown as Definition;
    open(start);
    await userEvent.click(spellsTab());
    expect(within(screen.getByRole('group', { name: 'SPELLS on the sheet' })).getByText('Sulfur Pinch ×1 · USED')).toBeTruthy();
  });
});

describe('+ MAKE IT and ✎ under a spell (9d6d2b; approved mockup material-components, answer 4)', () => {
  type Needing = { items?: { list?: { id: string; label: string; type?: string; values?: Record<string, unknown> }[] } };
  const NEEDING = { ...WORN, items: {
    types: [
      { id: 'gear', label: 'GEAR', one: 'Gear', columns: [{ id: 'weight', label: 'WEIGHT', kind: 'number' }] },
      { id: 'tools', label: 'TOOLS', one: 'Tool', columns: [] },
      { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'materials', label: 'MATERIALS', kind: 'items' }] },
    ],
    list: [
      { id: 'fan', label: 'Ember Fan', type: 'spells', values: { materials: [{ item: 'chalk', count: 2 }] } },
      { id: 'chalk', label: 'Chalk', type: 'gear' },
    ],
  } } as unknown as Definition;
  const fan = () => within(screen.getByRole('region', { name: 'Ember Fan item' }));
  const box = () => fan().getByRole('textbox', { name: 'Ember Fan: add an item it needs' }) as HTMLInputElement;
  const openFan = async () => {
    const last = open(NEEDING, 'ITEMS') as unknown as () => Needing;
    await userEvent.click(listed('Ember Fan'));
    return last;
  };
  const made = (last: () => Needing) => last()?.items?.list?.find((i) => i.label === 'Phoenix Ash');

  it('a name no item has: + MAKE IT makes it, needs it, and opens it here, its name ready to type over', async () => {
    const last = await openFan();
    await userEvent.click(box());
    await userEvent.type(box(), 'Phoenix Ash');
    fireEvent.mouseDown(fan().getByRole('button', { name: 'Make Phoenix Ash and need it' }));
    const ash = made(last)!;
    expect(ash).toMatchObject({ type: 'gear', in_shops: true });
    expect(last().items!.list!.find((i) => i.id === 'fan')!.values!.materials).toEqual([{ item: 'chalk', count: 2 }, { item: ash.id, count: 1 }]);
    const here = within(fan().getByRole('region', { name: 'Phoenix Ash, opened here' }));
    expect(here.getByText('NEW ITEM · MADE AND NEEDED BY EMBER FAN')).toBeTruthy();
    // The ITEMS page's own item, every field: its PRICE asked for.
    const panel = within(here.getByRole('region', { name: 'Phoenix Ash item' }));
    expect(panel.getByLabelText('PRICE')).toBeTruthy();
    expect(document.activeElement).toBe(panel.getByDisplayValue('Phoenix Ash'));
    // It is in the list on the left, under its type.
    expect(listed('Phoenix Ash')).toBeTruthy();
  });

  it('its TYPE changed here moves it; DONE folds it, still made', async () => {
    const last = await openFan();
    await userEvent.type(box(), 'Phoenix Ash');
    fireEvent.mouseDown(fan().getByRole('button', { name: 'Make Phoenix Ash and need it' }));
    const panel = within(within(fan().getByRole('region', { name: 'Phoenix Ash, opened here' })).getByRole('region', { name: 'Phoenix Ash item' }));
    fireEvent.change(panel.getByLabelText('TYPE', { selector: `#item-${made(last)!.id}-type` }), { target: { value: 'tools' } });
    expect(made(last)!.type).toBe('tools');
    await userEvent.click(fan().getByRole('button', { name: 'DONE' }));
    expect(fan().queryByRole('region', { name: 'Phoenix Ash, opened here' })).toBeNull();
    expect(made(last)).toBeTruthy();
  });

  it('TAKE IT BACK unmakes it: gone from ITEMS and from the spell', async () => {
    const last = await openFan();
    await userEvent.type(box(), 'Phoenix Ash');
    fireEvent.mouseDown(fan().getByRole('button', { name: 'Make Phoenix Ash and need it' }));
    await userEvent.click(fan().getByRole('button', { name: 'TAKE IT BACK' }));
    expect(made(last)).toBeUndefined();
    expect(last().items!.list!.find((i) => i.id === 'fan')!.values!.materials).toEqual([{ item: 'chalk', count: 2 }]);
    expect(fan().queryByRole('region', { name: 'Phoenix Ash, opened here' })).toBeNull();
  });

  it('a name an item has offers no + MAKE IT; Enter never makes one', async () => {
    const last = await openFan();
    await userEvent.type(box(), 'ember fan');
    expect(fan().queryByRole('button', { name: /^Make / })).toBeNull();
    await userEvent.clear(box());
    await userEvent.type(box(), 'Phoenix Ash{Enter}');
    expect(made(last)).toBeUndefined();
  });

  it('✎ opens an item it needs here, saying a change is a change everywhere; no TAKE IT BACK, nothing opens inside it', async () => {
    const last = await openFan();
    await userEvent.click(within(fan().getByRole('group', { name: 'Ember Fan needs' })).getByRole('button', { name: 'Open Chalk here' }));
    const here = within(fan().getByRole('region', { name: 'Chalk, opened here' }));
    expect(here.getByText('CHALK · A CHANGE HERE IS A CHANGE WHEREVER IT IS USED')).toBeTruthy();
    expect(here.queryByRole('button', { name: 'TAKE IT BACK' })).toBeNull();
    fireEvent.change(here.getByDisplayValue('Chalk'), { target: { value: 'White Chalk' } });
    expect(last().items!.list!.find((i) => i.id === 'chalk')!.label).toBe('White Chalk');
    await userEvent.click(here.getByRole('button', { name: 'DONE' }));
    expect(fan().queryByRole('region', { name: /opened here/ })).toBeNull();
  });

  it('an item opened here offers no + MAKE IT or ✎ of its own', async () => {
    const twice = { ...NEEDING, items: { ...(NEEDING as unknown as { items: { list: object[] } }).items, list: [
      { id: 'fan', label: 'Ember Fan', type: 'spells', values: { materials: [{ item: 'blink', count: 1 }] } },
      { id: 'blink', label: 'Blink Step', type: 'spells', values: { materials: [{ item: 'chalk', count: 1 }] } },
      { id: 'chalk', label: 'Chalk', type: 'gear' },
    ] } } as unknown as Definition;
    open(twice, 'ITEMS');
    await userEvent.click(listed('Ember Fan'));
    await userEvent.click(within(fan().getByRole('group', { name: 'Ember Fan needs' })).getByRole('button', { name: 'Open Blink Step here' }));
    const inner = within(within(fan().getByRole('region', { name: 'Blink Step, opened here' })).getByRole('region', { name: 'Blink Step item' }));
    expect(inner.queryByRole('button', { name: 'Open Chalk here' })).toBeNull();
    await userEvent.type(inner.getByRole('textbox', { name: 'Blink Step: add an item it needs' }), 'Phoenix');
    expect(inner.queryByRole('button', { name: /^Make / })).toBeNull();
    expect(inner.getByText('No item is called that.')).toBeTruthy();
  });
});

describe('BUY BACK (9d3e; approved mockup spells-in-shops)', () => {
  const start = { ...WORN, items: { types: [{ id: 'gear', label: 'GEAR', one: 'Gear', columns: [] }, { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [] }],
    list: [{ id: 'dart', label: 'Dart', type: 'spells', price: 5 }] } } as unknown as Definition;
  type Kept = () => { items?: { types?: Record<string, unknown>[]; list?: Record<string, unknown>[] } };
  it('on a type: spells off to start, the rest on; put back as it starts, nothing stored', async () => {
    const last = open(start) as unknown as Kept;
    const sw = () => screen.getByRole('switch', { name: /^Shops buy .* back$/ });
    expect(sw().getAttribute('aria-checked')).toBe('true');
    await userEvent.click(sw());
    expect(last().items!.types![0].buy_back).toBe(false);
    await userEvent.click(sw());
    expect(last().items!.types![0]).not.toHaveProperty('buy_back');
    cleanup();
    const spells = open({ ...start, items: { ...(start.items as object), types: [(start.items as { types: object[] }).types[1]] } } as unknown as Definition) as unknown as Kept;
    expect(sw().getAttribute('aria-checked')).toBe('false');
    await userEvent.click(sw());
    expect(spells().items!.types![0].buy_back).toBe(true);
  });

  it('on an item: as its type, or its own', async () => {
    const last = open(start, 'ITEMS') as unknown as Kept;
    const back = within(screen.getByRole('group', { name: 'Dart bought back' }));
    expect(back.getByRole('button', { name: 'AS ITS TYPE' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('SPELLS: not bought back')).toBeTruthy();
    await userEvent.click(back.getByRole('button', { name: 'YES' }));
    expect(last().items!.list![0].buy_back).toBe(true);
    await userEvent.click(back.getByRole('button', { name: 'NO' }));
    expect(last().items!.list![0].buy_back).toBe(false);
    await userEvent.click(back.getByRole('button', { name: 'AS ITS TYPE' }));
    expect(last().items!.list![0]).not.toHaveProperty('buy_back');
  });
});

describe('ATTACKS (approved mockup weapon-animations, section 3)', () => {
  const HIT = { id: 'hit', label: 'HIT', kind: 'dice' };
  const game = (type: object = {}, item: object = {}) => ({ ...WORN,
    items: { types: [{ id: 'arms', label: 'ARMS', one: 'Arm', columns: [HIT], ...type }], list: [{ id: 'knife', label: 'Knife', type: 'arms', ...item }] } }) as unknown as Definition;
  type Kept = () => { items: { types: Record<string, unknown>[]; list: Record<string, unknown>[] } };
  const pressed = () => within(screen.getByRole('group', { name: 'How ARMS attack' })).getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent);

  it('on a type that can attack: as it starts, then as picked', async () => {
    open(game({ columns: [{ id: 'weight', label: 'WEIGHT', kind: 'number' }] }));
    expect(screen.queryByRole('group', { name: 'How ARMS attack' })).toBeNull();
    cleanup();
    open(game({ columns: [HIT, { id: 'ammo', label: 'AMMO', kind: 'count' }] }));
    expect(pressed()).toEqual(['RANGED']);
    cleanup();
    const last = open(game()) as unknown as Kept;
    expect(pressed()).toEqual(['MELEE']);
    await userEvent.click(screen.getByRole('button', { name: 'RANGED' }));
    expect(last().items.types[0].attacks).toBe('ranged');
    expect(pressed()).toEqual(['RANGED']);
  });

  it('ANIMATION on a type: as its way starts, any of the twelve picked, and the start picked again stores nothing; its PREVIEW follows', async () => {
    const last = open(game({ columns: [HIT, { id: 'damage', label: 'DAMAGE', kind: 'damage', usual: 'fire' }] })) as unknown as Kept;
    const box = () => screen.getByRole('combobox', { name: 'ANIMATION' }) as HTMLSelectElement;
    expect([box().value, box().options.length]).toEqual(['slash', 12]);
    expect(screen.getByRole('button', { name: 'Play SLASH for ARMS' })).toBeTruthy();
    // Turned RANGED, unpicked: SHOT.
    await userEvent.click(screen.getByRole('button', { name: 'RANGED' }));
    expect(box().value).toBe('shot');
    await userEvent.selectOptions(box(), 'BLAST');
    expect(last().items.types[0].animation).toBe('blast');
    expect(screen.getByRole('img', { name: 'BLAST preview' })).toBeTruthy();
    // Picked: kept when it is turned back.
    await userEvent.click(screen.getByRole('button', { name: 'MELEE' }));
    expect(box().value).toBe('blast');
    await userEvent.selectOptions(box(), 'SLASH');
    expect(last().items.types[0]).not.toHaveProperty('animation');
  });

  it('ANIMATION on an item: AS ITS TYPE, its own, or as its way starts where it attacks the other way', async () => {
    const last = open(game({ animation: 'smash' })) as unknown as Kept;
    await userEvent.click(screen.getByRole('tab', { name: 'ITEMS' }));
    await userEvent.click(within(screen.getByRole('region', { name: 'Items' })).getByRole('button', { name: /^Knife/i }));
    const box = () => screen.getByRole('combobox', { name: 'ANIMATION' }) as HTMLSelectElement;
    expect([box().options[0].textContent, box().options.length]).toEqual(['AS ITS TYPE: SMASH', 13]);
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'ATTACKS' }), 'RANGED');
    expect(box().options[0].textContent).toBe('AS RANGED STARTS: SHOT');
    expect(screen.getByRole('button', { name: 'Play SHOT for Knife' })).toBeTruthy();
    await userEvent.selectOptions(box(), 'ICE STRIKE');
    expect(last().items.list[0].animation).toBe('ice');
    expect(screen.getByRole('button', { name: 'Play ICE STRIKE for Knife' })).toBeTruthy();
    await userEvent.selectOptions(box(), 'AS RANGED STARTS: SHOT');
    expect(last().items.list[0]).not.toHaveProperty('animation');
  });

  it('CRITICAL ON, only where the game\'s critical is a face: its own over the game\'s; one left behind shown to be cleared', async () => {
    const knife = async (more: object) => {
      const last = open({ ...game({ attacks: 'melee' }), ...more } as never) as unknown as Kept;
      await userEvent.click(screen.getByRole('tab', { name: 'ITEMS' }));
      await userEvent.click(within(screen.getByRole('region', { name: 'Items' })).getByRole('button', { name: /^Knife/i }));
      return last;
    };
    const box = () => screen.queryByRole('textbox', { name: 'Knife critical on' }) as HTMLInputElement | null;
    await knife({});
    expect(box()).toBeNull();
    cleanup();
    const last = await knife({ damage: { critical: { is: 'face', at: '19' } } });
    expect(box()!.placeholder).toBe('the game\'s: 19');
    await userEvent.type(box()!, '18');
    expect((last().items.list[0] as { critical?: string }).critical).toBe('18');
    await userEvent.clear(box()!);
    expect(last().items.list[0]).not.toHaveProperty('critical');
  });

  it('ARMOR COUNTS, only where the game\'s armor stops some of a hit: IN FULL to start, what HALF comes to said beside it; one left behind shown to be cleared', async () => {
    const knife = async (more: object, item: object = {}) => {
      const last = open({ ...game({ columns: [HIT, { id: 'harm', label: 'DAMAGE', kind: 'damage' }] }, item), stats: [{ id: 'main', label: 'MAIN', stats: [{ id: 'tough', label: 'Tough' }] }], ...more } as never) as unknown as Kept;
      await userEvent.click(screen.getByRole('tab', { name: 'ITEMS' }));
      await userEvent.click(within(screen.getByRole('region', { name: 'Items' })).getByRole('button', { name: /^Knife/i }));
      return last;
    };
    const box = () => screen.queryByRole('combobox', { name: 'ARMOR COUNTS' }) as HTMLSelectElement | null;
    await knife({});
    expect(box()).toBeNull();
    cleanup();
    const last = await knife({ damage: { armor: { is: 'tough' } } });
    expect([...box()!.options].map((o) => o.textContent)).toEqual(['IN FULL', 'HALF, ROUNDED UP', 'NOT AT ALL']);
    await userEvent.selectOptions(box()!, 'HALF, ROUNDED UP');
    expect((last().items.list[0] as { armor_counts?: string }).armor_counts).toBe('half');
    expect(screen.getByText('Armor that would stop 11 stops 6 of a hit with this.')).toBeTruthy();
    await userEvent.selectOptions(box()!, 'IN FULL');
    expect(last().items.list[0]).not.toHaveProperty('armor_counts');
    cleanup();
    await knife({}, { armor_counts: 'none' });
    expect(box()!.value).toBe('none');
  });

  it('on an item: AS ITS TYPE, or its own', async () => {
    const last = open(game({ attacks: 'ranged' })) as unknown as Kept;
    await userEvent.click(screen.getByRole('tab', { name: 'ITEMS' }));
    await userEvent.click(within(screen.getByRole('region', { name: 'Items' })).getByRole('button', { name: /^Knife/i }));
    const box = screen.getByRole('combobox', { name: 'ATTACKS' }) as HTMLSelectElement;
    expect([...box.options].map((o) => o.textContent)).toEqual(['AS ITS TYPE: RANGED', 'MELEE', 'RANGED']);
    await userEvent.selectOptions(box, 'MELEE');
    expect(last().items.list[0].attacks).toBe('melee');
    await userEvent.selectOptions(box, 'AS ITS TYPE: RANGED');
    expect(last().items.list[0]).not.toHaveProperty('attacks');
  });
});

describe('TAKES (approved mockup actions-tab, section 2)', () => {
  const game = (more: object = {}) => ({ ...WORN, action_kinds: { list: [{ id: 'action', label: 'ACTION' }, { id: 'bonus', label: 'Bonus Action' }], ...more },
    items: { types: [{ id: 'arms', label: 'ARMS', one: 'Arm', columns: [] }], list: [{ id: 'knife', label: 'Knife', type: 'arms' }] } }) as unknown as Definition;
  type Kept = () => { items: { types: Record<string, unknown>[]; list: Record<string, unknown>[] } };
  const takes = () => screen.getByRole('combobox', { name: 'TAKES' }) as HTMLSelectElement;
  const offered = () => [...takes().options].map((o) => o.textContent);

  it('asked on a type only while the game\'s kinds are on; NONE to start, and nothing stored for it', async () => {
    open(game({ on: false }));
    expect(screen.queryByRole('combobox', { name: 'TAKES' })).toBeNull();
    cleanup();
    const last = open(game()) as unknown as Kept;
    expect(offered()).toEqual(['NONE', 'ACTION', 'BONUS ACTION']);
    expect(takes().value).toBe('');
    await userEvent.selectOptions(takes(), 'BONUS ACTION');
    expect(last().items.types[0].takes).toBe('bonus');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'ARMS: how many it takes' }), '3');
    expect(last().items.types[0].takes).toEqual({ kind: 'bonus', count: 3 });
    // Another kind keeps how many.
    await userEvent.selectOptions(takes(), 'ACTION');
    expect(last().items.types[0].takes).toEqual({ kind: 'action', count: 3 });
    await userEvent.selectOptions(takes(), 'NONE');
    expect(last().items.types[0]).not.toHaveProperty('takes');
    expect(screen.queryByRole('combobox', { name: 'ARMS: how many it takes' })).toBeNull();
  });

  it('RELOAD TAKES, asked only of a COUNT that reloads, for the whole type', async () => {
    const guns = game() as unknown as { items: { types: object[] } };
    guns.items.types = [{ id: 'arms', label: 'ARMS', one: 'Arm', columns: [{ id: 'ammo', label: 'AMMO', kind: 'count' }] }];
    const last = open(guns as unknown as Definition) as unknown as Kept;
    const reload = () => screen.queryByRole('combobox', { name: 'AMMO: reload takes' }) as HTMLSelectElement;
    expect(reload()).toBeNull();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'AMMO: reload from an item' }), 'Knife');
    expect([...reload().options].map((o) => o.textContent)).toEqual(['NONE', 'ACTION', 'BONUS ACTION']);
    await userEvent.selectOptions(reload(), 'BONUS ACTION');
    expect((last().items.types[0].columns as object[])[0]).toEqual({ id: 'ammo', label: 'AMMO', kind: 'count', reload: ['knife'], reload_takes: 'bonus' });
    await userEvent.click(screen.getByRole('button', { name: 'AMMO no longer reloads from Knife' }));
    expect(reload()).toBeNull();
    expect((last().items.types[0].columns as object[])[0]).not.toHaveProperty('reload_takes');
    cleanup();
    open({ ...guns, action_kinds: { on: false, list: [{ id: 'a', label: 'A' }] }, items: { ...guns.items, types: [{ id: 'arms', label: 'ARMS', columns: [{ id: 'ammo', label: 'AMMO', kind: 'count', reload: ['knife'] }] }] } } as unknown as Definition);
    expect(reload()).toBeNull();
  });

  it('on an item: as its type, its own, or NONE where its type takes one', async () => {
    open(game(), 'ITEMS');
    expect(offered()).toEqual(['NONE', 'ACTION', 'BONUS ACTION']);
    cleanup();
    const def = game() as unknown as { items: { types: object[]; list: object[] } };
    def.items.types = [{ ...def.items.types[0], takes: { kind: 'bonus', count: 2 } }];
    const last = open(def as unknown as Definition, 'ITEMS') as unknown as Kept;
    expect(offered()).toEqual(['AS ITS TYPE: BONUS ACTION X2', 'NONE', 'ACTION', 'BONUS ACTION']);
    await userEvent.selectOptions(takes(), 'NONE');
    expect(last().items.list[0].takes).toBe('none');
    expect(screen.queryByRole('combobox', { name: 'Knife: how many it takes' })).toBeNull();
    await userEvent.selectOptions(takes(), 'ACTION');
    expect(last().items.list[0].takes).toBe('action');
    await userEvent.selectOptions(takes(), 'AS ITS TYPE: BONUS ACTION X2');
    expect(last().items.list[0]).not.toHaveProperty('takes');
    cleanup();
    // Its type takes nothing any more, and it still says NONE: shown as it is.
    const said = game() as unknown as { items: { list: object[] } };
    said.items.list = [{ ...said.items.list[0], takes: 'none' }];
    open(said as unknown as Definition, 'ITEMS');
    expect(takes().selectedOptions[0].textContent).toBe('NONE, WHATEVER ITS TYPE SAYS');
  });
});

describe('HEALING on ITEMS (2026-12-15; approved mockup healing-spells)', () => {
  it('its column says who is set on each; on the item, its dice and ONE, EACH or SPLIT', async () => {
    const start = { ...WORN, items: { types: [{ id: 'potions', label: 'POTIONS', one: 'Potion', columns: [{ id: 'healing', label: 'HEALING', kind: 'heal' }, { id: 'more', label: 'MORE', kind: 'heal' }] }],
      list: [{ id: 'salve', label: 'Salve', type: 'potions', values: { healing: '2d4 + 2' } }] } } as unknown as Definition;
    open(start);
    expect(within(screen.getByTestId('column-potions-healing')).getByText('WHO IT HEALS IS SET ON EACH')).toBeTruthy();
    cleanup();
    const last = open(start, 'ITEMS') as unknown as () => { items?: { list?: Record<string, unknown>[] } };
    const item = within(screen.getByRole('region', { name: 'Salve item' }));
    expect((item.getByRole('textbox', { name: 'Salve HEALING' }) as HTMLInputElement).value).toBe('2d4 + 2');
    // Once for the item, however many HEALING columns it has.
    const heals = within(item.getByRole('group', { name: 'Salve heals' }));
    const pressed = () => heals.getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent);
    expect(pressed()).toEqual(['ONE']);
    await userEvent.click(heals.getByRole('button', { name: 'SPLIT BETWEEN THEM' }));
    expect(last().items!.list![0].heals).toBe('split');
    expect(pressed()).toEqual(['SPLIT BETWEEN THEM']);
    expect(item.getByText(/never more in all than was rolled/)).toBeTruthy();
    await userEvent.click(heals.getByRole('button', { name: 'ONE' }));
    expect(last().items!.list![0]).not.toHaveProperty('heals');
  });
});

describe('a spell\'s hit and DC from its caster\'s class (9d6e2b; approved mockup class-spell-hit, all A)', () => {
  type Said = { items?: { list?: Record<string, unknown>[] } };
  const SPELLS = (dart: object = {}) => ({ ...WORN,
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage', features: [
      { id: 'arcana', label: 'Arcana', pool: { name: 'SLOTS', shape: 'level', levels: { 1: '2' }, hit: '1d20 + 5', dc: '13' } }] }] }],
    items: {
      types: [
        { id: 'gear', label: 'GEAR', one: 'Gear', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'save', label: 'SAVE', kind: 'text' }] },
        { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'classes', label: 'CLASSES', kind: 'classes' }, { id: 'save', label: 'SAVE', kind: 'text' }] },
      ],
      list: [{ id: 'dart', label: 'Dart', type: 'spells', ...dart }],
    } }) as unknown as Definition;
  const dart = () => within(screen.getByRole('region', { name: 'Dart item' }));
  const sw = (name: string) => dart().getByRole('switch', { name: `Dart ${name}` }) as HTMLButtonElement;
  const on = (name: string) => sw(name).getAttribute('aria-checked');
  const box = (name: string) => dart().getByRole('textbox', { name: `Dart ${name}` }) as HTMLInputElement;
  const start = (d?: object) => { const last = open(SPELLS(d), 'ITEMS') as unknown as () => Said; return () => last().items!.list![0]; };
  const hitSaid = () => dart().getByRole('status', { name: 'Dart: its hit in words' }).textContent;

  it('both off to start, their boxes held; CLASS HIT with a MODIFIER typed +8; OWN HIT on turns it off and opens its box', async () => {
    const item = start();
    expect([on('CLASS HIT'), on('OWN HIT'), box('MODIFIER').disabled, box('HIT').disabled]).toEqual(['false', 'false', true, true]);
    expect(hitSaid()).toBe('No HIT: CAST rolls its damage only, as a save spell does.');
    await userEvent.click(sw('CLASS HIT'));
    expect(item().spell_hit).toEqual({ from: 'class' });
    expect([on('CLASS HIT'), on('OWN HIT'), box('MODIFIER').disabled, box('HIT').disabled]).toEqual(['true', 'false', false, true]);
    await userEvent.type(box('MODIFIER'), '+8x');
    expect(item().spell_hit).toEqual({ from: 'class', mod: 8 });
    expect(hitSaid()).toBe('Its caster\'s class\'s SPELL HIT + 8: MAGE 1d20 + 5 + 8.');
    await userEvent.click(sw('OWN HIT'));
    expect(item().spell_hit).toEqual({ from: 'own' });
    expect([on('CLASS HIT'), on('OWN HIT')]).toEqual(['false', 'true']);
    expect([box('MODIFIER').disabled, box('MODIFIER').value, box('HIT').disabled]).toEqual([true, '+8', false]);
    expect(hitSaid()).toContain('Write its HIT, or switch OWN HIT off.');
    fireEvent.change(box('HIT'), { target: { value: '1d20 + 9' } });
    expect(item()).toMatchObject({ spell_hit: { from: 'own' }, values: { hit: '1d20 + 9' } });
    // The class's again, its +8 back, the formula kept but held.
    await userEvent.click(sw('CLASS HIT'));
    expect(item()).toMatchObject({ spell_hit: { from: 'class', mod: 8 }, values: { hit: '1d20 + 9' } });
    expect([box('HIT').disabled, box('HIT').value]).toEqual([true, '1d20 + 9']);
    await userEvent.click(sw('CLASS HIT'));
    expect(item()).toMatchObject({ spell_hit: { from: 'none' }, values: { hit: '1d20 + 9' } });
    // OWN HIT from neither, and off to neither.
    await userEvent.click(sw('OWN HIT'));
    expect(item().spell_hit).toEqual({ from: 'own' });
    await userEvent.click(sw('OWN HIT'));
    expect(item()).toMatchObject({ spell_hit: { from: 'none' }, values: { hit: '1d20 + 9' } });
    expect([on('CLASS HIT'), on('OWN HIT')]).toEqual(['false', 'false']);
  });

  it('a HIT typed before stays its OWN, on; emptied while on, it stays on', () => {
    const item = start({ values: { hit: '1d20 + 8' } });
    expect([on('CLASS HIT'), on('OWN HIT'), box('HIT').disabled]).toEqual(['false', 'true', false]);
    fireEvent.change(box('HIT'), { target: { value: '' } });
    expect(item().spell_hit).toEqual({ from: 'own' });
    expect(sw('OWN HIT').getAttribute('aria-checked')).toBe('true');
  });

  it('the MODIFIER down, its sign typed alone on the way, and shown with it once left', async () => {
    const item = start({ spell_hit: { from: 'class' } });
    await userEvent.type(box('MODIFIER'), '-');
    expect([box('MODIFIER').value, item().spell_hit]).toEqual(['-', { from: 'class' }]);
    await userEvent.type(box('MODIFIER'), '2');
    expect(item().spell_hit).toEqual({ from: 'class', mod: -2 });
    await userEvent.clear(box('MODIFIER'));
    await userEvent.type(box('MODIFIER'), '3');
    await userEvent.tab();
    expect(box('MODIFIER').value).toBe('+3');
  });

  it('a SAVE written brings CLASS DC; DC MODIFIER, OWN DC and back, and both off', async () => {
    const item = start();
    expect(dart().queryByRole('switch', { name: 'Dart CLASS DC' })).toBeNull();
    await userEvent.type(dart().getByLabelText('SAVE'), 'MIGHT');
    expect(item()).toMatchObject({ values: { save: 'MIGHT' }, spell_dc: { from: 'class' } });
    expect([on('CLASS DC'), on('OWN DC')]).toEqual(['true', 'false']);
    await userEvent.type(box('DC MODIFIER'), '1');
    expect(item().spell_dc).toEqual({ from: 'class', mod: 1 });
    expect(dart().getByRole('status', { name: 'Dart: its DC in words' }).textContent).toBe('Its caster\'s class\'s SAVE DC + 1: MAGE 13 + 1.');
    expect(box('own DC').disabled).toBe(true);
    await userEvent.click(sw('OWN DC'));
    fireEvent.change(box('own DC'), { target: { value: '8 + 7' } });
    expect(item().spell_dc).toEqual({ from: 'own', formula: '8 + 7' });
    expect([on('CLASS DC'), on('OWN DC'), box('DC MODIFIER').disabled]).toEqual(['false', 'true', true]);
    await userEvent.click(sw('CLASS DC'));
    expect(item().spell_dc).toEqual({ from: 'class', mod: 1 });
    expect(box('own DC').value).toBe('8 + 7');
    await userEvent.click(sw('CLASS DC'));
    expect(item()).not.toHaveProperty('spell_dc');
    expect([box('DC MODIFIER').disabled, box('own DC').disabled]).toEqual([true, true]);
    await userEvent.click(sw('OWN DC'));
    expect(item().spell_dc).toEqual({ from: 'own', formula: '8 + 7' });
    await userEvent.click(sw('OWN DC'));
    expect(item()).not.toHaveProperty('spell_dc');
  });

  it('on a spell only, each with its "?"; a thing with a HIT and a SAVE has its boxes as they were', () => {
    start();
    for (const k of ['items.spellHit', 'items.spellDc'] as (keyof typeof HINTS)[]) expect(dart().getByRole('note', { name: HINTS[k] })).toBeTruthy();
    cleanup();
    start({ type: 'gear' });
    expect(dart().queryByRole('switch', { name: 'Dart CLASS HIT' })).toBeNull();
    expect(box('HIT').disabled).toBe(false);
    expect(dart().getByLabelText('SAVE')).toBeTruthy();
  });
});
