import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'module';
import { makeTestDb, run, get } from './helpers/testDb.js';
import { drain, until } from './helpers/until.js';

/**
 * Spells prepared (9d3a2; approved mockup docs/mockups/spells-at-the-table.html, 2026-12-09, all recommended, and the user's
 * calls of 2026-12-08: just PREPARE / UNPREPARE, never worn; changed at any time, the GM judging): a spell of a type of spells
 * waits in the book until PREPARED, using the type's slot; a cantrip, and one known through a class that doesn't prepare
 * (answer 2A), are always ready. Only the GM prepares past the count.
 */

const require_ = createRequire(import.meta.url);
const { itemAction, itemsShown, itemsOwned, workingItems, slotUsed, spellOf, alwaysReady, classesHeld, classPrepares, WORN_KEY } = require_('../systemBuilder/items');
const { PICKS_KEY, valueOn, workedOf } = require_('../systemBuilder/choices');
const runtime = require_('../systemBuilder/runtime');
const socketsFactory = require_('../sockets/index.js');

const pool = (more = {}) => ({ name: 'SPELL SLOTS', shape: 'level', levels: { 1: '2' }, refill: { rests: ['long_rest'] }, ...more });
const SPELLS = { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', prepared: 'prepared', columns: [
  { id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'classes', label: 'CLASSES', kind: 'classes' },
] };
const spell = (id, label, level, classes) => ({ id, label, type: 'spells', values: { ...(level === undefined ? {} : { level }), classes } });
const ARCANE = {
  format: 1, name: 'Arcane', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'int', label: 'Intellect' }] }],
  rests: { long_rest: { name: 'Long rest' } },
  choices: [
    { id: 'classes', one: 'Class', many: 'Classes', levelled: true, again: true, options: [
      { id: 'wizard', label: 'Wizard', features: [{ id: 'spellcasting', label: 'Spellcasting', pool: pool({ prepares: true }) }] },
      { id: 'warlock', label: 'Warlock', features: [{ id: 'pact', label: 'Pact Magic', pool: pool({ name: 'PACT MAGIC' }) }] },
      { id: 'sorcerer', label: 'Sorcerer' },
    ] },
    { id: 'feats', one: 'Feat', many: 'Feats', options: [{ id: 'tough', label: 'Tough', features: [{ id: 'tough_f', label: 'Tough', pool: pool({ prepares: true }) }] }] },
  ],
  items: {
    slots: [{ id: 'prepared', label: 'PREPARED', count: '@int' }, { id: 'attuned', label: 'ATTUNED', count: 1 }],
    types: [SPELLS, { id: 'gear', label: 'GEAR', columns: [] }],
    list: [
      spell('fire_bolt', 'Fire Bolt', 0, ['wizard']),
      spell('magic_missile', 'Magic Missile', 1, ['wizard', 'sorcerer']),
      spell('shield', 'Shield', 1, ['wizard']),
      spell('hex', 'Hex', 1, ['warlock']),
      spell('counterspell', 'Counterspell', 3, ['wizard', 'warlock']),
      spell('blur', 'Blur', undefined, ['sorcerer']),
      { id: 'ring', label: 'Ring', type: 'gear', needs: 'attuned' },
    ],
  },
};
const line = (name, carry = 'stowed') => ({ name, qty: 1, enc: '', bundled: false, carry, location: '' });
const BOOK = JSON.stringify(['Fire Bolt', 'Magic Missile', 'Shield', 'Hex', 'Counterspell', 'Blur'].map((n) => line(n)).concat([line('Ring', 'readied')]));
const WREN = { int: 2, inventory: BOOK, [PICKS_KEY]: { classes: [{ option: 'wizard', level: 3 }, { option: 'warlock', level: 1 }] } };
const byId = (id) => ARCANE.items.list.find((i) => i.id === id);
const read = (data) => (text) => valueOn(ARCANE, data, text);
const act = (data, action, gm = false) => itemAction(ARCANE, data, action, { gm, readValue: read(data) });
const prepared = (data, ...ids) => ids.reduce((d, id) => { const done = act(d, { kind: 'attune', item: id }); if (!done.ok) throw new Error(done.error); return done.data; }, data);

