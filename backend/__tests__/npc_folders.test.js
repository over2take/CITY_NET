import { describe, it, expect, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createRequire } from 'module';
import { makeTestDb, get, all, run } from './helpers/testDb.js';

// The same module the routes hold, so a grant made here is seen there.
const require = createRequire(import.meta.url);
const sheetsRouteFactory = require('../routes/sheets.js');
const auth = require('../middleware/auth.js');

/**
 * NPC_LIBRARY.EXE's folders (2026-12-22; approved mockup docs/mockups/npc-library.html): made empty, renamed, ordered and deleted,
 * NPCs moved into them, each answering with what UNDO sends back. Each game's own; the GM's, and an editor's.
 */

const ADMIN = jwt.sign({ id: 1, username: 'admin', role: 'admin', isTemporary: false }, 'test-secret');
const EDITOR = jwt.sign({ username: 'wisp', isTemporary: true }, 'test-secret');
const PLAYER = jwt.sign({ username: 'ghost', role: 'player' }, 'test-secret');
let db;
let app;

const as = (token) => (method, url, body) => {
  const r = request(app)[method](`/api/sheets${url}`).set('Authorization', `Bearer ${token}`);
  return body === undefined ? r : r.send(body);
};
const gm = as(ADMIN);
const npc = async (label, folder = null, system = 'cyberpunk_red', isNpc = 1) =>
  (await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc, npc_label, folder) VALUES (?, ?, ?, ?, ?, ?)', [`gm${label}`, system, '{}', isNpc, label, folder])).lastID;
const names = async () => (await gm('get', '/npc-folders')).body.map((f) => f.name);
const inFolders = async () => Object.fromEntries((await all(db, 'SELECT npc_label, folder FROM character_sheets ORDER BY id')).map((r) => [r.npc_label, r.folder]));
const make = async (name, more = {}) => (await gm('post', '/npc-folders', { name, ...more })).body.id;

beforeEach(async () => {
  db = await makeTestDb();
  app = express();
  app.use(express.json());
  app.use('/api/sheets', sheetsRouteFactory(db, { emit: () => {} }));
  await run(db, "INSERT INTO global_settings (key, value) VALUES ('game_system', 'cyberpunk_red')");
});

describe('the folders listed', () => {
  it('those the NPCs named before there were folders are made, by name, one for two spellings; no NPC is lost', async () => {
    await npc('Jack', 'Tygers');
    await npc('Vic', 'gangs');
    await npc('Doc', ' GANGS ');
    await npc('Rat');
    await npc('Blank', '  ');
    await npc('Else', 'Elsewhere', 'generic');
    await npc('Player', 'Not an NPC', 'cyberpunk_red', 0);
    const res = await gm('get', '/npc-folders');
    expect(res.status).toBe(200);
    expect(res.body.map((f) => f.name)).toEqual(['GANGS', 'Tygers']);
    expect(await inFolders()).toEqual({ Jack: 'Tygers', Vic: 'GANGS', Doc: 'GANGS', Rat: null, Blank: '  ', Else: 'Elsewhere', Player: 'Not an NPC' });
    // Asked again, the same ones.
    expect((await gm('get', '/npc-folders')).body).toEqual(res.body);
  });

  it('one typed making an NPC joins the end; one spelled another way is the one there', async () => {
    await make('Zoo');
    await gm('post', '/npcs', { npc_label: 'Ape', folder: 'zoo' });
    await gm('post', '/npcs', { npc_label: 'Guard', folder: 'Barracks' });
    expect(await names()).toEqual(['Zoo', 'Barracks']);
    expect(await inFolders()).toEqual({ Ape: 'Zoo', Guard: 'Barracks' });
  });

  it('asked for twice at once, each folder is made once', async () => {
    await npc('Jack', 'Tygers');
    await Promise.all([gm('get', '/npc-folders'), gm('get', '/npc-folders')]);
    expect(await names()).toEqual(['Tygers']);
  });
});

