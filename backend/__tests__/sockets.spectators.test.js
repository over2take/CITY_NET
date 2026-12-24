/**
 * How the GM's page learns that a stream is open (`?streamer=true`). It was told only as one came or went, so a GM who signed in after it,
 * or loaded their page again, read NO_FEEDS and MIRROR did nothing (2026-12-24).
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { makeTestDb, run } from './helpers/testDb.js';
import { drain } from './helpers/until.js';

process.env.JWT_SECRET = 'test-secret';
const socketsFactory = (await import('../sockets/index.js')).default;
const GM = jwt.sign({ id: 1, username: 'admin', role: 'admin', isTemporary: false }, 'test-secret');

let db, connect, everyone;
const rooms = new Map();
beforeEach(async () => {
  db = await makeTestDb();
  await run(db, `INSERT INTO global_settings (key, value) VALUES ('game_system', 'cyberpunk_red')`);
  everyone = [];
  rooms.clear();
  const io = {
    on: (event, cb) => { if (event === 'connection') connect = cb; },
    emit: (event, data) => everyone.push({ event, data }),
    to: () => ({ emit: () => {} }),
    sockets: { adapter: { rooms } },
  };
  socketsFactory(io, db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
});

/** Someone connects and says who they are. What only they were told. */
const arrive = async (id, who) => {
  const told = [], handlers = {};
  connect({
    id, on: (event, fn) => { handlers[event] = fn; }, emit: (event, data) => told.push({ event, data }), use: () => {}, disconnect: vi.fn(),
    to: () => ({ emit: () => {} }), join: (room) => { rooms.set(room, (rooms.get(room) ?? new Set()).add(id)); },
  });
  handlers.identify(who);
  await drain(db);
  return told.filter((t) => t.event === 'spectatorCount').map((t) => t.data);
};

describe('the count of open streams', () => {
  it('reaches a GM who signs in after they opened, every time their page signs in', async () => {
    await arrive('obs', { spectator: true });
    await arrive('second', { spectator: true });
    expect(await arrive('gm', { userName: 'admin', isAdmin: true, token: GM })).toEqual([{ count: 2 }]);
    expect(await arrive('gm-again', { userName: 'admin', isAdmin: true, token: GM })).toEqual([{ count: 2 }]);
  });

  it('is none for a GM with no stream, and is not a player\'s business', async () => {
    expect(await arrive('gm', { userName: 'admin', isAdmin: true, token: GM })).toEqual([{ count: 0 }]);
    expect(await arrive('mara', { userName: 'mara', isAdmin: true, token: 'made up' })).toEqual([]);
  });

  it('is told to all as one opens, as it was', async () => {
    await arrive('obs', { spectator: true });
    expect(everyone.filter((e) => e.event === 'spectatorCount')).toEqual([{ event: 'spectatorCount', data: { count: 1 } }]);
  });
});
