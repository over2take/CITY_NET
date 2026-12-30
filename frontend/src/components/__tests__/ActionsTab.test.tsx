import React, { useState } from 'react';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, within, fireEvent, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { SheetRenderer } from '../SheetRenderer';
import { forgetConditionLists } from '../../hooks/useConditionList';
import type { SheetTemplate, SheetData } from '../../sheets/types';

/**
 * The sheet's ACTIONS tab (approved mockup docs/mockups/actions-tab.html, 2026-12-16), through SheetRenderer, which every sheet is drawn
 * by: its bands, the buttons asking what GEAR's and CHOICES' do, and what each viewer may press.
 */
beforeEach(() => localStorage.clear());
afterEach(cleanup);

const TEMPLATE = {
  id: 'sys_0123456789abcdef', name: 'Acts', tabs: ['CHARACTER', 'STATS', 'GEAR'], opens: 'STATS', header: { nameField: 'name' },
  actions: { kinds: [{ id: 'action', label: 'Action', color: '#ffcc00' }, { id: 'bonus', label: 'Bonus Action', color: '#33bbff' }], moves: [{ id: 'dodge', label: 'Dodge', text: 'Duck.', takes: { kind: 'action', count: 1 } }, { id: 'shout', label: 'Shout' }] },
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', picks: 1, again: false, levelled: true, options: [{ id: 'fighter', label: 'Fighter', features: [
    { id: 'wind', label: 'Second Wind', text: 'Breathe.', uses: { refill: 'Short rest' }, takes: { kind: 'bonus', count: 2 } },
    { id: 'mend', label: 'Mend', uses: { refill: null }, healing: { how: 'one' } }, { id: 'calm', label: 'Calm' }] }] }],
  items: { slots: [], list: [
    { id: 'pistol', label: 'Pistol', needs: 'worn', type: 'guns', features: [], values: { hit: '1d20 + 2', damage: '2d6', ammo: 6 }, takes: { kind: 'action', count: 1 } },
    { id: 'draught', label: 'Draught', needs: 'worn', type: 'potions', features: [], values: { healing: '2d4', doses: 2 }, heals: 'one' },
    { id: 'ring', label: 'Ring', needs: 'worn', type: 'potions', features: [{ id: 'flare', label: 'Flare', uses: { refill: null } }], values: {} }],
    types: [{ id: 'guns', label: 'GUNS', one: 'Gun', on_sheet: 'equipped', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'ammo', label: 'AMMO', kind: 'count', button: 'FIRE', reload: ['Rounds'], reload_takes: { kind: 'bonus', count: 1 } }] },
      { id: 'potions', label: 'POTIONS', one: 'Potion', on_sheet: 'usable', columns: [{ id: 'healing', label: 'HEALING', kind: 'heal' }, { id: 'doses', label: 'DOSES', kind: 'count' }] }] },
  sections: [{ id: 'abilities', label: 'ABILITIES', layout: 'grid', tab: 'STATS', fields: [{ id: 'might', label: 'Might', type: 'number', roll: { formula: '', label: 'Check' }, customRolls: [{ id: 'check', label: 'Check', changes: [] }] }, { id: 'wits', label: 'Wits', type: 'number' }] },
    { id: 'inventory', label: 'INVENTORY', layout: 'inventory', tab: 'GEAR', fields: [] }],
} as unknown as SheetTemplate;
const line = (name: string, type: string, more: object = {}) => ({ name, qty: 1, enc: '', bundled: false, carry: 'readied', location: '', type, ...more });
const DATA = { name: 'Wren', might: 14, inventory: JSON.stringify([line('Pistol', 'guns', { counts: { ammo: 4 } }), line('Draught', 'potions', { qty: 2 })]),
  _worked: { uses: { wind: { max: 2, spent: 0 }, mend: { max: 1, spent: 0 }, flare: { max: 1, spent: 1 } }, heals: { mend: { text: '1d8' } }, acts: ['wind'] } } as unknown as SheetData;

const open = (props: Partial<React.ComponentProps<typeof SheetRenderer>> = {}, data = DATA, template = TEMPLATE, turn = true) => {
  const calls = { onFieldChange: vi.fn(), onChoices: vi.fn(), onGearRoll: vi.fn(async () => null), onGearCount: vi.fn(async () => ({ ok: true as const, now: 1, most: 2 })), onRoll: vi.fn() };
  const Sheet = () => { const [d, setD] = useState(data);
    return <SheetRenderer template={template} data={d} {...calls} {...props} onFieldChange={(id, v) => { calls.onFieldChange(id, v); setD((was) => ({ ...was, [id]: v })); }} />; };
  render(<Sheet />);
  if (turn) fireEvent.click(screen.getByRole('button', { name: 'ACTIONS' }));
  return calls;
};
const band = (name: string) => within(screen.getByRole('region', { name: `${name} band` }));

describe('the bands', () => {
  it('in order, and each left out while it has nothing', () => {
    open();
    expect(screen.getAllByRole('region', { name: / band$/ }).map((r) => r.getAttribute('aria-label'))).toEqual(['ATTACKS band', 'ITEMS band', 'USES band', 'MOVES band', 'CHECKS band']);
    cleanup();
    open({}, { name: 'Bare' } as unknown as SheetData, { ...TEMPLATE, actions: { kinds: [], moves: [] } } as SheetTemplate);
    expect(screen.getAllByRole('region', { name: / band$/ })).toHaveLength(1);
    cleanup();
    open({ onRoll: undefined }, { name: 'Bare' } as unknown as SheetData, { ...TEMPLATE, actions: { kinds: [], moves: [] } } as SheetTemplate);
    expect(screen.getByText(/Nothing to act with yet/)).toBeTruthy();
  });

  it('only what is equipped: in hand, or worn though stowed', () => {
    const gear = (worked: object) => ({ ...DATA, inventory: JSON.stringify([line('Pistol', 'guns', { carry: 'stowed' }), line('Draught', 'potions', { carry: 'stash' }), line('Tonic', 'potions', { values: { doses: 1 } })]), _worked: worked }) as unknown as SheetData;
    open({}, gear({}));
    expect(screen.getAllByTestId(/^action-line-/).map((l) => l.dataset.testid)).toEqual(['action-line-2']);
    expect(screen.queryByRole('region', { name: 'ATTACKS band' })).toBeNull();
    cleanup();
    open({}, gear({ items: [{ id: 'pistol', needs: 'worn', worn: true }] }));
    expect(screen.getAllByTestId(/^action-line-/).map((l) => l.dataset.testid)).toEqual(['action-line-0', 'action-line-2']);
  });

  it('an NPC a player was given: whatever it carries, as they can\'t EQUIP it; never its stash', () => {
    const data = { ...DATA, inventory: JSON.stringify([line('Pistol', 'guns', { carry: 'stowed' }), line('Draught', 'potions', { carry: 'stash' })]) } as unknown as SheetData;
    open({ readOnly: true, useOnly: true }, data);
    expect(screen.getAllByTestId(/^action-line-/).map((l) => l.dataset.testid)).toEqual(['action-line-0']);
    cleanup();
    open({ readOnly: true }, data);
    expect(screen.queryByTestId('action-line-0')).toBeNull();
  });

  it('one closed stays closed, its head saying so', async () => {
    open();
    await userEvent.click(band('MOVES').getByRole('button'));
    expect(band('MOVES').queryByText('Duck.')).toBeNull();
    cleanup();
    open();
    expect(band('MOVES').getByRole('button').getAttribute('aria-expanded')).toBe('false');
    expect(band('CHECKS').getAllByRole('button')[0].getAttribute('aria-expanded')).toBe('true');
  });

  it('what each TAKES, by name and in its color; nothing said for nothing', () => {
    open();
    expect((screen.getByRole('note', { name: 'Pistol takes ACTION' }) as HTMLElement).style.color).toBe('rgb(255, 204, 0)');
    expect(screen.getByRole('note', { name: 'Reloading Pistol takes BONUS ACTION' })).toBeTruthy();
    expect(screen.getByRole('note', { name: 'Second Wind takes BONUS ACTION ×2' })).toBeTruthy();
    expect(screen.getByRole('note', { name: 'Dodge takes ACTION' })).toBeTruthy();
    expect(screen.queryByRole('note', { name: /Shout takes|Draught takes|Mend takes/ })).toBeNull();
  });
});

