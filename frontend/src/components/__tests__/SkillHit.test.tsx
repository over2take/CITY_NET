import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent, act, waitFor } from '@testing-library/react';

import { SheetRenderer } from '../SheetRenderer';
import { ItemValues } from '../ItemTypesSection';
import { itemList } from '../../sheets/items';
import type { Definition, systemsApi } from '../../sheets/systemsApi';
import type { SheetTemplate, SheetData } from '../../sheets/types';

/**
 * A weapon's HIT that is a skill's own roll (approved mockup docs/mockups/weapon-rolls.html, all A, 2026-12-29): said on its card in ITEMS, typed
 * dice as they were; and on ACTIONS, its button, whose roll it is, and the box it asks in where there is a change to pick or luck to spend.
 */
beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const GAME = {
  format: 1, name: 'Skill Hits',
  stats: [{ id: 'main', label: 'Main', stats: [{ id: 'ref', label: 'Reflex' }, { id: 'dex', label: 'Dexterity' }, { id: 'handgun', label: 'Handgun', tie: 'ref' }, { id: 'lore', label: 'Lore' }] }],
  rolls: [{ id: 'check', label: 'Check', dice: [{ count: '1', sides: 10 }], add: '@this + @tie', by: ['handgun'] }, { id: 'quick', label: 'Quick Shot', dice: [{ count: '2', sides: 6 }], add: '@this', by: ['handgun', 'lore'] }],
  items: {
    types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'aim', label: 'AIM', kind: 'dice' }] },
      { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }] }],
    list: [{ id: 'pistol', label: 'Pistol', type: 'weapons', values: { hit: '1d20 + 2', damage: '3d6' } }, { id: 'bolt', label: 'Bolt', type: 'spells', spell_hit: { from: 'own' }, values: { hit: '1d20' } }],
  },
} as unknown as Definition;

describe('on its card in ITEMS', () => {
  const card = (which: number, start: Definition = GAME) => {
    let now = start;
    const previewFormulas = vi.fn(async (_: Definition, asked: { kind: string }[]) => ({ ok: true, value: { sampleLevel: 1, results: asked.map((a) => (a.kind === 'hit'
      ? { ok: true, value: 15, most: 24, reads: [{ id: 'handgun', label: 'Handgun', value: 6 }], skill: { dice: [{ count: 1, sides: 10 }], add: 14 } } : { ok: true, value: 1, reads: [] })) } }));
    const Card = () => { const [def, setDef] = useState(start); return <ItemValues definition={def} edit={(next) => { now = next; setDef(next); }} api={{ previewFormulas } as unknown as ReturnType<typeof systemsApi>} item={itemList(def)[which]} />; };
    render(<Card />);
    return { values: () => itemList(now)[which].values as Record<string, unknown>, asked: previewFormulas };
  };
  const pick = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } });
  it('typed dice, as they were, till A SKILL\'S ROLL is pressed; each way keeps what it had', async () => {
    const { values } = card(0);
    const ways = within(screen.getByRole('group', { name: 'Pistol HIT rolls' }));
    expect(ways.getAllByRole('button').filter((b) => b.hasAttribute('aria-pressed')).map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([['TYPED DICE', 'true'], ['A SKILL\'S ROLL', 'false']]);
    expect((screen.getByLabelText('Pistol HIT') as HTMLInputElement).value).toBe('1d20 + 2');
    // Any other DICE column has no such choice.
    expect(screen.queryByRole('group', { name: 'Pistol AIM rolls' })).toBeNull();
    fireEvent.click(ways.getByRole('button', { name: 'A SKILL\'S ROLL' }));
    expect(values().hit).toBe('roll handgun');
    expect(screen.queryByLabelText('Pistol HIT')).toBeNull();
    expect([...(screen.getByLabelText('Pistol HIT rolls which') as HTMLSelectElement).options].map((o) => o.text)).toEqual(['HANDGUN', 'LORE']);
    expect([...(screen.getByLabelText('Pistol HIT with which stat') as HTMLSelectElement).options].map((o) => o.text)).toContain('REFLEX (AS ALWAYS)');
    pick('Pistol HIT with which stat', 'dex');
    pick('Pistol HIT plus', '1');
    expect(values().hit).toBe('roll handgun with dex + 1');
    await waitFor(() => expect(screen.getByRole('status', { name: 'Pistol HIT in words' }).textContent).toMatch(/^For example, a character with HANDGUN 6 rolls 1d10 \+ 14 to hit\./));
    // Another of its rolls that reads no other stat has no WITH.
    pick('Pistol HIT as which roll', 'quick');
    expect([values().hit, screen.queryByLabelText('Pistol HIT with which stat')]).toEqual(['roll handgun as quick + 1', null]);
    pick('Pistol HIT rolls which', 'lore');
    expect([values().hit, screen.queryByLabelText('Pistol HIT as which roll')]).toEqual(['roll lore + 1', null]);
    fireEvent.click(ways.getByRole('button', { name: 'TYPED DICE' }));
    expect(values().hit).toBe('1d20 + 2');
    fireEvent.click(ways.getByRole('button', { name: 'A SKILL\'S ROLL' }));
    expect(values().hit).toBe('roll lore + 1');
  });
  it('a game with no roll of its own yet can\'t pick one, and says why', () => {
    card(0, { ...GAME, rolls: [] } as unknown as Definition);
    const skill = screen.getByRole('button', { name: 'A SKILL\'S ROLL' }) as HTMLButtonElement;
    expect([skill.disabled, skill.title]).toEqual([true, 'Make a roll on ROLLS first, and say what it is ROLLED BY']);
  });
  it('a spell\'s OWN HIT the same', () => {
    const { values } = card(1);
    fireEvent.click(within(screen.getByRole('group', { name: 'Bolt OWN HIT rolls' })).getByRole('button', { name: 'A SKILL\'S ROLL' }));
    expect(values().hit).toBe('roll handgun');
    fireEvent.click(within(screen.getByRole('group', { name: 'Bolt OWN HIT rolls' })).getByRole('button', { name: 'TYPED DICE' }));
    expect(values().hit).toBe('1d20');
  });
  it('+ HOW MUCH IT HIT BY adds it to the DAMAGE once', () => {
    const { values } = card(0);
    fireEvent.click(screen.getByRole('button', { name: 'Add how much it hit by to Pistol DAMAGE' }));
    expect(values().damage).toBe('3d6 + @hit_by');
    expect(screen.queryByRole('button', { name: 'Add how much it hit by to Pistol DAMAGE' })).toBeNull();
  });
});

