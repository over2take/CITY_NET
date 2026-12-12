import { describe, it, expect } from 'vitest';
import type { Definition } from '../systemsApi';
import {
  hasSpells, newLearns, wayOf, withWay, withCount, withClass, withLeast, withMost, mostText, changeWayOf, withChange, withAlways, learnsWords,
} from '../learnsSpells';

/**
 * LEARNS SPELLS as the builder sets it (9d4c; approved mockups magic-pools 12A and learning-spells, all A): what each box
 * writes, as backend learns.js reads it, and the words under the panel.
 */

const GAME = {
  format: 1, name: 'Learned',
  choices: [
    { id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage' }, { id: 'priest', label: 'Priest' }] },
    { id: 'domains', one: 'Domain', many: 'Domains', spell_lists: true, options: [{ id: 'storm', label: 'Storm Domain' }] },
  ],
  items: { types: [{ id: 'gear', label: 'GEAR' }, { id: 'spells', label: 'SPELLS', cast: 'pools' }] },
} as unknown as Definition;

describe('LEARNS SPELLS in the builder', () => {
  it('a game has spells to learn only with a type CAST FROM THE CASTING POOLS', () => {
    expect(hasSpells(GAME)).toBe(true);
    expect(hasSpells({ ...GAME, items: { types: [{ id: 'gear', label: 'GEAR' }] } } as unknown as Definition)).toBe(false);
    expect(hasSpells({ format: 1, name: 'Bare' } as unknown as Definition)).toBe(false);
  });

  it('a new one teaches 2, 1st up to half the class\'s level', () => {
    expect(newLearns('@mage_level')).toEqual({ count: 2, least: 1, most: 'ceil(@mage_level / 2)' });
  });

  it('THE WHOLE LIST has no count and nothing to change; back to PICK A NUMBER, 2 again', () => {
    const all = withWay({ count: 3, change: 'none', least: 1, always: true }, 'all');
    expect(all).toEqual({ least: 1, always: true, all: true });
    expect(wayOf(all)).toBe('all');
    expect(withWay(all, 'pick')).toEqual({ least: 1, always: true, count: 2 });
    expect(wayOf({ count: 2 })).toBe('pick');
    expect(withWay({ count: 4, change: 2 }, 'pick')).toEqual({ count: 4, change: 2 });
  });

  it('how many is held to 1 to 20, whole; something not a number changes nothing', () => {
    expect(withCount({ count: 2 }, 5).count).toBe(5);
    expect(withCount({ count: 2 }, 0).count).toBe(1);
    expect(withCount({ count: 2 }, 99).count).toBe(20);
    expect(withCount({ count: 2 }, 3.7).count).toBe(3);
    expect(withCount({ count: 2 }, NaN).count).toBe(2);
  });

  it('classes ticked once each; the last unticked takes the key away', () => {
    const one = withClass({ count: 1 }, 'mage', true);
    expect(one.classes).toEqual(['mage']);
    expect(withClass(one, 'mage', true).classes).toEqual(['mage']);
    const two = withClass(one, 'storm', true);
    expect(two.classes).toEqual(['mage', 'storm']);
    expect(withClass(two, 'mage', false).classes).toEqual(['storm']);
    expect('classes' in withClass(one, 'mage', false)).toBe(false);
  });

  it('the lowest level: 0 to 20, blank for none said', () => {
    expect(withLeast({ count: 1 }, '3').least).toBe(3);
    expect(withLeast({ count: 1 }, '0').least).toBe(0);
    expect(withLeast({ count: 1 }, '25').least).toBe(20);
    expect(withLeast({ count: 1 }, '-2').least).toBe(0);
    expect('least' in withLeast({ count: 1, least: 2 }, ' ')).toBe(false);
    expect(withLeast({ count: 1, least: 2 }, 'x')).toEqual({ count: 1, least: 2 });
  });

  it('the highest level: a number kept as one (to 20), a formula as typed, blank for any', () => {
    expect(withMost({ count: 1 }, '3').most).toBe(3);
    expect(withMost({ count: 1 }, '40').most).toBe(20);
    expect(withMost({ count: 1 }, 'ceil(@mage_level / 2)').most).toBe('ceil(@mage_level / 2)');
    expect(withMost({ count: 1 }, '3 + 1').most).toBe('3 + 1');
    expect('most' in withMost({ count: 1, most: 3 }, '  ')).toBe(false);
    expect(mostText({ count: 1, most: 3 })).toBe('3');
    expect(mostText({ count: 1 })).toBe('');
  });

  it('CHANGE AT LEVEL UP: ANY writes nothing, UP TO a number 1 to 20, NONE', () => {
    expect(changeWayOf({ count: 1 })).toBe('any');
    expect(changeWayOf({ count: 1, change: 'any' })).toBe('any');
    expect(changeWayOf({ count: 1, change: 2 })).toBe('upto');
    expect(changeWayOf({ count: 1, change: 'none' })).toBe('none');
    expect('change' in withChange({ count: 1, change: 'none' }, 'any')).toBe(false);
    expect(withChange({ count: 1 }, 'none').change).toBe('none');
    expect(withChange({ count: 1 }, 'upto', 3).change).toBe(3);
    expect(withChange({ count: 1 }, 'upto', 0).change).toBe(1);
    expect(withChange({ count: 1 }, 'upto', 50).change).toBe(20);
    expect(withChange({ count: 1 }, 'upto').change).toBe(1);
  });

  it('ALWAYS PREPARED on is true; off takes the key away', () => {
    expect(withAlways({ count: 1 }, true).always).toBe(true);
    expect('always' in withAlways({ count: 1, always: true }, false)).toBe(false);
  });

  it('says it in words: how many, whose lists, which levels, a level up, ALWAYS PREPARED', () => {
    expect(learnsWords(GAME, newLearns('@mage_level'), "its own class's list (MAGE)"))
      .toBe("Teaches 2 spells from its own class's list (MAGE), 1st up to ceil(@mage_level / 2); at a level up, any may change.");
    expect(learnsWords(GAME, { count: 1, classes: ['mage', 'storm'], least: 0, most: 0, change: 'none' }, 'every list'))
      .toBe('Teaches 1 spell from the MAGE, STORM DOMAIN lists, cantrips only; kept as learned at a level up.');
    expect(learnsWords(GAME, { count: 3, least: 2, most: 3, change: 2 }, 'every list'))
      .toBe('Teaches 3 spells from every list, 2nd up to 3rd; at a level up, up to 2 may change.');
    expect(learnsWords(GAME, { all: true, classes: ['priest'], most: 'ceil(@priest_level / 2)', always: true }, 'every list'))
      .toBe('Gives the whole of the PRIEST list, cantrips up to ceil(@priest_level / 2), nothing to pick. ALWAYS PREPARED: ready without preparing, not counted.');
    expect(learnsWords(GAME, { count: 2, least: 1, classes: ['gone'] }, 'every list')).toBe('Teaches 2 spells from the GONE list, 1st and up; at a level up, any may change.');
    expect(learnsWords(GAME, { count: 2, least: 11, most: 13 }, 'every list')).toBe('Teaches 2 spells from every list, 11th up to 13th; at a level up, any may change.');
  });
});
