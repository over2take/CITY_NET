import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTrySheet, TYPED_DELAY_MS } from '../useTrySheet';
import type { Definition, systemsApi } from '../../sheets/systemsApi';

/**
 * TRY IT's made-up character played as SHEET.EXE plays one (8t2a): each action asked of the try route, the sheet it answers
 * kept, its rolls and refusals; typing kept at once and worked out a moment later, never undone by a late answer.
 */

afterEach(() => { vi.useRealTimers(); });

const DEF: Definition = { format: 1, name: 'Hearth', stats: [{ id: 'a', label: 'A', stats: [{ id: 'str', label: 'Strength' }] }], samples: { str: 2 } };
type Api = ReturnType<typeof systemsApi>;
type Call = { sheet: Record<string, unknown>; action: { act: string } & Record<string, unknown>; gm?: boolean };

/** A try route answering each ask by `answer`, or held until let go when `hold` is set. */
const fakeApi = (answer: (c: Call) => unknown) => {
  const calls: Call[] = [];
  const held: (() => void)[] = [];
  let hold = false;
  const trySheet = vi.fn((_def: Definition, c: Call) => {
    calls.push(c);
    const value = answer(c);
    return hold ? new Promise((resolve) => { held.push(() => resolve(value)); }) : Promise.resolve(value);
  });
  return { api: { trySheet } as unknown as Api, calls, holdNext: () => { hold = true; }, release: () => { hold = false; held.splice(0).forEach((go) => go()); } };
};
const worked = (c: Call) => ({ ok: true, value: { ok: true, sheet: { ...c.sheet, worked: true }, rolls: [] } });
const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(1); });

