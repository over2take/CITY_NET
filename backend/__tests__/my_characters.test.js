/**
 * What MY_CHARACTERS.EXE is told and may do (Phase 9, 2026-12-22): each character's card, who is told one is dead, when a player may
 * switch at this table, one put away looked at, a file brought in as a new one, and the picture behind a card.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createRequire } from 'module';
import { makeTestDb, run, get, all } from './helpers/testDb.js';
import { drain } from './helpers/until.js';

process.env.JWT_SECRET = 'test-secret';
process.env.DICE_ANIM_MS = '0';
const require_ = createRequire(import.meta.url);
const { WRENKEEP, WREN: HARD_DAY } = require_('./fixtures/wrenKeep');
const { cardWords, beingMade } = require_('../sheets/characterCard');
const { MOST, SWITCHING_SETTING, charactersOf, playCharacter, newCharacter } = require_('../sheets/characterLibrary');
const { exportCharacter } = require_('../sheets/characterFile');
const { CREATING_KEY } = require_('../systemBuilder/creation');
const { registerCharacterLibraryHandlers } = require_('../sockets/characterLibrary');
const { registerCharacterFileHandlers } = require_('../sockets/characterFile');
const { TABLES, COLUMNS } = require_('../sheets/characterTables');
const sqlite = require_('sqlite3');
const sheetsRoute = require_('../routes/sheets.js');
const runtime = require_('../systemBuilder/runtime');

const ID = 'sys_wrenkeepwrenkeep';
const PLAYER = (username) => jwt.sign({ username, role: 'player' }, 'test-secret');
const GM = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');
/** Without the feat that raises their maximum, so 38 is 38. */
const WREN = { ...HARD_DAY, _choices: { classes: HARD_DAY._choices.classes } };
const DEAD = '{"state":"dead","saves":0,"fails":3}';
const GAME = {
  ...WRENKEEP,
  creation: { on: true },
  choices: [
    { id: 'species', one: 'Species', many: 'Species', options: [{ id: 'dwarf', label: 'Dwarf' }, { id: 'elf', label: 'Elf' }] },
    ...WRENKEEP.choices.map((c) => (c.id === 'feats' ? { ...c, picks: 'any' } : { ...c, picks: 'any', options: [...c.options, { id: 'mage', label: 'Mage' }] })),
    { id: 'origins', one: 'Origin', many: 'Origins', options: [{ id: 'sailor', label: 'Sailor' }] },
    { id: 'signs', one: 'Sign', many: 'Signs', options: [{ id: 'owl', label: 'Owl' }] },
    { id: 'scars', one: 'Scar', many: 'Scars', picks: 1, again: true, options: [{ id: 'burn', label: 'Burn' }] },
    { id: 'rites', one: 'Rite', many: 'Rites', picked: 'everyone', options: [{ id: 'dawn', label: 'Dawn' }] },
  ],
};

let db;
let wren;
let switched;
let handlers;
const install = async (definition) => {
  const text = JSON.stringify(definition);
  await run(db, 'INSERT OR REPLACE INTO custom_systems (id, name, draft, published, version, origin) VALUES (?, ?, ?, ?, 3, ?)', [ID, definition.name, text, text, ID]);
  await new Promise((ok) => runtime.load(db, ok));
};
const io = { emit: () => {} };
const kes = { system: ID, username: 'kes' };
const rule = (value) => run(db, 'INSERT OR REPLACE INTO global_settings (key, value) VALUES (?, ?)', [SWITCHING_SETTING, value]);
const token = (more = {}) => {
  const row = { name: 'Wren', shape: 'rhombus', owner: 'kes', x: 0, y: 0, z: 0, hp_current: 9, hp_max: 38, hp_temp: 0, melee_ac: 15, conditions: '[{"id":"sapped"}]', ...more };
  return run(db, `INSERT INTO locations (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`, Object.values(row));
};
/** Someone at the table: `editor` a player the GM let edit. */
const join = (userName, { isAdmin = false, editor = false } = {}) => {
  const h = {};
  const socket = { id: userName, on: (e, fn) => { h[e] = fn; } };
  const with_ = { io, db, userSockets: new Map([[userName, { userName, isAdmin }]]), isAdminSocket: () => isAdmin || editor, getGameSystem: (cb) => cb(null, ID), switched: (u) => switched.push(u) };
  registerCharacterLibraryHandlers(socket, with_);
  registerCharacterFileHandlers(socket, with_);
  return (event, payload = {}) => new Promise((ok) => h[event](payload, ok));
};
const cards = async () => (await charactersOf(db, kes)).map((c) => [c.name, c.state]);

