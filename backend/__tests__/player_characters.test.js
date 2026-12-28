/**
 * The GM's PLAYER CHARACTERS in NPC_LIBRARY.EXE (Phase 9, 2026-12-22; sheets/playerCharacters.js): everyone's characters listed
 * with their own health, one put away read, the dead brought back, a copy made an NPC and one removed for good. The GM's alone.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createRequire } from 'module';
import { makeTestDb, run, get, all } from './helpers/testDb.js';
import { drain } from './helpers/until.js';

process.env.JWT_SECRET = 'test-secret';
process.env.DICE_ANIM_MS = '0';
const require_ = createRequire(import.meta.url);
const sheetsRoute = require_('../routes/sheets.js');
const { playCharacter, newCharacter } = require_('../sheets/characterLibrary');
const { mutateSheetForUser } = require_('../sheets/mutate');
const { elevatedUsers } = require_('../middleware/auth');
const { setAnnouncer } = require_('../tokens/dyingTable');
const runtime = require_('../systemBuilder/runtime');

const ID = 'sys_playercharacters';
const ADMIN = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');
const PLAYER = jwt.sign({ username: 'kes', role: 'player' }, 'test-secret');
/** A player the GM let edit: into the NPC library, but not this. */
const EDITOR = jwt.sign({ username: 'ed', role: 'player', isTemporary: true }, 'test-secret');
const DYING = { word: 'Bleeding', way: 'count', save: { dice: '1d20', way: 'at_least', target: '10' }, to_live: 3, to_die: 3 };
const GAME = (health = { model: 'pool' }) => ({
  format: 1, name: 'Folder', core: { health }, dying: DYING, currencies: [{ id: 'gold', name: 'Gold', short: 'gp' }],
  sheet: { sections: [{ id: 'who', label: 'WHO', layout: 'list', fields: [
    { id: 'name', label: 'Name', type: 'text' }, { id: 'hp', label: 'HP', type: 'number', source: 'token_hp', maxField: 'top' },
    { id: 'top', label: 'MAX', type: 'number', source: 'token_hp_max' }, { id: 'ac', label: 'AC', type: 'number', source: 'token_ac' },
    { id: 'cash', label: 'Cash', type: 'number', source: 'bank_balance' }] }] },
});
const DEAD = '{"state":"dead","saves":0,"fails":3}';

let db;
let app;
let told;
let io;
const install = async (definition) => {
  const text = JSON.stringify(definition);
  await run(db, 'INSERT OR REPLACE INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, definition.name, text, text]);
  await new Promise((ok) => runtime.load(db, ok));
};
const as = (token) => (method, url, body) => {
  const r = request(app)[method](`/api/sheets${url}`).set('Authorization', `Bearer ${token}`);
  return body === undefined ? r : r.send(body);
};
const gm = as(ADMIN);
const sheet = async (username, data, more = {}) => (await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc, portrait_url) VALUES (?, ?, ?, 0, ?)',
  [username, more.system ?? ID, JSON.stringify(data), more.face ?? null])).lastID;
const token = async (owner, more = {}) => {
  const row = { name: owner, shape: 'rhombus', owner, x: 0, y: 0, z: 0, hp_current: 7, hp_max: 20, hp_temp: 0, melee_ac: 15, ranged_ac: 13, ...more };
  return (await run(db, `INSERT INTO locations (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`, Object.values(row))).lastID;
};
const named = (username, name) => mutateSheetForUser(db, { system: ID, username }, (d) => ({ ...d, name }));
/** Kes's Wren put away, hurt as given, and Moss played in their place. */
const wrenAway = async (health = {}, data = {}) => {
  const id = await sheet('kes', { name: 'Wren', ...data }, { face: '/uploads/wren.png' });
  await token('kes', health);
  await run(db, 'INSERT INTO bank_accounts (username, system, balance) VALUES (?, ?, 50)', ['kes', ID]);
  const moss = (await newCharacter(db, io, { system: ID, username: 'kes', gm: true })).id;
  await named('kes', 'Moss');
  await drain(db);
  return { wren: id, moss };
};
const list = async () => (await gm('get', '/characters')).body;
const away = (id) => get(db, 'SELECT * FROM put_away_characters WHERE id = ?', [id]);
const kept = (id) => get(db, 'SELECT * FROM character_health WHERE sheet_id = ?', [id]);

