import React, { useState } from 'react';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRequire } from 'module';
import { DamageTypesPage } from '../DamageTypesPage';
import { ArmorLines } from '../ArmorLines';
import { TokenArmor } from '../TokenArmor';
import { SheetRenderer } from '../SheetRenderer';
import { HINTS } from '../../sheets/builderHelp';
import type { SheetTemplate } from '../../sheets';
import type { Definition } from '../../sheets/systemsApi';

/**
 * What armor takes off a hit on the screens (approved mockup docs/mockups/armor.html, all A, 2026-12-29): the DAMAGE TYPES page's block with
 * an example under each choice, and what is left of it under somebody's health, an NPC's shown to players by the GM.
 */
const { checkDefinition } = createRequire(import.meta.url)('../../../../backend/systemBuilder/definition.js');
afterEach(cleanup);

const GAME = {
  format: 1, name: 'Plates', stats: [{ id: 'main', label: 'MAIN', stats: [{ id: 'tough', label: 'Toughness' }] }],
  items: {
    types: [
      { id: 'armor', label: 'Armor', one: 'Armor', columns: [{ id: 'plate', label: 'Plate', kind: 'count' }, { id: 'stops', label: 'Stops', kind: 'number' }] },
      { id: 'shield', label: 'Shields', one: 'Shield', columns: [{ id: 'left', label: 'Shield', kind: 'count' }] },
    ], list: [],
  },
} as unknown as Definition;
const open = (start: Definition = GAME) => {
  const edits: Definition[] = [];
  const Harness = () => {
    const [def, setDef] = useState(start);
    return <DamageTypesPage definition={def} edit={(next) => { edits.push(next); setDef(next); }} />;
  };
  render(<Harness />);
  const panel = within(screen.getByRole('region', { name: 'What armor takes off' }));
  const pick = (group: string, name: string) => userEvent.click(within(panel.getByRole('group', { name: group })).getByRole('button', { name }));
  return { panel, pick, armor: () => (edits.at(-1)!.damage as { armor?: object } | undefined)?.armor, last: () => edits.at(-1)!, words: () => panel.getByRole('status').textContent };
};

