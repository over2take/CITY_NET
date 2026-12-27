/**
 * The battle maps of a saved city (owner, 2026-12-26). They stayed behind when a city was saved: another city's buildings
 * have the same numbers, so they showed up there, and a city that was cleared left them for the next one. Now each saved
 * city carries its own, with their start positions. One saved before that is given what a LOAD would have shown until now,
 * so nobody loses any by updating.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { makeTestDb, all, get, run } from './helpers/testDb.js';
import mapsRouteFactory from '../routes/maps.js';

const ADMIN = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');

let db;
let app;

const post = async (to, body) => { const res = await request(app).post(`/api/maps/${to}`).set('Authorization', `Bearer ${ADMIN}`).send(body); return res.status; };
const building = (id, name = `B${id}`) => run(db, "INSERT INTO locations (id, name, x, y, z, shape) VALUES (?, ?, 0, 0, 0, 'box')", [id, name]);
const bridge = (id) => run(db, 'INSERT INTO overpasses (id, points, height, width, ramp_length) VALUES (?, ?, 6, 8, 12)', [id, '[{"x":0,"z":0},{"x":60,"z":0}]']);
const map = (place, floor, holds) => run(db, 'INSERT INTO battle_maps (location_id, designation, image_url, order_index) VALUES (?, ?, ?, ?)', [place, floor, `/uploads/battle_maps/${holds}.png`, floor === 'Lobby' ? 0 : 2]);
const start = (place, owner, floor = 0) => run(db, 'INSERT INTO battle_map_defaults (location_id, floor_index, rhombus_id, rhombus_owner, is_enemy, x, z) VALUES (?, ?, 7, ?, 2, 1.5, -4)', [place, floor, owner]);
const maps = async () => (await all(db, 'SELECT location_id, designation, image_url FROM battle_maps ORDER BY location_id, order_index')).map((m) => `${m.location_id} ${m.designation} ${m.image_url.slice(21, -4)}`);
const starts = async () => (await all(db, 'SELECT location_id, rhombus_owner FROM battle_map_defaults ORDER BY location_id')).map((s) => `${s.location_id} ${s.rhombus_owner}`);
const player = (owner, place = null) => run(db, "INSERT INTO locations (name, x, y, z, shape, owner, battle_map_id, floor_index) VALUES (?, 3, 0.1, 4, 'rhombus', ?, ?, ?)", [owner, owner, place, place && 0]);
const tokens = () => all(db, "SELECT owner, battle_map_id AS place FROM locations WHERE shape = 'rhombus' ORDER BY owner, id").then((rows) => rows.map((r) => `${r.owner} ${r.place}`));
/** One saved by an older version: it doesn't say anything of battle maps. */
const older = (name, ids) => run(db, "INSERT INTO saved_maps (name, locations_data, districts_data, roads_data) VALUES (?, ?, '[]', '[]')",
  [name, JSON.stringify(ids.map((id) => ({ id, name: `${name} ${id}`, x: 0, y: 0, z: 0, shape: 'box' })))]);

beforeEach(async () => {
  db = await makeTestDb();
  app = express();
  app.use(express.json());
  app.use('/api/maps', mapsRouteFactory(db, { emit: () => {} }, { emitUpdate: () => {}, recordAction: () => {} }));
});

describe('a saved city and its battle maps', () => {
  it('brings back its buildings\' and bridges\' maps, floors and start positions, and never another city\'s', async () => {
    await building(1); await building(2); await bridge(1);
    await map(1, 'Level 2', 'office'); await map(1, 'Lobby', 'hall'); await map(-2, 'Lobby', 'deck');
    await start(1, 'wren', 1); await start(-2, 'kes');
    const [before, [placed]] = [await maps(), await all(db, 'SELECT * FROM battle_map_defaults WHERE location_id = 1')];
    expect(await post('save', { name: 'harbor' })).toBe(200);

    expect(await post('clear')).toBe(200);
    expect([await maps(), await starts()]).toEqual([[], []]);

    // The next city's buildings have the same numbers.
    await building(1); await building(2);
    await map(2, 'Lobby', 'bar'); await start(2, 'sam');
    expect(await post('save', { name: 'uptown' })).toBe(200);
    expect(await post('load/harbor')).toBe(200);
    expect(await maps()).toEqual(before);
    expect(await all(db, 'SELECT * FROM battle_map_defaults WHERE location_id = 1')).toEqual([{ ...placed, id: expect.any(Number) }]);
    expect(await starts()).toEqual(['-2 kes', '1 wren']);
    expect(await post('load/uptown')).toBe(200);
    expect([await maps(), await starts()]).toEqual([['2 Lobby bar'], ['2 sam']]);
  });

  it('carries what it has when it is saved again, also none', async () => {
    await building(1); await map(1, 'Lobby', 'hall'); await start(1, 'wren');
    await post('save', { name: 'harbor' });
    await run(db, 'DELETE FROM battle_maps'); await run(db, 'DELETE FROM battle_map_defaults');
    await post('save', { name: 'harbor' });
    await map(1, 'Lobby', 'later');
    await post('load/harbor');
    expect([await maps(), await starts()]).toEqual([[], []]);
  });

  it('leaves out those of a building or bridge that is gone', async () => {
    await building(1); await map(1, 'Lobby', 'hall'); await map(9, 'Lobby', 'gone'); await map(-9, 'Lobby', 'gone too'); await start(9, 'gone'); await start(-1, 'nowhere');
    await post('save', { name: 'harbor' });
    const { battle_maps_data: kept } = await get(db, 'SELECT battle_maps_data FROM saved_maps');
    expect(kept).not.toContain('gone');
    await post('load/harbor');
    expect([await maps(), await starts()]).toEqual([['1 Lobby hall'], []]);
  });
});

