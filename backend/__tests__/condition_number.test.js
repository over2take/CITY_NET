/**
 * Conditions with a number (8d1a; approved mockup docs/mockups/condition-number.html, every recommended answer, 2026-11-27): a
 * condition's NUMBER, checked and carried whole. Exhaustion 1 to 6 adding up and DEAD at 6, Frightened keeping the higher and
 * lowered at the end of each turn; ENDS WHEN ITS NUMBER REACHES 0 goes with a number, and only with one.
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require_ = createRequire(import.meta.url);
const { conditionsOf, numberOf, LIMITS, ENDS } = require_('../systemBuilder/conditions');
const { checkDefinition } = require_('../systemBuilder/definition');
const citysys = require_('../systemBuilder/citysys');

const SYSTEM = (conditions) => ({
  format: 1, name: 'Numbers',
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
  conditions,
});
const EXHAUSTION = {
  name: 'Exhaustion', short: 'EXH', ends: 'number',
  number: { start: 1, most: 6, again: 'adds', at_most: { condition: 'dead' }, rest: { at: ['long_rest'], by: 1 },
    steps: ['Disadvantage on ability checks.', 'Speed halved.', 'Disadvantage on attacks and saves.', 'Hit point maximum halved.', 'Speed 0.', 'Death.'] },
  modifiers: [{ target: 'all_rolls', amount: -2 }],
};
const DEAD = { name: 'Dead' };
const problems = (conditions) => checkDefinition(SYSTEM(conditions)).problems.map((p) => `${p.where}: ${p.message}`);

describe('a condition\'s number, checked', () => {
  it('Exhaustion and Frightened as the presets make them: no problems', () => {
    expect(problems({ exhaustion: EXHAUSTION, dead: DEAD, frightened: { ends: 'number', number: { most: 4, again: 'higher', turn: { by: 1 } } } })).toEqual([]);
    // At the most words, in place of a condition; the least a number may say.
    expect(problems({ doom: { name: 'Doom', ends: 'number', number: { most: 3, at_most: { words: 'The doom falls.' } } } })).toEqual([]);
  });

  it('ENDS WHEN ITS NUMBER REACHES 0 and a number go together (answer 2 A)', () => {
    expect(ENDS).toContain('number');
    expect(problems({ doom: { name: 'Doom', ends: 'number' } })).toEqual(['condition doom, number: Ending when its number reaches 0 needs a number']);
    expect(problems({ doom: { name: 'Doom', ends: 'removed', number: { most: 3 } } })).toEqual(['condition doom, number: A condition with a number ends when its number reaches 0 (ends: number)']);
    expect(problems({ doom: { name: 'Doom', number: { most: 3 } } })).toEqual(['condition doom, number: A condition with a number ends when its number reaches 0 (ends: number)']);
  });

  it('THE MOST and PUT ON AT: whole numbers, the first no more than the most', () => {
    const at = (number) => problems({ doom: { name: 'Doom', ends: 'number', number } });
    expect(at({})).toEqual([`condition doom, number, most: The most: a whole number from 1 to ${LIMITS.numberMost}`]);
    expect(at({ most: 0 })).toHaveLength(1);
    expect(at({ most: LIMITS.numberMost + 1 })).toHaveLength(1);
    expect(at({ most: 2.5 })).toHaveLength(1);
    expect(at({ most: LIMITS.numberMost })).toEqual([]);
    expect(at({ most: 3, start: 4 })).toEqual(['condition doom, number, start: Put on at: a whole number from 1 to the most']);
    expect(at({ most: 3, start: 0 })).toHaveLength(1);
    expect(at({ most: 3, start: 3 })).toEqual([]);
    expect(at({ most: 3, again: 'replaces' })).toEqual(['condition doom, number, again: Getting it again adds its number or keeps the higher']);
    expect(at('three')).toEqual(['condition doom, number: Must say how its number works']);
    expect(at({ most: 3, top: 9 })).toEqual(['condition doom, number, top: Not part of a number']);
  });

  it('AT THE MOST: another of the system\'s conditions (never itself, never one turned off) or words', () => {
    const at = (at_most, more = {}) => problems({ doom: { name: 'Doom', ends: 'number', number: { most: 3, at_most } }, ...more });
    expect(at({ condition: 'unconscious' })).toEqual([]);
    expect(at({ condition: 'unconscious' }, { unconscious: { on: false } })).toEqual(['condition doom, number, at_most: Not one of this system\'s conditions']);
    expect(at({ condition: 'nowhere' })).toEqual(['condition doom, number, at_most: Not one of this system\'s conditions']);
    expect(at({ condition: 'doom' })).toEqual(['condition doom, number, at_most: Another condition, not itself']);
    const shape = `condition doom, number, at_most: At the most: another condition put on, or words of up to ${LIMITS.description} characters`;
    expect(at({ words: '  ' })).toEqual([shape]);
    expect(at({ words: 'x'.repeat(LIMITS.description + 1) })).toEqual([shape]);
    expect(at({ condition: 'unconscious', words: 'Both.' })).toEqual([shape]);
    expect(at('dead')).toEqual([shape]);
  });

  it('LOWERED BY: rests the system has and the end of the bearer\'s turn, each by 1 to the most', () => {
    const at = (more) => problems({ doom: { name: 'Doom', ends: 'number', number: { most: 3, ...more } } });
    expect(at({ rest: { at: ['short_rest', 'long_rest'], by: 3 }, turn: { by: 1 } })).toEqual([]);
    expect(at({ rest: { at: [], by: 1 } })).toEqual(['condition doom, number, rest: Name the rests that lower it']);
    expect(at({ rest: { at: ['nap'], by: 1 } })).toEqual(['condition doom, number, rest 1: Not one of this system\'s rests']);
    expect(at({ rest: { at: ['long_rest'], by: 4 } })).toEqual(['condition doom, number, rest, by: Lowered by: a whole number from 1 to the most']);
    expect(at({ rest: { at: ['long_rest'], by: 1, every: true } })).toEqual(['condition doom, number, rest, every: Not part of a rest that lowers it']);
    const turn = 'condition doom, number, turn: Lowered at the end of the bearer\'s turn by a whole number from 1 to the most';
    expect(at({ turn: { by: 0 } })).toEqual([turn]);
    expect(at({ turn: { by: 1, when: 'start' } })).toEqual([turn]);
    expect(at({ turn: 1 })).toEqual([turn]);
  });

  it('AT EACH NUMBER: words, no more of them than the most', () => {
    const at = (steps) => problems({ doom: { name: 'Doom', ends: 'number', number: { most: 2, steps } } });
    expect(at(['One.', 'Two.'])).toEqual([]);
    expect(at(['One.', 'Two.', 'Three.'])).toEqual(['condition doom, number, steps: No more words than the most']);
    expect(at(['One.', 7])).toEqual(['condition doom, number, step 2: Words of up to 300 characters']);
    expect(at('One.')).toEqual(['condition doom, number, steps: Words at each number, a list']);
  });

  it('a standard condition may have one too', () => {
    expect(problems({ exhausted: { ends: 'number', number: { most: 6, rest: { at: ['long_rest'], by: 1 } } } })).toEqual([]);
  });
});

describe('a condition\'s number, read whole', () => {
  it('as written, the rest of it unsaid filled in: put on at 1, getting it again adds, no words', () => {
    const [exhaustion] = conditionsOf({ conditions: { exhaustion: EXHAUSTION, dead: DEAD } }).filter((c) => c.id === 'exhaustion');
    expect(exhaustion.ends).toBe('number');
    expect(exhaustion.number).toEqual({ start: 1, most: 6, again: 'adds', at_most: { condition: 'dead' }, rest: { at: ['long_rest'], by: 1 }, steps: EXHAUSTION.number.steps });
    expect(numberOf({ most: 4 })).toEqual({ start: 1, most: 4, again: 'adds', steps: [] });
    expect(numberOf({ most: 4, again: 'higher', turn: { by: 2 }, at_most: { words: ' Flee. ' } })).toEqual({ start: 1, most: 4, again: 'higher', turn: { by: 2 }, at_most: { words: 'Flee.' }, steps: [] });
  });

  it('what isn\'t sound left out, never past the most', () => {
    expect(numberOf({})).toBeNull();
    // Getting it again said wrong: adds, as unsaid.
    expect(numberOf({ most: 3, again: 'replaces' }).again).toBe('adds');
    expect(numberOf(null)).toBeNull();
    expect(numberOf({ most: 2, start: 5, rest: { at: ['long_rest'], by: 9 }, turn: { by: 0 }, steps: ['a', 'b', 'c'], at_most: { words: ' ' } }))
      .toEqual({ start: 1, most: 2, again: 'adds', steps: ['a', 'b'] });
    // Only a condition that ends when its number reaches 0 has one.
    const [doom] = conditionsOf({ conditions: { doom: { name: 'Doom', ends: 'removed', number: { most: 3 } } } }).filter((c) => c.id === 'doom');
    expect(doom.number).toBeUndefined();
    const [frail] = conditionsOf({ conditions: { frail: { name: 'Frail', ends: 'number' } } }).filter((c) => c.id === 'frail');
    expect(frail.number).toBeUndefined();
  });
});

describe('a condition\'s number in the system file', () => {
  it('carried out and back unchanged', () => {
    const definition = SYSTEM({ exhaustion: EXHAUSTION, dead: DEAD });
    expect(checkDefinition(definition).problems).toEqual([]);
    const file = citysys.buildFile({ definition, version: 1, origin: 'sys_numbersnumbersnum' });
    const read = citysys.readFile(JSON.stringify(file));
    expect(read.problems).toEqual([]);
    expect(read.file.definition.conditions.exhaustion).toEqual(EXHAUSTION);
  });
});
