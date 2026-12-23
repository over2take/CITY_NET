import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'module';
import { makeTestDb, run, get, all } from './helpers/testDb.js';
import { drain, until } from './helpers/until.js';
import jwt from 'jsonwebtoken';

/**
 * CAST (9d3a3; approved mockups magic-pools and spells-at-the-table, all recommended): a cantrip costs nothing; any other spell
 * is paid by the pool the caster picks, a slot of its level or higher BY SPELL LEVEL, ONE LEVEL's slot at its level or higher,
 * or its COST in points; a player casts what is ready or prepared from their book, the GM any spell of it. The log says who
 * cast what, and how it was paid.
 */

process.env.JWT_SECRET = 'test-secret';
const require_ = createRequire(import.meta.url);
const { ordinal, costOf, castAction, castLine } = require_('../systemBuilder/casting');
const { POOLS_KEY } = require_('../systemBuilder/castingPools');
const { PICKS_KEY } = require_('../systemBuilder/choices');
const { WORN_KEY } = require_('../systemBuilder/items');
const runtime = require_('../systemBuilder/runtime');
const socketsFactory = require_('../sockets/index.js');

const SLOTS = { name: 'SPELL SLOTS', shape: 'level', levels: { 1: '2', 2: '1' }, refill: { rests: ['long_rest'] }, prepares: true };
const PACT = { name: 'PACT MAGIC', shape: 'one', count: '2', at: '2', refill: { rests: ['long_rest'] } };
const MANA = { name: 'MANA', shape: 'points', count: '5', refill: { rests: ['long_rest'] } };
const SPELLS = { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', prepared: 'prepared', columns: [
  { id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'cost', label: 'COST', kind: 'number' }, { id: 'classes', label: 'CLASSES', kind: 'classes' },
] };
const spell = (id, label, level, cost, classes = ['wizard']) => ({ id, label, type: 'spells', values: { level, ...(cost === undefined ? {} : { cost }), classes } });
const ARCANE = {
  format: 1, name: 'Arcane', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'int', label: 'Intellect' }] }],
  rests: { long_rest: { name: 'Long rest' } },
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, again: true, options: [
    { id: 'wizard', label: 'Wizard', features: [{ id: 'spellcasting', label: 'Spellcasting', pool: SLOTS }] },
    { id: 'warlock', label: 'Warlock', features: [{ id: 'pact', label: 'Pact Magic', pool: PACT }] },
    { id: 'adept', label: 'Adept', features: [{ id: 'mana', label: 'Mana', pool: MANA }] },
  ] }],
  items: {
    slots: [{ id: 'prepared', label: 'PREPARED', count: 5 }],
    types: [SPELLS, { id: 'gear', label: 'GEAR', columns: [] }],
    list: [
      spell('fire_bolt', 'Fire Bolt', 0), spell('magic_missile', 'Magic Missile', 1, 2), spell('shield', 'Shield', 1),
      spell('scorch', 'Scorching Ray', 2, 3), spell('fireball', 'Fireball', 3, 6), spell('light', 'Light', 1, 0),
      spell('hex', 'Hex', 1, 1, ['warlock']), { id: 'rope', label: 'Rope', type: 'gear' },
    ],
  },
};
const line = (name, carry = 'stowed') => ({ name, qty: 1, enc: '', bundled: false, carry, location: '' });
const BOOK = JSON.stringify(['Fire Bolt', 'Magic Missile', 'Shield', 'Scorching Ray', 'Fireball', 'Light', 'Hex', 'Rope'].map((n) => line(n)));
const PREPARED = Object.fromEntries(['magic_missile', 'shield', 'scorch', 'fireball', 'light'].map((id) => [id, { attuned: true }]));
const WREN = { name: 'Wren', int: 3, inventory: BOOK, [WORN_KEY]: PREPARED,
  [PICKS_KEY]: { classes: [{ option: 'wizard', level: 3 }, { option: 'warlock', level: 1 }, { option: 'adept', level: 1 }] } };
const cast = (action, data = WREN, gm = false) => castAction(ARCANE, data, action, { gm });

