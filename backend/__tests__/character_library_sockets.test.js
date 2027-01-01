/**
 * A player's characters at the table (Phase 9, 2026-12-22; sockets/characterLibrary.js): whose they may list, play and begin,
 * and what must not follow a player from one character to the next: a word still being typed, an attack still waiting for its roll,
 * the last one's bank; and the token a battle map makes for them.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createRequire } from 'module';
import { makeTestDb, run, get } from './helpers/testDb.js';
import { drain, until } from './helpers/until.js';

process.env.JWT_SECRET = 'test-secret';
process.env.DICE_ANIM_MS = '0';
const require_ = createRequire(import.meta.url);
const runtime = require_('../systemBuilder/runtime');
const sheetsRoute = require_('../routes/sheets.js');
const socketsFactory = (await import('../sockets/index.js')).default;

const ID = 'sys_libraryatthetable';
const GM = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');
const GAME = { format: 1, name: 'Library', core: { health: { model: 'pool' } }, currencies: [{ id: 'gold', name: 'Gold', short: 'gp' }], damage: { apply: 'auto' },
  items: { types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
    list: [{ id: 'club', label: 'Club', type: 'weapons', values: { damage: '5' } }] },
  sheet: { sections: [{ id: 'who', label: 'WHO', layout: 'list', fields: [{ id: 'name', label: 'Name', type: 'text' }, { id: 'ac', label: 'AC', type: 'number', source: 'token_ac' }] }] } };

let db;
let sent;
let join;
let io;
let wren;
beforeEach(async () => {
  db = await makeTestDb();
  await run(db, 'CREATE TABLE dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT, players_history TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)');
  await run(db, "CREATE TABLE IF NOT EXISTS initiative_scene (scene_key TEXT PRIMARY KEY, combat_id INTEGER NOT NULL, combatants TEXT NOT NULL DEFAULT '[]')");
  await run(db, 'CREATE TABLE IF NOT EXISTS battle_map_defaults (id INTEGER PRIMARY KEY, location_id INTEGER, floor_index INTEGER, rhombus_id INTEGER, rhombus_owner TEXT, is_enemy INTEGER, x REAL, z REAL)');
  const def = JSON.stringify(GAME);
  await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, GAME.name, def, def]);
  await new Promise((ok) => runtime.load(db, ok));
  await run(db, "INSERT INTO global_settings (key, value) VALUES ('game_system', ?)", [ID]);
  wren = (await run(db, "INSERT INTO character_sheets (username, system, data, is_npc) VALUES ('kes', ?, '{\"name\":\"Wren\"}', 0)", [ID])).lastID;
  await run(db, "INSERT INTO locations (name, shape, owner, x, y, z, hp_current, hp_max, hp_temp, melee_ac) VALUES ('Wren', 'rhombus', 'kes', 0, 0, 0, 7, 20, 0, 15)");
  await run(db, 'INSERT INTO bank_accounts (username, system, balance) VALUES (?, ?, 50)', ['kes', ID]);
  sent = [];
  let connection;
  io = { on: (e, cb) => { if (e === 'connection') connection = cb; }, emit: (event, data) => sent.push({ event, data }), to: (id) => ({ emit: (event, data) => sent.push({ id, event, data }) }) };
  socketsFactory(io, db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
  join = async (id, who) => {
    const handlers = {};
    connection({ id, on: (e, fn) => { handlers[e] = fn; }, emit: (event, data) => sent.push({ id, event, data }), broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
    handlers.identify(who);
    await drain(db);
    return handlers;
  };
});
afterEach(async () => { await drain(db); db.close(); });

const ask = (h, event, payload = {}) => new Promise((ok) => h[event](payload, ok));
const sheet = async () => { const r = await get(db, "SELECT id, data FROM character_sheets WHERE username = 'kes' AND is_npc = 0"); return { id: r.id, ...JSON.parse(r.data) }; };

describe('whose', () => {
  it('their own, or for the GM any player\'s; never another player\'s', async () => {
    const [kes, sam, gm] = [await join('k', { userName: 'kes' }), await join('s', { userName: 'sam' }), await join('g', { userName: 'gm', isAdmin: true, token: GM })];
    expect(await ask(kes, 'listCharacters')).toEqual({ ok: true, most: 20, hp: 'HP', held: null, noNew: null, noDelete: null, characters: [{ id: wren, name: 'Wren', portrait: null, crop: null, backdrop: null, playing: true, words: [], making: false, hp_current: 7, hp_max: 20, state: null }] });
    for (const event of ['listCharacters', 'playCharacter', 'newCharacter', 'readCharacter', 'deleteCharacter']) {
      expect(await ask(sam, event, { username: 'kes', id: wren })).toEqual({ ok: false, error: 'Only the GM can do that for another player' });
    }
    expect((await sheet()).id).toBe(wren);
    expect((await ask(gm, 'newCharacter', { username: 'kes' })).ok).toBe(true);
    expect((await sheet()).id).not.toBe(wren);
    expect(await ask(kes, 'playCharacter', { id: wren })).toEqual({ ok: true, id: wren });
  });

  it('their bank is told as it now is', async () => {
    const kes = await join('k', { userName: 'kes' });
    const { id } = await ask(kes, 'newCharacter');
    const told = () => sent.filter((s) => s.event === 'bankUpdate' && s.data.username === 'kes').map((s) => s.data.balance);
    await until(() => told().length >= 1, { label: 'the new one\'s bank' });
    expect(told().at(-1)).toBe(0);
    const n = told().length;
    await ask(kes, 'playCharacter', { id: wren });
    await until(() => told().length > n, { label: 'Wren\'s bank' });
    expect(told().at(-1)).toBe(50);
    expect(id).not.toBe(wren);
  });
});

describe('what was the last one\'s stays theirs', () => {
  it('a word still being typed on their sheet, and an AC', async () => {
    const kes = await join('k', { userName: 'kes' });
    await ask(kes, 'newCharacter');
    kes.updateSheetField({ fieldId: 'name', value: 'Wrennn', sheet: wren });
    kes.updateSheetField({ fieldId: 'ac', value: 18, sheet: wren });
    await drain(db);
    const now = await sheet();
    expect(now.name).toBeUndefined();
    expect((await get(db, "SELECT melee_ac FROM locations WHERE owner = 'kes'")).melee_ac).toBeNull();
    // Theirs, and one from a window that doesn't say which, are written.
    kes.updateSheetField({ fieldId: 'name', value: 'Moss', sheet: now.id });
    await until(async () => (await sheet()).name === 'Moss', { label: 'the new one named' });
    kes.updateSheetField({ fieldId: 'ac', value: 12 });
    await until(async () => (await get(db, "SELECT melee_ac FROM locations WHERE owner = 'kes'")).melee_ac === 12, { label: 'their AC' });
  });

  it('nor the GM\'s, typed in their window on that sheet', async () => {
    const app = express();
    app.use(express.json());
    app.use('/api/sheets', sheetsRoute(db, io));
    const kes = await join('k', { userName: 'kes' });
    const { id } = await ask(kes, 'newCharacter');
    const put = (body) => request(app).put('/api/sheets/user/kes').set({ Authorization: `Bearer ${GM}` }).send(body);
    const late = await put({ fields: { name: 'Wrennn' }, sheet: wren });
    expect([late.status, late.body.error]).toEqual([409, 'Another character is being played now']);
    expect((await sheet()).name).toBeUndefined();
    expect((await put({ fields: { name: 'Moss' }, sheet: id })).status).toBe(200);
    expect((await put({ fields: { name: 'Fern' } })).status).toBe(200);
    expect((await sheet()).name).toBe('Fern');
  });

  it('an attack waiting for its roll', async () => {
    const rat = (await run(db, "INSERT INTO locations (name, shape, x, y, z, melee_ac) VALUES ('RAT', 'enemy_rhombus', 0, 0, 0, 3)")).lastID;
    const [kes, sam] = [await join('k', { userName: 'kes' }), await join('s', { userName: 'sam' })];
    const aim = async (h, id) => { h.initiateAttack({ targetId: rat, attackType: 'melee' }); await until(() => sent.some((s) => s.id === id && s.event === 'attackPending'), { label: 'aimed' }); };
    await aim(kes, 'k');
    await aim(sam, 's');
    await ask(kes, 'newCharacter');
    const roll = (h) => h.requestDiceRoll({ userName: h === kes ? 'kes' : 'sam', diceCounts: { 20: 1 }, modifiers: [40], color: '#00ff00' });
    roll(kes);
    roll(sam);
    // Told once per connection, so by whose roll it is.
    const aimed = () => Object.fromEntries(sent.filter((s) => s.event === 'diceRollBroadcast').map((s) => [s.data.account, JSON.stringify(s.data).includes('RAT')]));
    await until(() => Object.keys(aimed()).length === 2, { label: 'both rolled' });
    expect(aimed()).toEqual({ kes: false, sam: true });
  });
});

it('a HIT made as one is not the next one\'s DAMAGE', async () => {
  const rat = (await run(db, "INSERT INTO locations (name, shape, x, y, z, melee_ac, hp_current, hp_max, hp_temp) VALUES ('RAT', 'enemy_rhombus', 0, 0, 0, 3, 50, 50, 0)")).lastID;
  const armed = (username) => run(db, 'UPDATE character_sheets SET data = ? WHERE username = ? AND is_npc = 0', [JSON.stringify({ name: username, inventory: JSON.stringify([{ name: 'Club', qty: 1, carry: 'readied' }]) }), username]);
  await run(db, "INSERT INTO character_sheets (username, system, data, is_npc) VALUES ('sam', ?, '{}', 0)", [ID]);
  await armed('kes'); await armed('sam');
  const hits = {};
  for (const [id, userName] of [['k', 'kes'], ['s', 'sam']]) {
    const h = await join(id, { userName });
    hits[userName] = h;
    h.initiateAttack({ targetId: rat, attackType: 'melee' });
    await until(() => sent.some((s) => s.id === id && s.event === 'attackPending'), { label: 'aimed' });
    h.requestDiceRoll({ userName, diceCounts: { 20: 1 }, modifiers: [40], color: '#00ff00' });
    await until(() => sent.some((s) => s.event === 'diceRollBroadcast' && s.data.account === userName), { label: 'hit' });
  }
  await ask(hits.kes, 'newCharacter');
  await armed('kes');
  const damage = async (userName) => {
    const rolled = () => sent.filter((s) => s.event === 'diceRollBroadcast' && s.data.account === userName).length;
    const n = rolled();
    hits[userName].requestSheetRoll({ gear: { line: 0, column: 'damage' } });
    await until(() => rolled() > n, { label: 'DAMAGE rolled' });
  };
  const hp = async () => (await get(db, 'SELECT hp_current FROM locations WHERE id = ?', [rat])).hp_current;
  await damage('kes');
  await damage('sam');
  await until(async () => (await hp()) < 50, { label: 'Sam\'s lands' });
  expect(await hp()).toBe(45);
});

it('a token a battle map makes for them has their health', async () => {
  await run(db, "DELETE FROM locations WHERE owner = 'kes'");
  await run(db, "INSERT INTO battle_map_defaults (location_id, floor_index, rhombus_owner, is_enemy, x, z) VALUES (3, 0, 'kes', 0, 5, 6), (3, 0, 'sam', 0, 1, 1)");
  const gm = await join('g', { userName: 'gm', isAdmin: true, token: GM });
  gm.load_battle_map_default({ locationId: 3, floorIndex: 0 });
  await until(() => sent.some((s) => s.event === 'default_loaded'), { label: 'loaded' });
  expect(await get(db, "SELECT name, x, z, hp_current, hp_max, melee_ac FROM locations WHERE owner = 'kes'")).toEqual({ name: 'Wren', x: 5, z: 6, hp_current: 7, hp_max: 20, melee_ac: 15 });
  expect(await get(db, "SELECT name, hp_max FROM locations WHERE owner = 'sam'")).toEqual({ name: 'sam', hp_max: null });
});