describe('its buttons', () => {
  it('a weapon rolls and fires by its place in the gear, and a potion used rolls its HEALING', async () => {
    const calls = open();
    await userEvent.click(screen.getByRole('button', { name: 'Roll Pistol HIT' }));
    expect(calls.onGearRoll).toHaveBeenLastCalledWith(0, 'hit');
    await userEvent.click(screen.getByRole('button', { name: 'FIRE Pistol AMMO' }));
    expect(calls.onGearCount).toHaveBeenLastCalledWith(0, 'ammo', 'spend', undefined);
    expect(calls.onGearRoll).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'USE Draught DOSES' }));
    expect(calls.onGearCount).toHaveBeenLastCalledWith(1, 'doses', 'spend', undefined);
    await vi.waitFor(() => expect(calls.onGearRoll).toHaveBeenLastCalledWith(1, 'healing'));
  });

  it('what the server says of a RELOAD is said on its line', async () => {
    open({ onGearCount: vi.fn(async () => ({ ok: false as const, error: 'No Rounds carried' })) });
    await userEvent.click(screen.getByRole('button', { name: 'Reload Pistol AMMO' }));
    expect((await within(screen.getByTestId('action-line-0')).findByRole('status')).textContent).toBe('No Rounds carried');
  });

  it('− and + on what is used up, the last asked first; a weapon has none', async () => {
    const calls = open();
    const kept = () => JSON.parse(calls.onFieldChange.mock.lastCall![1] as string).map((l: { name: string; qty: number }) => `${l.name} ${l.qty}`);
    expect(band('ATTACKS').queryByRole('button', { name: 'One fewer Pistol' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'One more Draught' }));
    expect(kept()).toEqual(['Pistol 1', 'Draught 3']);
    await userEvent.click(screen.getByRole('button', { name: 'One fewer Draught' }));
    await userEvent.click(screen.getByRole('button', { name: 'One fewer Draught' }));
    expect(kept()).toEqual(['Pistol 1', 'Draught 1']);
    await userEvent.click(screen.getByRole('button', { name: 'One fewer Draught' }));
    expect(calls.onFieldChange).toHaveBeenCalledTimes(3);
    await userEvent.click(screen.getByRole('button', { name: 'REMOVE' }));
    expect(kept()).toEqual(['Pistol 1']);
    expect(screen.queryByRole('region', { name: 'ITEMS band' })).toBeNull();
  });

  it('an item installed stays as it is; a line gone takes its question with it', async () => {
    open({}, { ...DATA, _worked: { items: [{ id: 'draught', needs: 'worn', installed: true }] } } as unknown as SheetData);
    expect(screen.queryByRole('button', { name: 'One more Draught' })).toBeNull();
    expect(screen.getByTestId('action-line-1').textContent).toContain('×2');
    cleanup();
    open({}, { ...DATA, inventory: JSON.stringify([line('Draught', 'potions'), line('Tonic', 'potions', { values: { doses: 1 } })]) } as unknown as SheetData);
    await userEvent.click(screen.getByRole('button', { name: 'One fewer Draught' }));
    await userEvent.click(screen.getByRole('button', { name: 'REMOVE' }));
    expect(screen.getByTestId('action-line-0').textContent).toContain('Tonic');
    expect(screen.queryByText('TAKE OFF THE LAST?')).toBeNull();
  });

  it('USE spends one, its boxes any; one that heals has HEAL instead; none left, held', async () => {
    const calls = open();
    await userEvent.click(screen.getByRole('button', { name: 'Use Second Wind' }));
    expect(calls.onChoices).toHaveBeenLastCalledWith({ kind: 'use', feature: 'wind', spent: 1 });
    await userEvent.click(screen.getByRole('button', { name: 'Second Wind use 2' }));
    expect(calls.onChoices).toHaveBeenLastCalledWith({ kind: 'use', feature: 'wind', spent: 2 });
    expect(screen.queryByRole('button', { name: 'Use Mend' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Heal with Mend' }));
    expect(calls.onChoices).toHaveBeenLastCalledWith({ kind: 'heal', feature: 'mend' });
    expect((screen.getByRole('button', { name: 'Use Flare' }) as HTMLButtonElement).disabled).toBe(true);
    expect(band('USES').getByRole('group', { name: 'Ring · Flare' })).toBeTruthy();
    expect(band('USES').queryByText('CALM')).toBeNull();
  });

  it('a check rolls its field, with what it reads', async () => {
    const calls = open();
    expect(band('CHECKS').getByRole('button', { name: 'Roll Might' }).textContent).toBe('MIGHT14');
    await userEvent.click(band('CHECKS').getByRole('button', { name: 'Roll Might' }));
    expect(calls.onRoll).toHaveBeenCalledWith('might', undefined, undefined);
    expect(band('CHECKS').queryByRole('button', { name: 'Roll Wits' })).toBeNull();
    cleanup();
    // With what a pick adds, as the STATS tab shows it.
    open({}, { ...DATA, _worked: { from: { might: [{ feature: 'wind', amount: 2 }] } } } as unknown as SheetData);
    expect(band('CHECKS').getByRole('button', { name: 'Roll Might' }).textContent).toBe('MIGHT16');
  });
});

describe('MELEE or RANGED on a line (the user, 2026-12-22)', () => {
  it('said on what attacks, its item\'s own over its type\'s; not on a potion', () => {
    const items = TEMPLATE.items!;
    const guns = { ...items.types![0], attacks: 'ranged' as const };
    const said = (own: object) => {
      open({}, DATA, { ...TEMPLATE, items: { ...items, types: [guns, ...items.types!.slice(1)], list: [{ ...items.list[0], ...own }, ...items.list.slice(1)] } } as unknown as SheetTemplate);
      const notes = screen.queryAllByRole('note', { name: / is (melee|ranged)$/ }).map((n) => [n.getAttribute('aria-label'), n.textContent]);
      cleanup();
      return notes;
    };
    expect(said({})).toEqual([['Pistol is ranged', 'RANGED']]);
    expect(said({ attacks: 'melee' })).toEqual([['Pistol is melee', 'MELEE']]);
  });
  it('and HALVES ARMOR or IGNORES ARMOR beside it, where armor doesn\'t count in full (2026-12-29)', () => {
    const items = TEMPLATE.items!;
    const said = (own: object) => {
      open({}, DATA, { ...TEMPLATE, items: { ...items, list: [{ ...items.list[0], ...own }, ...items.list.slice(1)] } } as unknown as SheetTemplate);
      const notes = screen.queryAllByRole('note', { name: / armor$/ }).map((n) => [n.getAttribute('aria-label'), n.textContent]);
      cleanup();
      return notes;
    };
    expect(said({})).toEqual([]);
    expect(said({ armor_counts: 'half' })).toEqual([['Pistol halves armor', 'HALVES ARMOR']]);
    expect(said({ armor_counts: 'none' })).toEqual([['Pistol ignores armor', 'IGNORES ARMOR']]);
  });
});

describe('shown by kind of action (the user, 2026-12-17)', () => {
  const bands = () => screen.queryAllByRole('region', { name: / band$/ }).map((r) => r.getAttribute('aria-label')!.replace(' band', ''));
  const pick = (name: string) => userEvent.click(screen.getByRole('button', { name }));
  const on = () => within(screen.getByRole('group', { name: 'Show by kind of action' })).getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent);

  it('ALL to start; one kind, only what takes it, in its color; pressed again or ALL, everything', async () => {
    open();
    const all = bands();
    expect([on(), all]).toEqual([['ALL'], ['ATTACKS', 'ITEMS', 'USES', 'MOVES', 'CHECKS']]);
    await pick('Show only ACTION');
    expect([on(), bands()]).toEqual([['ACTION'], ['ATTACKS', 'MOVES']]);
    expect(screen.getByText('Duck.')).toBeTruthy();
    expect(screen.queryByText('SHOUT')).toBeNull();
    expect(screen.getByRole('button', { name: 'Show only ACTION' }).style.color).toBe('rgb(255, 204, 0)');
    await pick('Show only BONUS ACTION');
    // The Pistol's RELOAD takes one, and SECOND WIND.
    expect(bands()).toEqual(['ATTACKS', 'USES']);
    expect(within(screen.getByRole('region', { name: 'USES band' })).getAllByRole('group').map((g) => g.getAttribute('aria-label'))).toContain('Second Wind');
    expect(screen.queryByRole('group', { name: 'Mend' })).toBeNull();
    await pick('Show only BONUS ACTION');
    expect([on(), bands()]).toEqual([['ALL'], all]);
    await pick('Show only ACTION');
    await pick('Show all');
    expect(bands()).toEqual(all);
  });

  it('a closed band opens to show a kind, and can be closed there; as it was with ALL, open again at the next kind', async () => {
    open();
    const head = () => band('MOVES').getAllByRole('button')[0];
    await userEvent.click(head());
    expect(band('MOVES').queryByText('Duck.')).toBeNull();
    await pick('Show only ACTION');
    expect(band('MOVES').getByText('Duck.')).toBeTruthy();
    // Closed while it is shown, and opened again, as any other time.
    await userEvent.click(head());
    expect([band('MOVES').queryByText('Duck.'), head().getAttribute('aria-expanded')]).toEqual([null, 'false']);
    await userEvent.click(head());
    expect(band('MOVES').getByText('Duck.')).toBeTruthy();
    await userEvent.click(band('ATTACKS').getAllByRole('button')[0]);
    expect(band('ATTACKS').queryByTestId('action-line-0')).toBeNull();
    // The next kind starts open; with ALL, only what was closed before is.
    await pick('Show only BONUS ACTION');
    expect(band('ATTACKS').getByTestId('action-line-0')).toBeTruthy();
    await pick('Show all');
    expect(band('ATTACKS').getByTestId('action-line-0')).toBeTruthy();
    expect(band('MOVES').queryByText('Duck.')).toBeNull();
  });

  it('the row stays at the top as the tab scrolls, solid, CASTING kept under it however tall it is', () => {
    const boxes: (() => void)[] = [];
    vi.stubGlobal('ResizeObserver', class { constructor(fn: () => void) { boxes.push(fn); } observe() {} disconnect() {} });
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(27);
    const pools = [{ feature: 'arcana', name: 'Slots', shape: 'level', refill: { rests: [], how: 'all' }, levels: [{ level: 1, max: 2, spent: 0 }] }];
    open({}, { ...DATA, _worked: { pools } } as unknown as SheetData);
    const row = screen.getByRole('group', { name: 'Show by kind of action' });
    expect([row.style.position, row.style.top, row.style.background]).toEqual(['sticky', '0px', 'linear-gradient(var(--panel-bg), var(--panel-bg)), var(--black)']);
    expect(screen.getByRole('group', { name: 'Casting' }).style.top).toBe('0px');
    act(() => boxes.forEach((fn) => { try { fn(); } catch { /* the width's own asks what it is told */ } }));
    expect(screen.getByRole('group', { name: 'Casting' }).style.top).toBe('27px');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('a kind nothing here takes can\'t be pressed; a game with no kinds has no row; the last thing of a kind gone, said so', async () => {
    const react = { ...TEMPLATE, actions: { ...TEMPLATE.actions!, kinds: [...TEMPLATE.actions!.kinds, { id: 'react', label: 'Reaction', color: '#ff66aa' }] } } as SheetTemplate;
    open({}, DATA, react);
    // Dimmed, but read, its hover saying why: the app's own disabled look hides both.
    const reaction = screen.getByRole('button', { name: 'Show only REACTION' }) as HTMLButtonElement;
    expect([reaction.disabled, reaction.getAttribute('aria-disabled'), reaction.title]).toEqual([false, 'true', 'Nothing here takes it']);
    const all = bands();
    await userEvent.click(reaction);
    expect([on(), bands()]).toEqual([['ALL'], all]);
    cleanup();
    open({}, DATA, { ...TEMPLATE, actions: { ...TEMPLATE.actions!, kinds: [] } } as SheetTemplate);
    expect(screen.queryByRole('group', { name: 'Show by kind of action' })).toBeNull();
    cleanup();
    const sips = { ...TEMPLATE, actions: { ...TEMPLATE.actions!, moves: [] }, items: { ...TEMPLATE.items!, list: TEMPLATE.items!.list.map((i) => (i.id === 'draught' ? { ...i, takes: { kind: 'action', count: 1 } } : i)) } } as SheetTemplate;
    open({}, { name: 'Wren', inventory: JSON.stringify([line('Draught', 'potions')]), _worked: {} } as unknown as SheetData, sips);
    await pick('Show only ACTION');
    await pick('One fewer Draught');
    await pick('REMOVE');
    expect(screen.getByRole('status').textContent).toBe('Nothing here takes ACTION now.');
    expect(screen.getByRole('button', { name: 'Show only ACTION' }).getAttribute('aria-disabled')).toBeNull();
  });
});

describe('an attack turns the sheet to ACTIONS (2026-12-17)', () => {
  it('each ask once: turned to, then the player\'s own pick kept, then turned again by the next; one the sheet hasn\'t, let be', async () => {
    const Sheet = ({ at, tab = 'ACTIONS' }: { at?: number; tab?: string }) => <SheetRenderer template={TEMPLATE} data={DATA} onFieldChange={() => {}} showTab={at === undefined ? undefined : { tab, at }} />;
    const shown = () => screen.queryByTestId('actions-tab');
    const { rerender } = render(<Sheet />);
    expect(shown()).toBeNull();
    rerender(<Sheet at={1} />);
    expect(shown()).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'GEAR' }));
    rerender(<Sheet at={1} />);
    expect(shown()).toBeNull();
    rerender(<Sheet at={2} />);
    expect(shown()).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'GEAR' }));
    rerender(<Sheet at={3} tab="NOWHERE" />);
    // Left where the player put it: GEAR.
    expect([shown(), screen.getAllByRole('region', { name: / gear$/ }).length > 0]).toEqual([null, true]);
  });
  it('opened by an attack (2026-12-18): on ACTIONS from the start; a tab it hasn\'t, its own first', () => {
    render(<SheetRenderer template={TEMPLATE} data={DATA} onFieldChange={() => {}} opensOn="ACTIONS" />);
    expect(screen.getByTestId('actions-tab')).toBeTruthy();
    cleanup();
    render(<SheetRenderer template={TEMPLATE} data={DATA} onFieldChange={() => {}} opensOn="NOWHERE" />);
    expect(screen.queryByTestId('actions-tab')).toBeNull();
    expect(document.body.textContent).toMatch(/abilities/i);
  });
});

