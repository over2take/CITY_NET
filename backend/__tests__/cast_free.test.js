/**
 * CAST FREE, a spell a feature taught cast with its own uses or with nothing, and MAY SWAP, the spells a whole class may trade at a level up
 * (approved mockup docs/mockups/spells-attacks-rerolls.html, parts 4 and 5, 2026-12-29).
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { castAction, castLine } = require_('../systemBuilder/casting');
const { freeWaysOf } = require_('../systemBuilder/castFree');
const { spellSaysOf } = require_('../systemBuilder/gearRolls');
const { withSpellsSet, learningsShown } = require_('../systemBuilder/learning');
const { readChoicesFile } = require_('../systemBuilder/choicesImport');

const SPELLS = { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', prepared: 'prepared', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'classes', label: 'CLASSES', kind: 'classes' }] };
const spell = (id, label, level) => ({ id, label, type: 'spells', values: { level, classes: ['mage'] } });
const GAME = (change = () => {}) => {
  const def = {
    format: 1, name: 'Freefall', core: { advancement: ['milestone'] }, stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
    choices: [
      { id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage', features: [
        { id: 'arcana', label: 'Arcana', learns: { count: 2, least: 1, most: 2 }, pool: { name: 'SLOTS', shape: 'level', levels: { 1: '2', 2: '1' }, prepares: true } },
        { id: 'secrets', label: 'Secrets', learns: { count: 2, least: 1, most: 2, change: 1 } }] }] },
      { id: 'bloods', one: 'Blood', many: 'Bloods', options: [{ id: 'night', label: 'Night', features: [
        { id: 'night_blood', label: 'Night Blood', uses: { count: '1', refill: 'long_rest' }, learns: { these: ['veil', 'spark'], paid: 'uses' } },
        { id: 'whisper', label: 'Whisper', learns: { these: ['hush'], paid: 'free' } }] }] },
    ],
    items: { slots: [{ id: 'prepared', label: 'PREPARED', count: 3 }], types: [{ id: 'gear', label: 'GEAR', one: 'Gear', columns: [] }, SPELLS],
      list: [spell('veil', 'Veil of Night', 2), spell('spark', 'Spark', 0), spell('hush', 'Hush', 1), spell('bolt', 'Bolt', 1), spell('dart', 'Dart', 1), spell('mist', 'Mist', 1), spell('gale', 'Gale', 1), spell('ward', 'Ward', 2)] },
  };
  change(def.choices[0].options[0], def.choices[1].options[0].features, def);
  return def;
};
const BOOK = JSON.stringify(['Veil of Night', 'Spark', 'Hush', 'Bolt'].map((name) => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type: 'spells' })));
const NIGHT = { name: 'Wren', wits: 2, _choices: { bloods: [{ option: 'night' }] }, inventory: BOOK };
const cast = (item, free, data = NIGHT, def = GAME()) => castAction(def, data, { item, free });
const learnProblems = (change) => checkDefinition(GAME(change)).problems.map((p) => p.message);

describe('PAID WITH, checked', () => {
  it('its own uses where it has some, or nothing; never for a list to pick from or a whole list', () => {
    expect(checkDefinition(GAME()).problems).toEqual([]);
    expect(learnProblems((m, fs) => { delete fs[0].uses; })).toHaveLength(1);
    expect(learnProblems((m, fs) => { fs[0].learns.paid = 'gold'; })).toHaveLength(1);
    expect(learnProblems((m, fs) => { fs[1].learns = { more: ['hush'], paid: 'free' }; })).toHaveLength(1);
    expect(learnProblems((m) => { m.features[1].learns = { all: true, most: 1, paid: 'free' }; })).toHaveLength(1);
    expect(learnProblems((m) => { m.features[1].learns.paid = 'free'; })).toEqual([]);
  });
});

describe('CAST FREE', () => {
  it('by its uses: one spent, no slot, the log naming it; none left, refused', () => {
    const done = cast('veil', 'night_blood');
    expect(castLine('WREN', done)).toBe('WREN cast VEIL OF NIGHT · NIGHT BLOOD, NO SLOT · 0 LEFT');
    expect(done.data._uses).toEqual({ night_blood: 1 });
    expect(done.data._pools).toBeUndefined();
    expect(cast('veil', 'night_blood', done.data)).toMatchObject({ ok: false, error: 'No Night Blood left: rest, or ask your GM' });
  });
  it('by nothing: as often as they like', () => {
    const done = cast('hush', 'whisper');
    expect(castLine('WREN', done)).toBe('WREN cast HUSH · WHISPER, NO SLOT');
    expect(done.data._uses).toBeUndefined();
  });
  it('only a spell it taught, by a feature they have', () => {
    for (const [item, free] of [['bolt', 'night_blood'], ['veil', 'whisper'], ['veil', 'nope'], ['spark', 'night_blood'], ['veil', null]]) expect(cast(item, free).ok, `${item} ${free}`).toBe(false);
    expect(cast('veil', 'night_blood', { name: 'Bram', inventory: BOOK }).ok).toBe(false);
  });
  it('the sheet is told each way and what is left; a cantrip has none', () => {
    const says = (id, data = NIGHT) => (spellSaysOf(GAME(), data)(GAME().items.list.find((i) => i.id === id)) || {}).free;
    expect(says('veil')).toEqual([{ feature: 'night_blood', name: 'Night Blood', left: 1 }]);
    expect(says('veil', { ...NIGHT, _uses: { night_blood: 4 } })).toEqual([{ feature: 'night_blood', name: 'Night Blood', left: 0 }]);
    expect(says('hush')).toEqual([{ feature: 'whisper', name: 'Whisper', left: null }]);
    expect(says('spark')).toBeUndefined();
    expect(says('bolt')).toBeUndefined();
    expect(freeWaysOf(GAME((m, fs) => { delete fs[0].learns.paid; }), NIGHT, 'veil')).toEqual([]);
  });
});

describe('MAY SWAP, over the whole class', () => {
  const SWAPS = (n = 1) => GAME((m) => { m.swaps = n; });
  const MAGE = { name: 'Wren', wits: 2, _choices: { classes: [{ option: 'mage', level: 3 }] }, _learned: { arcana: ['bolt', 'dart'], secrets: ['mist', 'gale'] } };
  const set = (def, spells, gm = false) => withSpellsSet(def, MAGE, spells, { gm });
  it('checked: a whole number from 1', () => {
    expect(checkDefinition(SWAPS()).problems).toEqual([]);
    for (const n of [0, 21, '1', 1.5]) expect(checkDefinition(SWAPS(n)).problems, String(n)).toHaveLength(1);
  });
  it('counts what every feature of it gives up, in place of what each says; the GM past it', () => {
    expect(set(SWAPS(), { arcana: ['bolt', 'ward'] }).error).toBeUndefined();
    const both = { arcana: ['bolt', 'ward'], secrets: ['mist', 'hush'] };
    expect(set(SWAPS(), both).error).toBe('Mage may swap 1 spell at a level up, from all it taught');
    expect(set(SWAPS(2), both).error).toBeUndefined();
    expect(set(SWAPS(), both, true).error).toBeUndefined();
    // Unsaid, each says for itself, as ever.
    expect(set(GAME(), both).error).toBeUndefined();
  });
  it('one KEPT AS LEARNED still is; the sheet is told the class and its count', () => {
    const def = GAME((m) => { m.swaps = 1; m.features[1].learns.change = 'none'; });
    expect(set(def, { secrets: ['mist', 'hush'] }).error).toBeTruthy();
    const shown = Object.fromEntries(learningsShown(def, MAGE).map((l) => [l.feature, l.swaps]));
    expect(shown).toEqual({ arcana: { option: 'mage', label: 'Mage', count: 1 }, secrets: undefined });
    expect(learningsShown(GAME(), MAGE).every((l) => !l.swaps)).toBe(true);
  });
  it('a list\'s file: set, changed, cleared, left alone, and refused', () => {
    const read = (cell, def = SWAPS()) => readChoicesFile(def, 'classes', `[options]\nname, swaps\nMage, ${cell}\n`);
    const to = (cell, def) => read(cell, def).list.options[0].swaps;
    expect([to('2'), to('-'), to(''), to('1', GAME())]).toEqual([2, undefined, 1, 1]);
    for (const bad of ['0', '21', 'two']) expect(read(bad).skipped, bad).toHaveLength(1);
  });
});
