import { describe, it, expect, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { makeTestDb, all, run } from './helpers/testDb.js';
import overpassesRouteFactory from '../routes/overpasses.js';

const ADMIN_TOKEN = jwt.sign(
  { id: 1, username: 'testadmin', role: 'admin', isTemporary: false },
  'test-secret'
);

const makeApp = (db) => {
  const app = express();
  app.use(express.json());
  const io = { emit: () => {} };
  app.use('/api/overpasses', overpassesRouteFactory(db, io, { emitUpdate: () => {}, recordAction: () => {} }));
  return app;
};

const samplePoints = [{ x: 0, z: 0 }, { x: 100, z: 0 }];
const validBody = { points: samplePoints, height: 10, width: 6, ramp_length: 20, pillar_spacing: 12 };

let db;
let app;

beforeEach(async () => {
  db = await makeTestDb();
  app = makeApp(db);
});

// ─── GET /api/overpasses ─────────────────────────────────────────────────────

describe('GET /api/overpasses', () => {
  it('returns an empty array when no overpasses exist', async () => {
    const res = await request(app).get('/api/overpasses');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('returns all saved overpasses', async () => {
    await run(db, `INSERT INTO overpasses (points, height, width, ramp_length, pillar_spacing) VALUES (?, ?, ?, ?, ?)`,
      [JSON.stringify(samplePoints), 10, 6, 20, 12]);
    await run(db, `INSERT INTO overpasses (points, height, width, ramp_length, pillar_spacing) VALUES (?, ?, ?, ?, ?)`,
      [JSON.stringify([{ x: 50, z: 0 }, { x: 150, z: 50 }]), 8, 4, 15, 10]);

    const res = await request(app).get('/api/overpasses');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
  });
});

// ─── POST /api/overpasses ─────────────────────────────────────────────────────

describe('POST /api/overpasses', () => {
  it('gives back the look of a City Gen 2.0 bridge as it was sent', async () => {
    const points = [{ x: 0, z: 0, eased: true, look: { style: 'needle', sky: 80.5, banks: [3, 6], walk: true } }, { x: 100, z: 0 }];
    await request(app).post('/api/overpasses').set('Authorization', `Bearer ${ADMIN_TOKEN}`).send({ ...validBody, points });
    const [saved] = (await request(app).get('/api/overpasses')).body;
    expect(JSON.parse(saved.points)).toEqual(points);
  });

  it('saves a row with correct points, height, width, ramp_length, pillar_spacing', async () => {
    const res = await request(app)
      .post('/api/overpasses')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send(validBody);

    expect(res.status).toBe(200);
    expect(res.body.id).toBeGreaterThan(0);

    const rows = await all(db, 'SELECT * FROM overpasses');
    expect(rows).toHaveLength(1);
    expect(JSON.parse(rows[0].points)).toEqual(samplePoints);
    expect(rows[0].height).toBe(10);
    expect(rows[0].width).toBe(6);
    expect(rows[0].ramp_length).toBe(20);
    expect(rows[0].pillar_spacing).toBe(12);
  });

  it('accepts points as a pre-serialised JSON string', async () => {
    const res = await request(app)
      .post('/api/overpasses')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ ...validBody, points: JSON.stringify(samplePoints) });

    expect(res.status).toBe(200);
    const rows = await all(db, 'SELECT * FROM overpasses');
    expect(JSON.parse(rows[0].points)).toEqual(samplePoints);
  });

  it('defaults pillar_spacing to 12 when not provided', async () => {
    const { pillar_spacing: _omit, ...bodyWithout } = validBody;
    await request(app)
      .post('/api/overpasses')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send(bodyWithout);

    const rows = await all(db, 'SELECT * FROM overpasses');
    expect(rows[0].pillar_spacing).toBe(12);
  });

  it('returns 400 when required fields are missing', async () => {
    const res = await request(app)
      .post('/api/overpasses')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ points: samplePoints, height: 10 }); // missing width + ramp_length

    expect(res.status).toBe(400);
  });

  it('stores all of a city\'s at once, told to everyone once and taken back as one', async () => {
    const told = [], kept = [], busy = express();
    busy.use(express.json());
    busy.use('/', overpassesRouteFactory(db, { emit: () => {} }, { emitUpdate: () => told.push(1), recordAction: (...entry) => kept.push(entry) }));
    const send = (body) => request(busy).post('/').set('Authorization', `Bearer ${ADMIN_TOKEN}`).set('X-Change', 'city-1').send(body);
    const res = await send([validBody, { ...validBody, points: JSON.stringify(samplePoints), height: 5, ramp_length_start: 0, ramp_length_end: 7, pillar_spacing: undefined }]);
    expect(res.status).toBe(200);
    const rows = await all(db, 'SELECT * FROM overpasses ORDER BY id');
    expect(rows.map((r) => [r.height, r.ramp_length_start, r.ramp_length_end, r.pillar_spacing, JSON.parse(r.points)])).toEqual([[10, null, null, 12, samplePoints], [5, 0, 7, 12, samplePoints]]);
    expect(res.body.ids).toEqual(rows.map((r) => r.id));
    expect([told.length, kept]).toEqual([1, [['overpass_create', { ids: res.body.ids }, 'city-1']]]);
    // All of them, or none.
    for (const bad of [[], [validBody, { points: samplePoints, height: 10 }], [validBody, null]]) expect((await send(bad)).status).toBe(400);
    expect(await all(db, 'SELECT * FROM overpasses')).toHaveLength(2);
    // One alone is answered as it always was.
    expect((await send(validBody)).body.id).toBe(rows[1].id + 1);
    expect(kept[1][1]).toEqual({ id: rows[1].id + 1 });
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).post('/api/overpasses').send(validBody);
    expect(res.status).toBe(401);
  });
});

