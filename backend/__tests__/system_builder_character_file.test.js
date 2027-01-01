import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * A character as a file (Phase 9; approved mockup docs/mockups/dead-characters.html, section 4): the whole sheet at the level
 * they are, fully rested, without what is the table's; read back unchanged, and only as the shapes a sheet holds.
 */

const require_ = createRequire(import.meta.url);
const { WRENKEEP, WREN } = require_('./fixtures/wrenKeep');
const { checkDefinition } = require_('../systemBuilder/definition');
const { FORMAT, VERSION, MOST, SEAT_KEYS, TABLE_KEYS, OWN_KEYS, ownOnly, buildFile, isFile, readFile, fileName } = require_('../systemBuilder/characterFile');
const { OCCUPANCY_FIELDS } = require_('../sheets/vehicleState');

const SYSTEM = { id: 'sys_wrenkeep', origin: 'sys_first', name: 'Wrenkeep', version: 7 };
const TOKEN = { current: 9, max: 38, temp: 5, melee: 15, ranged: null, conditions: [{ id: 'sapped' }], down: false };
const build = (over = {}, def = WRENKEEP) => buildFile(def, { system: SYSTEM, data: WREN, token: TOKEN, money: ['120 gp'], who: 'kes', saved: '2026-12-22T10:00:00.000Z', ...over });
const copy = (v) => JSON.parse(JSON.stringify(v));

describe('the fixture', () => {
  it('is a game that publishes', () => { expect(checkDefinition(WRENKEEP)).toEqual({ problems: [] }); });
});

describe('what is in the file', () => {
  it('is them, rested, at the level they are', () => {
    const { ok, file, name, is } = build();
    expect(ok).toBe(true);
    expect([name, is]).toEqual(['Wren', 'SOLDIER 4']);
    expect(file[FORMAT]).toBe(VERSION);
    expect(file).toMatchObject({ system: SYSTEM, saved: '2026-12-22T10:00:00.000Z', name: 'Wren', health: { max: 38 }, armor: { melee: 15, ranged: null }, money: ['120 gp'] });
    expect(file.sheet).toMatchObject({ might: 14, fatigue: 0, resolve: 6, notes: 'Owes Sam a drink', _choices: WREN._choices, _uses: { second_wind: 0 }, _xp: 700 });
    // None kept is all of it.
    expect(file.sheet).not.toHaveProperty('_luck');
  });

  it('leaves a number that only counts rests, but fills one that has a maximum however many rests it takes, and sets one a rest sets', () => {
    expect(build().file.sheet.days).toBe(12);
    expect(build({ data: { ...WREN, resolve_max: 40 } }).file.sheet.resolve).toBe(40);
    const set = { ...WRENKEEP, rests: { ...WRENKEEP.rests, long_rest: { refills: [{ what: 'days', how: 'to', amount: '20' }] } } };
    expect(build({}, set).file.sheet.days).toBe(20);
  });

  it('keeps their marks, no rest rolled for them', () => {
    const used = { ...WRENKEEP, core: { ...WRENKEEP.core, advancement: ['use'] }, improve: { at: 'long_rest', roll: 'd100', over: '0', gain: '5' } };
    expect(checkDefinition(used).problems).toEqual([]);
    expect(build({}, used).file.sheet).toMatchObject({ might: 14, _marks: { might: true } });
  });

  it('holds every key the builder keeps on a sheet, as the character\'s or as the table\'s', () => {
    const known = new Set([...Object.keys(OWN_KEYS), ...TABLE_KEYS]);
    const kept = ['../systemBuilder', '../sheets'].flatMap((dir) => {
      const at = path.resolve(__dirname, dir);
      return readdirSync(at).filter((f) => f.endsWith('.js')).flatMap((f) => [...readFileSync(path.join(at, f), 'utf8').matchAll(/^const [A-Z_]*KEY = '(_[a-z_]+)'/gm)].map((m) => m[1]));
    });
    expect(kept.length).toBeGreaterThan(20);
    expect([...new Set(kept)].filter((k) => !known.has(k))).toEqual([]);
  });

  it('is nothing of the table: the turn, a called rest, conditions, a seat, how the picture is drawn', () => {
    const keys = Object.keys(build({ data: { ...WREN, _worked: {}, _token_max: { token: 3, amount: 3 } } }).file.sheet);
    for (const k of [...TABLE_KEYS, ...SEAT_KEYS, 'portrait_shadow_filter', 'hp', 'hp_max']) expect(keys, k).not.toContain(k);
    expect([...SEAT_KEYS].sort()).toEqual([...OCCUPANCY_FIELDS].sort());
  });

  it('keeps the gear, each line with everything it has', () => {
    expect(JSON.parse(build().file.sheet.inventory)).toEqual(JSON.parse(WREN.inventory));
  });

  it('changes nothing at the table', () => {
    const before = copy(WREN);
    build();
    expect(WREN).toEqual(before);
  });

  it('with no token has no health or armor; a finished one only', () => {
    const { file, rows } = build({ token: null, money: [] });
    for (const k of ['health', 'armor', 'money']) expect(file).not.toHaveProperty(k);
    expect(rows.map((r) => r.label)).not.toContain('HP');
    expect(build({ data: { ...WREN, _creating: { step: 'who' } } }, { ...WRENKEEP, creation: { on: true } })).toEqual({ ok: false, error: 'Finish making them first' });
    expect(build({ data: { ...WREN, name: '  ' } }).name).toBe('kes');
  });
});