beforeEach(async () => {
  db = await makeTestDb();
  switched = [];
  handlers = join('kes');
  await run(db, "CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)");
  await run(db, "CREATE TABLE IF NOT EXISTS initiative_scene (scene_key TEXT PRIMARY KEY, combat_id INTEGER NOT NULL, combatants TEXT NOT NULL DEFAULT '[]')");
  await install(GAME);
  await run(db, "INSERT OR REPLACE INTO global_settings (key, value) VALUES ('game_system', ?)", [ID]);
  wren = (await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (?, ?, ?, 0)', ['kes', ID, JSON.stringify(WREN)])).lastID;
});
afterEach(async () => { vi.restoreAllMocks(); await drain(db); db.close(); });

describe('the words on a card', () => {
  const words = (picks, more = {}) => cardWords(ID, { name: 'A', _choices: picks, ...more });
  it('their level, what they took from lists that give one, and their classes', () => {
    expect(words({ species: [{ option: 'dwarf' }], classes: [{ option: 'soldier', level: 3 }, { option: 'mage', level: 1 }], feats: [{ option: 'tough' }], scars: [{ option: 'burn' }] }))
      .toEqual(['LEVEL 4', 'DWARF', 'SOLDIER, MAGE']);
    // No more than two such, and never a list everyone has, or one more can be taken from.
    expect(words({ species: [{ option: 'dwarf' }], origins: [{ option: 'sailor' }], signs: [{ option: 'owl' }] })).toEqual(['DWARF', 'SAILOR']);
    expect(words({})).toEqual([]);
    // One past what a list gives counts for nothing.
    expect(words({ species: [{ option: 'dwarf' }, { option: 'elf' }] })).toEqual(['DWARF']);
  });

  it('a typed level where no list gives one', async () => {
    expect(words({}, { level: 6 })).toEqual([]);
    await install({ ...GAME, choices: GAME.choices.filter((c) => !c.levelled) });
    expect(words({ species: [{ option: 'dwarf' }] }, { level: 6 })).toEqual(['LEVEL 6', 'DWARF']);
    expect(words({}, { level: 'six' })).toEqual([]);
  });

  it.each([
    ['cyberpunk_red', { role: 'Solo', level: 3 }, ['SOLO']], ['cities_without_number', { background: ' Ganger ', level: 3 }, ['LEVEL 3', 'GANGER']],
    ['shadowrun_6e', { metatype: 'Troll', role: 'Decker' }, ['TROLL', 'DECKER']], ['generic', { concept: 'x'.repeat(60) }, ['X'.repeat(40)]], ['generic', {}, []], ['gone', { role: 'Solo' }, []],
  ])('in %s, what its sheet has under the name', (system, data, said) => { expect(cardWords(system, data)).toEqual(said); });

  it('being made: blank, or partway through', () => {
    expect([beingMade(ID, {}), beingMade('generic', {}), beingMade('generic', { name: 'A' }), beingMade(ID, { name: 'A' })]).toEqual([true, true, false, false]);
    expect(beingMade(ID, { [CREATING_KEY]: { step: 'stats' } })).toBe(true);
  });
});

describe('who is told one is dead', () => {
  it('their player and the GM; anyone else, that they are dying', async () => {
    await token({ dying: DEAD });
    const state = async (as, payload) => (await as('listCharacters', payload)).characters[0].state;
    expect(await state(handlers)).toBe('dead');
    expect(await state(join('gm', { isAdmin: true }), { username: 'kes' })).toBe('dead');
    expect(await state(join('ed', { editor: true }), { username: 'kes' })).toBe('dying');
  });

  it('the one played is first even so, and the dead put away are last', async () => {
    await token({ dying: DEAD });
    await newCharacter(db, io, kes);
    await run(db, "UPDATE character_sheets SET data = '{\"name\":\"Moss\"}' WHERE username = 'kes'");
    await newCharacter(db, io, kes);
    expect(await cards()).toEqual([['', null], ['Moss', null], ['Wren', 'dead']]);
    await playCharacter(db, io, { ...kes, id: wren });
    expect((await cards())[0]).toEqual(['Wren', 'dead']);
  });
});

describe('when a player may switch', () => {
  const told = async () => { const { held, noNew } = await handlers('listCharacters'); return [held, noNew]; };
  const GMS = 'At this table your GM makes and switches characters';
  const ONCE = 'At this table, once the one you play is dead';

  it('any time to start; only the GM, or once the one played is dead, as the table says', async () => {
    await token();
    expect(await told()).toEqual([null, null]);
    await rule('gm');
    expect(await told()).toEqual([GMS, GMS]);
    expect(await handlers('newCharacter')).toEqual({ ok: false, error: GMS });
    await rule('dead');
    expect(await told()).toEqual([ONCE, ONCE]);
    expect(await handlers('newCharacter')).toEqual({ ok: false, error: ONCE });
    await run(db, "UPDATE locations SET dying = '{\"state\":\"dying\"}'");
    expect((await told())[0]).toBe(ONCE);
    await run(db, 'UPDATE locations SET dying = ?', [DEAD]);
    expect(await told()).toEqual([null, null]);
    expect((await handlers('newCharacter')).ok).toBe(true);
    // Back to the dead one, or another: the new one isn't dead.
    expect(await handlers('playCharacter', { id: wren })).toEqual({ ok: false, error: ONCE });
  });

  it('never holds the GM, and holds no one with none to be dead', async () => {
    for (const value of ['gm', 'dead']) {
      await rule(value);
      const { id } = await newCharacter(db, io, { ...kes, gm: true });
      expect(id).toBeGreaterThan(0);
      expect((await playCharacter(db, io, { ...kes, id: wren, gm: true })).ok).toBe(true);
      await run(db, 'DELETE FROM put_away_characters');
    }
    expect((await join('sam')('listCharacters')).noNew).toBeNull();
  });

  it('a new one, not while there is a blank one, or no room; another can still be played', async () => {
    await handlers('newCharacter');
    expect(await told()).toEqual([null, 'The one being played is new already. Open the sheet to make them']);
    await run(db, "UPDATE character_sheets SET data = '{\"name\":\"Moss\"}' WHERE username = 'kes'");
    for (let i = 0; i < MOST - 2; i += 1) await run(db, 'INSERT INTO put_away_characters (id, username, system) VALUES (?, ?, ?)', [500 + i, 'kes', ID]);
    expect(await told()).toEqual([null, 'That is 20 characters, the most a player keeps in one game']);
  });
});

describe('one put away, looked at', () => {
  it('as they were left, by their own player; no one else\'s, nor the one being played', async () => {
    await token();
    expect((await handlers('readCharacter', { id: wren })).error).toBe('They are not put away any more');
    await newCharacter(db, io, kes);
    const { ok, sheet } = await handlers('readCharacter', { id: wren });
    expect([ok, sheet.id, sheet.username, sheet.system]).toEqual([true, wren, 'kes', ID]);
    expect(sheet.data).toMatchObject({ name: 'Wren', hp: 9, hp_max: 38 });
    expect(JSON.parse(sheet.conditions)).toEqual([{ id: 'sapped' }]);
    for (const id of [String(wren), undefined, 999]) expect((await handlers('readCharacter', { id })).ok).toBe(false);
    expect((await join('sam')('readCharacter', { id: wren })).error).toBe('They are not put away any more');
  });
});

describe('DELETE', () => {
  const ids = async () => (await charactersOf(db, kes)).map((c) => c.id);
  const away = async (data) => { await newCharacter(db, io, kes); const { lastID } = await run(db, 'INSERT INTO put_away_characters (id, username, system, data) VALUES (900, ?, ?, ?)', ['kes', ID, JSON.stringify(data)]); return lastID; };

  it('one put away, their name typed as it is on the sheet: gone with their health; not in any other case', async () => {
    await token();
    await newCharacter(db, io, kes);
    expect(await get(db, 'SELECT * FROM character_health WHERE sheet_id = ?', [wren])).toBeTruthy();
    for (const name of ['wren', 'WREN', 'Wren ', '', undefined, ['Wren']]) expect((await handlers('deleteCharacter', { id: wren, name })).error).toBe('Type their name exactly: Wren');
    expect(await ids()).toContain(wren);
    expect(await handlers('deleteCharacter', { id: wren, name: 'Wren' })).toEqual({ ok: true });
    expect(await ids()).not.toContain(wren);
    expect(await get(db, 'SELECT * FROM character_health WHERE sheet_id = ?', [wren])).toBeFalsy();
  });

  it('one with no name needs none', async () => {
    const id = await away({ might: 9 });
    expect(await handlers('deleteCharacter', { id })).toEqual({ ok: true });
    expect(await ids()).not.toContain(id);
  });

  it('not the one being played, nor another player\'s, whoever asks', async () => {
    expect((await handlers('deleteCharacter', { id: wren, name: 'Wren' })).error).toBe('They are being played. Play another of theirs first');
    await newCharacter(db, io, kes);
    expect((await join('sam')('deleteCharacter', { id: wren, name: 'Wren' })).error).toBe('No such character');
    expect((await join('sam')('deleteCharacter', { id: wren, name: 'Wren', username: 'kes' })).error).toBe('Only the GM can do that for another player');
    expect((await join('gm', { isAdmin: true })('deleteCharacter', { id: wren, name: 'Wren', username: 'kes' })).error).toBe('Remove another player\'s from PLAYER CHARACTERS');
    expect(await ids()).toContain(wren);
  });

  it('at a table where only the GM switches, only the GM; once dead holds nobody\'s back', async () => {
    await newCharacter(db, io, kes);
    await rule('gm');
    expect((await handlers('listCharacters', {})).noDelete).toBe('At this table only your GM deletes characters');
    expect((await handlers('deleteCharacter', { id: wren, name: 'Wren' })).error).toBe('At this table only your GM deletes characters');
    await rule('dead');
    expect((await handlers('listCharacters', {})).noDelete).toBeNull();
    expect(await handlers('deleteCharacter', { id: wren, name: 'Wren' })).toEqual({ ok: true });
  });
});

describe('a file brought in as a new one', () => {
  let file;
  beforeEach(async () => { await token(); ({ file } = await exportCharacter(db, kes)); });
  const names = async () => (await charactersOf(db, kes)).map((c) => [c.name, c.playing, c.hp_current]);

  it('is played, and the last one put away as they were', async () => {
    expect((await handlers('previewCharacter', { file })).noNew).toBeUndefined();
    expect(await handlers('importCharacter', { file: { ...file, sheet: { ...file.sheet, name: 'Fern' } }, asNew: true })).toMatchObject({ ok: true, name: 'Fern' });
    expect(await names()).toEqual([['Fern', true, 38], ['Wren', false, 9]]);
    expect((await get(db, 'SELECT id FROM character_sheets WHERE username = ? AND is_npc = 0', ['kes'])).id).not.toBe(wren);
    expect(switched).toEqual(['kes']);
  });

  it('over the one played unless it says so, whom nothing puts away', async () => {
    await handlers('importCharacter', { file });
    expect([await names(), switched]).toEqual([[['Wren', true, 38]], []]);
  });

  it('a file that can\'t be read, or a table that says no, puts nobody away', async () => {
    expect((await handlers('importCharacter', { file: { nope: 1 }, asNew: true })).ok).toBe(false);
    await rule('gm');
    expect((await handlers('previewCharacter', { file })).noNew).toMatch(/your GM makes/);
    expect((await handlers('importCharacter', { file, asNew: true })).error).toMatch(/your GM makes/);
    expect([await names(), switched]).toEqual([[['Wren', true, 9]], []]);
  });
});

describe('the picture behind a card', () => {
  let app;
  beforeEach(() => { app = express(); app.use('/api/sheets', sheetsRoute(db, io)); });
  const put = (who, id, name = 'sea.png') => request(app).post(`/api/sheets/backdrop?character=${id}`).set('Authorization', `Bearer ${who}`).attach('backdrop', Buffer.from('sea'), name);
  const off = (who, id) => request(app).delete(`/api/sheets/backdrop?character=${id}`).set('Authorization', `Bearer ${who}`);
  const backdrops = async () => Object.fromEntries((await charactersOf(db, kes)).map((c) => [c.name, c.backdrop]));

  it('is set on the one played or put away, goes with them, and comes off', async () => {
    const { body } = await put(PLAYER('kes'), wren);
    expect(body.backdrop_url).toMatch(/^\/uploads\/portraits\/[0-9a-f]{64}\.png$/);
    const { id } = await newCharacter(db, io, kes);
    expect(await backdrops()).toEqual({ '': null, Wren: body.backdrop_url });
    expect((await put(PLAYER('kes'), id)).status).toBe(200);
    expect((await off(PLAYER('kes'), wren)).body).toEqual({ backdrop_url: null });
    expect(await backdrops()).toEqual({ '': body.backdrop_url, Wren: null });
    await put(GM, wren);
    await playCharacter(db, io, { ...kes, id: wren });
    expect(await backdrops()).toEqual({ Wren: body.backdrop_url, '': body.backdrop_url });
  });

  it('is nobody else\'s to set, nor an NPC\'s, nor any other kind of file', async () => {
    const npc = (await run(db, "INSERT INTO character_sheets (username, system, data, is_npc) VALUES ('gm', ?, '{}', 1)", [ID])).lastID;
    expect([(await put(PLAYER('sam'), wren)).status, (await off(PLAYER('sam'), wren)).status, (await put(GM, npc)).status, (await put(PLAYER('kes'), 'x')).status]).toEqual([404, 404, 404, 404]);
    const page = await put(PLAYER('kes'), wren, 'sea.html');
    expect([page.status, page.body.error]).toEqual([400, 'Unsupported image format']);
    expect((await request(app).post(`/api/sheets/backdrop?character=${wren}`).set('Authorization', `Bearer ${PLAYER('kes')}`)).status).toBe(400);
    expect((await request(app).delete(`/api/sheets/backdrop?character=${wren}`)).status).toBeGreaterThanOrEqual(401);
    expect(await backdrops()).toEqual({ Wren: null });
  });

  it('has its column in a database from before there was one, and so have the crop, the ring and an NPC\'s color', async () => {
    const old = new sqlite.Database(':memory:');
    const q = (sql) => new Promise((ok) => old.run(sql, () => ok()));
    await q('CREATE TABLE character_sheets (id INTEGER PRIMARY KEY)');
    await q('CREATE TABLE put_away_characters (id INTEGER PRIMARY KEY)');
    for (const sql of [TABLES[0], ...COLUMNS, ...COLUMNS]) await q(sql);
    for (const table of ['character_sheets', 'put_away_characters']) {
      expect((await all(old, `PRAGMA table_info(${table})`)).map((c) => c.name)).toEqual(['id', 'backdrop_url', 'portrait_crop', 'token_ring', ...(table === 'character_sheets' ? ['token_color'] : [])]);
    }
    old.close();
  });
});
