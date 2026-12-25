/**
 * A bridge's name, story, photo and look, and the GM's notes on it.
 *
 * It holds what a building holds, with the same rules: anyone can read about it, the GM and players they gave editing
 * rights can change it, the photo and the notes are the GM's alone, and the notes never reach a player. And whatever
 * brings a bridge back (UNDO, a saved map) brings all of that back with it.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { makeTestDb, all, get, run } from './helpers/testDb.js';
import { until } from './helpers/until.js';
import adminRouteFactory from '../routes/admin.js';
import detailsRouteFactory from '../routes/buildingDetails.js';
import locationsRouteFactory from '../routes/locations.js';
import mapsRouteFactory from '../routes/maps.js';
import overpassesRouteFactory from '../routes/overpasses.js';

process.env.JWT_SECRET = 'test-secret';

const require_ = createRequire(import.meta.url);
const { elevatedUsers } = require_('../middleware/auth');
const { makeRecordAction } = require_('../history');
const { uploadsPath } = require_('../uploadsRoot');

const ADMIN = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');
/** A player the GM gave editing rights. */
const EDITOR = jwt.sign({ username: 'ghost', isTemporary: true }, 'test-secret');
const PLAYER = jwt.sign({ username: 'vex', role: 'player' }, 'test-secret');
const auth = (t) => (t ? { Authorization: `Bearer ${t}` } : {});

let db;
let app;
let updates;
let bridge;
const created = [];

const makeApp = () => {
  const on = express();
  on.use(express.json());
  const io = { emit: () => {} };
  const helpers = { emitUpdate: () => { updates++; }, recordAction: makeRecordAction(db) };
  on.use('/api/locations', locationsRouteFactory(db, io, helpers));
  on.use('/api/locations/:id', detailsRouteFactory(db, io, helpers));
  on.use('/api/overpasses', overpassesRouteFactory(db, io, helpers));
  on.use('/api/overpasses/:id', detailsRouteFactory(db, io, helpers, 'bridge'));
  on.use('/api/maps', mapsRouteFactory(db, io, helpers));
  on.use('/api', adminRouteFactory(db, io, helpers));
  return on;
};

const look = { style: 'needle', sky: 40, banks: [10, 50], walk: true };
const addBridge = async (x = 0) => (await run(db,
  'INSERT INTO overpasses (points, height, width, ramp_length, ramp_length_start, pillar_spacing) VALUES (?, 3, 7, 24, 20, 16)',
  [JSON.stringify([{ x, z: 0, eased: true, look }, { x: x + 60, z: 0 }])])).lastID;
const row = (id = bridge) => get(db, 'SELECT * FROM overpasses WHERE id = ?', [id]);
const change = (body, token = ADMIN, id = bridge) => request(app).put(`/api/overpasses/${id}`).set(auth(token)).send(body);
const notes = (id = bridge, token = ADMIN) => request(app).get(`/api/overpasses/${id}/gm-notes`).set(auth(token));
const writeNotes = (text, id = bridge, token = ADMIN) =>
  request(app).put(`/api/overpasses/${id}/gm-notes`).set(auth(token)).send({ notes: text });
const undo = () => request(app).post('/api/undo').set(auth(ADMIN));
/** An action is written after its answer goes out. */
const recorded = (type) => until(async () => !!(await get(db, 'SELECT id FROM action_history WHERE type = ?', [type])));

const story = {
  name: 'Mercy Crossing', description: 'Where the last tram stopped.', npcs: 'Old Pike, toll taker',
  style: 'cable', tower_height: 28.5, has_sidewalk: false, isFavorite: false, isDanger: true,
  stands: { sky: 40, banks: [10, 50.5], walk: true },
};
const kept = { ...story, has_sidewalk: 0, isFavorite: 0, isDanger: 1, stands: '{"sky":40,"banks":[10,50.5],"walk":true}' };

beforeEach(async () => {
  elevatedUsers.add('ghost');
  updates = 0;
  db = await makeTestDb();
  app = makeApp();
  bridge = await addBridge();
});