beforeEach(async () => {
  db = await makeTestDb();
  told = [];
  io = { emit: (event, data) => told.push({ event, data }) };
  await run(db, "CREATE TABLE IF NOT EXISTS initiative_scene (scene_key TEXT PRIMARY KEY, combat_id INTEGER NOT NULL, combatants TEXT NOT NULL DEFAULT '[]')");
  await run(db, "INSERT INTO global_settings (key, value) VALUES ('game_system', ?)", [ID]);
  await install(GAME());
  app = express();
  app.use(express.json());
  app.use('/api/sheets', sheetsRoute(db, io));
});
afterEach(async () => { elevatedUsers.clear(); setAnnouncer(null); await drain(db); db.close(); });

describe('the list', () => {
  it('everyone\'s, by player, the one played first, each with their own health and state', async () => {
    const { wren, moss } = await wrenAway({ hp_current: 0, dying: DEAD });
    const sam = await sheet('Sam', { name: 'Dash' });
    await token('Sam', { hp_current: 0, dying: '{"state":"dying"}' });
    await token('Sam', { hp_current: 3, battle_map_id: 9 });
    await run(db, "UPDATE locations SET hp_current = 11, hp_max = 11 WHERE owner = 'kes'");
    const row = { portrait_url: null, portrait_crop: null, state: null };
    expect(await list()).toEqual([
      { ...row, id: moss, username: 'kes', name: 'Moss', playing: true, hp_current: 11, hp_max: 11 },
      { id: wren, username: 'kes', name: 'Wren', portrait_url: '/uploads/wren.png', portrait_crop: null, playing: false, hp_current: 0, hp_max: 20, state: 'dead' },
      { ...row, id: sam, username: 'Sam', name: 'Dash', playing: true, hp_current: 0, hp_max: 20, state: 'dying' },
    ]);
  });

  it('not a sheet opened and still blank, unless others of theirs are put away; not NPCs, nor another game\'s', async () => {
    await sheet('new', {});
    await sheet('old', { name: 'Else' }, { system: 'generic' });
    await run(db, "INSERT INTO character_sheets (username, system, data, is_npc, npc_label) VALUES ('gm', ?, '{\"name\":\"Rat\"}', 1, 'Rat')", [ID]);
    expect(await list()).toEqual([]);
    const wren = await sheet('kes', { name: 'Wren' });
    const { id } = await newCharacter(db, io, { system: ID, username: 'kes' });
    expect((await list()).map((c) => [c.id, c.name, c.playing, c.hp_max])).toEqual([[id, '', true, null], [wren, 'Wren', false, null]]);
  });

  it('is the main GM\'s, as all of it is: not a player\'s, nor one\'s given editing', async () => {
    elevatedUsers.add('ed');
    expect((await as(EDITOR)('get', '/npcs')).status).toBe(200);
    const { wren } = await wrenAway({ hp_current: 0, dying: DEAD });
    for (const [method, url, body] of [['get', '/characters'], ['get', `/characters/${wren}`], ['post', `/characters/${wren}/back`, {}], ['post', '/characters/to-npc', { ids: [wren] }], ['delete', `/characters/${wren}`]]) {
      expect((await as(PLAYER)(method, url, body)).status, url).toBe(403);
      expect((await as(EDITOR)(method, url, body)).status, url).toBe(403);
    }
    expect((await away(wren)).id).toBe(wren);
    expect((await kept(wren)).hp_current).toBe(0);
  });
});

describe('one put away, looked at', () => {
  it('has their own health, armor, money and conditions, not those of the one played', async () => {
    const { wren, moss } = await wrenAway({ conditions: '[{"id":"sapped","rounds":3}]' });
    const { body } = await gm('get', `/characters/${wren}`);
    expect(body).toMatchObject({ id: wren, username: 'kes', system: ID, portrait_url: '/uploads/wren.png', data: { name: 'Wren', hp: 7, ac: 15, cash: 50 } });
    expect(JSON.parse(body.conditions)).toEqual([{ id: 'sapped' }]);
    const no = await gm('get', `/characters/${moss}`);
    expect([no.status, no.body.error]).toEqual([404, 'They are not put away any more']);
  });

  it('never on a map: none of either', async () => {
    const wren = await sheet('kes', { name: 'Wren' });
    await newCharacter(db, io, { system: ID, username: 'kes' });
    await run(db, 'DELETE FROM character_health');
    expect((await gm('get', `/characters/${wren}`)).body).toMatchObject({ data: { name: 'Wren', hp: null, cash: 0 }, conditions: null });
  });
});