describe('the made-up character', () => {
  it('starts as the sample, worked out by the server at once', async () => {
    vi.useFakeTimers();
    const { api, calls } = fakeApi(worked);
    const { result } = renderHook(() => useTrySheet(api, DEF));
    expect(result.current.sheet).toEqual({ name: 'Sample character', str: 2 });
    await settle();
    expect(calls[0].action).toEqual({ act: 'typed' });
    expect(result.current.sheet).toEqual({ name: 'Sample character', str: 2, worked: true });
  });

  it('each action asked with the sheet as it stands, AS THE GM only when asked; its rolls kept and said', async () => {
    vi.useFakeTimers();
    const roll = { historyString: 'Sample character rolled Check [20 + 2 = 22]', total: 22 };
    const { api, calls } = fakeApi((c) => ({ ok: true, value: { ok: true, sheet: { ...c.sheet, n: ((c.sheet.n as number) ?? 0) + 1 }, rolls: c.action.act === 'roll' ? [roll] : [] } }));
    const onRolled = vi.fn();
    const { result, rerender } = renderHook(({ gm }) => useTrySheet(api, DEF, { gm, onRolled }), { initialProps: { gm: false } });
    await settle();
    await act(async () => { result.current.actions.onRoll('str', 1, false, { rollId: 'check', changes: [] }); await vi.advanceTimersByTimeAsync(1); });
    expect(calls.at(-1)!.action).toEqual({ act: 'roll', fieldId: 'str', luck: 1, rollId: 'check', changes: [] });
    expect(calls.at(-1)!.gm).toBe(false);
    expect(calls.at(-1)!.sheet.n).toBe(1);
    expect(onRolled).toHaveBeenCalledWith([roll]);
    rerender({ gm: true });
    await act(async () => { result.current.actions.onChoices({ kind: 'pick', list: 'classes', option: 'soldier' }); await vi.advanceTimersByTimeAsync(1); });
    expect(calls.at(-1)).toMatchObject({ action: { act: 'choices', kind: 'pick', list: 'classes', option: 'soldier' }, gm: true });
    expect(calls.at(-1)!.sheet.n).toBe(2);
    expect(onRolled).toHaveBeenCalledTimes(1);
    for (const [name, act_] of [['onLevel', 'level'], ['onItem', 'item'], ['onSpend', 'spend'], ['onImprove', 'improve']] as const) {
      await act(async () => { (result.current.actions[name] as (a: object) => void)({ kind: 'x' }); await vi.advanceTimersByTimeAsync(1); });
      expect(calls.at(-1)!.action).toEqual({ act: act_, kind: 'x' });
    }
    await act(async () => { result.current.actions.onGearRoll!(1, 'damage'); await vi.advanceTimersByTimeAsync(1); });
    expect(calls.at(-1)!.action).toEqual({ act: 'gear', line: 1, column: 'damage' });
  });

  it('a ROLL and a gear roll sent with what ATTACK IT aims at, as it stands when asked; nothing else is', async () => {
    vi.useFakeTimers();
    let aim: Record<string, unknown> = { against: 11 };
    const { api, calls } = fakeApi(worked);
    const { result } = renderHook(() => useTrySheet(api, DEF, { rolledWith: () => aim }));
    await settle();
    expect(calls[0].action).toEqual({ act: 'typed' });
    await act(async () => { result.current.actions.onRoll('str'); await vi.advanceTimersByTimeAsync(1); });
    expect(calls.at(-1)!.action).toEqual({ act: 'roll', fieldId: 'str', against: 11 });
    aim = { critical: true };
    await act(async () => { result.current.actions.onGearRoll!(1, 'damage'); await vi.advanceTimersByTimeAsync(1); });
    expect(calls.at(-1)!.action).toEqual({ act: 'gear', line: 1, column: 'damage', critical: true });
    await act(async () => { result.current.actions.onLevel!({ kind: 'x' } as never); await vi.advanceTimersByTimeAsync(1); });
    expect(calls.at(-1)!.action).toEqual({ act: 'level', kind: 'x' });
  });

  it('a refusal said in the table\'s words, and gone with the next that works', async () => {
    vi.useFakeTimers();
    let refuse = true;
    const { api } = fakeApi((c) => (c.action.act === 'choices' && refuse ? { ok: false, error: 'Alert needs MIGHT >= 15', status: 400 } : worked(c)));
    const { result } = renderHook(() => useTrySheet(api, DEF));
    await settle();
    await act(async () => { result.current.actions.onChoices({ kind: 'pick' }); await vi.advanceTimersByTimeAsync(1); });
    expect(result.current.refused).toBe('Alert needs MIGHT >= 15');
    refuse = false;
    await act(async () => { result.current.actions.onChoices({ kind: 'pick' }); await vi.advanceTimersByTimeAsync(1); });
    expect(result.current.refused).toBeNull();
  });

  it('FIRE and RELOAD answer their line: what is left, which to reload from, or the refusal', async () => {
    vi.useFakeTimers();
    const ask = [{ line: 1, name: 'Rounds', qty: 1 }];
    const { api } = fakeApi((c) => (c.action.kind === 'spend' ? { ok: true, value: { ok: true, sheet: c.sheet, rolls: [], now: 5, most: 6 } }
      : c.action.from === undefined ? { ok: true, value: { ok: false, ask } } : { ok: false, error: 'Nothing carried to reload from', status: 400 }));
    const { result } = renderHook(() => useTrySheet(api, DEF));
    await settle();
    let answer: unknown;
    await act(async () => { answer = await result.current.actions.onGearCount!(0, 'ammo', 'spend'); });
    expect(answer).toEqual({ ok: true, now: 5, most: 6 });
    await act(async () => { answer = await result.current.actions.onGearCount!(0, 'ammo', 'reload'); });
    expect(answer).toEqual({ ok: false, ask });
    await act(async () => { answer = await result.current.actions.onGearCount!(0, 'ammo', 'reload', 1); });
    expect(answer).toEqual({ ok: false, error: 'Nothing carried to reload from' });
  });

  it('typing kept at once, worked out a moment after the last key; an answer to older typing never undoes newer', async () => {
    vi.useFakeTimers();
    const fake = fakeApi(worked);
    const { result } = renderHook(() => useTrySheet(fake.api, DEF));
    await settle();
    const asked = fake.calls.length;
    act(() => { result.current.type({ ...result.current.sheet, str: 4 }); });
    expect(result.current.sheet.str).toBe(4);
    await act(async () => { await vi.advanceTimersByTimeAsync(TYPED_DELAY_MS - 1); });
    expect(fake.calls.length).toBe(asked);
    // Asked, and held: typed into again before it answers.
    fake.holdNext();
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(fake.calls.length).toBe(asked + 1);
    act(() => { result.current.type({ ...result.current.sheet, str: 5 }); });
    fake.release();
    await settle();
    expect(result.current.sheet.str).toBe(5);
    // Then worked out once the typing stops.
    await act(async () => { await vi.advanceTimersByTimeAsync(TYPED_DELAY_MS); });
    expect(fake.calls.at(-1)!.sheet.str).toBe(5);
    expect(result.current.sheet).toMatchObject({ str: 5, worked: true });
  });

  it('each key starts the wait again: one ask for a run of typing', async () => {
    vi.useFakeTimers();
    const fake = fakeApi(worked);
    const { result } = renderHook(() => useTrySheet(fake.api, DEF));
    await settle();
    const asked = fake.calls.length;
    act(() => { result.current.type({ ...result.current.sheet, str: 4 }); });
    await act(async () => { await vi.advanceTimersByTimeAsync(TYPED_DELAY_MS - 100); });
    act(() => { result.current.type({ ...result.current.sheet, str: 5 }); });
    await act(async () => { await vi.advanceTimersByTimeAsync(TYPED_DELAY_MS); });
    expect(fake.calls.length).toBe(asked + 1);
    expect(fake.calls.at(-1)!.sheet.str).toBe(5);
  });

  it('GIVE AN ITEM and ADD EVERY ITEM asked of the try route, saying whether each went', async () => {
    vi.useFakeTimers();
    const fake = fakeApi((c) => (c.action.item === 'nope' ? { ok: false, error: 'Not one of this draft\'s items', status: 400 } : worked(c)));
    const { result } = renderHook(() => useTrySheet(fake.api, DEF));
    await settle();
    let went: boolean | undefined;
    await act(async () => { went = await result.current.give('pistol'); });
    expect(fake.calls.at(-1)!.action).toEqual({ act: 'give', item: 'pistol' });
    expect(went).toBe(true);
    await act(async () => { went = await result.current.give(null); });
    expect(fake.calls.at(-1)!.action).toEqual({ act: 'give', every: true });
    expect(went).toBe(true);
    await act(async () => { went = await result.current.give('nope'); });
    expect(went).toBe(false);
  });

  it('the conditions on the character go with every ask, and the sheet is worked out again when they change (8t3a)', async () => {
    vi.useFakeTimers();
    const fake = fakeApi(worked);
    const { result, rerender } = renderHook(({ conditions }) => useTrySheet(fake.api, DEF, { conditions }), { initialProps: { conditions: [] as { id: string; value?: number }[] } });
    await settle();
    expect((fake.calls[0] as unknown as { conditions: unknown }).conditions).toEqual([]);
    const asked = fake.calls.length;
    rerender({ conditions: [{ id: 'exhausted', value: 2 }] });
    await act(async () => { await vi.advanceTimersByTimeAsync(TYPED_DELAY_MS); });
    expect(fake.calls.length).toBe(asked + 1);
    expect(fake.calls.at(-1)).toMatchObject({ action: { act: 'typed' }, conditions: [{ id: 'exhausted', value: 2 }] });
    // The same list again: nothing asked.
    rerender({ conditions: [{ id: 'exhausted', value: 2 }] });
    await act(async () => { await vi.advanceTimersByTimeAsync(TYPED_DELAY_MS); });
    expect(fake.calls.length).toBe(asked + 1);
    await act(async () => { result.current.actions.onRoll('str'); await vi.advanceTimersByTimeAsync(1); });
    expect(fake.calls.at(-1)).toMatchObject({ action: { act: 'roll' }, conditions: [{ id: 'exhausted', value: 2 }] });
  });

  it('THE GM\'S HAND asks as the GM whichever way the switch is, and says whether it went', async () => {
    vi.useFakeTimers();
    const fake = fakeApi((c) => (c.action.amount === 0 ? { ok: false, error: 'Amount must not be zero.', status: 400 } : worked(c)));
    const { result } = renderHook(() => useTrySheet(fake.api, DEF, { gm: false }));
    await settle();
    let went: boolean | undefined;
    await act(async () => { went = await result.current.gmDoes({ act: 'xp', amount: 100 }); });
    expect(fake.calls.at(-1)).toMatchObject({ action: { act: 'xp', amount: 100 }, gm: true });
    expect(went).toBe(true);
    await act(async () => { went = await result.current.gmDoes({ act: 'xp', amount: 0 }); });
    expect(went).toBe(false);
    expect(result.current.refused).toBe('Amount must not be zero.');
  });

  it('a typed hit worked out by the try route, what it would take given back; none when refused (8t3b)', async () => {
    vi.useFakeTimers();
    const hit = { rolled: 8, taken: 4, words: 'SAMPLE · RESISTS FIRE: 8 → 4 · TAKES 4 OF 8' };
    const fake = fakeApi((c) => (c.action.act === 'taken' && (c.action.parts as { value: number }[])[0].value === 0
      ? { ok: false, error: 'No', status: 400 } : { ok: true, value: { ok: true, sheet: c.sheet, rolls: [], ...(c.action.act === 'taken' ? { hit } : {}) } }));
    const { result } = renderHook(() => useTrySheet(fake.api, DEF));
    await settle();
    let got: unknown;
    await act(async () => { got = await result.current.workOut([{ value: 8, type: 'fire' }]); });
    expect(fake.calls.at(-1)!.action).toEqual({ act: 'taken', parts: [{ value: 8, type: 'fire' }] });
    expect(got).toEqual(hit);
    await act(async () => { got = await result.current.workOut([{ value: 0 }]); });
    expect(got).toBeNull();
  });

  it('TURNS (8t4a): a turn asked with the pretend token, what it left given back; the refusal when refused', async () => {
    vi.useFakeTimers();
    const turn = { token: { current: 3, max: 10, temp: 0 }, conditions: [{ id: 'dazed', started: true }], lines: ['KES · BLEEDING: 2 → 1 (the end of its turn)'] };
    const fake = fakeApi((c) => (c.action.moment === 'later' ? { ok: false, error: 'Not a turn', status: 400 }
      : { ok: true, value: { ok: true, sheet: c.sheet, rolls: [], ...(c.action.act === 'turn' ? { turn } : {}) } }));
    const { result } = renderHook(() => useTrySheet(fake.api, DEF));
    await settle();
    let got: unknown;
    await act(async () => { got = await result.current.turn('next', { current: 5, max: 10, temp: 0 }); });
    expect(fake.calls.at(-1)!.action).toEqual({ act: 'turn', moment: 'next', token: { current: 5, max: 10, temp: 0 }, effects: true, dying: null });
    expect(got).toEqual({ made: turn, error: null });
    await act(async () => { got = await result.current.turn('round', { current: 5, max: 10, temp: 0 }, false); });
    expect(fake.calls.at(-1)!.action).toMatchObject({ moment: 'round', effects: false });
    await act(async () => { got = await result.current.turn('later' as never, { current: 5, max: 10, temp: 0 }); });
    expect(got).toEqual({ made: null, error: 'Not a turn' });
  });

  it('DYING (8t4b): what the DYING box asks, with the state kept, and what it made given back; a refusal left to the box, never the sheet', async () => {
    vi.useFakeTimers();
    const down = { dying: { state: 'dying', saves: 1, fails: 0, made: 0, turns: 1, due: false }, line: null, heal: 0 };
    const fake = fakeApi((c) => (c.action.kind === 'turn' ? { ok: false, error: 'In a fight the tracker counts their turns', status: 400 }
      : { ok: true, value: { ok: true, sheet: c.sheet, rolls: [], ...(c.action.act === 'dying' ? { down } : {}) } }));
    const { result } = renderHook(() => useTrySheet(fake.api, DEF));
    await settle();
    const st = { state: 'dying' as const, saves: 0, fails: 0, made: 0, turns: 0, due: false };
    let got: unknown;
    await act(async () => { got = await result.current.down({ kind: 'save', dying: st, inFight: false }); });
    expect(fake.calls.at(-1)!.action).toEqual({ act: 'dying', kind: 'save', dying: st, inFight: false });
    expect(got).toEqual({ made: down, error: null });
    await act(async () => { got = await result.current.down({ kind: 'turn', dying: st, inFight: true }); });
    expect(got).toEqual({ made: null, error: 'In a fight the tracker counts their turns' });
    expect(result.current.refused).toBeNull();
    // A turn takes the state with it.
    await act(async () => { await result.current.turn('next', { current: 0, max: 10, temp: 0 }, true, st); });
    expect(fake.calls.at(-1)!.action).toMatchObject({ act: 'turn', dying: st });
  });

  it('THE TABLE\'s CONDITION MODIFIERS (8t4c): sent with every ask, on to start; switched, the sheet worked out again', async () => {
    vi.useFakeTimers();
    const fake = fakeApi((c) => ({ ok: true, value: { ok: true, sheet: c.sheet, rolls: [] } }));
    const { result, rerender } = renderHook(({ on }) => useTrySheet(fake.api, DEF, { conditionModifiers: on }), { initialProps: { on: true } });
    await settle();
    expect(fake.calls.at(-1)).toMatchObject({ action: { act: 'typed' }, conditionModifiers: true });
    const asked = fake.calls.length;
    rerender({ on: false });
    await act(async () => { await vi.advanceTimersByTimeAsync(TYPED_DELAY_MS); });
    expect(fake.calls.length).toBe(asked + 1);
    expect(fake.calls.at(-1)).toMatchObject({ action: { act: 'typed' }, conditionModifiers: false });
    await act(async () => { await result.current.gmDoes({ act: 'xp', amount: 5 }); });
    expect(fake.calls.at(-1)).toMatchObject({ conditionModifiers: false });
  });

  it('ATTACK IT (8t5a): each roll made handed on; a strike asked with the target, what it took given back, a refusal kept off the sheet', async () => {
    vi.useFakeTimers();
    const made = { kind: 'roll', total: 14 };
    const struck = { rolled: 7, taken: 4, words: 'BRUTE · TAKES 4 OF 7' };
    const fake = fakeApi((c) => (c.action.act === 'strike' && !c.action.target.name ? { ok: false, error: 'No such target', status: 400 }
      : { ok: true, value: { ok: true, sheet: c.sheet, rolls: [], ...(c.action.act === 'roll' ? { made } : {}), ...(c.action.act === 'strike' ? { struck } : {}) } }));
    const onMade = vi.fn();
    const { result } = renderHook(() => useTrySheet(fake.api, DEF, { onMade }));
    await settle();
    expect(onMade).not.toHaveBeenCalled();
    await act(async () => { result.current.actions.onRoll('str'); });
    await settle();
    expect(onMade).toHaveBeenCalledWith(made);
    let got: unknown;
    await act(async () => { got = await result.current.strike({ name: 'Brute', hand: [] }, [{ value: 7 }]); });
    expect(fake.calls.at(-1)!.action).toEqual({ act: 'strike', target: { name: 'Brute', hand: [] }, parts: [{ value: 7 }] });
    // THE TABLE's APPLY DAMAGE with it (8t5b).
    await act(async () => { await result.current.strike({ name: 'Brute', hand: [] }, [{ value: 7 }], 'off'); });
    expect(fake.calls.at(-1)!.action).toMatchObject({ act: 'strike', apply: 'off' });
    expect(got).toEqual({ struck, error: null });
    await act(async () => { got = await result.current.strike({ name: '', hand: [] }, [{ value: 7 }]); });
    expect(got).toEqual({ struck: null, error: 'No such target' });
    expect(result.current.refused).toBeNull();
    // IT HITS BACK (8t5c): the attack asked; no answer of its own here, so none given back.
    await act(async () => { got = await result.current.hitBack({ name: 'Brute', toHit: '4' }); });
    expect(fake.calls.at(-1)!.action).toEqual({ act: 'hitBack', attack: { name: 'Brute', toHit: '4' } });
    expect(got).toEqual({ back: null, error: 'NOT DONE' });
  });

  it('RESET: the sample again, its refusal forgotten', async () => {
    vi.useFakeTimers();
    const { api } = fakeApi((c) => (c.action.act === 'choices' ? { ok: false, error: 'No', status: 400 }
      : { ok: true, value: { ok: true, sheet: { ...c.sheet }, rolls: c.action.act === 'roll' ? [{ historyString: 'r', total: 1 }] : [] } }));
    const { result } = renderHook(() => useTrySheet(api, DEF));
    await settle();
    act(() => { result.current.type({ ...result.current.sheet, str: 9 }); });
    await act(async () => { result.current.actions.onChoices({}); await vi.advanceTimersByTimeAsync(1); });
    expect(result.current.refused).toBe('No');
    await act(async () => { result.current.reset(); await vi.advanceTimersByTimeAsync(1); });
    expect(result.current.sheet).toEqual({ name: 'Sample character', str: 2 });
    expect(result.current.refused).toBeNull();
  });

  it('without a server, nothing is asked and nothing breaks', async () => {
    const { result } = renderHook(() => useTrySheet(undefined, DEF));
    let answer: unknown;
    await act(async () => { answer = await result.current.actions.onGearCount!(0, 'ammo', 'spend'); });
    expect(answer).toEqual({ ok: false, error: 'No server to try it on' });
  });
});

