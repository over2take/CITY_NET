import { describe, it, expect } from 'vitest';
import {
  rollAction, gearAction, healthReadOf, countAction, sheetAction, giveAction, givableItems, countAnswerOf, withLogged, shownData, MOST_LOGGED,
  withTryPutOn, withTryValue, withTryTakenOff, conditionsShown, notOnYet, goesUpBy, gameConditionsOf, fromStrip, conditionChanges, pretendToken,
  handRows, withHandRow, damageTypeChoices, handWords, tryConditionsOf, turnsAfter, turnsWords, MOMENT_WORDS, tableSwitchesOf, TABLE_START, guardOf, armorFieldOf,
} from '../trySheet';
import type { Definition } from '../systemsApi';
import type { SheetTemplate } from '../types';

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
    poisoned: { name: 'Poisoned', ends: 'rounds', rounds: 3 },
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

describe('the sheet\'s own strip on TRY IT (8t3c)', () => {
  it('the draft\'s conditions as + CONDITION offers a running game\'s, in the game\'s words', () => {
    const offered = gameConditionsOf(CONDITIONED);
    const exhausted = offered.find((c) => c.id === 'exhausted')!;
    // EXHAUSTED is one of the standard set, made the draft's own here.
    expect(exhausted).toMatchObject({ name: 'Exhausted', short: 'EXH', ends: 'number', number: { most: 4, start: 2 }, standard: true });
    expect(exhausted.modifiers).toEqual([{ target: 'wits', amount: '-1 * @value', label: 'Wits' }, { target: 'all_rolls', amount: -1, label: 'ALL ROLLS' }]);
    expect(offered.find((c) => c.id === 'weak')!.modifiers).toEqual([{ target: 'grit_pts', amount: 0.5, way: 'times', label: 'Grit' }]);
    expect(offered.find((c) => c.id === 'weak')!.number).toBeUndefined();
    expect(offered.find((c) => c.id === 'weak')!.standard).toBe(false);
  });

  it('the strip\'s list kept as TRY IT keeps it: each by id, its number where it has one', () => {
    // No value key at all on one without a number.
    expect(fromStrip(CONDITIONED, [], [{ id: 'weak', modifiers: [] }, { id: 'exhausted', value: 3, left: 2 }])).toStrictEqual([{ id: 'weak' }, { id: 'exhausted', value: 3 }]);
  });

  it('rounds left and a next turn begun (8t4a): kept from before, a new one ending after rounds given its own', () => {
    const before = [{ id: 'poisoned', left: 1 }, { id: 'weak', started: true }];
    expect(fromStrip(CONDITIONED, before, [{ id: 'poisoned' }, { id: 'weak' }])).toStrictEqual([{ id: 'poisoned', left: 1 }, { id: 'weak', started: true }]);
    expect(fromStrip(CONDITIONED, [], [{ id: 'poisoned' }])).toStrictEqual([{ id: 'poisoned', left: 3 }]);
    // PUT ON gives it its rounds; − and + keep them.
    expect(withTryPutOn(CONDITIONED, [], 'poisoned')).toStrictEqual([{ id: 'poisoned', left: 3 }]);
    expect(withTryValue(CONDITIONED, [{ id: 'exhausted', value: 2, started: true }], 'exhausted', 3)).toStrictEqual([{ id: 'exhausted', value: 3, started: true }]);
    expect(conditionsShown(CONDITIONED, [{ id: 'poisoned', left: 2 }])[0].left).toBe(2);
    expect(conditionsShown(CONDITIONED, [{ id: 'weak' }])[0]).not.toHaveProperty('left');
  });

  it('the server\'s conditions kept as TRY IT keeps them: no 0 rounds, no started that isn\'t', () => {
    expect(tryConditionsOf([{ id: 'a', value: 2, left: 0, started: false }, { id: 'b', left: 2, started: true }, { id: 'c', started: 'yes' as never }]))
      .toStrictEqual([{ id: 'a', value: 2 }, { id: 'b', left: 2, started: true }, { id: 'c' }]);
  });

  it('what changed, in the log\'s words: put on, a number moved, taken off; nothing changed, nothing said', () => {
    expect(conditionChanges(CONDITIONED, [{ id: 'weak' }], [{ id: 'weak' }, { id: 'exhausted', value: 2 }])).toEqual(['PUT ON EXHAUSTED 2']);
    expect(conditionChanges(CONDITIONED, [{ id: 'exhausted', value: 2 }], [{ id: 'exhausted', value: 3 }])).toEqual(['EXHAUSTED 2 → 3']);
    expect(conditionChanges(CONDITIONED, [{ id: 'exhausted', value: 2 }, { id: 'weak' }], [])).toEqual(['TOOK OFF EXHAUSTED 2', 'TOOK OFF WEAK']);
    expect(conditionChanges(CONDITIONED, [{ id: 'weak' }], [{ id: 'weak' }])).toEqual([]);
  });

  it('IT HITS BACK\'s aim (8t5c): the AC a linked field holds, in its own word; the token\'s own 10 where none, or nothing in it', () => {
    const linked = { id: 'sys_x', sections: [{ fields: [{ id: 'guard', label: 'Guard', source: 'token_ac' }] }] } as unknown as SheetTemplate;
    expect(guardOf(linked, { guard: '14' })).toEqual({ guard: 14, guardWord: 'GUARD' });
    expect(guardOf(linked, { guard: 'x' })).toEqual({ guard: 10, guardWord: 'GUARD' });
    expect(guardOf({ id: 'sys_x', sections: [] } as unknown as SheetTemplate, {})).toEqual({ guard: 10, guardWord: 'AC' });
    // Typed in the box (2026-12-22): where no field holds it.
    expect(guardOf({ id: 'sys_x', sections: [] } as unknown as SheetTemplate, {}, { melee: 13, ranged: 9 }).guard).toBe(13);
    expect(guardOf(linked, { guard: '14' }, { melee: 13, ranged: 9 }).guard).toBe(14);
    expect([armorFieldOf(linked), armorFieldOf({ id: 'sys_x', sections: [] } as unknown as SheetTemplate)]).toEqual(['guard', undefined]);
  });

  it('the pretend token as the strip reads a player\'s: health, conditions, the armor class from a sheet field linked to it', () => {
    const template = { sections: [{ fields: [{ id: 'ac', source: 'token_ac' }, { id: 'name' }] }] } as unknown as SheetTemplate;
    const t = pretendToken({ current: 7, max: 10, temp: 2 }, [{ id: 'weak' }], template, { name: 'Wren', ac: '15' });
    expect(t).toMatchObject({ id: -1, name: 'Wren', hp_current: 7, hp_max: 10, hp_temp: 2, melee_ac: 15, ranged_ac: null, dying: null });
    expect(JSON.parse(t.conditions!)).toEqual([{ id: 'weak' }]);
    // No field linked, or nothing in it: none, and the strip shows the token's own 10.
    expect(pretendToken({ current: 7, max: 10, temp: 0 }, [], { sections: [] } as unknown as SheetTemplate, {}).melee_ac).toBeNull();
    expect(pretendToken({ current: 7, max: 10, temp: 0 }, [], template, { ac: 'x' }).melee_ac).toBeNull();
    // Typed in the box (2026-12-22): the melee one from its field where there is one, the ranged one kept beside it.
    expect(pretendToken({ current: 7, max: 10, temp: 0 }, [], { sections: [] } as unknown as SheetTemplate, {}, null, { melee: 13, ranged: 9 })).toMatchObject({ melee_ac: 13, ranged_ac: 9 });
    expect(pretendToken({ current: 7, max: 10, temp: 0 }, [], template, { ac: 15 }, null, { melee: 13, ranged: 9 })).toMatchObject({ melee_ac: 15, ranged_ac: 9 });
    // Down (8t4b): its state as a token keeps it, for the DYING box; up, none.
    const st = { state: 'dying' as const, saves: 1, fails: 0, made: 0, turns: 1, due: true };
    expect(JSON.parse(pretendToken({ current: 0, max: 10, temp: 0 }, [], template, {}, st).dying!)).toEqual(st);
    expect(pretendToken({ current: 0, max: 10, temp: 0 }, [], template, {}).dying).toBeNull();
  });
});

