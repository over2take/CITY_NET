import { describe, it, expect } from 'vitest';
import { rollAction, gearAction, countAction, sheetAction, giveAction, givableItems, countAnswerOf, withRolls, shownData, MOST_ROLLS } from '../trySheet';
import type { TryRoll } from '../systemsApi';

/**
 * TRY IT's sheet (8t2a). Approved mockup try-it-catch-up (2026-12-02): SHEET.EXE's own actions made into what the server's
 * try route asks, its answers made into what the sheet expects back.
 */

describe('what the sheet asks', () => {
  it('ROLL: the field, the luck set aside, the roll and changes picked, as requestSheetRoll gets them', () => {
    expect(rollAction('str')).toEqual({ act: 'roll', fieldId: 'str' });
    expect(rollAction('str', 0)).toEqual({ act: 'roll', fieldId: 'str' });
    expect(rollAction('str', 2, { rollId: 'check', changes: ['push'] })).toEqual({ act: 'roll', fieldId: 'str', luck: 2, rollId: 'check', changes: ['push'] });
  });

  it('a gear line rolled, a COUNT spent or reloaded from the line named', () => {
    expect(gearAction(2, 'damage')).toEqual({ act: 'gear', line: 2, column: 'damage' });
    expect(countAction(0, 'ammo', 'spend')).toEqual({ act: 'count', kind: 'spend', line: 0, column: 'ammo' });
    expect(countAction(0, 'ammo', 'reload', 0)).toEqual({ act: 'count', kind: 'reload', line: 0, column: 'ammo', from: 0 });
  });

  it('a socket\'s own action, named by the socket it stands in for', () => {
    expect(sheetAction('choices', { kind: 'pick', list: 'classes', option: 'soldier' })).toEqual({ act: 'choices', kind: 'pick', list: 'classes', option: 'soldier' });
    expect(sheetAction('level', { kind: 'up', act: 'nonsense' })).toEqual({ kind: 'up', act: 'level' });
  });
});

describe('THE GM\'S HAND\'s GIVE AN ITEM', () => {
  it('one item by its id, or every one with none', () => {
    expect(giveAction('pistol')).toEqual({ act: 'give', item: 'pistol' });
    expect(giveAction(null)).toEqual({ act: 'give', every: true });
  });

  it('offers the draft\'s items by name, or by id where it has none', () => {
    expect(givableItems({ format: 1, name: 'A', items: { list: [{ id: 'pistol', label: 'Pistol' }, { id: 'rope', label: '  ' }, { label: 'No id' }] } }))
      .toEqual([{ id: 'pistol', label: 'Pistol' }, { id: 'rope', label: 'rope' }]);
    expect(givableItems({ format: 1, name: 'B' })).toEqual([]);
  });
});

describe('what comes back', () => {
  it('a FIRE or RELOAD answered as the socket would: what is left, which to reload from, a refusal, or nothing', () => {
    expect(countAnswerOf({ ok: true, sheet: {}, rolls: [], now: 5, most: 6 }, null)).toEqual({ ok: true, now: 5, most: 6 });
    expect(countAnswerOf({ ok: true, sheet: {}, rolls: [] }, null)).toEqual({ ok: true, now: 0, most: 0 });
    const ask = [{ line: 1, name: 'Rounds', qty: 2 }];
    expect(countAnswerOf({ ok: false, ask }, null)).toEqual({ ok: false, ask });
    expect(countAnswerOf(null, 'Nothing carried to reload from')).toEqual({ ok: false, error: 'Nothing carried to reload from' });
    expect(countAnswerOf(null, null)).toBeNull();
  });

  it('the rolls kept, the newest last, at most 50', () => {
    const roll = (n: number): TryRoll => ({ historyString: `r${n}`, total: n });
    const kept = [roll(1)];
    expect(withRolls(kept, [])).toBe(kept);
    expect(withRolls(kept, [roll(2)]).map((r) => r.total)).toEqual([1, 2]);
    const many = withRolls(Array.from({ length: MOST_ROLLS }, (_, i) => roll(i)), [roll(99)]);
    expect(MOST_ROLLS).toBe(50);
    expect(many).toHaveLength(50);
    expect(many[0].total).toBe(1);
    expect(many.at(-1)!.total).toBe(99);
  });

  it('the sheet shown: the character, its token\'s health over it, and what health wrote', () => {
    expect(shownData({ name: 'Wren', hp: 1, str: 2 }, { current: 7, max: 10, temp: 0 }, { stun: 3 }))
      .toEqual({ name: 'Wren', hp: 7, hp_max: 10, str: 2, stun: 3 });
    // What the health model wrote has the last word.
    expect(shownData({}, { current: 7, max: 10, temp: 0 }, { hp_max: 12 }).hp_max).toBe(12);
  });
});
