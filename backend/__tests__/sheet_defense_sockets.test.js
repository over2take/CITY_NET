/**
 * A defense that is the sheet's (tokens/sheetDefense.js, 2026-12-28), over the sockets: the attack held against it even where the token was
 * left with another number, armor's box on a sheet the GM's to type and never the player's, an NPC given its sheet by GENERATE_SHEET, and a
 * condition on a player's token moving it.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'module';
import jwt from 'jsonwebtoken';
import { makeTestDb, run, get } from './helpers/testDb.js';
import { drain, until } from './helpers/until.js';

process.env.JWT_SECRET = 'test-secret';
process.env.DICE_ANIM_MS = '0';
const require_ = createRequire(import.meta.url);
const runtime = require_('../systemBuilder/runtime');
const templates = require_('../sheets/templates');
const { syncConditionsOnSheet } = require_('../sheets/conditionsOnSheet');
const { setAfterWrite } = require_('../sheets/mutate');
const socketsFactory = (await import('../sockets/index.js')).default;

const ID = 'sys_00000000000000e1';
const GM = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');
const SYSTEM = {
  format: 1, name: 'Guarded', core: { health: { model: 'pool' } },
  stats: [{ id: 'main', label: 'MAIN', stats: [{ id: 'agility', label: 'Agility' }] }],
  derived: [{ id: 'guard', label: 'Guard', formula: '30 + @agility' }],
  conditions: { exposed: { name: 'Exposed', applied: true, modifiers: [{ target: 'guard', amount: -5 }] } },
  damage: { defense: { is: 'guard' } },
  sheet: { tabs: ['A'], header: { nameField: 'name' }, sections: [{ id: 's', label: 'S', layout: 'list', tab: 'A', fields: [
    { id: 'name', label: 'Name', type: 'text' }, { id: 'agility', label: 'Agility', type: 'number' }, { id: 'guard', label: 'Guard', type: 'number' }, { id: 'armor', label: 'Armor', type: 'number', source: 'token_ac' },
  ] }] },
  npc: { tiers: [{ id: 'mook', label: 'MOOK', hp: 5, defense: 3, values: { agility: 4 } }] },
};

let db;
let io;
let shared;
let join;
const token = async (id) => { const r = await get(db, 'SELECT melee_ac, ranged_ac FROM locations WHERE id = ?', [id]); return [r.melee_ac, r.ranged_ac]; };
const follows = (id, to) => expect.poll(() => token(id)).toEqual(to);
const sheetOf = async (name) => JSON.parse((await get(db, 'SELECT data FROM character_sheets WHERE username = ? AND is_npc = 0', [name])).data);

beforeEach(async () => {
  db = await makeTestDb();
  await run(db, `CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT,
    players_history TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)`);
  const def = JSON.stringify(SYSTEM);
  await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Guarded', def, def]);
  await new Promise((ok) => runtime.load(db, ok));
  await run(db, "INSERT INTO global_settings (key, value) VALUES ('game_system', ?)", [ID]);
  for (const name of ['kes', 'gm']) {
    const data = { name, agility: 2 };
    templates.applyDerived(ID, data);
    await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (?, ?, ?, 0)', [name, ID, JSON.stringify(data)]);
  }
  for (const [id, shape, owner] of [[1, 'rhombus', 'kes'], [2, 'enemy_rhombus', null], [3, 'rhombus', 'gm']]) {
    await run(db, 'INSERT INTO locations (id, name, x, y, z, shape, owner, melee_ac, ranged_ac, hp_current, hp_max) VALUES (?, ?, 0, 0, 0, ?, ?, 0, 0, 20, 20)', [id, `T${id}`, shape, owner]);
  }
  shared = [];
  let connection;
  io = { on: (e, cb) => { if (e === 'connection') connection = cb; }, emit: (event, data) => shared.push({ event, data }), to: () => ({ emit: () => {} }), sockets: { sockets: new Map(), adapter: { rooms: new Map() } } };
  socketsFactory(io, db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
  join = async (who, more = {}) => {
    const heard = [];
    const handlers = {};
    connection({ id: `s-${who}`, on: (e, fn) => { handlers[e] = fn; }, emit: (event, data) => heard.push({ event, data }), broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
    handlers.identify({ userName: who, ...more });
    await drain(db);
    return { handlers, heard };
  };
});
afterEach(async () => {
  setAfterWrite();
  await run(db, 'DELETE FROM custom_systems');
  await new Promise((ok) => runtime.load(db, ok));
});

describe('at the table', () => {
  it('an attack is held against the sheet\'s, whatever number the token was left with', async () => {
    const gm = await join('gm', { isAdmin: true, token: GM });
    gm.handlers.initiateAttack({ targetId: 1, attackType: 'melee' });
    await until(() => gm.heard.some((e) => e.event === 'attackPending'), { label: 'the attack waiting for its roll' });
    expect(await token(1)).toEqual([32, null]);
    gm.handlers.requestDiceRoll({ userName: 'gm', diceCounts: { 20: 1 }, modifiers: [], color: '#0f0' });
    await until(() => shared.some((e) => e.event === 'attackResult'), { label: 'the attack resolved' });
    expect(shared.find((e) => e.event === 'attackResult').data.hit).toBe(false);
  });
  it('one with no sheet is held against what is typed on it', async () => {
    const gm = await join('gm', { isAdmin: true, token: GM });
    gm.handlers.initiateAttack({ targetId: 2, attackType: 'melee' });
    await until(() => gm.heard.some((e) => e.event === 'attackPending'), { label: 'the attack waiting for its roll' });
    expect(await token(2)).toEqual([0, 0]);
  });
  it('its box on a sheet is the GM\'s to type, kept as the difference; a player\'s typing does nothing', async () => {
    const kes = await join('kes');
    const gm = await join('gm', { isAdmin: true, token: GM });
    kes.handlers.updateSheetField({ fieldId: 'armor', value: 60 });
    kes.handlers.updateSheetField({ fieldId: 'agility', value: 3 });
    await follows(1, [33, null]);
    expect(await sheetOf('kes')).not.toHaveProperty('_defense_adjust');
    gm.handlers.updateSheetField({ fieldId: 'armor', value: 40 });
    await follows(3, [40, null]);
    expect((await sheetOf('gm'))._defense_adjust).toEqual({ mine: { melee: 8, ranged: 8 } });
  });
  it('a condition that changes it moves the player\'s token, and off again back', async () => {
    await run(db, 'UPDATE locations SET conditions = ? WHERE id = 1', [JSON.stringify([{ id: 'exposed' }])]);
    await syncConditionsOnSheet(db, { username: 'kes', io, runtime });
    await follows(1, [27, null]);
    await run(db, "UPDATE locations SET conditions = '[]' WHERE id = 1");
    await syncConditionsOnSheet(db, { username: 'kes', io, runtime });
    await follows(1, [32, null]);
  });
  it('GENERATE_SHEET gives an NPC\'s token its sheet\'s', async () => {
    const gm = await join('gm', { isAdmin: true, token: GM });
    gm.handlers.generateNpcSheet({ location_id: 2, tier: 'mook', level: 1 });
    await until(() => gm.heard.some((e) => e.event === 'npcSheetGenerated'), { label: 'the sheet made' });
    await follows(2, [34, null]);
  });
});
