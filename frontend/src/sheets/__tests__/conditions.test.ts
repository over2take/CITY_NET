import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import {
  STANDARD, LIMITS, conditionList, conditionsOf, conditionCount, withCondition, withNewCondition, withoutCondition,
  modifierTargets, shortFrom, onAllRolls, allRollsWords, amountFrom, withModifier, withEachTurn, eachTurnWords, rollNamed, NEW_EACH_TURN, WHENS, DOES, type EachTurn,
  withNumber, NEW_NUMBER,
} from '../conditions';
import type { Definition } from '../systemsApi';

/**
 * The CONDITIONS page as logic (4e1b). Approved mockup builder-conditions (2026-10-09): the standard
 * set edited or turned off, a system's own added and deleted, only changes stored. Every step is held
 * to the server's own module (backend/systemBuilder/conditions.js) and its checks.
 */

const require_ = createRequire(import.meta.url);
const server = require_('../../../../backend/systemBuilder/conditions.js');
const { checkDefinition } = require_('../../../../backend/systemBuilder/definition.js');

const H: Definition = {
  format: 1, name: 'Hearth',
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'str', label: 'Strength' }] }],
  derived: [{ id: 'save', label: 'Physical save', formula: '16 - @str' }, { id: 'move', formula: '10' }],
};
const problems = (def: Definition) => checkDefinition(def).problems;
const stored = (def: Definition) => def.conditions as Record<string, Record<string, unknown>> | undefined;

describe('the conditions that change every roll (6b3b)', () => {
  const tableRolls = require_('../../../../backend/systemBuilder/tableRolls.js');
  const D: Definition = { ...H, conditions: {
    poisoned: { modifiers: [{ target: 'all_rolls', amount: -1 }, { target: 'str', amount: -2 }] },
    blinded: { on: false, modifiers: [{ target: 'all_rolls', amount: -4 }] },
    hurt: { name: 'Hurt', short: 'HURT', modifiers: [{ target: 'all_rolls', amount: -1 }, { target: 'all_rolls', amount: -1 }] },
    lucky: { name: 'Lucky', modifiers: [{ target: 'all_rolls', amount: 2 }, { target: 'all_rolls', amount: -2 }] },
    weak: { name: 'Weak', modifiers: [{ target: 'save', amount: -1 }] },
    // A 0 changes nothing, so it is no switch (the checks refuse one anyway).
    still: { name: 'Still', modifiers: [{ target: 'all_rolls', amount: 0 }] },
  } };

  it('those the game offers with a modifier on all rolls, each with what they come to', () => {
    expect(onAllRolls(D)).toEqual([{ id: 'poisoned', short: 'POISON', amount: -1 }, { id: 'hurt', short: 'HURT', amount: -2 }, { id: 'lucky', short: 'LUCKY', amount: 0 }]);
    expect(onAllRolls(H)).toEqual([]);
  });

  it('one with a number (8d3c): its formulas, where it starts and its most; its words at a number, as the server works it out', () => {
    const N: Definition = { ...H, conditions: {
      exhausted: { name: 'Exhausted', short: 'EXH', ends: 'number', number: { start: 2, most: 6 }, modifiers: [{ target: 'all_rolls', amount: '-2 * @value' }, { target: 'all_rolls', amount: 1 }] },
      frightened: { name: 'Frightened', short: 'FRI', ends: 'number', number: { most: 4 }, modifiers: [{ target: 'all_rolls', amount: '-@value' }] },
      // Formula text on one without a number reads nothing, as the server's checks refuse it.
      odd: { name: 'Odd', short: 'ODD', modifiers: [{ target: 'all_rolls', amount: '-@value' }] },
    } };
    // In the system's order, the standard ones first.
    expect(onAllRolls(N)).toEqual([
      { id: 'frightened', short: 'FRI', amount: 0, formulas: ['-@value'], number: { start: 1, most: 4 } },
      { id: 'exhausted', short: 'EXH', amount: 1, formulas: ['-2 * @value'], number: { start: 2, most: 6 } },
    ]);
    const [fri, exh] = onAllRolls(N);
    expect(allRollsWords(exh)).toBe('EXH 2 · ALL ROLLS +1 −2 × 2');
    expect(allRollsWords(exh, 5)).toBe('EXH 5 · ALL ROLLS +1 −2 × 5');
    expect(allRollsWords(fri, 3)).toBe('FRI 3 · ALL ROLLS −3');
    expect(allRollsWords({ id: 'hurt', short: 'HURT', amount: -2 })).toBe('HURT · ALL ROLLS −2');
    expect(allRollsWords({ id: 'lucky', short: 'LUCKY', amount: 0 })).toBe('LUCKY · ALL ROLLS +0');
    // What the server adds at that number.
    const terms = tableRolls.termsOf([{ ...server.conditionsOf(N).find((c: { id: string }) => c.id === 'exhausted'), value: 5 }]) as { amount: number }[];
    expect(terms.map((t) => t.amount)).toEqual([-10, 1]);
  });

  it('adds up to what the server adds for each, the table\'s own engine', () => {
    for (const c of server.conditionsOf(D)) {
      const terms = tableRolls.termsOf([c]) as { amount: number }[];
      const ours = onAllRolls(D).find((x) => x.id === c.id);
      expect([!!ours, ours?.amount ?? 0]).toEqual([terms.length > 0, terms.reduce((n, t) => n + t.amount, 0)]);
    }
  });
});

