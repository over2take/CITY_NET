/**
 * A player's characters (Phase 9, 2026-12-22; sheets/characterLibrary.js): one played, the rest put away with their health,
 * conditions and money, and back exactly as they were. What must never happen: one character's health, money or typing
 * landing on another, or a switch half done.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createRequire } from 'module';
import { makeTestDb, run, get, all } from './helpers/testDb.js';
import { drain } from './helpers/until.js';
import locationsRouteFactory from '../routes/locations.js';

process.env.JWT_SECRET = 'test-secret';
process.env.DICE_ANIM_MS = '0';
const require_ = createRequire(import.meta.url);
const { WRENKEEP, WREN } = require_('./fixtures/wrenKeep');
const { MOST, charactersOf, playCharacter, newCharacter, claimHealth } = require_('../sheets/characterLibrary');
const { holdSheets, mutateSheet, mutateSheetForUser, pendingSheets } = require_('../sheets/mutate');
const { reworkSheets } = require_('../sheets/reworkSheets');
const { listSystems } = require_('../systemBuilder/store');
const { previewPublish } = require_('../systemBuilder/publishPreview');
const { CONDITIONS_SETTING } = require_('../sheets/conditionsOnSheet');
const { syncTokenMax } = require_('../systemBuilder/tokenMax');
const runtime = require_('../systemBuilder/runtime');
const identity = require_('../sheets/identity');

const ID = 'sys_wrenkeepwrenkeep';
const CWN = 'cities_without_number';
const later = (fn) => new Promise((ok) => fn(ok));
let db;
let told;
let io;

const install = async (definition) => {
  const text = JSON.stringify(definition);
  await run(db, 'INSERT OR REPLACE INTO custom_systems (id, name, draft, published, version, origin) VALUES (?, ?, ?, ?, 3, ?)', [ID, definition.name, text, text, ID]);
  await later((ok) => runtime.load(db, ok));
};
const playing = (system) => run(db, "INSERT OR REPLACE INTO global_settings (key, value) VALUES ('game_system', ?)", [system]);
const sheetRow = async (username, data, system = ID) => (await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc, portrait_url) VALUES (?, ?, ?, 0, ?)', [username, system, JSON.stringify(data), `/uploads/${username}.png`])).lastID;
const HURT = { hp_current: 9, hp_max: 38, hp_temp: 5, melee_ac: 15, ranged_ac: 13, injuries: '{"leg":true}', conditions: '[{"id":"sapped"}]', dying: '{"state":"dying","saves":1}' };
const tokenRow = async (owner, t = HURT, more = {}) => {
  const row = { name: 'Wren', x: 4, y: 0, z: 7, shape: 'rhombus', owner, color: '#123456', ...t, ...more };
  return (await run(db, `INSERT INTO locations (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`, Object.values(row))).lastID;
};
const token = (owner) => get(db, 'SELECT * FROM locations WHERE owner = ? ORDER BY id LIMIT 1', [owner]);
const played = async (username, system = ID) => {
  const row = await get(db, 'SELECT * FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0', [username, system]);
  return { ...row, data: JSON.parse(row.data) };
};
const money = async (username) => [await all(db, 'SELECT * FROM bank_accounts WHERE username = ?', [username]), await all(db, 'SELECT * FROM bank_balances WHERE username = ?', [username])];
const who = { system: ID, username: 'kes' };
const start = (more = {}) => newCharacter(db, io, { ...who, ...more });
const play = (id, more = {}) => playCharacter(db, io, { ...who, id, ...more });

/** Wren: hurt, sapped and down, 120 gp and a debt, their feat's 3 already in the 38. */
let wren;
beforeEach(async () => {
  db = await makeTestDb();
  told = [];
  io = { emit: (event, data) => told.push({ event, data }) };
  await run(db, "CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)");
  await run(db, "CREATE TABLE IF NOT EXISTS initiative_scene (scene_key TEXT PRIMARY KEY, combat_id INTEGER NOT NULL, combatants TEXT NOT NULL DEFAULT '[]')");
  await install(WRENKEEP);
  await playing(ID);
  const { in_vehicle: _v, vehicle_seat: _s, _turn: _t, _rest_call: _r, ...sheet } = WREN;
  const at = await tokenRow('kes');
  wren = await sheetRow('kes', { ...sheet, _token_max: { token: at, amount: 3 } });
  await run(db, 'INSERT INTO bank_accounts (username, system, balance, debt, first_pay_done, high_roller_done) VALUES (?, ?, 120, 5, 1, 0)', ['kes', ID]);
  await run(db, "INSERT INTO bank_balances (username, system, currency, balance, debt) VALUES ('kes', ?, 'honor', 2, 1)", [ID]);
});
afterEach(async () => { vi.restoreAllMocks(); await drain(db); db.close(); });

