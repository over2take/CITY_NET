import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createRequire } from 'module';
import { makeTestDb, run, get } from './helpers/testDb.js';
import { drain, until } from './helpers/until.js';

/**
 * EXPORT and IMPORT of a whole character at the table (Phase 9, 2026-12-22): saved with their token's health and their money
 * in words, brought in over the character being played and saved again the same; what is the table's stays, and it waits for
 * a fight or a hit. Over the socket, for the player's own, or for the GM anyone's.
 */

const require_ = createRequire(import.meta.url);
const { WRENKEEP, WREN } = require_('./fixtures/wrenKeep');
const { exportCharacter, previewCharacter, importCharacter } = require_('../sheets/characterFile');
const { newCharacter } = require_('../sheets/characterLibrary');
const runtime = require_('../systemBuilder/runtime');
const accounts = require_('../bank/accounts');
const currencies = require_('../bank/currencies');
const { syncTokenMax } = require_('../systemBuilder/tokenMax');
const { syncConditionsOnSheet } = require_('../sheets/conditionsOnSheet');
const { registerCharacterFileHandlers } = require_('../sockets/characterFile');

const ID = 'sys_wrenkeepwrenkeep';
const quiet = { emit: () => {} };
const later = (fn) => new Promise((ok) => fn(ok));
let db;

const install = async (definition) => {
  const text = JSON.stringify(definition);
  await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version, origin) VALUES (?, ?, ?, ?, 3, ?)', [ID, definition.name, text, text, ID]);
  await later((ok) => runtime.load(db, ok));
  await run(db, 'INSERT INTO global_settings (key, value) VALUES (\'game_system\', ?)', [ID]);
};
const player = async (username, data, token = {}) => {
  await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc, portrait_url) VALUES (?, ?, ?, 0, ?)', [username, ID, JSON.stringify(data), `/uploads/${username}.png`]);
  if (token) {
    const t = { hp_current: 20, hp_max: 20, hp_temp: 0, melee_ac: 12, ranged_ac: null, conditions: '[]', ...token };
    await run(db, 'INSERT INTO locations (name, x, y, z, shape, owner, hp_current, hp_max, hp_temp, melee_ac, ranged_ac, conditions) VALUES (?, 0, 0, 0, \'rhombus\', ?, ?, ?, ?, ?, ?, ?)',
      [data.name || username, username, t.hp_current, t.hp_max, t.hp_temp, t.melee_ac, t.ranged_ac, t.conditions]);
  }
};
const sheet = async (username) => JSON.parse((await get(db, 'SELECT data FROM character_sheets WHERE username = ?', [username])).data);
const token = (username) => get(db, 'SELECT * FROM locations WHERE owner = ?', [username]);
const save = (username) => exportCharacter(db, { system: ID, username });
const bring = (username, file, more = {}, io = quiet) => importCharacter(db, io, { system: ID, username, file, ...more });
/** Wren, their feat's 3 already on the token as the table puts it there, and SAPPED: 12 of 38 HP. */
const wren = async () => {
  await player('kes', { ...WREN, _conditions_applied: undefined }, { hp_current: 9, hp_max: 35, hp_temp: 5, melee_ac: 15 });
  await later((ok) => syncTokenMax(db, ID, 'kes', ok));
  await run(db, 'UPDATE locations SET conditions = \'[{"id":"sapped"}]\' WHERE owner = \'kes\'');
  await syncConditionsOnSheet(db, { username: 'kes', io: quiet, runtime });
};
const SAM = { name: 'Sam', might: 8, _choices: { classes: [{ option: 'soldier', level: 1 }], feats: [{ option: 'tough' }] }, _conditions_applied: ['sapped'], in_vehicle: 'Van', vehicle_seat: 'gunner', portrait_shadow_filter: 1 };

beforeEach(async () => {
  db = await makeTestDb();
  await run(db, `CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)`);
  await run(db, `CREATE TABLE IF NOT EXISTS initiative_scene (scene_key TEXT PRIMARY KEY, combat_id INTEGER NOT NULL, combatants TEXT NOT NULL DEFAULT '[]')`);
  await install(WRENKEEP);
});

