/**
 * Saved sheets worked out again when a system's rules change under them (2026-12-15; sheets/reworkSheets.js): a version published,
 * a file installed over it, a house rule switched. Before, each kept the old numbers until something on it was saved.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createRequire } from 'module';
import { makeTestDb, get, run } from './helpers/testDb.js';

process.env.JWT_SECRET = 'test-secret';
const require_ = createRequire(import.meta.url);
const systemsRoute = require_('../routes/systems.js');
const runtime = require_('../systemBuilder/runtime');
const citysys = require_('../systemBuilder/citysys');
const { mutateSheet } = require_('../sheets/mutate');
const { reworkSheets } = require_('../sheets/reworkSheets');
const { PICKS_KEY } = require_('../systemBuilder/choices');

const GM = { Authorization: `Bearer ${jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret')}` };
const ID = 'sys_abababababababab';
const ELSE = 'sys_cdcdcdcdcdcdcdcd';

const game = (over = {}) => ({
  format: 1, name: 'Reworked',
  stats: [{ id: 'attrs', label: 'ATTRIBUTES', stats: [{ id: 'agility', label: 'Agility' }, { id: 'wits', label: 'Wits' }] }],
  derived: [{ id: 'defense', label: 'Defense', formula: '10 + @agility' }],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage', features: [
    { id: 'arcana', label: 'Arcana', pool: { name: 'SLOTS', shape: 'level', levels: { 1: '2' }, dc: '8 + @wits' } }] }] }],
  ...over,
});
const BETTER = game({ derived: [{ id: 'defense', label: 'Defense', formula: '12 + @agility' }] });

let db;
let app;
let told;
const add = (id, draft, published = draft) => run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [id, `${draft.name} ${id.slice(4, 8)}`, JSON.stringify(draft), JSON.stringify(published)]);
const save = async (username, data, { system = ID, npc = 0 } = {}) => (await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc, npc_label) VALUES (?, ?, ?, ?, ?)',
  [username, system, typeof data === 'string' ? data : JSON.stringify(data), npc, npc ? username : null])).lastID;
const of = async (id) => JSON.parse((await get(db, 'SELECT data FROM character_sheets WHERE id = ?', [id])).data);
const heard = (event) => told.filter((t) => t.event === event).map((t) => t.data);
const refresh = (id) => new Promise((ok) => runtime.refresh(db, id, ok));
const publish = () => request(app).post(`/api/systems/${ID}/publish`).set(GM);

beforeEach(async () => {
  db = await makeTestDb();
  told = [];
  app = express();
  app.use(express.json());
  app.use('/api/systems', systemsRoute(db, { emit: (event, data) => told.push({ event, data }) }));
  await add(ID, BETTER, game());
  await add(ELSE, game());
  await run(db, "INSERT OR REPLACE INTO global_settings (key, value) VALUES ('game_system', ?)", [ID]);
  await refresh(ID); await refresh(ELSE);
});
afterEach(() => { vi.restoreAllMocks(); db.close(); });

describe('a version published', () => {
  it('every sheet saved in it, a player\'s and an NPC\'s, has the new numbers, nothing else of it touched; each player told', async () => {
    const kes = await save('kes', { name: 'Kes', agility: 3, defense: 13, notes: 'mine' });
    const ganger = await save('gm', { agility: 1, defense: 11 }, { npc: 1 });
    expect((await publish()).status).toBe(200);
    expect(await of(kes)).toMatchObject({ name: 'Kes', agility: 3, defense: 15, notes: 'mine' });
    expect((await of(ganger)).defense).toBe(13);
    // The system first, so the sheet that comes again is drawn with it; the NPC's window comes again with the tokens.
    expect(told.map((t) => t.event).filter((e) => ['customSystemChanged', 'sheetUpdated', 'dataUpdated'].includes(e))).toEqual(['customSystemChanged', 'sheetUpdated', 'dataUpdated']);
    expect(heard('sheetUpdated')).toEqual([{ username: 'kes', system: ID }]);
  });

  it('what picks and spells come to as well: the casting pool\'s DC', async () => {
    const draft = game({ choices: [{ ...game().choices[0], options: [{ id: 'mage', label: 'Mage', features: [{ id: 'arcana', label: 'Arcana', pool: { name: 'SLOTS', shape: 'level', levels: { 1: '4' }, dc: '10 + @wits' } }] }] }] });
    await run(db, 'UPDATE custom_systems SET draft = ? WHERE id = ?', [JSON.stringify(draft), ID]);
    const vesna = await save('vesna', { wits: 3, [PICKS_KEY]: { classes: [{ option: 'mage', level: 1 }] }, _pools_spent: {} });
    await publish();
    expect((await of(vesna))._worked.pools[0]).toMatchObject({ dc: 13, levels: [{ level: 1, max: 4, spent: 0 }] });
  });

  it('another game\'s sheets are left alone, and one that comes out the same isn\'t written or told', async () => {
    const other = await save('kes', { agility: 3, defense: 99 }, { system: ELSE });
    await save('rook', { agility: 2 });
    await publish();
    expect((await of(other)).defense).toBe(99);
    expect(heard('sheetUpdated').map((s) => s.username)).toEqual(['rook']);
    told.length = 0;
    await run(db, "UPDATE character_sheets SET updated_at = '2000-01-01 00:00:00'");
    await publish();
    expect(heard('sheetUpdated')).toEqual([]);
    expect(heard('dataUpdated')).toEqual([]);
    expect((await get(db, "SELECT COUNT(*) AS n FROM character_sheets WHERE updated_at = '2000-01-01 00:00:00'")).n).toBe(2);
  });

  it('one sheet that can\'t be read stays as it is, said in the log, and the rest go on', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = await save('broken', '{"agility": 3,');
    const kes = await save('kes', { agility: 3 });
    expect((await publish()).status).toBe(200);
    expect((await get(db, 'SELECT data FROM character_sheets WHERE id = ?', [broken])).data).toBe('{"agility": 3,');
    expect((await of(kes)).defense).toBe(15);
    expect(logged.mock.calls.flat().join(' ')).toContain(`sheet ${broken} not worked out again`);
  });

  it('a save made while it goes on is kept', async () => {
    await run(db, 'UPDATE custom_systems SET published = draft WHERE id = ?', [ID]);
    await refresh(ID);
    const kes = await save('kes', { agility: 3, notes: '' });
    const typing = new Promise((ok) => mutateSheet(db, kes, (d) => ({ ...d, notes: 'typed', agility: 4 }), ok));
    await Promise.all([typing, new Promise((ok) => reworkSheets(db, ID, ok))]);
    expect(await of(kes)).toMatchObject({ notes: 'typed', agility: 4, defense: 16 });
  });

  it('the sheets that can\'t be listed: said, and publishing still answers', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const gone = { all: (sql, args, cb) => cb(new Error('no such table')) };
    expect(await new Promise((ok) => reworkSheets(gone, ID, ok))).toEqual({ players: [], npcs: 0, away: 0 });
    expect(logged.mock.calls.flat().join(' ')).toContain('no such table');
  });
});

describe('gear changed by hand, through a new version (the user, 2026-12-15)', () => {
  const armed = (label, damage, range) => game({ items: {
    types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'range', label: 'RANGE', kind: 'text' }] }],
    list: [{ id: 'axe', label, type: 'weapons', values: { damage, range } }] } });
  const own = { name: 'Axe', qty: 1, enc: '', bundled: false, carry: 'readied', location: '', type: 'weapons', values: { damage: '3d12' }, changed: { damage: { by: 'kes', at: '2026-12-01' } } };
  const gear = async (id) => { const d = await of(id); return typeof d.inventory === 'string' ? JSON.parse(d.inventory) : d.inventory; };
  const becomes = async (to) => {
    await run(db, 'UPDATE custom_systems SET draft = ?, published = ? WHERE id = ?', [JSON.stringify(to), JSON.stringify(armed('Axe', '1d8', 'near')), ID]);
    await refresh(ID);
    const ids = [await save('kes', { agility: 3, inventory: JSON.stringify([own]) }), await save('gm', { inventory: JSON.stringify([own]) }, { npc: 1 })];
    expect((await publish()).status).toBe(200);
    return Promise.all(ids.map(gear));
  };

  it('what was changed on the line stays, with who changed it', async () => {
    expect(await becomes(armed('Axe', '1d10', 'far'))).toEqual([[own], [own]]);
  });

  it('its item renamed: the line too, a player\'s and an NPC\'s, still changed, and still its item', async () => {
    expect(await becomes(armed('Great Axe', '1d10', 'far'))).toEqual([[{ ...own, name: 'Great Axe' }], [{ ...own, name: 'Great Axe' }]]);
    const { lineColumns } = require_('../systemBuilder/itemTypes');
    const now = armed('Great Axe', '1d10', 'far');
    expect(lineColumns(now, { ...own, name: 'Great Axe' }, now.items.list, { known: () => true })).toMatchObject({ item: 'axe', values: { damage: '3d12', range: 'far' } });
  });

  it('renamed by an installed file as well', async () => {
    await run(db, 'UPDATE custom_systems SET origin = ?, draft = ?, published = ? WHERE id = ?', [ID, JSON.stringify(armed('Axe', '1d8', 'near')), JSON.stringify(armed('Axe', '1d8', 'near')), ID]);
    await refresh(ID);
    const kes = await save('kes', { agility: 3, inventory: JSON.stringify([own]) });
    const file = citysys.buildFile({ definition: armed('Great Axe', '1d8', 'near'), version: 2, origin: ID });
    expect((await request(app).post('/api/systems/install').set(GM).send({ file: JSON.stringify(file), mode: 'update', replaceChanges: true })).status).toBeLessThan(300);
    expect((await gear(kes))[0].name).toBe('Great Axe');
  });
});

describe('the other ways its rules change', () => {
  it('a file installed over it', async () => {
    const kes = await save('kes', { agility: 3, defense: 13 });
    await run(db, 'UPDATE custom_systems SET origin = ? WHERE id = ?', [ID, ID]);
    const file = citysys.buildFile({ definition: BETTER, version: 2, origin: ID });
    const r = await request(app).post('/api/systems/install').set(GM).send({ file: JSON.stringify(file), mode: 'update', replaceChanges: true });
    expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
    expect(r.body.id).toBe(ID);
    expect((await of(kes)).defense).toBe(15);
    expect(heard('sheetUpdated')).toEqual([{ username: 'kes', system: ID }]);
  });

  it('a house rule switched on, and off again', async () => {
    const ruled = game({ house_rules: [{ id: 'gritty', name: 'Gritty' }], derived: [{ id: 'defense', label: 'Defense', formula: '10 + @agility', alternative: { rule: 'gritty', formula: '5 + @agility' } }] });
    await run(db, 'UPDATE custom_systems SET draft = ?, published = ? WHERE id = ?', [JSON.stringify(ruled), JSON.stringify(ruled), ID]);
    await refresh(ID);
    const kes = await save('kes', { agility: 3, defense: 13 });
    const set = (on) => request(app).put(`/api/systems/${ID}/house-rules`).set(GM).send({ rules: { gritty: on } });
    expect((await set(true)).body.house_rules).toEqual([expect.objectContaining({ id: 'gritty', on: true })]);
    expect((await of(kes)).defense).toBe(8);
    await set(false);
    expect((await of(kes)).defense).toBe(13);
  });
});

describe('the server starting (2026-12-17)', () => {
  const rework = require_('../startup/reworkSavedSheets');
  const start = (io = { emit: (event, data) => told.push({ event, data }) }) => new Promise((ok) => runtime.load(db, () => rework(db, io, ok)));

  it('a sheet saved before an update comes to what it does now, in every game; each player told, and how many changed', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const kes = await save('kes', { name: 'Kes', agility: 3, defense: 1, notes: 'mine' });
    const other = await save('rook', { agility: 2 }, { system: ELSE });
    const ganger = await save('gm', { agility: 1 }, { npc: 1 });
    expect(await start()).toBe(3);
    expect(await of(kes)).toMatchObject({ name: 'Kes', defense: 13, notes: 'mine' });
    expect([(await of(other)).defense, (await of(ganger)).defense]).toEqual([12, 11]);
    expect(heard('sheetUpdated').sort((a, b) => a.username.localeCompare(b.username))).toEqual([{ username: 'kes', system: ID }, { username: 'rook', system: ELSE }]);
    expect(heard('dataUpdated')).toEqual([{ isRhombusOnly: true }]);
    // Again: nothing to do, nothing written, no one told.
    told.length = 0;
    await run(db, "UPDATE character_sheets SET updated_at = '2000-01-01 00:00:00'");
    expect(await start()).toBe(0);
    expect(told).toEqual([]);
    expect((await get(db, "SELECT COUNT(*) AS n FROM character_sheets WHERE updated_at = '2000-01-01 00:00:00'")).n).toBe(3);
  });

  it('a spell written by hand on such a sheet can be prepared at once', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const casting = game({ items: { slots: [{ id: 'prepared', label: 'PREPARED', count: 2 }], types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', prepared: 'prepared', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }] }], list: [] } });
    await run(db, 'UPDATE custom_systems SET published = ? WHERE id = ?', [JSON.stringify(casting), ID]);
    const wren = await save('wren', { wits: 1, inventory: JSON.stringify([{ name: 'Glow +', qty: 1, carry: 'stowed', type: 'spells' }]), _worked: { items: [] } });
    await start(null);
    expect((await of(wren))._worked.items).toEqual([expect.objectContaining({ id: 'own:glow +', spell: true, needs: 'prepared' })]);
  });

  it('a built-in game\'s sheets are left as they are, and one that can\'t be read stops nothing', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const raw = JSON.stringify({ str: 10, defense: 1 });
    const plain = await save('ann', raw, { system: 'generic' });
    const broken = await save('broken', '{"agility": 3,');
    const kes = await save('kes', { agility: 3 });
    expect(await start()).toBe(1);
    expect((await get(db, 'SELECT data FROM character_sheets WHERE id = ?', [plain])).data).toBe(raw);
    expect((await of(kes)).defense).toBe(13);
    expect(logged.mock.calls.flat().join(' ')).toContain(`sheet ${broken} not worked out again`);
  });
});