describe('the words', () => {
  it('a level as the log says it', () => {
    expect([1, 2, 3, 4, 9, 10, 11, 12, 13, 21, 22, 23, 101, 111, 112].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '9th', '10th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th', '112th']);
  });

  it('a spell\'s COST: a number from 0, or none', () => {
    expect(costOf({ values: { cost: 2 } })).toBe(2);
    expect(costOf({ values: { cost: 0 } })).toBe(0);
    expect(costOf({ values: { cost: 1.5 } })).toBe(1.5);
    for (const values of [{}, { cost: -1 }, { cost: '2' }, { cost: Infinity }, undefined]) expect(costOf({ values })).toBeNull();
  });

  it('the log\'s line', () => {
    expect(castLine('Wren', { name: 'Magic Missile', words: 'SPELL SLOTS at 1st level' })).toBe('Wren cast MAGIC MISSILE · SPELL SLOTS at 1st level');
  });
});

describe('what may be cast', () => {
  it('a spell of this game, in their book', () => {
    expect(cast({ item: 'rope' }).error).toBe('Not a spell of this game');
    expect(cast({ item: 'nope' }).error).toBe('Not a spell of this game');
    expect(cast(null).error).toBe('Nothing to cast');
    const stashed = { ...WREN, inventory: JSON.stringify([line('Shield', 'stash')]) };
    expect(cast({ item: 'shield', feature: 'spellcasting', level: 1 }, stashed, true).error).toBe('Shield isn\'t in their book');
  });

  it('a player\'s ready or prepared; the GM\'s any of the book', () => {
    const unprepared = { ...WREN, [WORN_KEY]: {} };
    expect(cast({ item: 'shield', feature: 'spellcasting', level: 1 }, unprepared).error).toBe('Shield isn\'t prepared');
    expect(cast({ item: 'shield', feature: 'spellcasting', level: 1 }, unprepared, true).ok).toBe(true);
    // Hex, through the Warlock, is always ready.
    expect(cast({ item: 'hex', feature: 'pact' }, unprepared).ok).toBe(true);
  });

  it('a cantrip: nothing spent, whatever pool is named', () => {
    const done = cast({ item: 'fire_bolt', feature: 'spellcasting', level: 1 });
    expect(done).toEqual({ ok: true, data: WREN, name: 'Fire Bolt', words: 'a cantrip, nothing spent', above: 0, marks: [], save: null, materials: [] });
  });

  it('any other names the pool that pays', () => {
    expect(cast({ item: 'shield' }).error).toBe('Which pool pays for it?');
    expect(cast({ item: 'shield', feature: 'nope' }).error).toBe('This character has no such casting pool');
  });
});

describe('paid BY SPELL LEVEL', () => {
  it('a slot of its level: one spent', () => {
    const done = cast({ item: 'shield', feature: 'spellcasting', level: 1 });
    expect(done.words).toBe('SPELL SLOTS at 1st level');
    expect(done.data[POOLS_KEY]).toEqual({ spellcasting: { 1: 1 } });
    const again = cast({ item: 'shield', feature: 'spellcasting', level: 1 }, done.data);
    expect(again.data[POOLS_KEY]).toEqual({ spellcasting: { 1: 2 } });
    expect(cast({ item: 'shield', feature: 'spellcasting', level: 1 }, again.data).error).toBe('No 1st-level SPELL SLOTS left');
  });

  it('higher: said, the extra dice by hand', () => {
    const done = cast({ item: 'shield', feature: 'spellcasting', level: 2 });
    expect(done.words).toBe('SPELL SLOTS at 2nd level (cast higher: extra dice by hand)');
    expect(done.data[POOLS_KEY]).toEqual({ spellcasting: { 2: 1 } });
  });

  it('never lower, at a level it has, and a level said', () => {
    expect(cast({ item: 'scorch', feature: 'spellcasting', level: 1 }).error).toBe('A 2nd-level spell takes a slot of 2nd level or higher');
    expect(cast({ item: 'fireball', feature: 'spellcasting', level: 3 }).error).toBe('SPELL SLOTS has no slots at 3rd level');
    expect(cast({ item: 'shield', feature: 'spellcasting' }).error).toBe('Which level of SPELL SLOTS?');
    expect(cast({ item: 'shield', feature: 'spellcasting', level: '1' }).ok).toBe(true);
  });
});