describe('saved', () => {
  it('with their maximum, their armor, and money in words', async () => {
    await wren();
    await later((ok) => accounts.put(db, 'kes', ID, 120, 5, ok));
    await later((ok) => currencies.put(db, 'kes', ID, 'honor', 2, 0, ok));
    const made = await save('kes');
    expect(made).toMatchObject({ ok: true, filename: 'wren.json', name: 'Wren', is: 'SOLDIER 4' });
    expect(made.file).toMatchObject({ health: { max: 38 }, armor: { melee: 15, ranged: null }, system: { id: ID, origin: ID, name: 'Wrenkeep', version: 3 } });
    expect(made.file.money).toHaveLength(3);
    expect(made.file.money[0]).toMatch(/120/);
    expect(made.file.money[1]).toMatch(/^OWES .*5/);
    expect(made.rows[0]).toEqual({ label: 'HP', now: '12', file: '38' });
  });

  it('put away, the same file as when they were played; and only as their own player\'s', async () => {
    await wren();
    await later((ok) => accounts.put(db, 'kes', ID, 120, 5, ok));
    await later((ok) => currencies.put(db, 'kes', ID, 'honor', 2, 0, ok));
    const made = await save('kes');
    const { id } = await get(db, "SELECT id FROM character_sheets WHERE username = 'kes'");
    expect((await exportCharacter(db, { system: ID, username: 'kes', id })).error).toBe('They are not put away any more');
    expect((await newCharacter(db, quiet, { system: ID, username: 'kes', gm: true })).ok).toBe(true);
    const away = await exportCharacter(db, { system: ID, username: 'kes', id });
    // When it was saved aside.
    const { saved: _a, ...file } = away.file;
    const { saved: _b, ...was } = made.file;
    expect(file).toEqual(was);
    expect(away.rows).toEqual(made.rows);
    expect((await exportCharacter(db, { system: ID, username: 'sam', id })).ok).toBe(false);
    await run(db, 'DELETE FROM character_health');
    expect((await exportCharacter(db, { system: ID, username: 'kes', id })).file.money).toEqual(made.file.money);
  });

  it('with the maximum they have without a condition on them, where it is worked out', async () => {
    const worked = { ...WRENKEEP, levels: { ...WRENKEEP.levels, health: { how: 'formula', formula: '20 + @might' } } };
    await run(db, 'UPDATE custom_systems SET published = ?', [JSON.stringify(worked)]);
    await later((ok) => runtime.load(db, ok));
    await wren();
    await later((ok) => syncTokenMax(db, ID, 'kes', ok));
    // 20 + 14 + their feat's 3, SAPPED taking 2 of their might.
    expect((await token('kes')).hp_max).toBe(35);
    const { file } = await save('kes');
    expect(file.health.max).toBe(37);
    await bring('kes', file);
    expect(await token('kes')).toMatchObject({ hp_current: 37, hp_max: 37 });
  });

  it('only in a game made in the builder, and only someone with a sheet', async () => {
    expect(await exportCharacter(db, { system: 'cyberpunk_red', username: 'kes' })).toEqual({ ok: false, error: 'Only in a game made in the builder' });
    expect(await save('nobody')).toEqual({ ok: false, error: 'They have no character yet' });
  });
});

