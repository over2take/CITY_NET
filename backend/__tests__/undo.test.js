import { describe, it, expect, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { makeTestDb, get, all, run } from './helpers/testDb.js';
import adminRouteFactory from '../routes/admin.js';
import roadsRouteFactory from '../routes/roads.js';
import locationsRouteFactory from '../routes/locations.js';
import overpassesRouteFactory from '../routes/overpasses.js';
import { makeRecordAction, CHANGE_HEADER, MAX_PAYLOAD_BYTES } from '../history.js';

process.env.JWT_SECRET = 'test-secret';

const ADMIN_TOKEN = jwt.sign(
  { id: 1, username: 'testadmin', role: 'admin', isTemporary: false },
  'test-secret'
);

const makeApp = (db) => {
  const app = express();
  app.use(express.json());
  const io = { emit: () => {} };
  const emitUpdate = () => { told += 1; };
  const recordAction = makeRecordAction(db);
  app.use('/api/admin', adminRouteFactory(db, io, { emitUpdate, recordAction }));
  app.use('/api/roads', roadsRouteFactory(db, io, { emitUpdate, recordAction }));
  app.use('/api/locations', locationsRouteFactory(db, io, { emitUpdate, recordAction }));
  app.use('/api/overpasses', overpassesRouteFactory(db, io, { emitUpdate, recordAction }));
  return app;
};

const seedHistory = (db, type, payload) =>
  run(db, 'INSERT INTO action_history (type, payload) VALUES (?, ?)', [type, JSON.stringify(payload)]);

let db;
let app;
/** How many times the open maps were told of a change. */
let told;

beforeEach(async () => {
  told = 0;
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

describe('POST /api/admin/undo — overpass_create, all of a city\'s at once', () => {
  it('deletes those, and no other', async () => {
    const add = () => run(db, `INSERT INTO overpasses (points, height, width, ramp_length, pillar_spacing) VALUES ('[{"x":0,"z":0},{"x":50,"z":0}]', 8, 6, 20, 12)`);
    const [one, two, other] = [await add(), await add(), await add()];
    await seedHistory(db, 'overpass_create', { ids: [one.lastID, two.lastID] });
    const res = await request(app).post('/api/admin/undo').set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(res.status).toBe(200);
    expect((await all(db, 'SELECT id FROM overpasses')).map((r) => r.id)).toEqual([other.lastID]);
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

const send = (method, url, body, change) => {
  const req = request(app)[method](url).set('Authorization', `Bearer ${ADMIN_TOKEN}`);
  return (change ? req.set(CHANGE_HEADER, change) : req).send(body);
};
const undo = () => send('post', '/api/admin/undo');
const steps = () => all(db, 'SELECT * FROM action_history ORDER BY id');
const recorded = (n) => expect.poll(async () => (await steps()).length).toBe(n);
const world = async () => Object.fromEntries(await Promise.all(['locations', 'roads', 'overpasses', 'water_bodies']
  .map(async t => [t, await all(db, `SELECT * FROM ${t} ORDER BY id`)])));

describe('POST /api/admin/undo — a step that can\'t be read', () => {
  it.each([
    ['a kind there is no more, such as a custom die', 'custom_die_create', '{"id":1}'],
    ['a name every object has', 'constructor', '{"id":1}'],
    // As a token taken off a battle map was recorded: it stopped the server.
    ['a change without what it was before', 'location_update', '{"data":[{"id":5,"battle_map_id":-1,"floor_index":-1}]}'],
    ['a batch of them', 'location_update_batch', '{"data":[{"id":5}]}'],
    ['a new thing without its number', 'location_create', '{}'],
    ['a deleted one without its copy', 'road_delete_segment', '{"id":3}'],
    ['a cleared area that is no list', 'region_purge', '{"locations":7}'],
    ['nothing in it', 'sign_create', 'null'],
    ['text cut short', 'location_create', '{"ids":[1'],
    ['a packed copy that is broken', 'region_purge', '{"gz":"AAAA"}'],
  ])('%s: said once, and the change before it is within reach', async (_what, type, payload) => {
    const { lastID } = await run(db, 'INSERT INTO roads (x1, z1, x2, z2, width) VALUES (0, 0, 10, 0, 4)');
    await seedHistory(db, 'road_create', { ids: [lastID] });
    await run(db, 'INSERT INTO action_history (type, payload) VALUES (?, ?)', [type, payload]);
    const res = await undo();
    expect([res.status, res.body.error]).toEqual([409, "The last change can't be undone"]);
    expect(told).toBe(0);
    expect(await all(db, 'SELECT * FROM roads')).toHaveLength(1);
    expect((await undo()).body.type).toBe('road_create');
    expect(await all(db, 'SELECT * FROM roads')).toEqual([]);
  });
});

describe('POST /api/admin/undo — a whole city', () => {
  const area = { bounds: { min: { x: -50, z: -50 }, max: { x: 50, z: 50 } } };
  /** Saved as the generator saves one: water, roads, each bridge, then buildings and their parts. */
  const city = async (change, at = 0) => {
    await send('post', '/api/admin/water', { points: [{ x: at, z: 0 }, { x: at + 5, z: 0 }, { x: at + 5, z: 5 }], generated: true }, change);
    await send('post', '/api/roads', [{ x1: at, z1: 0, x2: at + 9, z2: 0 }, { x1: at, z1: 9, x2: at + 9, z2: 9 }], change);
    for (const z of [1, 2, 3]) await send('post', '/api/overpasses', { points: [{ x: at, z }, { x: at + 9, z }], height: 8, width: 4, ramp_length: 20 }, change);
    const { body } = await send('post', '/api/locations', [{ name: 'CORPO', x: at, y: 0, z: 1 }, { name: 'CORPO', x: at, y: 0, z: 9 }], change);
    await send('post', '/api/locations', [{ name: '', x: at, y: 9, z: 1, parent_id: body.data[0].id }], change);
  };

  it('goes in one press, however many saves it took, and the open maps are told once', async () => {
    await send('post', '/api/roads', [{ x1: 200, z1: 0, x2: 209, z2: 0 }]);
    const before = await world();
    await city('mfw1-abc');
    await recorded(8);
    told = 0;
    const res = await undo();
    expect([res.status, res.body.type]).toEqual([200, 'location_create']);
    expect(await world()).toEqual(before);
    expect(told).toBe(1);
    // The road made before it is a change of its own.
    expect((await steps()).map(s => s.type)).toEqual(['road_create']);
  });

  it('made again, one press brings back the one there was, down to its numbers', async () => {
    await city('first');
    const before = await world();
    expect((await send('post', '/api/locations/purge-region', area, 'second')).status).toBe(200);
    await city('second', 10);
    expect(await world()).not.toEqual(before);
    await recorded(15);
    expect((await undo()).status).toBe(200);
    expect(await world()).toEqual(before);
    await undo();
    expect(Object.values(await world()).flat()).toEqual([]);
  });

  it('a change made since goes first, and one that came between its saves stays', async () => {
    await send('post', '/api/roads', [{ x1: 0, z1: 0, x2: 9, z2: 0 }], 'city');
    await recorded(1);
    await send('post', '/api/roads', [{ x1: 300, z1: 0, x2: 309, z2: 0 }]);
    await recorded(2);
    await send('post', '/api/roads', [{ x1: 0, z1: 9, x2: 9, z2: 9 }], 'city');
    await recorded(3);
    await send('post', '/api/roads', [{ x1: 400, z1: 0, x2: 409, z2: 0 }]);
    await recorded(4);
    const left = async () => (await all(db, 'SELECT x1 FROM roads ORDER BY id')).map(r => r.x1);
    await undo();
    expect(await left()).toEqual([0, 300, 0]);
    await undo();
    expect(await left()).toEqual([300]);
  });

  it('DELETE ALL OVERPASSES comes back in one press too', async () => {
    await city('c');
    const before = await world();
    for (const { id } of before.overpasses) await send('delete', `/api/overpasses/${id}`, undefined, 'all');
    await recorded(10);
    await undo();
    expect((await world()).overpasses).toEqual(before.overpasses);
  });

  it('what stood there before, too large to keep: the new city still goes, and it says so', async () => {
    await city('big');
    await run(db, `UPDATE action_history SET payload = '{"tooLarge":true}', type = 'region_purge' WHERE id = (SELECT MIN(id) FROM action_history)`);
    told = 0;
    const res = await undo();
    expect([res.status, res.body]).toEqual([409, { error: 'Only part of the last change could be undone', type: 'location_create', tooLarge: true }]);
    expect([await all(db, 'SELECT * FROM locations'), await steps(), told]).toEqual([[], [], 1]);
  });

  it('stopped part way, the next press takes the rest', async () => {
    await city('c');
    await recorded(7);
    await run(db, `CREATE TRIGGER refuse BEFORE DELETE ON roads BEGIN SELECT RAISE(ABORT, 'refused'); END`);
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    told = 0;
    const res = await undo();
    expect([res.status, res.body.error]).toEqual([500, expect.stringContaining('refused')]);
    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
    expect([(await steps()).map(s => s.type), told]).toEqual([['water_create', 'road_create'], 1]);
    await run(db, 'DROP TRIGGER refuse');
    expect((await undo()).status).toBe(200);
    expect(Object.values(await world()).flat()).toEqual([]);
  });

  it('a second press while it is being taken back starts nothing', async () => {
    await send('post', '/api/roads', [{ x1: 200, z1: 0, x2: 209, z2: 0 }]);
    await city('c');
    await recorded(8);
    const both = await Promise.all([undo(), undo()]);
    expect(both.map(r => r.status).sort()).toEqual([200, 409]);
    expect(both.find(r => r.status === 409).body.error).toBe('Still undoing the last change');
    expect(await all(db, 'SELECT * FROM roads')).toHaveLength(1);
    expect((await undo()).status).toBe(200);
  });

  it('a name that is none is a change of its own', async () => {
    for (const name of ['x'.repeat(65), 'a b', '%27']) await send('post', '/api/roads', [{ x1: 0, z1: 0, x2: 9, z2: 0 }], name);
    await recorded(3);
    expect((await steps()).map(s => s.change_id)).toEqual([null, null, null]);
  });

  it('a cleared city past what one entry holds is kept packed, and comes back whole', async () => {
    await run(db, `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 5000)
                   INSERT INTO locations (name, x, y, z, width) SELECT 'CORPO', i % 40, i / 7.0, i % 30, i / 3.0 FROM n`);
    const before = await world();
    expect(JSON.stringify(before).length).toBeGreaterThan(MAX_PAYLOAD_BYTES);
    await send('post', '/api/locations/purge-region', area);
    await recorded(1);
    expect((await steps())[0].payload.length).toBeLessThan(MAX_PAYLOAD_BYTES);
    expect((await undo()).status).toBe(200);
    expect(await world()).toEqual(before);
  });
});

describe('POST /api/admin/undo — changes that did not come back', () => {
  it('a hidden building is shown again, and the change before it is still within reach', async () => {
    const { body } = await send('post', '/api/locations', { name: 'Bar', x: 0, y: 0, z: 0 });
    const id = body.data[0].id;
    const hidden = async () => (await get(db, 'SELECT is_hidden FROM locations WHERE id = ?', [id]))?.is_hidden;
    await send('patch', `/api/locations/${id}/toggle-hidden`);
    expect(await hidden()).toBe(1);
    await recorded(2);
    expect((await undo()).status).toBe(200);
    expect(await hidden()).toBeFalsy();
    await undo();
    expect(await hidden()).toBeUndefined();
  });

  it('everything EDIT_STRUCTURE changes goes back, and what it does not stays', async () => {
    const { lastID: id } = await run(db, `INSERT INTO locations (name, x, y, z, has_sidewalk, has_signage, melee_ac, hp_current) VALUES ('Bar', 0, 0, 0, 1, 1, 12, 9)`);
    const before = await get(db, 'SELECT * FROM locations WHERE id = ?', [id]);
    await send('put', `/api/locations/${id}`, { ...before, name: 'Club', has_sidewalk: 0, has_signage: 0, melee_ac: 15, battle_map_id: 3, floor_index: 1 });
    await recorded(1);
    await run(db, 'UPDATE locations SET hp_current = 4 WHERE id = ?', [id]);
    await undo();
    expect(await get(db, 'SELECT * FROM locations WHERE id = ?', [id])).toEqual({ ...before, hp_current: 4 });
  });

  it('a deleted sign comes back with its font and lines, and a changed one goes back', async () => {
    const sign = { id: 4, text: 'NOODLES', x: 1, y: 2, z: 3, rotation_y: 0.5, font_size: 2, font_family: 'Orbitron', use_tv_filter: 1, lines: '[1]', filter_intensity: 0.4 };
    await seedHistory(db, 'sign_delete', { id: 4, data: sign });
    await undo();
    expect(await get(db, 'SELECT * FROM signs WHERE id = 4')).toMatchObject(sign);
    await run(db, `UPDATE signs SET text = 'RAMEN', font_family = 'monospace' WHERE id = 4`);
    await seedHistory(db, 'sign_update', { id: 4, old_data: sign });
    await undo();
    expect(await get(db, 'SELECT * FROM signs WHERE id = 4')).toMatchObject(sign);
    await seedHistory(db, 'sign_create', { id: 4 });
    await undo();
    expect(await all(db, 'SELECT * FROM signs')).toEqual([]);
  });

  it('structures joined come apart, each to the parent it had', async () => {
    const ids = [];
    for (const name of ['A', 'B']) ids.push((await run(db, 'INSERT INTO locations (name, x, y, z, parent_id) VALUES (?, 0, 0, 0, 5)', [name])).lastID);
    await seedHistory(db, 'location_update_batch', { data: [{ id: ids[0], old_data: { parent_id: null } }, { id: ids[1], old_data: { parent_id: 77 } }] });
    expect((await undo()).status).toBe(200);
    expect((await all(db, 'SELECT parent_id FROM locations ORDER BY id')).map(r => r.parent_id)).toEqual([null, 77]);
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

describe('POST /api/admin/undo — two highways made one', () => {
  it('one UNDO makes them two again, each as it was', async () => {
    for (const x of [0, 200]) await send('post', '/api/overpasses', { points: [{ x, z: 0 }, { x: x + 100, z: 0 }], height: 8, width: 9, ramp_length: 50, ramp_length_start: x ? 20 : undefined });
    await recorded(2);
    const before = await world(), [first, second] = before.overpasses;
    expect((await send('put', `/api/overpasses/${first.id}/path`, { points: [{ x: 0, z: 0 }, { x: 300, z: 0 }], ramp_length: 40, ramp_length_end: 0 }, 'on')).status).toBe(200);
    await send('delete', `/api/overpasses/${second.id}`, undefined, 'on');
    await recorded(4);
    expect((await steps()).map(s => [s.type, s.change_id]).slice(2)).toEqual([['overpass_path', 'on'], ['overpass_delete', 'on']]);
    expect((await world()).overpasses).toHaveLength(1);
    expect((await undo()).status).toBe(200);
    expect(await world()).toEqual(before);
    expect(await steps()).toHaveLength(2);
  });
});

describe('POST /api/admin/undo — ramps that took buildings and a street with them', () => {
  it('one UNDO brings all of it back: what went, and what was made instead', async () => {
    const ramp = { points: [{ x: 0, z: 0, y: 0 }, { x: 9, z: 0, y: 8 }], height: 8, width: 4, ramp_length: 9 };
    await send('post', '/api/roads', [{ x1: 0, z1: 0, x2: 9, z2: 0, joined: 1 }]);
    await send('post', '/api/overpasses', ramp);
    const { body } = await send('post', '/api/locations', { name: 'Bar', x: 0, y: 0, z: 0 });
    await recorded(3);
    const before = await world();
    await send('delete', `/api/overpasses/${before.overpasses[0].id}`, undefined, 'c');
    await send('delete', `/api/roads/${before.roads[0].id}`, undefined, 'c');
    await send('post', '/api/locations/batch-delete', { ids: [body.data[0].id] }, 'c');
    await send('post', '/api/roads', [{ x1: 0, z1: 0, x2: 4, z2: 0 }], 'c');
    await send('post', '/api/overpasses', { ...ramp, height: 9 }, 'c');
    await recorded(8);
    expect((await steps()).slice(3).map(s => s.change_id)).toEqual(Array(5).fill('c'));
    expect((await undo()).status).toBe(200);
    expect(await world()).toEqual(before);
    expect(await steps()).toHaveLength(3);
  });
});