describe('paid from ONE LEVEL', () => {
  it('its slot at its level, the spell\'s or higher', () => {
    const done = cast({ item: 'scorch', feature: 'pact' });
    expect(done.words).toBe('PACT MAGIC at 2nd level');
    expect(done.data[POOLS_KEY]).toEqual({ pact: 1 });
    const both = cast({ item: 'scorch', feature: 'pact' }, done.data);
    expect(both.data[POOLS_KEY]).toEqual({ pact: 2 });
    expect(cast({ item: 'scorch', feature: 'pact' }, both.data).error).toBe('No PACT MAGIC left');
    expect(cast({ item: 'shield', feature: 'pact' }).words).toBe('PACT MAGIC at 2nd level (cast higher: extra dice by hand)');
    expect(cast({ item: 'fireball', feature: 'pact' }).error).toBe('PACT MAGIC is cast at 2nd level: too low for a 3rd-level spell');
  });
});

describe('paid in points', () => {
  it('its COST, while there is enough', () => {
    const done = cast({ item: 'magic_missile', feature: 'mana' });
    expect(done.words).toBe('2 MANA');
    expect(done.data[POOLS_KEY]).toEqual({ mana: 2 });
    const more = cast({ item: 'magic_missile', feature: 'mana' }, done.data);
    expect(more.data[POOLS_KEY]).toEqual({ mana: 4 });
    expect(cast({ item: 'magic_missile', feature: 'mana' }, more.data).error).toBe('Not enough MANA: 2 needed, 1 left');
    expect(cast({ item: 'fireball', feature: 'mana' }).error).toBe('Not enough MANA: 6 needed, 5 left');
    // Exactly what is left: spent to the last.
    const all = cast({ item: 'magic_missile', feature: 'mana' }, cast({ item: 'scorch', feature: 'mana' }).data);
    expect(all.data[POOLS_KEY]).toEqual({ mana: 5 });
  });

  it('none said, refused; 0, free', () => {
    expect(cast({ item: 'shield', feature: 'mana' }).error).toBe('Shield has no COST: a pool of points can\'t pay for it');
    const free = cast({ item: 'light', feature: 'mana' });
    expect(free.words).toBe('0 MANA');
    expect(free.data).not.toHaveProperty(POOLS_KEY);
  });
});