describe('on the DAMAGE TYPES page', () => {
  it('nothing to start, and nothing else shown', () => {
    const { panel, words } = open();
    expect(within(panel.getByRole('group', { name: 'Off each hit' })).getByRole('button', { name: 'NOTHING' }).getAttribute('aria-pressed')).toBe('true');
    expect(within(panel.getByRole('group', { name: 'Soaks first' })).getByRole('button', { name: 'NOTHING' }).getAttribute('aria-pressed')).toBe('true');
    expect(panel.queryAllByRole('combobox')).toEqual([]);
    expect(words()).toBe('Armor stops none of a hit\'s damage. It can still make somebody harder to hit.');
  });

  it('SOME OF IT: a column picked, its example, the log\'s words, and each setting beside it, kept as the server reads it', async () => {
    const { panel, pick, armor, last, words } = open();
    await pick('Off each hit', 'SOME OF IT');
    expect(words()).toBe('Pick what comes off each hit.');
    expect(panel.queryByRole('note', { name: /an example$/ })).toBeNull();
    expect(panel.queryByRole('group', { name: 'Wears down' })).toBeNull();
    await userEvent.selectOptions(panel.getByRole('combobox', { name: 'HOW MUCH' }), 'ARMOR · PLATE (WHAT IS LEFT)');
    const example = () => panel.getByRole('note', { name: 'How much, an example' }).textContent;
    expect(example()).toContain('THE LOG SAYSARMOR STOPS 11 · TAKES 7 OF 18');
    await pick('Several worn', 'THE BEST ONE');
    await pick('Wears down', 'WHEN ANY GETS THROUGH');
    expect(example()).toContain('PLATE WEARS DOWN 11 → 10');
    const by = panel.getByRole('spinbutton', { name: 'Wears down by' });
    await userEvent.clear(by);
    await userEvent.type(by, '2', { initialSelectionStart: 0, initialSelectionEnd: 9 });
    await userEvent.selectOptions(panel.getByRole('combobox', { name: 'NOT AGAINST' }), 'POISON');
    await userEvent.selectOptions(panel.getByRole('combobox', { name: 'NOT AGAINST' }), 'FIRE');
    await userEvent.click(panel.getByRole('button', { name: 'Armor counts against FIRE again' }));
    await userEvent.type(panel.getByRole('spinbutton', { name: 'At least this much gets through' }), '1');
    await pick('Armor or resistances first', 'RESISTANCES FIRST');
    expect(armor()).toEqual({ is: 'armor.plate', several: 'best', not: ['poison'], least: 1, order: 'resist', wears: 'through', by: 2 });
    expect(checkDefinition(last()).problems).toEqual([]);
    expect(words()).toBe('Each hit is lowered by PLATE of the best one worn, but not POISON damage. Resistances count before it. At least 1 always gets through. PLATE goes down by 2 each time any gets through.');
    // Off, and on again: as it was.
    await pick('Off each hit', 'NOTHING');
    expect(last().damage).toBeUndefined();
    await pick('Off each hit', 'SOME OF IT');
    expect(armor()).toMatchObject({ is: 'armor.plate', by: 2, not: ['poison'] });
  });

  it('every setting has its words beside it', () => {
    const { panel } = open({ ...GAME, damage: { armor: { is: 'armor.plate', wears: 'through', soak: 'shield.left' } } } as unknown as Definition);
    const keys = Object.keys(HINTS).filter((k) => k.startsWith('damage.armor')) as (keyof typeof HINTS)[];
    expect(keys).toHaveLength(9);
    for (const k of keys) expect(panel.getAllByRole('note', { name: HINTS[k] }), k).toHaveLength(1);
  });

  it('a NUMBER can\'t wear down, and the page says what to do about it', async () => {
    const { panel, pick } = open();
    await pick('Off each hit', 'SOME OF IT');
    await userEvent.selectOptions(panel.getByRole('combobox', { name: 'HOW MUCH' }), 'ARMOR · STOPS (A NUMBER)');
    expect(panel.queryByRole('group', { name: 'Wears down' })).toBeNull();
    expect(panel.getByText(/make its column a COUNT on the ITEMS page/)).toBeTruthy();
    await userEvent.selectOptions(panel.getByRole('combobox', { name: 'HOW MUCH' }), 'TOUGHNESS');
    expect(panel.queryByRole('group', { name: 'Several worn' })).toBeNull();
    expect(panel.queryByText(/make its column a COUNT/)).toBeNull();
  });

  it('SOAKS FIRST alone, given back when picked again; with no COUNT in the game, where to make one', async () => {
    const { panel, pick, armor, words } = open();
    await pick('Soaks first', 'UNTIL IT RUNS OUT');
    await userEvent.selectOptions(panel.getByRole('combobox', { name: 'HOW MUCH' }), 'SHIELDS · SHIELD (WHAT IS LEFT)');
    expect(armor()).toEqual({ soak: 'shield.left' });
    expect(panel.getByRole('note', { name: 'Soaks first, an example' }).textContent).toContain('SHIELD STOPS 15: 15 → 0 · TAKES 3 OF 18');
    expect(words()).toBe('SHIELD takes the whole hit until it runs out. Resistances count on what is left.');
    await pick('Soaks first', 'NOTHING');
    expect(armor()).toBeUndefined();
    await pick('Soaks first', 'UNTIL IT RUNS OUT');
    expect(armor()).toEqual({ soak: 'shield.left' });
    cleanup();
    const bare = open({ format: 1, name: 'Bare' } as unknown as Definition);
    await bare.pick('Soaks first', 'UNTIL IT RUNS OUT');
    expect(bare.panel.getByText(/add a COUNT column/)).toBeTruthy();
  });

  it('a column gone from the draft still shows, for its problem', () => {
    const { panel } = open({ ...GAME, damage: { armor: { is: 'armor.gone' } } } as Definition);
    expect((panel.getByRole('combobox', { name: 'HOW MUCH' }) as HTMLSelectElement).value).toBe('armor.gone');
  });
});