describe('the standard set and what the game offers', () => {
  it('is the server\'s, condition for condition', () => {
    expect(STANDARD).toEqual(server.STANDARD);
    expect(LIMITS).toEqual(server.LIMITS);
  });

  it('gives what the server gives, on every kind of definition', () => {
    const cases: Definition[] = [
      H,
      { ...H, conditions: { blinded: { on: false }, poisoned: { name: 'Toxed', ends: 'rounds', rounds: 3, modifiers: [{ target: 'str', amount: -1 }] } } },
      { ...H, conditions: { glitch: { name: 'Glitching', icon: `/uploads/condition_icons/${'a'.repeat(64)}.png` }, frozen: { name: 'frozen solid', icon: 'snow' } } },
      { ...H, conditions: { nameless: { icon: 'bolt' }, prone: { name: '  ', short: 'down' }, stunned: { rounds: 2 } } },
      // A way and APPLIED (8a5e1): ADD said by nothing, a formula amount kept, a way it doesn't know left out.
      { ...H, conditions: { slowed: { name: 'Slowed', applied: true, modifiers: [{ target: 'str', way: 'times', amount: 0.5 }, { target: 'str', way: 'add', amount: '@str' }, { target: 'str', way: 'halve', amount: 1 }] }, prone: { applied: false } } },
      // EACH TURN and AT THE END OF ITS NEXT TURN (8a9a/b): each whole, broken ones left out, as the server reads them.
      { ...H, conditions: { stunned: { ends: 'next_turn' }, burning: { name: 'Burning', each_turn: [
        { when: 'turn_start', does: 'damage', roll: ' 1d4 ' }, { when: 'turn_end', does: 'roll_to_end', roll: '@str', ends_on: 12, rolled_by: 'player' },
        { when: 'round_end', does: 'heal', roll: '2', changes_hp: false }, { when: 'dawn', does: 'damage', roll: '1' } ] },
        prone: { each_turn: [{ when: 'turn_end', does: 'roll_to_end', roll: '1' }, { when: 'round_start', does: 'just_roll', roll: '' }] } } },
    ];
    for (const def of cases) expect(conditionsOf(def)).toEqual(server.conditionsOf(def));
  });

  it('lists every standard one with its switch, then the system\'s own, a nameless one by its id', () => {
    const list = conditionList({ ...H, conditions: { blinded: { on: false }, hex: { name: 'Hexed' }, blank: { icon: 'bolt' } } });
    expect(list.map((c) => [c.id, c.on, c.standard])).toEqual([
      ...STANDARD.map((s) => [s.id, s.id !== 'blinded', true]),
      ['hex', true, false], ['blank', true, false],
    ]);
    expect(list.find((c) => c.id === 'blank')!.name).toBe('');
  });

  it('labels a chip from the first word of a name', () => {
    expect(shortFrom('  frozen solid ')).toBe('FROZEN');
    expect(shortFrom('Overclocked')).toBe('OVERCLOC');
  });
});

