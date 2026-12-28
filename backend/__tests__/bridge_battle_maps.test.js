/**
 * A bridge's battle maps (owner, 2026-12-23: "each bridge should have their own battle maps", "reuse what we use for
 * buildings"). The same routes and rules as a building's, under numbers of their own: a bridge and a building are numbered
 * apart, so bridge 1 and building 1 must never share a map. And whatever brings a bridge back (UNDO, a saved map) brings
 * its maps back, while the next city's bridges never get them.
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
import battleMapsRouteFactory from '../routes/battle_maps.js';
import locationsRouteFactory from '../routes/locations.js';
import mapsRouteFactory from '../routes/maps.js';
import overpassesRouteFactory from '../routes/overpasses.js';

process.env.JWT_SECRET = 'test-secret';

const require_ = createRequire(import.meta.url);
const { elevatedUsers } = require_('../middleware/auth');
const { makeRecordAction } = require_('../history');
const { uploadsPath, uploadedFile } = require_('../uploadsRoot');
const { battlePlaceOf } = require_('../bridges/battleMaps');

const ADMIN = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');
/** A player the GM gave editing rights, who still may not touch battle maps. */
const EDITOR = jwt.sign({ username: 'ghost', isTemporary: true }, 'test-secret');
const PLAYER = jwt.sign({ username: 'vex', role: 'player' }, 'test-secret');
const auth = (t) => (t ? { Authorization: `Bearer ${t}` } : {});

let db;
let app;
let updates;
let bridge;
let building;
const stored = new Set();

const makeApp = () => {
  const on = express();
  on.use(express.json());
  const io = { emit: () => {} };
  const helpers = { emitUpdate: () => { updates++; }, recordAction: makeRecordAction(db) };
  // As server.js has them.
  on.use('/api/locations', locationsRouteFactory(db, io, helpers));
  on.use('/api/locations/:id/battle_maps', battleMapsRouteFactory(db, io, helpers));
  on.use('/api/maps', mapsRouteFactory(db, io, helpers));
  on.use('/api/overpasses', overpassesRouteFactory(db, io, helpers));
  on.use('/api/overpasses/:id/battle_maps', battleMapsRouteFactory(db, io, helpers, 'bridge'));
  on.use('/api', adminRouteFactory(db, io, helpers));
  return on;
};

const addBridge = async (x = 0) => (await run(db,
  'INSERT INTO overpasses (points, height, width, ramp_length, pillar_spacing) VALUES (?, 6, 8, 12, 12)',
  [JSON.stringify([{ x, z: 0 }, { x: x + 60, z: 0 }])])).lastID;
const addBuilding = async (name = 'Tollhouse') => (await run(db,
  "INSERT INTO locations (name, x, y, z, shape) VALUES (?, 0, 0, 0, 'box')", [name])).lastID;
const mapsOf = (kind, id) => `/api/${kind === 'bridge' ? 'overpasses' : 'locations'}/${id}/battle_maps`;
const names = async (kind, id) => (await request(app).get(mapsOf(kind, id))).body.map((m) => m.designation);
/** A map of its own: the picture is what it holds. Answers its address. */
const upload = async (kind, id, designation, holds, token = ADMIN) => {
  const res = await request(app).post(mapsOf(kind, id)).set(auth(token)).field('designation', designation)
    .attach('image', Buffer.from(`bridge battle map ${holds}`), 'map.png');
  if (res.body.imageUrl) stored.add(uploadedFile(res.body.imageUrl));
  return res;
};
const remove = async (kind, id, designation) => {
  const { id: map } = await get(db, 'SELECT id FROM battle_maps WHERE location_id = ? AND designation = ?', [kind === 'bridge' ? battlePlaceOf(id) : id, designation]);
  return request(app).delete(`${mapsOf(kind, id)}/${map}`).set(auth(ADMIN));
};
const post = (to, body) => request(app).post(to).set(auth(ADMIN)).send(body);
/** An action is written after its answer goes out. */
const recorded = (type) => until(async () => !!(await get(db, 'SELECT id FROM action_history WHERE type = ?', [type])));
const undo = async (type) => { await recorded(type); return post('/api/undo'); };
const start = (place, owner) => run(db,
  'INSERT INTO battle_map_defaults (location_id, floor_index, rhombus_id, rhombus_owner, is_enemy, x, z) VALUES (?, 1, 7, ?, 1, 2.5, -3)', [place, owner]);
const starts = (place) => all(db, 'SELECT rhombus_owner FROM battle_map_defaults WHERE location_id = ?', [place]).then((rows) => rows.map((r) => r.rhombus_owner));

beforeEach(async () => {
  elevatedUsers.add('ghost');
  updates = 0;
  db = await makeTestDb();
  app = makeApp();
  bridge = await addBridge();
  building = await addBuilding();
});