describe('a spell the character made UNIQUE is cast as theirs (2026-12-17)', () => {
  const { itemAction, itemsShown, heldItem } = require_('../systemBuilder/items');
  const own = (name, values, more = {}) => ({ ...line(name), type: 'spells', values, ...more });
  const having = (...lines) => ({ ...WREN, inventory: JSON.stringify(lines) });
  const missile = ARCANE.items.list.find((i) => i.id === 'magic_missile');

  it('its own LEVEL and COST are what is paid; the original changing changes neither', () => {
    const data = having(own('Magic Missile', { level: 2, cost: 4 }));
    const later = structuredClone(ARCANE);
    Object.assign(later.items.list.find((i) => i.id === 'magic_missile').values, { level: 1, cost: 1 });
    for (const game of [ARCANE, later]) {
      expect(castAction(game, data, { item: 'magic_missile', feature: 'spellcasting', level: 1 }).error).toBe('A 2nd-level spell takes a slot of 2nd level or higher');
      expect(castAction(game, data, { item: 'magic_missile', feature: 'spellcasting', level: 2 })).toMatchObject({ ok: true, above: 0, words: 'SPELL SLOTS at 2nd level' });
      expect(castAction(game, data, { item: 'magic_missile', feature: 'mana' }).words).toBe('4 MANA');
    }
    // One of the two changed: the other still the item's.
    expect(cast({ item: 'magic_missile', feature: 'mana' }, having(own('Magic Missile', { level: 2 }))).words).toBe('2 MANA');
  });

  it('made a cantrip, always ready and free; made too high, marked so and only the GM prepares it', () => {
    const free = { ...having(own('Magic Missile', { level: 0 })), [WORN_KEY]: {} };
    expect(cast({ item: 'magic_missile' }, free).words).toBe('a cantrip, nothing spent');
    expect(itemsShown(ARCANE, free).items).toEqual([expect.objectContaining({ id: 'magic_missile', ready: true, needs: 'carried', working: true })]);
    const high = { ...having(own('Magic Missile', { level: 5, cost: 9 })), [WORN_KEY]: {} };
    const pools = [{ feature: 'spellcasting', shape: 'level', levels: [{ level: 2, max: 1, spent: 0 }] }, { feature: 'mana', shape: 'points', max: 5, spent: 0 }];
    expect(itemsShown(ARCANE, high, () => null, pools).items[0].high).toBe(true);
    expect(itemAction(ARCANE, high, { kind: 'attune', item: 'magic_missile' }, { pools, readValue: () => 5 }).error).toBe('Magic Missile is a level 5 spell: no slot that high yet. Ask your GM');
    expect(itemAction(ARCANE, { ...having(line('Magic Missile')), [WORN_KEY]: {} }, { kind: 'attune', item: 'magic_missile' }, { pools, readValue: () => 5 }).ok).toBe(true);
  });

  it('the slots it takes follow it: one made a cantrip frees its own', () => {
    const used = (data) => itemsShown(ARCANE, data).slots[0].used;
    expect([used(having(line('Magic Missile'), line('Shield'))), used(having(own('Magic Missile', { level: 0 }), line('Shield')))]).toEqual([2, 1]);
  });

  it('the carried line of its name, a value that fits, on a line of its own type; else the spell as the game has it', () => {
    const held = (...lines) => heldItem(ARCANE, having(...lines), missile).values;
    expect(held(own('Magic Missile', { level: 3 }, { carry: 'stash' }), own(' magic missile ', { level: 2 }))).toMatchObject({ level: 2, cost: 2, classes: ['wizard'] });
    expect(held(own('Magic Missile', { level: 3 }, { carry: 'stash' }))).toMatchObject({ level: 3 });
    for (const lines of [[], [line('Shield')], [own('Magic Missile', { level: 'x', cost: '  ', gone: 1 })], [own('Magic Missile', { level: 4 }, { type: 'gear' })], [own('Magic Missile', 'x')]]) {
      expect(heldItem(ARCANE, having(...lines), missile), JSON.stringify(lines)).toBe(missile);
    }
    // A TEXT cleared to spaces is nothing of its own, as on the sheet.
    const texts = { ...ARCANE, items: { ...ARCANE.items, types: [{ ...SPELLS, columns: [...SPELLS.columns, { id: 'range', label: 'RANGE', kind: 'text' }] }] } };
    const ranged = { ...missile, values: { ...missile.values, range: 'far' } };
    expect(['  ', 'near'].map((range) => heldItem(texts, having(own('Magic Missile', { range })), ranged).values.range)).toEqual(['far', 'near']);
  });
});