describe('a spell, read', () => {
  it('its type, LEVEL (unsaid: 1), CLASSES and the slot it is prepared in; a cantrip none', () => {
    expect(spellOf(ARCANE, byId('shield'))).toMatchObject({ level: 1, classes: ['wizard'], slot: 'prepared' });
    expect(spellOf(ARCANE, byId('fire_bolt'))).toMatchObject({ level: 0, slot: null });
    expect(spellOf(ARCANE, byId('blur'))).toMatchObject({ level: 1, slot: 'prepared' });
    expect(spellOf(ARCANE, { ...byId('shield'), values: { level: 2.5 } })).toMatchObject({ level: 1, classes: [] });
    expect(spellOf(ARCANE, { ...byId('shield'), values: { level: -1 } })).toMatchObject({ level: 1, slot: 'prepared' });
    expect(spellOf(ARCANE, { ...byId('shield'), values: undefined })).toMatchObject({ level: 1, classes: [] });
    expect(spellOf(ARCANE, byId('ring'))).toBeNull();
    // A type that isn't cast from the pools, or one with no slot to prepare in.
    const plain = { ...ARCANE, items: { ...ARCANE.items, types: [{ ...SPELLS, cast: undefined }] } };
    expect(spellOf(plain, byId('shield'))).toBeNull();
    const noSlot = { ...ARCANE, items: { ...ARCANE.items, types: [{ ...SPELLS, prepared: undefined }] } };
    expect(spellOf(noSlot, byId('shield')).slot).toBeNull();
    expect(spellOf({ ...ARCANE, items: { list: ARCANE.items.list } }, byId('shield'))).toBeNull();
  });

  it('the classes held: picks on the lists with levels, as stored', () => {
    expect([...classesHeld(ARCANE, WREN)]).toEqual(['wizard', 'warlock']);
    expect([...classesHeld(ARCANE, { [PICKS_KEY]: { feats: [{ option: 'tough' }], classes: [{ option: 'sorcerer' }, { nope: 1 }, 'x'] } })]).toEqual(['sorcerer']);
    expect(classesHeld(ARCANE, {}).size).toBe(0);
    expect(classesHeld(ARCANE, null).size).toBe(0);
  });

  it('a class prepares where one of its pools says so; a feat\'s doesn\'t make it a class', () => {
    expect(classPrepares(ARCANE, 'wizard')).toBe(true);
    expect(classPrepares(ARCANE, 'warlock')).toBe(false);
    expect(classPrepares(ARCANE, 'sorcerer')).toBe(false);
    expect(classPrepares(ARCANE, 'tough')).toBe(false);
  });
});

describe('always ready (answer 2A)', () => {
  const ready = (id, data = WREN) => alwaysReady(ARCANE, data, spellOf(ARCANE, byId(id)));
  it('a cantrip; one known through a class that doesn\'t prepare; else it waits', () => {
    expect(ready('fire_bolt')).toBe(true);
    expect(ready('hex')).toBe(true);
    expect(ready('counterspell')).toBe(true);
    expect(ready('shield')).toBe(false);
    expect(ready('magic_missile')).toBe(false);
    // Of none of their classes (the GM gave it): it waits.
    expect(ready('blur')).toBe(false);
    // A Wizard alone: Counterspell waits.
    expect(ready('counterspell', { ...WREN, [PICKS_KEY]: { classes: [{ option: 'wizard', level: 3 }] } })).toBe(false);
    // A Sorcerer, who prepares nothing: Magic Missile and Blur are ready.
    const sorcerer = { [PICKS_KEY]: { classes: [{ option: 'sorcerer', level: 1 }] } };
    expect(ready('magic_missile', sorcerer)).toBe(true);
    expect(ready('blur', sorcerer)).toBe(true);
  });
});