afterEach(() => {
  elevatedUsers.delete('ghost');
  for (const file of stored) if (fs.existsSync(file)) fs.unlinkSync(file);
  stored.clear();
});

describe('the number a bridge\'s battle maps go by', () => {
  it('is below zero, and never -1, which is a token being cleared off a map', () => {
    expect([1, 2, 40].map(battlePlaceOf)).toEqual([-2, -3, -41]);
    // From an address it comes as text.
    expect(battlePlaceOf('7')).toBe(-8);
  });
});

describe('a bridge\'s battle maps', () => {
  it('are its own, apart from those of a building and another bridge', async () => {
    const other = await addBridge(200);
    expect(bridge).toBe(building);
    expect((await upload('bridge', bridge, 'Level 2', 'a')).status).toBe(200);
    await upload('bridge', bridge, 'Lobby', 'b');
    await upload('building', building, 'Penthouse', 'c');
    await upload('bridge', other, 'Level 1', 'd');
    // In order, from the bottom up.
    expect(await names('bridge', bridge)).toEqual(['Lobby', 'Level 2']);
    expect(await names('building', building)).toEqual(['Penthouse']);
    expect(await names('bridge', other)).toEqual(['Level 1']);
    expect(updates).toBe(4);
  });

  it('can use one that is already on the server, and replace one', async () => {
    const { imageUrl } = (await upload('building', building, 'Lobby', 'a')).body;
    await upload('bridge', bridge, 'Lobby', 'b');
    expect((await post(`${mapsOf('bridge', bridge)}/use-existing`, { designation: 'Lobby', imageUrl })).status).toBe(200);
    expect((await request(app).get(mapsOf('bridge', bridge))).body).toMatchObject([{ designation: 'Lobby', image_url: imageUrl }]);
  });

  it.each([['a player', PLAYER, 403], ['a player given editing rights', EDITOR, 403], ['someone not signed in', null, 401]])('are not for %s to change', async (_, token, status) => {
    expect((await upload('bridge', bridge, 'Lobby', 'a', token)).status).toBe(status);
    expect(await names('bridge', bridge)).toEqual([]);
  });

  it('are counted with the bridge, for the map to know it has some', async () => {
    const other = await addBridge(200);
    await upload('building', building, 'Lobby', 'a');
    await upload('bridge', bridge, 'Lobby', 'b');
    await upload('bridge', bridge, 'Level 1', 'c');
    expect((await request(app).get('/api/overpasses')).body.map((o) => [o.id, o.battle_maps])).toEqual([[bridge, 2], [other, 0]]);
  });

  it('each have a scale, which UNDO puts back', async () => {
    const change = (map_scale_multiplier) => request(app).put(`/api/overpasses/${bridge}`).set(auth(ADMIN)).send({ map_scale_multiplier });
    const saved = async () => (await get(db, 'SELECT map_scale_multiplier AS s FROM overpasses WHERE id = ?', [bridge])).s;
    expect((await change('[5, null, 2.5]')).status).toBe(200);
    expect(await saved()).toBe('[5,null,2.5]');
    for (const wrong of ['5', '[0]', '[-1]', '["5"]', '{}', 'nonsense', null, 5]) {
      expect((await change(wrong)).status, JSON.stringify(wrong)).toBe(400);
    }
    expect(await saved()).toBe('[5,null,2.5]');
    expect((await undo('overpass_update')).status).toBe(200);
    expect(await saved()).toBe(null);
  });
});

describe('the picture of a battle map, which is stored once for all who use it', () => {
  const used = async () => {
    const { imageUrl } = (await upload('building', building, 'Lobby', 'shared')).body;
    expect((await upload('bridge', bridge, 'Lobby', 'shared')).body.imageUrl).toBe(imageUrl);
    return uploadedFile(imageUrl);
  };

  it('stays while a building still uses it, and goes with the last', async () => {
    const file = await used();
    await remove('bridge', bridge, 'Lobby');
    expect(fs.existsSync(file)).toBe(true);
    await remove('building', building, 'Lobby');
    expect(fs.existsSync(file)).toBe(false);
  });

  it('stays on the bridge when the building is deleted', async () => {
    const file = await used();
    const alone = uploadedFile((await upload('building', building, 'Level 1', 'the building\'s own')).body.imageUrl);
    expect((await request(app).delete(`/api/locations/${building}`).set(auth(ADMIN))).status).toBe(200);
    expect(await names('building', building)).toEqual([]);
    expect([fs.existsSync(file), fs.existsSync(alone)]).toEqual([true, false]);
    expect(await names('bridge', bridge)).toEqual(['Lobby']);
  });

  it('stays for a saved map that has it on a bridge', async () => {
    const file = uploadedFile((await upload('bridge', bridge, 'Lobby', 'saved')).body.imageUrl);
    await post('/api/maps/save', { name: 'harbor' });
    await remove('bridge', bridge, 'Lobby');
    expect(fs.existsSync(file)).toBe(true);
    // Saved again without it, nothing needs it when it goes the next time.
    await upload('bridge', bridge, 'Lobby', 'saved');
    await run(db, "DELETE FROM saved_maps WHERE name = 'harbor'");
    await remove('bridge', bridge, 'Lobby');
    expect(fs.existsSync(file)).toBe(false);
  });
});