// ─── PUT /api/overpasses/:id/path ─────────────────────────────────────────────

describe('PUT /api/overpasses/:id/path', () => {
  const longer = { points: [{ x: 0, z: 0, y: 8, highway: true }, { x: 100, z: 0, y: 8 }, { x: 300, z: 40, y: 0 }], ramp_length: 50, ramp_length_start: 0, ramp_length_end: 50 };
  const put = (id, body, token = ADMIN_TOKEN) => request(app).put(`/api/overpasses/${id}/path`).set('Authorization', `Bearer ${token}`).send(body);
  const made = async () => (await run(db, `INSERT INTO overpasses (points, height, width, ramp_length, pillar_spacing, name, npcs) VALUES (?, 8, 9, 20, 12, 'THE NINE', 'Rook')`, [JSON.stringify(samplePoints)])).lastID;

  it('changes where it runs and nothing else about it', async () => {
    const id = await made(), other = await made(), [before] = await all(db, 'SELECT * FROM overpasses WHERE id = ?', [id]);
    expect((await put(id, { ...longer, height: 30, width: 2, name: 'X' })).status).toBe(200);
    const [after] = await all(db, 'SELECT * FROM overpasses WHERE id = ?', [id]);
    expect(after).toEqual({ ...before, points: JSON.stringify(longer.points), ramp_length: 50, ramp_length_start: 0, ramp_length_end: 50 });
    expect((await all(db, 'SELECT points FROM overpasses WHERE id = ?', [other]))[0].points).toBe(JSON.stringify(samplePoints));
  });

  it('has no slope of its own at an end that names none', async () => {
    const id = await made();
    expect((await put(id, { points: samplePoints, ramp_length: 30 })).status).toBe(200);
    expect((await all(db, 'SELECT ramp_length, ramp_length_start, ramp_length_end FROM overpasses'))[0]).toEqual({ ramp_length: 30, ramp_length_start: null, ramp_length_end: null });
  });

  it.each([
    ['no points', { points: undefined }], ['one point', { points: [{ x: 0, z: 0 }] }], ['points as text', { points: '[]' }], ['a place that is none', { points: [{ x: 0, z: 0 }, { x: 'a', z: 0 }] }],
    ['a height that is no number', { points: [{ x: 0, z: 0, y: 'up' }, { x: 9, z: 0 }] }], ['nothing for a place', { points: [null, { x: 9, z: 0 }] }],
    ['no slope', { ramp_length: undefined }], ['a slope at its end that is no number', { ramp_length_end: 'long' }],
  ])('refuses %s, and leaves it as it was', async (_what, wrong) => {
    const id = await made(), before = await all(db, 'SELECT * FROM overpasses');
    expect((await put(id, { ...longer, ...wrong })).status).toBe(400);
    expect(await all(db, 'SELECT * FROM overpasses')).toEqual(before);
  });

  it('is 404 for one that is not there, and 401 for someone not signed in', async () => {
    const id = await made();
    expect((await put(9999, longer)).status).toBe(404);
    expect((await request(app).put(`/api/overpasses/${id}/path`).send(longer)).status).toBe(401);
  });
});

// ─── DELETE /api/overpasses/:id ───────────────────────────────────────────────

describe('DELETE /api/overpasses/:id', () => {
  it('removes the correct row and leaves others intact', async () => {
    await run(db, `INSERT INTO overpasses (points, height, width, ramp_length, pillar_spacing) VALUES (?, ?, ?, ?, ?)`,
      [JSON.stringify(samplePoints), 10, 6, 20, 12]);
    await run(db, `INSERT INTO overpasses (points, height, width, ramp_length, pillar_spacing) VALUES (?, ?, ?, ?, ?)`,
      [JSON.stringify(samplePoints), 8, 4, 15, 10]);

    const [first] = await all(db, 'SELECT id FROM overpasses ORDER BY id ASC LIMIT 1');
    const res = await request(app)
      .delete(`/api/overpasses/${first.id}`)
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    const remaining = await all(db, 'SELECT * FROM overpasses');
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).not.toBe(first.id);
  });

  it('returns 404 for a non-existent id', async () => {
    const res = await request(app)
      .delete('/api/overpasses/9999')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(404);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).delete('/api/overpasses/1');
    expect(res.status).toBe(401);
  });
});
