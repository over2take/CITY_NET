import { describe, it, expect, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { makeTestDb, get, all, run } from './helpers/testDb.js';
import locationsRouteFactory from '../routes/locations.js';

process.env.JWT_SECRET = 'test-secret';
const ADMIN_TOKEN = jwt.sign({ id: 1, username: 'testadmin', role: 'admin', isTemporary: false }, 'test-secret');

/** Which of the PREMADE STRUCTURES a building is, kept when it is placed and when it is renamed (2026-12-26): traffic goes by it. */

let db;
let app;
beforeEach(async () => {
  db = await makeTestDb();
  app = express();
  app.use(express.json());
  app.use('/api/locations', locationsRouteFactory(db, { emit: () => {} }, { emitUpdate: () => {}, recordAction: () => {} }));
});

const send = (method, url, body) => request(app)[method](url).set('Authorization', `Bearer ${ADMIN_TOKEN}`).send(body);
const box = (over = {}) => ({ name: '', x: 1, y: 0, z: 1, shape: 'box', ...over });
const place = async (over) => (await send('post', '/api/locations', box(over))).body.data[0].id;
const typeOf = async (id) => (await get(db, 'SELECT structure_type FROM locations WHERE id = ?', [id])).structure_type;

describe('placed', () => {
  it('keeps the type it was picked from, whatever it is called', async () => {
    expect(await typeOf(await place({ name: 'NOODLE BAR', structure_type: 'MARKETS' }))).toBe('MARKETS');
    expect(await typeOf(await place({ structure_type: 'CUSTOM' }))).toBe('CUSTOM');
  });

  it('a generated batch takes it from each building\'s name, and its parts have none', async () => {
    await send('post', '/api/locations', [box({ name: 'CORPO' }), box({ name: ' SLUMS ' }), box({ name: 'PARK' }), box({ name: 'HOLOTREE_CANOPY' }), box({ name: 'CORPO', parent_id: 1 })]);
    expect((await all(db, 'SELECT structure_type FROM locations ORDER BY id')).map((r) => r.structure_type)).toEqual(['CORPO', 'SLUMS', 'PARK', null, null]);
  });

  it('is nothing for a building of the GM\'s own, a type nobody knows, or a token', async () => {
    expect(await typeOf(await place({ name: 'The Hub' }))).toBeNull();
    expect(await typeOf(await place({ name: 'The Hub', structure_type: 'CASTLE' }))).toBeNull();
    expect(await typeOf(await place({ name: 'URBAN', shape: 'enemy_rhombus' }))).toBeNull();
  });

  it('a pasted copy is the same type as the one copied', async () => {
    const { id: _id, ...row } = await get(db, 'SELECT * FROM locations WHERE id = ?', [await place({ name: 'Copy me', structure_type: 'LANDMARK' })]);
    expect(await typeOf(await place(row))).toBe('LANDMARK');
  });
});

describe('renamed', () => {
  it('keeps its type', async () => {
    const id = await place({ name: 'CORPO' });
    expect((await send('put', `/api/locations/${id}`, box({ name: 'Arasaka Rest' }))).status).toBe(200);
    expect(await typeOf(id)).toBe('CORPO');
    await send('put', `/api/locations/${id}`, box({ name: 'URBAN' }));
    expect(await typeOf(id)).toBe('CORPO');
  });

  it('one from before it had a type takes it from the name it had', async () => {
    const { lastID } = await run(db, `INSERT INTO locations (name, x, y, z, shape) VALUES ('INDUSTRIAL', 0, 0, 0, 'box')`);
    await send('put', `/api/locations/${lastID}`, box({ name: 'Old Mill' }));
    expect(await typeOf(lastID)).toBe('INDUSTRIAL');
  });

  it('a building of the GM\'s own still has none', async () => {
    const id = await place({ name: 'The Hub' });
    await send('put', `/api/locations/${id}`, box({ name: 'The Pit' }));
    expect(await typeOf(id)).toBeNull();
  });
});