describe('what the window compares', () => {
  it('only what differs: health, what rests refill, conditions and money', () => {
    expect(build().rows).toEqual([
      { label: 'HP', now: '9', file: '38' },
      { label: 'TEMP', now: '5', file: '0' },
      { label: 'Resolve', now: '1', file: '6' },
      { label: 'Second Wind uses', now: '0', file: '2' },
      { label: 'Fatigue', now: '3', file: '0' },
      { label: 'LUCK', now: '1', file: '3' },
      { label: 'CONDITIONS', now: 'Sapped', file: 'NONE' },
      { label: 'MONEY', now: '120 gp', file: 'WRITTEN DOWN, NOT PAID IN' },
    ]);
  });
  it('says a character who is down is up in the file, and nothing of one already rested', () => {
    expect(build({ token: { ...TOKEN, down: true } }).rows).toContainEqual({ label: 'DOWN', now: 'YES', file: 'NO' });
    const rested = build().file;
    expect(build({ data: rested.sheet, token: { current: 38, max: 38, temp: 0, melee: 15, ranged: null, conditions: [] }, money: [] }).rows).toEqual([]);
  });
});

describe('read back', () => {
  const read = (file, system = SYSTEM) => readFile(WRENKEEP, file, system);

  it('is the same character, and saved again the same file', () => {
    const { file } = build();
    const back = read(copy(file));
    expect(back).toMatchObject({ ok: true, name: 'Wren', is: 'SOLDIER 4', sheet: file.sheet, max: 38, armor: { melee: 15, ranged: null }, money: ['120 gp'], items: 2, version: 7 });
    expect(build({ data: back.sheet, token: { ...TOKEN, current: 38, temp: 0, conditions: [] } }).file).toEqual(file);
  });

  it('in the same game: by its id, where it came from, or its name', () => {
    const { file } = build();
    expect(read(file, { ...SYSTEM, id: 'other', name: 'Renamed' }).ok).toBe(true);
    expect(read(file, { id: 'x', origin: 'sys_wrenkeep', name: 'Renamed' }).ok).toBe(true);
    expect(read(file, { id: 'x', origin: 'y', name: ' WRENKEEP ' }).ok).toBe(true);
    expect(read(file, { id: 'x', origin: 'y', name: 'Hearth' })).toEqual({ ok: false, error: 'That character is from WRENKEEP. This table plays HEARTH' });
    expect(read({ ...file, system: null }, { id: 'x', origin: 'y', name: 'Hearth' }).error).toBe('That character is from another game. This table plays HEARTH');
  });

  it('refuses what is not a character, a newer kind, one too big', () => {
    expect(isFile({ name: 'Wren' })).toBe(false);
    for (const bad of [null, 'x', [], { name: 'Wren' }]) expect(read(bad).error, JSON.stringify(bad)).toBe('That isn\'t a CITY_NET character');
    const { file } = build();
    expect(read({ ...file, [FORMAT]: 2 }).error).toBe('That character was saved by a newer CITY_NET');
    expect(read({ ...file, sheet: [] }).error).toBe('That file has no character in it');
    expect(read({ ...file, sheet: { notes: 'x'.repeat(MOST) } }).error).toBe('That file is too big to be a character');
  });

  it('takes only the shapes a sheet holds from a file edited by hand', () => {
    const { file } = build();
    const odd = { ...file, health: { max: 'lots' }, armor: { melee: 500 }, money: [3, 'y'.repeat(100)], sheet: {
      ...file.sheet, _turn: { fight: true }, in_vehicle: 'Tank', hp: 999, _choices: 'x', _xp: '5', _luck: 1.5, _made_up: 1, notes: { a: 1 }, might: 18, inventory: '[{"name":"Rope"},{"qty":1},7]', _creating: { step: 'who' },
    } };
    const back = readFile({ ...WRENKEEP, creation: { on: true } }, odd, SYSTEM);
    expect([back.max, back.armor, back.items]).toEqual([null, null, 1]);
    expect(back.money).toEqual(['y'.repeat(60)]);
    expect(back.sheet.might).toBe(18);
    expect(JSON.parse(back.sheet.inventory)).toEqual([{ name: 'Rope' }]);
    for (const k of ['_turn', 'in_vehicle', 'hp', '_choices', '_xp', '_luck', '_made_up', 'notes', '_creating']) expect(back.sheet, k).not.toHaveProperty(k);
    expect(Object.getPrototypeOf(ownOnly(WRENKEEP, JSON.parse('{"__proto__": {"x": 1}, "might": 3}')))).toBe(Object.prototype);
  });
});

describe('its name', () => {
  it('is theirs, safe on any computer', () => {
    expect(fileName('Wren')).toBe('wren.json');
    expect(fileName('Zoë "The Knife" O\'Hara/2')).toBe('zoe-the-knife-o-hara-2.json');
    expect(fileName('   ')).toBe('character.json');
  });
});
