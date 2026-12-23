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
    expect(res.body).toEqual({ name: gangs.name, at: 0, npcs: [v, d], headers: [] });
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
    expect(res.body).toEqual({ was: [{ id: v, folder: 'Gangs', header_id: null }, { id: d, folder: null, header_id: null }, { id: r, folder: 'Gangs', header_id: null }] });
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

describe('headers inside a folder', () => {
  /** Each folder's headers by name, and each NPC's. */
  const heads = async () => Object.fromEntries((await gm('get', '/npc-folders')).body.map((f) => [f.name, f.headers.map((h) => h.name)]));
  const under = async () => {
    const all_ = (await gm('get', '/npc-folders')).body.flatMap((f) => f.headers);
    return Object.fromEntries((await gm('get', '/npcs')).body.map((n) => [n.npc_label, all_.find((h) => h.id === n.header_id)?.name ?? null]));
  };
  const head = async (folder, name, more = {}) => (await gm('post', `/npc-folders/${folder}/headers`, { name, ...more })).body.id;
  let inn; let shop; let cellar; let upstairs; let rat; let bard;
  beforeEach(async () => {
    [inn, shop] = [await make('Inn'), await make('Shop')];
    [cellar, upstairs] = [await head(inn, 'Cellar'), await head(inn, ' Up  stairs ')];
    rat = (await gm('post', '/npcs', { npc_label: 'Rat', folder: 'Inn', header_id: cellar })).body.id;
    bard = await npc('Bard', 'inn');
  });

  it('made last, each folder its own; an NPC made under one', async () => {
    expect(await heads()).toEqual({ Inn: ['Cellar', 'Up stairs'], Shop: [] });
    // The same name in another folder is another header; ALL is as good as any.
    await head(shop, 'cellar');
    await head(shop, 'All');
    expect(await heads()).toEqual({ Inn: ['Cellar', 'Up stairs'], Shop: ['cellar', 'All'] });
    expect(await under()).toEqual({ Bard: null, Rat: 'Cellar' });
  });

  it('refused: no name, one too long, one there already, a folder or header not there or another game\'s', async () => {
    const said = async (...args) => { const r = await gm(...args); return [r.status, r.body.error]; };
    expect(await said('post', `/npc-folders/${inn}/headers`, { name: ' ' })).toEqual([400, 'A header needs a name']);
    expect(await said('post', `/npc-folders/${inn}/headers`, { name: 'x'.repeat(41) })).toEqual([400, 'A header\'s name is 40 letters at most']);
    expect(await said('post', `/npc-folders/${inn}/headers`, { name: 'CELLAR' })).toEqual([409, 'There is already a header CELLAR here']);
    expect(await said('put', `/npc-headers/${upstairs}`, { name: 'cellar' })).toEqual([409, 'There is already a header CELLAR here']);
    expect(await said('post', `/npc-folders/${inn}/headers`, { name: 'Attic', npcs: 3 })).toEqual([400, 'npcs is a list of ids']);
    expect(await said('put', `/npc-folders/${inn}/headers`, {})).toEqual([400, 'ids is a list of ids']);
    expect(await said('post', '/npc-folders/999/headers', { name: 'Attic' })).toEqual([404, 'No such folder']);
    expect(await said('delete', '/npc-headers/999')).toEqual([404, 'No such header']);
    await run(db, "UPDATE global_settings SET value = 'generic' WHERE key = 'game_system'");
    expect(await said('put', `/npc-headers/${cellar}`, { name: 'X' })).toEqual([404, 'No such header']);
    expect(await said('post', `/npc-folders/${inn}/headers`, { name: 'X' })).toEqual([404, 'No such folder']);
    await run(db, "UPDATE global_settings SET value = 'cyberpunk_red' WHERE key = 'game_system'");
    expect(await heads()).toEqual({ Inn: ['Cellar', 'Up stairs'], Shop: [] });
  });

  it('renamed, its NPCs still under it; put in order, one of another folder passed over', async () => {
    expect((await gm('put', `/npc-headers/${cellar}`, { name: 'CELLAR' })).body).toEqual({ id: cellar, name: 'CELLAR', was: 'Cellar' });
    expect(await under()).toEqual({ Bard: null, Rat: 'CELLAR' });
    const other = await head(shop, 'Counter');
    const back = await head(shop, 'Back room');
    expect((await gm('put', `/npc-folders/${inn}/headers`, { ids: [back, other, upstairs] })).body).toEqual({ was: [cellar, upstairs] });
    expect(await heads()).toEqual({ Inn: ['Up stairs', 'CELLAR'], Shop: ['Counter', 'Back room'] });
  });

  it('deleted, its NPCs left in the folder; put back where it was with those still in the folder', async () => {
    await gm('post', '/npcs/move', { moves: [{ id: bard, folder: 'Inn', header_id: cellar }] });
    const res = await gm('delete', `/npc-headers/${cellar}`);
    expect(res.body).toEqual({ folder_id: inn, name: 'Cellar', at: 0, npcs: [rat, bard] });
    expect(await heads()).toEqual({ Inn: ['Up stairs'], Shop: [] });
    expect(await inFolders()).toEqual({ Rat: 'Inn', Bard: 'Inn' });
    expect(await under()).toEqual({ Rat: null, Bard: null });
    // Let go, not left pointing at one that is gone.
    expect(await all(db, 'SELECT header_id FROM character_sheets WHERE header_id IS NOT NULL')).toEqual([]);
    await gm('post', '/npcs/move', { moves: [{ id: bard, folder: 'Shop' }] });
    // One who came into the folder meanwhile, under none, stays so.
    await gm('post', '/npcs', { npc_label: 'Cat', folder: 'Inn' });
    await gm('post', `/npc-folders/${inn}/headers`, res.body);
    expect(await heads()).toEqual({ Inn: ['Cellar', 'Up stairs'], Shop: [] });
    expect(await under()).toEqual({ Rat: 'Cellar', Bard: null, Cat: null });
  });

  it('NPCs moved under one, back out to the folder, and undone; one of another folder is no header here', async () => {
    const res = await gm('post', '/npcs/move', { moves: [{ id: rat, folder: 'INN', header_id: upstairs }, { id: bard, folder: 'Shop', header_id: upstairs }] });
    expect(res.body).toEqual({ was: [{ id: rat, folder: 'Inn', header_id: cellar }, { id: bard, folder: 'inn', header_id: null }] });
    expect(await under()).toEqual({ Rat: 'Up stairs', Bard: null });
    expect((await all(db, 'SELECT header_id FROM character_sheets WHERE id = ?', [bard]))[0].header_id).toBeNull();
    await gm('post', '/npcs/move', { moves: res.body.was });
    expect(await under()).toEqual({ Rat: 'Cellar', Bard: null });
    await gm('post', '/npcs/move', { moves: [{ id: rat, folder: 'Inn' }] });
    expect(await under()).toEqual({ Rat: null, Bard: null });
    expect((await gm('post', '/npcs/move', { moves: [{ id: rat, folder: 'Inn', header_id: 'x' }] })).status).toBe(400);
  });

  it('the folder renamed keeps them; deleted takes them, and put back brings them, in order, with their NPCs', async () => {
    await gm('put', '/npc-folders/' + inn, { name: 'Tavern' });
    expect(await under()).toEqual({ Rat: 'Cellar', Bard: null });
    const res = await gm('delete', '/npc-folders/' + inn);
    expect(res.body).toEqual({ name: 'Tavern', at: 0, npcs: [rat, bard], headers: [{ name: 'Cellar', npcs: [rat] }, { name: 'Up stairs', npcs: [] }] });
    expect(await all(db, 'SELECT * FROM npc_headers')).toEqual([]);
    await gm('post', '/npc-folders', res.body);
    expect(await heads()).toEqual({ Tavern: ['Cellar', 'Up stairs'], Shop: [] });
    expect(await under()).toEqual({ Rat: 'Cellar', Bard: null });
    expect((await gm('post', '/npc-folders', { name: 'X', headers: 'none' })).status).toBe(400);
  });
});