describe('PREPARE and UNPREPARE', () => {
  it('prepared without wearing it, then counted against PREPARED; UNPREPARE frees it', () => {
    const one = act(WREN, { kind: 'attune', item: 'shield' });
    expect(one.ok).toBe(true);
    expect(one.data[WORN_KEY]).toEqual({ shield: { attuned: true } });
    expect(slotUsed(ARCANE, one.data, 'prepared')).toBe(1);
    expect(act(one.data, { kind: 'attune', item: 'shield' }).error).toBe('Shield is prepared already');
    const back = act(one.data, { kind: 'end', item: 'shield' });
    expect(back.data[WORN_KEY]).toBeUndefined();
    expect(act(WREN, { kind: 'end', item: 'shield' }).error).toBe('Shield isn\'t prepared');
  });

  it('never worn', () => {
    expect(act(WREN, { kind: 'wear', item: 'shield' }).error).toBe('Shield is a spell: it is prepared, never worn');
    expect(act(WREN, { kind: 'takeOff', item: 'fire_bolt' }).error).toBe('Fire Bolt is a spell: it is prepared, never worn');
  });

  it('nothing to prepare where it is always ready', () => {
    expect(act(WREN, { kind: 'attune', item: 'fire_bolt' }).error).toBe('Fire Bolt is always ready: nothing to prepare');
    expect(act(WREN, { kind: 'attune', item: 'hex' }).error).toBe('Hex is always ready: nothing to prepare');
  });

  it('only one in the book: a readied or stowed line of its name', () => {
    const stashed = { ...WREN, inventory: JSON.stringify([line('Shield', 'stash')]) };
    expect(act(stashed, { kind: 'attune', item: 'shield' }).error).toBe('Shield isn\'t in their book: a line of their gear, readied or stowed');
  });

  it('up to the count its formula reads (@int: 2), then only the GM\'s ANYWAY', () => {
    const two = prepared(WREN, 'shield', 'magic_missile');
    expect(act(two, { kind: 'attune', item: 'blur' }).error).toBe('No PREPARED free: unprepare one first, or ask your GM');
    const anyway = act(two, { kind: 'attune', item: 'blur' }, true);
    expect(anyway.data[WORN_KEY].blur).toEqual({ attuned: true, anyway: true });
    expect(slotUsed(ARCANE, anyway.data, 'prepared')).toBe(3);
    // A higher Intellect, room for one more.
    expect(act({ ...two, int: 3 }, { kind: 'attune', item: 'blur' }).ok).toBe(true);
  });

  it('a slot\'s own items still count, and still need wearing', () => {
    const ring = act(WREN, { kind: 'wear', item: 'ring' });
    expect(act(ring.data, { kind: 'attune', item: 'ring' }).ok).toBe(true);
    expect(slotUsed(ARCANE, act(ring.data, { kind: 'attune', item: 'ring' }).data, 'attuned')).toBe(1);
  });
});

