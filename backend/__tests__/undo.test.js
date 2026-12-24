import { describe, it, expect, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { makeTestDb, get, all, run } from './helpers/testDb.js';
import adminRouteFactory from '../routes/admin.js';
import roadsRouteFactory from '../routes/roads.js';
import locationsRouteFactory from '../routes/locations.js';

process.env.JWT_SECRET = 'test-secret';

const ADMIN_TOKEN = jwt.sign(
  { id: 1, username: 'testadmin', role: 'admin', isTemporary: false },
  'test-secret'
);

const makeApp = (db) => {
  const app = express();
  app.use(express.json());
  const io = { emit: () => {} };
  const emitUpdate = () => {};
  const recordAction = (type, payload, cb) => {
    db.run(
      'INSERT INTO action_history (type, payload) VALUES (?, ?)',
      [type, JSON.stringify(payload)],
      cb || (() => {})
    );
  };
  app.use('/api/admin', adminRouteFactory(db, io, { emitUpdate, recordAction }));
  app.use('/api/roads', roadsRouteFactory(db, io, { emitUpdate, recordAction }));
  app.use('/api/locations', locationsRouteFactory(db, io, { emitUpdate, recordAction }));
  return app;
};

const seedHistory = (db, type, payload) =>
  run(db, 'INSERT INTO action_history (type, payload) VALUES (?, ?)', [type, JSON.stringify(payload)]);

let db;
let app;

beforeEach(async () => {
  db = await makeTestDb();
  app = makeApp(db);
});

// ─── POST /api/admin/undo ────────────────────────────────────────────────────

describe('POST /api/admin/undo — auth', () => {
  it('returns 401 without a token', async () => {
    const res = await request(app).post('/api/admin/undo');
    expect(res.status).toBe(401);
  });

  it('returns 400 when history is empty', async () => {
    const res = await request(app)
      .post('/api/admin/undo')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/no history/i);
  });
});

describe('POST /api/admin/undo — location_create', () => {
  it('deletes the created locations and removes the history entry', async () => {
    const r1 = await run(db, `INSERT INTO locations (name, x, y, z) VALUES ('A', 0, 0, 0)`);
    const r2 = await run(db, `INSERT INTO locations (name, x, y, z) VALUES ('B', 1, 0, 1)`);
    await seedHistory(db, 'location_create', { ids: [r1.lastID, r2.lastID] });

    const res = await request(app)
      .post('/api/admin/undo')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body.type).toBe('location_create');

    const remaining = await all(db, 'SELECT * FROM locations');
    expect(remaining).toHaveLength(0);

    const history = await all(db, 'SELECT * FROM action_history');
    expect(history).toHaveLength(0);
  });
});

describe('POST /api/admin/undo — location_delete', () => {
  it('restores the deleted locations', async () => {
    const loc = { id: 99, name: 'Restored', description: null, npcs: null, x: 5, y: 0, z: 5, width: 1, height: 1, depth: 1, shape: 'box', color: '#fff', district_name: null, district_color: null, parent_id: null, isFavorite: 0, isDanger: 0, owner: null, rotation: 0, rotation_x: 0, rotation_z: 0, classification: null, polyCount: 5, map_scale_multiplier: 5 };
    await seedHistory(db, 'location_delete', { data: [loc] });

    const res = await request(app)
      .post('/api/admin/undo')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    const row = await get(db, 'SELECT * FROM locations WHERE id = 99');
    expect(row).toBeTruthy();
    expect(row.name).toBe('Restored');
  });
});

describe('POST /api/admin/undo — location_update', () => {
  it('rolls back a field change to its previous value', async () => {
    const r = await run(db, `INSERT INTO locations (name, x, y, z, color) VALUES ('Old', 0, 0, 0, '#000')`);
    const id = r.lastID;
    await run(db, `UPDATE locations SET name='New', color='#fff' WHERE id=?`, [id]);
    await seedHistory(db, 'location_update', {
      id,
      old_data: { name: 'Old', description: null, npcs: null, x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, shape: 'box', color: '#000', district_name: null, district_color: null, parent_id: null, isFavorite: 0, isDanger: 0, owner: null, rotation: 0, rotation_x: 0, rotation_z: 0, classification: null, polyCount: 5, map_scale_multiplier: 5 },
    });

    const res = await request(app)
      .post('/api/admin/undo')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    const row = await get(db, 'SELECT name, color FROM locations WHERE id=?', [id]);
    expect(row.name).toBe('Old');
    expect(row.color).toBe('#000');
  });
});