describe('its pretend token\'s health', () => {
  const READS = { ...DEF, derived: [{ id: 'wounded', label: 'Wounded', formula: 'if(@hp <= @hp_max / 2, 0 - 2, 0)' }] } as Definition;
  const played = async (def: Definition) => {
    vi.useFakeTimers();
    const { api, calls } = fakeApi(worked);
    const { result, rerender } = renderHook(({ current }) => useTrySheet(api, def, { health: { current, max: 10, temp: 0 } }), { initialProps: { current: 10 } });
    await settle();
    rerender({ current: 4 });
    await act(async () => { await vi.advanceTimersByTimeAsync(TYPED_DELAY_MS + 1); });
    return { calls, result };
  };
  it('goes with every ask, the sheet worked out again as it changes where a formula reads it', async () => {
    const { calls } = await played(READS);
    expect(calls.map((c) => [c.action.act, (c as { health?: unknown }).health])).toEqual([['typed', { current: 10, max: 10, temp: 0 }], ['typed', { current: 4, max: 10, temp: 0 }]]);
  });
  it('and asked nothing where none does', async () => {
    const { calls, result } = await played(DEF);
    expect(calls).toHaveLength(1);
    await act(async () => { result.current.actions.onRoll('str'); await vi.advanceTimersByTimeAsync(1); });
    expect((calls.at(-1) as { health?: unknown }).health).toEqual({ current: 4, max: 10, temp: 0 });
  });
});