describe('a spell written by hand is prepared and cast as any other (2026-12-17)', () => {
  const { itemAction, itemsShown } = require_('../systemBuilder/items');
  const { workedOf } = require_('../systemBuilder/choices');
  const own = (name, values, more = {}) => ({ ...line(name), type: 'spells', ...(values ? { values } : {}), ...more });
  const having = (lines, more = {}) => ({ ...WREN, [PICKS_KEY]: { classes: [{ option: 'wizard', level: 3 }, { option: 'adept', level: 1 }] }, inventory: JSON.stringify(lines), [WORN_KEY]: {}, ...more });
  const GLOW = 'own:glow +';
  // Every class of this game's prepares, but the Warlock.
  const PREPARES = structuredClone(ARCANE);
  PREPARES.choices[0].options[2].features[0].pool.prepares = true;
  const cast = (action, data, gm = false) => castAction(PREPARES, data, action, { gm });
  const seen = (data, game = PREPARES) => itemsShown(game, data).items.filter((i) => i.id.startsWith('own:'));

  it('PREPARE takes a slot, then CAST is paid at its LEVEL or COST; UNPREPARE frees it, and it waits again', () => {
    const data = having([own('Glow +', { level: 2, cost: 3 }), line('Shield')]);
    expect(seen(data)).toEqual([{ id: GLOW, needs: 'prepared', spell: true }]);
    expect(cast({ item: GLOW, feature: 'mana' }, data).error).toBe("Glow + isn't prepared");
    const ready = itemAction(PREPARES, data, { kind: 'attune', item: GLOW }, { readValue: () => 5 });
    expect(ready.ok).toBe(true);
    expect(itemsShown(PREPARES, ready.data).slots[0].used).toBe(1);
    expect(seen(ready.data)[0]).toMatchObject({ attuned: true, working: true });
    expect(cast({ item: GLOW, feature: 'spellcasting', level: 1 }, ready.data).error).toBe('A 2nd-level spell takes a slot of 2nd level or higher');
    expect(cast({ item: GLOW, feature: 'mana' }, ready.data)).toMatchObject({ ok: true, name: 'Glow +', words: '3 MANA' });
    const waits = itemAction(PREPARES, ready.data, { kind: 'end', item: GLOW });
    expect(itemsShown(PREPARES, waits.data).slots[0].used).toBe(0);
    const full = structuredClone(PREPARES);
    full.items.slots[0].count = 1;
    const taken = { ...data, [WORN_KEY]: { shield: { attuned: true } } };
    expect(itemAction(full, taken, { kind: 'attune', item: GLOW }, { readValue: () => 1 }).error).toMatch(/^No PREPARED free/);
  });

  it('LEVEL 0 always ready and free; none said, 1st; ready too for a class that knows its spells', () => {
    const data = having([own('Spark', { level: 0 }), own('Plain')]);
    expect(seen(data).map((i) => [i.id, !!i.ready])).toEqual([['own:spark', true], ['own:plain', false]]);
    expect(cast({ item: 'own:spark' }, data).words).toBe('a cantrip, nothing spent');
    const knows = having([own('Plain')], { [PICKS_KEY]: { classes: [{ option: 'warlock', level: 1 }] } });
    expect(seen(knows)[0].ready).toBe(true);
    expect(cast({ item: 'own:plain', feature: 'pact' }, knows).ok).toBe(true);
    // A class with no casting of its own makes nothing ready.
    const fights = structuredClone(PREPARES);
    fights.choices[0].options.push({ id: 'fighter', label: 'Fighter', features: [] });
    expect(seen(having([own('Plain')], { [PICKS_KEY]: { classes: [{ option: 'wizard', level: 1 }, { option: 'fighter', level: 1 }] } }), fights)[0].ready).toBeUndefined();
  });

  it('only a named line of a type of spells, once, and never one named like the game\'s; a stashed one waits', () => {
    const data = having([own(''), own('Rope'), own(' SHIELD '), line('Lamp'), { ...line('Lamp'), type: 'gear' }, own('Mine'), own('mine', { level: 4 }), own('Away', null, { carry: 'stash' }), 'x']);
    expect(seen(data).map((i) => i.id)).toEqual(['own:mine']);
    expect(cast({ item: 'own:away' }, data, true).error).toBe("Away isn't in their book");
    expect(cast({ item: 'own:lamp' }, data, true).error).toBe('Not a spell of this game');
  });

  it('its SAVE against their class\'s DC, on the sheet, in the log and after its DAMAGE; what they typed instead, as typed', () => {
    const { rollGear } = require_('../systemBuilder/gearRolls');
    const saves = (classes) => ({ ...PREPARES, choices: [{ ...PREPARES.choices[0], options: [
      { id: 'wizard', label: 'Wizard', features: [{ id: 'spellcasting', label: 'Spellcasting', pool: { ...SLOTS, dc: '8 + @int' } }] }, { id: 'adept', label: 'Adept', features: [{ id: 'mana', label: 'Mana', pool: { ...MANA, dc: '15', prepares: true } }] }] }],
    items: { ...ARCANE.items, types: [{ ...SPELLS, columns: [...SPELLS.columns.filter((c) => classes || c.kind !== 'classes'), { id: 'save', label: 'SAVE', kind: 'text' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] }, ARCANE.items.types[1]] } });
    const wizard = { [PICKS_KEY]: { classes: [{ option: 'wizard', level: 1 }] } };
    const dc = (game, save, more = wizard) => workedOf(game, having([own('Moth', { level: 0, damage: '2d4', save })], more)).items[0].dc;
    for (const game of [saves(true), saves(false)]) {
      expect(dc(game, 'MIGHT · HALF')).toBe(11);
      const data = having([own('Moth', { level: 0, damage: '2d4', save: 'MIGHT · HALF' })], wizard);
      expect(castAction(game, data, { item: 'own:moth', say: 'save' }).said).toBe('SAVE: MIGHT · DC 11 · HALF');
      expect(rollGear(game, data, 0, 'damage', { rng: () => 0, who: 'Wren' }).history).toMatch(/\nSAVE: MIGHT · DC 11$/);
    }
    const game = saves(true);
    // The highest of theirs, as a spell on both lists has it; none, with no casting class.
    expect(dc(game, 'MIGHT', { [PICKS_KEY]: { classes: [{ option: 'wizard', level: 1 }, { option: 'adept', level: 1 }] } })).toBe(15);
    expect(dc(game, 'MIGHT', { [PICKS_KEY]: {} })).toBeUndefined();
    for (const typed of ['MIGHT · DC 19', 'MIGHT 19', 'MIGHT · dc @int', 'MIGHT 8 + @int']) expect(dc(game, typed), typed).toBeUndefined();
    const special = having([own('Moth', { level: 0, damage: '2d4', save: 'MIGHT · DC 19' })], wizard);
    expect(castAction(game, special, { item: 'own:moth', say: 'save' }).said).toBe('SAVE: MIGHT · DC 19');
    expect(rollGear(game, special, 0, 'damage', { rng: () => 0, who: 'Wren' }).history).toMatch(/\nSAVE: MIGHT · DC 19$/);
    // A spell of the game's with its class's DC, the same: one typed into its SAVE is the one.
    const listed = { ...game, items: { ...game.items, list: [{ ...spell('zap', 'Zap', 0), spell_dc: { from: 'class' } }] } };
    const zap = (save) => workedOf(listed, having([own('Zap', { save })], wizard)).items[0].dc;
    expect([zap('GRACE'), zap('GRACE · DC 20')]).toEqual([11, undefined]);
  });

  it('the sheet is told which features give a casting pool, for its ACTIONS tab', () => {
    const { choicesShown } = require_('../systemBuilder/choices');
    const shown = choicesShown({ ...ARCANE, choices: [{ ...ARCANE.choices[0], options: [...ARCANE.choices[0].options, { id: 'fighter', label: 'Fighter', features: [{ id: 'grit', label: 'Grit' }] }] }] });
    expect(shown.flatMap((c) => c.options.flatMap((o) => o.features)).map((f) => [f.id, f.pool])).toEqual([['spellcasting', true], ['pact', true], ['mana', true], ['grit', undefined]]);
  });

  it('in a game with a type of spells and no spells yet', () => {
    const bare = { ...ARCANE, items: { ...ARCANE.items, list: [] } };
    expect(workedOf(bare, having([own('Mine')])).items.map((i) => i.id)).toEqual(['own:mine']);
  });
});

describe('its SAVE said alone, for the sheet\'s DC button (2026-12-17)', () => {
  const { castLine, castLineGm } = createRequire(import.meta.url)('../systemBuilder/casting');
  const GAME = {
    format: 1, name: 'Saves', stats: [{ id: 'a', label: 'A', stats: [{ id: 'wits', label: 'Wits' }] }],
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage', features: [{ id: 'arcana', label: 'Arcana', pool: { name: 'SLOTS', shape: 'level', levels: { 1: '1' }, dc: '10 + @wits' } }] }] }],
    items: { slots: [{ id: 'prepared', label: 'PREPARED', count: 1 }], types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', prepared: 'prepared', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'classes', label: 'CLASSES', kind: 'classes' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'save', label: 'SAVE', kind: 'text' }] }],
      list: [{ id: 'fan', label: 'Fan', type: 'spells', values: { level: 1, classes: ['mage'], damage: '3d6', save: 'GRACE · HALF' }, spell_dc: { from: 'class' } }, { id: 'dart', label: 'Dart', type: 'spells', values: { level: 1, classes: ['mage'], damage: '1d6' } }] },
  };
  const DATA = { name: 'Wren', wits: 3, _choices: { classes: [{ option: 'mage', level: 1 }] }, inventory: JSON.stringify(['Fan', 'Dart'].map((name) => ({ name, qty: 1, carry: 'readied', type: 'spells' }))) };
  const say = (item, data = DATA) => castAction(GAME, data, { item, say: 'save' });

  it('nothing cast, spent or asked of it, prepared or not; its DAMAGE\'s line no reason to keep quiet', () => {
    const said = say('fan');
    expect(said).toEqual({ ok: true, data: DATA, name: 'Fan', said: 'SAVE: GRACE · DC 13 · HALF', above: 0 });
    expect([castLine('Wren', said), castLineGm('Wren', said)]).toEqual(['Wren: FAN · SAVE: GRACE · DC 13 · HALF', 'Wren: FAN · SAVE: GRACE · DC 13 · HALF']);
  });

  it('refused with no SAVE, or not in their book', () => {
    expect(say('dart')).toEqual({ ok: false, error: 'Dart has no SAVE to say' });
    expect(say('fan', { ...DATA, inventory: '[]' })).toEqual({ ok: false, error: 'Fan isn\'t in their book' });
  });
});

describe('through the socket', () => {
  it('a player casts: the pool paid, a line in the log; refused, told why; the GM for a player', async () => {
    const db = await makeTestDb();
    // dice_rolls is each test's own (helpers/testDb.js).
    await run(db, `CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT,
      players_history TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)`);
    const ID = 'sys_arcanecasting123';
    const def = JSON.stringify(ARCANE);
    await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Arcane', def, def]);
    await new Promise((resolve) => runtime.load(db, resolve));
    await run(db, 'INSERT INTO global_settings (key, value) VALUES (\'game_system\', ?)', [ID]);
    await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (\'wren\', ?, ?, 0)', [ID, JSON.stringify({ ...WREN, [WORN_KEY]: {} })]);
    const told = [];
    let connection;
    socketsFactory({ on: (e, cb) => { if (e === 'connection') connection = cb; }, emit: (event, data) => told.push({ event, data }), to: () => ({ emit: () => {} }) },
      db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
    const join = async (who, identity) => {
      const handlers = {};
      const heard = [];
      connection({ id: `cast-${who}`, on: (e, fn) => { handlers[e] = fn; }, emit: (event, data) => heard.push({ event, data }), broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
      handlers.identify(identity);
      await drain(db);
      return { handlers, heard };
    };
    const stored = async () => JSON.parse((await get(db, 'SELECT data FROM character_sheets WHERE username = ?', ['wren'])).data);
    const lines = async () => (await all(db, 'SELECT historyString FROM dice_rolls ORDER BY id')).map((r) => r.historyString);
    const wren = await join('wren', 'wren');
    // Hex, through the Warlock, is ready without preparing.
    const answers = [];
    wren.handlers.castFromPool({ item: 'hex', feature: 'mana' }, (a) => answers.push(a));
    await until(() => answers.length === 1, { label: 'the cast answered' });
    // Answered once the line is in the log (9d3c), for the sheet to roll its DAMAGE after it.
    expect(answers).toEqual([{ ok: true, above: 0 }]);
    expect(await lines()).toEqual(['Wren cast HEX · 1 MANA']);
    expect((await stored())[POOLS_KEY]).toEqual({ mana: 1 });
    expect(told.find((e) => e.event === 'diceRollBroadcast').data).toMatchObject({ historyString: 'Wren cast HEX · 1 MANA', quiet: true, total: 0 });
    // Not prepared: refused, nothing logged.
    wren.handlers.castFromPool({ item: 'shield', feature: 'spellcasting', level: 1 }, (a) => answers.push(a));
    await until(() => answers.length === 2, { label: 'refused' });
    expect(answers[1]).toEqual({ ok: false, error: 'Shield isn\'t prepared' });
    expect(wren.heard.find((e) => e.event === 'choicesRefused').data).toEqual({ error: 'Shield isn\'t prepared' });
    // The GM casts it for her: any spell of her book.
    const GM = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');
    const gm = await join('gm', { userName: 'gm', isAdmin: true, token: GM });
    gm.handlers.castFromPool({ item: 'shield', feature: 'spellcasting', level: 1, username: 'wren' });
    await until(async () => (await lines()).length === 2, { label: 'the GM\'s cast logged' });
    expect((await lines())[1]).toBe('Wren cast SHIELD · SPELL SLOTS at 1st level');
    expect((await stored())[POOLS_KEY]).toEqual({ mana: 1, spellcasting: { 1: 1 } });
  });
});
