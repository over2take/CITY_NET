import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

import { aimedReasons, aimOf, costOf, joined, onThem, pickedWords, pressed, sentOf, startsWith, turnedOn, type Aim, type PickingCondition } from '../rollChanges';
import { conditionsOf } from '../conditions';
import { rollsWith } from '../conditionChanges';
import type { Definition } from '../systemsApi';

/**
 * The changes a roll starts with (approved mockup docs/mockups/spells-attacks-rerolls.html, parts 9 and 10, 2026-12-29): what conditions
 * pick, read as the server reads it; how they cancel; what the player presses; and the words under the buttons.
 */
const server = createRequire(import.meta.url)('../../../../backend/systemBuilder/conditionChanges.js');

const CHANGES = [{ id: 'advantage', label: 'Advantage', keep: 'highest' as const }, { id: 'disadvantage', label: 'Disadvantage', keep: 'lowest' as const },
  { id: 'push', label: 'Push', cost: { from: 'nerve', label: 'Nerve', amount: 1, adds: false } }] as Parameters<typeof startsWith>[0];
const GAME = { format: 1, name: 'G', conditions: {
  poisoned: { turns_on: [{ change: 'disadvantage', rolls: ['attack', 'check'] }] }, blinded: { turns_on: [{ change: 'disadvantage', rolls: ['attack'] }], on_them: [{ change: 'advantage' }] },
  prone: { on_them: [{ change: 'advantage', way: 'melee' }, { change: 'disadvantage', way: 'ranged' }] },
  sore: { name: 'Sore', ends: 'number', number: { most: 6, start: 4 }, turns_on: [{ change: 'disadvantage', rolls: ['attack'], from: 3 }] },
  tired: { name: 'Tired', ends: 'number', number: { most: 6, start: 2 }, turns_on: [{ change: 'disadvantage', rolls: ['attack'], from: 3 }] },
} } as unknown as Definition;
const conditions = conditionsOf(GAME);
const PICKING = server.conditionChangesShown(conditions) as PickingCondition[];
const why = (...pairs: [string, string][]) => pairs.map(([change, name]) => ({ change, because: [name] }));

describe('what conditions pick', () => {
  it('for a roll, as the server says it, whatever is on them', () => {
    for (const ids of [['poisoned'], ['blinded', 'poisoned'], ['prone'], []]) {
      const whole = ids.map((id) => conditions.find((c) => c.id === id));
      for (const roll of ['attack', 'check', 'gone']) expect(turnedOn(PICKING, ids.map((id) => ({ id })), roll)).toEqual(server.turnedOn(whole, roll));
      expect(onThem(PICKING, ids.map((id) => ({ id })))).toEqual(server.onThem(whole));
    }
    expect(turnedOn(PICKING, [{ id: 'poisoned' }, { id: 'blinded' }, { id: 'gone' }], 'attack')).toEqual([{ change: 'disadvantage', because: ['POISONED', 'BLINDED'] }]);
  });
  it('one with a number from its step, one with none said as it is put on', () => {
    expect([2, 3, undefined].map((value) => turnedOn(PICKING, [{ id: 'tired', ...(value ? { value } : {}) }], 'attack').length)).toEqual([0, 1, 0]);
    expect(turnedOn(PICKING, [{ id: 'sore' }], 'attack')).toEqual([{ change: 'disadvantage', because: ['SORE'] }]);
  });
  it('against the one attacked, by the way of the weapon, else as the attack was started', () => {
    const aim = { target: 'RAT', way: 'ranged' as const, changes: onThem(PICKING, [{ id: 'prone' }, { id: 'blinded' }]) };
    expect(aimedReasons(aim, 'melee')).toEqual(why(['advantage', 'PRONE'], ['advantage', 'BLINDED']));
    expect(joined(aimedReasons(aim, undefined))).toEqual(why(['disadvantage', 'PRONE'], ['advantage', 'BLINDED']));
    expect(aimedReasons(null, 'melee')).toEqual([]);
  });
  it('a sheet\'s own attack: a player\'s, an NPC\'s by its token, or from the library by its sheet', () => {
    const aims = [{ as: null, sheet: null, target: 'A', changes: [] }, { as: 4, sheet: 9, target: 'B', changes: [] }] as Aim[];
    expect([aimOf(aims, null), aimOf(aims, { token: 4 }), aimOf(aims, { token: 5, sheet: 9 }), aimOf(aims, { sheet: 9 }), aimOf(aims, { sheet: 8 }), aimOf(aims, {}), aimOf([], null)].map((a) => a?.target ?? null)).toEqual(['A', 'B', null, 'B', null, null, null]);
  });
});