describe('brought in over the one played', () => {
  it('is the same character, and saved again the same file', async () => {
    await wren();
    const { file } = await save('kes');
    await player('sam', SAM, { hp_current: 2, hp_max: 11, hp_temp: 4, conditions: '[{"id":"sapped"}]' });
    await run(db, 'UPDATE locations SET dying = \'{"down":true}\' WHERE owner = \'sam\'');
    await later((ok) => accounts.put(db, 'sam', ID, 30, 0, ok));
    expect(await bring('sam', file)).toEqual({ ok: true, name: 'Wren' });

    expect(await token('sam')).toMatchObject({ name: 'Wren', hp_current: 38, hp_max: 38, hp_temp: 0, melee_ac: 15, ranged_ac: null, conditions: '[]', dying: null });
    const now = await sheet('sam');
    expect(now).toMatchObject({ name: 'Wren', might: 14, in_vehicle: 'Van', vehicle_seat: 'gunner', portrait_shadow_filter: 1 });
    for (const k of ['_turn', '_rest_call', '_conditions_applied']) expect(now, k).not.toHaveProperty(k);
    const again = await save('sam');
    expect({ ...again.file, saved: 0, money: 0 }).toEqual({ ...file, saved: 0, money: 0 });
    // Never paid in, and the picture is the player's.
    expect(await later((ok) => accounts.get(db, 'sam', ID, (_, a) => ok(a.balance)))).toBe(30);
    expect((await get(db, 'SELECT portrait_url FROM character_sheets WHERE username = \'sam\'')).portrait_url).toBe('/uploads/sam.png');
  });

  it('from a file with no maximum keeps the token\'s, less what the last one\'s features added', async () => {
    await player('sam', { ...SAM, _conditions_applied: undefined }, { hp_current: 10, hp_max: 10 });
    await later((ok) => syncTokenMax(db, ID, 'sam', ok));
    expect((await token('sam')).hp_max).toBe(13);
    await player('kes', { name: 'Kes', might: 9 }, null);
    const { file } = await save('kes');
    expect(file).not.toHaveProperty('health');
    await bring('sam', file);
    expect(await token('sam')).toMatchObject({ name: 'Kes', hp_current: 10, hp_max: 10, melee_ac: 12 });
  });

  it('with no token keeps the sheet; without one of either, says so', async () => {
    await wren();
    const { file } = await save('kes');
    await player('sam', { name: 'Sam' }, null);
    expect((await previewCharacter(db, { system: ID, username: 'sam', file })).noToken).toBe(true);
    expect((await bring('sam', file)).ok).toBe(true);
    expect((await sheet('sam')).name).toBe('Wren');
    expect(await bring('nobody', file)).toEqual({ ok: false, error: 'They have no sheet to bring it into yet' });
  });

  it('is said in the log, for everyone, and every screen told', async () => {
    await wren();
    const { file } = await save('kes');
    const said = [];
    await bring('kes', file, {}, { emit: (...a) => said.push(a) });
    const line = async () => (await get(db, 'SELECT historyString h FROM dice_rolls ORDER BY rowid DESC LIMIT 1')).h;
    expect(await line()).toBe('kes IMPORTED WREN, SOLDIER 4, FROM A FILE');
    expect(said.find(([e]) => e === 'diceRollBroadcast')[1]).toMatchObject({ historyString: 'kes IMPORTED WREN, SOLDIER 4, FROM A FILE', account: 'kes' });
    expect(said).toContainEqual(['sheetUpdated', { username: 'kes', system: ID }]);
    expect(said).toContainEqual(['dataUpdated', { isRhombusOnly: true }]);
    await bring('kes', file, { gm: true, by: 'boss' });
    expect(await line()).toBe('boss (GM) IMPORTED WREN, SOLDIER 4, FROM A FILE FOR kes');
  });

  it('not in a fight, unless the GM does; not with a hit waiting; shown before anything is done', async () => {
    await wren();
    const { file } = await save('kes');
    const look = (more = {}) => previewCharacter(db, { system: ID, username: 'kes', file, ...more });
    const shown = await look();
    expect(shown).toMatchObject({ ok: true, name: 'Wren', is: 'SOLDIER 4', max: 38, hp: 'HP', items: 2, over: 'Wren', version: 3, here: 3 });
    expect(shown).not.toHaveProperty('sheet');
    expect(shown).not.toHaveProperty('refused');
    expect(shown).not.toHaveProperty('noToken');

    await run(db, 'INSERT INTO initiative_scene (scene_key, combat_id, combatants) VALUES (\'city\', 1, ?)', [JSON.stringify([{ id: 'player:kes' }])]);
    const before = await sheet('kes');
    expect(await bring('kes', file)).toEqual({ ok: false, error: 'Not during a fight. Your GM can' });
    expect((await look()).refused).toBe('Not during a fight. Your GM can');
    expect(await sheet('kes')).toEqual(before);
    expect((await token('kes')).hp_current).toBe(12);
    expect((await look({ gm: true })).refused).toBeUndefined();

    await run(db, 'INSERT INTO waiting_hits (location_id, system, target_name, taken, rolled, from_name, what, words) VALUES (?, ?, \'Wren\', 5, 5, \'Rat\', \'Bite\', \'x\')', [(await token('kes')).id, ID]);
    expect(await bring('kes', file, { gm: true })).toEqual({ ok: false, error: 'A hit is waiting on their HEALTH. Apply or dismiss it first' });
  });

  it('refused where SHEET IMPORT is off, though they can still be saved', async () => {
    await wren();
    const { file } = await save('kes');
    await run(db, 'UPDATE custom_systems SET published = ?', [JSON.stringify({ ...WRENKEEP, parts: { sheet_import: { on: false } } })]);
    await later((ok) => runtime.load(db, ok));
    expect((await save('kes')).ok).toBe(true);
    expect(await bring('kes', file)).toEqual({ ok: false, error: 'This game has SHEET IMPORT off' });
  });
});

