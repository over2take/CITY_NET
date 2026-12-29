import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { higherOn, targetsSaid, withEvery, withTargets, withTemp, higherHeads } from '../castHigher';
import { itemTypes, withItemType } from '../itemTypes';
import { itemList } from '../items';
import { exampleItemsFile, itemsListFile } from '../itemsImport';
import { exampleFile, listFile } from '../choicesImport';
import { choiceLists, withOption } from '../choices';
import { swappedIn, canToggle, mayGiveUp } from '../levelUpSpells';
import { waysToPay } from '../casting';
import type { LearnWorked } from '../learning';
import type { Definition } from '../systemsApi';

/** TEMPORARY HEALTH, EVERY n LEVELS, TARGETS and MAY SWAP (2026-12-29; approved mockup docs/mockups/spells-attacks-rerolls.html, parts 2, 3 and 5), and their files there and back. */
const req = createRequire(import.meta.url);
const { readItemsFile } = req('../../../../backend/systemBuilder/itemsImport.js');
const { readChoicesFile } = req('../../../../backend/systemBuilder/choicesImport.js');

const GAME = {
  format: 1, name: 'Higherfall', core: { health: { model: 'pool' }, advancement: ['milestone'] }, stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage' }, { id: 'monk', label: 'Monk' }] }],
  items: { types: [
    { id: 'gear', label: 'GEAR', one: 'Gear', columns: [{ id: 'note', label: 'NOTE', kind: 'text' }] },
    { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'healing', label: 'HEALING', kind: 'heal' }, { id: 'higher', label: 'HIGHER', kind: 'per_level' }] },
  ], list: [
    { id: 'ward', label: 'Ward', type: 'spells', values: { level: 1, healing: '1d4', higher: '5' } }, { id: 'rope', label: 'Rope', type: 'gear' },
  ] },
} as unknown as Definition;
const type = (def: Definition, id: string) => itemTypes(def).find((t) => t.id === id)!;
const ward = (def: Definition) => itemList(def).find((i) => i.id === 'ward')!;
const ALL = withTargets(withEvery(withTemp(GAME, 'ward', true), 'ward', 2), 'ward', '1', '1');

describe('set on ITEMS', () => {
  it('each where its type has what it is about', () => {
    expect([higherOn(GAME, type(GAME, 'spells')), higherOn(GAME, type(GAME, 'gear'))]).toEqual([{ temp: true, every: true, targets: true }, { temp: false, every: false, targets: false }]);
    expect(higherOn({ ...GAME, core: { health: { model: 'wounds' } } } as unknown as Definition, type(GAME, 'spells')).temp).toBe(false);
  });
  it('kept within its limits, and nothing kept while it says nothing', () => {
    expect(ward(ALL)).toMatchObject({ temp: true, higher_every: 2, targets: { count: 1, more: 1 } });
    expect(withTargets(withEvery(withTemp(ALL, 'ward', false), 'ward', 1), 'ward', '', '4')).toEqual(GAME);
    expect([ward(withEvery(GAME, 'ward', 500)).higher_every, ward(withTargets(GAME, 'ward', '500', '0')).targets, ward(withTargets(GAME, 'ward', '0', '500')).targets]).toEqual([20, { count: 99 }, { count: 1, more: 99 }]);
    expect(ward(withEvery(GAME, 'ward', NaN))).not.toHaveProperty('higher_every');
  });
  it('gone with a type that hasn\'t got them', () => {
    const moved = ward(withItemType(ALL, 'ward', 'gear'));
    for (const k of ['temp', 'higher_every', 'targets']) expect(moved).not.toHaveProperty(k);
  });
  it('said: one, more, more cast higher, nothing', () => {
    expect([targetsSaid({ count: 1 }), targetsSaid({ count: 3 }, 2), targetsSaid({ count: 1, more: 2 }, 2), targetsSaid({ count: 1, more: 1 }, -2), targetsSaid(undefined, 3)]).toEqual(['1 TARGET', '3 TARGETS', '5 TARGETS', '1 TARGET', '']);
  });
});