describe('made', () => {
  it('empty, last, its name tidied; kept with nobody in it', async () => {
    const res = await gm('post', '/npc-folders', { name: '  City   Guard ' });
    expect(res.body).toEqual({ id: expect.any(Number), name: 'City Guard' });
    await make('Attic');
    expect(await names()).toEqual(['City Guard', 'Attic']);
  });

  it('refused: no name, one too long, one there already however spelled, one of the library\'s own', async () => {
    await make('Guard');
    const said = async (body) => { const r = await gm('post', '/npc-folders', body); return [r.status, r.body.error]; };
    expect(await said({})).toEqual([400, 'A folder needs a name']);
    expect(await said({ name: '   ' })).toEqual([400, 'A folder needs a name']);
    expect(await said({ name: 7 })).toEqual([400, 'A folder needs a name']);
    expect(await said({ name: 'x'.repeat(41) })).toEqual([400, 'A folder\'s name is 40 letters at most']);
    expect(await said({ name: 'GUARD' })).toEqual([409, 'There is already a folder GUARD']);
    expect(await said({ name: 'unfiled' })).toEqual([409, 'UNFILED is always there. Pick another name']);
    expect(await said({ name: 'player  characters' })).toEqual([409, 'PLAYER CHARACTERS is always there. Pick another name']);
    expect(await said({ name: 'Fine', npcs: 'all' })).toEqual([400, 'npcs is a list of ids']);
    expect(await names()).toEqual(['Guard']);
    await make('x'.repeat(40));
    expect(await names()).toHaveLength(2);
  });

  it('each game has its own', async () => {
    await make('Guard');
    await run(db, "UPDATE global_settings SET value = 'generic' WHERE key = 'game_system'");
    expect(await names()).toEqual([]);
    await make('Guard');
    expect(await names()).toEqual(['Guard']);
  });
});

describe('renamed', () => {
  it('its NPCs with it, another game\'s of that name left; what it was called comes back', async () => {
    await npc('Vic', 'Gangs');
    await npc('Doc', 'gangs');
    await npc('Else', 'Gangs', 'generic');
    await npc('Jack', 'Tygers');
    const [gangs] = (await gm('get', '/npc-folders')).body;
    const res = await gm('put', `/npc-folders/${gangs.id}`, { name: 'Crews' });
    expect(res.body).toEqual({ id: gangs.id, name: 'Crews', was: gangs.name });
    expect(await names()).toEqual(['Crews', 'Tygers']);
    expect(await inFolders()).toEqual({ Vic: 'Crews', Doc: 'Crews', Else: 'Gangs', Jack: 'Tygers' });
  });

  it('to its own name spelled another way, yes; to another\'s, no; one not there, no', async () => {
    const id = await make('Guard');
    await make('Attic');
    expect((await gm('put', `/npc-folders/${id}`, { name: 'GUARD' })).body.name).toBe('GUARD');
    const taken = await gm('put', `/npc-folders/${id}`, { name: 'attic' });
    expect([taken.status, taken.body.error]).toEqual([409, 'There is already a folder ATTIC']);
    expect((await gm('put', '/npc-folders/999', { name: 'X' })).status).toBe(404);
    expect(await names()).toEqual(['GUARD', 'Attic']);
  });

  it('while the list is asked for, the old name never comes back', async () => {
    await npc('Vic', 'Gangs');
    const [gangs] = (await gm('get', '/npc-folders')).body;
    await Promise.all([gm('put', `/npc-folders/${gangs.id}`, { name: 'Crews' }), gm('get', '/npc-folders'), gm('get', '/npc-folders')]);
    expect(await names()).toEqual(['Crews']);
  });
});

describe('put in order', () => {
  it('as sent; one left out goes after, one not there is passed over; the order before comes back', async () => {
    const [a, b, c] = [await make('A'), await make('B'), await make('C')];
    const res = await gm('put', '/npc-folders/order', { ids: [c, 999, a, c] });
    expect(res.body).toEqual({ was: [a, b, c] });
    expect(await names()).toEqual(['C', 'A', 'B']);
    await gm('put', '/npc-folders/order', { ids: res.body.was });
    expect(await names()).toEqual(['A', 'B', 'C']);
    expect((await gm('put', '/npc-folders/order', {})).status).toBe(400);
    // Only one sent: the rest after it, as they were.
    await gm('put', '/npc-folders/order', { ids: [c] });
    expect(await names()).toEqual(['C', 'A', 'B']);
  });

  it('another game\'s folders stay as they are', async () => {
    const [a, b] = [await make('A'), await make('B')];
    await run(db, "UPDATE global_settings SET value = 'generic' WHERE key = 'game_system'");
    await gm('put', '/npc-folders/order', { ids: [b, a] });
    await run(db, "UPDATE global_settings SET value = 'cyberpunk_red' WHERE key = 'game_system'");
    expect(await names()).toEqual(['A', 'B']);
  });
});

