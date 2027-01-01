import { describe, it, expect, vi, afterEach } from 'vitest';
import { createRequire } from 'module';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { makeTestDb, run, get, all } from './helpers/testDb.js';
import { drain, until } from './helpers/until.js';

/**
 * An NPC's max health and rests (the user, 2026-12-15): one sheet may be behind several tokens. A level raises every one's maximum by as
 * much, each keeping the damage it has taken; a rest heals only the tokens named, the sheet's own uses and slots coming back once.
 */

process.env.JWT_SECRET = 'test-secret';
process.env.DICE_ANIM_MS = '0';
const require_ = createRequire(import.meta.url);
const runtime = require_('../systemBuilder/runtime');
const { maxMove, moveNpcMax } = require_('../sheets/npcHealth');
const { PICKS_KEY } = require_('../systemBuilder/choices');
const { callRest } = require_('../sheets/rests');
const socketsFactory = (await import('../sockets/index.js')).default;

const ID = 'sys_4ea174ea174ea174';
const GM_TOKEN = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');
const game = (over = {}) => ({
  format: 1, name: 'Goblin Warren', core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
  levels: { health: { how: 'formula', formula: '5 * @raider_level + @might' } },
  choices: [
    { id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'raider', label: 'Raider', die: 8, features: [{ id: 'rage', label: 'Rage', uses: { count: '4', refill: 'short_rest' } }] }] },
    { id: 'feats', one: 'Feat', many: 'Feats', options: [{ id: 'tough', label: 'Tough', features: [{ id: 'toughness', label: 'Toughness', modifiers: [{ target: 'hp_max', amount: '3' }] }] }] },
  ],
  rests: { short_rest: { name: 'Short rest', refills: [{ what: 'health', how: 'by', amount: '2' }] } },
  resting: { finish: 'sheet', recovery: { name: 'Hit Dice', spent_at: ['short_rest'], back: [] } },
  ...over,
});

/** The same, its health a die a level. */
const byLevel = () => game({ levels: { top: 5, first: 100, ranges: [{ to: 5, x: 2 }], health: { how: 'level', gain: 'average' } }, core: { health: { model: 'pool' }, advancement: ['levels'] } });