describe('a new character, and back', () => {
  it('begins blank, with none of the last one\'s health, conditions, money or picture, on the same token', async () => {
    const before = await token('kes');
    const made = await start();
    expect(made).toEqual({ ok: true, id: expect.any(Number) });
    expect(made.id).not.toBe(wren);
    expect(await played('kes')).toMatchObject({ id: made.id, data: {}, portrait_url: null });
    expect(await token('kes')).toEqual({ ...before, name: 'kes', hp_current: null, hp_max: null, hp_temp: null, melee_ac: null, ranged_ac: null, injuries: '{}', conditions: '[]', dying: null });
    expect(await money('kes')).toEqual([[], []]);
    expect(identity.displayName('kes')).toBe('kes');
    expect(told.map((t) => t.event)).toEqual(expect.arrayContaining(['dataUpdated', 'sheetUpdated']));
  });

  it('and the first one back is exactly as they were, health, money, picture and id, nobody healed or paid', async () => {
    const before = [await token('kes'), await played('kes'), await money('kes')];
    const { id } = await start();
    await mutateSheetForUser(db, who, () => ({ name: 'Moss' }));
    await drain(db);
    await run(db, "UPDATE locations SET hp_current = 4, hp_max = 11 WHERE owner = 'kes'");
    await run(db, 'INSERT INTO bank_accounts (username, system, balance, debt) VALUES (?, ?, 7, 0)', ['kes', ID]);
    expect(await play(wren)).toEqual({ ok: true, id: wren });
    const [t, sheet, held] = before;
    expect(await token('kes')).toEqual(t);
    const back = await played('kes');
    expect({ ...back, updated_at: 0 }).toEqual({ ...sheet, updated_at: 0 });
    expect(await money('kes')).toEqual(held);
    expect(identity.displayName('kes')).toBe('Wren');
    // And Moss kept theirs.
    await play(id);
    expect(await token('kes')).toMatchObject({ name: 'Moss', hp_current: 4, hp_max: 11, conditions: '[]' });
    expect((await money('kes'))[0]).toMatchObject([{ balance: 7 }]);
    expect((await get(db, 'SELECT COUNT(*) AS n FROM put_away_characters')).n).toBe(1);
    // Health is in one place: on the token for the one played.
    expect((await all(db, 'SELECT sheet_id FROM character_health')).map((r) => r.sheet_id)).toEqual([wren]);
  });

  it('lists them, the one played first', async () => {
    const { id } = await start();
    expect(await charactersOf(db, who)).toEqual([
      { id, name: '', portrait: null, crop: null, backdrop: null, playing: true, words: [], making: true, hp_current: null, hp_max: null, state: null },
      { id: wren, name: 'Wren', portrait: '/uploads/kes.png', crop: null, backdrop: null, playing: false, words: ['LEVEL 4', 'TOUGH', 'SOLDIER'], making: false, hp_current: 9, hp_max: 38, state: 'dying' },
    ]);
    expect(await charactersOf(db, { ...who, username: 'sam' })).toEqual([]);
  });

  it('health is every token of theirs, battle maps\' too, and nobody else\'s', async () => {
    await tokenRow('kes', HURT, { battle_map_id: 5 });
    await tokenRow('sam', { ...HURT, hp_current: 20 });
    await start();
    expect((await all(db, "SELECT hp_max FROM locations WHERE owner = 'kes'")).map((r) => r.hp_max)).toEqual([null, null]);
    expect(await token('sam')).toMatchObject({ hp_current: 20, hp_max: 38 });
    await play(wren);
    expect((await all(db, "SELECT hp_current FROM locations WHERE owner = 'kes'")).map((r) => r.hp_current)).toEqual([9, 9]);
  });

  it('a maximum the game works out is worked out for the new one, whole', async () => {
    await install({ ...WRENKEEP, levels: { ...WRENKEEP.levels, health: { how: 'formula', formula: '20 + @might' } } });
    await start();
    expect(await token('kes')).toMatchObject({ hp_current: 20, hp_max: 20 });
  });

  it('comes back to the conditions the table has on sheets now', async () => {
    await start();
    await run(db, 'INSERT INTO global_settings (key, value) VALUES (?, ?)', [CONDITIONS_SETTING, '0']);
    await play(wren);
    expect((await played('kes')).data).not.toHaveProperty('_conditions_applied');
    expect((await token('kes')).conditions).toBe('[{"id":"sapped"}]');
  });

  it('lets go what was only that moment\'s: a rest called, this turn', async () => {
    await mutateSheet(db, wren, (d) => ({ ...d, _turn: { fight: true, spent: {} }, _rest_call: { rest: 'long_rest' } }));
    await start();
    await play(wren);
    const { data } = await played('kes');
    expect(data).not.toHaveProperty('_turn');
    expect(data).not.toHaveProperty('_rest_call');
  });
});