describe('PAY WITH', () => {
  const pools = [{ feature: 'p', name: 'Slots', shape: 'level', refill: { rests: [], how: 'all' }, levels: [{ level: 1, max: 2, spent: 0 }, { level: 3, max: 1, spent: 0 }] }, { feature: 'q', name: 'Pact', shape: 'one', refill: { rests: [], how: 'all' }, max: 1, spent: 0, at: 2 }];
  const labels = (targets: object) => waysToPay({ id: 'w', label: 'W', needs: '', features: [], values: { level: 1 }, ...targets } as never, pools as never).ways.map((w) => w.label.split(' LEFT)')[1]);
  it('says how many each reaches where that grows, else as ever', () => {
    expect(labels({ targets: { count: 1, more: 1 } })).toEqual([' · 1 TARGET', ' · 3 TARGETS', ' · 2 TARGETS']);
    expect(labels({ targets: { count: 3 } })).toEqual(['', '', '']);
    expect(labels({})).toEqual(['', '', '']);
  });
});

describe('the files', () => {
  it('ITEMS: a column only where some item says it, there and back unchanged', () => {
    expect(higherHeads(GAME, type(GAME, 'spells'))).toEqual([]);
    expect(itemsListFile(GAME)).not.toMatch(/temporary|, every|# every|targets/);
    const text = itemsListFile(ALL);
    expect(text).toMatch(/temporary, every, targets, targets more/);
    expect(text).toContain('# every is how many levels');
    const back = readItemsFile(ALL, text);
    expect([back.changes, back.skipped, back.notes]).toEqual([0, [], []]);
    const onto = readItemsFile(GAME, text);
    expect(onto.skipped).toEqual([]);
    expect(onto.items.list).toEqual((ALL.items as { list: object[] }).list);
    expect(readItemsFile(ALL, exampleItemsFile(ALL)).skipped).toEqual([]);
  });
  it('a list: swaps only where an option says it, there and back unchanged', () => {
    const def = withOption(GAME, 'classes', 'mage', { swaps: 2 });
    const list = (d: Definition) => choiceLists(d)[0];
    expect(listFile(GAME, list(GAME))).not.toContain('swaps');
    const text = listFile(def, list(def));
    expect(text).toContain('# swaps is how many');
    const back = readChoicesFile(def, 'classes', text);
    expect([back.changes, back.skipped, back.notes]).toEqual([0, [], []]);
    expect(readChoicesFile(GAME, 'classes', text).list.options.map((o: { swaps?: number }) => o.swaps)).toEqual([2, undefined]);
    expect(readChoicesFile(def, 'classes', exampleFile(def, list(def))).skipped).toEqual([]);
    expect(list(withOption(def, 'classes', 'mage', { swaps: null }))).toEqual(list(GAME));
    expect(list(withOption(def, 'classes', 'mage', { swaps: 99 })).options[0].swaps).toBe(20);
  });
});

describe('MAY SWAP at a level up', () => {
  const swaps = { option: 'mage', label: 'Mage', count: 1 };
  const L = (feature: string, more: Partial<LearnWorked> = {}): LearnWorked => ({ feature, count: 2, learned: [`${feature}1`, `${feature}2`], left: 0, classes: [], least: 1, most: 2, offers: ['new'], past: [], swaps, ...more });
  const learns = [L('a'), L('b'), L('c', { swaps: { ...swaps, option: 'monk' } }), L('d', { swaps: undefined, change: 1 })];
  it('counted over all its class taught, nobody else\'s', () => {
    const kept = { a: ['a1'], b: ['b1', 'b2'], c: [], d: [] };
    expect(learns.map((l) => swappedIn(learns, kept, l)?.out)).toEqual([1, 1, 2, undefined]);
    expect(swappedIn(learns, undefined, learns[0])).toEqual({ out: 0, of: 1, label: 'Mage' });
  });
  it('one given up holds every other of the class\'s; one put back may be; the GM past it', () => {
    const swapped = swappedIn(learns, { a: ['a1'] }, learns[1]);
    expect(canToggle(learns[1], ['b1', 'b2'], 'b1', false, swapped)).toEqual({ ok: false, why: 'Mage may swap 1 at a level up, from all it taught: put one back first' });
    expect(canToggle(learns[1], ['b1', 'b2'], 'b1', true, swapped).ok).toBe(true);
    expect(canToggle(learns[0], ['a1'], 'a2', false, swapped).ok).toBe(true);
    expect(canToggle(learns[1], ['b1', 'b2'], 'b1', false, swappedIn(learns, {}, learns[1])).ok).toBe(true);
    expect([mayGiveUp(learns[0], false), mayGiveUp(L('a', { change: 'none' }), false), mayGiveUp(learns[0], true)]).toEqual([1, 0, Infinity]);
  });
});