describe('on ACTIONS', () => {
  const TYPES = [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', on_sheet: 'equipped', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] }];
  const LIST = [['pistol', 'Pistol', 'ROLL HANDGUN'], ['knife', 'Knife', 'ROLL KNIVES'], ['axe', 'Axe', '1d20 + 2']].map(([id, label, hit]) => ({ id, label, needs: 'carried', features: [], type: 'weapons', values: { hit, damage: '1d8' } }));
  const CHANGES = [{ id: 'best', label: 'Best', keep: 'highest' }, { id: 'aimed', label: 'Aimed' }];
  const line = (name: string) => ({ name, qty: 1, enc: '', bundled: false, carry: 'readied', location: '', type: 'weapons' });
  const DATA = { name: 'Wren', inventory: JSON.stringify([line('Pistol'), line('Knife'), line('Axe')]), _worked: { luck: { current: 2, most: 3 } } } as unknown as SheetData;
  const LUCK = { name: 'EDGE', each: 'plus', on: ['check', 'plain'] };
  const template = (more: object = {}) => ({
    id: 'sys_0123456789abcdef', name: 'Skilled', tabs: ['STATS', 'GEAR'], opens: 'STATS', header: { nameField: 'name' }, actions: { kinds: [], moves: [] },
    rolls: [{ id: 'check', label: 'Check', changes: CHANGES, fields: ['handgun'] }, { id: 'plain', label: 'Plain', changes: [], fields: ['knives'] }, { id: 'swing', label: 'Swing', hits: true, changes: [{ id: 'edge', label: 'Edge' }], fields: [] }],
    conditionPicks: [{ id: 'braced', name: 'Braced', turns_on: [{ change: 'aimed', rolls: ['check'] }] }],
    items: { slots: [], installs: [], types: TYPES, list: LIST }, sections: [{ id: 'gear', label: 'GEAR', layout: 'inventory', tab: 'GEAR', fields: [] }], ...more,
  }) as unknown as SheetTemplate;
  const reads = (texts: string[]) => texts.map((t) => (/^ROLL/.test(t)
    ? { ok: true, low: 1, high: 6, used: [], names: [], worked: [t === 'ROLL HANDGUN' ? { dice: [{ count: 1, sides: 10 }], add: 14, type: null } : { dice: [], add: 0, type: null, pool: 6 }],
      skill: t === 'ROLL HANDGUN' ? { field: 'handgun', roll: 'check', label: 'Handgun', with: 'Dexterity' } : { field: 'knives', roll: 'plain', label: 'Knives' } }
    : { ok: true, low: 3, high: 22, used: [], names: [], worked: [{ dice: [{ count: 1, sides: 20 }], add: 2, type: null }] }));
  const open = async (more: object = {}, props: Partial<React.ComponentProps<typeof SheetRenderer>> = {}) => {
    const onGearRoll = vi.fn(async (): Promise<unknown> => ({ ok: true, hit: true }));
    render(<SheetRenderer template={template(more)} data={DATA} onFieldChange={vi.fn()} onRoll={vi.fn()} onGearRoll={onGearRoll as never} onReadGearLines={async (t) => reads(t) as never} {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'ACTIONS' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Roll Pistol HIT' }).textContent).toBe('1d10+14'));
    return onGearRoll;
  };
  const hit = async (name: string) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: `Roll ${name} HIT` })); }); };
  const box = () => screen.queryByRole('dialog', { name: /^Roll / });
  it('its button says what it throws, whose roll it is beside it; a HIT\'s own changes are beside typed dice alone', async () => {
    await open();
    expect(screen.getByRole('button', { name: 'Roll Knife HIT' }).textContent).toBe('6 DICE');
    expect(screen.getByText('HANDGUN WITH DEXTERITY')).toBeTruthy();
    expect(screen.getAllByRole('group', { name: /^How .* rolls$/ }).map((g) => g.getAttribute('aria-label'))).toEqual(['How Axe rolls']);
  });
  it('with changes to pick it asks in the skill\'s own box, what a condition picks lit; ROLL sends them', async () => {
    const rolled = await open({}, { conditionsOn: '[{"id":"braced"}]' });
    await hit('Pistol');
    expect(rolled).not.toHaveBeenCalled();
    expect(box()!.getAttribute('aria-label')).toBe('Roll Pistol HIT · Handgun');
    expect(screen.getByRole('note', { name: 'Why' }).textContent).toContain('BRACED');
    fireEvent.click(within(box()!).getByRole('radio', { name: 'BEST' }));
    await act(async () => { fireEvent.click(within(box()!).getByRole('button', { name: 'ROLL' })); });
    expect(rolled.mock.calls).toEqual([[0, 'hit', undefined, undefined, ['best', 'aimed'], undefined]]);
    expect(box()).toBeNull();
  });
  it('with nothing to pick and no luck it rolls at once, as typed dice do', async () => {
    const rolled = await open();
    await hit('Knife');
    expect([rolled.mock.calls, box()]).toEqual([[[1, 'hit', undefined, undefined, [], undefined]], null]);
    await hit('Axe');
    expect([rolled.mock.calls.length, box()]).toEqual([2, null]);
  });
  it('with luck to spend it asks too, its points in the box; those set aside go with it and are set aside no more', async () => {
    const rolled = await open({ luck: LUCK });
    await hit('Knife');
    fireEvent.click(within(box()!).getByRole('button', { name: 'EDGE 2 of 3' }));
    await act(async () => { fireEvent.click(within(box()!).getByRole('button', { name: 'ROLL' })); });
    expect(rolled.mock.calls).toEqual([[1, 'hit', undefined, undefined, [], 2]]);
    await hit('Knife');
    expect(within(box()!).getByRole('button', { name: 'EDGE 1 of 3' }).getAttribute('aria-pressed')).toBe('false');
  });
  it('luck that isn\'t for that roll, or all spent, is not asked for', async () => {
    const rolled = await open({ luck: { ...LUCK, on: ['swing'] } });
    await hit('Knife');
    expect([rolled.mock.calls.length, box()]).toEqual([1, null]);
    cleanup();
    const spent = await open({ luck: LUCK }, { data: { ...DATA, _worked: { luck: { current: 0, most: 3 } } } as unknown as SheetData });
    await hit('Knife');
    expect([spent.mock.calls.length, box()]).toEqual([1, null]);
  });
  it('CANCEL rolls nothing', async () => {
    const rolled = await open();
    await hit('Pistol');
    await act(async () => { fireEvent.click(within(box()!).getByRole('button', { name: 'CANCEL' })); });
    expect([rolled.mock.calls.length, box()]).toEqual([0, null]);
  });
});