describe('over the socket', () => {
  const connect = (userName, gm = false) => {
    const handlers = {};
    registerCharacterFileHandlers({ id: userName || 'x', on: (e, fn) => { handlers[e] = fn; } }, {
      io: quiet, db, userSockets: new Map(userName ? [[userName, { userName }]] : []), isAdminSocket: () => gm, getGameSystem: (cb) => cb(null, ID),
    });
    return (event, payload) => later((ok) => handlers[event](payload, ok));
  };

  it('a player\'s own, the GM anyone\'s, a stranger none', async () => {
    await wren();
    await player('sam', SAM);
    const kes = connect('kes');
    const { file } = await kes('exportCharacter', {});
    expect(file.name).toBe('Wren');
    for (const event of ['exportCharacter', 'previewCharacter', 'importCharacter']) {
      expect(await kes(event, { username: 'sam', file }), event).toEqual({ ok: false, error: 'Only the GM can do that for another player' });
      expect(await connect(null)(event, { file }), event).toEqual({ ok: false, error: 'Sign in first' });
    }
    const boss = connect('boss', true);
    // One put away is the one asked for, not the one being played.
    const { id } = await get(db, "SELECT id FROM character_sheets WHERE username = 'kes'");
    await newCharacter(db, quiet, { system: ID, username: 'kes', gm: true });
    expect((await boss('exportCharacter', { username: 'kes', id })).name).toBe('Wren');
    expect((await kes('exportCharacter', { id })).name).toBe('Wren');
    expect((await connect('sam')('exportCharacter', { id })).error).toBe('They are not put away any more');
    expect((await boss('exportCharacter', { username: 'sam' })).name).toBe('Sam');
    expect((await boss('previewCharacter', { username: 'sam', file })).over).toBe('Sam');
    expect(await boss('importCharacter', { username: 'sam', file })).toEqual({ ok: true, name: 'Wren' });
    expect((await get(db, 'SELECT historyString h FROM dice_rolls')).h).toMatch(/^boss \(GM\) IMPORTED WREN.* FOR sam$/);
  });

  it('answers in words when it fails, and is there on every connection', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    const handlers = {};
    registerCharacterFileHandlers({ id: 'kes', on: (e, fn) => { handlers[e] = fn; } }, {
      io: quiet, db: { get: (q, a, cb) => cb(new Error('gone')) }, userSockets: new Map([['kes', { userName: 'kes' }]]), isAdminSocket: () => false, getGameSystem: (cb) => cb(null, ID),
    });
    expect(await later((ok) => handlers.exportCharacter({}, ok))).toEqual({ ok: false, error: 'That did not work. Try again' });
    expect(() => handlers.exportCharacter({})).not.toThrow();
    said.mockRestore();

    let connection;
    require_('../sockets/index.js')({ on: (e, cb) => { if (e === 'connection') connection = cb; }, emit: () => {}, to: () => ({ emit: () => {} }) },
      db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
    const real = {};
    connection({ id: 'real', on: (e, fn) => { real[e] = fn; }, emit: () => {}, broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
    real.identify('kes');
    await drain(db);
    let answer = null;
    real.exportCharacter({}, (a) => { answer = a; });
    await until(() => answer, { label: 'answered' });
    expect(answer).toEqual({ ok: false, error: 'They have no character yet' });
  });
});
