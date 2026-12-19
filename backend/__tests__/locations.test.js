import { describe, it, expect, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { makeTestDb, get, all, run } from './helpers/testDb.js';
import locationsRouteFactory from '../routes/locations.js';

process.env.JWT_SECRET = 'test-secret';

const ADMIN_TOKEN = jwt.sign(
  { id: 1, username: 'testadmin', role: 'admin', isTemporary: false },
  'test-secret'
);

let actions, updates;
let emitted;

const makeApp = (db) => {
  const app = express();
  app.use(express.json());
  actions = [];
  updates = [];
  emitted = [];
  const io = { emit: (event, payload) => emitted.push({ event, payload }) };
  app.use('/api/locations', locationsRouteFactory(db, io, {
    emitUpdate: update => updates.push(update),
    recordAction: (type, data) => actions.push({ type, data }),
  }));
  return app;
};

const loc = (overrides = {}) => ({
  name: 'TEST', x: 1, y: 0, z: 1, shape: 'box', ...overrides,
});

let db;
let app;

beforeEach(async () => {
  db = await makeTestDb();
  app = makeApp(db);
});

// ─── GET /api/locations ───────────────────────────────────────────────────────

describe('GET /api/locations', () => {
  it('returns empty array when no locations exist', async () => {
    const res = await request(app).get('/api/locations');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('returns all locations', async () => {
    await run(db, `INSERT INTO locations (name, x, y, z) VALUES ('A', 0, 0, 0)`);
    await run(db, `INSERT INTO locations (name, x, y, z) VALUES ('B', 1, 0, 1)`);
    const res = await request(app).get('/api/locations');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
  });
});

// ─── POST /api/locations ──────────────────────────────────────────────────────

describe('POST /api/locations', () => {
  const post = rows => request(app).post('/api/locations').set('Authorization', 'Bearer ' + ADMIN_TOKEN).send(rows);

  it('marks only generated batches without tokens for a deferred location refresh', async () => {
    await post([loc()]).set('X-City-Batch', '1').expect(200);
    await post([loc()]).expect(200);
    await post([loc(), loc({ shape: 'rhombus' })]).set('X-City-Batch', '1').expect(200);
    expect(updates).toEqual([
      { isRhombusOnly: false, cityBatch: true },
      { isRhombusOnly: false },
      { isRhombusOnly: false },
    ]);
  });

  it('uses assigned IDs in input order for the response, undo and appearance', async () => {
    const original = db.all.bind(db);
    db.all = (sql, params, callback) => original(sql, params, (err, rows) => {
      if (sql.includes('RETURNING')) {
        expect([actions, updates, emitted]).toEqual([[], [], []]);
        rows.reverse();
      }
      callback(err, rows);
    });
    const { body } = await post([loc({ id: 99, name: 'A' }), loc({ shape: 'rhombus', name: 'B' })]).expect(200);
    expect(body.data.map(row => row.id)).toEqual([1, 2]);
    expect(actions).toEqual([{ type: 'location_create', data: { ids: [1, 2] } }]);
    expect(emitted).toEqual([{ event: 'rhombusAppearing', payload: { id: 2 } }]);
    expect(updates).toEqual([{ isRhombusOnly: false }]);
    expect(await all(db, 'SELECT name FROM locations ORDER BY id')).toEqual([{ name: 'A' }, { name: 'B' }]);
  });

  it('rejects a mixed batch before saving any valid rows', async () => {
    const res = await post([loc(), loc({ x: undefined })]).expect(500);
    expect(res.body.details).toEqual(['Location at index 1 missing coordinates']);
    expect(await all(db, 'SELECT id FROM locations')).toEqual([]);
    expect([actions, updates, emitted]).toEqual([[], [], []]);
  });

  it('rolls back a constraint failure without losing an earlier root or an unrelated queued write', async () => {
    await post([loc({ name: 'Root' })]).expect(200);
    const original = db.all.bind(db);
    let other;
    db.all = (...args) => {
      const result = original(...args);
      if (args[0].includes('RETURNING')) {
        other = run(db, "INSERT INTO locations(name,x,y,z) VALUES ('Other',0,0,0)");
      }
      return result;
    };
    const failed = await post([loc({ shape: 'rhombus', parent_id: 1 }), loc({ name: null })]).expect(500);
    expect(failed.body.error).toBe('All insertions failed');
    await other;
    expect(await all(db, 'SELECT name FROM locations ORDER BY id')).toEqual([{ name: 'Root' }, { name: 'Other' }]);
    expect(actions).toHaveLength(1);
    expect(updates).toHaveLength(1);
    expect(emitted).toEqual([]);
  });
  it('creates a single location and returns it', async () => {
    const res = await request(app)
      .post('/api/locations')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send(loc());
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].name).toBe('TEST');
  });

  it('preserves street yaw and parent links when a rotated building is saved and edited', async () => {
    const auth = 'Bearer ' + ADMIN_TOKEN;
    const yaw = -Math.atan(.22);
    const root = await request(app).post('/api/locations').set('Authorization', auth)
      .send([loc({ name: 'URBAN', rotation: yaw })]).expect(200);
    const parent = root.body.data[0];
    const child = loc({ name: 'Wing', x: 5, z: 1.88, rotation: yaw + .3, parent_id: parent.id });
    await request(app).post('/api/locations').set('Authorization', auth).send([child]).expect(200);
    await request(app).put('/api/locations/' + parent.id).set('Authorization', auth)
      .send({ ...parent, rotation: yaw, name: 'Street corner' }).expect(200);
    const saved = await request(app).get('/api/locations').expect(200);
    expect(saved.body.find(b => b.id === parent.id)).toMatchObject({ name: 'Street corner', rotation: yaw });
    expect(saved.body.find(b => b.name === 'Wing')).toMatchObject(child);
  });

  it('round-trips an inverted civic crown and clears it with its parent during regeneration', async () => {
    const auth = 'Bearer ' + ADMIN_TOKEN;
    const saved = await request(app).post('/api/locations').set('Authorization', auth)
      .send([loc({ name: 'LANDMARK' })]).expect(200);
    const parent_id = saved.body.data[0].id;
    const lower = loc({ name: 'LANDMARK', parent_id, shape: 'pyramid', y: 12, height: 2,
      width: 5, depth: 5, polyCount: 5, rotation_x: Math.PI, rotation: Math.PI });
    await request(app).post('/api/locations').set('Authorization', auth)
      .send([lower, { ...lower, y: 14, rotation_x: 0, rotation: 0 }]).expect(200);
    const read = await request(app).get('/api/locations').expect(200);
    expect(read.body.find(p => p.parent_id === parent_id && p.y === 12)).toMatchObject(lower);
    await request(app).post('/api/locations/purge-region').set('Authorization', auth)
      .send({ bounds: { min: { x: -5, z: -5 }, max: { x: 5, z: 5 } } }).expect(200);
    const after = await request(app).get('/api/locations').expect(200);
    expect(after.body.some(p => p.id === parent_id || p.parent_id === parent_id)).toBe(false);
  });

  it('creates multiple locations from an array', async () => {
    const res = await request(app)
      .post('/api/locations')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send([loc({ name: 'A' }), loc({ name: 'B' })]);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
  });

  it('returns 500 when coordinates are missing', async () => {
    const res = await request(app)
      .post('/api/locations')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ name: 'MISSING_COORDS' });
    expect(res.status).toBe(500);
  });

  it('unauthenticated users can create rhombuses', async () => {
    const res = await request(app)
      .post('/api/locations')
      .send(loc({ shape: 'rhombus', owner: 'player1' }));
    expect(res.status).toBe(200);
    expect(res.body.data[0].shape).toBe('rhombus');
  });

  it('unauthenticated users cannot create non-rhombus locations', async () => {
    const res = await request(app)
      .post('/api/locations')
      .send(loc({ shape: 'box' }));
    expect(res.status).toBe(401);
  });

  it('defaults width/height/depth to 1 when omitted', async () => {
    await request(app)
      .post('/api/locations')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send(loc());
    const row = await get(db, 'SELECT * FROM locations LIMIT 1');
    expect(row.width).toBe(1);
    expect(row.height).toBe(1);
    expect(row.depth).toBe(1);
  });

  it('persists optional fields correctly', async () => {
    await request(app)
      .post('/api/locations')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send(loc({ description: 'A corp tower', color: '#ff0000', isFavorite: true, isDanger: true }));
    const row = await get(db, 'SELECT * FROM locations LIMIT 1');
    expect(row.description).toBe('A corp tower');
    expect(row.color).toBe('#ff0000');
    expect(row.isFavorite).toBe(1);
    expect(row.isDanger).toBe(1);
  });
});

