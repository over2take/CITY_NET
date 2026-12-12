import { describe, it, expect } from 'vitest';
import { learnRows, learnLevels, learnShown, learnedLine, notYetWords, owesLearning, type LearnWorked } from '../learning';
import { workedOn } from '../choicesShown';
import type { ItemShown } from '../gearItems';

/**
 * The spell picker as logic (9d4b1; approved mockup learning-spells, all A): what a feature taught, offers and has coming,
 * by level, FIND and the level filter, and its words.
 */

const spell = (id: string, label: string, level: number, more: Partial<ItemShown> = {}): ItemShown => ({ id, label, needs: 'worn', features: [], type: 'spells', values: { level }, ...more });
const ITEMS: ItemShown[] = [
  spell('blink', 'Blink Step', 2, { description: 'Vanish, appear 30 ft.' }),
  spell('spark', 'Spark', 0, { values: { level: 0, damage: '1d10 FIRE' } }),
  spell('bolt', 'Arc Bolt', 1, { description: 'Three darts.', values: { level: 1, damage: '3d4 + 3' } }),
  spell('ward', 'Glass Ward', 1),
  spell('hex', 'Hex', 1),
];
const LEARN: LearnWorked = { feature: 'spellbook', count: 2, learned: ['ward'], left: 1, classes: ['mage'], least: 1, most: 1, offers: ['bolt'], past: ['blink'] };

describe('the rows', () => {
  it('what it taught, offers and has coming, by level then as the game lists them; nothing else', () => {
    expect(learnRows(LEARN, ITEMS)).toEqual([
      { id: 'bolt', label: 'Arc Bolt', level: 1, words: '1ST · Three darts. · 3d4 + 3', state: 'offer' },
      { id: 'ward', label: 'Glass Ward', level: 1, words: '1ST', state: 'learned' },
      { id: 'blink', label: 'Blink Step', level: 2, words: '2ND · Vanish, appear 30 ft.', state: 'later' },
    ]);
    expect(learnRows({ ...LEARN, learned: [], offers: ['spark'], past: [] }, ITEMS)[0].words).toBe('CANTRIP · 1d10 FIRE');
  });

  it('the level filter: the levels of what it taught or offers, none with one', () => {
    expect(learnLevels(learnRows(LEARN, ITEMS))).toEqual([]);
    expect(learnLevels(learnRows({ ...LEARN, offers: ['bolt', 'spark'] }, ITEMS))).toEqual([0, 1]);
  });

  it('FIND across a name and its words, every word; the level filter', () => {
    const rows = learnRows({ ...LEARN, offers: ['bolt', 'spark'] }, ITEMS);
    expect(learnShown(rows, 'darts', null).map((r) => r.id)).toEqual(['bolt']);
    expect(learnShown(rows, 'GLASS 1st', null).map((r) => r.id)).toEqual(['ward']);
    expect(learnShown(rows, 'glass fire', null)).toEqual([]);
    expect(learnShown(rows, '', 0).map((r) => r.id)).toEqual(['spark']);
    expect(learnShown(rows, '  ', null)).toHaveLength(rows.length);
  });
});

describe('the words', () => {
  it('what it taught, by name; one not in the game by its id', () => {
    expect(learnedLine(LEARN, ITEMS)).toBe('LEARNED 1 OF 2 · GLASS WARD');
    expect(learnedLine({ ...LEARN, learned: [] }, ITEMS)).toBe('LEARNED 0 OF 2');
    expect(learnedLine({ ...LEARN, learned: ['gone'] }, ITEMS)).toBe('LEARNED 1 OF 2 · GONE');
  });

  it('a whole list (9d4b3): how many, not which; always prepared said', () => {
    const whole = { ...LEARN, all: true as const, count: 2, learned: ['bolt', 'ward'], left: 0 };
    expect(learnedLine(whole, ITEMS)).toBe('KNOWS THE WHOLE LIST · 2 SPELLS IN THE BOOK');
    expect(learnedLine({ ...whole, learned: ['bolt'], always: true }, ITEMS)).toBe('KNOWS THE WHOLE LIST · 1 SPELL IN THE BOOK · ALWAYS PREPARED');
  });

  it('why one is coming, not yet', () => {
    expect(notYetWords('Spellbook', LEARN)).toBe('NOT YET: SPELLBOOK TEACHES UP TO 1ST');
    expect(notYetWords('Wild', { ...LEARN, most: null })).toBe('NOT YET: WILD TEACHES UP TO ANY');
  });

  it('owed: room left and something on offer', () => {
    expect(owesLearning(LEARN)).toBe(true);
    expect(owesLearning({ ...LEARN, left: 0 })).toBe(false);
    expect(owesLearning({ ...LEARN, offers: [] })).toBe(false);
    expect(owesLearning(undefined)).toBe(false);
  });
});

describe('read from the last save', () => {
  it('each well formed learning; a bad one left out; none, none', () => {
    const data = { _worked: { learns: [
      { feature: 'spellbook', count: 2, learned: ['ward', 3], left: 1, classes: ['mage'], least: 1, most: 1, offers: ['bolt'], past: ['blink'] },
      { feature: 'wild', count: 1, left: -1, least: 'x', most: null },
      { count: 2 }, { feature: 'zero', count: 0 }, 'junk',
    ] } };
    expect(workedOn(data).learns).toEqual([
      { feature: 'spellbook', count: 2, learned: ['ward'], left: 1, classes: ['mage'], least: 1, most: 1, offers: ['bolt'], past: ['blink'] },
      { feature: 'wild', count: 1, learned: [], left: 0, classes: [], least: 0, most: null, offers: [], past: [] },
    ]);
    // THE WHOLE LIST (9d4b3), none of it yet; a count of none without it is no learning.
    expect(workedOn({ _worked: { learns: [{ feature: 'all', count: 0, all: true, always: true }, { feature: 'none', count: 0, all: 'yes' }, { feature: 'plain', count: 1, all: 'yes', always: 'yes' }] } }).learns.map((l) => [l.feature, l.all, l.always]))
      .toEqual([['all', true, true], ['plain', undefined, undefined]]);
    // A cantrips feature: its highest level 0, kept as 0.
    expect(workedOn({ _worked: { learns: [{ feature: 'cantrips', count: 3, most: 0 }] } }).learns[0].most).toBe(0);
    expect(workedOn({}).learns).toEqual([]);
    // At LEVEL UP (9d4b2b): CHANGE AT LEVEL UP, the class, new with the level; a change that isn\'t one, left out (any).
    const at = workedOn({ _worked: { levelLearns: [{ feature: 'book', count: 2, change: 1, option: 'mage', fresh: true }, { feature: 'cant', count: 1, change: 'none' }, { feature: 'odd', count: 1, change: 0, option: 3, fresh: 'yes' }] } }).levelLearns;
    expect(at.map((l) => [l.feature, l.change, l.option, l.fresh])).toEqual([['book', 1, 'mage', true], ['cant', 'none', undefined, undefined], ['odd', undefined, undefined, undefined]]);
    expect(workedOn({ _worked: { learns: 'no' } }).learns).toEqual([]);
  });
});
