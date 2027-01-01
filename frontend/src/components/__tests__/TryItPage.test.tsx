import React, { useState } from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, within, fireEvent, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRequire } from 'module';

// The players' tray (8t2b), stood in for: as the real one, it asks its socket for the history, hears rolls, and shows each
// one's line; the 3D throw itself is the browser journey's (builder-try-sheet).
vi.mock('../DiceTray', async () => {
  const R = await import('react');
  type Row = { historyString: string };
  type Sock = { on: (e: string, f: (x: never) => void) => void; off: (e: string, f: (x: never) => void) => void; emit: (e: string) => void };
  return {
    DiceTrayWindow: ({ socketRef, docked }: { socketRef: { current: Sock }; docked?: boolean }) => {
      const [lines, setLines] = R.useState<string[]>([]);
      R.useEffect(() => {
        const s = socketRef.current;
        const history = (rows: Row[]) => setLines(rows.map((r) => r.historyString));
        const heard = (r: Row) => setLines((l) => [...l, r.historyString]);
        s.on('diceRollHistory', history as never);
        s.on('diceRollBroadcast', heard as never);
        s.emit('requestDiceHistory');
        return () => { s.off('diceRollHistory', history as never); s.off('diceRollBroadcast', heard as never); };
      }, [socketRef]);
      return R.createElement('div', { 'data-testid': 'try-tray', 'data-docked': String(!!docked) }, ...lines.map((l, i) => R.createElement('div', { key: i }, l)));
    },
  };
});

import { TryItPage, TRY_IT_DELAY_MS } from '../TryItPage';
import type { Definition, systemsApi } from '../../sheets/systemsApi';
import { tierList } from '../../sheets/npcs';
import { HINTS } from '../../sheets/builderHelp';
import { STANDARD as DAMAGE_TYPES } from '../../sheets/damageTypes';

/**
 * The builder's TRY IT page (4c3). Approved mockup builder-try-it (2026-10-08): a throwaway
 * character on the draft, formulas from what is typed; health on a pretend token in the HEALTH
 * folder's own panels; an NPC from a tier at a level. Every answer comes from the server's own code.
 */

const req = createRequire(import.meta.url);
const { starterSheet, effectiveSheet, fieldsOf } = req('../../../../backend/systemBuilder/sheet.js');
const { previewDerived } = req('../../../../backend/systemBuilder/derived.js');
const { tryHealth } = req('../../../../backend/systemBuilder/tryHealth.js');
const { npcSheetOf } = req('../../../../backend/systemBuilder/npc.js');
const { rollTier } = req('../../../../backend/systemBuilder/tierRolls.js');
const { tryRest } = req('../../../../backend/systemBuilder/tryRest.js');
const { trySheet } = req('../../../../backend/systemBuilder/trySheet.js');
const { renderOf } = req('../../../../backend/systemBuilder/runtime.js');
const { withImprovements } = req('../../../../backend/systemBuilder/improvements.js');
const { metaOf } = req('../../../../backend/systemBuilder/runtime.js');
const { tierDataOf } = req('../../../../backend/systemBuilder/tierBrings.js');
const { armorShown } = req('../../../../backend/systemBuilder/armorTakes.js');

afterEach(() => { cleanup(); vi.useRealTimers(); });

const H: Definition = {
  format: 1,
  name: 'Hearth',
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'level', label: 'Level' }, { id: 'str', label: 'Strength' }] }],
  derived: [{ id: 'save', label: 'Save', formula: '16 - (@level + @str)' }],
  samples: { level: 3, str: 2 },
};
const TRACKS: Definition = { ...H, core: { health: { model: 'tracks', tracks: [{ id: 'physical', label: 'PHYSICAL' }, { id: 'stun', label: 'STUN' }], overflow: true } } };
const WITH_TIERS: Definition = { ...H, npc: { tiers: [
  { id: 'boss', label: 'BOSS', hp: '@level d10 + 10', defense: '14 + floor(@level / 2)', values: { level: '@level', str: '4d6' } },
  { id: 'mook', label: 'MOOK', hp: 5, defense: 10 },
] } };

type Api = ReturnType<typeof systemsApi>;
const serverApi = () => ({
  previewSheet: vi.fn(async (def: Definition) => ({ ok: true as const, value: { sheet: effectiveSheet(def), starter: starterSheet(def) } })),
  previewValues: vi.fn(async (def: Definition) => ({ ok: true as const, value: previewDerived({ lookups: def.lookups, derived: def.derived }, (def.samples ?? {}) as object) })),
  // The players' sheet as drawn, and what it does (8t2a): the server's own render copy and try route, every die its highest face.
  previewRender: vi.fn(async (def: Definition) => ({ ok: true as const, value: { render: renderOf('sys_0000000000000000', withImprovements(def)) } })),
  trySheet: vi.fn(async (def: Definition, state: { gm?: boolean; recoveryOpen?: boolean } & object) => {
    const r = trySheet(def, { ...state, gm: state.gm === true, recoveryOpen: state.recoveryOpen !== false }, { rng: () => 0.999999 });
    return r.ok || r.ask ? { ok: true as const, value: r } : { ok: false as const, error: r.error, status: 400 };
  }),
  tryHealth: vi.fn(async (def: Definition, state: object) => ({ ok: true as const, value: tryHealth(def, state) })),
  tryTier: vi.fn(async (def: Definition, tier: string, level: number) => {
    const t = tierList(def).find((x) => x.id === tier);
    if (!t) return { ok: false as const, error: 'No such tier', status: 404 };
    const fields = new Map(fieldsOf(npcSheetOf(def)).map((f: { id: string }) => [f.id, f]));
    return { ok: true as const, value: rollTier(t, level, fields, { hp: 9999, defense: 99 }) };
  }),
  // Every die shows its highest face, so a rolled rest is known.
  tryRest: vi.fn(async (def: Definition, state: object) => {
    const r = tryRest(def, state, () => 0.999999);
    return r.ok ? { ok: true as const, value: r } : { ok: false as const, error: r.error, status: 400 };
  }),
});

const open = (start: Definition = H, api: ReturnType<typeof serverApi> | null = serverApi()) => {
  const edits: Definition[] = [];
  const Harness = () => {
    const [def, setDef] = useState(start);
    return <TryItPage definition={def} edit={(next) => { edits.push(next); setDef(next); }} api={(api ?? undefined) as unknown as Api | undefined} />;
  };
  render(<Harness />);
  return { edits, last: () => edits[edits.length - 1], api };
};
const character = () => within(screen.getByRole('region', { name: 'Made-up character' }));
const health = () => within(screen.getByRole('region', { name: 'Health' }));
const npcBox = () => within(screen.getByRole('region', { name: 'An NPC to fight' }));
const valueOf = (label: string) => (character().getByLabelText(label) as HTMLInputElement).value;

/** HEARTH with rests (4f6c): a breather rolls, the end of a session sets a stat. */
const RESTED: Definition = { ...H, rests: {
  short_rest: { refills: [{ what: 'health', how: 'by', amount: '1d6 + @level' }] },
  end_of_session: { refills: [{ what: 'str', how: 'to', amount: '@level' }] },
  end_of_scene: { on: false },
} };
const restBox = () => within(screen.getByRole('region', { name: 'A rest' }));

describe('the sample\'s skill ranks (2026-12-25)', () => {
  const RANKED: Definition = { ...H, ranks: [{ id: 'prof', label: 'PROF', list: [{ name: 'UNTRAINED', worth: '0' }, { name: 'TRAINED', worth: '2' }, { name: 'EXPERT', worth: '4' }] }],
    stats: [...(H.stats as object[]), { id: 'skills', label: 'SKILLS', stats: [{ id: 'climb', label: 'Climb', rank: 'prof' }] }], samples: { level: 3, str: 2, climb: 1 } };

  it('are on its sheet, nothing offered for saving until one is picked, and saved as the rank picked', async () => {
    const { last } = open(RANKED);
    const climb = await waitFor(() => character().getByLabelText('Climb') as HTMLSelectElement);
    expect(climb.selectedOptions[0].textContent).toBe('TRAINED');
    // Once the server has worked it out, still so.
    await waitFor(() => expect(climb.closest('div')!.parentElement!.textContent).toContain('= 2'));
    expect(climb.selectedOptions[0].textContent).toBe('TRAINED');
    expect(screen.queryByRole('button', { name: 'SAVE AS THE SAMPLE CHARACTER' })).toBeNull();
    await userEvent.selectOptions(climb, 'EXPERT');
    await userEvent.click(await screen.findByRole('button', { name: 'SAVE AS THE SAMPLE CHARACTER' }));
    expect(last().samples).toEqual({ level: 3, str: 2, climb: 2 });
  });
});

describe('stress, sanity and the like (2026-12-23)', () => {
  it('+ moves it, its point\'s words in the log and its condition on the character; a rest eases it, said beside its line', async () => {
    open({ ...RESTED, conditions: { rattled: { name: 'Rattled' } }, gauges: { list: [{
      id: 'stress', name: 'STRESS', most: '9', points: [{ at: 2, put: 'rattled', say: 'Breathe.', off: true }], rests: [{ rest: 'short_rest', by: '1' }],
    }] } });
    const box = await screen.findByRole('group', { name: 'STRESS' });
    const log = () => screen.getByTestId('try-log').textContent;
    await userEvent.click(within(box).getByRole('button', { name: 'STRESS up' }));
    await waitFor(() => expect(within(box).getByRole('meter').getAttribute('aria-valuenow')).toBe('1'));
    await userEvent.click(within(box).getByRole('button', { name: 'STRESS up' }));
    await waitFor(() => expect(log()).toContain('RATTLED'));
    expect(log()).toContain('Breathe.');
    const conds = within(screen.getByRole('group', { name: 'Conditions' }));
    expect(conds.getByRole('group', { name: 'Rattled on the character' })).toBeTruthy();
    expect(screen.getByTestId('try-tray').textContent).toContain('STRESS 1 → 2');
    await userEvent.click(restBox().getByRole('button', { name: 'CALL A REST' }));
    await waitFor(() => expect(within(box).getByRole('meter').getAttribute('aria-valuenow')).toBe('1'));
    expect(log()).toContain('STRESS 2 → 1');
    await waitFor(() => expect(conds.queryByRole('group', { name: 'Rattled on the character' })).toBeNull());
  });
});