describe('COPY', () => {
  const sheetOf = async (id) => JSON.parse((await get(db, 'SELECT data FROM character_sheets WHERE id = ?', [id])).data);
  const made = async (body) => (await gm('post', '/npcs/copy', body)).body.made;

  it('a new NPC beside it, under its header, with a sheet of its own and the next name free', async () => {
    const inn = await make('Inn');
    const cellar = (await gm('post', `/npc-folders/${inn}/headers`, { name: 'Cellar' })).body.id;
    const rat = (await gm('post', '/npcs', { npc_label: 'Rat', folder: 'Inn', header_id: cellar, data: { name: 'Rat', hp_max: 4, notes: 'Bites' } })).body.id;
    await run(db, "UPDATE character_sheets SET portrait_url = '/uploads/rat.png' WHERE id = ?", [rat]);
    const [first] = await made({ ids: [rat] });
    expect(first).toEqual({ id: expect.any(Number), npc_label: 'Rat 2' });
    // Of a copy, the next number, not "Rat 2 2"; and a name taken in capitals is taken.
    await npc('RAT 3');
    const [next] = await made({ ids: [first.id] });
    expect(next.npc_label).toBe('Rat 4');
    expect((await gm('get', '/npcs')).body.find((n) => n.id === first.id)).toMatchObject({ folder: 'Inn', header_id: cellar, portrait_url: '/uploads/rat.png', hp_max: 4, on_map: 0 });
    expect(await sheetOf(first.id)).toEqual({ name: 'Rat 2', hp_max: 4, notes: 'Bites' });
    await gm('put', `/npcs/${first.id}`, { fields: { notes: 'Tame' } });
    expect((await sheetOf(rat)).notes).toBe('Bites');
  });

  it('several into a folder, each its own name; one there twice or gone is no trouble', async () => {
    const [a, b] = [await npc('Guard', 'Gate'), await npc('Guard', 'Wall')];
    await make('Shop');
    expect((await made({ ids: [a, b, a, 999], folder: 'Shop' })).map((m) => m.npc_label)).toEqual(['Guard 2', 'Guard 3']);
    expect((await gm('get', '/npcs')).body.filter((n) => n.folder === 'Shop').map((n) => n.npc_label)).toEqual(['Guard 2', 'Guard 3']);
    const shop = (await gm('get', '/npc-folders')).body.find((f) => f.name === 'Shop').id;
    const door = (await gm('post', `/npc-folders/${shop}/headers`, { name: 'Door' })).body.id;
    const [inShop] = await made({ ids: [a], folder: 'Shop', header_id: door });
    expect((await gm('get', '/npcs')).body.find((n) => n.id === inShop.id)).toMatchObject({ npc_label: 'Guard 4', folder: 'Shop', header_id: door });
    expect((await made({ ids: [a], folder: null })).map((m) => m.npc_label)).toEqual(['Guard 5']);
    expect((await gm('get', '/npcs')).body.find((n) => n.npc_label === 'Guard 5').folder).toBeNull();
  });

  it('a sheet\'s own Name that isn\'t the library\'s is left; a token\'s max health is the copy\'s, and its token not', async () => {
    const vic = (await gm('post', '/npcs', { npc_label: 'Vic (spy)', data: { name: 'Vic', hp_max: 10 } })).body.id;
    const token = (await run(db, "INSERT INTO locations (name, shape, hp_max) VALUES ('Vic', 'enemy_rhombus', 35)")).lastID;
    await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, ?)', [token, vic]);
    const [copy] = await made({ ids: [vic] });
    expect(copy.npc_label).toBe('Vic (spy) 2');
    expect(await sheetOf(copy.id)).toEqual({ name: 'Vic', hp_max: 35 });
    expect((await gm('get', '/npcs')).body.find((n) => n.id === copy.id).on_map).toBe(0);
  });

  it('none, another game\'s, or a player\'s: refused', async () => {
    const [e, p] = [await npc('Else', null, 'generic'), await npc('Pia', null, 'cyberpunk_red', 0)];
    expect((await gm('post', '/npcs/copy', { ids: [e, p] })).status).toBe(404);
    for (const ids of [undefined, [], 'all']) expect((await gm('post', '/npcs/copy', { ids })).status).toBe(400);
    expect(await all(db, 'SELECT id FROM character_sheets')).toHaveLength(2);
  });
});

