import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent, waitFor, act, renderHook } from '@testing-library/react';

import { SheetRenderer } from '../SheetRenderer';
import { RollChooser } from '../RollChooser';
import { NpcSheetWindow } from '../NpcSheetWindow';
import { ControlledNpcSheetWindow } from '../ControlledNpcSheetWindow';
import { usePlayerSheet } from '../../hooks/usePlayerSheet';
import { registerCustomTemplate, clearCustomTemplates } from '../../sheets/customTemplates';
import type { SheetTemplate, SheetData, SheetField } from '../../sheets/types';

vi.mock('../DraggableWindow', () => ({ DraggableWindow: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

/**
 * What is picked beside a HIT (approved mockup docs/mockups/spells-attacks-rerolls.html, parts 9 and 10, 2026-12-29): on the ACTIONS tab,
 * by the player or by a condition, on them or on who they attack; the same in the chooser a check opens; and on every sheet that attacks.
 */
const CHANGES = [{ id: 'advantage', label: 'Advantage', keep: 'highest' }, { id: 'disadvantage', label: 'Disadvantage', keep: 'lowest' }];
const PUSH = { id: 'push', label: 'Push', cost: { from: 'nerve', label: 'Nerve', amount: 1, adds: false } };
const PICKS = [{ id: 'poisoned', name: 'Poisoned', turns_on: [{ change: 'disadvantage', rolls: ['attack', 'check'] }] }, { id: 'prone', name: 'Prone', on_them: [{ change: 'advantage', way: 'melee' }] }];
const TYPES = [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', on_sheet: 'equipped', columns: [{ id: 'range', label: 'RANGE', kind: 'text' }, { id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] }];
const LIST = [['axe', 'Axe', { range: 'melee', hit: '1d20 + 2', damage: '1d8' }], ['club', 'Club', { range: 'melee', hit: '1d20', damage: '1d4' }], ['net', 'Net', { damage: '1d2' }]]
  .map(([id, label, values]) => ({ id, label, needs: 'carried', features: [], type: 'weapons', values, ...(id === 'club' ? { attacks: 'ranged' } : {}) }));
const line = (name: string) => ({ name, qty: 1, enc: '', bundled: false, carry: 'readied', location: '', type: 'weapons' });
const DATA = { name: 'Wren', might: 3, nerve: 1, inventory: JSON.stringify([line('Axe'), line('Club'), line('Net')]) } as unknown as SheetData;
const templateWith = (more: object = {}) => ({
  id: 'sys_0123456789abcdef', name: 'Edgewise', tabs: ['STATS', 'GEAR'], opens: 'STATS', header: { nameField: 'name' }, actions: { kinds: [], moves: [] },
  rolls: [{ id: 'attack', label: 'Attack', hits: true, changes: [...CHANGES, PUSH] }], conditionPicks: PICKS, items: { slots: [], installs: [], types: TYPES, list: LIST },
  sections: [{ id: 'main', label: 'MAIN', layout: 'grid', tab: 'STATS', fields: [{ id: 'might', label: 'Might', type: 'number', roll: { formula: '', label: 'Check' }, customRolls: [{ id: 'check', label: 'Check', changes: CHANGES }] }] },
    { id: 'gear', label: 'GEAR', layout: 'inventory', tab: 'GEAR', fields: [] }], ...more,
}) as unknown as SheetTemplate;

type Props = Partial<React.ComponentProps<typeof SheetRenderer>>;
const open = (props: Props = {}, template = templateWith()) => {
  const onGearRoll = vi.fn(async (): Promise<unknown> => ({ ok: true, hit: true }));
  let set: (p: Props) => void = () => {};
  const Sheet = () => { const [more, setMore] = useState(props); set = setMore; return <SheetRenderer template={template} data={DATA} onFieldChange={vi.fn()} onGearRoll={onGearRoll as never} onRoll={vi.fn()} {...more} />; };
  render(<Sheet />);
  fireEvent.click(screen.getByRole('button', { name: 'ACTIONS' }));
  return { onGearRoll, set: (p: Props) => act(() => set(p)) };
};
const beside = (name: string) => within(screen.getByRole('group', { name: `How ${name} rolls` }));
const lit = (name: string) => beside(name).getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent);
const press = (name: string, change: RegExp) => fireEvent.click(beside(name).getByRole('button', { name: change }));
const hit = async (name: string) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: `Roll ${name} HIT` })); }); };
const says = (name: string) => screen.queryByRole('note', { name: `${name}'s HIT` })?.textContent ?? null;

beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); clearCustomTemplates(); vi.unstubAllGlobals(); });

describe('beside every HIT', () => {
  it('its changes, one lit or neither; HIT rolls at once with what is lit, then nothing is', async () => {
    const { onGearRoll } = open();
    expect(beside('Axe').getAllByRole('button').map((b) => b.textContent)).toEqual(['ADVANTAGE', 'DISADVANTAGE', 'PUSH · −1']);
    expect([says('Axe'), screen.queryByRole('group', { name: 'How Net rolls' })]).toEqual([null, null]);
    press('Axe', /^ADV/);
    press('Axe', /^DIS/);
    press('Axe', /^PUSH/);
    expect([lit('Axe'), lit('Club'), says('Axe')]).toEqual([['DISADVANTAGE', 'PUSH · −1'], [], 'Your own pick, for this roll.']);
    fireEvent.click(screen.getByRole('button', { name: 'Roll Axe DAMAGE' }));
    expect(onGearRoll).toHaveBeenLastCalledWith(0, 'damage');
    await hit('Axe');
    expect(onGearRoll).toHaveBeenLastCalledWith(0, 'hit', undefined, undefined, ['disadvantage', 'push']);
    expect(lit('Axe')).toEqual([]);
    await hit('Axe');
    expect(onGearRoll).toHaveBeenLastCalledWith(0, 'hit', undefined, undefined, []);
  });
  it('one there is not enough for can\'t be pressed, and says why', () => {
    open({ data: { ...DATA, nerve: 0 } as unknown as SheetData });
    const push = beside('Axe').getByRole('button', { name: /^PUSH/ }) as HTMLButtonElement;
    expect([push.disabled, push.title]).toEqual([true, 'COSTS 1 NERVE · YOU HAVE 0']);
  });
  it('what the server refuses is said under the weapon it was rolled for, until something else is pressed', async () => {
    open({ onGearRoll: vi.fn(async () => ({ ok: false, error: 'HIT isn\'t dice and a number' })) as never });
    await hit('Axe');
    expect(await screen.findByRole('alert', { name: 'Axe\'s HIT' })).toBeTruthy();
    expect(screen.queryByRole('alert', { name: 'Club\'s HIT' })).toBeNull();
    press('Axe', /^ADV/);
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('a game with no roll ROLLED BY HIT shows HIT alone, asked for as it ever was', async () => {
    const { onGearRoll } = open({}, templateWith({ rolls: [{ id: 'attack', label: 'Attack', changes: CHANGES }] }));
    expect(screen.queryByRole('group', { name: 'How Axe rolls' })).toBeNull();
    await hit('Axe');
    expect(onGearRoll).toHaveBeenLastCalledWith(0, 'hit');
  });
});

describe('a condition picks one by itself', () => {
  it('on them: lit and said why; turned off for one roll, and lit again after', async () => {
    const { onGearRoll } = open({ conditionsOn: '[{"id":"poisoned"}]' });
    expect([lit('Axe'), lit('Club'), says('Axe')]).toEqual([['DISADVANTAGE'], ['DISADVANTAGE'], 'DISADVANTAGE: POISONED. Press it to turn it off.']);
    press('Axe', /^DIS/);
    expect([lit('Axe'), says('Axe')]).toEqual([[], 'POISONED says DISADVANTAGE. You turned it off.']);
    await hit('Axe');
    expect(onGearRoll).toHaveBeenLastCalledWith(0, 'hit', undefined, undefined, []);
    expect(lit('Axe')).toEqual(['DISADVANTAGE']);
    await hit('Axe');
    expect(onGearRoll).toHaveBeenLastCalledWith(0, 'hit', undefined, undefined, ['disadvantage']);
  });
  it('on who they attack, by the weapon\'s way; both together, a straight roll', () => {
    const { set } = open({ aimedAt: { target: 'RAT', way: 'melee', changes: [{ change: 'advantage', because: ['PRONE'], way: 'melee' }] } });
    expect([lit('Axe'), says('Axe')]).toEqual([['ADVANTAGE'], 'ADVANTAGE: PRONE. Press it to turn it off.']);
    // The Club is thrown: a melee attack's is not its own.
    expect([lit('Club'), says('Club')]).toEqual([[], null]);
    press('Axe', /^ADV/);
    expect(lit('Axe')).toEqual([]);
    // What the conditions say changed: the pick made on the old words is let go.
    set({ aimedAt: { target: 'RAT', way: 'melee', changes: [{ change: 'advantage', because: ['PRONE'], way: 'melee' }] }, conditionsOn: '[{"id":"poisoned"}]' });
    expect([lit('Axe'), says('Axe')]).toEqual([[], 'DISADVANTAGE: POISONED · ADVANTAGE: PRONE. They cancel to a straight roll.']);
    set({ aimedAt: null, conditionsOn: '[]' });
    expect(says('Axe')).toBeNull();
    press('Axe', /^ADV/);
    set({ conditionsOn: '[{"id":"poisoned"}]' });
    expect(lit('Axe')).toEqual(['DISADVANTAGE']);
  });
  it('on a check, in its chooser: picked with why, and theirs to change', () => {
    const onRoll = vi.fn();
    const field = { id: 'might', label: 'Might', type: 'number', customRolls: [{ id: 'check', label: 'Check', changes: CHANGES }, { id: 'other', label: 'Other', changes: CHANGES }] } as unknown as SheetField;
    const chooser = () => render(<RollChooser field={field} data={{}} onRoll={onRoll} onCancel={vi.fn()} reasonsFor={(id) => (id === 'check' ? [{ change: 'disadvantage', because: ['POISONED'] }] : [])} />);
    chooser();
    const why = () => screen.queryByRole('note', { name: 'Why' })?.textContent ?? null;
    expect(why()).toBe('DISADVANTAGE: POISONED. Yours to change.');
    fireEvent.click(screen.getByRole('button', { name: 'ROLL' }));
    expect(onRoll).toHaveBeenLastCalledWith({ rollId: 'check', changes: ['disadvantage'] }, undefined);
    fireEvent.click(screen.getByRole('radio', { name: 'STRAIGHT ROLL' }));
    expect(why()).toBe('POISONED says DISADVANTAGE. You turned it off.');
    fireEvent.click(screen.getByRole('button', { name: 'ROLL' }));
    expect(onRoll).toHaveBeenLastCalledWith({ rollId: 'check', changes: [] }, undefined);
    fireEvent.click(screen.getByRole('radio', { name: 'ADVANTAGE' }));
    fireEvent.click(screen.getByRole('radio', { name: 'OTHER' }));
    expect(why()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'ROLL' }));
    expect(onRoll).toHaveBeenLastCalledWith({ rollId: 'other', changes: [] }, undefined);
  });
  it('the sheet hands its chooser what is on it', () => {
    open({ conditionsOn: '[{"id":"poisoned"}]' });
    fireEvent.click(screen.getByRole('button', { name: 'STATS' }));
    fireEvent.click(screen.getByRole('button', { name: 'Roll Check' }));
    expect(screen.getByRole('note', { name: 'Why' }).textContent).toContain('POISONED');
  });
});