describe('what works, and what the sheet is told', () => {
  it('ready and prepared spells work; one waiting in the book doesn\'t', () => {
    const data = prepared(WREN, 'shield');
    expect(workingItems(ARCANE, data).map((i) => i.id)).toEqual(['fire_bolt', 'shield', 'hex', 'counterspell']);
    // Stashed, out of the book: nothing works, ready or prepared.
    const stashed = { ...data, inventory: JSON.stringify([line('Fire Bolt', 'stash'), line('Shield', 'stash')]) };
    expect(workingItems(ARCANE, stashed)).toEqual([]);
    expect(Object.keys(itemsOwned(ARCANE, data)).filter((k) => /^has:(shield|magic_missile|blur)$/.test(k))).toEqual(['has:shield']);
  });

  it('each spell as a spell: the slot it needs, or carried where ready; prepared; working', () => {
    const shown = itemsShown(ARCANE, prepared(WREN, 'shield'), read(WREN));
    expect(shown.items.filter((i) => i.spell)).toEqual([
      { id: 'fire_bolt', needs: 'carried', spell: true, ready: true, working: true },
      { id: 'magic_missile', needs: 'prepared', spell: true },
      { id: 'shield', needs: 'prepared', spell: true, attuned: true, working: true },
      { id: 'hex', needs: 'carried', spell: true, ready: true, working: true },
      { id: 'counterspell', needs: 'carried', spell: true, ready: true, working: true },
      { id: 'blur', needs: 'prepared', spell: true },
    ]);
    expect(shown.slots.find((s) => s.id === 'prepared')).toEqual({ id: 'prepared', count: 2, standard: 2, used: 1 });
    expect(shown.items.find((i) => i.id === 'ring')).toEqual({ id: 'ring', needs: 'attuned' });
  });

  it('a spell made ready later keeps no stale ATTUNED on the sheet', () => {
    const data = prepared(WREN, 'shield', 'magic_missile');
    const sorcerer = { ...data, [PICKS_KEY]: { classes: [{ option: 'sorcerer', level: 1 }] } };
    expect(itemsShown(ARCANE, sorcerer, read(sorcerer)).items.find((i) => i.id === 'magic_missile')).toEqual({ id: 'magic_missile', needs: 'carried', spell: true, ready: true, working: true });
    expect(sorcerer[WORN_KEY].magic_missile).toEqual({ attuned: true });
    expect(workedOf(ARCANE, data).items.find((i) => i.id === 'shield')).toEqual({ id: 'shield', needs: 'prepared', spell: true, attuned: true, working: true });
  });

  it('the sheet\'s picks key is choices.js\'s own', () => {
    expect(PICKS_KEY).toBe('_choices');
  });
});

describe('through the socket', () => {
  it('a player prepares their own, to the count, then is told why not', async () => {
    const db = await makeTestDb();
    const ID = 'sys_arcanespells1234';
    const def = JSON.stringify(ARCANE);
    await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Arcane', def, def]);
    await new Promise((resolve) => runtime.load(db, resolve));
    await run(db, 'INSERT INTO global_settings (key, value) VALUES (\'game_system\', ?)', [ID]);
    await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (\'wren\', ?, ?, 0)', [ID, JSON.stringify({ name: 'Wren', ...WREN })]);
    let connection;
    socketsFactory({ on: (e, cb) => { if (e === 'connection') connection = cb; }, emit: () => {}, to: () => ({ emit: () => {} }) },
      db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
    const handlers = {};
    const heard = [];
    connection({ id: 'spells-wren', on: (e, fn) => { handlers[e] = fn; }, emit: (event, data) => heard.push({ event, data }), broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
    handlers.identify('wren');
    await drain(db);
    const stored = async () => JSON.parse((await get(db, 'SELECT data FROM character_sheets WHERE username = ?', ['wren'])).data);
    handlers.itemAction({ kind: 'attune', item: 'shield' });
    await until(async () => (await stored())[WORN_KEY]?.shield?.attuned === true, { label: 'Shield prepared' });
    handlers.itemAction({ kind: 'attune', item: 'magic_missile' });
    await until(async () => (await stored())[WORN_KEY]?.magic_missile?.attuned === true, { label: 'Magic Missile prepared' });
    handlers.itemAction({ kind: 'attune', item: 'blur' });
    await until(() => heard.some((e) => e.event === 'choicesRefused'), { label: 'refused' });
    expect(heard.find((e) => e.event === 'choicesRefused').data.error).toBe('No PREPARED free: unprepare one first, or ask your GM');
    expect((await stored())._worked.slots.find((s) => s.id === 'prepared')).toEqual({ id: 'prepared', count: 2, standard: 2, used: 2 });
  });
});