describe('deleted', () => {
  it('its NPCs go to UNFILED, none deleted; put back where it was with them in it', async () => {
    const [v, d] = [await npc('Vic', 'Gangs'), await npc('Doc', 'gangs')];
    await npc('Jack', 'Tygers');
    await npc('Else', 'Gangs', 'generic');
    const [gangs] = (await gm('get', '/npc-folders')).body;
    const res = await gm('delete', `/npc-folders/${gangs.id}`);
    expect(res.body).toEqual({ name: gangs.name, at: 0, npcs: [v, d] });
    expect(await names()).toEqual(['Tygers']);
    expect(await inFolders()).toEqual({ Vic: null, Doc: null, Jack: 'Tygers', Else: 'Gangs' });
    // One gone meanwhile isn't brought back.
    await gm('delete', `/npcs/${d}`);
    expect((await gm('post', '/npc-folders', res.body)).status).toBe(200);
    expect(await names()).toEqual([gangs.name, 'Tygers']);
    expect(await inFolders()).toEqual({ Vic: gangs.name, Jack: 'Tygers', Else: 'Gangs' });
    expect((await gm('delete', '/npc-folders/999')).status).toBe(404);
  });
});

describe('NPCs moved', () => {
  it('several at once, to a folder however it is typed, a new one, or none; where each was comes back', async () => {
    await make('Tygers');
    const [v, d, r] = [await npc('Vic', 'Gangs'), await npc('Doc'), await npc('Rat', 'Gangs')];
    const res = await gm('post', '/npcs/move', { moves: [{ id: v, folder: 'TYGERS' }, { id: d, folder: 'Docks' }, { id: r, folder: null }, { id: 999, folder: null }] });
    expect(res.body).toEqual({ was: [{ id: v, folder: 'Gangs' }, { id: d, folder: null }, { id: r, folder: 'Gangs' }] });
    expect(await inFolders()).toEqual({ Vic: 'Tygers', Doc: 'Docks', Rat: null });
    expect(await names()).toEqual(['Tygers', 'Docks']);
    await gm('post', '/npcs/move', { moves: res.body.was });
    expect(await inFolders()).toEqual({ Vic: 'Gangs', Doc: null, Rat: 'Gangs' });
  });

  it('a name that can\'t be stops it before anyone moves; another game\'s NPC and a player\'s sheet aren\'t moved', async () => {
    const [v, e, p] = [await npc('Vic'), await npc('Else', null, 'generic'), await npc('Pia', null, 'cyberpunk_red', 0)];
    expect((await gm('post', '/npcs/move', { moves: [{ id: v, folder: 'Docks' }, { id: v, folder: 'x'.repeat(41) }] })).status).toBe(400);
    expect((await gm('post', '/npcs/move', { moves: [{ id: e, folder: 'Docks' }, { id: p, folder: 'Docks' }] })).status).toBe(404);
    for (const moves of [undefined, [], [{ id: 'x', folder: null }], [{ id: v }], [null]]) expect((await gm('post', '/npcs/move', { moves })).status).toBe(400);
    expect(await inFolders()).toEqual({ Vic: null, Else: null, Pia: null });
  });
});

describe('who may', () => {
  it('a player is refused each, and one signed out; one the GM lends editing has them, as the rest of the library', async () => {
    const id = await make('Guard');
    const tries = [['get', '/npc-folders'], ['post', '/npc-folders', { name: 'X' }], ['put', '/npc-folders/order', { ids: [] }], ['put', `/npc-folders/${id}`, { name: 'X' }], ['delete', `/npc-folders/${id}`], ['post', '/npcs/move', { moves: [] }]];
    for (const [m, url, body] of tries) {
      expect((await as(PLAYER)(m, url, body)).status, url).toBe(403);
      expect((await request(app)[m](`/api/sheets${url}`).send(body)).status, url).toBe(401);
    }
    auth.elevatedUsers.add('wisp');
    expect((await as(EDITOR)('get', '/npc-folders')).body).toEqual([{ id, name: 'Guard' }]);
    auth.elevatedUsers.delete('wisp');
    expect((await as(EDITOR)('get', '/npc-folders')).status).toBe(401);
    expect(await get(db, 'SELECT name FROM npc_folders')).toEqual({ name: 'Guard' });
  });
});