let db;
afterEach(() => new Promise((ok) => db.close(ok)));
const setUp = async ({ tokens = [[4, 10], [10, 10], [0, 10]], definition = game(), data = {} } = {}) => {
  db = await makeTestDb();
  await run(db, `CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT,
    players_history TEXT, seen_by TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)`);
  await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, definition.name, JSON.stringify(definition), JSON.stringify(definition)]);
  await new Promise((ok) => runtime.load(db, ok));
  await run(db, "INSERT INTO global_settings (key, value) VALUES ('game_system', ?)", [ID]);
  const sheet = (await run(db, "INSERT INTO character_sheets (username, system, data, is_npc, npc_label) VALUES ('gm', ?, ?, 1, 'Goblin')",
    [ID, JSON.stringify({ might: 2, [PICKS_KEY]: { classes: [{ option: 'raider', level: 1 }] }, ...data })])).lastID;
  const ids = [];
  for (const [hp, max] of tokens) {
    const id = (await run(db, "INSERT INTO locations (name, x, y, z, shape, owner, hp_current, hp_max, controllers) VALUES ('GOBLIN', 0, 0, 0, 'friendly_rhombus', 'gm', ?, ?, '{\"all\":true,\"users\":[]}')", [hp, max])).lastID;
    await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, ?)', [id, sheet]);
    ids.push(id);
  }
  // One of no sheet, which nothing here may touch.
  const other = (await run(db, "INSERT INTO locations (name, x, y, z, shape, owner, hp_current, hp_max) VALUES ('RAT', 0, 0, 0, 'enemy_rhombus', 'gm', 3, 3)")).lastID;
  const told = [];
  const io = { on: (e, cb) => { if (e === 'connection') io.connect = cb; }, emit: (event, d) => told.push({ event, data: d }), to: () => ({ emit: () => {} }) };
  socketsFactory(io, db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
  const join = async (who, identity) => {
    const handlers = {};
    const heard = [];
    io.connect({ id: `as-${who}`, on: (e, fn) => { handlers[e] = fn; }, emit: (event, d) => heard.push({ event, data: d }), broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
    handlers.identify(identity);
    await drain(db);
    return { ...handlers, refused: () => heard.filter((h) => /Refused$/.test(h.event)).map((h) => h.data.error) };
  };
  const gm = await join('gm', { userName: 'gm', isAdmin: true, token: GM_TOKEN });
  const health = async () => (await all(db, `SELECT hp_current, hp_max FROM locations WHERE id IN (${ids.join(',') || 0}) ORDER BY id`)).map((t) => [t.hp_current, t.hp_max]);
  const of = async () => JSON.parse((await get(db, 'SELECT data FROM character_sheets WHERE id = ?', [sheet])).data);
  const lines = async () => (await all(db, 'SELECT historyString FROM dice_rolls ORDER BY id')).map((r) => r.historyString);
  return { gm, join, sheet, ids, other, health, of, told, lines, io };
};

describe('max health, as the sheet changes', () => {
  it('a level raises every token by as much, each keeping its damage; one down stays down; taken back, as it was', async () => {
    const { gm, sheet, other, health, told } = await setUp();
    const level = (n) => gm.choicesAction({ kind: 'level', list: 'classes', option: 'raider', level: n, npc_id: sheet });
    level(2);
    await until(async () => (await health())[0][1] === 15, { label: 'the maximum raised' });
    expect(await health()).toEqual([[9, 15], [15, 15], [0, 15]]);
    // Another NPC's, not moved.
    expect(await get(db, 'SELECT hp_current, hp_max FROM locations WHERE id = ?', [other])).toEqual({ hp_current: 3, hp_max: 3 });
    await until(() => told.some((t) => t.event === 'dataUpdated'), { label: 'the map told' });
    level(1);
    await until(async () => (await health())[0][1] === 10, { label: 'the maximum lowered' });
    expect(await health()).toEqual([[4, 10], [10, 10], [0, 10]]);
  });

  it('a level taken back never downs one still up; a token with no health yet gets it', async () => {
    const { gm, sheet, health } = await setUp({ tokens: [[2, 15], [0, 0]], data: { [PICKS_KEY]: { classes: [{ option: 'raider', level: 3 }] } } });
    gm.choicesAction({ kind: 'level', list: 'classes', option: 'raider', level: 1, npc_id: sheet });
    await until(async () => (await health())[0][1] === 5, { label: 'lowered' });
    expect((await health())[0]).toEqual([1, 5]);
    gm.choicesAction({ kind: 'level', list: 'classes', option: 'raider', level: 2, npc_id: sheet });
    await until(async () => (await health())[0][1] === 10, { label: 'raised' });
    expect((await health())[1]).toEqual([5, 5]);
  });

  it('Tough picked, and Might typed: by as much; a name typed, nothing', async () => {
    const { gm, sheet, health } = await setUp({ tokens: [[4, 10]] });
    gm.choicesAction({ kind: 'pick', list: 'feats', option: 'tough', npc_id: sheet });
    await until(async () => (await health())[0][1] === 13, { label: 'Tough counted' });
    const app = express();
    app.use(express.json());
    app.use('/api/sheets', require_('../routes/sheets.js')(db, { emit: () => {} }));
    const put = (fields) => request(app).put(`/api/sheets/npcs/${sheet}`).set('Authorization', `Bearer ${GM_TOKEN}`).send({ fields });
    expect((await put({ might: 6 })).status).toBe(200);
    expect(await health()).toEqual([[11, 17]]);
    await put({ notes: 'mean' });
    expect(await health()).toEqual([[11, 17]]);
    // Not the game running: its sheet changes, the tokens' health is another game's.
    await run(db, "UPDATE global_settings SET value = 'cities_without_number' WHERE key = 'game_system'");
    await put({ might: 9 });
    expect(await health()).toEqual([[11, 17]]);
  });

  it('a box typed as the GM acts on it: both kept', async () => {
    const { gm, sheet, of } = await setUp();
    const app = express();
    app.use(express.json());
    app.use('/api/sheets', require_('../routes/sheets.js')(db, { emit: () => {} }));
    const typed = Array.from({ length: 5 }, (_, i) => request(app).put(`/api/sheets/npcs/${sheet}`).set('Authorization', `Bearer ${GM_TOKEN}`).send({ fields: { [`note_${i}`]: 'x' } }).then((r) => r.status));
    gm.choicesAction({ kind: 'use', feature: 'rage', spent: 2, npc_id: sheet });
    expect(await Promise.all(typed)).toEqual([200, 200, 200, 200, 200]);
    await until(async () => (await of())._worked?.uses?.rage?.spent === 2, { label: 'the use kept' });
    expect(Object.keys(await of()).filter((k) => k.startsWith('note_'))).toHaveLength(5);
  });

  it('from one version to the next: by what both make of it; a game that starts to work it out adds nothing, nor one without token health', () => {
    const data = { might: 2, [PICKS_KEY]: { classes: [{ option: 'raider', level: 2 }] } };
    const richer = game({ levels: { health: { how: 'formula', formula: '8 * @raider_level + @might' } } });
    const typed = game({ levels: undefined });
    const off = game({ parts: { token_health: { on: false } } });
    expect(maxMove(richer, data, data, game())).toBe(6);
    expect(maxMove(game(), data, data, typed)).toBe(0);
    expect(maxMove(typed, data, data, game())).toBe(0);
    expect(maxMove(game(), data, data, off)).toBe(0);
    expect(maxMove(off, data, { ...data, might: 9 })).toBe(0);
  });

  it('a version published moves them, in the game running only', async () => {
    const { health } = await setUp();
    const app = express();
    app.use(express.json());
    app.use('/api/systems', require_('../routes/systems.js')(db, { emit: () => {} }));
    const publish = async (formula) => {
      await run(db, 'UPDATE custom_systems SET draft = ? WHERE id = ?', [JSON.stringify(game({ levels: { health: { how: 'formula', formula } } })), ID]);
      const res = await request(app).post(`/api/systems/${ID}/publish`).set('Authorization', `Bearer ${GM_TOKEN}`).send({});
      expect(res.body).not.toHaveProperty('error');
      expect(res.status).toBe(200);
    };
    await publish('8 * @raider_level + @might');
    expect(await health()).toEqual([[7, 13], [13, 13], [0, 13]]);
    await run(db, "UPDATE global_settings SET value = 'cities_without_number' WHERE key = 'game_system'");
    await publish('20 * @raider_level');
    expect(await health()).toEqual([[7, 13], [13, 13], [0, 13]]);
  });

  it('nothing to move, nothing written', async () => {
    const { sheet } = await setUp();
    expect(await new Promise((ok) => moveNpcMax({ run: () => { throw new Error('written'); } }, sheet, 0, ok))).toBe(false);
  });
});

describe('a rest from its sheet', () => {
  it('opened from a token: that one heals, the sheet\'s uses come back, its line in the log, the windows told', async () => {
    const { gm, sheet, ids, health, of, lines, told } = await setUp();
    gm.choicesAction({ kind: 'use', feature: 'rage', spent: 4, npc_id: sheet });
    await until(async () => (await of())._worked?.uses?.rage?.spent === 4, { label: 'the uses spent' });
    await drain(db);
    told.length = 0;
    gm.restTake({ rest: 'short_rest', npc_id: sheet, at: [ids[0]] });
    await until(async () => (await lines()).length === 1, { label: 'the rest logged' });
    expect(await health()).toEqual([[6, 10], [10, 10], [0, 10]]);
    await until(async () => (await of())._worked.uses.rage.spent === 0, { label: 'the uses back' });
    expect((await lines())[0]).toMatch(/^SHORT REST · GOBLIN/);
    await until(() => told.some((t) => t.event === 'sheetUpdated' && t.data.npc_id === sheet), { label: 'its window told' });
  });

  it('opened from the library on several: asked which, nothing done; then those named, and never another NPC\'s', async () => {
    const { gm, sheet, ids, other, health, lines } = await setUp();
    const asked = await new Promise((ok) => gm.restTake({ rest: 'short_rest', npc_id: sheet }, ok));
    expect(asked.ask).toEqual([{ id: ids[0], name: 'GOBLIN', current: 4, max: 10 }, { id: ids[1], name: 'GOBLIN', current: 10, max: 10 }, { id: ids[2], name: 'GOBLIN', current: 0, max: 10 }]);
    expect(await lines()).toEqual([]);
    gm.restTake({ rest: 'short_rest', npc_id: sheet, at: [other] });
    await until(() => gm.refused().length === 1, { label: 'another\'s refused' });
    expect(gm.refused()).toEqual(['None of those tokens is this NPC\'s']);
    gm.restTake({ rest: 'short_rest', npc_id: sheet, at: [ids[0], ids[2], other] });
    await until(async () => (await lines()).length === 2, { label: 'two rested' });
    expect((await health())[0]).toEqual([6, 10]);
    expect((await health())[1]).toEqual([10, 10]);
    expect(await get(db, 'SELECT hp_current FROM locations WHERE id = ?', [other])).toEqual({ hp_current: 3 });
  });

  it('on its only token, without asking; on none, its sheet alone', async () => {
    const one = await setUp({ tokens: [[4, 10]] });
    one.gm.restTake({ rest: 'short_rest', npc_id: one.sheet });
    await until(async () => (await one.lines()).length === 1, { label: 'rested' });
    expect(await one.health()).toEqual([[6, 10]]);
    await new Promise((ok) => db.close(ok));
    const none = await setUp({ tokens: [] });
    none.gm.choicesAction({ kind: 'use', feature: 'rage', spent: 4, npc_id: none.sheet });
    await until(async () => (await none.of())._worked?.uses?.rage?.spent === 4, { label: 'spent' });
    none.gm.restTake({ rest: 'short_rest', npc_id: none.sheet });
    await until(async () => (await none.of())._worked.uses.rage.spent === 0, { label: 'the sheet rested' });
    await until(async () => (await none.lines()).length === 1, { label: 'logged' });
    expect((await none.lines())[0]).toMatch(/Goblin/);
  });

  it('several of one sheet rested together, from here or the GAME tab: a refill BY an amount comes back once', async () => {
    const definition = game({
      choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'raider', label: 'Raider', features: [
        { id: 'hexes', label: 'Hexes', pool: { name: 'HEXES', shape: 'points', count: '9', refill: { rests: ['short_rest'], how: 'by', by: '2' } } }] }] }],
      resting: undefined, levels: undefined });
    const { gm, sheet, ids, of, io, lines, health } = await setUp({ definition, tokens: [[4, 10], [5, 10], [6, 10]] });
    gm.choicesAction({ kind: 'pool', feature: 'hexes', spent: 9, npc_id: sheet });
    await until(async () => (await of())._worked?.pools?.[0]?.spent === 9, { label: 'spent' });
    await callRest(db, io, { system: ID, definition: runtime.definitionOf(ID), rest: { id: 'short_rest', name: 'Short rest' }, players: false, npcs: ids });
    expect((await of())._worked.pools[0].spent).toBe(7);
    expect(await health()).toEqual([[6, 10], [7, 10], [8, 10]]);
    gm.restTake({ rest: 'short_rest', npc_id: sheet, at: ids });
    await until(async () => (await lines()).length === 6, { label: 'three more rested' });
    expect((await of())._worked.pools[0].spent).toBe(5);
  });

  it('a player the NPC was given can\'t: the GM\'s', async () => {
    const { join, sheet, health } = await setUp();
    await run(db, "INSERT INTO character_sheets (username, system, data, is_npc) VALUES ('sam', ?, '{}', 0)", [ID]);
    const sam = await join('sam', 'sam');
    sam.restTake({ rest: 'short_rest', npc_id: sheet });
    sam.recoverySpend({ pool: 'raider', count: 1, npc_id: sheet });
    sam.levelAction({ kind: 'setLevel', level: 1, took: 8, npc_id: sheet });
    await until(() => sam.refused().length === 3, { label: 'refused' });
    expect(new Set(sam.refused())).toEqual(new Set(['Only the GM changes an NPC\'s sheet']));
    await drain(db);
    expect((await health())[0]).toEqual([4, 10]);
  });
});