describe('on every sheet that attacks', () => {
  const GAME = 'sys_eeeeeeeeeeeeeee9';
  const aim = (as: number | null, sheet: number | null) => [{ as, sheet, target: 'KES', way: 'melee', changes: [{ change: 'advantage', because: ['PRONE'], way: 'melee' }] }];
  const socket = () => {
    const heard: Record<string, ((a: unknown) => void)[]> = {};
    return { emit: vi.fn((e: string, _p?: unknown, ack?: (a: unknown) => void) => { if (e === 'requestSheetRoll') ack?.({ ok: true }); }), off: vi.fn(), on: vi.fn((e: string, fn: (a: unknown) => void) => { (heard[e] ??= []).push(fn); }), hear: (e: string, data: unknown) => act(async () => { (heard[e] ?? []).forEach((fn) => fn(data)); }) };
  };
  const place = { pos: { x: 0, y: 0 }, setPos: vi.fn(), onClose: vi.fn() };
  beforeEach(() => {
    registerCustomTemplate({ id: GAME, name: 'Edgewise', parts: {}, derived: [], words: {}, actions: { kinds: [], moves: [] }, rolls: [{ id: 'attack', label: 'Attack', hits: true, fields: [], changes: CHANGES }], condition_changes: PICKS,
      sheet: { sections: [{ id: 'gear', label: 'GEAR', layout: 'inventory', fields: [] }] }, items: { slots: [], installs: [], types: TYPES, list: LIST } } as never);
    vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, json: async () => (/\/api\/(settings|systems\/conditions)/.test(String(url)) ? [] : { id: 7, username: 'gm', system: GAME, portrait_url: null, is_npc: 1, conditions: '[]', data: DATA }) })));
  });
  const WINDOWS = {
    'the GM\'s window of an NPC': (s: ReturnType<typeof socket>) => <NpcSheetWindow token="t" npcId={7} npcLabel="Orc" socket={s} locationId={9} {...place} />,
    'a player\'s of one given to them': (s: ReturnType<typeof socket>) => <ControlledNpcSheetWindow token="t" locationId={9} name="Orc" socket={s} {...place} />,
  };
  it.each(Object.entries(WINDOWS))('%s: its own attack only, and what is lit is sent', async (_, windowOf) => {
    const s = socket();
    render(windowOf(s));
    fireEvent.click(await screen.findByRole('button', { name: 'ACTIONS' }));
    expect(s.emit.mock.calls.filter((c) => c[0] === 'attackAimsAsk')).toHaveLength(1);
    await s.hear('attackAims', aim(null, null));
    expect(lit('Axe')).toEqual([]);
    await s.hear('attackAims', aim(9, 7));
    expect(lit('Axe')).toEqual(['ADVANTAGE']);
    await hit('Axe');
    expect(s.emit.mock.calls.find((c) => c[0] === 'requestSheetRoll')![1]).toMatchObject({ gear: { line: 0, column: 'hit', changes: ['advantage'] } });
    await s.hear('attackAims', []);
    await waitFor(() => expect(lit('Axe')).toEqual([]));
  });
  it('a player\'s own sheet, in either place it is drawn: their own attack, and what is lit sent', async () => {
    const s = socket();
    const { result } = renderHook(() => usePlayerSheet(s as never, 'wren'));
    await s.hear('attackAims', aim(9, 7));
    expect(result.current.sheetProps.aimedAt).toBeNull();
    await s.hear('attackAims', aim(null, null));
    expect(result.current.sheetProps.aimedAt).toMatchObject({ target: 'KES' });
    await act(async () => { await result.current.sheetProps.onGearRoll!(0, 'hit', undefined, undefined, ['advantage']); await result.current.sheetProps.onGearRoll!(0, 'hit', undefined, undefined, []); });
    expect(s.emit.mock.calls.filter((c) => c[0] === 'requestSheetRoll').map((c) => c[1])).toEqual([{ gear: { line: 0, column: 'hit', changes: ['advantage'] } }, { gear: { line: 0, column: 'hit' } }]);
  });
});