const ARMOR = { soak: { label: 'SHIELD', now: 9, most: 15 }, off: { label: 'PLATE', text: '10 OF 11', now: 10, most: 11 } };
describe('under somebody\'s health', () => {
  it('the soak a thin bar with its numbers, what comes off each hit a line; none, nothing', () => {
    render(<ArmorLines armor={ARMOR} />);
    const bar = screen.getByRole('meter', { name: 'SHIELD' });
    expect([bar.getAttribute('aria-valuenow'), bar.getAttribute('aria-valuemax'), (bar.firstElementChild as HTMLElement).style.width]).toEqual(['9', '15', '60%']);
    expect(screen.getByText('9/15')).toBeTruthy();
    expect(screen.getByText('ARMOR · PLATE 10 OF 11')).toBeTruthy();
    cleanup();
    render(<><ArmorLines armor={null} /><ArmorLines armor={{ soak: { label: 'SHIELD', now: 0, most: 0 } }} /></>);
    expect(screen.getAllByRole('group', { name: 'Armor' })).toHaveLength(1);
    expect((screen.getByRole('meter').firstElementChild as HTMLElement).style.width).toBe('0%');
  });

  it('on a sheet\'s strip, from what the server worked out on it', () => {
    const template = { id: 'generic', name: 'Generic', tabs: ['STATS'], header: { nameField: 'name', hpField: 'hp', hpMaxField: 'hp_max' }, sections: [] } as unknown as SheetTemplate;
    const token = { id: 7, name: 'KES', shape: 'rhombus', owner: 'kes', hp_current: 14, hp_max: 20, hp_temp: 0, conditions: '[]', injuries: '{}' };
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) })));
    const vitals = { token, owner: 'kes', system: 'generic', authToken: 'tok', socket: { emit: () => {}, on: () => {}, off: () => {} }, reload: () => {} } as never;
    render(<SheetRenderer template={template} data={{ name: 'Kes', hp: 14, hp_max: 20, _worked: { armor: ARMOR } } as never} onFieldChange={() => {}} vitals={vitals} />);
    expect(screen.getByRole('meter', { name: 'SHIELD' })).toBeTruthy();
    vi.unstubAllGlobals();
  });
});

describe('on a token\'s HEALTH', () => {
  let view: object;
  let puts: { url: string; body: unknown; auth: string }[];
  let refuse: string | null;
  beforeEach(() => {
    puts = [];
    refuse = null;
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method !== 'PUT') return { ok: true, json: async () => view };
      if (refuse) return { ok: false, json: async () => ({ error: refuse }) };
      const body = JSON.parse(String(init.body)) as { revealed: string[] };
      puts.push({ url, body, auth: (init.headers as Record<string, string>).Authorization });
      view = { ...view, revealed: body.revealed };
      return { ok: true, json: async () => ({}) };
    }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('the GM REVEALs an NPC\'s and hides it again, its revealed resistances kept', async () => {
    view = { on: true, npc: true, revealed: ['fire'], armor: ARMOR };
    render(<TokenArmor locationId={7} authToken="tok" />);
    expect(await screen.findByRole('group', { name: 'Armor' })).toBeTruthy();
    expect(screen.getByText('PLAYERS DON\'T SEE ITS ARMOR')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Reveal its armor to players' }));
    expect(puts).toEqual([{ url: '/api/locations/7/revealed', body: { revealed: ['fire', '_armor'] }, auth: 'Bearer tok' }]);
    expect(await screen.findByText('PLAYERS SEE ITS ARMOR')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Hide its armor from players' }));
    expect(puts[1].body).toEqual({ revealed: ['fire'] });
    refuse = 'NOT YOURS';
    await userEvent.click(await screen.findByRole('button', { name: 'Reveal its armor to players' }));
    expect((await screen.findByRole('alert')).textContent).toBe('NOT YOURS');
  });

  it('a player\'s own to read; under a strip only the GM\'s REVEAL; nothing without armor', async () => {
    view = { on: true, armor: ARMOR };
    const { rerender, container } = render(<TokenArmor locationId={7} />);
    expect(await screen.findByRole('group', { name: 'Armor' })).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    rerender(<TokenArmor locationId={7} revealOnly />);
    expect(container.innerHTML).toBe('');
    cleanup();
    view = { on: true, npc: true, revealed: [], armor: ARMOR };
    render(<TokenArmor locationId={7} revealOnly />);
    expect(await screen.findByRole('button', { name: 'Reveal its armor to players' })).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Armor' })).toBeNull();
  });
});