// ─── PUT /api/locations/:id ───────────────────────────────────────────────────

describe('PUT /api/locations/:id', () => {
  it('returns 400 when required fields are missing', async () => {
    const r = await run(db, `INSERT INTO locations (name, x, y, z) VALUES ('OLD', 0, 0, 0)`);
    const res = await request(app)
      .put(`/api/locations/${r.lastID}`)
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ description: 'no name or coords' });
    expect(res.status).toBe(400);
  });

  it('returns 404 for unknown id', async () => {
    const res = await request(app)
      .put('/api/locations/9999')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send(loc({ name: 'X' }));
    expect(res.status).toBe(404);
  });

  it('updates an existing location', async () => {
    const r = await run(db, `INSERT INTO locations (name, x, y, z) VALUES ('OLD', 0, 0, 0)`);
    await request(app)
      .put(`/api/locations/${r.lastID}`)
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send(loc({ name: 'NEW', x: 5, y: 0, z: 5 }));
    const row = await get(db, `SELECT name, x FROM locations WHERE id = ?`, [r.lastID]);
    expect(row.name).toBe('NEW');
    expect(row.x).toBe(5);
  });

  it('unauthenticated users can update rhombuses', async () => {
    const r = await run(db, `INSERT INTO locations (name, x, y, z, shape) VALUES ('GHOST', 0, 0, 0, 'rhombus')`);
    const res = await request(app)
      .put(`/api/locations/${r.lastID}`)
      .send(loc({ name: 'GHOST', shape: 'rhombus', x: 3, y: 0, z: 3 }));
    expect(res.status).toBe(200);
  });

  it('unauthenticated users cannot update non-rhombus locations', async () => {
    const r = await run(db, `INSERT INTO locations (name, x, y, z, shape) VALUES ('CORP', 0, 0, 0, 'box')`);
    const res = await request(app)
      .put(`/api/locations/${r.lastID}`)
      .send(loc({ name: 'CORP', shape: 'box' }));
    expect(res.status).toBe(401);
  });
});

