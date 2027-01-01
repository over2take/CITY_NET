/**
 * A condition's number read as @value (8d1b3; approved mockup docs/mockups/condition-number.html, answer A): its modifiers on
 * stats and formulas read it (SPEED −5 × @value), and ALL ROLLS may say it as formula text on a condition with a number (−2 ×
 * @value); the number kept on the sheet beside the ids, and handed to every roll.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createRequire } from 'module';
import { makeTestDb, get, run } from './helpers/testDb.js';
import { drain, untilValue } from './helpers/until.js';

process.env.DICE_ANIM_MS = '0';
const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { conditionsOf } = require_('../systemBuilder/conditions');
const { CONDITIONS_KEY, CONDITION_VALUES_KEY, overlayOf } = require_('../systemBuilder/choices');
const { termsOf } = require_('../systemBuilder/tableRolls');
const { onTokenWhole } = require_('../tokens/conditions');
const { valuesToKeep, syncConditionsOnSheet } = require_('../sheets/conditionsOnSheet');
const runtime = require_('../systemBuilder/runtime');
const socketsFactory = (await import('../sockets/index.js')).default;

const TIRED = {
  format: 1, name: 'Tired', core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'speed', label: 'Speed' }, { id: 'value', label: 'Value' }, { id: 'fight', label: 'Fight' }] }],
  derived: [{ id: 'dash', label: 'Dash', formula: '@speed * 2' }],
  rolls: [{ id: 'brawl', label: 'Brawl', dice: [{ count: '1', sides: 6 }], add: '@this', by: ['fight'] }],
  conditions: {
    exhaustion: { name: 'Exhaustion', short: 'EXH', applied: true, ends: 'number', number: { start: 2, most: 6 },
      modifiers: [{ target: 'all_rolls', amount: '-2 * @value' }, { target: 'speed', amount: '-5 * @value' }] },
    frightened: { name: 'Frightened', short: 'FRI', ends: 'number', number: { start: 2, most: 4 }, modifiers: [{ target: 'all_rolls', amount: '0 - @value' }] },
    // No number: @value is the sheet's own Value stat.
    hasty: { name: 'Hasty', applied: true, modifiers: [{ target: 'speed', amount: '@value' }] },
    // Its number and the sheet's own numbers, read together.
    shaken: { name: 'Shaken', short: 'SHK', applied: true, ends: 'number', number: { most: 3 },
      modifiers: [{ target: 'all_rolls', amount: '0 - @value * @fight' }, { target: 'speed', amount: '0 - @value * @fight' }] },
  },
};
const OFFERED = conditionsOf(TIRED);

describe('the checks', () => {
  const problems = (c) => checkDefinition({ ...TIRED, conditions: { x: { name: 'X', ...c } } }).problems;
  it('ALL ROLLS takes formula text on a condition with a number; a whole number elsewhere, as before', () => {
    expect(checkDefinition(TIRED).problems).toEqual([]);
    const numbered = { ends: 'number', number: { most: 4 } };
    expect(problems({ ...numbered, modifiers: [{ target: 'all_rolls', amount: '@value *' }] }).map((p) => p.where)).toEqual(['condition x, modifier 1, amount']);
    expect(problems({ ...numbered, modifiers: [{ target: 'all_rolls', amount: ' ' }] })).toEqual([{ where: 'condition x, modifier 1, amount', message: 'A number, or formula text' }]);
    expect(problems({ ...numbered, modifiers: [{ target: 'all_rolls', amount: -1 }] })).toEqual([]);
    expect(problems({ ...numbered, modifiers: [{ target: 'all_rolls', amount: 1.5 }] })).toEqual([{ where: 'condition x, modifier 1, amount', message: 'A whole number from -99 to 99, not 0' }]);
    expect(problems({ modifiers: [{ target: 'all_rolls', amount: '-@value' }] })).toEqual([{ where: 'condition x, modifier 1, amount', message: 'A whole number from -99 to 99, not 0' }]);
  });
});

describe('on a roll', () => {
  it('the token\'s conditions whole, in the game\'s order, each with a number carrying it (its PUT ON AT kept without one)', () => {
    expect(onTokenWhole(OFFERED, [{ id: 'hasty' }, { id: 'exhaustion', value: 3 }, { id: 'frightened' }, { id: 'gone' }]).map((c) => [c.id, c.value]))
      .toEqual([['frightened', 2], ['exhaustion', 3], ['hasty', undefined]]);
  });

  it('ALL ROLLS as a formula: worked out with @value and the sheet, rounded; 0 says nothing; none on one with no number', () => {
    const whole = (list) => onTokenWhole(OFFERED, list);
    expect(termsOf(whole([{ id: 'exhaustion', value: 3 }, { id: 'frightened', value: 1 }]))).toEqual([{ label: 'FRI', amount: -1 }, { label: 'EXH', amount: -6 }]);
    // No number handed in: its PUT ON AT.
    expect(termsOf(OFFERED.filter((c) => c.id === 'frightened'))).toEqual([{ label: 'FRI', amount: -2 }]);
    const reading = [{ id: 'r', short: 'R', number: { start: 1 }, value: 2, modifiers: [{ target: 'all_rolls', amount: '@value * @fight / 4' }, { target: 'all_rolls', amount: '@value - 2' }, { target: 'all_rolls', amount: '@value *' }] }];
    expect(termsOf(reading, { fight: 3 })).toEqual([{ label: 'R', amount: 2 }]);
    expect(termsOf([{ id: 'p', short: 'P', modifiers: [{ target: 'all_rolls', amount: '-1' }, { target: 'all_rolls', amount: -1 }] }])).toEqual([{ label: 'P', amount: -1 }]);
  });
});

describe('on the sheet', () => {
  it('each number kept beside the ids, sorted by id; none with the table\'s switch off', () => {
    expect(valuesToKeep('[{"id":"frightened","value":2},{"id":"hasty"},{"id":"exhaustion","value":3}]', true)).toStrictEqual({ exhaustion: 3, frightened: 2 });
    expect(valuesToKeep('[{"id":"exhaustion","value":3}]', false)).toEqual({});
  });

  it('a modifier reads its number as @value, or its PUT ON AT; one with no number reads the sheet\'s own', () => {
    const at = (values) => overlayOf(TIRED, { speed: 30, value: 4, [CONDITIONS_KEY]: ['exhaustion'], ...(values ? { [CONDITION_VALUES_KEY]: values } : {}) }).sheet.speed;
    expect(at({ exhaustion: 3 })).toBe(15);
    expect(at(null)).toBe(20);
    expect(at({ exhaustion: 0 })).toBe(20);
    expect(overlayOf(TIRED, { speed: 30, fight: 3, [CONDITIONS_KEY]: ['shaken'], [CONDITION_VALUES_KEY]: { shaken: 2 } }).sheet.speed).toBe(24);
    expect(overlayOf(TIRED, { speed: 30, value: 4, [CONDITIONS_KEY]: ['hasty'], [CONDITION_VALUES_KEY]: { hasty: 9 } }).sheet.speed).toBe(34);
  });

  let db;
  const io = { emit: vi.fn() };
  const ID = 'sys_tiredvaluetired01';
  const sheet = async () => JSON.parse((await get(db, "SELECT data FROM character_sheets WHERE username = 'mira'")).data);
  beforeEach(async () => {
    db = await makeTestDb();
    io.emit.mockClear();
    const def = JSON.stringify(TIRED);
    await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Tired', def, def]);
    await new Promise((resolve) => runtime.load(db, resolve));
    await run(db, 'INSERT INTO global_settings (key, value) VALUES (\'game_system\', ?)', [ID]);
    await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (\'mira\', ?, ?, 0)', [ID, JSON.stringify({ name: 'Mira', speed: 30, fight: 2 })]);
    await run(db, "INSERT INTO locations (name, x, y, z, shape, owner, conditions) VALUES ('MIRA', 0, 0, 0, 'rhombus', 'mira', '[]')");
  });
  const onToken = (list) => run(db, "UPDATE locations SET conditions = ? WHERE owner = 'mira'", [JSON.stringify(list)]);

  it('the number written with the ids, Speed and what reads it worked out; the number alone changing, again; off, gone', async () => {
    await onToken([{ id: 'exhaustion', value: 2 }]);
    await syncConditionsOnSheet(db, { username: 'mira', io, runtime });
    expect((await sheet())[CONDITION_VALUES_KEY]).toEqual({ exhaustion: 2 });
    expect((await sheet()).dash).toBe(40);
    await onToken([{ id: 'exhaustion', value: 4 }]);
    await syncConditionsOnSheet(db, { username: 'mira', io, runtime });
    expect((await sheet()).dash).toBe(20);
    expect(io.emit).toHaveBeenCalledTimes(2);
    // Nothing changed: nothing written, nothing told.
    await syncConditionsOnSheet(db, { username: 'mira', io, runtime });
    expect(io.emit).toHaveBeenCalledTimes(2);
    await onToken([]);
    await syncConditionsOnSheet(db, { username: 'mira', io, runtime });
    expect(await sheet()).not.toHaveProperty(CONDITION_VALUES_KEY);
    expect((await sheet()).dash).toBe(60);
  });

  it('a roll from the sheet adds ALL ROLLS at the token\'s number', async () => {
    await run(db, `CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT,
      players_history TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)`);
    await onToken([{ id: 'exhaustion', value: 3 }, { id: 'shaken', value: 2 }]);
    const emitted = [];
    let connection;
    socketsFactory({ on: (e, cb) => { if (e === 'connection') connection = cb; }, emit: (event, data) => emitted.push({ event, data }), to: () => ({ emit: () => {} }) },
      db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
    const handlers = {};
    connection({ id: 's-mira', on: (e, fn) => { handlers[e] = fn; }, emit: (event, data) => { if (event === 'diceRollBroadcast') emitted.push({ event, data }); },
      broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
    handlers.identify('mira');
    await drain(db);
    handlers.requestSheetRoll({ fieldId: 'fight' });
    const roll = await untilValue(() => emitted.find((e) => e.event === 'diceRollBroadcast'), Boolean, { label: 'a roll' });
    expect(roll.data.historyString).toMatch(/^Mira rolled Brawl \(Fight\) \[\d \+ 2 - 6 \(EXH\) - 4 \(SHK\) = -?\d+\]$/);
  });
});