describe('changing a standard condition stores only what differs', () => {
  it('turns one off and back on, leaving nothing when back as it was', () => {
    const off = withCondition(H, 'prone', { on: false });
    expect(stored(off)).toEqual({ prone: { on: false } });
    expect(problems(off)).toEqual([]);
    expect(withCondition(off, 'prone', { on: true })).toEqual(H);
  });

  it('keeps a rename, and forgets it when blank or put back', () => {
    const renamed = withCondition(H, 'prone', { name: 'Knocked down' });
    expect(stored(renamed)).toEqual({ prone: { name: 'Knocked down' } });
    expect(withCondition(renamed, 'prone', { name: '' })).toEqual(H);
    expect(withCondition(renamed, 'prone', { name: 'Prone' })).toEqual(H);
    expect(withCondition(H, 'prone', { short: 'prone' })).toEqual(H);
    expect(withCondition(H, 'prone', { icon: 'down', description: 'On the ground.' })).toEqual(H);
  });

  it('keeps a description emptied on purpose, since it differs from the standard', () => {
    expect(stored(withCondition(H, 'prone', { description: '' }))).toEqual({ prone: { description: '' } });
  });

  it('ends after rounds starting at 1, and drops the rounds again when it ends when removed', () => {
    const rounds = withCondition(H, 'stunned', { ends: 'rounds' });
    expect(stored(rounds)).toEqual({ stunned: { ends: 'rounds', rounds: 1 } });
    expect(stored(withCondition(rounds, 'stunned', { rounds: 3 }))).toEqual({ stunned: { ends: 'rounds', rounds: 3 } });
    expect(withCondition(rounds, 'stunned', { ends: 'removed' })).toEqual(H);
  });

  it('keeps modifiers, and nothing once the last is removed', () => {
    const mods = withCondition(H, 'poisoned', { modifiers: [{ target: 'all_rolls', amount: -1 }, { target: 'save', amount: -2 }] });
    expect(problems(mods)).toEqual([]);
    expect(withCondition(mods, 'poisoned', { modifiers: [] })).toEqual(H);
  });
});

describe('a system\'s own conditions', () => {
  it('adds one named to be renamed, picked by an id of its own, and counts it', () => {
    const made = withNewCondition(H)!;
    expect(made.id).toBe('new_condition');
    expect(stored(made.definition)).toEqual({ new_condition: { name: 'New condition' } });
    expect(problems(made.definition)).toEqual([]);
    expect(conditionCount(made.definition)).toBe(STANDARD.length + 1);
    expect(withNewCondition(made.definition)!.id).toBe('new_condition_2');
  });

  it('keeps a name as typed, even blank, so the problem shows rather than the condition vanishing', () => {
    const made = withNewCondition(H)!;
    const blank = withCondition(made.definition, made.id, { name: '' });
    expect(stored(blank)).toEqual({ new_condition: { name: '' } });
    expect(problems(blank)).toEqual([{ where: 'condition new_condition, name', message: 'Cannot be blank' }]);
  });

  it('stores nothing for an empty description or chip label, and never a switch', () => {
    const made = withNewCondition(H)!;
    expect(stored(withCondition(made.definition, made.id, { description: '', short: ' ', on: false }))).toEqual({ new_condition: { name: 'New condition' } });
  });

  it('deletes one of its own, and only turns a standard one off', () => {
    const made = withNewCondition(H)!;
    expect(withoutCondition(made.definition, made.id)).toEqual(H);
    expect(withoutCondition(H, 'prone')).toBe(H);
  });

  it('stops at sixty in all, the standard ones included', () => {
    let def = H;
    for (let n = STANDARD.length; n < LIMITS.conditions; n += 1) def = withNewCondition(def)!.definition;
    expect(conditionCount(def)).toBe(LIMITS.conditions);
    expect(problems(def)).toEqual([]);
    expect(withNewCondition(def)).toBeNull();
  });
});

describe('what a modifier may name', () => {
  it('is all rolls, then the stats and formulas by the names players see', () => {
    expect(modifierTargets(H)).toEqual([
      { id: 'all_rolls', label: 'ALL ROLLS' },
      { id: 'str', label: 'Strength' },
      { id: 'save', label: 'Physical save' },
      { id: 'move', label: 'MOVE' },
    ]);
    expect(modifierTargets({ format: 1, name: 'Bare' })).toEqual([{ id: 'all_rolls', label: 'ALL ROLLS' }]);
  });
});

