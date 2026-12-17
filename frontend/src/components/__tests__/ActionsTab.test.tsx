import React, { useState } from 'react';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { SheetRenderer } from '../SheetRenderer';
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