describe('resistances by hand and typed DAMAGE (8t3b)', () => {
  const BURN: Definition = { format: 1, name: 'Burn', damage: { types: { fire: { on: true }, cold: { on: false } } } };

  it('the rows on the sheet, as kept; one added once a type, none past ten', () => {
    expect(handRows({ _resistances: [{ kind: 'resist', type: 'fire' }, { kind: 'bad', type: 'x' }] })).toEqual([{ kind: 'resist', type: 'fire' }]);
    expect(handRows({})).toEqual([]);
    const rows = withHandRow([], { kind: 'immune', type: 'fire' });
    expect(rows).toEqual([{ kind: 'immune', type: 'fire' }]);
    expect(withHandRow(rows, { kind: 'resist', type: 'fire' })).toBe(rows);
    const ten = Array.from({ length: 10 }, (_, i) => ({ kind: 'resist' as const, type: `t${i}` }));
    expect(withHandRow(ten, { kind: 'resist', type: 'new' })).toBe(ten);
  });

  it('DAMAGE\'s types: NO TYPE, then the draft\'s that are on; ALL never a hit\'s', () => {
    const types = damageTypeChoices(BURN);
    expect(types[0]).toEqual({ id: '', name: 'NO TYPE' });
    expect(types.map((t) => t.id)).toContain('fire');
    expect(types.map((t) => t.id)).not.toContain('cold');
    expect(types.map((t) => t.id)).not.toContain('all');
  });

  it('a row in words', () => {
    expect(handWords(BURN, { kind: 'resist', type: 'fire' })).toBe('RESIST FIRE');
    expect(handWords(BURN, { kind: 'immune', type: 'all' })).toBe('IMMUNE TO ALL');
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

describe('TURNS (8t4a)', () => {
  it('BEGIN starts round 1 turn 1; NEXT TURN the round\'s next; END OF ROUND the next round\'s first', () => {
    const begun = turnsAfter(null, 'begin');
    expect(begun).toEqual({ round: 1, turn: 1 });
    expect(turnsAfter(begun, 'next')).toEqual({ round: 1, turn: 2 });
    expect(turnsAfter({ round: 1, turn: 2 }, 'round')).toEqual({ round: 2, turn: 1 });
    expect(turnsAfter({ round: 4, turn: 2 }, 'begin')).toEqual({ round: 1, turn: 1 });
    expect(turnsWords({ round: 2, turn: 3 })).toBe('ROUND 2 · TURN 3');
    expect(MOMENT_WORDS).toEqual({ begin: 'BEGIN', next: 'NEXT TURN', round: 'END OF ROUND' });
  });
});

describe('THE TABLE\'s switches (8t4c)', () => {
  it('the GAME tab\'s, in the mockup\'s order and words, each where the draft has something for it; its words for what it does', () => {
    const all = { encumbrance: true, band_conditions: true, applied_conditions: true, turn_effects: true, gear: true, damage: { apply: 'auto' as const, work_out: true } };
    expect(tableSwitchesOf(all).map((s) => [s.key, s.label])).toEqual([
      ['modifiers', 'CONDITION MODIFIERS'], ['turnEffects', 'TURN EFFECTS'], ['encumbrance', 'SHOW ENCUMBRANCE'], ['gear', 'PLAYERS CHANGE GEAR'],
    ]);
    expect(tableSwitchesOf(all)[0].title).toMatch(/^A condition marked APPLIED changes the numbers/);
    expect(tableSwitchesOf({ ...all, applied_conditions: false, gear: false }).map((s) => s.key)).toEqual(['turnEffects', 'encumbrance']);
    expect(tableSwitchesOf(null)).toEqual([]);
    expect(TABLE_START).toEqual({ modifiers: true, turnEffects: true, encumbrance: true, gear: true });
  });
});

describe('a spell cast higher on TRY IT (9d6c1)', () => {
  it('gearAction carries the levels above, and none where there are none', () => {
    expect(gearAction(1, 'damage', 2)).toEqual({ act: 'gear', line: 1, column: 'damage', above: 2 });
    expect(gearAction(1, 'damage')).toEqual({ act: 'gear', line: 1, column: 'damage' });
    expect(gearAction(1, 'damage', 0)).toEqual({ act: 'gear', line: 1, column: 'damage' });
  });
});

describe('what of its health the sheet is worked out from', () => {
  const token = { current: 3, max: 10, temp: 0 };
  const reading = (formula: string, health: Record<string, unknown> = { model: 'pool' }) => healthReadOf({ format: 1, name: 'X', core: { health }, derived: [{ id: 'w', label: 'W', formula }] } as Definition, token);
  it('is its hit points, by the names its own health has', () => {
    expect([reading('@hp'), reading('@hp_max + 1'), reading('@health', { model: 'typed' }), reading('@wounds', { model: 'wounds' }), reading('@stun', { model: 'tracks', tracks: [{ id: 'stun' }] })]).toEqual(Array(5).fill('3/10'));
  });
  it('nothing where no formula reads them', () => {
    expect([reading('@hpx'), reading('1 + 1'), reading('@hp', { model: 'typed' })]).toEqual(['', '', '']);
  });
});