describe('POST /api/admin/undo — road_create', () => {
  it('deletes the created road segments', async () => {
    const r1 = await run(db, `INSERT INTO roads (x1, z1, x2, z2, width) VALUES (0,0,10,0,4)`);
    const r2 = await run(db, `INSERT INTO roads (x1, z1, x2, z2, width) VALUES (10,0,20,0,4)`);
    await seedHistory(db, 'road_create', { ids: [r1.lastID, r2.lastID] });

    const res = await request(app)
      .post('/api/admin/undo')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body.type).toBe('road_create');
    const roads = await all(db, 'SELECT * FROM roads');
    expect(roads).toHaveLength(0);
  });
});

describe('POST /api/admin/undo — road_delete_all', () => {
  it('restores all previously purged roads', async () => {
    const roads = [
      { id: 10, x1: 0, z1: 0, x2: 5, z2: 0, width: 4 },
      { id: 11, x1: 5, z1: 0, x2: 10, z2: 0, width: 4 },
    ];
    await seedHistory(db, 'road_delete_all', { data: roads });

    const res = await request(app)
      .post('/api/admin/undo')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    const restored = await all(db, 'SELECT * FROM roads ORDER BY id');
    expect(restored).toHaveLength(2);
    expect(restored[0].id).toBe(10);
    expect(restored[1].id).toBe(11);
    // Recorded before roads had a mark: they come back without one.
    expect(restored.map(r => r.joined)).toEqual([0, 0]);
  });
});

describe('POST /api/admin/undo — what was removed comes back whole', () => {
  const send = (method, url, body) => request(app)[method](url).set('Authorization', `Bearer ${ADMIN_TOKEN}`).send(body);
  const recorded = () => expect.poll(async () => (await all(db, 'SELECT * FROM action_history')).length);
  const roads = () => all(db, 'SELECT * FROM roads ORDER BY id');

  beforeEach(async () => {
    await run(db, `INSERT INTO roads (x1, z1, x2, z2, width, joined) VALUES (0, 0, 10, 0, 9, 1), (10, 0, 20, 0, 4, 0)`);
  });

  it('restores every road and its mark after DELETE ALL ROADS', async () => {
    const before = await roads();
    await send('delete', '/api/roads');
    expect(await roads()).toEqual([]);
    await recorded().toBe(1);
    expect((await send('post', '/api/admin/undo')).status).toBe(200);
    expect(await roads()).toEqual(before);
  });

  it('restores one erased road, and the step before it can still be undone', async () => {
    const before = await roads();
    await seedHistory(db, 'road_create', { ids: before.map(r => r.id) });
    await send('delete', `/api/roads/${before[0].id}`);
    await recorded().toBe(2);
    const res = await send('post', '/api/admin/undo');
    expect([res.status, res.body.type]).toEqual([200, 'road_delete_segment']);
    expect(await roads()).toEqual(before);
    expect((await send('post', '/api/admin/undo')).status).toBe(200);
    expect(await roads()).toEqual([]);
  });

  it('restores all a cleared area held', async () => {
    await run(db, `INSERT INTO locations (name, x, y, z, shape, building_type) VALUES ('CORPO', 5, 0, 5, 'box', 'bank')`);
    await run(db, `INSERT INTO overpasses (points, height, width, ramp_length, ramp_length_start) VALUES ('[{"x":0,"z":0,"eased":true,"look":{"style":"needle","sky":80.5,"banks":[3,6],"walk":true}},{"x":9,"z":0}]', 8, 4, 20, 7)`);
    await run(db, `INSERT INTO water_bodies (points_json, generated) VALUES ('[{"x":0,"z":0},{"x":9,"z":0},{"x":9,"z":9}]', 1)`);
    const world = async () => Object.fromEntries(await Promise.all(['locations', 'roads', 'overpasses', 'water_bodies']
      .map(async t => [t, await all(db, `SELECT * FROM ${t} ORDER BY id`)])));
    const before = await world();
    const purge = await send('post', '/api/locations/purge-region', { bounds: { min: { x: -50, z: -50 }, max: { x: 50, z: 50 } } });
    expect(purge.body).toMatchObject({ locations: 1, roads: 2, overpasses: 1, water: 1 });
    expect(Object.values(await world()).flat()).toEqual([]);

    await recorded().toBe(1);
    const res = await send('post', '/api/admin/undo');
    expect([res.status, res.body.type]).toEqual([200, 'region_purge']);
    expect(await world()).toEqual(before);
    expect(await all(db, 'SELECT * FROM action_history')).toEqual([]);
  });
});