describe('recovery dice', () => {
  it('on several: asked which; then that one heals, the dice spent on the sheet', async () => {
    const { gm, sheet, ids, of, health, lines, other } = await setUp({ tokens: [[1, 30], [2, 30]], data: { [PICKS_KEY]: { classes: [{ option: 'raider', level: 3 }] } } });
    const pool = async () => { gm.choicesAction({ kind: 'use', feature: 'rage', spent: 0, npc_id: sheet }); await until(async () => !!(await of())._worked?.recovery, { label: 'worked out' }); return (await of())._worked.recovery.pools[0]; };
    const { id, total } = await pool();
    const asked = await new Promise((ok) => gm.recoverySpend({ pool: id, count: 2, npc_id: sheet }, ok));
    expect(asked.ask.map((t) => t.id)).toEqual(ids);
    gm.recoverySpend({ pool: id, count: 2, npc_id: sheet, at: other });
    await until(() => gm.refused().length === 1, { label: 'another\'s refused' });
    expect(await lines()).toEqual([]);
    gm.recoverySpend({ pool: id, count: 2, npc_id: sheet, at: ids[1] });
    await until(async () => (await lines()).length === 1, { label: 'spent' });
    expect((await lines())[0]).toMatch(/^HIT DICE · Goblin: spent 2/);
    const now = await health();
    expect(now[0]).toEqual([1, 30]);
    expect(now[1][0]).toBeGreaterThan(3);
    expect((await of())._worked.recovery.pools[0]).toMatchObject({ total, spent: 2 });
  });
});

