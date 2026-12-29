import React, { useState } from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, within, fireEvent, waitFor, act } from '@testing-library/react';
import { createRequire } from 'module';

// The players' tray, stood in for: its lines, and the real ROLL AGAIN buttons on the page's pretend socket. The tray itself is the journey's.
vi.mock('../DiceTray', async () => {
  const R = await import('react');
  const { RollOffers } = await import('../RollOffers');
  const { offerNow } = await import('../../sheets/rollOffers');
  type Row = { historyString: string };
  return {
    DiceTrayWindow: ({ socketRef }: { socketRef: { current: { on: (e: string, f: (x: never) => void) => void; off: (e: string, f: (x: never) => void) => void } } }) => {
      const [rows, setRows] = R.useState<Row[]>([]);
      R.useEffect(() => {
        const s = socketRef.current;
        const on = { diceRollHistory: (r: Row[]) => setRows(r), diceRollBroadcast: (r: Row) => setRows((l) => [...l, r]) };
        for (const [e, f] of Object.entries(on)) s.on(e, f as never);
        return () => { for (const [e, f] of Object.entries(on)) s.off(e, f as never); };
      }, [socketRef]);
      return R.createElement('div', { 'data-testid': 'try-tray' }, ...rows.map((r, i) => R.createElement('div', { key: i, role: 'listitem' }, r.historyString)),
        R.createElement(RollOffers, { offer: offerNow(rows), socketRef: socketRef as never }));
    },
  };
});

import { FeaturesEditor } from '../FeaturesEditor';
import { CriticalHits } from '../CriticalHits';
import { RollOffers } from '../RollOffers';
import { LearnSpells } from '../LearnSpells';
import { CastButton } from '../CastControls';
import { TryItPage } from '../TryItPage';
import { choiceLists, featureList, type Feature } from '../../sheets/choices';
import { HINTS } from '../../sheets/builderHelp';
import { tierList } from '../../sheets/npcs';
import type { LearnWorked } from '../../sheets/learning';
import type { ItemShown } from '../../sheets/gearItems';
import type { Definition, systemsApi } from '../../sheets/systemsApi';

/** Dice that roll again, and what a feature offers after seeing a roll (approved mockup docs/mockups/spells-attacks-rerolls.html, parts 13 and 14, 2026-12-29). */

const req = createRequire(import.meta.url);
const { effectiveSheet, starterSheet, fieldsOf } = req('../../../../backend/systemBuilder/sheet.js');
const { checkDefinition } = req('../../../../backend/systemBuilder/definition.js');
const { tryHealth } = req('../../../../backend/systemBuilder/tryHealth.js');
const { npcSheetOf } = req('../../../../backend/systemBuilder/npc.js');
const { rollTier } = req('../../../../backend/systemBuilder/tierRolls.js');
const { trySheet } = req('../../../../backend/systemBuilder/trySheet.js');
const { renderOf } = req('../../../../backend/systemBuilder/runtime.js');
const { withImprovements } = req('../../../../backend/systemBuilder/improvements.js');
const { previewDerived } = req('../../../../backend/systemBuilder/derived.js');
afterEach(cleanup);

const WEAPONS = { id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'two_hands', label: 'TWO HANDS', kind: 'damage' }] };
const GAME = (feature: object = {}, more: object = {}, listed: object = {}) => ({
  format: 1, name: 'Againfall', core: { health: { model: 'pool' } }, damage: { apply: 'auto', critical: { is: 'face' } }, npc: { tiers: [{ id: 'brute', label: 'BRUTE', hp: 18, defense: 30 }] },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
  rolls: [{ id: 'attack', label: 'Attack', hits: true, dice: [{ count: '1', sides: 20 }] },
    { id: 'save', label: 'Save', by: ['abilities'], dice: [{ count: '1', sides: 20 }], changes: [{ id: 'advantage', label: 'Advantage', extra: { dice: 1, keep: 'highest' } }] }],
  choices: [{ id: 'paths', one: 'Path', many: 'Paths', ...listed, options: [{ id: 'bold', label: 'Bold', features: [{ id: 'stubborn', label: 'Stubborn', ...feature }] }] }],
  items: { types: [WEAPONS, { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }] }],
    list: [{ id: 'sword', label: 'Sword', type: 'weapons', values: { hit: '1d20', damage: '1d8' } }] },
  ...more,
}) as unknown as Definition;
const USES = { uses: { count: '1', refill: 'long_rest' } };

