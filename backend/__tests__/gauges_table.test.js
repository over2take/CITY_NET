/**
 * Stress, sanity and the like at the table (approved mockup docs/mockups/stress.html, 2026-12-23): − and + on a player's own sheet or,
 * the GM's, anyone's; said to the player and the GM alone; the condition a point puts on goes on the token, where everyone sees it;
 * a most taken down reaches a point as − does; rests give back; NPCs only where the game says so.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createRequire } from 'module';
import jwt from 'jsonwebtoken';
import { makeTestDb, run, get } from './helpers/testDb.js';
import { drain, until } from './helpers/until.js';

process.env.JWT_SECRET = 'test-secret';
process.env.DICE_ANIM_MS = '0';
const require_ = createRequire(import.meta.url);
const runtime = require_('../systemBuilder/runtime');
const templates = require_('../sheets/templates');
const { mutateSheet } = require_('../sheets/mutate');
const socketsFactory = (await import('../sockets/index.js')).default;

const ID = 'sys_gaugegaugegaugeg1';
const GM = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');
const SYSTEM = {
  format: 1, name: 'Dreadfall', core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'will', label: 'Will' }, { id: 'chrome', label: 'Chrome' }] }],
  conditions: { shaken: { name: 'Shaken' }, reeling: { name: 'Reeling', modifiers: [{ target: 'chrome', amount: 2 }], applied: true }, distant: { name: 'Distant' } },
  resting: { finish: 'sheet' },
  gauges: {
    list: [
      { id: 'stress', name: 'STRESS', most: '9', npcs: true, points: [{ at: 9, put: 'shaken', say: 'Too much.', again: true }], rests: [{ rest: 'long_rest', by: '2' }] },
      { id: 'humanity', name: 'HUMANITY', way: 'down', most: '@will * 10 - @chrome', rests: [{ rest: 'long_rest' }],
        points: [{ when: 'changes', at: 5, put: 'reeling' }, { at: 10, put: 'distant', off: true, say: 'Nothing feels close.' }] },
    ],
  },
};

let db;
let npc;
let goblins;
let clients;
const setUp = async (definition = SYSTEM) => {
  db = await makeTestDb();
  await run(db, `CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT,
    players_history TEXT, seen_by TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)`);
  const def = JSON.stringify(definition);
  await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Dreadfall', def, def]);
  await new Promise((resolve) => runtime.load(db, resolve));
  await run(db, 'INSERT INTO global_settings (key, value) VALUES (\'game_system\', ?)', [ID]);
  const sheet = (data) => { const d = { ...data }; templates.applyDerived(ID, d); return JSON.stringify(d); };
  await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (\'kes\', ?, ?, 0)', [ID, sheet({ name: 'Kes', will: 4, chrome: 0 })]);
  await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (\'ash\', ?, ?, 0)', [ID, sheet({ name: 'Ash', will: 4, chrome: 0 })]);
  await run(db, 'INSERT INTO locations (name, shape, owner, x, z, hp_current, hp_max) VALUES (\'Kes\', \'rhombus\', \'kes\', 0, 0, 10, 10)');
  await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc, npc_label) VALUES (\'npc_goblin\', ?, ?, 1, \'Goblin\')', [ID, sheet({ name: 'Goblin', will: 4, chrome: 0, _gauges: { stress: 8 } })]);
  npc = (await get(db, 'SELECT id FROM character_sheets WHERE is_npc = 1')).id;
  goblins = [];
  for (const name of ['Goblin 1', 'Goblin 2']) {
    await run(db, 'INSERT INTO locations (name, shape, x, z, hp_current, hp_max) VALUES (?, \'enemy_rhombus\', 5, 5, 7, 7)', [name]);
    const { id } = await get(db, 'SELECT max(id) AS id FROM locations');
    await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, ?)', [id, npc]);
    goblins.push(id);
  }
  let connection;
  socketsFactory({ on: (e, cb) => { if (e === 'connection') connection = cb; }, emit: (event, data) => { for (const c of Object.values(clients)) c.got.push({ event, data }); }, to: () => ({ emit: () => {} }) },
    db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
  clients = {};
  for (const as of ['kes', 'ash', 'gm']) {
    const got = [];
    const on = {};
    clients[as] = { got, on };
    connection({ id: `g-${as}`, on: (e, fn) => { on[e] = fn; }, emit: (event, data) => got.push({ event, data }), broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
    on.identify(as === 'gm' ? { userName: 'gm', isAdmin: true, token: GM } : as);
  }
  await drain(db);
};
const dataOf = async (who) => JSON.parse((await (typeof who === 'number' ? get(db, 'SELECT data FROM character_sheets WHERE id = ?', [who]) : get(db, 'SELECT data FROM character_sheets WHERE username = ?', [who]))).data);
const onToken = async (where, arg) => JSON.parse((await get(db, `SELECT conditions FROM locations WHERE ${where} = ?`, [arg])).conditions || '[]').map((c) => c.id);
const heard = (as) => clients[as].got.filter((e) => e.event === 'diceRollBroadcast').map((e) => e.data.historyString);
const refused = (as) => clients[as].got.filter((e) => e.event === 'choicesRefused').map((e) => e.data.error);
const press = (as, gauge, way, amount, more = {}) => clients[as].on.choicesAction({ kind: 'gauge', gauge, way, amount, ...more });
const logged = async () => (await new Promise((ok) => db.all('SELECT historyString, seen_by, username, total FROM dice_rolls ORDER BY id', [], (e, rows) => ok(rows))));

beforeEach(() => setUp());

describe('− and + on a sheet', () => {
  it('a player\'s own, said to them and the GM and nobody else, kept in the history the same way', async () => {
    press('kes', 'stress', 'more', '3');
    await until(() => heard('gm').length === 1, { label: 'the GM hears it' });
    expect(heard('gm')).toEqual(['Kes: STRESS 0 → 3']);
    expect(heard('kes')).toEqual(['Kes: STRESS 0 → 3']);
    expect((await dataOf('kes')).stress).toBe(3);
    await drain(db);
    expect(heard('ash')).toEqual([]);
    expect(await logged()).toEqual([{ historyString: 'Kes: STRESS 0 → 3', seen_by: 'kes', username: 'kes', total: 0 }]);
  });

  it('dice are thrown for those who hear it, and total what they came to', async () => {
    press('kes', 'stress', 'more', '1d4');
    await until(() => heard('kes').length === 1, { label: 'the throw' });
    const data = clients.kes.got.find((e) => e.event === 'diceRollBroadcast').data;
    expect(data.historyString).toBe(`Kes: STRESS 0 → ${data.total} (1d4 = ${data.total})`);
    expect(data.results['4']).toEqual([data.total]);
    expect(data.quiet).toBeUndefined();
  });

  it('the GM changes anyone\'s; a player naming another changes only their own', async () => {
    press('gm', 'stress', 'more', '2', { username: 'ash' });
    await until(async () => (await dataOf('ash')).stress === 2, { label: 'Ash\'s' });
    press('kes', 'stress', 'more', '1', { username: 'ash' });
    await until(async () => (await dataOf('kes')).stress === 1, { label: 'their own' });
    expect((await dataOf('ash')).stress).toBe(2);
  });

  it('refused in words, nothing written', async () => {
    press('kes', 'stress', 'less', '1');
    await until(() => refused('kes').length === 1, { label: 'the refusal' });
    expect(refused('kes')).toEqual(['STRESS is already at 0']);
    expect(await logged()).toEqual([]);
  });
});

describe('at a point', () => {
  it('REACHED: the condition on their token, the words said to the two of them, and it starts over', async () => {
    press('kes', 'stress', 'more', '9');
    await until(() => heard('kes').length === 3, { label: 'all three lines' });
    expect(heard('kes')).toEqual(['Kes: STRESS 0 → 9', 'Kes is SHAKEN. Too much.', 'Kes: STRESS starts over at 0']);
    expect(await onToken('owner', 'kes')).toEqual(['shaken']);
    const d = await dataOf('kes');
    expect(d.stress).toBe(0);
    expect(d._gauges).toBeUndefined();
    await drain(db);
    expect(heard('ash')).toEqual([]);
    expect(clients.ash.got.some((e) => e.event === 'dataUpdated')).toBe(true);
  });

  it('CHANGES BY enough at once: on, its change to their numbers worked out on the sheet', async () => {
    press('kes', 'humanity', 'less', '4');
    await until(() => heard('kes').length === 1, { label: 'four, too few' });
    press('kes', 'humanity', 'less', '5');
    await until(async () => ((await dataOf('kes'))._conditions_applied || []).includes('reeling'), { label: 'REELING on the sheet' });
    expect(await onToken('owner', 'kes')).toEqual(['reeling']);
    expect(heard('kes')).toEqual(['Kes: HUMANITY 40 → 36', 'Kes: HUMANITY 36 → 31', 'Kes is REELING.']);
  });

  it('a most taken down, as chrome does, reaches one too, and going back takes it off again', async () => {
    const { id } = await get(db, 'SELECT id FROM character_sheets WHERE username = \'kes\'');
    const wear = (chrome) => new Promise((ok) => mutateSheet(db, id, (d) => { const next = { ...d, chrome }; templates.applyDerived(ID, next); return next; }, ok));
    await wear(31);
    await until(() => heard('gm').length === 1, { label: 'DISTANT' });
    expect(heard('gm')).toEqual(['Kes is DISTANT. Nothing feels close.']);
    expect(await onToken('owner', 'kes')).toEqual(['distant']);
    await wear(3);
    await until(() => heard('gm').length === 2, { label: 'off again' });
    expect(heard('gm')[1]).toBe('DISTANT comes off Kes');
    expect(await onToken('owner', 'kes')).toEqual([]);
  });

  it('nothing on a sheet of a game not being played', async () => {
    await run(db, 'UPDATE global_settings SET value = \'generic\' WHERE key = \'game_system\'');
    const { id } = await get(db, 'SELECT id FROM character_sheets WHERE username = \'kes\'');
    await new Promise((ok) => mutateSheet(db, id, (d) => { const next = { ...d, chrome: 35 }; templates.applyDerived(ID, next); return next; }, ok));
    await drain(db);
    expect((await dataOf('kes')).humanity).toBe(5);
    expect(await onToken('owner', 'kes')).toEqual([]);
    expect(heard('gm')).toEqual([]);
  });

  it('not while the character is still being made', async () => {
    const { id } = await get(db, 'SELECT id FROM character_sheets WHERE username = \'kes\'');
    await new Promise((ok) => mutateSheet(db, id, (d) => { const next = { ...d, _creating: { at: 'x' }, chrome: 35 }; templates.applyDerived(ID, next); return next; }, ok));
    await drain(db);
    expect((await dataOf('kes')).humanity).toBe(5);
    expect(heard('gm')).toEqual([]);
  });

  it('with no token, the words say so', async () => {
    press('ash', 'stress', 'more', '9');
    await until(() => heard('ash').length === 3, { label: 'all three lines' });
    expect(heard('ash')[1]).toBe('Ash is SHAKEN, with no token to put it on. Too much.');
  });
});

describe('an NPC\'s', () => {
  it('the GM\'s to change and to hear, its condition on every token of it', async () => {
    press('gm', 'stress', 'more', '1', { npc_id: npc });
    await until(() => heard('gm').length === 3, { label: 'the lines' });
    expect(heard('gm')).toEqual(['Goblin: STRESS 8 → 9', 'Goblin is SHAKEN. Too much.', 'Goblin: STRESS starts over at 0']);
    for (const id of goblins) expect(await onToken('id', id)).toEqual(['shaken']);
    await drain(db);
    expect(heard('kes')).toEqual([]);
    expect((await logged()).every((r) => r.seen_by === '')).toBe(true);
  });

  it('not one the game keeps to players\' characters, nor by a player not given it; given it, they may', async () => {
    press('gm', 'humanity', 'less', '1', { npc_id: npc });
    await until(() => refused('gm').length === 1, { label: 'the GM refused' });
    expect(refused('gm')).toEqual(['NPCs don\'t have that in this game']);
    press('kes', 'stress', 'less', '1', { npc_id: npc });
    await until(() => refused('kes').length === 1, { label: 'the player refused' });
    await run(db, 'UPDATE locations SET shape = \'friendly_rhombus\', controllers = ? WHERE id = ?', [JSON.stringify({ all: false, users: ['kes'] }), goblins[0]]);
    press('kes', 'stress', 'less', '1', { npc_id: npc });
    await until(async () => (await dataOf(npc)).stress === 7, { label: 'given it' });
  });
});

describe('an NPC\'s sheet, more', () => {
  it('chrome taking down one only players\' characters have does nothing to them', async () => {
    await new Promise((ok) => mutateSheet(db, npc, (d) => { const next = { ...d, chrome: 35 }; templates.applyDerived(ID, next); return next; }, ok));
    await drain(db);
    expect((await dataOf(npc)).humanity).toBe(5);
    expect(heard('gm')).toEqual([]);
    for (const id of goblins) expect(await onToken('id', id)).toEqual([]);
  });

  it('one made from a token starts where each starts, worked out at once', async () => {
    await run(db, 'INSERT INTO locations (name, shape, x, z, hp_current, hp_max) VALUES (\'Rat\', \'enemy_rhombus\', 9, 9, 3, 3)');
    const { id } = await get(db, 'SELECT max(id) AS id FROM locations');
    clients.gm.on.generateNpcSheet({ location_id: id });
    await until(() => clients.gm.got.some((e) => e.event === 'npcSheetGenerated'), { label: 'the sheet made' });
    const { sheet_id: made } = clients.gm.got.find((e) => e.event === 'npcSheetGenerated').data;
    expect(await dataOf(made)).toMatchObject({ name: 'Rat', stress: 0, humanity: 0 });
  });
});

describe('a rest', () => {
  it('gives back, said beside the line everyone reads, and takes off what comes off', async () => {
    const { id } = await get(db, 'SELECT id FROM character_sheets WHERE username = \'kes\'');
    await new Promise((ok) => mutateSheet(db, id, (d) => { const next = { ...d, _gauges: { stress: 5, humanity: 7 } }; templates.applyDerived(ID, next); return next; }, ok));
    await until(() => heard('kes').length === 1, { label: 'DISTANT first' });
    expect(await onToken('owner', 'kes')).toEqual(['distant']);
    clients.kes.got.length = 0; clients.ash.got.length = 0;
    clients.kes.on.restTake({ rest: 'long_rest' });
    await until(() => heard('kes').length === 4, { label: 'the rest\'s lines' });
    expect(heard('kes')).toEqual(['LONG REST · Kes: rested', 'Kes: STRESS 5 → 3 (LONG REST)', 'Kes: HUMANITY 7 → 40 (LONG REST)', 'DISTANT comes off Kes']);
    await drain(db);
    expect(heard('ash')).toEqual(['LONG REST · Kes: rested']);
    expect(await onToken('owner', 'kes')).toEqual([]);
    expect(await dataOf('kes')).toMatchObject({ stress: 3, humanity: 40 });
  });

  it('an NPC on two tokens has it back once', async () => {
    clients.gm.on.restTake({ rest: 'long_rest', npc_id: npc, at: goblins });
    await until(() => heard('gm').length === 3, { label: 'both rested' });
    await drain(db);
    expect((await dataOf(npc)).stress).toBe(6);
    expect(heard('gm').filter((l) => l.includes('STRESS'))).toHaveLength(1);
    expect(heard('kes').filter((l) => l.includes('STRESS'))).toEqual([]);
  });
});