describe('what each level gained', () => {
  it('the first class of one with no health gives all of its die', async () => {
    const { gm, sheet, health } = await setUp({ definition: byLevel(), tokens: [[0, 0], [5, 5]], data: { [PICKS_KEY]: {} } });
    gm.choicesAction({ kind: 'pick', list: 'classes', option: 'raider', npc_id: sheet });
    await until(async () => (await health())[0][1] > 0 || gm.refused().length > 0, { label: 'its health' });
    expect(gm.refused()).toEqual([]);
    expect(await health()).toEqual([[8, 8], [13, 13]]);
    gm.choicesAction({ kind: 'level', list: 'classes', option: 'raider', level: 2, npc_id: sheet });
    await until(async () => (await health())[0][1] > 8, { label: 'level 2' });
    expect((await health())[0][0]).toBe((await health())[0][1]);
  });

  it('put right by the GM on its record: its tokens follow', async () => {
    const { gm, sheet, health } = await setUp({ definition: byLevel(),
      tokens: [[4, 12]], data: { [PICKS_KEY]: { classes: [{ option: 'raider', level: 2 }] } } });
    // Level 2 counts its die's average, 4; set to 8, four more.
    gm.levelAction({ kind: 'setLevel', level: 2, took: 8, npc_id: sheet });
    await until(async () => (await health())[0][1] === 16 || gm.refused().length > 0, { label: 'the record set' });
    expect(gm.refused()).toEqual([]);
    expect(await health()).toEqual([[8, 16]]);
  });
});