afterEach(() => {
  elevatedUsers.delete('ghost');
  for (const f of created.splice(0)) { try { fs.unlinkSync(f); } catch { /* already gone */ } }
});

describe('changing a bridge', () => {
  it.each([['the GM', ADMIN], ['a player given editing rights', EDITOR]])('is open to %s', async (_, token) => {
    const before = await row();
    const res = await change(story, token);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: bridge, ...kept });
    expect(await row()).toEqual({ ...before, ...kept });
    expect(updates).toBe(1);
    expect((await request(app).get('/api/overpasses')).body[0]).toMatchObject(kept);
  });

  it.each([['a player', PLAYER, 403], ['someone not signed in', null, 401]])('is refused to %s', async (_, token, status) => {
    const before = await row();
    expect((await change(story, token)).status).toBe(status);
    expect(await row()).toEqual(before);
    expect(updates).toBe(0);
  });

  it('is refused once the GM takes the rights back', async () => {
    elevatedUsers.delete('ghost');
    expect((await change(story, EDITOR)).status).toBe(401);
  });

  it('leaves alone what was not sent, and an empty field goes back to automatic', async () => {
    await change(story);
    await change({ name: '  Pike Street Bridge  ' });
    expect(await row()).toMatchObject({ ...kept, name: 'Pike Street Bridge' });
    await change({ name: '   ', description: '', style: null, tower_height: null, has_sidewalk: null });
    expect(await row()).toMatchObject({
      name: null, description: null, npcs: story.npcs, style: null, tower_height: null, has_sidewalk: null, stands: null,
    });
    // The generator's own choice was never touched.
    expect(JSON.parse((await row()).points)[0].look).toEqual(look);
  });

  it.each(['needle', 'gates', 'cable', 'arches', 'suspension', 'plain'])('takes the %s style', async (style) => {
    expect((await change({ style })).status).toBe(200);
    expect((await row()).style).toBe(style);
  });

  it('forgets where the last style stood when it is given another, and only then', async () => {
    await change(story);
    await change({ tower_height: 40, has_sidewalk: true });
    expect((await row()).stands).toBe(kept.stands);
    expect((await change({ style: 'arches' })).body).toEqual({ id: bridge, style: 'arches', stands: null });
    expect((await row()).stands).toBe(null);
    // Only what is asked for is kept of it.
    await change({ style: 'gates', stands: { sky: 0, banks: [0, 7], walk: false, more: 'x' } });
    expect(await row()).toMatchObject({ style: 'gates', stands: '{"sky":0,"banks":[0,7],"walk":false}' });
  });

  it('takes the star and the danger mark, and takes them off again', async () => {
    expect(await row()).toMatchObject({ isFavorite: 0, isDanger: 0 });
    expect((await change({ isFavorite: true })).body).toEqual({ id: bridge, isFavorite: 1 });
    expect(await row()).toMatchObject({ isFavorite: 1, isDanger: 0 });
    await change({ isFavorite: false, isDanger: true });
    expect(await row()).toMatchObject({ isFavorite: 0, isDanger: 1 });
    await change({ name: 'Mercy Crossing' });
    expect((await row()).isDanger).toBe(1);
  });

  it.each([5, 120])('takes towers %i high', async (tower_height) => {
    expect((await change({ tower_height })).status).toBe(200);
    expect((await row()).tower_height).toBe(tower_height);
  });

  it.each([
    [{ style: 'rainbow' }, 'style must be one of needle, gates, cable, arches, suspension, plain, or empty for automatic'],
    [{ tower_height: 4.9 }, 'tower_height must be from 5 to 120, or empty for automatic'],
    [{ tower_height: 120.1 }, 'tower_height must be from 5 to 120, or empty for automatic'],
    [{ tower_height: '20' }, 'tower_height must be from 5 to 120, or empty for automatic'],
    ...[7, 'here', {}, { ...story.stands, sky: -1 }, { ...story.stands, sky: '40' }, { ...story.stands, banks: [10] }, { ...story.stands, banks: [10, 20, 30] }, { ...story.stands, banks: ['a', 50] },
      { ...story.stands, banks: [-1, 50] }, { ...story.stands, banks: [50, 50] }, { ...story.stands, banks: 'ab' }, { ...story.stands, walk: 1 }]
      .map((stands) => [{ stands }, 'stands must say where the style stands']),
    [{ has_sidewalk: 'no' }, 'has_sidewalk must be true or false, or empty for automatic'],
    [{ isFavorite: 1 }, 'isFavorite must be true or false'],
    [{ isDanger: null }, 'isDanger must be true or false'],
    [{ name: 7 }, 'name must be text'],
    [{ description: ['x'] }, 'description must be text'],
    [{ npcs: {} }, 'npcs must be text'],
    [{}, 'Nothing to change'],
    [{ points: '[]', height: 90 }, 'Nothing to change'],
  ])('refuses %j whole', async (body, error) => {
    const before = await row();
    const res = await change({ ...body, ...(Object.keys(body).length && error !== 'Nothing to change' ? { npcs: body.npcs ?? 'Someone' } : {}) });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe(error);
    expect(await row()).toEqual(before);
  });

  it('answers 404 for a bridge that is not there', async () => {
    expect((await change(story, ADMIN, 999)).status).toBe(404);
    expect(updates).toBe(0);
  });
});