describe('BRING BACK', () => {
  const back = (id) => gm('post', `/characters/${id}/back`, {});

  it('one put away: 1 HP and down no longer, still put away; the one played untouched', async () => {
    const { wren } = await wrenAway({ hp_current: 0, dying: DEAD, conditions: '[{"id":"sapped"}]' });
    const before = await get(db, "SELECT * FROM locations WHERE owner = 'kes'");
    told.length = 0;
    expect((await back(wren)).body).toEqual({ name: 'Wren', playing: false });
    expect(await kept(wren)).toMatchObject({ hp_current: 1, hp_max: 20, dying: null, melee_ac: 15, conditions: '[{"id":"sapped"}]' });
    expect(await get(db, "SELECT * FROM locations WHERE owner = 'kes'")).toEqual(before);
    expect(told.map((t) => t.event)).toEqual(['dataUpdated', 'sheetUpdated']);
    expect((await playCharacter(db, io, { system: ID, username: 'kes', id: wren, gm: true })).ok).toBe(true);
    expect(await get(db, "SELECT hp_current, dying FROM locations WHERE owner = 'kes'")).toEqual({ hp_current: 1, dying: null });
  });

  it('the one played: every token of theirs, and said to them and the GM', async () => {
    const wren = await sheet('kes', { name: 'Wren' });
    await token('kes', { hp_current: 0, dying: DEAD });
    await token('kes', { hp_current: 0, dying: DEAD, battle_map_id: 9 });
    const said = [];
    setAnnouncer((what) => said.push(...what.lines));
    expect((await back(wren)).body).toEqual({ name: 'Wren', playing: true });
    expect(await all(db, "SELECT hp_current, dying FROM locations WHERE owner = 'kes'")).toEqual([{ hp_current: 1, dying: null }, { hp_current: 1, dying: null }]);
    expect(said).toEqual([{ line: 'KES · BACK UP', seenBy: 'kes', account: 'kes' }]);
  });

  it('one played with no token on the map', async () => {
    const wren = await sheet('kes', { name: 'Wren' });
    await token('kes', { hp_current: 0, dying: DEAD });
    await run(db, "DELETE FROM locations WHERE owner = 'kes'");
    expect((await list())[0]).toMatchObject({ hp_current: 0, state: 'dead' });
    expect((await back(wren)).status).toBe(200);
    expect(await kept(wren)).toMatchObject({ hp_current: 1, dying: null });
  });

  it('nobody who is not dead: hurt, dying or well', async () => {
    const { wren, moss } = await wrenAway({ hp_current: 0, dying: '{"state":"dying"}' });
    for (const id of [wren, moss]) expect([(await back(id)).status, (await back(id)).body.error]).toEqual([409, 'They are not dead']);
    expect((await kept(wren)).hp_current).toBe(0);
    expect((await back(999)).status).toBe(404);
  });

  it.each([
    ['below 0 by hand', { model: 'pool' }, { hp_current: -4, hp_max: 20 }, {}, 1, {}],
    ['wounds', { model: 'wounds', count: 3 }, { hp_current: 0, hp_max: 3 }, {}, 1, {}],
    ['boxes of the worst kind', { model: 'typed', types: [{ id: 'bash', label: 'B' }, { id: 'agg', label: 'A' }] }, { hp_current: 0, hp_max: 4 }, { bash: 0, agg: 4 }, 1, { agg: 3 }],
    ['harm past the top, the lower levels free', { model: 'harm', levels: [{ id: 'low', label: 'L', slots: 1 }, { id: 'top', label: 'T', slots: 1 }] }, { hp_current: 0, hp_max: 2 }, { top_1: 'Shot' }, 2, { top_1: '' }],
  ])('as the game heals: %s', async (_what, health, token_, data, hp, patch) => {
    await install({ ...GAME(health), derived: [{ id: 'ward', label: 'Ward', formula: '10' }] });
    const { wren } = await wrenAway({ ...token_, dying: DEAD }, data);
    expect((await back(wren)).status).toBe(200);
    expect(await kept(wren)).toMatchObject({ hp_current: hp, dying: null });
    expect(JSON.parse((await away(wren)).data)).toMatchObject({ name: 'Wren', ...patch });
    // What healing wrote on the sheet, its worked-out numbers follow.
    if (Object.keys(patch).length) expect(JSON.parse((await away(wren)).data).ward).toBe(10);
  });
});

