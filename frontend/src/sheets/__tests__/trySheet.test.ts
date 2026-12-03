import { describe, it, expect } from 'vitest';
import {
  rollAction, gearAction, countAction, sheetAction, giveAction, givableItems, countAnswerOf, withLogged, shownData, MOST_LOGGED,
  withTryPutOn, withTryValue, withTryTakenOff, conditionsShown, notOnYet, goesUpBy,
} from '../trySheet';
import type { Definition } from '../systemsApi';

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

// Two of the draft's own conditions (8t3a): EXHAUSTED with a number from 2 to 4, WEAK on Might; the standard ones besides.
const CONDITIONED: Definition = {
  format: 1, name: 'Conditioned',
  stats: [{ id: 'a', label: 'A', stats: [{ id: 'might', label: 'Might' }, { id: 'wits', label: 'Wits' }, { id: 'grit_pts', label: 'Grit' }] }],
  conditions: {
    exhausted: { name: 'Exhausted', short: 'EXH', applied: true, ends: 'number', number: { start: 2, most: 4 }, modifiers: [{ target: 'wits', amount: '-1 * @value' }, { target: 'all_rolls', amount: -1 }] },
    weak: { name: 'Weak', short: 'WEAK', modifiers: [{ target: 'grit_pts', amount: 0.5, way: 'times' }] },
  },
};

describe('THE GM\'S HAND\'s conditions (8t3a)', () => {
  it('PUT ON at its start, or at a number kept from 1 to its most; one without a number, none; one again, in place', () => {
    expect(withTryPutOn(CONDITIONED, [], 'exhausted')).toEqual([{ id: 'exhausted', value: 2 }]);
    expect(withTryPutOn(CONDITIONED, [], 'exhausted', 9)).toEqual([{ id: 'exhausted', value: 4 }]);
    expect(withTryPutOn(CONDITIONED, [], 'exhausted', 0)).toEqual([{ id: 'exhausted', value: 1 }]);
    expect(withTryPutOn(CONDITIONED, [], 'weak', 3)).toEqual([{ id: 'weak' }]);
    expect(withTryPutOn(CONDITIONED, [{ id: 'exhausted', value: 2 }, { id: 'weak' }], 'exhausted', 3)).toEqual([{ id: 'weak' }, { id: 'exhausted', value: 3 }]);
    const on = [{ id: 'weak' }];
    expect(withTryPutOn(CONDITIONED, on, 'nope')).toBe(on);
  });

  it('− and + kept from 1 to its most; one without a number unchanged; TAKE OFF', () => {
    const on = [{ id: 'exhausted', value: 2 }, { id: 'weak' }];
    expect(withTryValue(CONDITIONED, on, 'exhausted', 3)).toEqual([{ id: 'exhausted', value: 3 }, { id: 'weak' }]);
    expect(withTryValue(CONDITIONED, on, 'exhausted', 7)[0]).toEqual({ id: 'exhausted', value: 4 });
    expect(withTryValue(CONDITIONED, on, 'exhausted', 0)[0]).toEqual({ id: 'exhausted', value: 1 });
    expect(withTryValue(CONDITIONED, on, 'weak', 3)).toBe(on);
    expect(withTryTakenOff(on, 'exhausted')).toEqual([{ id: 'weak' }]);
  });

  it('shown with what each does at its number, in the game\'s words; a reminder where it changes a stat but isn\'t APPLIED', () => {
    expect(conditionsShown(CONDITIONED, [{ id: 'exhausted', value: 3 }, { id: 'weak' }, { id: 'gone' }])).toEqual([
      { id: 'exhausted', name: 'Exhausted', value: 3, most: 4, reminder: false, words: ['WITS ADD −1 × 3', 'ALL ROLLS −1'] },
      // In the game's own name for the stat, not its id (GRIT PTS).
      { id: 'weak', name: 'Weak', reminder: true, words: ['GRIT ×0.5'] },
    ]);
    // ALL ROLLS alone counts on every roll, APPLIED or not: no reminder.
    const rolls: Definition = { ...CONDITIONED, conditions: { dazed: { name: 'Dazed', short: 'DAZE', modifiers: [{ target: 'all_rolls', amount: -1 }] } } };
    expect(conditionsShown(rolls, [{ id: 'dazed' }])[0].reminder).toBe(false);
  });

  it('the draft\'s conditions not on yet, to PUT ON', () => {
    const ids = notOnYet(CONDITIONED, [{ id: 'weak' }]).map((c) => c.id);
    expect(ids).toContain('exhausted');
    expect(ids).not.toContain('weak');
  });

  it('XP where the game keeps it, a level where the GM says, nothing where it doesn\'t go up', () => {
    expect(goesUpBy({ format: 1, name: 'L', core: { advancement: ['levels'] } })).toBe('xp');
    expect(goesUpBy({ format: 1, name: 'S', core: { advancement: ['spend'] } })).toBe('xp');
    expect(goesUpBy({ format: 1, name: 'M', core: { advancement: ['milestone'] } })).toBe('level');
    expect(goesUpBy({ format: 1, name: 'N' })).toBeNull();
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

  it('the TRY IT LOG: each line what did it and what happened, the newest last, at most 30 (8t2b)', () => {
    expect(withLogged([], 'HEALTH', 'DAMAGE 5 → 5/10')).toEqual([{ what: 'HEALTH', text: 'DAMAGE 5 → 5/10' }]);
    const many = Array.from({ length: MOST_LOGGED }, (_, i) => ({ what: 'REST', text: String(i) }));
    const after = withLogged(many, 'THE GM', 'GAVE Rope');
    expect(MOST_LOGGED).toBe(30);
    expect(after).toHaveLength(30);
    expect(after[0].text).toBe('1');
    expect(after.at(-1)).toEqual({ what: 'THE GM', text: 'GAVE Rope' });
  });

  it('the sheet shown: the character, its token\'s health over it, and what health wrote', () => {
    expect(shownData({ name: 'Wren', hp: 1, str: 2 }, { current: 7, max: 10, temp: 0 }, { stun: 3 }))
      .toEqual({ name: 'Wren', hp: 7, hp_max: 10, str: 2, stun: 3 });
    // What the health model wrote has the last word.
    expect(shownData({}, { current: 7, max: 10, temp: 0 }, { hp_max: 12 }).hp_max).toBe(12);
  });
});