// ─── DELETE /api/locations/:id ────────────────────────────────────────────────

describe('DELETE /api/locations/:id', () => {
  it('returns 401 without a token', async () => {
    const r = await run(db, `INSERT INTO locations (name, x, y, z) VALUES ('A', 0, 0, 0)`);
    const res = await request(app).delete(`/api/locations/${r.lastID}`);
    expect(res.status).toBe(401);
  });

  it('returns 404 for unknown id', async () => {
    const res = await request(app)
      .delete('/api/locations/9999')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(res.status).toBe(404);
  });

  it('an NPC token deleted keeps its link to its sheet, so UNDO brings it back with it (2026-12-07)', async () => {
    const token = (await run(db, `INSERT INTO locations (name, x, y, z, shape) VALUES ('GOBLIN', 0, 0, 0, 'enemy_rhombus')`)).lastID;
    await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, 7)', [token]);
    const res = await request(app).delete(`/api/locations/${token}`).set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(res.status).toBe(200);
    expect(await get(db, 'SELECT sheet_id FROM npc_sheet_links WHERE location_id = ?', [token])).toEqual({ sheet_id: 7 });
  });

  it('deletes a location by id', async () => {
    const r = await run(db, `INSERT INTO locations (name, x, y, z) VALUES ('GONE', 0, 0, 0)`);
    const res = await request(app)
      .delete(`/api/locations/${r.lastID}`)
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(res.status).toBe(200);
    const row = await get(db, `SELECT * FROM locations WHERE id = ?`, [r.lastID]);
    expect(row).toBeUndefined();
  });
});

// ─── POST /api/locations/batch-delete ────────────────────────────────────────

describe('POST /api/locations/batch-delete', () => {
  it('returns 400 for empty ids array', async () => {
    const res = await request(app)
      .post('/api/locations/batch-delete')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ ids: [] });
    expect(res.status).toBe(400);
  });

  it('deletes multiple locations by id', async () => {
    const r1 = await run(db, `INSERT INTO locations (name, x, y, z) VALUES ('A', 0, 0, 0)`);
    const r2 = await run(db, `INSERT INTO locations (name, x, y, z) VALUES ('B', 1, 0, 1)`);
    const res = await request(app)
      .post('/api/locations/batch-delete')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ ids: [r1.lastID, r2.lastID] });
    expect(res.status).toBe(200);
    const rows = await all(db, 'SELECT * FROM locations');
    expect(rows).toHaveLength(0);
  });
});