describe('numbers in words (2026-12-22; approved mockup actions-tab, section 5)', () => {
  it('a weapon\'s words, a feature\'s and a move\'s read on the character; one with no number as typed; the name\'s tip on GEAR too', async () => {
    const template = { ...TEMPLATE, actions: { ...TEMPLATE.actions!, moves: [{ id: 'dash', label: 'Dash', text: 'Move {6 + @mod} squares.' }] },
      choices: [{ ...TEMPLATE.choices![0], options: [{ id: 'fighter', label: 'Fighter', features: [{ id: 'wind', label: 'Second Wind', text: 'Heal {@level * 2}, {@odd} more.', uses: { refill: null } }] }] }],
      items: { ...TEMPLATE.items!, list: TEMPLATE.items!.list.map((i) => (i.id === 'pistol' ? { ...i, description: 'You fire {if(@level >= 5, 2, 1)} shots.' } : i)) } } as unknown as SheetTemplate;
    const data = { ...DATA, _worked: { ...(DATA as unknown as { _worked: object })._worked, words: { '6 + @mod': 8, '@level * 2': 12, 'if(@level >= 5, 2, 1)': 2 } } } as unknown as SheetData;
    open({}, data, template);
    expect(screen.getByRole('button', { name: 'What Pistol does' }).textContent).toBe('You fire 2 shots.');
    expect(screen.getByRole('group', { name: 'Second Wind' }).textContent).toContain('Heal 12, {@odd} more.');
    expect(screen.getByRole('group', { name: 'Dash' }).textContent).toContain('Move 8 squares.');
    await userEvent.click(screen.getByRole('button', { name: 'GEAR' }));
    expect(screen.getByRole('button', { name: /^Pistol, item/ }).title).toContain('You fire 2 shots.');
  });
});