describe('a token gone, and another placed', () => {
  it('keeps the character\'s health however it went, and gives it to the next one, a feat\'s maximum not added twice', async () => {
    await run(db, "DELETE FROM locations WHERE owner = 'kes'");
    const at = await tokenRow('kes', { hp_current: 100, hp_max: 100 }, { id: 77 });
    expect(await claimHealth(db, io, { ...who, tokenId: at })).toBe(true);
    expect(await token('kes')).toMatchObject({ id: 77, ...HURT });
    expect((await played('kes')).data._token_max).toEqual({ token: 77, amount: 3 });
    expect(await get(db, 'SELECT * FROM character_health')).toBeUndefined();
    expect(await claimHealth(db, io, { ...who, tokenId: at })).toBe(false);
  });

  it('nor when a character comes back onto a token made since', async () => {
    await start();
    await run(db, "DELETE FROM locations WHERE owner = 'kes'");
    await tokenRow('kes', { hp_current: 1, hp_max: 1 }, { id: 78 });
    await play(wren);
    expect(await token('kes')).toMatchObject({ id: 78, ...HURT });
    expect((await played('kes')).data._token_max).toEqual({ token: 78, amount: 3 });
  });

  it('one whose health was never kept starts from none, their feat\'s part added to it once', async () => {
    await run(db, "DELETE FROM locations WHERE owner = 'kes'");
    await run(db, 'DELETE FROM character_health');
    await start();
    await tokenRow('kes');
    await play(wren);
    expect(await token('kes')).toMatchObject({ hp_max: 3, conditions: '[]' });
  });

  it('switched with none on the map: each has their own when one is placed', async () => {
    await run(db, "DELETE FROM locations WHERE owner = 'kes'");
    await start();
    const at = await tokenRow('kes', { hp_current: 9, hp_max: 38 });
    // Their browser still says Wren's: the new character has none yet.
    await claimHealth(db, io, { ...who, tokenId: at });
    expect(await token('kes')).toMatchObject({ hp_current: null, hp_max: null, conditions: '[]' });
    await play(wren);
    expect(await token('kes')).toMatchObject(HURT);
  });

  it('a second token takes its health from the first, not from here', async () => {
    await run(db, 'INSERT INTO character_health (sheet_id, hp_max) VALUES (?, 1)', [wren]);
    const at = await tokenRow('kes', HURT, { battle_map_id: 5 });
    expect(await claimHealth(db, io, { ...who, tokenId: at })).toBe(false);
    expect((await get(db, 'SELECT hp_max FROM locations WHERE id = ?', [at])).hp_max).toBe(38);
  });

  it('keeps it for every game they play, and not a building\'s or an NPC\'s', async () => {
    const cwn = await sheetRow('kes', { name: 'Jax' }, CWN);
    const { id } = await token('kes');
    await run(db, 'INSERT INTO token_vitals (location_id, system, hp_current, hp_max) VALUES (?, ?, 3, 6)', [id, CWN]);
    await run(db, 'INSERT INTO token_vitals (location_id, system, hp_current, hp_max) VALUES (?, ?, 1, 1)', [id, ID]);
    // A game the token was never in has none to keep: not this one's.
    await sheetRow('kes', { name: 'Vee' }, 'cyberpunk_red');
    await tokenRow('kes', HURT, { shape: 'friendly_rhombus' });
    await run(db, "DELETE FROM locations WHERE shape = 'friendly_rhombus'");
    expect(await all(db, 'SELECT * FROM character_health')).toEqual([]);
    await run(db, 'DELETE FROM locations WHERE id = ?', [id]);
    expect(await all(db, 'SELECT sheet_id, hp_current, hp_max FROM character_health ORDER BY sheet_id')).toEqual([
      { sheet_id: wren, hp_current: 9, hp_max: 38 }, { sheet_id: cwn, hp_current: 3, hp_max: 6 }]);
  });

  it('through the map\'s own route, before anyone is told', async () => {
    await run(db, "DELETE FROM locations WHERE owner = 'kes'");
    const app = express();
    app.use(express.json());
    app.use('/api/locations', locationsRouteFactory(db, io, { emitUpdate: (d) => io.emit('update', d), recordAction: () => {} }));
    const res = await request(app).post('/api/locations').send({ name: 'x', x: 1, y: 0, z: 1, shape: 'rhombus', owner: 'kes', hp_current: 100, hp_max: 100 });
    expect(res.status).toBe(200);
    expect(await token('kes')).toMatchObject({ name: 'Wren', ...HURT });
  });
});