describe('a modifier as the builder writes it (8a5e2)', () => {
  it('an amount typed: a number where it reads as one, else formula text', () => {
    expect([amountFrom('0.5'), amountFrom(' -10 '), amountFrom('3'), amountFrom('@might'), amountFrom('1.'), amountFrom('-'), amountFrom('')]).toEqual([0.5, -10, 3, '@might', '1.', '-', '']);
  });

  it('ADD says no way; ALL ROLLS only adds a whole number, -1 for anything else', () => {
    expect(withModifier({ target: 'str', amount: 2, way: 'times' }, { way: 'add' })).toEqual({ target: 'str', amount: 2 });
    expect(withModifier({ target: 'str', amount: 2 }, { way: 'set' })).toEqual({ target: 'str', amount: 2, way: 'set' });
    expect(withModifier({ target: 'str', amount: '@str', way: 'most' }, { target: 'all_rolls' })).toEqual({ target: 'all_rolls', amount: -1 });
    expect(withModifier({ target: 'str', amount: 0.5 }, { target: 'all_rolls' })).toEqual({ target: 'all_rolls', amount: -1 });
    expect(withModifier({ target: 'str', amount: 0 }, { target: 'all_rolls' })).toEqual({ target: 'all_rolls', amount: -1 });
    expect(withModifier({ target: 'str', amount: 3 }, { target: 'all_rolls' })).toEqual({ target: 'all_rolls', amount: 3 });
  });

  it('APPLIED stored only when true', () => {
    const on = withCondition(H, 'prone', { applied: true });
    expect((on.conditions as Record<string, object>).prone).toEqual({ applied: true });
    expect(withCondition(on, 'prone', { applied: false })).toEqual(H);
  });
});