// ─── PUT /api/locations/:id/health ───────────────────────────────────────────

describe('PUT /api/locations/:id/health', () => {
  it('returns 404 for unknown id', async () => {
    const res = await request(app)
      .put('/api/locations/9999/health')
      .send({ hp_current: 10, hp_max: 20, hp_temp: 0 });
    expect(res.status).toBe(404);
  });

  it('sets hp values directly', async () => {
    const r = await run(db, `INSERT INTO locations (name, x, y, z, shape) VALUES ('FIGHTER', 0, 0, 0, 'rhombus')`);
    const res = await request(app)
      .put(`/api/locations/${r.lastID}/health`)
      .send({ hp_current: 15, hp_max: 20, hp_temp: 5 });
    expect(res.status).toBe(200);
    expect(res.body.hp_current).toBe(15);
    expect(res.body.hp_max).toBe(20);
    expect(res.body.hp_temp).toBe(5);
  });

  it('never below 0: TEMP, MAX and CURRENT sent as a minus are 0 (2026-12-17)', async () => {
    const r = await run(db, `INSERT INTO locations (name, x, y, z, shape, hp_current, hp_max, hp_temp) VALUES ('MINUS', 0, 0, 0, 'rhombus', 10, 20, 0)`);
    const set = (body) => request(app).put(`/api/locations/${r.lastID}/health`).send(body);
    expect((await set({ action: 'set_temp', amount: -5, hp_temp: -5 })).body.hp_temp).toBe(0);
    expect((await set({ hp_current: -4, hp_temp: -1 })).body).toMatchObject({ hp_current: 0, hp_temp: 0 });
    expect((await set({ action: 'set_max', hp_max: -8 })).body.hp_max).toBe(0);
    expect(await get(db, 'SELECT hp_current, hp_max, hp_temp FROM locations WHERE id = ?', [r.lastID])).toEqual({ hp_current: 0, hp_max: 0, hp_temp: 0 });
  });

  it('damage action reduces hp_current, absorbing temp hp first', async () => {
    const r = await run(db, `INSERT INTO locations (name, x, y, z, shape, hp_current, hp_max, hp_temp) VALUES ('TANK', 0, 0, 0, 'rhombus', 20, 20, 5)`);
    await request(app)
      .put(`/api/locations/${r.lastID}/health`)
      .send({ action: 'damage', amount: 8 });
    const row = await get(db, `SELECT hp_current, hp_temp FROM locations WHERE id = ?`, [r.lastID]);
    expect(row.hp_temp).toBe(0);
    expect(row.hp_current).toBe(17); // 5 temp absorbs first, 3 bleeds to current
  });

  it('emits sheetUpdated for the owner when rhombus HP changes (sheet mirror)', async () => {
    const r = await run(db, `INSERT INTO locations (name, x, y, z, shape, owner, hp_current, hp_max, hp_temp) VALUES ('GHOST', 0, 0, 0, 'rhombus', 'GHOST', 20, 20, 0)`);
    await request(app)
      .put(`/api/locations/${r.lastID}/health`)
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ action: 'damage', amount: 5 });
    expect(emitted.some(e => e.event === 'sheetUpdated' && e.payload.username === 'GHOST')).toBe(true);
  });

  it('heal action increases hp_current capped at hp_max', async () => {
    const r = await run(db, `INSERT INTO locations (name, x, y, z, shape, hp_current, hp_max, hp_temp) VALUES ('MEDIC', 0, 0, 0, 'rhombus', 10, 20, 0)`);
    await request(app)
      .put(`/api/locations/${r.lastID}/health`)
      .send({ action: 'heal', amount: 100 });
    const row = await get(db, `SELECT hp_current FROM locations WHERE id = ?`, [r.lastID]);
    expect(row.hp_current).toBe(20);
  });

  it('hp_current cannot exceed hp_max', async () => {
    const r = await run(db, `INSERT INTO locations (name, x, y, z, shape, hp_current, hp_max, hp_temp) VALUES ('OVER', 0, 0, 0, 'rhombus', 20, 20, 0)`);
    await request(app)
      .put(`/api/locations/${r.lastID}/health`)
      .send({ hp_current: 999, hp_max: 20 });
    const row = await get(db, `SELECT hp_current FROM locations WHERE id = ?`, [r.lastID]);
    expect(row.hp_current).toBe(20);
  });
});