describe('not just now', () => {
  const nothing = async (answer, error) => {
    const before = [await token('kes'), await played('kes'), await money('kes')];
    expect(await answer()).toEqual({ ok: false, error });
    expect([await token('kes'), await played('kes'), await money('kes')]).toEqual(before);
  };

  it('in a fight, but for the GM', async () => {
    await run(db, 'INSERT INTO initiative_scene (scene_key, combat_id, combatants) VALUES (?, 1, ?)', ['city:0', '[{"id":"player:kes"}]']);
    await nothing(() => start(), 'Not during a fight. Your GM can');
    expect((await start({ gm: true })).ok).toBe(true);
    expect(await play(wren)).toMatchObject({ ok: false });
    expect((await play(wren, { gm: true })).ok).toBe(true);
  });

  it('with a hit waiting on them, the GM neither', async () => {
    const { id } = await token('kes');
    const cols = (await all(db, 'PRAGMA table_info(waiting_hits)')).filter((c) => c.notnull && !c.pk && c.dflt_value === null).map((c) => c.name);
    const val = { location_id: id, system: ID };
    await run(db, `INSERT INTO waiting_hits (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => val[c] ?? '[]'));
    await nothing(() => start({ gm: true }), 'A hit is waiting on their HEALTH. Apply or dismiss it first');
  });

  it('with a roll asked of them', async () => {
    await install({ ...WRENKEEP, conditions: { sapped: { ...WRENKEEP.conditions.sapped, each_turn: [{ when: 'turn_start', does: 'damage', roll: '1d4', rolled_by: 'player' }] } } });
    const { id } = await token('kes');
    await run(db, `CREATE TABLE IF NOT EXISTS turn_asks (id INTEGER PRIMARY KEY AUTOINCREMENT, scene_key TEXT NOT NULL, location_id INTEGER NOT NULL,
      player TEXT, condition_id TEXT NOT NULL, effect INTEGER NOT NULL, moment TEXT NOT NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`);
    await run(db, "INSERT INTO turn_asks (scene_key, location_id, player, condition_id, effect, moment) VALUES ('city:0', ?, 'kes', 'sapped', 0, '1')", [id]);
    await nothing(() => start({ gm: true }), 'A roll is waiting on them. Make it first');
  });

  it('one that isn\'t theirs, isn\'t this game\'s, or is played already', async () => {
    await sheetRow('sam', { name: 'Sam' });
    const sams = await newCharacter(db, io, { system: ID, username: 'sam' });
    await playCharacter(db, io, { system: ID, username: 'sam', id: sams.id });
    const [put] = await all(db, "SELECT id FROM put_away_characters WHERE username = 'sam'");
    await nothing(() => play(put.id), 'No such character');
    await nothing(() => play(wren), 'They are being played already');
    await nothing(() => play('1 OR 1'), 'Which character?');
    await nothing(() => play(undefined), 'Which character?');
    await start();
    await nothing(() => play(wren, { system: CWN }), 'No such character');
  });

  it('another new one while the last is still blank', async () => {
    await start();
    await nothing(() => start(), 'The one being played is new already. Open the sheet to make them');
    expect(await charactersOf(db, who)).toHaveLength(2);
  });

  it(`more than ${MOST}, the one played among them; switching still works`, async () => {
    for (let i = 0; i < MOST - 2; i += 1) await run(db, 'INSERT INTO put_away_characters (id, username, system) VALUES (?, ?, ?)', [500 + i, 'kes', ID]);
    await run(db, 'INSERT INTO put_away_characters (id, username, system) VALUES (900, ?, ?)', ['kes', CWN]);
    expect((await start()).ok).toBe(true);
    await mutateSheetForUser(db, who, () => ({ name: 'Moss' }));
    await drain(db);
    await nothing(() => start(), 'That is 20 characters, the most a player keeps in one game');
    expect((await play(wren)).ok).toBe(true);
  });
});

describe('whole or not at all', () => {
  it('a switch that fails part way leaves everything as it was, and the next one works', async () => {
    const { id } = await start();
    const before = [await token('kes'), await played('kes'), await money('kes'), await all(db, 'SELECT * FROM put_away_characters'), await all(db, 'SELECT * FROM character_health')];
    await run(db, "CREATE TRIGGER boom BEFORE UPDATE ON locations BEGIN SELECT RAISE(ABORT, 'boom'); END");
    await expect(play(wren)).rejects.toThrow(/boom/);
    await run(db, 'DROP TRIGGER boom');
    expect([await token('kes'), await played('kes'), await money('kes'), await all(db, 'SELECT * FROM put_away_characters'), await all(db, 'SELECT * FROM character_health')]).toEqual(before);
    expect(await play(wren)).toEqual({ ok: true, id: wren });
    expect((await charactersOf(db, who)).map((c) => c.id)).toEqual([wren, id]);
  });

  it('two players at once, and while something else holds the database', async () => {
    await sheetRow('sam', { name: 'Sam' });
    await tokenRow('sam', { ...HURT, hp_current: 20 });
    await run(db, 'BEGIN');
    const both = Promise.all([start(), newCharacter(db, io, { system: ID, username: 'sam' })]);
    await new Promise((ok) => setTimeout(ok, 60));
    await run(db, 'COMMIT');
    expect((await both).map((a) => a.ok)).toEqual([true, true]);
    expect((await all(db, 'SELECT username FROM put_away_characters ORDER BY username')).map((r) => r.username)).toEqual(['kes', 'sam']);
  });

  it('a double press makes one', async () => {
    expect((await Promise.all([start(), start()])).map((a) => a.ok)).toEqual([true, false]);
  });

  it('waits for a save under way on either sheet, and holds the next ones till it is done', async () => {
    for (const [which, go] of [[() => wren, () => start()], [() => wren, () => play(wren)]]) {
      let release;
      const held = holdSheets([which()], () => new Promise((ok) => { release = ok; }));
      await vi.waitFor(() => expect(release).toBeTruthy());
      const was = (await played('kes')).id;
      let done = false;
      const switched = go().then((a) => { done = true; return a; });
      await new Promise((ok) => setTimeout(ok, 80));
      expect([done, (await played('kes')).id]).toEqual([false, was]);
      release();
      await held;
      expect((await switched).ok).toBe(true);
    }
  });

  it('a change saved just before goes with its character, and one landing after never reaches the next', async () => {
    mutateSheet(db, wren, (d) => ({ ...d, notes: 'Just before' }));
    await start();
    expect(JSON.parse((await get(db, 'SELECT data FROM put_away_characters WHERE id = ?', [wren])).data).notes).toBe('Just before');
    const after = await later((ok) => mutateSheet(db, wren, (d) => ({ ...d, notes: 'Too late' }), (e) => ok(e)));
    expect(after.message).toMatch(/No character sheet/);
    expect((await played('kes')).data).toEqual({});
    await vi.waitFor(() => expect(pendingSheets()).toBe(0));
  });
});

describe('those put away', () => {
  it('are worked out again when the rules change under them', async () => {
    await start();
    const next = { ...WRENKEEP, derived: [{ id: 'grit', label: 'Grit', formula: '1 + @days' }] };
    await install(next);
    expect(await later((ok) => reworkSheets(db, ID, ok))).toEqual({ players: ['kes'], npcs: 0, away: 1 });
    expect(JSON.parse((await get(db, 'SELECT data FROM put_away_characters WHERE id = ?', [wren])).data)).toMatchObject({ name: 'Wren', grit: 13 });
  });

  it('are among a system\'s characters, and in what publishing would change, with their own health and money', async () => {
    await start();
    expect((await later((ok) => listSystems(db, (e, rows) => ok(rows)))).find((s) => s.id === ID).characterCount).toBe(2);
    const after = { ...WRENKEEP, conditions: {}, currencies: [] };
    const shown = await previewPublish(db, { system: ID, version: 3, before: WRENKEEP, after, running: true });
    expect(shown.characters.map((c) => [c.username, c.name, !!c.put_away])).toEqual([['kes', 'kes', false], ['kes', 'Wren', true]]);
    const [blank, away] = shown.characters.map((c) => c.changes.filter((x) => x.kind === 'currency' || x.kind === 'condition'));
    expect(blank).toEqual([]);
    expect(away).toEqual([
      expect.objectContaining({ kind: 'currency', id: 'gold', balance: 120, debt: 5 }),
      expect.objectContaining({ kind: 'currency', id: 'honor', balance: 2, debt: 1 }),
      expect.objectContaining({ kind: 'condition', change: 'on_token', id: 'sapped' }),
    ]);
  });
});

describe('a game with vehicles', () => {
  it('the character put away leaves their seat, and whoever rode in theirs gets out', async () => {
    await playing(CWN);
    const jax = await sheetRow('kes', { name: 'Jax', in_vehicle: 1, ride_owner: 'sam', ride_vehicle: 0, vehicle_seat: 'gunner' }, CWN);
    await sheetRow('sam', { name: 'Sam', in_vehicle: 1, ride_owner: 'kes', ride_vehicle: 0, vehicle_seat: 'driver' }, CWN);
    await sheetRow('ash', { name: 'Ash', in_vehicle: 1, ride_owner: 'sam', ride_vehicle: 0, vehicle_seat: 'driver' }, CWN);
    expect((await start({ system: CWN })).ok).toBe(true);
    expect((await played('sam', CWN)).data).toEqual({ name: 'Sam' });
    expect((await played('ash', CWN)).data).toHaveProperty('vehicle_seat', 'driver');
    await play(jax, { system: CWN });
    expect((await played('kes', CWN)).data).toEqual({ name: 'Jax' });
    // Their character in the other game is where it was.
    expect((await played('kes')).id).toBe(wren);
  });
});

describe('a sheet just changed', () => {
  it('its maximum follows again after a switch', async () => {
    await start();
    await play(wren);
    await mutateSheet(db, wren, (d) => ({ ...d, _choices: { classes: d._choices.classes } }));
    await later((ok) => syncTokenMax(db, ID, 'kes', ok));
    expect(await token('kes')).toMatchObject({ hp_max: 35 });
  });
});