describe('A NUMBER as the page changes it (8d2a)', () => {
  it('ending WHEN ITS NUMBER REACHES 0 gives it a number, THE MOST 6; kept through another edit; another ending takes it off', () => {
    const on = withCondition(H, 'exhausted', { ends: 'number' });
    expect(stored(on)).toEqual({ exhausted: { ends: 'number', number: { most: 6 } } });
    expect(conditionList(on).find((c) => c.id === 'exhausted')).toMatchObject({ ends: 'number', number: { most: 6 } });
    expect(problems(on)).toEqual([]);
    expect(server.conditionsOf(on).find((c: { id: string }) => c.id === 'exhausted').number).toMatchObject({ start: 1, most: 6, again: 'adds' });
    const renamed = withCondition(on, 'exhausted', { name: 'Exhaustion', number: { most: 4, start: 2 } });
    expect(stored(renamed)!.exhausted).toEqual({ name: 'Exhaustion', ends: 'number', number: { most: 4, start: 2 } });
    expect(stored(withCondition(renamed, 'exhausted', { ends: 'rounds' }))!.exhausted).toEqual({ name: 'Exhaustion', ends: 'rounds', rounds: 1 });
    expect(stored(withCondition(renamed, 'exhausted', { ends: 'removed' }))!.exhausted).toEqual({ name: 'Exhaustion' });
    // A number without its ending (an old file): not kept.
    expect(stored(withCondition({ ...H, conditions: { exhausted: { number: { most: 3 } } } } as Definition, 'exhausted', { name: 'X' }))!.exhausted).toEqual({ name: 'X' });
    expect(NEW_NUMBER).toEqual({ most: 6 });
  });

  it('kept storing only what differs; whole numbers 1 to 99; nothing cut to THE MOST as it is typed', () => {
    const n = { most: 6 };
    expect(withNumber(n, { start: 1, again: 'adds' })).toEqual({ most: 6 });
    expect(withNumber(n, { start: 3, again: 'higher' })).toEqual({ most: 6, start: 3, again: 'higher' });
    expect(withNumber(n, { most: 0 })).toEqual({ most: 1 });
    expect(withNumber(n, { most: 500 })).toEqual({ most: 99 });
    expect(withNumber(n, { most: 2.5 })).toEqual({ most: 6 });
    expect(withNumber(n, { start: 0 })).toEqual({ most: 6 });
    expect(withNumber(n, { start: 2.5 })).toEqual({ most: 6 });
    // THE MOST typed as 12, passing through 1: PUT ON AT, a BY and the words stay.
    const full = { most: 6, start: 4, rest: { at: ['long_rest'], by: 3 }, steps: ['a', 'b', 'c', 'd', 'e'] };
    expect(withNumber(full, { most: 1 })).toEqual({ ...full, most: 1 });
    expect(withNumber(n, { start: 300 })).toEqual({ most: 6, start: 99 });
    expect(withNumber(n, { at_most: { condition: 'dead' } })).toEqual({ most: 6, at_most: { condition: 'dead' } });
    expect(withNumber({ most: 6, at_most: { words: 'x' } }, { at_most: undefined })).toStrictEqual({ most: 6 });
    expect(withNumber(n, { rest: { at: ['long_rest'], by: 0 }, turn: { by: 2.5 } })).toEqual({ most: 6, rest: { at: ['long_rest'], by: 1 }, turn: { by: 1 } });
    expect(withNumber({ most: 6, rest: { at: [], by: 1 }, turn: { by: 1 } }, { rest: undefined, turn: undefined })).toEqual({ most: 6 });
    // The words at each number: the empty ones at the end let go, an empty one between kept in its place.
    expect(withNumber(n, { steps: ['a', '', 'c', '', ''] })).toEqual({ most: 6, steps: ['a', '', 'c'] });
    expect(withNumber({ most: 6, steps: ['a'] }, { steps: [''] })).toEqual({ most: 6 });
  });

  it('what the server takes, a whole one: the checks agree', () => {
    const def = withCondition(H, 'exhausted', { ends: 'number', number: withNumber({ most: 6 }, {
      start: 2, again: 'higher', at_most: { condition: 'unconscious' }, rest: { at: ['long_rest'], by: 1 }, turn: { by: 2 }, steps: ['Slow', 'Weak'],
    }) });
    expect(problems(def)).toEqual([]);
    expect(server.conditionsOf(def).find((c: { id: string }) => c.id === 'exhausted').number)
      .toEqual({ start: 2, most: 6, again: 'higher', at_most: { condition: 'unconscious' }, rest: { at: ['long_rest'], by: 1 }, turn: { by: 2 }, steps: ['Slow', 'Weak'] });
  });

  it('ALL ROLLS on a condition with a number takes formula text, as the server does; elsewhere a whole number still', () => {
    const m = { target: 'all_rolls', amount: -1 };
    expect(withModifier(m, { amount: '-2 * @value' }, true)).toEqual({ target: 'all_rolls', amount: '-2 * @value' });
    expect(withModifier(m, { amount: '-2 * @value' })).toEqual({ target: 'all_rolls', amount: -1 });
    expect(withModifier(m, { amount: 0.5 }, true)).toEqual({ target: 'all_rolls', amount: -1 });
    expect(withModifier({ target: 'str', amount: '@value', way: 'most' }, { target: 'all_rolls' }, true)).toEqual({ target: 'all_rolls', amount: '@value' });
    const def = withCondition(withCondition(H, 'exhausted', { ends: 'number' }), 'exhausted', { modifiers: [withModifier(m, { amount: '-2 * @value' }, true)] });
    expect(problems(def)).toEqual([]);
  });
});

describe('a condition the builder doesn\'t draw yet, kept through edits (8a9a)', () => {
  it('AT THE END OF ITS NEXT TURN and EACH TURN stay when another field changes', () => {
    const def = { conditions: { stunned: { ends: 'next_turn', rounds: 2, each_turn: [{ when: 'turn_end', does: 'just_roll', roll: '1d6' }] } } } as never;
    const edited = withCondition(def, 'stunned', { description: 'Seeing stars.' }) as unknown as { conditions: Record<string, Record<string, unknown>> };
    expect(edited.conditions.stunned).toEqual({ ends: 'next_turn', description: 'Seeing stars.', each_turn: [{ when: 'turn_end', does: 'just_roll', roll: '1d6' }] });
    expect(conditionsOf(def).find((c) => c.id === 'stunned')!.ends).toBe('next_turn');
  });
});

