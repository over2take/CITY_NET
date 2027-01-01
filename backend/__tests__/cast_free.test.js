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

describe('A SLOT AND A USE (2026-12-29)', () => {
  /** SECRETS, taken by a Mage, takes a slot and its one use for what it taught. */
  const BOTH = (change = () => {}) => GAME((m, fs, def) => { m.features[1] = { ...m.features[1], uses: { count: '1', refill: 'long_rest' }, learns: { ...m.features[1].learns, paid: 'both' } }; change(m, fs, def); });
  const MAGE = { name: 'Wren', wits: 2, _choices: { classes: [{ option: 'mage', level: 3 }] }, inventory: BOOK, _learned: { secrets: ['bolt'] }, _worn: { bolt: { attuned: true } } };
  const says = (def, data, id) => spellSaysOf(def, data)(def.items.list.find((i) => i.id === id)) || {};
  it('needs USES', () => {
    expect(checkDefinition(BOTH()).problems).toEqual([]);
    expect(checkDefinition(BOTH((m) => { delete m.features[1].uses; })).problems.map((p) => p.message)).toEqual(['A SLOT AND A USE needs USES on the feature']);
  });
  it('CAST takes both and says so, and is refused with none left; there is no CAST FREE', () => {
    const def = BOTH();
    expect(says(def, MAGE, 'bolt')).toMatchObject({ also: { feature: 'secrets', name: 'Secrets', left: 1 } });
    expect(says(def, MAGE, 'bolt').free).toBeUndefined();
    const done = castAction(def, MAGE, { item: 'bolt', feature: 'arcana', level: 1 });
    expect(done).toMatchObject({ ok: true });
    expect(castLine('WREN', done)).toMatch(/SECRETS · 0 LEFT$/);
    expect(done.data._uses).toEqual({ secrets: 1 });
    expect(done.data._pools).toBeDefined();
    const none = castAction(def, done.data, { item: 'bolt', feature: 'arcana', level: 2 });
    expect(none).toMatchObject({ ok: false, error: expect.stringContaining('No Secrets left') });
    expect(castAction(def, MAGE, { item: 'bolt', free: 'secrets' }).ok).toBe(false);
  });
  it('one their class taught them too takes only the slot', () => {
    expect(says(BOTH(), { ...MAGE, _learned: { secrets: ['bolt'], arcana: ['bolt'] } }, 'bolt').also).toBeUndefined();
    expect(says(BOTH(), MAGE, 'dart').also).toBeUndefined();
  });
  it('one cast free by its uses, or by nothing, takes only the slot from CAST', () => {
    expect(says(GAME(), NIGHT, 'veil').free).toHaveLength(1);
    expect([says(GAME(), NIGHT, 'veil').also, says(GAME(), NIGHT, 'hush').also]).toEqual([undefined, undefined]);
  });
  it('one picked from those they know, to be cast so, takes both all the same; and a mark for something else is no other way to know it', () => {
    const marked = BOTH((m) => { m.features[1].learns.known = true; });
    expect(checkDefinition(marked).problems).toEqual([]);
    expect(says(marked, { ...MAGE, _learned: { arcana: ['bolt'], secrets: ['bolt'] } }, 'bolt').also).toMatchObject({ feature: 'secrets', left: 1 });
    const besides = BOTH((m) => { m.features.push({ id: 'ready', label: 'Ready', learns: { count: 1, least: 1, most: 1, known: true, always: true } }); });
    expect(checkDefinition(besides).problems).toEqual([]);
    expect(says(besides, { ...MAGE, _learned: { secrets: ['bolt'], ready: ['bolt'] } }, 'bolt').also).toMatchObject({ feature: 'secrets' });
  });
  it('of two features, the one with more left', () => {
    const two = BOTH((m) => { m.features.push({ id: 'vows', label: 'Vows', uses: { count: '3', refill: 'long_rest' }, learns: { these: ['bolt'], paid: 'both' } }); });
    expect(checkDefinition(two).problems).toEqual([]);
    expect(says(two, MAGE, 'bolt').also).toEqual({ feature: 'vows', name: 'Vows', left: 3 });
    expect(says(two, { ...MAGE, _uses: { vows: 3 } }, 'bolt').also).toEqual({ feature: 'secrets', name: 'Secrets', left: 1 });
  });
});