describe('what a roll starts with', () => {
  it('each that is picked; the highest and the lowest cancel; one that can\'t be paid is left out', () => {
    expect(startsWith(CHANGES, why(['disadvantage', 'X'], ['push', 'Y']), { nerve: 1 })).toEqual({ how: 'disadvantage', others: ['push'] });
    expect(startsWith(CHANGES, why(['disadvantage', 'X'], ['advantage', 'Y'], ['push', 'Z']), { nerve: 0 })).toEqual({ how: '', others: [] });
    expect(startsWith(CHANGES, why(['gone', 'X']), {})).toEqual({ how: '', others: [] });
  });
  it('pressing lights one and puts out the other; pressed again, neither; the rest are each their own', () => {
    let picked = pressed(CHANGES, { how: '', others: [] }, 'advantage');
    picked = pressed(CHANGES, picked, 'push');
    expect(sentOf(picked)).toEqual(['advantage', 'push']);
    expect(sentOf(pressed(CHANGES, picked, 'disadvantage'))).toEqual(['disadvantage', 'push']);
    expect(sentOf(pressed(CHANGES, pressed(CHANGES, picked, 'advantage'), 'push'))).toEqual([]);
  });
});

describe('names in the builder', () => {
  it('several of one name each say their id; the rest read as they did', () => {
    const changes = [{ id: 'worse', label: 'Worse' }];
    const def = { rolls: [{ id: 'str', label: 'Check', changes }, { id: 'dex', label: 'check', changes }, { id: 'swing', label: 'Swing', changes }, { id: 'plain', label: 'Swing' }] } as unknown as Definition;
    expect(rollsWith(def, 'worse').map((r) => r.label)).toEqual(['Check · str', 'check · dex', 'Swing']);
  });
});

describe('what a change costs', () => {
  it('taken only where there is enough, added only up to its highest', () => {
    const cost = (has: number, more: object = {}) => costOf({ from: 'nerve', label: 'Nerve', amount: 2, adds: false, ...more } as never, { nerve: has });
    expect([cost(1), cost(2)]).toEqual([{ words: 'COSTS 2 NERVE · YOU HAVE 1', can: false }, { words: 'COSTS 2 NERVE · YOU HAVE 2', can: true }]);
    expect([cost(3, { adds: true, max: 5 }), cost(4, { adds: true, max: 5 }), cost(4, { adds: true }).can]).toEqual([{ words: 'ADDS 2 NERVE · 3 OF 5', can: true }, { words: 'ADDS 2 NERVE · 4 OF 5', can: false }, true]);
  });
});

describe('the words under it', () => {
  const said = (reasons: ReturnType<typeof why>, how: string, others: string[] = []) => pickedWords(CHANGES, reasons, { how, others });
  it('nothing picked and nothing said, nothing; a pick of their own', () => {
    expect([said([], ''), said([], 'advantage'), said([], '', ['push'])]).toEqual(['', 'Your own pick, for this roll.', 'Your own pick, for this roll.']);
  });
  it('one a condition picks: on, turned off, or the other picked', () => {
    const poisoned = why(['disadvantage', 'POISONED']);
    expect([said(poisoned, 'disadvantage'), said(poisoned, ''), said(poisoned, 'advantage')]).toEqual([
      'DISADVANTAGE: POISONED. Press it to turn it off.', 'POISONED says DISADVANTAGE. You turned it off.', 'POISONED says DISADVANTAGE. You picked ADVANTAGE.']);
    expect(pickedWords(CHANGES, [{ change: 'disadvantage', because: ['POISONED', 'BLINDED'] }], { how: '', others: [] })).toBe('POISONED, BLINDED say DISADVANTAGE. You turned it off.');
  });
  it('both ways: both reasons, and that they cancel, or what was picked', () => {
    const both = why(['disadvantage', 'POISONED'], ['advantage', 'RESTRAINED']);
    expect([said(both, ''), said(both, 'advantage')]).toEqual(['DISADVANTAGE: POISONED · ADVANTAGE: RESTRAINED. They cancel to a straight roll.', 'DISADVANTAGE: POISONED · ADVANTAGE: RESTRAINED. You picked ADVANTAGE.']);
  });
  it('one that keeps no dice is said beside them', () => {
    expect(said(why(['push', 'FURY']), 'advantage')).toBe('FURY says PUSH. You turned it off.');
    expect(said(why(['gone', 'FURY']), '')).toBe('');
    expect(said(why(['push', 'FURY'], ['advantage', 'HIDDEN']), 'advantage', ['push'])).toBe('ADVANTAGE: HIDDEN. Press it to turn it off. PUSH: FURY. Press it to turn it off.');
  });
});