describe('EACH TURN as the page changes it (8a9b)', () => {
  it('kept tidy: ENDS ON only for a save (10 to start), CHANGES HP only for damage and healing and only when off, ROLLED BY only the player', () => {
    const start: EachTurn = { when: 'turn_start', does: 'damage', roll: '1d4' };
    expect(withEachTurn(start, { does: 'roll_to_end' })).toEqual({ when: 'turn_start', does: 'roll_to_end', roll: '1d4', ends_on: 10 });
    expect(withEachTurn({ ...start, does: 'roll_to_end', ends_on: 13 }, { roll: '1d20' })).toEqual({ when: 'turn_start', does: 'roll_to_end', roll: '1d20', ends_on: 13 });
    expect(withEachTurn({ ...start, does: 'roll_to_end', ends_on: 13 }, { does: 'heal' })).toEqual({ when: 'turn_start', does: 'heal', roll: '1d4' });
    expect(withEachTurn(start, { changes_hp: false })).toEqual({ ...start, changes_hp: false });
    expect(withEachTurn({ ...start, changes_hp: false }, { changes_hp: true })).toEqual(start);
    expect(withEachTurn({ ...start, changes_hp: false }, { does: 'just_roll' })).toEqual({ ...start, does: 'just_roll' });
    expect(withEachTurn(start, { rolled_by: 'player' })).toEqual({ ...start, rolled_by: 'player' });
    expect(withEachTurn({ ...start, rolled_by: 'player' }, { rolled_by: 'table' })).toEqual(start);
    expect(NEW_EACH_TURN).toEqual(start);
  });

  it('in the GM\'s words, each kind and each when', () => {
    expect(eachTurnWords('Burning', { when: 'turn_start', does: 'damage', roll: '1d4' })).toBe('BURNING: 1d4 DAMAGE at the start of its turn, onto the token');
    expect(eachTurnWords('Acid', { when: 'round_start', does: 'damage', roll: '2d6', changes_hp: false })).toBe('ACID: 2d6 DAMAGE at the start of the round, for the GM to apply');
    expect(eachTurnWords('Regen', { when: 'round_end', does: 'heal', roll: '3' })).toBe('REGEN: 3 HEALED at the end of the round, onto the token');
    expect(eachTurnWords('Poisoned', { when: 'turn_end', does: 'roll_to_end', roll: 'd20', ends_on: 13, rolled_by: 'player' }))
      .toBe('POISONED: a save, d20, at the end of its turn, the player (the GM for an NPC) asked to roll; off on 13 or more');
    expect(eachTurnWords('Doom', { when: 'turn_end', does: 'just_roll', roll: '1d6' })).toBe('DOOM: 1d6 rolled at the end of its turn, to the log');
    expect(eachTurnWords(' ', { when: 'turn_end', does: 'just_roll', roll: ' ' })).toBe('IT: (nothing to roll yet) rolled at the end of its turn, to the log');
  });

  it('a roll said by the system\'s own names, one it doesn\'t have left as typed', () => {
    const named = rollNamed(H);
    expect(named('d20 + @str')).toBe('d20 + Strength');
    expect(named('@save - @nope')).toBe('Physical save - @nope');
    expect(eachTurnWords('Poisoned', { when: 'turn_end', does: 'roll_to_end', roll: 'd20 + @str', ends_on: 13 }, named)).toBe('POISONED: a save, d20 + Strength, at the end of its turn; off on 13 or more');
  });

  it('kept through any other edit, gone when emptied', () => {
    const def = { ...H, conditions: { burning: { name: 'Burning', each_turn: [{ when: 'turn_start', does: 'damage', roll: '1d4' }] } } } as Definition;
    expect(stored(withCondition(def, 'burning', { description: 'Hot.' }))!.burning.each_turn).toEqual([{ when: 'turn_start', does: 'damage', roll: '1d4' }]);
    expect(stored(withCondition(def, 'burning', { each_turn: [] }))!.burning).toEqual({ name: 'Burning' });
  });

  it('the limits are the server\'s', () => {
    expect(WHENS.map(([w]) => w)).toEqual(server.WHENS);
    expect(DOES.map(([d]) => d)).toEqual(server.DOES);
  });
});