describe('the GM\'s notes on a bridge', () => {
  it('are the GM\'s alone, and apart from a building with the same number', async () => {
    const { lastID: building } = await run(db, `INSERT INTO locations (id, name, x, y, z, shape) VALUES (?, 'Tower', 0, 0, 0, 'box')`, [bridge]);
    expect((await writeNotes('The toll taker is a cop.')).status).toBe(200);
    await request(app).put(`/api/locations/${building}/gm-notes`).set(auth(ADMIN)).send({ notes: 'Empty floor.' });
    expect((await notes()).body).toEqual({ id: bridge, notes: 'The toll taker is a cop.' });
    expect((await request(app).get(`/api/locations/${building}/gm-notes`).set(auth(ADMIN))).body.notes).toBe('Empty floor.');
    expect((await writeNotes('  ')).body.notes).toBe('');
    expect(await all(db, 'SELECT * FROM overpass_gm_notes')).toEqual([]);
    expect(await all(db, 'SELECT * FROM location_gm_notes')).toHaveLength(1);
  });

  it('never reach a player or an editor', async () => {
    await writeNotes('The toll taker is a cop.');
    for (const [token, status] of [[EDITOR, 403], [PLAYER, 403], [null, 401]]) {
      const read = await notes(bridge, token), write = await writeNotes('gone', bridge, token);
      expect([read.status, write.status]).toEqual([status, status]);
      expect(JSON.stringify([read.body, write.body])).not.toContain('cop');
    }
    expect((await notes()).body.notes).toBe('The toll taker is a cop.');
    expect(JSON.stringify((await request(app).get('/api/overpasses')).body)).not.toContain('cop');
    expect((await notes(999)).status).toBe(404);
  });
});

describe('a bridge\'s photo', () => {
  const png = Buffer.from(`bridge ${Date.now()} ${Math.random()}`);
  const send = (id, token) => request(app).post(`/api/overpasses/${id}/photo`).set(auth(token)).attach('photo', png, 'pier.png');

  it('is put on and taken off by the GM only', async () => {
    const res = await send(bridge, ADMIN);
    expect(res.status).toBe(200);
    created.push(path.join(uploadsPath('building_photos'), path.basename(res.body.photo_url)));
    expect(fs.readFileSync(created[0])).toEqual(png);
    expect((await row()).photo_url).toBe(res.body.photo_url);
    expect((await send(bridge, EDITOR)).status).toBe(403);
    expect((await request(app).delete(`/api/overpasses/${bridge}/photo`).set(auth(EDITOR))).status).toBe(403);
    // The ordinary save leaves it be.
    await change(story);
    expect((await row()).photo_url).toBe(res.body.photo_url);
    expect((await request(app).delete(`/api/overpasses/${bridge}/photo`).set(auth(ADMIN))).status).toBe(200);
    expect((await row()).photo_url).toBe(null);
    expect((await send(999, ADMIN)).status).toBe(404);
  });
});

