/**
 * Attacks and conditions at the table (2026-12-29; approved mockup docs/mockups/spells-attacks-rerolls.html, parts 9 to 12): a HIT rolled
 * with what is picked beside it, and what it costs; the sheets told what the one attacked does to it; an NPC's sheet as its token's own
 * conditions leave it, read, rolled, acted on and defended by, and never kept so; and a critical ONLY FROM an attacker with a feature.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createRequire } from 'module';
import jwt from 'jsonwebtoken';
import { makeTestDb, run, get } from './helpers/testDb.js';
import { drain, until } from './helpers/until.js';
import locationsRouteFactory from '../routes/locations.js';
import sheetsRouteFactory from '../routes/sheets.js';

process.env.JWT_SECRET = 'test-secret';
process.env.DICE_ANIM_MS = '0';
const require_ = createRequire(import.meta.url);
const runtime = require_('../systemBuilder/runtime');
const templates = require_('../sheets/templates');
const { setAfterWrite } = require_('../sheets/mutate');
const { syncAllDefense, typeDefense } = require_('../tokens/sheetDefense');
const { wornBySheet, wornOn } = require_('../sheets/npcConditions');
const { tellPutOn } = require_('../tokens/putOn');
const { takeNpcRest } = require_('../sheets/rests');
const socketsFactory = (await import('../sockets/index.js')).default;

const ID = 'sys_00000000000000e9';
const GM = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');
const EDGE = [{ id: 'advantage', label: 'Advantage', extra: { dice: 1, keep: 'highest' } }, { id: 'disadvantage', label: 'Disadvantage', extra: { dice: 1, keep: 'lowest' } }];
const SYSTEM = {
  format: 1, name: 'Edgewise', core: { health: { model: 'pool' } },
  stats: [{ id: 'main', label: 'MAIN', stats: [{ id: 'might', label: 'Might' }, { id: 'nerve', label: 'Nerve' }] }],
  derived: [{ id: 'guard', label: 'Guard', formula: '10 + @might' }, { id: 'pace', label: 'Pace', formula: '30' }],
  rolls: [{ id: 'attack', label: 'Attack', hits: true, dice: [{ count: '1', sides: 20 }], changes: [...EDGE, { id: 'push', label: 'Push', add: '2', cost: { from: 'nerve', amount: 1 } }] },
    { id: 'step', label: 'Step', dice: [{ count: '1', sides: 6 }], add: '@this', by: ['pace'] }],
  rests: { nap: { name: 'Nap', refills: [{ what: 'health', how: 'all' }] } },
  damage: { defense: { is: 'guard' }, critical: { is: 'face' } },
  choices: [{ id: 'paths', one: 'Path', many: 'Paths', options: [{ id: 'stalker', label: 'Stalker', features: [{ id: 'ambusher', label: 'Ambusher' }] }] }],
  conditions: {
    slowed: { name: 'Slowed', applied: true, ends: 'rest', at: ['nap'], modifiers: [{ target: 'pace', way: 'times', amount: 0.5 }, { target: 'guard', amount: -2 }] },
    restrained: { on_them: [{ change: 'advantage' }] }, prone: { on_them: [{ change: 'disadvantage', way: 'ranged' }] },
    surprised: { name: 'Surprised', critical: 'any', critical_from: ['ambusher'] },
  },
  items: { types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
    list: [{ id: 'sword', label: 'Sword', type: 'weapons', values: { hit: '1d20 + 40', damage: '1d8' } }] },
};
const GEAR = JSON.stringify([{ name: 'Sword', qty: 1, carry: 'readied' }]);

let db; let io; let shared; let sent; let join; let app; let troll;
const dataOf = async (id) => JSON.parse((await get(db, 'SELECT data FROM character_sheets WHERE id = ?', [id])).data);
const playerSheet = async (name) => get(db, 'SELECT id FROM character_sheets WHERE username = ? AND is_npc = 0', [name]).then((r) => dataOf(r.id));
const guardOf = async (id) => (await get(db, 'SELECT melee_ac FROM locations WHERE id = ?', [id])).melee_ac;
const put = (id, ...ids) => run(db, 'UPDATE locations SET conditions = ? WHERE id = ?', [JSON.stringify(ids.map((c) => ({ id: c }))), id]);
const lines = async () => (await get(db, 'SELECT group_concat(historyString, char(10)) AS said FROM dice_rolls')).said || '';
const ask = (person, payload) => new Promise((ok) => person.handlers.requestSheetRoll(payload, ok));

beforeEach(async () => {
  db = await makeTestDb();
  await run(db, `CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT,
    players_history TEXT, seen_by TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)`);
  const def = JSON.stringify(SYSTEM);
  await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Edgewise', def, def]);
  await new Promise((ok) => runtime.load(db, ok));
  await run(db, "INSERT INTO global_settings (key, value) VALUES ('game_system', ?)", [ID]);
  const save = async (username, data, npc) => { templates.applyDerived(ID, data); return (await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc, npc_label) VALUES (?, ?, ?, ?, ?)', [username, ID, JSON.stringify(data), npc, npc ? data.name : null])).lastID; };
  await save('kes', { name: 'Kes', might: 1, nerve: 1, inventory: GEAR }, 0);
  await save('wren', { name: 'Wren', might: 1, nerve: 0, inventory: GEAR, _choices: { paths: [{ option: 'stalker' }] } }, 0);
  troll = await save('gm', { name: 'Troll', might: 5, inventory: GEAR }, 1);
  for (const [id, shape, owner, name] of [[1, 'rhombus', 'kes', 'KES'], [2, 'enemy_rhombus', null, 'TROLL 1'], [3, 'enemy_rhombus', null, 'TROLL 2'], [4, 'enemy_rhombus', null, 'RAT']]) {
    await run(db, "INSERT INTO locations (id, name, x, y, z, shape, owner, melee_ac, ranged_ac, hp_current, hp_max, conditions) VALUES (?, ?, 0, 0, 0, ?, ?, 0, 0, 20, 20, '[]')", [id, name, shape, owner]);
  }
  for (const id of [2, 3]) await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, ?)', [id, troll]);
  shared = []; sent = [];
  let connection;
  io = { on: (e, cb) => { if (e === 'connection') connection = cb; }, emit: (event, data) => shared.push({ event, data }), to: (id) => ({ emit: (event, data) => sent.push({ id, event, data }) }), sockets: { sockets: new Map(), adapter: { rooms: new Map() } } };
  socketsFactory(io, db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
  join = async (who, { window = who, ...more } = {}) => {
    const heard = []; const handlers = {};
    connection({ id: window, on: (e, fn) => { handlers[e] = fn; }, emit: (event, data) => heard.push({ event, data }), broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
    handlers.identify({ userName: who, ...more });
    await drain(db);
    return { handlers, heard };
  };
  app = express();
  app.use(express.json());
  app.use('/api/locations', locationsRouteFactory(db, io, { emitUpdate: vi.fn(), recordAction: vi.fn() }));
  app.use('/api/sheets', sheetsRouteFactory(db, io));
});
afterEach(async () => {
  await drain(db);
  vi.restoreAllMocks();
  setAfterWrite();
  await run(db, 'DELETE FROM custom_systems');
  await new Promise((ok) => runtime.load(db, ok));
});
const asGm = () => join('gm', { isAdmin: true, token: GM });

describe('a HIT rolled with what is picked beside it', () => {
  it('ADVANTAGE throws two d20s and answers the attack waiting; PUSH takes its NERVE, and with none left is refused', async () => {
    const kes = await join('kes');
    kes.handlers.initiateAttack({ targetId: 4, attackType: 'melee' });
    await until(() => kes.heard.some((e) => e.event === 'attackPending'), { label: 'the attack waiting' });
    expect(await ask(kes, { gear: { line: 0, column: 'hit', changes: ['advantage', 'push'] } })).toEqual({ ok: true, hit: true });
    await until(async () => (await playerSheet('kes')).nerve === 0, { label: 'the nerve spent' });
    expect(await lines()).toMatch(/Sword HIT \(Advantage, Push: −1 NERVE\)/i);
    const thrown = [...shared, ...sent, ...kes.heard].find((e) => e.event === 'diceRollBroadcast' && !e.data.quiet).data;
    expect(Object.values(thrown.results).flat()).toHaveLength(2);
    expect(await ask(kes, { gear: { line: 0, column: 'hit', changes: ['push'] } })).toEqual({ ok: false, error: expect.stringMatching(/nerve/i) });
    // A thing that isn't a list picks nothing.
    expect((await ask(kes, { gear: { line: 0, column: 'hit', changes: 'push' } })).ok).toBe(true);
  });
});

describe('what the one attacked does to it', () => {
  const told = (window) => sent.filter((s) => s.event === 'attackAims' && s.id === window).map((s) => s.data);
  it('every window of the attacker\'s is told as it is aimed and let go, no one else\'s; one opened since asks', async () => {
    await put(2, 'restrained', 'prone');
    const kes = await join('kes');
    await join('kes', { window: 'kes-tab' });
    await join('wren');
    kes.handlers.initiateAttack({ targetId: 2, attackType: 'ranged' });
    const aim = [{ as: null, sheet: null, target: 'TROLL 1', way: 'ranged', changes: [{ change: 'disadvantage', because: ['PRONE'], way: 'ranged' }, { change: 'advantage', because: ['RESTRAINED'] }] }];
    await until(() => told('kes-tab').length === 1, { label: 'the tab told' });
    expect([told('kes'), told('kes-tab'), told('wren')]).toEqual([[aim], [aim], []]);
    const later = await join('kes', { window: 'kes-later' });
    later.handlers.attackAimsAsk();
    expect(later.heard.filter((e) => e.event === 'attackAims').map((e) => e.data)).toEqual([aim]);
    kes.handlers.cancelAttack();
    expect(told('kes-tab').at(-1)).toEqual([]);
  });
  it('an attack made as an NPC is that NPC\'s, by its token and its sheet, and themselves again', async () => {
    const gm = await asGm();
    gm.handlers.initiateAttack({ targetId: 1, attackType: 'melee' });
    await until(() => told('gm').length === 1, { label: 'aimed' });
    gm.handlers.attackAs({ locationId: 2 });
    await until(() => told('gm').length === 2, { label: 'made as the troll' });
    expect(told('gm').at(-1)).toEqual([{ as: 2, sheet: troll, target: 'KES', way: 'melee', changes: [] }]);
    gm.handlers.attackAs({ locationId: null });
    expect(told('gm').at(-1)).toMatchObject([{ as: null, sheet: null }]);
  });
  it('a critical ONLY FROM somebody with the feature: Wren\'s hit is, Kes\'s only hits', async () => {
    await put(4, 'surprised');
    // The dice at 11: a 20 is a critical by itself, and its line then says nothing of SURPRISED.
    vi.spyOn(require_('crypto'), 'randomInt').mockImplementation((min, max) => min + Math.floor((max - min) / 2));
    for (const who of ['kes', 'wren']) {
      const person = await join(who);
      person.handlers.initiateAttack({ targetId: 4, attackType: 'melee' });
      await until(() => person.heard.some((e) => e.event === 'attackPending'), { label: `${who} aiming` });
      await ask(person, { gear: { line: 0, column: 'hit' } });
    }
    await until(async () => /wren.*CRITICAL/is.test(await lines()) || shared.filter((e) => e.event === 'attackResult').length === 2, { label: 'both judged' });
    const said = (await lines()).split('\n').filter((l) => /RAT/.test(l));
    expect(said.map((l) => /CRITICAL.*SURPRISED|SURPRISED/.test(l))).toEqual([false, true]);
  });
});

describe('an NPC\'s sheet under its token\'s conditions', () => {
  const read = async (query = '') => (await request(app).get(`/api/sheets/npcs/${troll}${query}`).set('Authorization', `Bearer ${GM}`)).body.data;
  it('shows the token it was opened from; from the library, on several, as it is kept', async () => {
    await put(2, 'slowed');
    expect([(await read('?location_id=2')).pace, (await read('?location_id=2')).guard]).toEqual([15, 13]);
    expect([(await read('?location_id=3')).pace, (await read()).pace]).toEqual([30, 30]);
    expect(await dataOf(troll)).toMatchObject({ pace: 30, guard: 15 });
    // On one token alone, opened from anywhere it is that one's.
    await run(db, 'DELETE FROM npc_sheet_links WHERE location_id = 3');
    expect((await read()).pace).toBe(15);
  });
  it('put on by the GM, that token\'s defense follows and the other\'s stays; off again, back', async () => {
    await syncAllDefense(db, { io, runtime });
    expect([await guardOf(2), await guardOf(3)]).toEqual([15, 15]);
    const set = (list) => request(app).put('/api/locations/2/conditions').set('Authorization', `Bearer ${GM}`).send({ conditions: list });
    expect((await set([{ id: 'slowed' }])).status).toBe(200);
    await expect.poll(() => guardOf(2)).toBe(13);
    expect(await guardOf(3)).toBe(15);
    await set([]);
    await expect.poll(() => guardOf(2)).toBe(15);
  });
  it('a defense typed on it is kept as what it differs by, conditions or not', async () => {
    await put(2, 'slowed');
    await typeDefense(db, { io, runtime, tokenId: 2, to: { melee: 20, ranged: null } });
    expect(await guardOf(2)).toBe(20);
    await put(2);
    await syncAllDefense(db, { io, runtime });
    expect(await guardOf(2)).toBe(22);
    expect(await dataOf(troll)).not.toHaveProperty('_conditions_applied');
  });
  it('one put on by a use, and one ended by a rest, move its defense too', async () => {
    await syncAllDefense(db, { io, runtime });
    await put(2, 'slowed');
    await tellPutOn(db, { io, runtime }, [], [2]);
    expect([await guardOf(2), await guardOf(3)]).toEqual([13, 15]);
    await takeNpcRest(db, io, { system: ID, definition: SYSTEM, restId: 'nap', npc: { id: troll, label: 'Troll' }, at: [2] });
    await expect.poll(() => guardOf(2)).toBe(15);
  });
  it('its rolls read it so, and what is done on it is kept without', async () => {
    await put(2, 'slowed');
    const gm = await asGm();
    gm.handlers.requestSheetRoll({ fieldId: 'pace', location_id: 2 });
    await until(async () => /\+ 15/.test(await lines()), { label: 'rolled at 15' });
    gm.handlers.choicesAction({ kind: 'pick', list: 'paths', option: 'stalker', npc_id: troll, location_id: 2 });
    await until(async () => (await dataOf(troll))._choices?.paths?.length === 1, { label: 'the path picked' });
    expect(await dataOf(troll)).toMatchObject({ pace: 30, guard: 15 });
    expect(await dataOf(troll)).not.toHaveProperty('_conditions_applied');
  });
  it('the table\'s switch off, no number changes; and a condition that is only a reminder never does', async () => {
    /** Whether what is worn changes a sheet at all. */
    const changes = (worn) => { const data = { might: 3 }; return worn.wear(data) !== data; };
    expect(changes(await wornOn(db, { runtime, system: ID, token: { conditions: '[{"id":"prone"}]' } }))).toBe(false);
    expect(changes(await wornOn(db, { runtime, system: ID, token: { conditions: '[{"id":"slowed"}]' } }))).toBe(true);
    await put(2, 'slowed');
    await run(db, "INSERT INTO global_settings (key, value) VALUES ('apply_condition_modifiers', '0')");
    expect((await read('?location_id=2')).pace).toBe(30);
    expect(changes(await wornBySheet(db, { runtime, system: ID, sheetId: 999 }))).toBe(false);
  });
});
