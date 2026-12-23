/**
 * A token's armor class typed on its sheet's vitals box (tokens/defense.js, PUT /api/locations/:id/defense; the user, 2026-12-22: health
 * and AC off the token panel): what may be typed, who may, and that a player's is the same on every map they have a token on.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createRequire } from 'module';
import { makeTestDb, get, run } from './helpers/testDb.js';
import locationsRouteFactory from '../routes/locations.js';

process.env.JWT_SECRET = 'test-secret';
const require_ = createRequire(import.meta.url);
const { readDefense } = require_('../tokens/defense');
const runtime = require_('../systemBuilder/runtime');

const sign = (payload) => jwt.sign(payload, 'test-secret');
const GM = sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false });
const VEX = sign({ username: 'vex', role: 'player' });
const ASH = sign({ username: 'ash', role: 'player' });

const system = (id, more = {}, field = {}) => ({
  id, definition: {
    format: 1, name: id, core: { health: { model: 'pool' } }, ...more,
    sheet: { tabs: ['A'], header: { nameField: 'name' }, sections: [{ id: 's', label: 'S', layout: 'list', tab: 'A', fields: [
      { id: 'name', label: 'Name', type: 'text' }, { id: 'guard', label: 'Guard', type: 'number', source: 'token_ac', ...field },
    ] }] },
  },
});
const OPEN = system('sys_00000000000000a1');
const NOFIGHT = system('sys_00000000000000a2', { parts: { combat: { on: false } } });
const GMS = system('sys_00000000000000a3', {}, { edit: 'gm' });

const loadAll = () => new Promise((resolve, reject) => { runtime.load(db, (err) => (err ? reject(err) : resolve())); });

let db;
let app;
let emitted;
let updates;
beforeEach(async () => {
  process.env.SECURE_MODE = 'true';
  db = await makeTestDb();
  emitted = [];
  updates = [];
  app = express();
  app.use(express.json());
  app.use('/api/locations', locationsRouteFactory(db, { emit: (event, payload) => emitted.push({ event, payload }) }, { emitUpdate: (x) => updates.push(x), recordAction: () => {} }));
  for (const [id, shape, owner] of [[1, 'rhombus', 'vex'], [2, 'rhombus', 'vex'], [3, 'rhombus', 'ash'], [4, 'enemy_rhombus', 'gm'], [5, 'box', null], [6, 'rhombus', null], [7, 'rhombus', null]]) {
    await run(db, 'INSERT INTO locations (id, name, x, y, z, shape, owner, melee_ac, ranged_ac) VALUES (?, ?, 0, 0, 0, ?, ?, 12, 14)', [id, `T${id}`, shape, owner]);
  }
});
afterEach(async () => {
  delete process.env.SECURE_MODE;
  // No built system left loaded for the next test.
  await run(db, 'DELETE FROM custom_systems');
  await loadAll();
});

const put = (id, body, token) => {
  const r = request(app).put(`/api/locations/${id}/defense`);
  return (token ? r.set('Authorization', `Bearer ${token}`) : r).send(body);
};
const acOf = async (id) => { const r = await get(db, 'SELECT melee_ac, ranged_ac FROM locations WHERE id = ?', [id]); return [r.melee_ac, r.ranged_ac]; };
const playing = (id) => run(db, "INSERT OR REPLACE INTO global_settings (key, value) VALUES ('game_system', ?)", [id]);

describe('what may be typed', () => {
  it('a whole number from 0 to 99, a blank ranged for the same as melee', () => {
    expect(readDefense({ melee: 15, ranged: 12 })).toEqual({ melee: 15, ranged: 12 });
    for (const ranged of [null, '', undefined]) expect(readDefense({ melee: '0', ranged })).toEqual({ melee: 0, ranged: null });
    expect(readDefense({ melee: 99, ranged: 0 })).toEqual({ melee: 99, ranged: 0 });
    for (const bad of [null, undefined, {}, { melee: '' }, { melee: 100 }, { melee: -1 }, { melee: 1.5 }, { melee: 'x' }, { melee: true }, { melee: 10, ranged: 100 }, { melee: 10, ranged: 'x' }]) {
      expect(readDefense(bad).error, JSON.stringify(bad)).toBe('An armor class is a whole number from 0 to 99');
    }
  });
});

describe('PUT /api/locations/:id/defense', () => {
  it("sets a player's own, on every token of theirs and nobody else's; the map and their open sheets told", async () => {
    const res = await put(1, { melee: 16, ranged: null }, VEX);
    expect([res.status, res.body]).toEqual([200, { melee: 16, ranged: null }]);
    expect([await acOf(1), await acOf(2), await acOf(3)]).toEqual([[16, null], [16, null], [12, 14]]);
    expect(emitted).toEqual([{ event: 'sheetUpdated', payload: { username: 'vex' } }]);
    expect(updates).toEqual([{ isRhombusOnly: true }]);
  });

  it("the GM sets anyone's; an enemy's is its own token's alone, no sheet told", async () => {
    expect((await put(3, { melee: 11, ranged: 9 }, GM)).status).toBe(200);
    expect(await acOf(3)).toEqual([11, 9]);
    emitted.length = 0;
    expect((await put(4, { melee: 18 }, GM)).status).toBe(200);
    expect([await acOf(4), emitted]).toEqual([[18, null], []]);
    // One nobody owns: that token, not every one like it.
    expect((await put(6, { melee: 18 }, GM)).status).toBe(200);
    expect([await acOf(6), await acOf(7)]).toEqual([[18, null], [12, 14]]);
  });

  it("refuses another player, nobody at all, a player on an enemy, a building, a token gone and a bad number, changing nothing", async () => {
    expect((await put(1, { melee: 5 }, ASH)).status).toBe(403);
    expect((await put(1, { melee: 5 })).status).toBe(401);
    expect((await put(4, { melee: 5 }, VEX)).status).toBe(403);
    expect((await put(5, { melee: 5 }, GM)).status).toBe(400);
    expect((await put(99, { melee: 5 }, GM)).status).toBe(404);
    const bad = await put(1, { melee: 100 }, VEX);
    expect([bad.status, bad.body.error]).toEqual([400, 'An armor class is a whole number from 0 to 99']);
    expect([await acOf(1), await acOf(4), await acOf(5)]).toEqual([[12, 14], [12, 14], [12, 14]]);
    expect([emitted, updates]).toEqual([[], []]);
  });

  it('a built game: typed where it has combat, refused where it has none, and the GM\'s alone where its field is', async () => {
    for (const s of [OPEN, NOFIGHT, GMS]) await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [s.id, s.id, JSON.stringify(s.definition), JSON.stringify(s.definition)]);
    await loadAll();
    await playing(OPEN.id);
    expect((await put(1, { melee: 13 }, VEX)).status).toBe(200);
    await playing(NOFIGHT.id);
    for (const who of [VEX, GM]) {
      const none = await put(1, { melee: 5 }, who);
      expect([none.status, none.body.error]).toEqual([409, 'This game has no armor class']);
    }
    await playing(GMS.id);
    const his = await put(1, { melee: 5 }, VEX);
    expect([his.status, his.body.error]).toEqual([403, 'Only the GM sets this']);
    expect(await acOf(1)).toEqual([13, null]);
    expect((await put(1, { melee: 17 }, GM)).status).toBe(200);
    expect(await acOf(1)).toEqual([17, null]);
  });
});
