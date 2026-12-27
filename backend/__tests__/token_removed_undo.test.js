/**
 * A token taken off the map, and UNDO. It was recorded without where it had been, and UNDO after it stopped the server
 * (found 2026-11-30). Now the GM's own REMOVE puts it back, and a player's, or the app's on the way into a battle map, leaves
 * the GM's last change where it was.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { makeTestDb, get, run } from './helpers/testDb.js';
import { drain, until } from './helpers/until.js';
import { undoLast } from '../undo.js';
import { makeRecordAction } from '../history.js';

process.env.JWT_SECRET = 'test-secret';
const socketsFactory = (await import('../sockets/index.js')).default;
const GM = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');

let db;
let told;
const all = (sql) => new Promise((ok, no) => db.all(sql, [], (e, rows) => (e ? no(e) : ok(rows))));
const undo = () => new Promise((ok, no) => undoLast(db, (e, done) => (e ? no(e) : ok(done))));

const connect = async (who, admin) => {
  const connections = [];
  const io = { on: (e, cb) => { if (e === 'connection') connections.push(cb); }, emit: () => {}, to: () => ({ emit: () => {} }) };
  socketsFactory(io, db, { elevatedUsers: new Set(), emitUpdate: (what) => told.push(what), recordAction: makeRecordAction(db) });
  const handlers = {};
  connections.forEach((cb) => cb({ id: 'sock-' + who, on: (e, fn) => { handlers[e] = fn; }, emit: () => {}, broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} }));
  handlers.identify(admin ? { userName: who, isAdmin: true, token: GM } : who);
  await drain(db);
  return handlers;
};
const place = async (id) => { const r = await get(db, 'SELECT battle_map_id, floor_index FROM locations WHERE id = ?', [id]); return [r.battle_map_id, r.floor_index]; };

const history = () => all('SELECT * FROM action_history');

let id;
beforeEach(async () => {
  told = [];
  db = await makeTestDb();
  ({ lastID: id } = await run(db, `INSERT INTO locations (name, x, y, z, shape, owner, battle_map_id, floor_index) VALUES ('kes', 1, 0, 2, 'rhombus', 'kes', 7, 2)`));
  // The 3.5 s a token takes to fade, not waited for.
  const wait = globalThis.setTimeout;
  vi.spyOn(globalThis, 'setTimeout').mockImplementation((fn, ms, ...rest) => wait(fn, ms === 3500 ? 0 : ms, ...rest));
});
afterEach(() => vi.restoreAllMocks());

/** Asked for by `who`, and off the map. */
const removed = async (who, admin, event, data) => {
  const handlers = await connect(who, admin);
  told = [];
  handlers[event](data);
  await until(() => told.length === 1, { label: 'the map told' });
  expect(told).toEqual([{ isRhombusOnly: true }]);
  expect(await place(id)).toEqual([-1, -1]);
};

describe('a token taken off the map', () => {
  it('by the GM: UNDO puts it back on the battle map and floor it was on', async () => {
    await removed('gm', true, 'requestRhombusPurge', { id, owner: 'kes' });
    await until(async () => (await history()).length === 1, { label: 'recorded' });
    expect(await undo()).toEqual({ type: 'location_update_batch', undone: 1, tooLarge: 0, unreadable: 0 });
    expect(await place(id)).toEqual([7, 2]);
  });

  it.each([
    ['by its player', 'kes', false, 'requestRhombusPurge', (it) => ({ id: it, owner: 'kes' })],
    ['by its player signing out', 'kes', false, 'requestRhombusPurge', () => ({ owner: 'kes' })],
    ['by the app, the GM going into a battle map', 'gm', true, 'requestInstantRhombusPurge', (it) => ({ id: it, owner: 'kes' })],
  ])('%s: nothing for UNDO, whose last change is still the GM\'s', async (_how, who, admin, event, data) => {
    await run(db, `INSERT INTO action_history (type, payload) VALUES ('road_create', '{"ids":[1]}')`);
    await removed(who, admin, event, data(id));
    await drain(db);
    expect((await history()).map((h) => h.type)).toEqual(['road_create']);
  });

  it('that is not there: nothing told, nothing kept', async () => {
    const gm = await connect('gm', true);
    told = [];
    gm.requestRhombusPurge({ id: 999, owner: 'kes' });
    gm.requestInstantRhombusPurge({ id: 999, owner: 'kes' });
    await drain(db);
    expect([told, await history(), await place(id)]).toEqual([[], [], [7, 2]]);
  });
});