describe('PICK FROM SPELLS THEY KNOW (2026-12-29)', () => {
  /** SECRETS marks a spell in the book, cast with nothing. */
  const MARKS = (change = () => {}) => GAME((m, fs, def) => { m.features[1] = { ...m.features[1], learns: { count: 1, least: 1, most: 1, known: true, paid: 'free' } }; change(m, fs, def); });
  const MAGE = { name: 'Wren', wits: 2, _choices: { classes: [{ option: 'mage', level: 3 }] }, inventory: JSON.stringify([JSON.parse(BOOK)[3]]), _learned: { arcana: ['bolt'] } };
  const { learnAction } = require_('../systemBuilder/learning');
  const marking = (def, data) => learningsShown(def, data).find((l) => l.feature === 'secrets');
  const mark = (data, item, kind = 'learn', def = MARKS()) => learnAction(def, data, { kind, feature: 'secrets', item });
  it('only of a number, never a whole list', () => {
    expect(checkDefinition(MARKS()).problems).toEqual([]);
    expect(checkDefinition(MARKS((m) => { m.features[1].learns = { all: true, most: 1, known: true }; })).problems).toHaveLength(1);
    expect(checkDefinition(MARKS((m) => { m.features[1].learns.known = false; })).problems).toHaveLength(1);
  });
  it('offers what is in the book, not what isn\'t, and leaves one line there', () => {
    expect(marking(MARKS(), MAGE)).toMatchObject({ known: true, offers: ['bolt'], learned: [] });
    const done = mark(MAGE, 'bolt');
    expect(done.ok).toBe(true);
    expect(JSON.parse(done.data.inventory)).toHaveLength(1);
    expect(done.data._learned).toEqual({ arcana: ['bolt'], secrets: ['bolt'] });
    expect(marking(MARKS(), done.data)).toMatchObject({ learned: ['bolt'], offers: [] });
    expect(freeWaysOf(MARKS(), done.data, 'bolt')).toMatchObject([{ feature: 'secrets', left: null }]);
    expect(mark(done.data, 'bolt').ok).toBe(false);
    expect(mark(MAGE, 'dart')).toMatchObject({ ok: false, error: expect.stringContaining('isn\'t in their book') });
  });
  it('taken back, only the mark goes: it stays in the book, prepared as it was', () => {
    const { data } = mark({ ...MAGE, _worn: { bolt: { attuned: true } } }, 'bolt');
    const back = learnAction(MARKS(), data, { kind: 'unlearn', feature: 'secrets', item: 'bolt' }, { gm: true });
    expect(back.ok).toBe(true);
    expect(JSON.parse(back.data.inventory)).toHaveLength(1);
    expect([back.data._learned, back.data._worn]).toEqual([{ arcana: ['bolt'] }, { bolt: { attuned: true } }]);
  });
  it('at a LEVEL UP, one learned then may be marked then, in whatever order they are sent', () => {
    const done = withSpellsSet(MARKS(), MAGE, { secrets: ['mist'], arcana: ['bolt', 'mist'] });
    expect(done.error).toBeUndefined();
    expect(done.data._learned).toEqual({ arcana: ['bolt', 'mist'], secrets: ['mist'] });
  });
  it('a spell that leaves the book gives its room back', () => {
    const { data } = mark(MAGE, 'bolt');
    expect(marking(MARKS(), { ...data, inventory: '[]', _learned: { ...data._learned, arcana: [] } })).toMatchObject({ learned: [] });
  });
});