describe('stopped by a condition (2026-12-17; approved mockup actions-tab, section 6, all A)', () => {
  const GAME_CONDITIONS = [{ id: 'stunned', name: 'Stunned', short: 'STUN', icon: 'star', description: '', ends: 'removed', modifiers: [], standard: true, stops: 'all' },
    { id: 'dazed', name: 'Dazed', short: 'DAZE', icon: 'star', description: '', ends: 'removed', modifiers: [], standard: false, stops: ['bonus'] }];
  beforeEach(() => {
    forgetConditionLists();
    vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, status: 200, json: async () => (String(url).startsWith('/api/systems/conditions/') ? GAME_CONDITIONS : {}) })));
  });
  afterEach(() => vi.unstubAllGlobals());
  const onToken = (ids: string[]) => ({ vitals: { token: { id: 7, name: 'WREN', shape: 'rhombus', owner: 'wren', hp_current: 5, hp_max: 5, hp_temp: 0, conditions: JSON.stringify(ids.map((id) => ({ id }))), injuries: '{}' },
    owner: 'wren', system: TEMPLATE.id, authToken: '', socket: { emit: () => {}, on: () => {}, off: () => {} }, reload: () => {} } } as never);
  const fight = { ...DATA, _turn: { fight: true, spent: {} }, _worked: { ...(DATA as unknown as { _worked: object })._worked, turn: { action: 1, bonus: 2 } } } as unknown as SheetData;

  it('STUNNED: said, every pip crossed and not pressed, each line tagged and dimmed, every button still pressed', async () => {
    const calls = open(onToken(['stunned']), fight);
    await vi.waitFor(() => expect(screen.getByRole('note', { name: 'Stopped' }).textContent).toBe('STUNNED: NO ACTION OR BONUS ACTION UNTIL IT ENDS'));
    const row = within(screen.getByRole('group', { name: 'Show by kind of action' }));
    expect([row.getByRole('group', { name: 'ACTION this turn: stopped' }), row.getByRole('group', { name: 'BONUS ACTION this turn: stopped' })]).toHaveLength(2);
    expect((row.getByRole('button', { name: 'ACTION 1, stopped' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('note', { name: 'Pistol is stopped' })).toBeTruthy();
    expect(screen.getByTestId('action-line-0').className).toBe('action-stopped');
    // Still rolled, and the server told, to say it.
    await userEvent.click(screen.getByRole('button', { name: 'Roll Pistol HIT' }));
    expect(calls.onGearRoll).toHaveBeenCalledWith(0, 'hit');
    expect(calls.onChoices.mock.calls.map((c) => c[0]).filter((a) => a.kind === 'turnUse')).toEqual([{ kind: 'turnUse', key: 'line:0', of: 'action', count: 1 }]);
  });

  it('one that stops a kind: that kind alone; nothing on, nothing said and nothing asked of the server', async () => {
    open(onToken(['dazed']), fight);
    await vi.waitFor(() => expect(screen.getByRole('note', { name: 'Stopped' }).textContent).toBe('DAZED: NO BONUS ACTION UNTIL IT ENDS'));
    expect(screen.queryByRole('note', { name: 'Pistol is stopped' })).toBeNull();
    expect(screen.getByRole('group', { name: 'Second Wind' }).style.opacity).toBe('0.5');
    cleanup();
    forgetConditionLists();
    open({}, fight);
    expect(screen.queryByRole('note', { name: 'Stopped' })).toBeNull();
    // No token, nothing on: the game's list never asked for (a token's health strip asks for it itself).
    expect((fetch as unknown as { mock: { calls: unknown[][] } }).mock.calls.filter(([u]) => String(u).startsWith('/api/systems/conditions/'))).toHaveLength(1);
  });
});

describe('THIS TURN (2026-12-17)', () => {
  const fight = (spent: object = {}, turn: object = { action: 1, bonus: 2 }) => ({ ...DATA, _turn: { fight: true, spent }, _worked: { ...(DATA as unknown as { _worked: object })._worked, turn } }) as unknown as SheetData;
  const row = () => within(screen.getByRole('group', { name: 'Show by kind of action' }));

  it('in a fight: THIS TURN, a pip for each they have beside its kind, its first letter, hollow once used', () => {
    open({}, fight({ bonus: 1 }));
    expect(row().getByText('THIS TURN')).toBeTruthy();
    expect(row().getByRole('group', { name: 'ACTION this turn: 1 of 1 left' })).toBeTruthy();
    const bonus = row().getByRole('group', { name: 'BONUS ACTION this turn: 1 of 2 left' });
    expect(within(bonus).getAllByRole('button').map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([['B', 'true'], ['B', 'false']]);
    expect(within(bonus).getAllByRole('button').map((b) => b.style.background)).toEqual(['none', 'rgb(51, 187, 255)']);
    // More used than they have: none left, never fewer.
    cleanup();
    open({}, fight({ action: 5 }));
    expect(row().getByRole('group', { name: 'ACTION this turn: 0 of 1 left' })).toBeTruthy();
    // The kinds' own SHOW buttons still there.
    expect(row().getByRole('button', { name: 'Show only BONUS ACTION' })).toBeTruthy();
  });

  it('a pip ticked or taken back, asked of the server; never anything held back', async () => {
    const calls = open({}, fight({ bonus: 1 }));
    await userEvent.click(row().getByRole('button', { name: 'ACTION 1' }));
    await userEvent.click(row().getByRole('button', { name: 'BONUS ACTION 1' }));
    expect(calls.onChoices.mock.calls.map((c) => c[0])).toEqual([{ kind: 'turn', of: 'action', spent: 1 }, { kind: 'turn', of: 'bonus', spent: 0 }]);
    expect(screen.getByRole('button', { name: 'Roll Pistol DAMAGE' })).toBeTruthy();
  });

  it('a press in a fight ticks what it takes: HIT, FIRE and a feature\'s USE their kind, RELOAD its own; each by the thing used', async () => {
    const calls = open({}, fight());
    const ticks = () => calls.onChoices.mock.calls.map((c) => c[0]).filter((a) => a.kind === 'turnUse');
    await userEvent.click(screen.getByRole('button', { name: 'Roll Pistol HIT' }));
    await userEvent.click(screen.getByRole('button', { name: 'FIRE Pistol AMMO' }));
    await userEvent.click(screen.getByRole('button', { name: 'Reload Pistol AMMO' }));
    await userEvent.click(screen.getByRole('button', { name: 'Use Second Wind', exact: true }));
    expect(ticks()).toEqual([
      { kind: 'turnUse', key: 'line:0', of: 'action', count: 1 }, { kind: 'turnUse', key: 'line:0', of: 'action', count: 1 },
      { kind: 'turnUse', key: 'reload:0:ammo', of: 'bonus', count: 1 }, { kind: 'turnUse', key: 'feature:wind', of: 'bonus', count: 2 },
    ]);
    // The roll still asked, as ever.
    expect(calls.onGearRoll).toHaveBeenCalledWith(0, 'hit');
  });

  it('out of a fight, a press ticks nothing; something that takes nothing ticks nothing', async () => {
    const calls = open({}, { ...fight(), _turn: undefined } as unknown as SheetData);
    await userEvent.click(screen.getByRole('button', { name: 'Roll Pistol HIT' }));
    cleanup();
    const more = open({}, fight());
    await userEvent.click(screen.getByRole('button', { name: 'Roll Draught HEALING' }));
    cleanup();
    // A sheet only read: its rolls still roll, nothing ticked.
    const read = open({ readOnly: true }, fight());
    await userEvent.click(screen.getByRole('button', { name: 'Roll Pistol HIT' }));
    expect(read.onGearRoll).toHaveBeenCalled();
    expect([...calls.onChoices.mock.calls, ...more.onChoices.mock.calls, ...read.onChoices.mock.calls].filter((c) => c[0].kind === 'turnUse')).toEqual([]);
  });

  it('out of a fight, SHOW alone; a kind they have none of has no pips; a sheet only read, no ticking', () => {
    for (const turn of [undefined, { fight: false, spent: { action: 1 } }]) {
      open({}, { ...fight(), _turn: turn } as unknown as SheetData);
      expect([row().getByText('SHOW'), row().queryByText('THIS TURN'), row().queryByRole('group', { name: /this turn/ })]).toEqual([expect.anything(), null, null]);
      cleanup();
    }
    cleanup();
    open({}, fight({}, { action: 1 }));
    expect(row().queryByRole('group', { name: /^BONUS ACTION this turn/ })).toBeNull();
    cleanup();
    open({ readOnly: true }, fight());
    expect((row().getByRole('button', { name: 'ACTION 1' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('SPELLS', () => {
  const SPELLS = { ...TEMPLATE, resting: { finish: 'sheet', rests: [{ id: 'long_rest', name: 'Long rest', spends: false }] }, items: { slots: [{ id: 'prepared', label: 'PREPARED', count: 2 }],
    types: [...TEMPLATE.items!.types!, { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', prepared: 'prepared', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'save', label: 'SAVE', kind: 'text' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'range', label: 'RANGE', kind: 'text' }] }],
    list: [...TEMPLATE.items!.list, { id: 'ray', label: 'Ray', needs: 'worn', type: 'spells', features: [], values: { level: 0, hit: '1d20 + 5', damage: '1d10', range: '40 m' }, takes: { kind: 'action', count: 1 }, description: 'Two beams.' },
      { id: 'fan', label: 'Fan', needs: 'worn', type: 'spells', features: [], values: { level: 1, save: 'GRACE · HALF', damage: '3d6' } }, { id: 'ward', label: 'Ward', needs: 'worn', type: 'spells', features: [], values: { level: 1 } }] } } as unknown as SheetTemplate;
  const spell = (name: string) => line(name, 'spells', { carry: 'stowed' });
  const worked = (over: object = {}) => ({ items: [{ id: 'ray', needs: 'carried', spell: true, ready: true }, { id: 'fan', needs: 'prepared', spell: true, attuned: true, dc: 15 }, { id: 'ward', needs: 'prepared', spell: true }],
    slots: [{ id: 'prepared', count: 2, used: 1 }], pools: [{ feature: 'arcana', name: 'Slots', shape: 'level', refill: { rests: ['long_rest'], how: 'all' }, levels: [{ level: 1, max: 2, spent: 0 }, { level: 2, max: 1, spent: 0 }] }], ...over });
  const CASTER = { name: 'Wren', inventory: JSON.stringify([spell('Fan'), spell('Ray'), spell('Ward')]), _worked: worked() } as unknown as SheetData;
  const cast = () => vi.fn<NonNullable<React.ComponentProps<typeof SheetRenderer>['onCast']>>(async () => ({ ok: true as const, above: 1 }));

  it('TYPE (2026-12-18), in a game with damage types: each spell\'s, named when hovered; one with no type a dash; none without types', () => {
    const items = SPELLS.items as unknown as { list: { id: string; values: object }[] };
    const FIRED = { ...SPELLS, items: { ...items, damage_types: [{ id: 'fire', name: 'Fire', icon: 'flame' }],
      list: items.list.map((i) => (i.id === 'ray' ? { ...i, values: { ...i.values, damage: '1d10 FIRE DMG' } } : i)) } } as unknown as SheetTemplate;
    open({ onCast: cast() }, CASTER, FIRED);
    expect(band('SPELLS').getByText('TYPE')).toBeTruthy();
    expect(within(screen.getByTestId('action-line-1')).getByRole('img', { name: 'FIRE' }).getAttribute('title')).toBe('FIRE');
    expect(within(screen.getByTestId('action-line-0')).getByLabelText('Fan: no damage type')).toBeTruthy();
    cleanup();
    open({ onCast: cast() }, CASTER, SPELLS);
    expect(band('SPELLS').queryByText('TYPE')).toBeNull();
  });

  it('CASTING, then what can be cast now by level with its HIT or DC, DAMAGE and words; the rest waiting in the book', async () => {
    open({ onCast: cast() }, CASTER, SPELLS);
    expect(screen.getAllByRole('region', { name: / band$/ }).map((r) => r.getAttribute('aria-label')).slice(0, 2)).toEqual(['SPELLS band', 'MOVES band']);
    expect(band('SPELLS').getByRole('group', { name: 'SLOTS 1ST: 2 of 2 left' })).toBeTruthy();
    expect(band('SPELLS').getAllByTestId(/^action-line-/).map((l) => l.dataset.testid)).toEqual(['action-line-1', 'action-line-0']);
    const ray = within(screen.getByTestId('action-line-1'));
    // Under its level, cantrips first, with what is left beside; no tag for it on the line.
    expect(band('SPELLS').getAllByRole('group', { name: /^CANTRIPS$|LEVEL$/ }).map((g) => [g.getAttribute('aria-label'), within(g).getAllByTestId(/^action-line-/).map((l) => l.dataset.testid)])).toEqual([['CANTRIPS', ['action-line-1']], ['1ST LEVEL', ['action-line-0']]]);
    expect(band('SPELLS').getByRole('note', { name: '1ST LEVEL left' }).textContent).toBe('2 OF 2 SLOTS');
    expect(band('SPELLS').queryByRole('note', { name: 'CANTRIPS left' })).toBeNull();
    expect(ray.queryByText('CANTRIP')).toBeNull();
    expect(ray.getByRole('note', { name: 'Ray takes ACTION' })).toBeTruthy();
    expect(ray.getByRole('note', { name: 'Ray RANGE: 40 m' })).toBeTruthy();
    expect(within(screen.getByTestId('action-line-0')).getByRole('button', { name: 'Say the save of Fan: SAVE GRACE · DC 15' }).textContent).toBe('SAVE GRACE · DC 15');
    expect(within(screen.getByTestId('action-line-0')).getByText('HALF')).toBeTruthy();
    expect(band('SPELLS').getByRole('note', { name: 'In the book' }).textContent).toBe('1 MORE IN THE BOOK');
    // A dash where it has neither, and only there.
    expect(within(screen.getByTestId('action-line-0')).queryByText('—')).toBeNull();
    await userEvent.click(band('SPELLS').getByRole('button', { name: 'SPELLBOOK ▸' }));
    expect(screen.getByText(/^SPELLBOOK\.EXE/)).toBeTruthy();
  });

  it('shown by kind of action: only the spells that take it, with CASTING; a kind none take, no SPELLS at all', async () => {
    open({ onCast: cast() }, CASTER, SPELLS);
    await userEvent.click(screen.getByRole('button', { name: 'Show only ACTION' }));
    expect(band('SPELLS').getAllByTestId(/^action-line-/).map((l) => l.dataset.testid)).toEqual(['action-line-1']);
    expect(band('SPELLS').getByRole('group', { name: 'Casting' })).toBeTruthy();
    expect(band('SPELLS').queryByRole('group', { name: '1ST LEVEL' })).toBeNull();
    cleanup();
    const bonus = { ...SPELLS, items: { ...SPELLS.items!, list: SPELLS.items!.list.map((i) => (i.id === 'ray' ? { ...i, takes: undefined } : i)) }, actions: { ...SPELLS.actions!, moves: [{ id: 'hop', label: 'Hop', takes: { kind: 'bonus', count: 1 } }] } } as unknown as SheetTemplate;
    open({ onCast: cast() }, CASTER, bonus);
    await userEvent.click(screen.getByRole('button', { name: 'Show only BONUS ACTION' }));
    expect(screen.queryByRole('region', { name: 'SPELLS band' })).toBeNull();
  });

  it('✎ TAKES: one written by hand, its own kind, shown by it; the game\'s, UNIQUE until put back', async () => {
    const card = { ...SPELLS, items: { ...SPELLS.items!, types: SPELLS.items!.types!.map((t) => (t.id === 'spells' ? { ...t, takes: { kind: 'action', count: 1 } } : t)) } } as unknown as SheetTemplate;
    const mine = { ...CASTER, inventory: JSON.stringify([spell('Moth Light'), spell('Ray')]), _worked: worked({ items: [{ id: 'ray', needs: 'carried', spell: true, ready: true }, { id: 'own:moth light', needs: 'prepared', spell: true, attuned: true }] }) } as unknown as SheetData;
    const calls = open({ onCast: cast() }, mine, card);
    const lines = () => JSON.parse(calls.onFieldChange.mock.lastCall![1] as string);
    const moth = within(screen.getByTestId('action-line-0'));
    expect(moth.getByRole('note', { name: 'Moth Light takes ACTION' })).toBeTruthy();
    await userEvent.click(moth.getByRole('button', { name: 'Edit Moth Light' }));
    const takes = screen.getByLabelText('Item 1 takes') as HTMLSelectElement;
    expect([...takes.options].map((o) => o.text)).toEqual(['AS ITS TYPE: ACTION', 'NONE', 'ACTION', 'BONUS ACTION']);
    await userEvent.selectOptions(takes, 'BONUS ACTION');
    expect(lines()[0].takes).toBe('bonus');
    expect(moth.getByRole('note', { name: 'Moth Light takes BONUS ACTION' })).toBeTruthy();
    expect(screen.queryByRole('note', { name: 'Moth Light is unique' })).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText('Item 1: how many it takes'), '2');
    expect(lines()[0].takes).toEqual({ kind: 'bonus', count: 2 });
    await userEvent.click(screen.getByRole('button', { name: 'Show only BONUS ACTION' }));
    expect(band('SPELLS').getAllByTestId(/^action-line-/).map((l) => l.dataset.testid)).toEqual(['action-line-0']);
    await userEvent.click(screen.getByRole('button', { name: 'Show all' }));
    // The game's own Ray, made to take none: its tag gone, UNIQUE, and THE ITEM'S puts it back.
    const ray = within(screen.getByTestId('action-line-1'));
    await userEvent.click(ray.getByRole('button', { name: 'Edit Ray' }));
    expect((screen.getByLabelText('Item 2 takes') as HTMLSelectElement).options[0].text).toBe('AS THE ITEM: ACTION');
    await userEvent.selectOptions(screen.getByLabelText('Item 2 takes'), 'NONE');
    expect(ray.queryByRole('note', { name: /^Ray takes/ })).toBeNull();
    expect(ray.getByRole('note', { name: 'Ray is unique' }).title).toContain("TAKES NONE, the item's: ACTION");
    await userEvent.click(screen.getByRole('button', { name: "Item 2 takes: the item's" }));
    expect([lines()[1].takes, !!ray.queryByRole('note', { name: 'Ray is unique' }), !!ray.getByRole('note', { name: 'Ray takes ACTION' })]).toEqual([undefined, false, true]);
  });

  it('✎ TAKES: not changed where only the GM changes gear; not asked in a game with no kinds', async () => {
    open({ onCast: cast(), playersChangeGear: false }, CASTER, SPELLS);
    await userEvent.click(screen.getByRole('button', { name: 'Edit Ray' }));
    expect((screen.getByLabelText('Item 2 takes') as HTMLSelectElement).disabled).toBe(true);
    cleanup();
    open({ onCast: cast() }, CASTER, { ...SPELLS, actions: { kinds: [], moves: [] } } as SheetTemplate);
    await userEvent.click(screen.getByRole('button', { name: 'Edit Ray' }));
    expect(screen.queryByLabelText('Item 2 takes')).toBeNull();
  });

  it('✎ TAKES on GEAR\'s card too, a kind the game no longer has read as none of its own', async () => {
    const calls = open({}, { ...DATA, inventory: JSON.stringify([line('Pistol', 'guns', { takes: 'gone' })]) } as unknown as SheetData, TEMPLATE, false);
    await userEvent.click(screen.getByRole('button', { name: 'GEAR' }));
    await userEvent.click(screen.getByRole('button', { name: 'Pistol, item 1' }));
    expect((screen.getByLabelText('Item 1 takes') as HTMLSelectElement).value).toBe('');
    await userEvent.selectOptions(screen.getByLabelText('Item 1 takes'), 'BONUS ACTION');
    expect(JSON.parse(calls.onFieldChange.mock.lastCall![1] as string)[0].takes).toBe('bonus');
    expect(screen.getByRole('note', { name: 'Item 1 is unique' })).toBeTruthy();
  });

  it('CAST in a fight ticks what the spell takes, once: its HIT and DAMAGE after it take no more (2026-12-17)', async () => {
    const calls = open({ onCast: cast() }, { ...CASTER, _turn: { fight: true, spent: {} }, _worked: { ...worked(), turn: { action: 1 } } } as unknown as SheetData, SPELLS);
    await userEvent.click(screen.getByRole('button', { name: 'CAST Ray' }));
    await vi.waitFor(() => expect(calls.onGearRoll).toHaveBeenCalledTimes(2));
    expect(calls.onChoices.mock.calls.map((c) => c[0]).filter((a) => a.kind === 'turnUse').map((a) => a.key)).toEqual(['line:1', 'line:1', 'line:1']);
  });

  it('CAST: a cantrip at once, its HIT then its DAMAGE; another asks what pays, then its DAMAGE as many levels higher', async () => {
    const onCast = cast();
    const calls = open({ onCast }, CASTER, SPELLS);
    await userEvent.click(screen.getByRole('button', { name: 'CAST Ray' }));
    await vi.waitFor(() => expect(calls.onGearRoll.mock.calls).toEqual([[1, 'hit'], [1, 'damage', 1, undefined]]));
    await userEvent.click(screen.getByRole('button', { name: 'CAST Fan' }));
    expect(onCast).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'NOT NOW' }));
    expect(screen.queryByRole('group', { name: 'Pay for Fan' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'CAST Fan' }));
    await userEvent.click(screen.getByRole('button', { name: 'SLOTS · 2ND (1 LEFT)' }));
    expect(onCast).toHaveBeenLastCalledWith({ item: 'fan', feature: 'arcana', level: 2 });
    await vi.waitFor(() => expect(calls.onGearRoll).toHaveBeenLastCalledWith(0, 'damage', 1, true));
  });

  it('its HIT and DAMAGE alone, for another beam; its DC said, nothing cast or rolled', async () => {
    const onCast = cast();
    const calls = open({ onCast }, CASTER, SPELLS);
    await userEvent.click(screen.getByRole('button', { name: 'Roll Ray HIT' }));
    await userEvent.click(screen.getByRole('button', { name: 'Roll Ray DAMAGE' }));
    expect([onCast.mock.calls.length, calls.onGearRoll.mock.calls]).toEqual([0, [[1, 'hit'], [1, 'damage']]]);
    await userEvent.click(screen.getByRole('button', { name: /^Say the save of Fan/ }));
    expect(onCast.mock.calls).toEqual([[{ item: 'fan', say: 'save' }]]);
    expect(calls.onGearRoll).toHaveBeenCalledTimes(2);
  });

  it('a HIT that missed a waiting attack stops there', async () => {
    const onGearRoll = vi.fn(async () => ({ ok: true as const, hit: false }));
    open({ onCast: cast(), onGearRoll }, CASTER, SPELLS);
    await userEvent.click(screen.getByRole('button', { name: 'CAST Ray' }));
    await new Promise((done) => setTimeout(done, 50));
    expect(onGearRoll.mock.calls).toEqual([[1, 'hit']]);
  });

  it('its numbers worked out on the character, as GEAR\'s are', async () => {
    const asked: string[][] = [];
    open({ onCast: cast(), onReadGearLines: async (texts) => { asked.push(texts); return null; } }, CASTER, SPELLS);
    await vi.waitFor(() => expect(asked).toEqual([['1d20 + 5', '1d10', '3d6']]));
  });

  it('too high for any slot of theirs: PAY WITH says so', async () => {
    const high = { ...CASTER, _worked: worked({ items: [{ id: 'fan', needs: 'prepared', spell: true, attuned: true, high: true }], pools: [{ feature: 'arcana', name: 'Slots', shape: 'level', refill: { rests: [], how: 'all' }, levels: [] }] }), inventory: JSON.stringify([spell('Fan')]) } as unknown as SheetData;
    open({ onCast: cast() }, high, SPELLS);
    expect(band('SPELLS').queryByRole('note', { name: 'In the book' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'CAST Fan' }));
    expect(screen.getByText('NO SLOT THAT HIGH YET: ASK THE GM')).toBeTruthy();
  });

  it('its MATERIALS with how many are carried, and USE beside CAST', async () => {
    const types = SPELLS.items!.types!.map((x) => (x.id === 'spells' ? { ...x, columns: [...x.columns, { id: 'materials', label: 'MATERIALS', kind: 'items' }] } : x));
    const list = [...SPELLS.items!.list.map((i) => (i.id === 'ray' ? { ...i, values: { ...i.values, materials: [{ item: 'sulfur', count: 1, used: true }, { item: 'feather', count: 1 }] } } : i)),
      { id: 'sulfur', label: 'Sulfur', needs: 'carried', features: [] }, { id: 'feather', label: 'Feather', needs: 'carried', features: [] }];
    const game = { ...SPELLS, items: { ...SPELLS.items, types, list } } as unknown as SheetTemplate;
    const onItem = vi.fn();
    open({ onCast: cast(), onItem }, { ...CASTER, inventory: JSON.stringify([spell('Fan'), spell('Ray'), spell('Ward'), line('Sulfur', undefined, { carry: 'stowed', qty: 2 })]) } as unknown as SheetData, game);
    const ray = within(screen.getByTestId('action-line-1'));
    expect(ray.getByRole('note', { name: 'Ray MATERIALS: Sulfur ×1 ✓ (HAS 2) · USED; Feather ×1 ✗ (HAS 0) · KEPT' })).toBeTruthy();
    // Said once: not among its other words too.
    expect(ray.getAllByText(/Sulfur ×1/)).toHaveLength(1);
    await userEvent.click(ray.getByRole('checkbox', { name: 'USE SULFUR ×1 when casting Ray' }));
    expect(onItem).toHaveBeenCalledWith({ kind: 'useMaterials', item: 'ray', on: true });
    expect(within(screen.getByTestId('action-line-0')).queryByText('MATERIALS')).toBeNull();
  });

  it('one written by hand: BY HAND, CAST as any other; not prepared, in the book with PREPARE (2026-12-17)', async () => {
    const mine = (state: object) => ({ name: 'Wren', inventory: JSON.stringify([line('Moth', 'spells', { carry: 'stowed', values: { level: 1, damage: '1d4' } })]), _worked: worked({ items: [{ id: 'own:moth', needs: 'prepared', spell: true, ...state }] }) }) as unknown as SheetData;
    const onCast = cast();
    const calls = open({ onCast }, mine({ attuned: true }), SPELLS);
    const moth = within(screen.getByTestId('action-line-0'));
    expect(moth.getByText('BY HAND')).toBeTruthy();
    await userEvent.click(moth.getByRole('button', { name: 'CAST Moth' }));
    await userEvent.click(moth.getByRole('button', { name: 'SLOTS · 1ST (2 LEFT)' }));
    expect(onCast).toHaveBeenCalledWith({ item: 'own:moth', feature: 'arcana', level: 1 });
    await vi.waitFor(() => expect(calls.onGearRoll).toHaveBeenCalledWith(0, 'damage', 1, true));
    cleanup();
    const onItem = vi.fn();
    open({ onCast, onItem }, mine({}), SPELLS);
    expect(screen.queryByTestId('action-line-0')).toBeNull();
    await userEvent.click(band('SPELLS').getByRole('button', { name: 'SPELLBOOK ▸' }));
    await userEvent.click(screen.getByRole('button', { name: 'PREPARE Moth' }));
    expect(onItem).toHaveBeenCalledWith({ kind: 'attune', item: 'own:moth' });
  });

  it('its SAVE with the DC their class gives it; with none from the server, as they typed it (2026-12-17)', () => {
    const mine = (save: string, dc?: number) => ({ name: 'Wren', inventory: JSON.stringify([line('Moth', 'spells', { carry: 'stowed', values: { level: 0, save } })]), _worked: worked({ items: [{ id: 'own:moth', needs: 'carried', spell: true, ready: true, ...(dc ? { dc } : {}) }] }) }) as unknown as SheetData;
    open({ onCast: cast() }, mine('GRACE · HALF', 13), SPELLS);
    expect(screen.getByRole('button', { name: 'Say the save of Moth: SAVE GRACE · DC 13' })).toBeTruthy();
    cleanup();
    open({ onCast: cast() }, mine('GRACE · DC 19'), SPELLS);
    expect(screen.getByRole('button', { name: /^Say the save of Moth/ }).textContent).toBe('SAVE GRACE · DC 19');
  });

  it('its ✎ opens its card; changed, it is UNIQUE and cast at its own LEVEL; none to read only or a given NPC', async () => {
    const onCast = cast();
    const calls = open({ onCast }, CASTER, SPELLS);
    await userEvent.click(screen.getByRole('button', { name: 'Edit Fan' }));
    fireEvent.change(screen.getByLabelText('Item 1 LEVEL'), { target: { value: '2' } });
    expect(JSON.parse(calls.onFieldChange.mock.calls.at(-1)![1] as string)[0]).toMatchObject({ name: 'Fan', values: { level: 2 } });
    const fan = within(screen.getByTestId('action-line-0'));
    expect(within(screen.getByRole('group', { name: '2ND LEVEL' })).getByTestId('action-line-0')).toBeTruthy();
    expect(fan.getByRole('note', { name: 'Fan is unique' }).title).toContain("LEVEL 2, the item's: 1");
    await userEvent.click(fan.getByRole('button', { name: 'DONE' }));
    expect(screen.queryByLabelText('Item 1 LEVEL')).toBeNull();
    // Only a 2nd-level slot pays now.
    await userEvent.click(screen.getByRole('button', { name: 'CAST Fan' }));
    const pay = within(screen.getByRole('group', { name: 'Pay for Fan' }));
    expect(pay.queryByRole('button', { name: /1ST/ })).toBeNull();
    expect(pay.getByRole('button', { name: 'SLOTS · 2ND (1 LEFT)' })).toBeTruthy();
    cleanup();
    for (const viewer of [{ readOnly: true }, { readOnly: true, useOnly: true }]) {
      open({ onCast: cast(), ...viewer }, CASTER, SPELLS);
      expect(screen.queryByRole('button', { name: /^Edit / })).toBeNull();
      cleanup();
    }
    open({ onCast: cast(), playersChangeGear: false }, CASTER, SPELLS);
    await userEvent.click(screen.getByRole('button', { name: 'Edit Fan' }));
    expect((screen.getByLabelText('Item 1 LEVEL') as HTMLInputElement).readOnly).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Remove item 1' }));
    // Ray takes its place, its card not opened for it.
    expect(within(screen.getByTestId('action-line-0')).getByText('Ray')).toBeTruthy();
    expect(screen.queryByRole('group', { name: /columns$/ })).toBeNull();
  });

  it('what it does: two lines, a click for the rest, and back', async () => {
    open({ onCast: cast() }, CASTER, SPELLS);
    const words = screen.getByRole('button', { name: 'What Ray does' });
    expect([words.textContent, words.getAttribute('aria-expanded'), words.style.overflow]).toEqual(['Two beams.', 'false', 'hidden']);
    await userEvent.click(words);
    expect([words.getAttribute('aria-expanded'), words.style.overflow]).toEqual(['true', '']);
    expect(screen.queryByRole('button', { name: 'What Fan does' })).toBeNull();
  });

  it('read only: no CAST, the DC only words; a caster with nothing ready still has CASTING and the book; none, no band', () => {
    open({ onCast: cast(), readOnly: true }, CASTER, SPELLS);
    expect(screen.queryByRole('button', { name: /^CAST |^Say the save/ })).toBeNull();
    expect(within(screen.getByTestId('action-line-0')).getByText('SAVE GRACE · DC 15')).toBeTruthy();
    expect((band('SPELLS').getByRole('button', { name: 'SLOTS 1ST slot 1' }) as HTMLButtonElement).disabled).toBe(true);
    cleanup();
    open({ onCast: cast(), readOnly: true, useOnly: true }, CASTER, SPELLS);
    expect(screen.getByRole('button', { name: 'CAST Ray' })).toBeTruthy();
    cleanup();
    open({ onCast: cast() }, { name: 'New', _worked: worked({ items: [] }) } as unknown as SheetData, SPELLS);
    expect(band('SPELLS').getByRole('button', { name: 'SPELLBOOK ▸' })).toBeTruthy();
    cleanup();
    open({ onCast: cast() }, { name: 'None', _worked: {} } as unknown as SheetData, SPELLS);
    expect(screen.queryByRole('region', { name: 'SPELLS band' })).toBeNull();
    cleanup();
    // No pool, but spells: the book's button by the count.
    open({ onCast: cast() }, { ...CASTER, _worked: worked({ pools: [] }) } as unknown as SheetData, SPELLS);
    expect(band('SPELLS').getAllByRole('button', { name: 'SPELLBOOK ▸' })).toHaveLength(1);
    cleanup();
    open({ onCast: cast() }, { ...CASTER, inventory: JSON.stringify([spell('Ray')]), _worked: worked({ pools: [] }) } as unknown as SheetData, SPELLS);
    expect(band('SPELLS').getByRole('button', { name: 'SPELLBOOK ▸' })).toBeTruthy();
    expect(screen.queryByText(/MORE IN THE BOOK/)).toBeNull();
  });
});

describe('who may', () => {
  it('read only: nothing counted changes; an NPC a player was given is played', () => {
    open({ readOnly: true });
    expect(screen.queryByRole('button', { name: 'One more Draught' })).toBeNull();
    expect((screen.getByRole('button', { name: 'Use Second Wind' }) as HTMLButtonElement).disabled).toBe(true);
    cleanup();
    open({ readOnly: true, useOnly: true });
    expect(screen.queryByRole('button', { name: 'One more Draught' })).toBeNull();
    expect((screen.getByRole('button', { name: 'Use Second Wind' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('what the server refused is said here too', () => {
    open({ choicesRefused: 'Not while you are down' });
    expect(within(screen.getByTestId('actions-tab')).getByRole('alert').textContent).toBe('Not while you are down');
  });

  it('a tab the GM called ACTIONS keeps its own sections under the bands', () => {
    open({}, DATA, { ...TEMPLATE, tabs: ['STATS', 'ACTIONS'], sections: [TEMPLATE.sections[0], { ...TEMPLATE.sections[1], tab: 'STATS' }, { id: 'plans', label: 'PLANS', layout: 'list', tab: 'ACTIONS', fields: [{ id: 'plan', label: 'Plan', type: 'text' }] }] } as unknown as SheetTemplate);
    expect(screen.getAllByRole('button', { name: 'ACTIONS' })).toHaveLength(1);
    expect(screen.getByRole('region', { name: 'ATTACKS band' })).toBeTruthy();
    expect(screen.getByLabelText('Plan')).toBeTruthy();
    cleanup();
    // In a game with nothing to act with, that tab is only the GM's.
    open({}, DATA, { ...TEMPLATE, actions: undefined, tabs: ['ACTIONS'], sections: [{ id: 'plans', label: 'PLANS', layout: 'list', tab: 'ACTIONS', fields: [{ id: 'plan', label: 'Plan', type: 'text' }] }], items: undefined, choices: undefined } as unknown as SheetTemplate, false);
    expect(screen.queryByTestId('actions-tab')).toBeNull();
    expect(screen.getByLabelText('Plan')).toBeTruthy();
  });
});