describe('who may', () => {
  it('a player is refused each, and one signed out; one the GM lends editing has them, as the rest of the library', async () => {
    const id = await make('Guard');
    const tries = [['get', '/npc-folders'], ['post', '/npc-folders', { name: 'X' }], ['put', '/npc-folders/order', { ids: [] }], ['put', `/npc-folders/${id}`, { name: 'X' }], ['delete', `/npc-folders/${id}`], ['post', '/npcs/move', { moves: [] }],
      ['post', `/npc-folders/${id}/headers`, { name: 'X' }], ['put', `/npc-folders/${id}/headers`, { ids: [] }], ['put', '/npc-headers/1', { name: 'X' }], ['delete', '/npc-headers/1'], ['post', '/npcs/copy', { ids: [] }]];
    for (const [m, url, body] of tries) {
      expect((await as(PLAYER)(m, url, body)).status, url).toBe(403);
      expect((await request(app)[m](`/api/sheets${url}`).send(body)).status, url).toBe(401);
    }
    auth.elevatedUsers.add('wisp');
    expect((await as(EDITOR)('get', '/npc-folders')).body).toEqual([{ id, name: 'Guard', headers: [] }]);
    auth.elevatedUsers.delete('wisp');
    expect((await as(EDITOR)('get', '/npc-folders')).status).toBe(401);
    expect(await get(db, 'SELECT name FROM npc_folders')).toEqual({ name: 'Guard' });
  });
});