describe('what brings a bridge back brings its battle maps back', () => {
  beforeEach(async () => {
    await upload('bridge', bridge, 'Lobby', 'deck');
    await upload('bridge', bridge, 'Basement 1', 'under it');
    await upload('building', building, 'Penthouse', 'office');
    await start(battlePlaceOf(bridge), 'on the bridge');
    await start(building, 'in the building');
  });

  it('UNDO of a delete', async () => {
    await request(app).delete(`/api/overpasses/${bridge}`).set(auth(ADMIN));
    expect((await undo('overpass_delete')).status).toBe(200);
    expect((await request(app).get('/api/overpasses')).body).toMatchObject([{ id: bridge, battle_maps: 2 }]);
  });

  it('UNDO of a cleared area', async () => {
    await post('/api/locations/purge-region', { bounds: { min: { x: -100, z: -100 }, max: { x: 100, z: 100 } } });
    expect((await request(app).get('/api/overpasses')).body).toEqual([]);
    // One built in its place meanwhile is another bridge, with none.
    expect(await names('bridge', await addBridge())).toEqual([]);
    await run(db, 'DELETE FROM overpasses');
    expect((await undo('region_purge')).status).toBe(200);
    expect((await names('bridge', bridge)).sort()).toEqual(['Basement 1', 'Lobby']);
  });

  it('a saved map, and those of another map never land on its bridges', async () => {
    const place = battlePlaceOf(bridge);
    const before = (await request(app).get(mapsOf('bridge', bridge))).body.map(({ id: _, ...map }) => map);
    expect((await post('/api/maps/save', { name: 'harbor' })).status).toBe(200);
    await post('/api/maps/clear');
    await until(async () => (await starts(place)).length === 0);
    // The next city's bridge has the same number.
    expect(await addBridge(400)).toBe(bridge);
    expect(await names('bridge', bridge)).toEqual([]);
    await upload('bridge', bridge, 'Level 9', 'uptown');
    await start(place, 'uptown');
    await post('/api/maps/save', { name: 'uptown' });
    expect((await post('/api/maps/load/harbor')).status).toBe(200);
    expect((await request(app).get(mapsOf('bridge', bridge))).body.map(({ id: _, ...map }) => map)).toEqual(before);
    expect(await all(db, 'SELECT * FROM battle_map_defaults WHERE location_id = ?', [place])).toEqual([
      { id: expect.any(Number), location_id: place, floor_index: 1, rhombus_id: 7, rhombus_owner: 'on the bridge', is_enemy: 1, x: 2.5, z: -3 },
    ]);
    expect((await post('/api/maps/load/uptown')).status).toBe(200);
    expect(await names('bridge', bridge)).toEqual(['Level 9']);
    expect(await starts(place)).toEqual(['uptown']);
    // Saved again under the same name, it carries what is there now.
    await remove('bridge', bridge, 'Level 9');
    await post('/api/maps/save', { name: 'uptown' });
    await post('/api/maps/load/harbor');
    await post('/api/maps/load/uptown');
    expect(await names('bridge', bridge)).toEqual([]);
    // Its buildings' travel the same way (saved_battle_maps.test.js).
    expect([await names('building', building), await starts(building)]).toEqual([[], []]);
    await post('/api/maps/load/harbor');
    expect([await names('building', building), await starts(building)]).toEqual([['Penthouse'], ['in the building']]);
  });

  it('a map saved before bridges had any leaves none', async () => {
    const old = { id: bridge, points: '[{"x":0,"z":0},{"x":50,"z":0}]', height: 6, width: 4, ramp_length: 12 };
    await run(db, `INSERT INTO saved_maps (name, locations_data, districts_data, roads_data, overpasses_data) VALUES ('old', '[]', '[]', '[]', ?)`, [JSON.stringify([old])]);
    expect((await post('/api/maps/load/old')).status).toBe(200);
    expect(await names('bridge', bridge)).toEqual([]);
    expect(await starts(battlePlaceOf(bridge))).toEqual([]);
  });

  it('only for bridges the saved map has', async () => {
    // Taken down after its maps were made, and saved so.
    await run(db, 'DELETE FROM overpasses');
    await post('/api/maps/save', { name: 'bare' });
    await post('/api/maps/load/bare');
    expect(await all(db, 'SELECT * FROM battle_maps WHERE location_id < 0')).toEqual([]);
    expect(await all(db, 'SELECT * FROM battle_map_defaults WHERE location_id < 0')).toEqual([]);
  });
});
