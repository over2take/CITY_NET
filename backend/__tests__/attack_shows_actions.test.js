/**
 * An attack started turns its player's sheet to ACTIONS (2026-12-17; approved mockup docs/mockups/actions-tab.html, Q6 A): the server
 * tells every connection signed in as that player, so SHEET.EXE in the map's window and the CHARACTER_SHEET tab alike; no one else.
 */
import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'module';
import { makeTestDb, run } from './helpers/testDb.js';
import { drain, until } from './helpers/until.js';

process.env.JWT_SECRET = 'test-secret';
const require_ = createRequire(import.meta.url);
const runtime = require_('../systemBuilder/runtime');
const socketsFactory = (await import('../sockets/index.js')).default;

const ID = 'sys_attackshowsactions';
const SYSTEM = { format: 1, name: 'Aimwell', core: { health: { model: 'pool' } } };

describe('ATTACK turns the sheet to ACTIONS', () => {
  it('every connection of the attacker\'s told, by the server; no one else\'s', async () => {
    const db = await makeTestDb();
    const def = JSON.stringify(SYSTEM);
    await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Aimwell', def, def]);
    await new Promise((resolve) => runtime.load(db, resolve));
    await run(db, "INSERT INTO global_settings (key, value) VALUES ('game_system', ?)", [ID]);
    const target = (await run(db, "INSERT INTO locations (name, shape, x, z, melee_ac, hp_current, hp_max, hp_temp) VALUES ('RAT', 'enemy_rhombus', 0, 0, 10, 5, 5, 0)")).lastID;
    const sent = [];
    let connection;
    const io = { on: (e, cb) => { if (e === 'connection') connection = cb; }, emit: () => {}, to: (id) => ({ emit: (event, data) => sent.push({ id, event, data }) }) };
    socketsFactory(io, db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
    const join = async (id, userName) => {
      const handlers = {};
      connection({ id, on: (e, fn) => { handlers[e] = fn; }, emit: () => {}, broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
      handlers.identify({ userName });
      await drain(db);
      return handlers;
    };
    const map = await join('kes-map', 'kes');
    await join('kes-tab', 'kes');
    await join('mira-map', 'mira');
    map.initiateAttack({ targetId: target, attackType: 'melee' });
    await until(() => sent.filter((s) => s.event === 'attackAimed').length === 2, { label: 'both of Kes\'s told' });
    expect(sent.filter((s) => s.event === 'attackAimed')).toEqual([
      { id: 'kes-map', event: 'attackAimed', data: { targetId: target } }, { id: 'kes-tab', event: 'attackAimed', data: { targetId: target } },
    ]);
  });
});