describe('a city saved before they traveled', () => {
  beforeEach(async () => {
    await older('docks', [1, 2]); await older('old town', [2, 40]);
    // What is on the server: one building of each city, and one whose number both have.
    await building(1);
    await map(1, 'Lobby', 'warehouse'); await map(2, 'Lobby', 'shared'); await map(40, 'Lobby', 'church'); await map(77, 'Lobby', 'nobody\'s');
    await start(40, 'wren');
  });

  it.each([['a LOAD of another one', 'load/docks'], ['CLEAR_MAP', 'clear']])('keeps its battle maps through %s, as it always did', async (_, first) => {
    expect(await post(first)).toBe(200);
    expect(await post('load/old town')).toBe(200);
    expect([await maps(), await starts()]).toEqual([['2 Lobby shared', '40 Lobby church'], ['40 wren']]);
    expect(await post('load/docks')).toBe(200);
    expect([await maps(), await starts()]).toEqual([['1 Lobby warehouse', '2 Lobby shared'], []]);
    // Only its own, or the pictures of the others would be kept for it.
    expect((await all(db, 'SELECT battle_maps_data AS kept FROM saved_maps')).map((city) => /nobody/.test(city.kept))).toEqual([false, false]);
  });

  it('is given them once: what comes later is not put into it', async () => {
    await post('clear');
    await building(1); await map(1, 'Level 1', 'new');
    await post('load/docks');
    expect(await maps()).toEqual(['1 Lobby warehouse', '2 Lobby shared']);
  });

  it('keeps the maps its bridges were saved with', async () => {
    // Written by the versions in between, which carried the bridges' alone, also of one taken down.
    await run(db, 'ALTER TABLE saved_maps ADD COLUMN overpass_battle_maps_data TEXT');
    await map(-2, 'Lobby', 'another city\'s bridge');
    const deck = { location_id: -2, designation: 'Lobby', image_url: '/uploads/battle_maps/deck.png', order_index: 0 }, at = { location_id: -2, floor_index: 0, rhombus_owner: 'kes', x: 1, z: 2, is_enemy: 0 };
    await run(db, "UPDATE saved_maps SET overpasses_data = ?, overpass_battle_maps_data = ? WHERE name = 'docks'",
      [JSON.stringify([{ id: 1, points: '[{"x":0,"z":0},{"x":50,"z":0}]', height: 6, width: 4, ramp_length: 12 }]), JSON.stringify({ maps: [deck, { ...deck, location_id: -3 }], starts: [at] })]);
    await post('load/docks');
    expect([await maps(), await starts()]).toEqual([['-2 Lobby deck', '1 Lobby warehouse', '2 Lobby shared'], ['-2 kes']]);
  });

  it('that can\'t be read doesn\'t stop another from loading', async () => {
    await run(db, "UPDATE saved_maps SET locations_data = 'not a list' WHERE name = 'old town'");
    expect(await post('load/docks')).toBe(200);
    expect(await maps()).toEqual(['1 Lobby warehouse', '2 Lobby shared']);
  });

  it('nothing is changed when they can\'t be kept', async () => {
    await run(db, 'DROP TABLE battle_map_defaults');
    expect([await post('load/docks'), await post('clear')]).toEqual([500, 500]);
    expect(await maps()).toHaveLength(4);
    expect(await all(db, 'SELECT id FROM locations')).toEqual([{ id: 1 }]);
  });
});

describe('the players\' tokens inside a building', () => {
  beforeEach(async () => {
    await building(1); await building(2); await map(1, 'Lobby', 'hall');
    await player('kes'); await player('kes', 1); await player('sam', 1); await player('sam', 2); await player('wren', 1); await player('wren', -1);
    await run(db, "INSERT INTO locations (name, x, y, z, shape, battle_map_id, floor_index) VALUES ('Guard', 0, 0, 0, 'enemy_rhombus', 1, 0)");
    await post('save', { name: 'harbor' });
    await run(db, 'DELETE FROM saved_maps WHERE name <> ?', ['harbor']);
    await run(db, 'INSERT INTO saved_maps (name, locations_data) SELECT ?, locations_data FROM saved_maps', ['uptown']);
  });

  it.each([['another city', 'load/uptown'], ['an empty map', 'clear']])('come back out for %s: none is left standing in a building of the same number', async (_, to) => {
    await post(to);
    // Kes had one on the city map already, and one of Sam's two is on it now. One that is off the maps stays so.
    expect(await tokens()).toEqual(['kes null', 'sam null', 'wren -1']);
    expect(await get(db, "SELECT x, z, floor_index FROM locations WHERE owner = 'sam'")).toEqual({ x: 3, z: 4, floor_index: null });
  });

  it('stay where they are when the same city is loaded again', async () => {
    await post('load/harbor');
    expect(await tokens()).toEqual(['kes null', 'kes 1', 'sam 1', 'sam 2', 'wren 1', 'wren -1']);
    expect(await all(db, "SELECT battle_map_id FROM locations WHERE name = 'Guard'")).toEqual([{ battle_map_id: 1 }]);
  });
});