const open = (def: Definition) => {
  let now = def;
  const Harness = () => {
    const [d, setD] = useState(def);
    const list = choiceLists(d)[0];
    return <FeaturesEditor definition={d} edit={(next) => { now = next; setD(next); }} list={list} option={list.options[0]} />;
  };
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: /STUBBORN/ }));
  return () => featureList(choiceLists(now)[0].options[0])[0] as Feature;
};
const row = (n = 1) => within(screen.getByRole('group', { name: `Change ${n}` }));
const pick = (name: string, words: string) => {
  const box = row().getByRole('combobox', { name }) as HTMLSelectElement;
  fireEvent.change(box, { target: { value: [...box.options].find((o) => o.textContent === words)!.value } });
};
const type = (name: string, value: string) => fireEvent.change(row().getByRole('textbox', { name }), { target: { value } });
const press = (name: string) => fireEvent.click(row().getByRole('button', { name }));

describe('a "?" beside each new box', () => {
  const said = (key: string) => screen.queryByRole('note', { name: HINTS[key] });
  it('KEEPS on a die rolled again, OF on DAMAGE', () => {
    open(GAME({ changes: [{ damage: 'any', again: '1' }] }));
    expect(said('choices.rollKeeps')).toBeTruthy(); expect(said('choices.rollOf')).toBeTruthy();
    cleanup();
    open(GAME({ changes: [{ roll: 'save', change: 'advantage' }] }));
    expect(said('choices.rollKeeps')).toBeNull(); expect(said('choices.rollOf')).toBeNull();
  });
  it('FROM LEVEL, and PICK FROM where it teaches', () => {
    const levelled = GAME();
    open({ ...levelled, choices: [...(levelled.choices as object[]), { id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage' }] }] } as unknown as Definition);
    expect(said('choices.fromLevel')).toBeTruthy(); expect(said('choices.learnsKnown')).toBeNull();
    cleanup();
    open(GAME({ learns: { count: 1 } }));
    expect(said('choices.learnsKnown')).toBeTruthy();
  });
});

describe('CHANGES A ROLL', () => {
  const SAVE = { changes: [{ roll: 'save', change: 'advantage' }] };
  it('ROLLS AGAIN: a die showing so much, keeping which, and when', () => {
    const feature = open(GAME(SAVE));
    pick('Change 1: which', 'ROLLS AGAIN');
    expect(feature().changes).toEqual([{ roll: 'save', again: '1' }]);
    type('Change 1: a die showing', '2');
    const keeps = () => row().getAllByRole('button').filter((b) => /ONE$/.test(b.textContent ?? '')).map((b) => [b.textContent, b.getAttribute('aria-pressed')]);
    expect(keeps()).toEqual([['THE NEW ONE', 'true'], ['THE BETTER ONE', 'false']]);
    press('THE BETTER ONE');
    expect(keeps()).toEqual([['THE NEW ONE', 'false'], ['THE BETTER ONE', 'true']]);
    type('Change 1: only if', '@this > 0');
    expect(feature().changes).toEqual([{ roll: 'save', again: '2', keep: 'better', if: '@this > 0' }]);
    pick('Change 1: roll', 'ATTACK');
    expect(feature().changes![0]).toMatchObject({ roll: 'attack', again: '2', keep: 'better' });
    press('THE NEW ONE');
    expect(feature().changes![0]).not.toHaveProperty('keep');
    pick('Change 1: which', 'COUNTS AT LEAST');
    expect(feature().changes![0]).toEqual({ roll: 'attack', least: '', if: '@this > 0' });
    expect(row().queryByRole('textbox', { name: 'Change 1: a die showing' })).toBeNull();
  });
  it('up to 20 of them, as the server takes', () => {
    const many = (n: number) => GAME({ changes: Array.from({ length: n }, () => ({ roll: 'save', again: '1' })) });
    const wrong = (n: number) => checkDefinition(many(n)).problems.filter((p: { where: string }) => /changes$/.test(p.where)).map((p: { message: string }) => p.message);
    expect([wrong(20), wrong(21)]).toEqual([[], ['At most 20']]);
    const add = () => (screen.getByRole('button', { name: '+ CHANGE' }) as HTMLButtonElement).disabled;
    open(many(19)); expect(add()).toBe(false); cleanup();
    open(many(20)); expect(add()).toBe(true);
  });
  it('of DAMAGE: which, and whose; back to a roll', () => {
    const feature = open(GAME(SAVE));
    pick('Change 1: roll', 'DAMAGE, MELEE');
    expect(feature().changes).toEqual([{ damage: 'melee', again: '1' }]);
    expect((row().getByRole('combobox', { name: 'Change 1: which' }) as HTMLSelectElement).disabled).toBe(true);
    pick('Change 1: whose damage', 'WEAPONS: TWO HANDS');
    type('Change 1: a die showing', '2');
    expect(feature().changes).toEqual([{ damage: 'melee', again: '2', column: 'weapons.two_hands' }]);
    expect(checkDefinition(GAME({ changes: feature().changes })).problems).toEqual([]);
    pick('Change 1: roll', 'DAMAGE, ANY');
    pick('Change 1: whose damage', 'ALL OF IT');
    expect(feature().changes).toEqual([{ damage: 'any', again: '2' }]);
    pick('Change 1: roll', 'SAVE');
    expect(feature().changes).toEqual([{ roll: 'save', again: '2' }]);
  });
  it('a column that is gone still shows; no DAMAGE to pick in a game with none', () => {
    open(GAME({ changes: [{ damage: 'any', again: '1', column: 'claws' }] }));
    expect((row().getByRole('combobox', { name: 'Change 1: whose damage' }) as HTMLSelectElement).value).toBe('claws');
    cleanup();
    open(GAME(SAVE, { items: { types: [{ id: 'rope', label: 'ROPE' }], list: [] } }));
    expect(row().getByRole('combobox', { name: 'Change 1: roll' }).textContent).toBe('ATTACKSAVE');
  });
  it('OFFERS A REROLL and ADDS A DIE: each spends a use, said where there is none', () => {
    const feature = open(GAME({ ...SAVE, ...USES }));
    pick('Change 1: which', 'OFFERS A REROLL');
    expect(row().getByText(/^A button in the dice tray/)).toBeTruthy();
    press('THE BETTER ONE');
    expect(feature().changes).toEqual([{ roll: 'save', offer: 'again', keep: 'better' }]);
    pick('Change 1: which', 'ADDS A DIE');
    expect(row().queryByRole('button', { name: 'THE BETTER ONE' })).toBeNull();
    type('Change 1: adds', '1d8');
    expect(feature().changes).toEqual([{ roll: 'save', offer: 'die', add: '1d8' }]);
    expect(checkDefinition(GAME({ ...USES, changes: feature().changes })).problems).toEqual([]);
    pick('Change 1: roll', 'ATTACK');
    expect(feature().changes).toEqual([{ roll: 'attack', offer: 'die', add: '1d8' }]);
    pick('Change 1: which', 'ROLLS AGAIN');
    expect(feature().changes).toEqual([{ roll: 'attack', again: '1' }]);
    cleanup();
    open(GAME({ changes: [{ roll: 'save', offer: 'again' }] }));
    expect(row().getByText(/^It spends a use each time: give this feature USES/)).toBeTruthy();
  });
});

describe('who a feature is for', () => {
  it('ONLY FOR A LATER CLASS, or their first: one or the other', () => {
    const feature = open(GAME({}, {}, { levelled: true }));
    const sw = (name: string) => screen.getByRole('switch', { name });
    fireEvent.click(sw('ONLY FOR A LATER PATH'));
    expect(feature()).toMatchObject({ later: true });
    fireEvent.click(sw('ONLY FOR THEIR FIRST PATH'));
    expect(feature()).toMatchObject({ first: true });
    expect(feature()).not.toHaveProperty('later');
    fireEvent.click(sw('ONLY FOR THEIR FIRST PATH'));
    expect(feature()).not.toHaveProperty('first');
    expect(screen.queryByLabelText('FROM LEVEL')).toBeNull();
  });
  it('FROM LEVEL, on one with no level of its own, in a game with levels; kept as the box is left', () => {
    const LEVELS = { derived: [{ id: 'level', label: 'Level', formula: '1' }] };
    const feature = open(GAME({}, LEVELS));
    const box = () => screen.getByLabelText('FROM LEVEL') as HTMLInputElement;
    const set = (value: string) => { fireEvent.change(box(), { target: { value } }); fireEvent.blur(box()); };
    fireEvent.change(box(), { target: { value: '3' } });
    expect(feature()).not.toHaveProperty('from_level');
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(feature().from_level).toBe(3);
    set('1');
    expect(feature()).not.toHaveProperty('from_level');
    expect(box().value).toBe('');
    cleanup();
    open(GAME());
    expect(screen.queryByLabelText('FROM LEVEL')).toBeNull();
    cleanup();
    open(GAME({ from_level: 4 }));
    expect(box().value).toBe('4');
  });
});

describe('a critical\'s dice', () => {
  const show = (def: Definition) => {
    let now = def;
    const Harness = () => { const [d, setD] = useState(def); return <CriticalHits definition={d} edit={(next) => { now = next; setD(next); }} />; };
    render(<Harness />);
    return () => (now.damage as { critical: Record<string, unknown> }).critical;
  };
  it('NOT SPELLS, in a game with spells, and as it was after NONE', () => {
    const critical = show(GAME());
    expect(screen.queryByRole('switch', { name: 'NOT SPELLS' })).toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: 'How many more of its first die' }), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('switch', { name: 'NOT SPELLS' }));
    expect(critical()).toMatchObject({ more: '1', more_spells: false });
    fireEvent.click(screen.getByRole('button', { name: 'NONE' }));
    fireEvent.click(screen.getByRole('button', { name: 'A FACE' }));
    expect(critical()).toMatchObject({ more: '1', more_spells: false });
    fireEvent.click(screen.getByRole('switch', { name: 'NOT SPELLS' }));
    expect(critical()).not.toHaveProperty('more_spells');
    cleanup();
    show(GAME({}, { items: { types: [WEAPONS], list: [] }, damage: { critical: { is: 'face', more: '1' } } }));
    expect(screen.queryByRole('switch', { name: 'NOT SPELLS' })).toBeNull();
  });
});

describe('spells they know', () => {
  it('the builder: PICK FROM, and A SLOT AND A USE where it has uses', () => {
    const feature = open(GAME({ ...USES, learns: { count: 1, least: 1, most: 1 } }, {}, { levelled: true }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Pick from' })).getByRole('button', { name: 'SPELLS THEY KNOW' }));
    expect(feature().learns).toMatchObject({ known: true });
    fireEvent.click(screen.getByRole('button', { name: 'A SLOT AND A USE' }));
    expect(feature().learns).toMatchObject({ known: true, paid: 'both' });
    fireEvent.click(within(screen.getByRole('group', { name: 'Pick from' })).getByRole('button', { name: 'NEW SPELLS' }));
    expect(feature().learns).not.toHaveProperty('known');
    fireEvent.click(screen.getByRole('button', { name: 'THE WHOLE LIST' }));
    expect(screen.queryByRole('group', { name: 'Pick from' })).toBeNull();
  });
  it('the sheet: PICK, and taken back it stays in the book', () => {
    const items = [{ id: 'bolt', label: 'Bolt', needs: 'worn', features: [], type: 'spells', values: { level: 1 } }, { id: 'dart', label: 'Dart', needs: 'worn', features: [], type: 'spells', values: { level: 1 } }] as unknown as ItemShown[];
    const learn: LearnWorked = { feature: 'mastery', count: 2, learned: ['bolt'], left: 1, classes: [], least: 1, most: 1, offers: ['dart'], past: [], known: true };
    const ask = vi.fn();
    const props = { label: 'Mastery', items, can: true, takeBack: true, ask } as unknown as Omit<React.ComponentProps<typeof LearnSpells>, 'learn'>;
    const { rerender } = render(<LearnSpells {...props} learn={learn} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pick Dart' }));
    expect(ask).toHaveBeenCalledWith({ kind: 'learn', feature: 'mastery', item: 'dart' });
    const back = screen.getByRole('button', { name: 'Take back Bolt' });
    expect([back.textContent, back.title]).toEqual(['PICKED ×', 'Take it back: it stays in the book']);
    rerender(<LearnSpells {...props} learn={{ ...learn, learned: [], offers: [] }} />);
    expect(screen.getByText('Nothing in the book to pick yet.')).toBeTruthy();
  });
  it('CAST says how many of the use it takes are left, and is held at none', () => {
    const casting = { free: false, open: false, onCast: vi.fn(), noSlot: null } as unknown as React.ComponentProps<typeof CastButton>['casting'];
    const item = (left: number) => ({ id: 'thief', label: 'Thief', needs: 'worn', features: [], also: { feature: 'fates', name: 'Fates', left } }) as unknown as ItemShown;
    const { rerender } = render(<CastButton item={item(1)} casting={casting} />);
    const button = () => screen.getByRole('button', { name: 'CAST Thief' }) as HTMLButtonElement;
    expect([button().textContent, button().disabled]).toEqual(['CAST · 1 LEFT', false]);
    rerender(<CastButton item={item(0)} casting={casting} />);
    expect([button().textContent, button().disabled, button().title]).toEqual(['CAST · 0 LEFT', true, expect.stringContaining('No Fates left')]);
  });
});

describe('ROLL AGAIN in the tray', () => {
  const OFFER = { id: 7, offers: [{ feature: 'stubborn', label: 'Stubborn', does: 'again' as const, left: 1 }, { feature: 'guided', label: 'Guided', does: 'die' as const, add: '1d8', left: 2 }] };
  it('a button each, held while it is asked, and why where it wasn\'t', () => {
    let ack: (a?: object) => void = () => {};
    const emit = vi.fn((...args: unknown[]) => { ack = args[2] as typeof ack; });
    const ref = { current: { emit, on: vi.fn(), off: vi.fn() } };
    const { rerender } = render(<RollOffers offer={OFFER} socketRef={ref as never} />);
    const buttons = () => within(screen.getByRole('group', { name: 'After seeing it' })).getAllByRole('button') as HTMLButtonElement[];
    expect(buttons().map((b) => b.textContent)).toEqual(['STUBBORN: ROLL AGAIN · 1 LEFT', 'GUIDED: ADD 1d8 · 2 LEFT']);
    fireEvent.click(buttons()[1]);
    expect(emit).toHaveBeenCalledWith('takeRollOffer', { id: 7, feature: 'guided' }, expect.any(Function));
    expect(buttons().map((b) => b.disabled)).toEqual([true, true]);
    act(() => ack({ ok: false, error: 'No Guided left' }));
    expect(screen.getByRole('alert').textContent).toBe('No Guided left');
    expect(buttons()[0].disabled).toBe(false);
    fireEvent.click(buttons()[0]);
    expect(screen.queryByRole('alert')).toBeNull();
    act(() => ack());
    expect(screen.getByRole('alert').textContent).toBe('No answer from the server');
    // Another roll's: the last one's refusal isn't its.
    rerender(<RollOffers offer={{ ...OFFER, id: 8 }} socketRef={ref as never} />);
    expect(screen.queryByRole('alert')).toBeNull();
    act(() => ack({ ok: true }));
    rerender(<RollOffers offer={null} socketRef={ref as never} />);
    expect(screen.queryByRole('group')).toBeNull();
  });
});

describe('on TRY IT', () => {
  const api = (rng: () => number) => ({
    previewSheet: vi.fn(async (def: Definition) => ({ ok: true, value: { sheet: effectiveSheet(def), starter: starterSheet(def) } })),
    previewValues: vi.fn(async (def: Definition) => ({ ok: true, value: previewDerived({ lookups: def.lookups, derived: def.derived }, (def.samples ?? {}) as object) })),
    previewRender: vi.fn(async (def: Definition) => ({ ok: true, value: { render: renderOf('sys_0000000000000000', withImprovements(def)) } })),
    trySheet: vi.fn(async (def: Definition, state: { gm?: boolean; action: { act: string } } & object) => {
      const r = trySheet(def, { ...state, gm: state.gm === true }, { rng });
      return r.ok || r.ask ? { ok: true, value: r } : { ok: false, error: r.error, status: 400 };
    }),
    tryHealth: vi.fn(async (def: Definition, state: object) => ({ ok: true, value: tryHealth(def, state) })),
    tryTier: vi.fn(async (def: Definition, tier: string, level: number) => {
      const fields = new Map(fieldsOf(npcSheetOf(def)).map((f: { id: string }) => [f.id, f]));
      return { ok: true, value: rollTier(tierList(def).find((x) => x.id === tier)!, level, fields, { hp: 9999, defense: 99 }) };
    }),
  });
  const region = (name: string) => within(screen.getByRole('region', { name }));
  const lines = () => screen.queryAllByRole('listitem').map((l) => l.textContent ?? '');
  const play = async (feature: object, rng: () => number) => {
    const server = api(rng);
    render(<TryItPage definition={GAME({ ...USES, ...feature })} api={server as unknown as ReturnType<typeof systemsApi>} />);
    const character = region('Made-up character');
    fireEvent.click(await character.findByRole('button', { name: 'CHARACTER' }));
    fireEvent.click(await within(await character.findByRole('group', { name: 'Pick a Path' })).findByRole('button', { name: /BOLD/ }));
    await waitFor(() => expect(server.trySheet.mock.calls.some((c) => c[1].action.act === 'choices')).toBe(true));
    fireEvent.click(await region('The GM\'s hand').findByRole('button', { name: 'ADD EVERY ITEM' }));
    await waitFor(() => expect(screen.getByTestId('try-log').textContent).toContain('GAVE EVERY ITEM'));
    return { server, character };
  };
  it('a HIT added to is judged at the NPC anew, a use spent, and offered no more', async () => {
    const { server, character } = await play({ changes: [{ roll: 'attack', offer: 'die', add: '1d20 + 10' }] }, () => 0.5);
    fireEvent.click(region('An NPC to fight').getByRole('button', { name: 'MAKE AN NPC' }));
    fireEvent.click(await region('An NPC to fight').findByRole('button', { name: 'ATTACK IT' }));
    fireEvent.click(character.getByRole('button', { name: 'ACTIONS', exact: true } as never));
    fireEvent.click(await character.findByRole('button', { name: /HIT.*Sword|Sword.*HIT/i }));
    await waitFor(() => expect(screen.getByTestId('try-log').textContent).toContain('MISS'));
    fireEvent.click(await screen.findByRole('button', { name: 'STUBBORN: ADD 1d20 + 10 · 1 LEFT' }));
    await waitFor(() => expect(lines().some((l) => /added STUBBORN to Sword HIT/.test(l))).toBe(true));
    await waitFor(() => expect(screen.getByTestId('try-log').textContent).toContain('BRUTE · 32 VS DEFENSE 30 · HIT'));
    expect(screen.queryByRole('group', { name: 'After seeing it' })).toBeNull();
    expect(server.trySheet.mock.calls.at(-1)![1].action).toMatchObject({ act: 'offer', feature: 'stubborn' });
  });
});