describe('TURN INTO AN NPC', () => {
  const turn = (body) => gm('post', '/characters/to-npc', body);
  const npcs = async () => (await all(db, 'SELECT * FROM character_sheets WHERE is_npc = 1 ORDER BY id')).map((r) => ({ ...r, data: JSON.parse(r.data) }));

  it('a copy at their maximum, with their picture, without the table\'s moment; the player keeps theirs', async () => {
    const { wren } = await wrenAway({ hp_current: 0, dying: DEAD }, { might: 14, inventory: '[{"name":"Rope"}]', _band_condition: 'slow', in_vehicle: 1, _creating: { step: 1 } });
    const before = await away(wren);
    const { body } = await turn({ ids: [wren], folder: 'Graves', header_id: 4 });
    expect(body.made).toEqual([{ id: expect.any(Number), npc_label: 'Wren' }]);
    const [npc] = await npcs();
    expect(npc).toMatchObject({ npc_label: 'Wren', portrait_url: '/uploads/wren.png', folder: 'Graves', header_id: 4, system: ID, username: 'gm' });
    expect(npc.data).toMatchObject({ name: 'Wren', might: 14, inventory: '[{"name":"Rope"}]', hp_max: 20 });
    expect(Object.keys(npc.data).filter((k) => ['_band_condition', 'in_vehicle', '_creating'].includes(k))).toEqual([]);
    expect(await away(wren)).toEqual(before);
    expect((await gm('get', '/npcs')).body).toMatchObject([{ npc_label: 'Wren', hp_max: 20 }]);
  });

  it('several, played and put away, each its own name where one is taken; one with no name, by their player', async () => {
    const { wren, moss } = await wrenAway();
    const sam = await sheet('Sam', { might: 3 });
    await run(db, "INSERT INTO character_sheets (username, system, data, is_npc, npc_label) VALUES ('gm', ?, '{}', 1, 'WREN')", [ID]);
    const { body } = await turn({ ids: [wren, moss, sam] });
    expect(body.made.map((m) => m.npc_label).sort()).toEqual(['Moss', 'Sam', 'Wren 2']);
    expect((await npcs()).slice(1).map((n) => [n.data.name, n.folder, n.header_id]).sort()).toEqual([['Moss', null, null], ['Sam', null, null], ['Wren 2', null, null]]);
  });

  it('a feature\'s part of the maximum is counted once, on the map or off it', async () => {
    await install({ ...GAME(), choices: [{ id: 'feats', one: 'Feat', many: 'Feats', options: [{ id: 'tough', label: 'Tough', features: [{ id: 'more', label: 'More', modifiers: [{ target: 'hp_max', amount: '3' }] }] }] }] });
    const wren = await sheet('kes', { name: 'Wren', _choices: { feats: [{ option: 'tough' }] } });
    const at = await token('kes', { hp_max: 23 });
    await run(db, 'UPDATE character_sheets SET data = json_set(data, \'$._token_max\', json(?)) WHERE id = ?', [JSON.stringify({ token: at, amount: 3 }), wren]);
    await turn({ ids: [wren] });
    await newCharacter(db, io, { system: ID, username: 'kes' });
    await turn({ ids: [wren] });
    expect((await npcs()).map((n) => n.data.hp_max)).toEqual([23, 23]);
  });

  it('two of one name at once are told apart', async () => {
    const ids = [await sheet('kes', { name: 'Wren' }), await sheet('Sam', { name: 'wren' })];
    expect((await turn({ ids })).body.made.map((m) => m.npc_label)).toEqual(['Wren', 'wren 2']);
  });

  it('nobody asked for, or nobody there', async () => {
    expect((await turn({})).status).toBe(400);
    expect((await turn({ ids: [999] })).status).toBe(404);
    expect(await npcs()).toEqual([]);
  });
});

describe('REMOVE', () => {
  it('one put away, for good, their kept health too; the one played and others\' stay', async () => {
    const { wren, moss } = await wrenAway();
    const sam = await sheet('Sam', { name: 'Dash' });
    told.length = 0;
    expect((await gm('delete', `/characters/${wren}`)).body).toEqual({ name: 'Wren' });
    expect([await away(wren), await kept(wren)]).toEqual([undefined, undefined]);
    expect((await list()).map((c) => c.id)).toEqual([moss, sam]);
    expect(told).toEqual([{ event: 'sheetUpdated', data: { username: 'kes', system: ID } }]);
  });

  it('never the one being played', async () => {
    const { moss } = await wrenAway();
    const no = await gm('delete', `/characters/${moss}`);
    expect([no.status, no.body.error]).toEqual([409, 'They are being played. Play another of theirs first']);
    expect((await list()).map((c) => c.name)).toEqual(['Moss', 'Wren']);
  });
});