describe('POST /api/admin/undo — water_create', () => {
  it('deletes the created water body', async () => {
    const r = await run(db, `INSERT INTO water_bodies (points_json) VALUES ('[{"x":0,"z":0}]')`);
    await seedHistory(db, 'water_create', { ids: [r.lastID] });

    const res = await request(app)
      .post('/api/admin/undo')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body.type).toBe('water_create');
    const bodies = await all(db, 'SELECT * FROM water_bodies');
    expect(bodies).toHaveLength(0);
  });
});

describe('POST /api/admin/undo — overpass_create', () => {
  it('deletes the created overpass', async () => {
    const r = await run(db, `INSERT INTO overpasses (points, height, width, ramp_length, pillar_spacing) VALUES ('[{"x":0,"z":0},{"x":50,"z":0}]', 8, 6, 20, 12)`);
    await seedHistory(db, 'overpass_create', { id: r.lastID });

    const res = await request(app)
      .post('/api/admin/undo')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body.type).toBe('overpass_create');
    const overpasses = await all(db, 'SELECT * FROM overpasses');
    expect(overpasses).toHaveLength(0);
  });
});

describe('POST /api/admin/undo — overpass_delete', () => {
  it('restores the deleted overpass with all columns', async () => {
    const overpassData = {
      id: 42,
      points: '[{"x":0,"z":0},{"x":50,"z":0}]',
      height: 8,
      width: 6,
      ramp_length: 20,
      ramp_length_start: 10,
      ramp_length_end: 15,
      pillar_spacing: 12,
    };
    await seedHistory(db, 'overpass_delete', { id: overpassData.id, data: overpassData });

    const res = await request(app)
      .post('/api/admin/undo')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body.type).toBe('overpass_delete');
    const overpasses = await all(db, 'SELECT * FROM overpasses');
    expect(overpasses).toHaveLength(1);
    expect(overpasses[0].id).toBe(42);
    expect(overpasses[0].height).toBe(8);
    expect(overpasses[0].ramp_length_start).toBe(10);
    expect(overpasses[0].ramp_length_end).toBe(15);
  });
});

describe('POST /api/admin/undo — unknown type', () => {
  it('returns 400 for an unrecognised action type', async () => {
    await seedHistory(db, 'alien_create', { ids: [1] });

    const res = await request(app)
      .post('/api/admin/undo')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/unknown action/i);
  });
});

describe('POST /api/admin/undo — only most-recent entry is undone', () => {
  it('undoes only the latest action and leaves the earlier one intact', async () => {
    const r1 = await run(db, `INSERT INTO roads (x1, z1, x2, z2, width) VALUES (0,0,10,0,4)`);
    const r2 = await run(db, `INSERT INTO roads (x1, z1, x2, z2, width) VALUES (10,0,20,0,4)`);
    // Give the first entry an older timestamp so ORDER BY timestamp DESC reliably picks the second
    await run(db, `INSERT INTO action_history (type, payload, timestamp) VALUES (?, ?, datetime('now', '-10 seconds'))`,
      ['road_create', JSON.stringify({ ids: [r1.lastID] })]);
    await seedHistory(db, 'road_create', { ids: [r2.lastID] });

    await request(app)
      .post('/api/admin/undo')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    const roads = await all(db, 'SELECT * FROM roads');
    expect(roads).toHaveLength(1);
    expect(roads[0].id).toBe(r1.lastID);

    const history = await all(db, 'SELECT * FROM action_history');
    expect(history).toHaveLength(1);
  });
});