describe('CALL A REST', () => {
  it('rolls one of the draft\'s rests on the pretend token, logging the line the game would', async () => {
    const { api } = open(RESTED);
    await health().findByRole('button', { name: 'DAMAGE' });
    fireEvent.change(health().getByLabelText('Amount'), { target: { value: '8' } });
    await userEvent.click(health().getByRole('button', { name: 'DAMAGE' }));
    await waitFor(() => expect(health().getByText(/^2 \/ 10/)).toBeTruthy());
    expect(health().getByRole('img', { name: /Heart monitor/ }).getAttribute('data-band')).not.toBe('steady');
    expect(within(restBox().getByLabelText('Rest')).getAllByRole('option').map((o) => o.textContent)).toEqual(['SHORT REST', 'LONG REST', 'END OF SESSION']);
    await userEvent.click(restBox().getByRole('button', { name: 'CALL A REST' }));
    // 2 + a 6 + level 3, held to the maximum of 10.
    await waitFor(() => expect(health().getByText(/^10 \/ 10/)).toBeTruthy());
    expect(screen.getByTestId('try-log').textContent).toContain('SHORT REST · Sample: HP 2 → 10; rolled 1d6 + @level = 9 (1d6: 6)');
    expect(api!.tryRest.mock.calls[0][1]).toMatchObject({ rest: 'short_rest', roll: true, token: { current: 2, max: 10 } });
    // What others see is asked for again, for the token as the rest left it: a steady heartbeat.
    await waitFor(() => expect(api!.tryHealth).toHaveBeenLastCalledWith(expect.anything(), { token: { current: 10, max: 10, temp: 0 }, sheet: {} }));
    await waitFor(() => expect(health().getByRole('img', { name: /Heart monitor/ }).getAttribute('data-band')).toBe('steady'));
  });

  it('puts what a rest refilled back into the character, its formulas worked out again', async () => {
    open(RESTED);
    await waitFor(() => expect(valueOf('Save')).toBe('11'));
    fireEvent.change(restBox().getByLabelText('Rest'), { target: { value: 'end_of_session' } });
    await userEvent.click(restBox().getByRole('button', { name: 'CALL A REST' }));
    await waitFor(() => expect(valueOf('Strength')).toBe('3'));
    await waitFor(() => expect(valueOf('Save')).toBe('10'));
    expect(screen.getByTestId('try-log').textContent).toContain('END OF SESSION · Sample: Strength 2 → 3');
  });

  it('goes by the conditions on the character: one that ends at it is gone after (8t3a)', async () => {
    const { api } = open({ ...RESTED, conditions: { tired: { name: 'Tired', short: 'TIRED', ends: 'rest', at: ['short_rest'] } } });
    const conds = within(screen.getByRole('group', { name: 'Conditions' }));
    fireEvent.change(conds.getByLabelText('Condition to put on'), { target: { value: 'tired' } });
    fireEvent.click(conds.getByRole('button', { name: 'PUT ON' }));
    expect(conds.getByRole('group', { name: 'Tired on the character' })).toBeTruthy();
    await userEvent.click(restBox().getByRole('button', { name: 'CALL A REST' }));
    await waitFor(() => expect(conds.queryByRole('group', { name: 'Tired on the character' })).toBeNull());
    expect(api!.tryRest.mock.calls[0][1]).toMatchObject({ rest: 'short_rest', conditions: [{ id: 'tired' }] });
  });

  it('says when no rest is on, and what the server refused', async () => {
    open({ ...H, rests: { short_rest: { on: false }, long_rest: { on: false }, end_of_scene: { on: false }, end_of_session: { on: false } } });
    expect(await restBox().findByText('No rest is on: turn one on in RESTS.')).toBeTruthy();
    cleanup();
    const api = serverApi();
    api.tryRest.mockResolvedValueOnce({ ok: false as const, error: 'Not one of this system\'s rests', status: 400 } as never);
    open(RESTED, api);
    await userEvent.click(await restBox().findByRole('button', { name: 'CALL A REST' }));
    expect(await restBox().findByRole('alert')).toHaveTextContent('Not one of this system\'s rests');
  });

  it('redraws a custom model\'s panel from what the rest left: the second track cleared', async () => {
    open({ ...TRACKS, rests: { long_rest: { refills: [{ what: 'health', how: 'full' }] } } });
    await userEvent.click(within(await health().findByRole('group', { name: /track/i })).getByRole('button', { name: 'STUN' }));
    fireEvent.change(health().getByLabelText('MAX STUN'), { target: { value: '6' } });
    await userEvent.click(health().getByRole('button', { name: 'SET' }));
    fireEvent.change(health().getByLabelText('Amount'), { target: { value: '6' } });
    await userEvent.click(health().getByRole('button', { name: 'DAMAGE' }));
    // What others see: the stun track full.
    await waitFor(() => expect(health().getByTestId('second-track').textContent).toContain('STUN — FULL'));
    fireEvent.change(restBox().getByLabelText('Rest'), { target: { value: 'long_rest' } });
    await userEvent.click(restBox().getByRole('button', { name: 'CALL A REST' }));
    await waitFor(() => expect(health().getByTestId('second-track').textContent).toBe('STUN'));
  });

  it('can\'t be called without the server', () => {
    open(RESTED, null);
    expect((restBox().getByRole('button', { name: 'CALL A REST' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('the made-up character', () => {
  it('starts as the sample on the draft\'s own sheet, its formulas worked out by the server', async () => {
    open();
    await waitFor(() => expect(valueOf('Save')).toBe('11'));
    expect(valueOf('Strength')).toBe('2');
    // Who they are, on the CHARACTER tab beside STATS (2026-10-31).
    await userEvent.click(character().getByText('CHARACTER', { selector: 'button' }));
    expect(await character().findByDisplayValue('Sample character')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'SAVE AS THE SAMPLE CHARACTER' })).toBeNull();
  });

  it('works formulas out again from what is typed, saving nothing', async () => {
    const { edits } = open();
    await waitFor(() => expect(valueOf('Save')).toBe('11'));
    fireEvent.change(character().getByLabelText('Strength'), { target: { value: '6' } });
    await waitFor(() => expect(valueOf('Save')).toBe('7'));
    expect(edits).toEqual([]);
  });

  it('saves its stats as the sample when asked, and only its stats', async () => {
    const { last } = open();
    await waitFor(() => expect(valueOf('Save')).toBe('11'));
    fireEvent.change(character().getByLabelText('Strength'), { target: { value: '6' } });
    await userEvent.click(character().getByText('CHARACTER', { selector: 'button' }));
    fireEvent.change(character().getByDisplayValue('Sample character'), { target: { value: 'Vex' } });
    await userEvent.click(screen.getByRole('button', { name: 'SAVE AS THE SAMPLE CHARACTER' }));
    expect(last().samples).toEqual({ level: 3, str: 6 });
    expect(screen.queryByRole('button', { name: 'SAVE AS THE SAMPLE CHARACTER' })).toBeNull();
  });

  it('offers no SAVE AS THE SAMPLE CHARACTER with nowhere to save it, as on a built-in example', async () => {
    render(<TryItPage definition={H} api={serverApi() as unknown as Api} />);
    await waitFor(() => expect(valueOf('Save')).toBe('11'));
    fireEvent.change(character().getByLabelText('Strength'), { target: { value: '6' } });
    await waitFor(() => expect(valueOf('Save')).toBe('7'));
    expect(screen.queryByRole('button', { name: 'SAVE AS THE SAMPLE CHARACTER' })).toBeNull();
    expect(screen.getByRole('button', { name: 'RESET TO THE SAMPLE' })).toBeTruthy();
  });

  it('goes back to the sample on RESET, health and all', async () => {
    open();
    await waitFor(() => expect(valueOf('Save')).toBe('11'));
    fireEvent.change(character().getByLabelText('Strength'), { target: { value: '6' } });
    await userEvent.click(await health().findByRole('button', { name: 'DAMAGE' }));
    await screen.findByTestId('try-log');
    await userEvent.click(screen.getByRole('button', { name: 'RESET TO THE SAMPLE' }));
    expect(valueOf('Strength')).toBe('2');
    expect(screen.queryByTestId('try-log')).toBeNull();
    expect(health().getByText('10 / 10')).toBeTruthy();
  });

  it('shows a formula\'s mistake', async () => {
    open({ ...H, derived: [{ id: 'save', label: 'Save', formula: '16 - (' }] });
    expect((await screen.findByRole('alert')).textContent).toMatch(/derived save/);
  });

  it('the sheet, once asked for, is kept when the character\'s numbers come in first (2026-12-17)', async () => {
    const api = serverApi();
    const drawn = api.previewRender.getMockImplementation()!;
    let answer = () => {};
    api.previewRender.mockImplementation(async (def) => { await new Promise<void>((done) => { answer = done; }); return drawn(def); });
    open(H, api);
    await waitFor(() => expect(api.previewRender).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(api.trySheet).toHaveBeenCalled());
    await act(async () => { await new Promise((done) => setTimeout(done, TRY_IT_DELAY_MS + 100)); });
    expect(api.previewRender).toHaveBeenCalledTimes(1);
    await act(async () => { answer(); });
    expect(await character().findByLabelText('Strength')).toBeTruthy();
  });

  it('works formulas out only a moment after the last keystroke', async () => {
    vi.useFakeTimers();
    const { api } = open();
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    // Worked out by the try route as a save is (8t2a); the formulas' problems read beside it.
    const typed = () => api!.trySheet.mock.calls.filter((c) => (c[1] as { action: { act: string } }).action.act === 'typed');
    const before = typed().length;
    const problemsBefore = api!.previewValues.mock.calls.length;
    const str = character().getByLabelText('Strength');
    fireEvent.change(str, { target: { value: '4' } });
    fireEvent.change(str, { target: { value: '5' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(TRY_IT_DELAY_MS - 1); });
    expect(typed().length).toBe(before);
    expect(api!.previewValues.mock.calls.length).toBe(problemsBefore);
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(typed().length).toBe(before + 1);
    expect((typed().at(-1)![1] as { sheet: Record<string, unknown> }).sheet).toMatchObject({ level: 3, str: 5 });
    expect(api!.previewValues.mock.calls.length).toBe(problemsBefore + 1);
    expect(api!.previewValues.mock.calls.at(-1)![0].samples).toMatchObject({ level: 3, str: 5 });
  });
});

// A roll and a class list (8t2a): the players' sheet, played.
const PLAYED: Definition = {
  ...H,
  rolls: [{ id: 'check', label: 'Check', dice: [{ count: '1', sides: 20 }], add: '@this', by: ['str'] }],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [
    { id: 'soldier', label: 'Soldier', features: [{ id: 'rally', label: 'Rally', at: 2, uses: { count: '1' } }] },
  ] }],
};

describe('the players\' own sheet, every button tried on the server (8t2a)', () => {
  it('ROLL: made by the table\'s engine on what is typed, thrown in the players\' tray, fixed on the page (8t2b)', async () => {
    const { api } = open(PLAYED);
    expect(screen.getByTestId('try-tray').getAttribute('data-docked')).toBe('true');
    // Centered under the sheet (the user, 2026-12-03).
    expect(screen.getByTestId('try-tray-dock').style.alignSelf).toBe('center');
    const str = await character().findByLabelText('Strength');
    fireEvent.change(str, { target: { value: '4' } });
    fireEvent.click(await character().findByRole('button', { name: 'Roll Check' }));
    await waitFor(() => expect(screen.getByTestId('try-tray').textContent).toMatch(/Sample character rolled Check .*= 24/));
    expect(api!.trySheet.mock.calls.at(-1)![1]).toMatchObject({ action: { act: 'roll', fieldId: 'str' }, gm: false });
    // Open, a second roll is heard and thrown; the log is for everything else.
    fireEvent.click(character().getByRole('button', { name: 'Roll Check' }));
    await waitFor(() => expect(within(screen.getByTestId('try-tray')).getAllByText(/rolled Check/)).toHaveLength(2));
    expect(screen.queryByTestId('try-log')).toBeNull();
    // RESET TO THE SAMPLE forgets them.
    fireEvent.click(screen.getByRole('button', { name: 'RESET TO THE SAMPLE' }));
    await waitFor(() => expect(within(screen.getByTestId('try-tray')).queryAllByText(/rolled Check/)).toHaveLength(0));
  });

  it('AS THE PLAYER to start; AS THE GM asks the server as the GM, the sheet and tray the GM\'s', async () => {
    const { api } = open(PLAYED);
    const as = within(screen.getByRole('group', { name: 'Try it as' }));
    expect(as.getByRole('button', { name: 'AS THE PLAYER' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(as.getByRole('button', { name: 'AS THE GM' }));
    expect(as.getByRole('button', { name: 'AS THE GM' }).getAttribute('aria-pressed')).toBe('true');
    expect(as.getByRole('button', { name: 'AS THE PLAYER' }).getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(await character().findByRole('button', { name: 'Roll Check' }));
    await waitFor(() => expect(api!.trySheet.mock.calls.at(-1)![1]).toMatchObject({ action: { act: 'roll' }, gm: true }));
  });

  it('a pick and a level, as on SHEET.EXE; RESET TO THE SAMPLE forgets them', async () => {
    open(PLAYED);
    fireEvent.click(await character().findByRole('button', { name: 'CHARACTER', exact: true } as never));
    const classes = await character().findByRole('region', { name: 'Classes' });
    fireEvent.click(within(within(classes).getByRole('group', { name: 'Pick a Class' })).getByRole('button', { name: 'SOLDIER' }));
    const soldier = await within(classes).findByRole('group', { name: 'Soldier' });
    fireEvent.click(within(soldier).getByRole('button', { name: 'Soldier level up' }));
    await waitFor(() => expect(within(character().getByRole('region', { name: 'Classes' })).getByLabelText('Level 2: SOLDIER 2')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'RESET TO THE SAMPLE' }));
    await waitFor(() => expect(within(character().getByRole('region', { name: 'Classes' })).getByRole('group', { name: 'Pick a Class' })).toBeTruthy());
  });

  it('THE GM\'S HAND: GIVE AN ITEM and ADD EVERY ITEM onto the gear; none to give, it says where to make them', async () => {
    const { api } = open({ ...PLAYED, items: { list: [{ id: 'rope', label: 'Rope' }, { id: 'lamp', label: 'Lamp' }] } });
    const hand = within(screen.getByRole('region', { name: 'The GM\'s hand' }));
    fireEvent.change(hand.getByLabelText('Item to give'), { target: { value: 'lamp' } });
    fireEvent.click(hand.getByRole('button', { name: 'GIVE' }));
    await waitFor(() => expect(api!.trySheet.mock.calls.at(-1)![1]).toMatchObject({ action: { act: 'give', item: 'lamp' } }));
    await waitFor(() => expect(screen.getByTestId('try-log').textContent).toContain('GAVE Lamp'));
    fireEvent.click(hand.getByRole('button', { name: 'ADD EVERY ITEM' }));
    await waitFor(() => expect(api!.trySheet.mock.calls.at(-1)![1]).toMatchObject({ action: { act: 'give', every: true } }));
    await waitFor(() => expect(screen.getByTestId('try-log').textContent).toContain('GAVE EVERY ITEM'));
    fireEvent.click(await character().findByRole('button', { name: 'GEAR', exact: true } as never));
    await waitFor(() => expect(character().getByDisplayValue('Lamp')).toBeTruthy());
    expect(character().getByDisplayValue('Rope')).toBeTruthy();
    cleanup();
    open(PLAYED);
    expect(within(screen.getByRole('region', { name: 'The GM\'s hand' })).getByText('No items yet: make some in ITEMS.')).toBeTruthy();
  });

  it('GIVE XP as the GM, whichever way the switch is, said in the log; a milestone game GIVES A LEVEL instead (8t3a)', async () => {
    const { api } = open({ ...PLAYED, core: { advancement: ['levels'] }, levels: { top: 5, first: 100, ranges: [{ to: 5, x: 2 }] } });
    const hand = within(screen.getByRole('region', { name: 'The GM\'s hand' }));
    fireEvent.change(hand.getByLabelText('XP to give'), { target: { value: '250' } });
    fireEvent.click(hand.getByRole('button', { name: 'GIVE XP' }));
    await waitFor(() => expect(screen.getByTestId('try-log').textContent).toContain('GAVE 250 XP'));
    expect(api!.trySheet.mock.calls.map((c) => c[1] as { action: { act: string; amount?: number }; gm?: boolean }).filter((c) => c.action.act === 'xp'))
      .toEqual([expect.objectContaining({ action: { act: 'xp', amount: 250 }, gm: true })]);
    expect(hand.queryByRole('button', { name: 'GIVE A LEVEL' })).toBeNull();
    cleanup();
    open({ ...PLAYED, core: { advancement: ['milestone'] } });
    const milestone = within(screen.getByRole('region', { name: 'The GM\'s hand' }));
    expect(milestone.queryByLabelText('XP to give')).toBeNull();
    fireEvent.click(milestone.getByRole('button', { name: 'GIVE A LEVEL' }));
    await waitFor(() => expect(screen.getByTestId('try-log').textContent).toContain('GAVE A LEVEL'));
  });

  it('TURNS (8t4a): BEGIN, NEXT TURN and END OF ROUND do what a turn does, its rolls in the tray, the rest in the log', async () => {
    open({ ...PLAYED, conditions: {
      burning: { name: 'Burning', each_turn: [{ when: 'turn_start', does: 'damage', roll: '2' }] },
      dazed: { name: 'Dazed', ends: 'next_turn' },
      poisoned: { name: 'Poisoned', ends: 'rounds', rounds: 2 },
    } });
    const turns = within(screen.getByRole('region', { name: 'Turns' }));
    const at = () => screen.getByTestId('try-turns-at').textContent;
    expect(at()).toBe('NOT IN A FIGHT');
    expect(turns.queryByRole('button', { name: 'NEXT TURN' })).toBeNull();
    const conds = within(screen.getByRole('group', { name: 'Conditions' }));
    for (const id of ['burning', 'dazed', 'poisoned']) {
      fireEvent.change(conds.getByLabelText('Condition to put on'), { target: { value: id } });
      fireEvent.click(conds.getByRole('button', { name: 'PUT ON' }));
    }
    const poisoned = within(conds.getByRole('group', { name: 'Poisoned on the character' }));
    expect(poisoned.getByText('2 ROUNDS LEFT')).toBeTruthy();
    // BEGIN: the burn rolled into the tray, its HP taken off the token.
    fireEvent.click(turns.getByRole('button', { name: 'BEGIN' }));
    await waitFor(() => expect(at()).toBe('ROUND 1 · TURN 1'));
    await waitFor(() => expect(within(screen.getByTestId('try-tray')).getByText(/BURNING, START OF ITS TURN · rolled by the table: 2 → 2 DAMAGE · HP \d+ → \d+/)).toBeTruthy());
    expect(screen.getByTestId('try-log').textContent).toContain('ROUND 1 · TURN 1');
    const strip = await character().findByRole('group', { name: 'Vitals' });
    await waitFor(() => expect(within(strip).getByLabelText('Current HP').textContent).toBe('8'));
    // NEXT TURN: DAZED ends at the end of the turn it began; the rounds stay.
    fireEvent.click(turns.getByRole('button', { name: 'NEXT TURN' }));
    await waitFor(() => expect(at()).toBe('ROUND 1 · TURN 2'));
    await waitFor(() => expect(within(strip).getByLabelText('Current HP').textContent).toBe('6'));
    expect(screen.getByTestId('try-log').textContent).toContain('SAMPLE CHARACTER · DAZED: ENDED (the end of its next turn)');
    expect(conds.queryByRole('group', { name: 'Dazed on the character' })).toBeNull();
    expect(poisoned.getByText('2 ROUNDS LEFT')).toBeTruthy();
    // END OF ROUND: a round counted down.
    fireEvent.click(turns.getByRole('button', { name: 'END OF ROUND' }));
    await waitFor(() => expect(at()).toBe('ROUND 2 · TURN 1'));
    expect(poisoned.getByText('1 ROUND LEFT')).toBeTruthy();
    // + CONDITION on the strip (one without a number goes straight on) keeps the rounds left of those on.
    fireEvent.click(character().getByRole('button', { name: 'Put on a condition' }));
    fireEvent.click(await character().findByRole('option', { name: /DAZED/ }));
    await waitFor(() => expect(conds.getByRole('group', { name: 'Dazed on the character' })).toBeTruthy());
    expect(poisoned.getByText('1 ROUND LEFT')).toBeTruthy();
    // RESET TO THE SAMPLE: out of the fight.
    fireEvent.click(screen.getByRole('button', { name: 'RESET TO THE SAMPLE' }));
    expect(at()).toBe('NOT IN A FIGHT');
  });

  it('DYING (8t4b): down at 0 by the game\'s rule, the sheet\'s DYING box on the strip, DEATH SAVE into the tray, a save due on its turn, back up when healed', async () => {
    open({ ...PLAYED, dying: { way: 'count' }, conditions: { burning: { name: 'Burning', each_turn: [{ when: 'turn_start', does: 'damage', roll: '4' }] } } });
    const strip = await character().findByRole('group', { name: 'Vitals' });
    const hit = (button: 'DAMAGE' | 'HEAL', n: number) => {
      fireEvent.change(within(strip).getByRole('spinbutton', { name: 'Amount of HP' }), { target: { value: String(n) } });
      fireEvent.click(within(strip).getByRole('button', { name: button }));
    };
    const log = () => screen.getByTestId('try-log').textContent;
    hit('DAMAGE', 10);
    const box = within(await character().findByRole('region', { name: 'DYING' }));
    expect(log()).toContain('SAMPLE CHARACTER · DYING');
    expect(box.getByRole('img', { name: 'SAVES 0 of 3' })).toBeTruthy();
    // Out of a fight: DEATH SAVE at once, into the tray (every die its highest here).
    fireEvent.click(box.getByRole('button', { name: 'DEATH SAVE' }));
    await waitFor(() => expect(box.getByRole('img', { name: 'SAVES 1 of 3' })).toBeTruthy());
    expect(within(screen.getByTestId('try-tray')).getByText(/DEATH SAVE 1d20 \[20 = 20\] · 10 OR MORE · SUCCESS/)).toBeTruthy();
    // In TRY IT's fight its turn brings the save due; one out of turn is refused, as at the table.
    const conds = within(screen.getByRole('group', { name: 'Conditions' }));
    fireEvent.change(conds.getByLabelText('Condition to put on'), { target: { value: 'burning' } });
    fireEvent.click(conds.getByRole('button', { name: 'PUT ON' }));
    fireEvent.click(within(screen.getByRole('region', { name: 'Turns' })).getByRole('button', { name: 'BEGIN' }));
    await waitFor(() => expect(box.getByText('THEIR TURN')).toBeTruthy());
    expect(log()).toContain('SAMPLE CHARACTER IS DYING: DEATH SAVE');
    fireEvent.click(box.getByRole('button', { name: 'DEATH SAVE' }));
    await waitFor(() => expect(box.getByRole('img', { name: 'SAVES 2 of 3' })).toBeTruthy());
    fireEvent.click(box.getByRole('button', { name: 'DEATH SAVE' }));
    expect(await box.findByRole('alert')).toHaveTextContent('A DEATH SAVE WAITS FOR THEIR TURN');
    // Healed above 0: back up, the box gone.
    hit('HEAL', 3);
    await waitFor(() => expect(character().queryByRole('region', { name: 'DYING' })).toBeNull());
    expect(log()).toContain('SAMPLE CHARACTER · BACK UP');
    // Down again, then RESET TO THE SAMPLE: up.
    hit('DAMAGE', 10);
    await character().findByRole('region', { name: 'DYING' });
    fireEvent.click(screen.getByRole('button', { name: 'RESET TO THE SAMPLE' }));
    await waitFor(() => expect(character().queryByRole('region', { name: 'DYING' })).toBeNull());
  });

  it('DYING (8t4b): a natural that brings them back heals 1 HP, as HEAL does, and they are up', async () => {
    open({ ...PLAYED, dying: { way: 'count', naturals: [{ face: 20, then: 'back_up' }] } });
    const strip = await character().findByRole('group', { name: 'Vitals' });
    fireEvent.change(within(strip).getByRole('spinbutton', { name: 'Amount of HP' }), { target: { value: '10' } });
    fireEvent.click(within(strip).getByRole('button', { name: 'DAMAGE' }));
    fireEvent.click(within(await character().findByRole('region', { name: 'DYING' })).getByRole('button', { name: 'DEATH SAVE' }));
    await waitFor(() => expect(within(strip).getByLabelText('Current HP').textContent).toBe('1'));
    await waitFor(() => expect(character().queryByRole('region', { name: 'DYING' })).toBeNull());
    expect(screen.getByTestId('try-log').textContent).toContain('HEAL 1 → 1/10');
  });

  it('DYING (8t4b): a rest that heals them brings them back up', async () => {
    open({ ...PLAYED, dying: { way: 'count' }, rests: { short_rest: { refills: [{ what: 'health', how: 'full' }] } } });
    const strip = await character().findByRole('group', { name: 'Vitals' });
    fireEvent.change(within(strip).getByRole('spinbutton', { name: 'Amount of HP' }), { target: { value: '10' } });
    fireEvent.click(within(strip).getByRole('button', { name: 'DAMAGE' }));
    await character().findByRole('region', { name: 'DYING' });
    await userEvent.click(restBox().getByRole('button', { name: 'CALL A REST' }));
    await waitFor(() => expect(character().queryByRole('region', { name: 'DYING' })).toBeNull());
    expect(screen.getByTestId('try-log').textContent).toContain('SAMPLE CHARACTER · BACK UP');
  });

  it('ATTACK IT with the game\'s criticals: CRITICAL said, and its DAMAGE rolled as one', async () => {
    open({
      ...PLAYED,
      damage: { apply: 'auto', critical: { is: 'face', highest: 'hits', does: 'twice' } }, npc: { tiers: [{ id: 'brute', label: 'BRUTE', hp: 40, defense: 90 }] },
      items: { types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }] }], list: [{ id: 'sword', label: 'Sword', type: 'weapons', values: { damage: '1d8+2' } }] },
    } as unknown as Definition);
    const npc = within(screen.getByRole('region', { name: 'An NPC to fight' }));
    fireEvent.click(npc.getByRole('button', { name: 'MAKE AN NPC' }));
    const target = within(await npc.findByRole('group', { name: 'As a target' }));
    fireEvent.click(target.getByRole('button', { name: 'ATTACK IT' }));
    // Every die its highest, a 20.
    fireEvent.click(await character().findByRole('button', { name: 'Roll Check' }));
    const log = () => screen.getByTestId('try-log').textContent;
    await waitFor(() => expect(log()).toContain('SAMPLE CHARACTER → BRUTE · 22 VS DEFENSE 90 · CRITICAL · HIGHEST FACE'));
    expect(target.getByTestId('try-attack-at').textContent).toBe('CRITICAL: ROLL ITS DAMAGE FROM ACTIONS');
    fireEvent.click(within(screen.getByRole('region', { name: 'The GM\'s hand' })).getByRole('button', { name: 'ADD EVERY ITEM' }));
    fireEvent.click(character().getByRole('button', { name: 'ACTIONS', exact: true } as never));
    fireEvent.click(await character().findByRole('button', { name: /^Roll .*DAMAGE/ }));
    // 8 and 8, and 2 once.
    await waitFor(() => expect(target.getByTestId('try-target-hp').textContent).toBe('22/40'));
    expect(target.queryByTestId('try-attack-at')).toBeNull();
    // The next is a plain one again.
    fireEvent.click(character().getByRole('button', { name: /^Roll .*DAMAGE/ }));
    await waitFor(() => expect(screen.getAllByText(/rolled Sword DAMAGE 1d8 \+ 2/).length).toBeGreaterThan(0));
  });

  it('IT IS, a condition that makes a hit on it critical (2026-12-29); and how IT HITS BACK, where that matters', async () => {
    const { api } = open({
      ...PLAYED, damage: { apply: 'auto', critical: { is: 'face', at: '21' } }, npc: { tiers: [{ id: 'brute', label: 'BRUTE', hp: 40, defense: 5 }] },
      conditions: { stunned: { critical: 'any' }, held: { name: 'Held', critical: 'melee' }, dazed: { name: 'Dazed' } },
    } as unknown as Definition);
    const npc = within(screen.getByRole('region', { name: 'An NPC to fight' }));
    fireEvent.click(npc.getByRole('button', { name: 'MAKE AN NPC' }));
    const target = within(await npc.findByRole('group', { name: 'As a target' }));
    const its = within(target.getByRole('group', { name: 'Its conditions' }));
    expect(its.getAllByRole('button').filter((b) => b.textContent !== '?').map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([['STUNNED', 'false'], ['HELD', 'false']]);
    const log = () => screen.getByTestId('try-log').textContent;
    const swing = async () => { fireEvent.click(target.getByRole('button', { name: 'ATTACK IT' })); fireEvent.click(await character().findByRole('button', { name: 'Roll Check' })); };
    await swing();
    await waitFor(() => expect(log()).toContain('VS DEFENSE 5 · HIT'));
    fireEvent.click(target.getByRole('button', { name: 'CALL IT OFF' }));
    fireEvent.click(its.getByRole('button', { name: 'STUNNED' }));
    expect(log()).toContain('BRUTE IS STUNNED');
    await swing();
    await waitFor(() => expect(log()).toContain('VS DEFENSE 5 · CRITICAL · STUNNED'));
    fireEvent.click(its.getByRole('button', { name: 'STUNNED' }));
    expect([its.getByRole('button', { name: 'STUNNED' }).getAttribute('aria-pressed'), log()!.includes('BRUTE NO LONGER STUNNED')]).toEqual(['false', true]);
    const back = within(target.getByRole('group', { name: 'It hits back' }));
    fireEvent.change(back.getByRole('combobox', { name: 'How it attacks' }), { target: { value: 'ranged' } });
    fireEvent.click(back.getByRole('button', { name: 'IT HITS BACK' }));
    await waitFor(() => expect(api!.trySheet.mock.calls.at(-1)![1]).toMatchObject({ action: { act: 'hitBack', attack: { way: 'ranged' } } }));
    // Nothing to ask in a game where neither matters.
    cleanup();
    open(WITH_TIERS);
    fireEvent.click(screen.getByRole('button', { name: 'MAKE AN NPC' }));
    await screen.findByRole('group', { name: 'It hits back' });
    expect([screen.queryByRole('group', { name: 'Its conditions' }), screen.queryByRole('combobox', { name: 'How it attacks' })]).toEqual([null, null]);
  });

  it('a condition on it that picks a change on an attack (2026-12-29): offered, and lit beside HIT while the attack is aimed', async () => {
    const { api } = open({
      ...PLAYED, npc: { tiers: [{ id: 'brute', label: 'BRUTE', hp: 40, defense: 5 }] },
      rolls: [{ id: 'attack', label: 'Attack', hits: true, dice: [{ count: '1', sides: 20 }], changes: [{ id: 'edge', label: 'Edge', extra: { dice: 1, keep: 'highest' } }] }],
      items: { types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] }], list: [{ id: 'sword', label: 'Sword', type: 'weapons', values: { hit: '1d20', damage: '1d8' } }] },
      conditions: { prone: { on_them: [{ change: 'edge' }] } },
    } as unknown as Definition);
    const npc = within(screen.getByRole('region', { name: 'An NPC to fight' }));
    fireEvent.click(npc.getByRole('button', { name: 'MAKE AN NPC' }));
    const target = within(await npc.findByRole('group', { name: 'As a target' }));
    fireEvent.click(within(target.getByRole('group', { name: 'Its conditions' })).getByRole('button', { name: 'PRONE' }));
    fireEvent.click(within(screen.getByRole('region', { name: 'The GM\'s hand' })).getByRole('button', { name: 'ADD EVERY ITEM' }));
    fireEvent.click(await character().findByRole('button', { name: 'ACTIONS' }));
    const edge = () => character().getByRole('button', { name: 'EDGE' }).getAttribute('aria-pressed');
    await character().findByRole('group', { name: 'How Sword rolls' });
    expect(edge()).toBe('false');
    fireEvent.click(target.getByRole('button', { name: 'ATTACK IT' }));
    expect(edge()).toBe('true');
    fireEvent.click(character().getByRole('button', { name: 'Roll Sword HIT' }));
    await waitFor(() => expect(api!.trySheet.mock.calls.at(-1)![1]).toMatchObject({ action: { act: 'gear', line: 0, column: 'hit', changes: ['edge'] } }));
    await waitFor(() => expect(screen.getByTestId('try-tray').textContent).toMatch(/Sword HIT \(Edge\)/));
  });

  it('ATTACK IT (8t5a): the sheet\'s next roll against its DEFENSE, a HIT\'s DAMAGE through what it RESISTS and off its HP, all in the log', async () => {
    const FIGHT = {
      ...PLAYED,
      damage: { types: { slashing: { on: true }, fire: { on: true } }, resist: { works_out: 'half' }, apply: 'auto' },
      npc: { tiers: [{ id: 'brute', label: 'BRUTE', hp: 18, defense: 30 }] },
      items: {
        types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
        list: [{ id: 'sword', label: 'Sword', type: 'weapons', values: { damage: '1d8+2 slashing' } }],
      },
    } as unknown as Definition;
    const { api } = open(FIGHT);
    const npc = within(screen.getByRole('region', { name: 'An NPC to fight' }));
    fireEvent.click(npc.getByRole('button', { name: 'MAKE AN NPC' }));
    const target = within(await npc.findByRole('group', { name: 'As a target' }));
    expect(target.getByTestId('try-target-hp').textContent).toBe('18/18');
    // RESISTS by hand, as the GM gives an NPC's at the table.
    const its = within(target.getByRole('group', { name: 'Its resistances' }));
    fireEvent.change(its.getByLabelText('To what'), { target: { value: 'slashing' } });
    fireEvent.click(its.getByRole('button', { name: 'ADD' }));
    expect(its.getByText('RESIST SLASHING')).toBeTruthy();
    const log = () => screen.getByTestId('try-log').textContent;
    expect(log()).toContain('BRUTE ADDED RESIST SLASHING');
    // A DEFENSE of 30: the sheet's best Check (22) misses, and lets go.
    fireEvent.click(target.getByRole('button', { name: 'ATTACK IT' }));
    expect(target.getByTestId('try-attack-at').textContent).toBe('ROLL THE ATTACK: THE SHEET\'S NEXT ROLL');
    fireEvent.click(await character().findByRole('button', { name: 'Roll Check' }));
    await waitFor(() => expect(log()).toContain('SAMPLE CHARACTER → BRUTE · 22 VS DEFENSE 30 · MISS'));
    expect(target.queryByTestId('try-attack-at')).toBeNull();
    // Strength 10 this time: 30 VS 30, a HIT, waiting for the damage; a ROLL meanwhile is no damage.
    fireEvent.change(await character().findByLabelText('Strength'), { target: { value: '10' } });
    await waitFor(() => expect(api!.trySheet.mock.calls.at(-1)![1]).toMatchObject({ action: { act: 'typed' }, sheet: { str: 10 } }));
    fireEvent.click(target.getByRole('button', { name: 'ATTACK IT' }));
    fireEvent.click(character().getByRole('button', { name: 'Roll Check' }));
    await waitFor(() => expect(log()).toContain('SAMPLE CHARACTER → BRUTE · 30 VS DEFENSE 30 · HIT'));
    expect(target.getByTestId('try-attack-at').textContent).toBe('HIT: ROLL ITS DAMAGE FROM ACTIONS');
    // The Sword's DAMAGE, every die its highest: 10 SLASHING, resisted to 5, off the HP.
    fireEvent.click(within(screen.getByRole('region', { name: 'The GM\'s hand' })).getByRole('button', { name: 'ADD EVERY ITEM' }));
    fireEvent.click(character().getByRole('button', { name: 'ACTIONS', exact: true } as never));
    fireEvent.click(await character().findByRole('button', { name: /^Roll .*DAMAGE/ }));
    await waitFor(() => expect(log()).toContain('BRUTE · RESISTS SLASHING: 10 → 5 · TAKES 5 OF 10'));
    expect(target.getByTestId('try-target-hp').textContent).toBe('13/18');
    expect(target.queryByTestId('try-attack-at')).toBeNull();
    expect(api!.trySheet.mock.calls.at(-1)![1]).toMatchObject({ action: { act: 'strike', target: { name: 'BRUTE', hand: [{ kind: 'resist', type: 'slashing' }] }, parts: [{ value: 10, type: 'slashing' }] } });
    // CALL IT OFF; ROLL AGAIN, a new one at full HP that keeps what it was given.
    fireEvent.click(target.getByRole('button', { name: 'ATTACK IT' }));
    fireEvent.click(target.getByRole('button', { name: 'CALL IT OFF' }));
    expect(log()).toContain('CALLED OFF');
    fireEvent.click(target.getByRole('button', { name: 'ATTACK IT' }));
    fireEvent.click(npc.getByRole('button', { name: 'ROLL AGAIN' }));
    await waitFor(() => expect(target.getByTestId('try-target-hp').textContent).toBe('18/18'));
    expect(its.getByText('RESIST SLASHING')).toBeTruthy();
    // Nothing waits on a new one, nor after RESET TO THE SAMPLE.
    expect(target.queryByTestId('try-attack-at')).toBeNull();
    fireEvent.click(target.getByRole('button', { name: 'ATTACK IT' }));
    fireEvent.click(screen.getByRole('button', { name: 'RESET TO THE SAMPLE' }));
    expect(target.queryByTestId('try-attack-at')).toBeNull();
  });

  it('APPLY DAMAGE (8t5b) on THE TABLE, the draft\'s to start: CONFIRM keeps the hit waiting for APPLY or DISMISS, OFF only says it', async () => {
    const FIGHT = {
      ...PLAYED,
      npc: { tiers: [{ id: 'brute', label: 'BRUTE', hp: 18, defense: 1 }] },
      items: {
        types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
        list: [{ id: 'axe', label: 'Axe', type: 'weapons', values: { damage: '1d6' } }],
      },
    } as unknown as Definition;
    const { api } = open(FIGHT);
    const applying = within(await screen.findByRole('group', { name: 'Apply damage' }));
    // The draft says nothing: CONFIRM, as the game would.
    expect(applying.getByRole('button', { name: 'CONFIRM' }).getAttribute('aria-pressed')).toBe('true');
    const npc = within(screen.getByRole('region', { name: 'An NPC to fight' }));
    fireEvent.click(npc.getByRole('button', { name: 'MAKE AN NPC' }));
    const target = within(await npc.findByRole('group', { name: 'As a target' }));
    // Check, on whichever tab of the sheet it is.
    await character().findByRole('button', { name: 'Roll Check' });
    const toCheck = () => {
      for (const tab of ['CHARACTER', 'STATS', 'NOTES']) {
        if (character().queryByRole('button', { name: 'Roll Check' })) return;
        const b = character().queryByRole('button', { name: tab, exact: true } as never);
        if (b) fireEvent.click(b);
      }
    };
    fireEvent.click(within(screen.getByRole('region', { name: 'The GM\'s hand' })).getByRole('button', { name: 'ADD EVERY ITEM' }));
    const log = () => screen.getByTestId('try-log').textContent;
    const hitIt = async () => {
      fireEvent.click(target.getByRole('button', { name: 'ATTACK IT' }));
      toCheck();
      fireEvent.click(await character().findByRole('button', { name: 'Roll Check' }));
      await waitFor(() => expect(target.getByTestId('try-attack-at').textContent).toBe('HIT: ROLL ITS DAMAGE FROM ACTIONS'));
      fireEvent.click(character().getByRole('button', { name: 'ACTIONS', exact: true } as never));
      fireEvent.click(await character().findByRole('button', { name: /^Roll .*DAMAGE/ }));
    };
    // CONFIRM: kept, its HP as it was; APPLY takes it off.
    await hitIt();
    const waiting = within(await target.findByRole('group', { name: 'Waiting hit 1' }));
    expect(waiting.getByText('Axe: WOULD TAKE 6')).toBeTruthy();
    expect(log()).toContain('BRUTE · WAITING: APPLY OR DISMISS · WOULD TAKE 6');
    expect(target.getByTestId('try-target-hp').textContent).toBe('18/18');
    expect(api!.trySheet.mock.calls.at(-1)![1]).toMatchObject({ action: { act: 'strike', apply: 'confirm' } });
    fireEvent.click(waiting.getByRole('button', { name: 'APPLY' }));
    expect(target.getByTestId('try-target-hp').textContent).toBe('12/18');
    expect(log()).toContain('APPLIED BY GM · BRUTE TAKES 6 (from SAMPLE CHARACTER · Axe)');
    expect(target.queryByRole('group', { name: 'Waiting hit 1' })).toBeNull();
    // Again: DISMISS lets it go.
    await hitIt();
    fireEvent.click(within(await target.findByRole('group', { name: 'Waiting hit 1' })).getByRole('button', { name: 'DISMISS' }));
    expect(log()).toContain('DISMISSED BY GM · Axe on BRUTE');
    expect(target.getByTestId('try-target-hp').textContent).toBe('12/18');
    // OFF: only said.
    fireEvent.click(applying.getByRole('button', { name: 'OFF' }));
    expect(log()).toContain('APPLY DAMAGE OFF');
    await hitIt();
    await waitFor(() => expect(log()).toContain('BRUTE · NOT APPLIED: APPLY DAMAGE IS OFF · WOULD TAKE 6'));
    expect(target.getByTestId('try-target-hp').textContent).toBe('12/18');
    expect(target.queryByRole('group', { name: 'Waiting hit 1' })).toBeNull();
    // AUTO: taken off at once.
    fireEvent.click(applying.getByRole('button', { name: 'AUTO' }));
    await hitIt();
    await waitFor(() => expect(target.getByTestId('try-target-hp').textContent).toBe('6/18'));
    // No tiers, nothing to hit: no APPLY DAMAGE.
    cleanup();
    open(PLAYED);
    await character().findByRole('group', { name: 'Vitals' });
    expect(screen.queryByRole('group', { name: 'Apply damage' })).toBeNull();
  });

  it('a defense FROM THE SHEET (2026-12-28): the box has the sheet\'s, typed over as a difference, IT HITS BACK aims at it, and the NPC\'s is its sheet\'s', async () => {
    const OWN = {
      ...PLAYED, stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'level', label: 'Level' }, { id: 'str', label: 'Strength' }, { id: 'attack', label: 'Attack' }] }],
      derived: [{ id: 'guard', label: 'Guard', formula: '12 + @attack' }], damage: { defense: { is: 'guard' } },
      npc: { tiers: [{ id: 'brute', label: 'BRUTE', hp: 18, defense: 11, values: { attack: 5 } }] },
    } as unknown as Definition;
    const { api } = open(OWN);
    await character().findByRole('group', { name: 'Vitals' });
    // The player reads it; the GM types over it.
    expect(await character().findByRole('note', { name: /^AC \d+$/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'AS THE GM' }));
    const box = await character().findByRole('button', { name: /^AC \d+$/ });
    const n = Number(box.getAttribute('aria-label')!.slice(3));
    expect(n).toBeGreaterThanOrEqual(12);
    fireEvent.click(box);
    fireEvent.change(character().getByRole('spinbutton', { name: 'AC' }), { target: { value: String(n + 3) } });
    fireEvent.keyDown(character().getByRole('spinbutton', { name: 'AC' }), { key: 'Enter' });
    expect(await character().findByText(`ON THE SHEET ${n} · +3 BY THE GM`)).toBeTruthy();
    const npc = within(screen.getByRole('region', { name: 'An NPC to fight' }));
    fireEvent.click(npc.getByRole('button', { name: 'MAKE AN NPC' }));
    const back = within(await npc.findByRole('group', { name: 'It hits back' }));
    await waitFor(() => expect((back.getByLabelText('Its to hit') as HTMLInputElement).value).toBe('5'));
    fireEvent.click(back.getByRole('button', { name: 'IT HITS BACK' }));
    await waitFor(() => expect(api!.trySheet.mock.calls.at(-1)![1]).toMatchObject({ action: { act: 'hitBack', attack: { guard: n + 3 } } }));
    fireEvent.click(character().getByRole('button', { name: 'BACK TO THE SHEET\'S' }));
    expect(await character().findByRole('button', { name: `AC ${n}` })).toBeTruthy();
  });

  it('armor that stops some of each hit (2026-12-29): the NPC\'s and the character\'s, worn down as they are hit, under AUTO and CONFIRM', async () => {
    const count = (id: string, label: string) => ({ id, label, kind: 'count', button: 'USE' });
    const GAME = {
      ...PLAYED, npc: { tiers: [{ id: 'brute', label: 'BRUTE', hp: 40, defense: 5, brings: [{ item: 'vest' }] }] },
      damage: { apply: 'auto', armor: { is: 'armor.plate', wears: 'through' } },
      items: {
        types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }] }, { id: 'armor', label: 'ARMOR', one: 'Armor', columns: [count('plate', 'PLATE')] }],
        list: [{ id: 'sword', label: 'Sword', type: 'weapons', needs: 'carried', values: { damage: '1d8+2' }, armor_counts: 'half' }, { id: 'vest', label: 'Vest', type: 'armor', needs: 'carried', values: { plate: 5 } }],
      },
    } as unknown as Definition;
    const api = serverApi();
    // As the route answers it (backend routes/systems.js): its sheet with what it brings, and what its armor stops.
    const roll = api.tryTier.getMockImplementation()!;
    api.tryTier.mockImplementation(async (def, tier, level) => {
      const r = await roll(def, tier, level);
      if (!r.ok) return r;
      const game = withImprovements(def);
      const sheet = tierDataOf(game, tierList(def).find((t) => t.id === tier), r.value, metaOf(game).recompute);
      return { ok: true as const, value: { ...r.value, sheet, armor: armorShown(game, sheet) } };
    });
    open(GAME, api);
    const npc = within(screen.getByRole('region', { name: 'An NPC to fight' }));
    fireEvent.click(npc.getByRole('button', { name: 'MAKE AN NPC' }));
    const target = within(await npc.findByRole('group', { name: 'As a target' }));
    const its = () => within(target.getByRole('group', { name: 'Armor' })).getByText(/^ARMOR/).textContent;
    expect(its()).toBe('ARMOR · PLATE 5 OF 5');
    const log = () => screen.getByTestId('try-log').textContent;
    fireEvent.click(within(screen.getByRole('region', { name: 'The GM\'s hand' })).getByRole('button', { name: 'ADD EVERY ITEM' }));
    const strip = within(await character().findByRole('group', { name: 'Armor' }));
    expect(strip.getByText('ARMOR · PLATE 5 OF 5')).toBeTruthy();
    const swing = async () => {
      fireEvent.click(target.getByRole('button', { name: 'ATTACK IT' }));
      fireEvent.click(await character().findByRole('button', { name: 'Roll Check' }));
      await waitFor(() => expect(target.getByTestId('try-attack-at').textContent).toMatch(/^HIT/));
      fireEvent.click(character().getByRole('button', { name: 'ACTIONS', exact: true } as never));
      fireEvent.click(await character().findByRole('button', { name: /^Roll .*DAMAGE/ }));
      await waitFor(() => expect(target.queryByTestId('try-attack-at')).toBeNull());
      fireEvent.click(character().getByRole('button', { name: 'STATS', exact: true } as never));
    };
    // 1d8 + 2 at its highest, 10: half of 5 is 3 stopped.
    await swing();
    await waitFor(() => expect(log()).toContain('BRUTE · ARMOR STOPS 3 (HALF OF 5) · TAKES 7 OF 10 · PLATE WEARS DOWN 5 → 4'));
    expect([target.getByTestId('try-target-hp').textContent, its()]).toEqual(['33/40', 'ARMOR · PLATE 4 OF 5']);
    // CONFIRM: three wait, each worked out when applied, as the one before left the armor.
    fireEvent.click(within(screen.getByRole('group', { name: 'Apply damage' })).getByRole('button', { name: 'CONFIRM' }));
    await swing();
    await target.findByRole('group', { name: 'Waiting hit 1' });
    await swing();
    await target.findByRole('group', { name: 'Waiting hit 2' });
    await swing();
    await target.findByRole('group', { name: 'Waiting hit 3' });
    expect(its()).toBe('ARMOR · PLATE 4 OF 5');
    fireEvent.click(within(target.getByRole('group', { name: 'Waiting hit 1' })).getByRole('button', { name: 'APPLY' }));
    await waitFor(() => expect(log()).toContain('APPLIED BY GM · BRUTE TAKES 8 OF 10 · PLATE WEARS DOWN 4 → 3 (from SAMPLE CHARACTER'));
    fireEvent.click(within(target.getByRole('group', { name: 'Waiting hit 1' })).getByRole('button', { name: 'APPLY' }));
    await waitFor(() => expect(log()).toContain('APPLIED BY GM · BRUTE TAKES 8 OF 10 · PLATE WEARS DOWN 3 → 2 (from SAMPLE CHARACTER'));
    // Half of 2 stops only 1: more gets through than when it was made.
    fireEvent.click(within(target.getByRole('group', { name: 'Waiting hit 1' })).getByRole('button', { name: 'APPLY' }));
    await waitFor(() => expect(log()).toContain('APPLIED BY GM · BRUTE TAKES 9 OF 10 · PLATE WEARS DOWN 2 → 1 (from SAMPLE CHARACTER'));
    expect(target.getByTestId('try-target-hp').textContent).toBe('8/40');
    // Back at the character: nothing worn down until APPLY.
    const back = within(await npc.findByRole('group', { name: 'It hits back' }));
    const hp = () => within(character().getByRole('group', { name: 'Vitals' })).getByLabelText('Current HP').textContent;
    const mine = () => within(character().getByRole('group', { name: 'Armor' })).getByText(/^ARMOR/).textContent;
    const before = Number(hp());
    fireEvent.click(back.getByRole('button', { name: 'IT HITS BACK' }));
    const kept = within(await npc.findByRole('group', { name: 'Waiting on the character 1' }));
    expect(kept.getByText('ON THE CHARACTER: ARMOR STOPS 5 · WOULD TAKE 1 OF 6')).toBeTruthy();
    expect(mine()).toBe('ARMOR · PLATE 5 OF 5');
    fireEvent.click(back.getByRole('button', { name: 'IT HITS BACK' }));
    await npc.findByRole('group', { name: 'Waiting on the character 2' });
    fireEvent.click(kept.getByRole('button', { name: 'APPLY' }));
    await waitFor(() => expect(log()).toContain('APPLIED BY GM · SAMPLE CHARACTER TAKES 1 OF 6 · PLATE WEARS DOWN 5 → 4 (from BRUTE'));
    await waitFor(() => expect([hp(), mine()]).toEqual([String(before - 1), 'ARMOR · PLATE 4 OF 5']));
    // The second, as the first left it: 2 get past 4.
    fireEvent.click(within(npc.getByRole('group', { name: 'Waiting on the character 1' })).getByRole('button', { name: 'APPLY' }));
    await waitFor(() => expect(log()).toContain('APPLIED BY GM · SAMPLE CHARACTER TAKES 2 OF 6 · PLATE WEARS DOWN 4 → 3 (from BRUTE'));
    await waitFor(() => expect([hp(), mine()]).toEqual([String(before - 3), 'ARMOR · PLATE 3 OF 5']));
  });

  it('IT HITS BACK (8t5c): its TO HIT from its Attack against the character\'s AC, a HIT under APPLY DAMAGE into HEALTH, down at 0', async () => {
    const BACK = {
      ...PLAYED,
      stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'level', label: 'Level' }, { id: 'str', label: 'Strength' }, { id: 'attack', label: 'Attack' }] }],
      npc: { tiers: [{ id: 'brute', label: 'BRUTE', hp: 18, defense: 11, values: { attack: 5 } }] },
      dying: { way: 'count' },
    } as unknown as Definition;
    const { api } = open(BACK);
    const npc = within(screen.getByRole('region', { name: 'An NPC to fight' }));
    fireEvent.click(npc.getByRole('button', { name: 'MAKE AN NPC' }));
    const back = within(await npc.findByRole('group', { name: 'It hits back' }));
    // TO HIT from its Attack, as the sheet reads it: 0 until the server's sheet is here, which on CI is after the NPC.
    await waitFor(() => expect((back.getByLabelText('Its to hit') as HTMLInputElement).value).toBe('5'));
    const log = () => screen.getByTestId('try-log').textContent;
    const strip = await character().findByRole('group', { name: 'Vitals' });
    const hp = () => within(strip).getByLabelText('Current HP').textContent;
    // Its AC typed in the box (2026-12-22) is what it aims at; RESET puts the token's own 10 back.
    fireEvent.click(character().getByRole('button', { name: 'AC 10' }));
    fireEvent.change(character().getByRole('spinbutton', { name: 'AC' }), { target: { value: '26' } });
    fireEvent.keyDown(character().getByRole('spinbutton', { name: 'AC' }), { key: 'Enter' });
    await character().findByRole('button', { name: 'AC 26' });
    fireEvent.click(back.getByRole('button', { name: 'IT HITS BACK' }));
    await waitFor(() => expect(log()).toContain('BRUTE → SAMPLE CHARACTER · MISS'));
    expect(api!.trySheet.mock.calls.at(-1)![1]).toMatchObject({ action: { attack: { guard: 26 } } });
    fireEvent.click(character().getByRole('button', { name: 'AC 26' }));
    fireEvent.change(character().getByRole('spinbutton', { name: 'AC' }), { target: { value: '10' } });
    fireEvent.keyDown(character().getByRole('spinbutton', { name: 'AC' }), { key: 'Enter' });
    await character().findByRole('button', { name: 'AC 10' });
    // Every die its highest: 20 + 5 against AC 10, a HIT; 1d6, 6. The draft says nothing: CONFIRM keeps it on the character.
    fireEvent.click(back.getByRole('button', { name: 'IT HITS BACK' }));
    const kept = within(await npc.findByRole('group', { name: 'Waiting on the character 1' }));
    expect(kept.getByText('ON THE CHARACTER: WOULD TAKE 6')).toBeTruthy();
    expect(api!.trySheet.mock.calls.at(-1)![1]).toMatchObject({ action: { act: 'hitBack', attack: { name: 'BRUTE', toHit: '5', damage: '1d6', guard: 10, guardWord: 'AC', apply: 'confirm' } } });
    await waitFor(() => expect(within(screen.getByTestId('try-tray')).getByText(/BRUTE rolled TO HIT 1d20 \+ 5 \[20 \+ 5 = 25\] → SAMPLE CHARACTER · VS AC 10 · HIT/)).toBeTruthy());
    expect(hp()).toBe('10');
    fireEvent.click(kept.getByRole('button', { name: 'APPLY' }));
    await waitFor(() => expect(hp()).toBe('4'));
    expect(log()).toContain('APPLIED BY GM · SAMPLE CHARACTER TAKES 6 (from BRUTE · ATTACK)');
    // AUTO: straight into HEALTH, and at 0 the character goes down.
    fireEvent.click(within(screen.getByRole('group', { name: 'Apply damage' })).getByRole('button', { name: 'AUTO' }));
    fireEvent.click(back.getByRole('button', { name: 'IT HITS BACK' }));
    await waitFor(() => expect(hp()).toBe('0'));
    await waitFor(() => expect(log()).toContain('SAMPLE CHARACTER · DYING'));
    expect(await character().findByRole('region', { name: 'DYING' })).toBeTruthy();
    // A MISS: said, nothing taken.
    fireEvent.change(back.getByLabelText('Its to hit'), { target: { value: '-30' } });
    fireEvent.click(back.getByRole('button', { name: 'IT HITS BACK' }));
    await waitFor(() => expect(log()).toContain('BRUTE → SAMPLE CHARACTER · MISS'));
    // ROLL AGAIN: a new one, its TO HIT from its Attack again.
    fireEvent.click(npc.getByRole('button', { name: 'ROLL AGAIN' }));
    await waitFor(() => expect((back.getByLabelText('Its to hit') as HTMLInputElement).value).toBe('5'));
    // A DAMAGE it can't read: refused beside it.
    fireEvent.change(back.getByLabelText('Its damage'), { target: { value: '1d6 + @str' } });
    fireEvent.click(back.getByRole('button', { name: 'IT HITS BACK' }));
    expect(await npc.findByRole('alert')).toHaveTextContent('DAMAGE: @str: numbers and dice only');
    // RESET: none kept on the character.
    fireEvent.change(back.getByLabelText('Its damage'), { target: { value: '1d6' } });
    fireEvent.change(back.getByLabelText('Its to hit'), { target: { value: '5' } });
    fireEvent.click(within(screen.getByRole('group', { name: 'Apply damage' })).getByRole('button', { name: 'CONFIRM' }));
    fireEvent.click(back.getByRole('button', { name: 'IT HITS BACK' }));
    await npc.findByRole('group', { name: 'Waiting on the character 1' });
    fireEvent.click(screen.getByRole('button', { name: 'RESET TO THE SAMPLE' }));
    expect(npc.queryByRole('group', { name: 'Waiting on the character 1' })).toBeNull();
    expect(npc.queryByRole('alert')).toBeNull();
  });

  it('THE TABLE (8t4c): the GAME tab\'s switches the draft has, all on; each off does what it does at the table, said in the log', async () => {
    const TABLED = {
      ...PLAYED,
      stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'level', label: 'Level' }, { id: 'str', label: 'Strength' }] }],
      derived: [{ id: 'guard', label: 'Guard', formula: '10 + @str' }],
      conditions: {
        weak: { name: 'Weak', applied: true, modifiers: [{ target: 'str', amount: -2 }] },
        burning: { name: 'Burning', each_turn: [{ when: 'turn_start', does: 'damage', roll: '2' }] },
      },
      items: {
        types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'weight', label: 'WEIGHT', kind: 'number', unit: 'LB' }] }],
        list: [{ id: 'axe', label: 'Axe', type: 'weapons', values: { weight: 6 } }],
        encumbrance: { column: 'weight', unit: 'LB', capacity: '50' },
      },
    } as unknown as Definition;
    const { api } = open(TABLED);
    const table = within(await screen.findByRole('group', { name: 'The table' }));
    for (const s of ['CONDITION MODIFIERS', 'TURN EFFECTS', 'SHOW ENCUMBRANCE', 'PLAYERS CHANGE GEAR']) {
      expect(table.getByRole('switch', { name: `${s} on` }).getAttribute('aria-checked')).toBe('true');
    }
    const flip = (s: string) => fireEvent.click(table.getByRole('switch', { name: `${s} on` }));
    const log = () => screen.getByTestId('try-log').textContent;
    // CONDITION MODIFIERS off: the sheet worked out again with every condition a reminder.
    flip('CONDITION MODIFIERS');
    expect(log()).toContain('CONDITION MODIFIERS OFF');
    await waitFor(() => expect(api!.trySheet.mock.calls.at(-1)![1]).toMatchObject({ action: { act: 'typed' }, conditionModifiers: false }));
    // TURN EFFECTS off: BEGIN rolls nothing, the HP as it was.
    const conds = within(screen.getByRole('group', { name: 'Conditions' }));
    fireEvent.change(conds.getByLabelText('Condition to put on'), { target: { value: 'burning' } });
    fireEvent.click(conds.getByRole('button', { name: 'PUT ON' }));
    flip('TURN EFFECTS');
    fireEvent.click(within(screen.getByRole('region', { name: 'Turns' })).getByRole('button', { name: 'BEGIN' }));
    await waitFor(() => expect(screen.getByTestId('try-turns-at').textContent).toBe('ROUND 1 · TURN 1'));
    expect(api!.trySheet.mock.calls.filter((c) => (c[1] as { action: { act: string } }).action.act === 'turn').at(-1)![1]).toMatchObject({ action: { effects: false } });
    expect(within(await character().findByRole('group', { name: 'Vitals' })).getByLabelText('Current HP').textContent).toBe('10');
    // SHOW ENCUMBRANCE and PLAYERS CHANGE GEAR: CARRYING hidden, and the gear's columns the GM's alone.
    fireEvent.click(within(screen.getByRole('region', { name: 'The GM\'s hand' })).getByRole('button', { name: 'ADD EVERY ITEM' }));
    fireEvent.click(character().getByRole('button', { name: 'GEAR', exact: true } as never));
    // A typed line opens to show its boxes.
    fireEvent.click(await character().findByText('Axe'));
    expect(character().getByTestId('sheet-carrying')).toBeTruthy();
    expect((character().getByLabelText('Item 1 WEIGHT') as HTMLInputElement).readOnly).toBe(false);
    flip('SHOW ENCUMBRANCE');
    expect(character().queryByTestId('sheet-carrying')).toBeNull();
    flip('PLAYERS CHANGE GEAR');
    expect((character().getByLabelText('Item 1 WEIGHT') as HTMLInputElement).readOnly).toBe(true);
    // AS THE GM, the gear is the GM's to change whatever the switch.
    fireEvent.click(screen.getByRole('button', { name: 'AS THE GM' }));
    expect((character().getByLabelText('Item 1 WEIGHT') as HTMLInputElement).readOnly).toBe(false);
    expect(log()).toContain('PLAYERS CHANGE GEAR OFF');
    // A draft with nothing for any: no THE TABLE.
    cleanup();
    open(H);
    expect(screen.queryByRole('group', { name: 'The table' })).toBeNull();
  });

  it('PUT ON a condition at a number, − and + on it within 1 to its most, TAKE OFF: each in the log, and the rolls made under it (8t3a)', async () => {
    const { api } = open({ ...PLAYED, conditions: { exhausted: { name: 'Exhausted', short: 'EXH', applied: true, ends: 'number', number: { start: 1, most: 3 }, modifiers: [{ target: 'all_rolls', amount: '-2 * @value' }] } } });
    const conds = within(screen.getByRole('group', { name: 'Conditions' }));
    fireEvent.change(conds.getByLabelText('Condition to put on'), { target: { value: 'exhausted' } });
    fireEvent.change(conds.getByLabelText('Put on at'), { target: { value: '2' } });
    fireEvent.click(conds.getByRole('button', { name: 'PUT ON' }));
    const chip = within(conds.getByRole('group', { name: 'Exhausted on the character' }));
    expect(chip.getByLabelText('Exhausted at').textContent).toBe('2');
    expect(chip.getByText('ALL ROLLS ADD −2 × 2')).toBeTruthy();
    expect(screen.getByTestId('try-log').textContent).toContain('PUT ON EXHAUSTED 2');
    fireEvent.click(chip.getByRole('button', { name: 'Raise Exhausted' }));
    expect(chip.getByLabelText('Exhausted at').textContent).toBe('3');
    expect((chip.getByRole('button', { name: 'Raise Exhausted' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('try-log').textContent).toContain('EXHAUSTED 2 → 3');
    // Rolled under it, at 3.
    fireEvent.click(await character().findByRole('button', { name: 'Roll Check' }));
    await waitFor(() => expect(within(screen.getByTestId('try-tray')).getByText(/- 6 \(EXH\)/)).toBeTruthy());
    expect(api!.trySheet.mock.calls.at(-1)![1]).toMatchObject({ action: { act: 'roll' }, conditions: [{ id: 'exhausted', value: 3 }] });
    fireEvent.click(chip.getByRole('button', { name: 'Lower Exhausted' }));
    fireEvent.click(chip.getByRole('button', { name: 'Lower Exhausted' }));
    expect(chip.getByLabelText('Exhausted at').textContent).toBe('1');
    expect((chip.getByRole('button', { name: 'Lower Exhausted' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(chip.getByRole('button', { name: 'Take off Exhausted' }));
    expect(conds.queryByRole('group', { name: 'Exhausted on the character' })).toBeNull();
    expect(screen.getByTestId('try-log').textContent).toContain('TOOK OFF EXHAUSTED 1');
    // RESET TO THE SAMPLE takes them off too.
    fireEvent.change(conds.getByLabelText('Condition to put on'), { target: { value: 'exhausted' } });
    fireEvent.click(conds.getByRole('button', { name: 'PUT ON' }));
    expect(conds.getByRole('group', { name: 'Exhausted on the character' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'RESET TO THE SAMPLE' }));
    expect(conds.queryByRole('group', { name: 'Exhausted on the character' })).toBeNull();
  });

  it('an armor class typed in the box where a sheet field holds it (2026-12-22): the field follows, and the ranged one goes when the field is typed', async () => {
    open({ ...PLAYED, sheet: { tabs: ['STATS'], header: { nameField: 'name' }, sections: [{ id: 's', label: 'S', layout: 'list', tab: 'STATS',
      fields: [{ id: 'name', label: 'Name', type: 'text' }, { id: 'guard', label: 'Guard', type: 'number', source: 'token_ac' }] }] } } as unknown as Definition);
    fireEvent.click(await character().findByRole('button', { name: /^GUARD \d+$/ }));
    fireEvent.change(character().getByRole('spinbutton', { name: 'RANGED GUARD' }), { target: { value: '9' } });
    const guard = within(character().getByRole('group', { name: 'Set GUARD' })).getByRole('spinbutton', { name: 'GUARD' });
    fireEvent.change(guard, { target: { value: '17' } });
    fireEvent.keyDown(guard, { key: 'Enter' });
    expect(await character().findByRole('button', { name: 'GUARD 17, RANGED GUARD 9' })).toBeTruthy();
    const field = character().getByLabelText('Guard') as HTMLInputElement;
    expect(field.value).toBe('17');
    fireEvent.change(field, { target: { value: '12' } });
    fireEvent.blur(field);
    expect(await character().findByRole('button', { name: 'GUARD 12' })).toBeTruthy();
  });

  it('an armor class typed in the box (2026-12-22): the token\'s own 10 again after RESET', async () => {
    open(PLAYED);
    fireEvent.click(await character().findByRole('button', { name: /^(AC|GUARD|ARMOR|DEFENSE) \d+$/ }));
    const melee = character().getByRole('group', { name: /^Set / }).querySelectorAll('input')[0];
    fireEvent.change(melee, { target: { value: '17' } });
    fireEvent.keyDown(melee, { key: 'Enter' });
    expect(await character().findByRole('button', { name: / 17$/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'RESET TO THE SAMPLE' }));
    await waitFor(() => expect(character().queryByRole('button', { name: / 17$/ })).toBeNull());
  });

  it('the players\' vitals strip on the sheet (8t3c): DAMAGE there moves HEALTH\'s numbers too, said in the log; + CONDITION there is THE GM\'S HAND\'s', async () => {
    const { api } = open({ ...PLAYED, conditions: { exhausted: { name: 'Exhausted', short: 'EXH', ends: 'number', number: { most: 3 }, modifiers: [{ target: 'all_rolls', amount: -1 }] } } });
    const strip = await character().findByRole('group', { name: 'Vitals' });
    fireEvent.change(within(strip).getByRole('spinbutton', { name: 'Amount of HP' }), { target: { value: '4' } });
    fireEvent.click(within(strip).getByRole('button', { name: 'DAMAGE' }));
    await waitFor(() => expect(health().getByText(/^6 \/ 10/)).toBeTruthy());
    expect(within(strip).getByLabelText('Current HP').textContent).toBe('6');
    expect(screen.getByTestId('try-log').textContent).toContain('DAMAGE 4 → 6/10');
    expect(api!.tryHealth.mock.calls.at(-1)![1]).toMatchObject({ action: { kind: 'damage', amount: 4 } });
    // TEMP typed in place on the strip: set on the pretend token as the route sets it, outside the model's rules.
    fireEvent.click(within(strip).getByRole('button', { name: /^Temp HP/ }));
    const temp = within(strip).getByRole('spinbutton', { name: 'Temp HP' });
    fireEvent.change(temp, { target: { value: '3' } });
    fireEvent.keyDown(temp, { key: 'Enter' });
    await waitFor(() => expect(within(strip).getByRole('button', { name: /^Temp HP: 3/ })).toBeTruthy());
    expect(screen.getByTestId('try-log').textContent).toContain('TEMP → 3');
    expect(api!.tryHealth.mock.calls.at(-1)![1]).toEqual({ token: { current: 6, max: 10, temp: 3 }, sheet: {} });
    // + CONDITION on the strip: the draft's own offered, put on at its number, and THE GM'S HAND shows it with its − and +.
    fireEvent.click(character().getByRole('button', { name: 'Put on a condition' }));
    fireEvent.click(await character().findByRole('option', { name: /EXHAUSTED/ }));
    const asked = await character().findByRole('group', { name: 'Put on Exhausted' });
    fireEvent.click(within(asked).getByRole('button', { name: /PUT ON/ }));
    await waitFor(() => expect(within(screen.getByRole('group', { name: 'Conditions' })).getByRole('group', { name: 'Exhausted on the character' })).toBeTruthy());
    expect(screen.getByTestId('try-log').textContent).toContain('THE SHEETPUT ON EXHAUSTED 1');
    // Taken off in THE GM'S HAND: gone from the strip's chips too.
    fireEvent.click(screen.getByRole('button', { name: 'Take off Exhausted' }));
    await waitFor(() => expect(character().queryByRole('button', { name: 'Exhausted' })).toBeNull());
  });

  it('the server\'s refusal said on the sheet, in the table\'s words', async () => {
    const { api } = open(PLAYED);
    fireEvent.click(await character().findByRole('button', { name: 'CHARACTER', exact: true } as never));
    const classes = await character().findByRole('region', { name: 'Classes' });
    api!.trySheet.mockImplementationOnce(async () => ({ ok: false as const, error: 'That is the GM\'s to do', status: 400 }));
    fireEvent.click(within(within(classes).getByRole('group', { name: 'Pick a Class' })).getByRole('button', { name: 'SOLDIER' }));
    expect(await character().findByText('That is the GM\'s to do')).toBeTruthy();
  });
});

describe('health on a pretend token', () => {
  it('one pool: DAMAGE here; HEAL and the maximum on the sheet\'s strip, the game setting it, HEALTH following (8t3b)', async () => {
    open();
    const amount = await health().findByLabelText('Amount');
    fireEvent.change(amount, { target: { value: '4' } });
    await userEvent.click(health().getByRole('button', { name: 'DAMAGE' }));
    await waitFor(() => expect(health().getByText('6 / 10')).toBeTruthy());
    // No HEAL or MAX here any more: the strip's.
    expect(health().queryByRole('button', { name: 'HEAL' })).toBeNull();
    expect(health().queryByLabelText('Max HP')).toBeNull();
    const strip = await character().findByRole('group', { name: 'Vitals' });
    fireEvent.change(within(strip).getByRole('spinbutton', { name: 'Amount of HP' }), { target: { value: '4' } });
    await userEvent.click(within(strip).getByRole('button', { name: 'HEAL' }));
    await waitFor(() => expect(health().getByText('10 / 10')).toBeTruthy());
    await userEvent.click(within(strip).getByRole('button', { name: 'Max HP' }));
    const max = within(strip).getByRole('spinbutton', { name: 'Max HP' });
    fireEvent.change(max, { target: { value: '7' } });
    fireEvent.keyDown(max, { key: 'Enter' });
    await waitFor(() => expect(health().getByText('7 / 7')).toBeTruthy());
    expect(screen.getByTestId('try-log').textContent).toContain('DAMAGE 4 → 6/10');
    expect(screen.getByTestId('try-log').lastElementChild!.textContent).toBe('HEALTHMAX → 7');
  });

  it('DAMAGE of a type, worked out through the character\'s resistances; none of a type, the panel as before (8t3b)', async () => {
    const { api } = open({ ...H, damage: { types: { fire: { on: true } }, resist: { works_out: 'half' } } });
    // THE GM'S HAND gives RESIST FIRE by hand.
    const resist = within(screen.getByRole('group', { name: 'Resistances' }));
    fireEvent.change(resist.getByLabelText('What kind'), { target: { value: 'resist' } });
    fireEvent.change(resist.getByLabelText('To what'), { target: { value: 'fire' } });
    fireEvent.click(resist.getByRole('button', { name: 'ADD' }));
    await waitFor(() => expect(resist.getByText('RESIST FIRE')).toBeTruthy());
    expect(screen.getByTestId('try-log').textContent).toContain('ADDED RESIST FIRE');
    // 8 FIRE: 4 taken.
    fireEvent.change(await health().findByLabelText('Amount'), { target: { value: '8' } });
    fireEvent.change(health().getByLabelText('Damage type'), { target: { value: 'fire' } });
    await userEvent.click(health().getByRole('button', { name: 'DAMAGE' }));
    await waitFor(() => expect(health().getByText('6 / 10')).toBeTruthy());
    expect(screen.getByTestId('try-log').textContent).toContain('SAMPLE CHARACTER · RESISTS FIRE: 8 → 4 · TAKES 4 OF 8');
    expect(api!.trySheet.mock.calls.some((c) => (c[1] as { action: { act: string } }).action.act === 'taken')).toBe(true);
    // Taken off: the type comes back to pick, and 8 FIRE is 8.
    fireEvent.click(resist.getByRole('button', { name: 'Take off RESIST FIRE' }));
    await waitFor(() => expect(resist.queryByText('RESIST FIRE')).toBeNull());
    expect(screen.getByTestId('try-log').textContent).toContain('TOOK OFF RESIST FIRE');
    await userEvent.click(health().getByRole('button', { name: 'DAMAGE' }));
    await waitFor(() => expect(health().getByText('0 / 10')).toBeTruthy());
  });

  it('every damage type turned off in the draft: no TYPE to pick, no resistances to give', async () => {
    open({ ...H, damage: { types: Object.fromEntries(DAMAGE_TYPES.map((t) => [t.id, { on: false }])) } });
    expect(await health().findByLabelText('Amount')).toBeTruthy();
    expect(health().queryByLabelText('Damage type')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Resistances' })).toBeNull();
  });

  it('says why the server refused', async () => {
    open();
    fireEvent.change(await health().findByLabelText('Amount'), { target: { value: '0' } });
    await userEvent.click(health().getByRole('button', { name: 'DAMAGE' }));
    expect((await health().findByRole('alert')).textContent).toBe('An amount above 0');
  });

  it('shows what everyone else sees: the heartbeat, never a number', async () => {
    open();
    expect(await health().findByText('WHAT OTHERS SEE')).toBeTruthy();
  });

  it('uses the HEALTH folder\'s own panel for a custom model, with what others see of it', async () => {
    open(TRACKS);
    const tracks = await health().findByRole('group', { name: /track/i });
    await userEvent.click(within(tracks).getByRole('button', { name: 'STUN' }));
    fireEvent.change(health().getByLabelText('Amount'), { target: { value: '3' } });
    await userEvent.click(health().getByRole('button', { name: 'DAMAGE' }));
    await waitFor(() => expect(health().getByTestId('second-track').textContent).toContain('STUN'));
    expect(screen.getByTestId('try-log').textContent).toContain('DAMAGE 3');
  });

  it('sets the token\'s own maximum outside the model\'s rules, and a second track\'s through them', async () => {
    open(TRACKS);
    fireEvent.change(await health().findByLabelText('MAX PHYSICAL'), { target: { value: '12' } });
    await userEvent.click(health().getByRole('button', { name: 'SET' }));
    await waitFor(() => expect(health().getByText(/^10 \/ 12/)).toBeTruthy());
    expect(health().queryByRole('alert')).toBeNull();

    await userEvent.click(within(health().getByRole('group', { name: /track/i })).getByRole('button', { name: 'STUN' }));
    fireEvent.change(health().getByLabelText('MAX STUN'), { target: { value: '6' } });
    await userEvent.click(health().getByRole('button', { name: 'SET' }));
    fireEvent.change(health().getByLabelText('Amount'), { target: { value: '3' } });
    await userEvent.click(health().getByRole('button', { name: 'DAMAGE' }));
    await userEvent.click(health().getByRole('button', { name: 'DAMAGE' }));
    await waitFor(() => expect(health().getByTestId('second-track').textContent).toContain('STUN — FULL'));
  });

  it('says a system with token health off tracks harm as conditions', async () => {
    open({ ...H, parts: { token_health: { on: false } } });
    expect(await health().findByText('THIS SYSTEM TRACKS HARM AS CONDITIONS, NOT HEALTH.')).toBeTruthy();
    expect(health().queryByText('WHAT OTHERS SEE')).toBeNull();
  });
});

describe('an NPC to fight', () => {
  it('rolls one from a tier at a level, as GENERATE_SHEET would', async () => {
    const { api } = open(WITH_TIERS);
    fireEvent.change(await npcBox().findByLabelText('NPC level'), { target: { value: '6' } });
    await userEvent.click(npcBox().getByRole('button', { name: 'MAKE AN NPC' }));
    const npc = await npcBox().findByTestId('npc');
    expect(api!.tryTier).toHaveBeenLastCalledWith(expect.anything(), 'boss', 6);
    expect(npc.textContent).toMatch(/HP\d+ 6d10 \[/);
    expect(npc.textContent).toContain('DEFENSE17');
    // Named by the sheet, which may come after it.
    await waitFor(() => expect(npcBox().getByTestId('npc').textContent).toMatch(/STRENGTH\d+ 4d6/));
    expect(npcBox().getByRole('button', { name: 'ROLL AGAIN' })).toBeTruthy();
  });

  it('rolls the tier picked', async () => {
    const { api } = open(WITH_TIERS);
    await userEvent.selectOptions(await npcBox().findByLabelText('Tier'), 'mook');
    await userEvent.click(npcBox().getByRole('button', { name: 'MAKE AN NPC' }));
    expect((await npcBox().findByTestId('npc')).textContent).toContain('HP5');
    expect(api!.tryTier).toHaveBeenLastCalledWith(expect.anything(), 'mook', 3);
  });

  it('says where tiers are made when there are none', async () => {
    open();
    expect(await npcBox().findByText('No tiers yet: make one in NPCS.')).toBeTruthy();
  });
});

describe('without the server', () => {
  it('says so instead of drawing anything', () => {
    open(WITH_TIERS, null);
    expect(screen.getByText('No sheet without the server.')).toBeTruthy();
    expect(screen.getByText('No health without the server.')).toBeTruthy();
    expect((npcBox().getByRole('button', { name: 'MAKE AN NPC' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('the "?"', () => {
  it('explains the health, what others see, the level an NPC is made at, the rules to try, TURNS, THE TABLE and AS A TARGET', async () => {
  const allShown = (page: string, count: number) => {
    const keys = Object.keys(HINTS).filter((k) => k.startsWith(`${page}.`)) as (keyof typeof HINTS)[];
    expect(keys).toHaveLength(count);
    for (const k of keys) expect(screen.getByRole('note', { name: HINTS[k] }), k).toBeTruthy();
  };
    open({ ...WITH_TIERS, damage: { critical: { is: 'face' } }, items: { types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', columns: [{ id: 'healing', label: 'HEALING', kind: 'heal' }] }], list: [] }, house_rules: [{ id: 'magic', name: 'MAGIC' }], conditions: { stunned: { critical: 'any' }, weak: { name: 'Weak', applied: true, modifiers: [{ target: 'str', amount: -1 }] } } } as Definition);
    await screen.findByText('WHAT OTHERS SEE');
    await screen.findByRole('group', { name: 'The table' });
    fireEvent.click(screen.getByRole('button', { name: 'MAKE AN NPC' }));
    await screen.findByRole('group', { name: 'As a target' });
    allShown('try', 9);
    expect(screen.getByRole('spinbutton', { name: 'NPC level' })).toBeTruthy();
  });
});

describe('RULES (4j5b)', () => {
  // Approved mockup optional-rules (2026-10-14): the draft tried with each house rule on or off,
  // starting as each STARTS says; the game keeps the GM's choice.
  const RULED = {
    ...H,
    house_rules: [{ id: 'magic', name: 'Magic' }, { id: 'gritty', name: 'Gritty wounds' }, { id: 'markets', name: 'Markets', starts: true }],
    derived: [{ id: 'save', label: 'Save', formula: '16 - (@level + @str)', alternative: { rule: 'gritty', formula: '10 - @str' } }],
    sheet: (() => {
      const sheet = starterSheet(H);
      sheet.sections.push({ id: 'spells', label: 'SPELLS', layout: 'list', tab: 'STATS', only_with: 'magic', fields: [{ id: 'spell', label: 'Spell', type: 'text' }] });
      return sheet;
    })(),
  } as unknown as Definition;
  const rules = () => within(screen.getByRole('group', { name: 'House rules to try' }));
  const flip = (name: string) => userEvent.click(rules().getByRole('switch', { name: `${name} on` }));

  it('switches each rule, starting as it STARTS, and never touches the draft', async () => {
    const { edits } = open(RULED);
    expect(rules().getAllByRole('switch').map((s) => [s.getAttribute('aria-label'), s.getAttribute('aria-checked')]))
      .toEqual([['MAGIC on', 'false'], ['GRITTY WOUNDS on', 'false'], ['MARKETS on', 'true']]);
    await waitFor(() => expect(valueOf('Save')).toBe('11'));
    expect(character().queryByText(/─── SPELLS ───/)).toBeNull();
    await flip('GRITTY WOUNDS');
    await waitFor(() => expect(valueOf('Save')).toBe('8'));
    await flip('MAGIC');
    expect(await character().findByText(/─── SPELLS ───/)).toBeTruthy();
    await flip('GRITTY WOUNDS');
    await waitFor(() => expect(valueOf('Save')).toBe('11'));
    expect(edits).toEqual([]);
  });

  it('SAVE AS THE SAMPLE CHARACTER still writes the draft itself, rules and all', async () => {
    const { last } = open(RULED);
    await flip('GRITTY WOUNDS');
    await waitFor(() => expect(valueOf('Save')).toBe('8'));
    fireEvent.change(character().getByLabelText('Strength'), { target: { value: '5' } });
    await userEvent.click(screen.getByRole('button', { name: 'SAVE AS THE SAMPLE CHARACTER' }));
    expect(last().samples).toEqual({ level: 3, str: 5 });
    expect(last().derived).toEqual(RULED.derived);
    expect(last().sheet).toEqual(RULED.sheet);
  });

  it('isn\'t there in a system with no house rules', () => {
    open();
    expect(screen.queryByRole('group', { name: 'House rules to try' })).toBeNull();
  });
});