describe('what brings a bridge back brings its story back', () => {
  const PHOTO = '/uploads/building_photos/pier.png';
  beforeEach(async () => {
    await change(story);
    await run(db, 'UPDATE overpasses SET photo_url = ?', [PHOTO]);
    await writeNotes('The toll taker is a cop.');
    await recorded('overpass_update');
    await run(db, 'DELETE FROM action_history');
  });

  it('UNDO of a change', async () => {
    const before = await row();
    await change({ name: 'Renamed', tower_height: null, isFavorite: true, isDanger: false });
    await recorded('overpass_update');
    // Something else changed since then stays changed.
    await run(db, `UPDATE overpasses SET description = 'Closed.'`);
    expect((await undo()).body.type).toBe('overpass_update');
    expect(await row()).toEqual({ ...before, description: 'Closed.' });
  });

  it('UNDO of a delete', async () => {
    const before = await row();
    await request(app).delete(`/api/overpasses/${bridge}`).set(auth(ADMIN));
    expect(await row()).toBeUndefined();
    await recorded('overpass_delete');
    expect((await undo()).status).toBe(200);
    expect(await row()).toEqual(before);
    expect((await notes()).body.notes).toBe('The toll taker is a cop.');
  });

  it('UNDO of a cleared area', async () => {
    const before = await row();
    await request(app).post('/api/locations/purge-region').set(auth(ADMIN))
      .send({ bounds: { min: { x: -100, z: -100 }, max: { x: 100, z: 100 } } });
    expect(await row()).toBeUndefined();
    await recorded('region_purge');
    expect((await undo()).status).toBe(200);
    expect(await row()).toEqual(before);
  });

  it('a saved map, and notes from another map never land on its bridges', async () => {
    const before = await row(), plain = await addBridge(200);
    const post = (to, body) => request(app).post(`/api/maps/${to}`).set(auth(ADMIN)).send(body);
    expect((await post('save', { name: 'harbor' })).status).toBe(200);
    await post('clear');
    expect(await all(db, 'SELECT * FROM overpass_gm_notes')).toEqual([]);
    // The next map's bridge has the same number.
    expect(await addBridge(400)).toBe(bridge);
    expect((await notes()).body.notes).toBe('');
    await writeNotes('Another city.');
    await post('save', { name: 'uptown' });
    expect((await post('load/harbor')).status).toBe(200);
    expect(await row()).toEqual(before);
    expect((await notes()).body.notes).toBe('The toll taker is a cop.');
    expect(await row(plain)).toMatchObject({ name: null, style: null, ramp_length_start: 20, ramp_length_end: null, pillar_spacing: 16 });
    expect((await notes(plain)).body.notes).toBe('');
    await post('load/uptown');
    expect(await row()).toMatchObject({ name: null, photo_url: null });
    expect((await notes()).body.notes).toBe('Another city.');
    // Saved again under the same name, it carries what the notes say now.
    await writeNotes('Closed for good.');
    await post('save', { name: 'uptown' });
    await post('clear');
    await post('load/uptown');
    expect((await notes()).body.notes).toBe('Closed for good.');
  });

  it('and a map saved before bridges had any of this still loads', async () => {
    const old = { id: 3, points: '[{"x":0,"z":0},{"x":50,"z":0}]', height: 6, width: 4, ramp_length: 12 };
    await run(db, `INSERT INTO saved_maps (name, locations_data, districts_data, roads_data, overpasses_data) VALUES ('old', '[]', '[]', '[]', ?)`, [JSON.stringify([old])]);
    expect((await request(app).post('/api/maps/load/old').set(auth(ADMIN))).status).toBe(200);
    expect(await all(db, 'SELECT * FROM overpasses')).toEqual([{
      ...old, ramp_length_start: null, ramp_length_end: null, pillar_spacing: 12,
      name: null, description: null, npcs: null, photo_url: null, style: null, tower_height: null, has_sidewalk: null,
      isFavorite: 0, isDanger: 0, stands: null, map_scale_multiplier: null,
    }]);
    expect(await all(db, 'SELECT * FROM overpass_gm_notes')).toEqual([]);
  });
});
