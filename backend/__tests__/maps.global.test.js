import { describe, it, expect, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { makeTestDb, get, all, run } from './helpers/testDb.js';
import mapsRouteFactory from '../routes/maps.js';

const ADMIN_TOKEN = jwt.sign(
  { id: 1, username: 'testadmin', role: 'admin', isTemporary: false },
  'test-secret'
);

const makeApp = (db) => {
  const app = express();
  app.use(express.json());
  const io = { emit: () => {} };
  app.use('/api/maps', mapsRouteFactory(db, io, { emitUpdate: () => {}, recordAction: () => {} }));
  return app;
};

const insertLocation = (db, overrides = {}) => {
  const loc = { name: 'CORPO', x: 0, y: 0, z: 0, shape: 'box', ...overrides };
  return run(db,
    `INSERT INTO locations (name, x, y, z, shape) VALUES (?, ?, ?, ?, ?)`,
    [loc.name, loc.x, loc.y, loc.z, loc.shape]
  );
};

const seedSavedMap = (db, mapName, { locations = [], districts = [], roads = [], overpasses = [], waterBodies = [], signs = [] } = {}) =>
  run(db,
    `INSERT INTO saved_maps (name, locations_data, districts_data, roads_data, overpasses_data, water_bodies_data, signs_data) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [mapName, JSON.stringify(locations), JSON.stringify(districts), JSON.stringify(roads), JSON.stringify(overpasses), JSON.stringify(waterBodies), JSON.stringify(signs)]
  );

let db;
let app;

beforeEach(async () => {
  db = await makeTestDb();
  app = makeApp(db);
});

// ─── POST /api/maps/load/:name ────────────────────────────────────────────────

describe('the undo history', () => {
  // Its steps go by number, and the next map uses the same numbers: UNDO would take buildings off the map just loaded.
  it.each([['load/city_base'], ['clear']])('is for the map there was: gone after %s', async (path) => {
    await seedSavedMap(db, 'city_base', { locations: [{ id: 1, name: 'Bar', x: 0, y: 0, z: 0, shape: 'box' }] });
    await run(db, `INSERT INTO action_history (type, payload) VALUES ('location_create', '{"ids":[1]}')`);
    await request(app).post(`/api/maps/${path}`).set('Authorization', `Bearer ${ADMIN_TOKEN}`).expect(200);
    expect(await all(db, 'SELECT * FROM action_history')).toEqual([]);
  });

  it('is kept when the map asked for is not there', async () => {
    await run(db, `INSERT INTO action_history (type, payload) VALUES ('location_create', '{"ids":[1]}')`);
    await request(app).post('/api/maps/load/nowhere').set('Authorization', `Bearer ${ADMIN_TOKEN}`).expect(404);
    expect(await all(db, 'SELECT * FROM action_history')).toHaveLength(1);
  });
});

describe('POST /api/maps/load/:name', () => {
  it('clears all non-rhombus locations including named ones', async () => {
    await insertLocation(db, { name: 'Yakuza HQ' });
    await insertLocation(db, { name: 'CORPO' });
    await seedSavedMap(db, 'city_base', {});

    const res = await request(app)
      .post('/api/maps/load/city_base')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(res.status).toBe(200);

    const rows = await all(db, 'SELECT name FROM locations');
    expect(rows.map(r => r.name)).not.toContain('Yakuza HQ');
    expect(rows.map(r => r.name)).not.toContain('CORPO');
  });

  it('loads the new map locations', async () => {
    await seedSavedMap(db, 'city_base', { locations: [
      { id: 99, name: 'SLUMS', x: 5, y: 0, z: 5, shape: 'box', width: 1, height: 1, depth: 1,
        color: '#00ff00', isFavorite: 0, isDanger: 0, polyCount: 5, map_scale_multiplier: 5 },
    ]});

    await request(app)
      .post('/api/maps/load/city_base')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    const rows = await all(db, 'SELECT name FROM locations');
    expect(rows.map(r => r.name)).toContain('SLUMS');
  });

  it('preserves player rhombuses but replaces enemy/friendly tokens from saved map', async () => {
    await insertLocation(db, { name: 'GHOST', shape: 'rhombus' });
    await insertLocation(db, { name: 'ENEMY', shape: 'enemy_rhombus' });
    await insertLocation(db, { name: 'ALLY', shape: 'friendly_rhombus' });
    await seedSavedMap(db, 'city_base', {});

    await request(app)
      .post('/api/maps/load/city_base')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    const names = (await all(db, 'SELECT name FROM locations')).map(r => r.name);
    // Player tokens (rhombus) are preserved; enemy/friendly are map content and get replaced from save
    expect(names).toContain('GHOST');
    expect(names).not.toContain('ENEMY');
    expect(names).not.toContain('ALLY');
  });

  it('the removed tokens\' NPC links go too, so a loaded token under an old number never shows an old NPC\'s sheet (2026-12-07)', async () => {
    const goblin = (await insertLocation(db, { name: 'GOBLIN', shape: 'enemy_rhombus' })).lastID;
    const player = (await insertLocation(db, { name: 'WREN', shape: 'rhombus' })).lastID;
    await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, 7)', [goblin]);
    // A link to the player's token (none is ever made, but kept as it is: that token stays).
    await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, 8)', [player]);
    // The saved map's Ogre has the Goblin's old number.
    await seedSavedMap(db, 'city_base', { locations: [{ id: goblin, name: 'OGRE', x: 0, y: 0, z: 0, shape: 'enemy_rhombus', width: 1, height: 1, depth: 1, color: '#ff0000', isFavorite: 0, isDanger: 0, polyCount: 5, map_scale_multiplier: 5 }] });
    await request(app).post('/api/maps/load/city_base').set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect((await get(db, 'SELECT name FROM locations WHERE id = ?', [goblin])).name).toBe('OGRE');
    expect(await all(db, 'SELECT location_id, sheet_id FROM npc_sheet_links')).toEqual([{ location_id: player, sheet_id: 8 }]);
  });

  it('returns 404 for unknown map name', async () => {
    const res = await request(app)
      .post('/api/maps/load/nonexistent')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(res.status).toBe(404);
  });
});

// ─── POST /api/maps/clear ─────────────────────────────────────────────────────

describe('POST /api/maps/clear', () => {
  it('removes all non-rhombus locations including named ones', async () => {
    await insertLocation(db, { name: 'Syndicate HQ' });
    await insertLocation(db, { name: 'CORPO' });

    const res = await request(app)
      .post('/api/maps/clear')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(res.status).toBe(200);

    const rows = await all(db, 'SELECT name FROM locations');
    expect(rows.map(r => r.name)).not.toContain('Syndicate HQ');
    expect(rows.map(r => r.name)).not.toContain('CORPO');
    expect(rows).toHaveLength(0);
  });

  it('preserves only player rhombuses on clear', async () => {
    await insertLocation(db, { name: 'GHOST', shape: 'rhombus' });
    await insertLocation(db, { name: 'ENEMY', shape: 'enemy_rhombus' });
    await insertLocation(db, { name: 'ALLY', shape: 'friendly_rhombus' });
    await insertLocation(db, { name: 'CORPO' });

    await request(app)
      .post('/api/maps/clear')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    const names = (await all(db, 'SELECT name FROM locations')).map(r => r.name);
    // Only live player tokens (rhombus) survive a clear; enemy/friendly are map content
    expect(names).toContain('GHOST');
    expect(names).not.toContain('ENEMY');
    expect(names).not.toContain('ALLY');
    expect(names).not.toContain('CORPO');
  });

  it('the cleared tokens\' NPC links go too; the next token made under an old number is unlinked (2026-12-07)', async () => {
    const goblin = (await insertLocation(db, { name: 'GOBLIN', shape: 'enemy_rhombus' })).lastID;
    await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, 7)', [goblin]);
    await request(app).post('/api/maps/clear').set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(await all(db, 'SELECT * FROM npc_sheet_links')).toEqual([]);
  });

  it('clears districts and roads', async () => {
    await run(db, `INSERT INTO districts (name, color) VALUES ('DOWNTOWN', '#ff0000')`);
    await run(db, `INSERT INTO roads (x1, z1, x2, z2, width) VALUES (0, 0, 10, 10, 2)`);

    await request(app)
      .post('/api/maps/clear')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    const districts = await all(db, 'SELECT * FROM districts');
    const roads = await all(db, 'SELECT * FROM roads');
    expect(districts).toHaveLength(0);
    expect(roads).toHaveLength(0);
  });

  it('clears overpasses and water bodies', async () => {
    await run(db, `INSERT INTO overpasses (points, height, width, ramp_length) VALUES ('[]', 10, 4, 20)`);
    await run(db, `INSERT INTO water_bodies (points_json) VALUES ('[{"x":0,"z":0}]')`);

    await request(app)
      .post('/api/maps/clear')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    const overpasses = await all(db, 'SELECT * FROM overpasses');
    const water = await all(db, 'SELECT * FROM water_bodies');
    expect(overpasses).toHaveLength(0);
    expect(water).toHaveLength(0);
  });

  it('clears signs on map clear', async () => {
    await run(db, `INSERT INTO signs (text, x, y, z, rotation_y, font_size, font_family) VALUES ('SIGN', 0, 3, 0, 0, 24, 'monospace')`);

    await request(app)
      .post('/api/maps/clear')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    const signs = await all(db, 'SELECT * FROM signs');
    expect(signs).toHaveLength(0);
  });
});

// ─── POST /api/maps/save ──────────────────────────────────────────────────────

describe('POST /api/maps/save', () => {
  it('returns 400 when name is missing', async () => {
    const res = await request(app)
      .post('/api/maps/save')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({});
    expect(res.status).toBe(400);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).post('/api/maps/save').send({ name: 'test' });
    expect(res.status).toBe(401);
  });

  it('saves current roads, overpasses, and water bodies into the snapshot', async () => {
    await run(db, `INSERT INTO roads (x1, z1, x2, z2, width) VALUES (0, 0, 10, 0, 4)`);
    await run(db, `INSERT INTO overpasses (points, height, width, ramp_length) VALUES ('[{"x":0,"z":0}]', 10, 4, 20)`);
    await run(db, `INSERT INTO water_bodies (points_json) VALUES ('[{"x":5,"z":5}]')`);

    const res = await request(app)
      .post('/api/maps/save')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ name: 'snapshot_1' });
    expect(res.status).toBe(200);

    const row = await get(db, `SELECT * FROM saved_maps WHERE name = 'snapshot_1'`);
    expect(JSON.parse(row.roads_data)).toHaveLength(1);
    expect(JSON.parse(row.overpasses_data)).toHaveLength(1);
    expect(JSON.parse(row.water_bodies_data)).toHaveLength(1);
  });

  it('upserts — saving again under the same name replaces the snapshot', async () => {
    await run(db, `INSERT INTO roads (x1, z1, x2, z2, width) VALUES (0, 0, 10, 0, 4)`);
    await request(app)
      .post('/api/maps/save')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ name: 'city' });

    await run(db, `DELETE FROM roads`);
    await run(db, `INSERT INTO roads (x1, z1, x2, z2, width) VALUES (1, 1, 5, 5, 6)`);
    await run(db, `INSERT INTO roads (x1, z1, x2, z2, width) VALUES (5, 5, 9, 9, 6)`);
    await request(app)
      .post('/api/maps/save')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ name: 'city' });

    const rows = await all(db, `SELECT * FROM saved_maps WHERE name = 'city'`);
    expect(rows).toHaveLength(1);
    expect(JSON.parse(rows[0].roads_data)).toHaveLength(2);
  });
});

describe('a map saved and loaded again', () => {
  it('keeps the mark on 2.0 roads, the look of a 2.0 bridge, and knows its generated river from a drawn lake', async () => {
    await run(db, `INSERT INTO roads (x1, z1, x2, z2, width, joined) VALUES (0, 0, 10, 0, 9, 1), (10, 0, 20, 0, 4, 0)`);
    await run(db, `INSERT INTO water_bodies (points_json, generated) VALUES ('[{"x":5,"z":5}]', 1), ('[{"x":9,"z":9}]', 0)`);
    await run(db, `INSERT INTO overpasses (points, height, width, ramp_length) VALUES ('[{"x":0,"z":0,"eased":true,"look":{"style":"needle","sky":80.5,"banks":[3,6],"walk":true}},{"x":9,"z":0}]', 3, 6, 3)`);
    const world = async () => [await all(db, 'SELECT * FROM roads ORDER BY id'), await all(db, 'SELECT * FROM water_bodies ORDER BY id'),
      await all(db, 'SELECT * FROM overpasses ORDER BY id')];
    const before = await world();
    const post = (url, body) => request(app).post(url).set('Authorization', `Bearer ${ADMIN_TOKEN}`).send(body);

    await post('/api/maps/save', { name: 'river_city' });
    await run(db, 'DELETE FROM roads');
    await run(db, 'DELETE FROM water_bodies');
    await run(db, 'DELETE FROM overpasses');
    expect((await post('/api/maps/load/river_city')).status).toBe(200);
    expect(await world()).toEqual(before);

    // The next road drawn takes the number after the last one loaded.
    const { lastID } = await run(db, `INSERT INTO roads (x1, z1, x2, z2) VALUES (0, 0, 5, 5)`);
    expect(lastID).toBe(before[0][1].id + 1);
  });

  it('keeps which kind of structure each one is, a renamed one too (2026-12-26)', async () => {
    await run(db, `INSERT INTO locations (id, name, x, y, z, shape, structure_type) VALUES (70, 'NOODLE BAR', 0, 0, 0, 'box', 'MARKETS'), (71, 'My shed', 9, 0, 9, 'box', NULL)`);
    const post = (url, body) => request(app).post(url).set('Authorization', `Bearer ${ADMIN_TOKEN}`).send(body);
    await post('/api/maps/save', { name: 'typed_city' });
    await post('/api/maps/clear', {});
    expect((await post('/api/maps/load/typed_city')).status).toBe(200);
    expect(await all(db, 'SELECT id, structure_type FROM locations WHERE id > 60 ORDER BY id')).toEqual([{ id: 70, structure_type: 'MARKETS' }, { id: 71, structure_type: null }]);
  });

  it('keeps how much TRAFFIC the map has, beside the rest of its look, and tells everyone (2026-12-26)', async () => {
    const told = [], own = express().use(express.json()).use('/api/maps', mapsRouteFactory(db, { emit: (event, data) => told.push([event, data]) }, { emitUpdate: () => {}, recordAction: () => {} }));
    const post = (url, body = {}) => request(own).post(url).set('Authorization', `Bearer ${ADMIN_TOKEN}`).send(body);
    const look = (more) => run(db, "INSERT INTO global_settings (key, value) VALUES ('map_view', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [JSON.stringify({ renderSignage: true, signageDensity: 2, renderSidewalks: false, renderMeshLines: true, ...more })]);
    await look({ traffic: 'QUIET' });
    await post('/api/maps/save', { name: 'sleepy_town' });
    await look({ traffic: 'BUSY' });
    await seedSavedMap(db, 'before_traffic', {});
    for (const [name, traffic] of [['sleepy_town', 'QUIET'], ['before_traffic', 'NORMAL']]) {
      expect((await post(`/api/maps/load/${name}`)).status).toBe(200);
      // Told a moment after the answer.
      await expect.poll(() => told.shift()).toEqual(['viewSettingsUpdated', { renderSignage: true, signageDensity: 2, renderSidewalks: false, renderMeshLines: true, traffic, bigBanners: 'SOME', movingSigns: true, groundGlow: true, lightLines: true, streetLights: true, lightDensity: 0.5 }]);
    }
    // Saved again under its name, with what it has now.
    await look({ traffic: 'OFF' });
    await post('/api/maps/save', { name: 'sleepy_town' });
    expect((await get(db, "SELECT traffic FROM saved_maps WHERE name = 'sleepy_town'")).traffic).toBe('OFF');
  });

  it('gives no mark to the roads of a map saved before there was one', async () => {
    await seedSavedMap(db, 'old_city', { roads: [{ id: 4, x1: 0, z1: 0, x2: 10, z2: 0, width: 6 }] });
    await request(app).post('/api/maps/load/old_city').set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(await all(db, 'SELECT * FROM roads')).toEqual([{ id: 4, x1: 0, z1: 0, x2: 10, z2: 0, width: 6, joined: 0 }]);
  });
});

// ─── POST /api/maps/load — overpasses + water ─────────────────────────────────

describe('POST /api/maps/load/:name — overpasses and water', () => {
  it('clears existing overpasses before loading', async () => {
    await run(db, `INSERT INTO overpasses (points, height, width, ramp_length) VALUES ('[]', 8, 4, 20)`);
    await seedSavedMap(db, 'empty_map', {});

    await request(app)
      .post('/api/maps/load/empty_map')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    const overpasses = await all(db, 'SELECT * FROM overpasses');
    expect(overpasses).toHaveLength(0);
  });

  it('restores overpasses from the saved snapshot', async () => {
    await seedSavedMap(db, 'arch_city', {
      overpasses: [{ id: 5, points: '[{"x":0,"z":0}]', height: 12, width: 4, ramp_length: 30, pillar_spacing: 12 }],
    });

    await request(app)
      .post('/api/maps/load/arch_city')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    const overpasses = await all(db, 'SELECT * FROM overpasses');
    expect(overpasses).toHaveLength(1);
    expect(overpasses[0].height).toBe(12);
  });

  it('clears existing water bodies before loading', async () => {
    await run(db, `INSERT INTO water_bodies (points_json) VALUES ('[{"x":0,"z":0}]')`);
    await seedSavedMap(db, 'dry_map', {});

    await request(app)
      .post('/api/maps/load/dry_map')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    const water = await all(db, 'SELECT * FROM water_bodies');
    expect(water).toHaveLength(0);
  });

  it('restores water bodies from the saved snapshot', async () => {
    await seedSavedMap(db, 'wet_city', {
      waterBodies: [{ id: 3, points_json: '[{"x":10,"z":10}]', map_scale_multiplier: '[1]' }],
    });

    await request(app)
      .post('/api/maps/load/wet_city')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    const water = await all(db, 'SELECT * FROM water_bodies');
    expect(water).toHaveLength(1);
    expect(JSON.parse(water[0].points_json)[0].x).toBe(10);
  });

  it('loads overpasses and water from a snapshot with no overpasses_data column value (legacy)', async () => {
    await run(db, `INSERT INTO saved_maps (name, locations_data, districts_data, roads_data) VALUES ('legacy', '[]', '[]', '[]')`);

    const res = await request(app)
      .post('/api/maps/load/legacy')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    const overpasses = await all(db, 'SELECT * FROM overpasses');
    const water = await all(db, 'SELECT * FROM water_bodies');
    expect(overpasses).toHaveLength(0);
    expect(water).toHaveLength(0);
  });

  it('clears existing signs before loading a map', async () => {
    await run(db, `INSERT INTO signs (text, x, y, z, rotation_y, font_size, font_family) VALUES ('OLD', 0, 3, 0, 0, 24, 'monospace')`);
    await seedSavedMap(db, 'no_signs', {});

    await request(app)
      .post('/api/maps/load/no_signs')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    const signs = await all(db, 'SELECT * FROM signs');
    expect(signs).toHaveLength(0);
  });

  it('restores signs from the saved snapshot', async () => {
    await seedSavedMap(db, 'sign_city', {
      signs: [{ id: 7, text: 'NEON', x: 5, y: 3, z: 5, rotation_y: 0, font_size: 24, font_family: 'monospace', image_url: null, use_tv_filter: 0, lines: null, filter_intensity: 1.0 }],
    });

    await request(app)
      .post('/api/maps/load/sign_city')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    const signs = await all(db, 'SELECT * FROM signs');
    expect(signs).toHaveLength(1);
    expect(signs[0].text).toBe('NEON');
    expect(signs[0].x).toBe(5);
  });

  it('save snapshots include current signs', async () => {
    await run(db, `INSERT INTO signs (text, x, y, z, rotation_y, font_size, font_family) VALUES ('WELCOME', 10, 3, 0, 0, 24, 'monospace')`);

    await request(app)
      .post('/api/maps/save')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ name: 'with_signs' });

    const row = await get(db, `SELECT * FROM saved_maps WHERE name = 'with_signs'`);
    const savedSigns = JSON.parse(row.signs_data);
    expect(savedSigns).toHaveLength(1);
    expect(savedSigns[0].text).toBe('WELCOME');
  });
});

// ─── GET /api/maps ────────────────────────────────────────────────────────────

describe('GET /api/maps', () => {
  it('returns an empty array when no maps are saved', async () => {
    const res = await request(app).get('/api/maps');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('returns saved map names ordered by most recent first', async () => {
    await run(db, `INSERT INTO saved_maps (name, locations_data, districts_data, roads_data, timestamp) VALUES ('alpha', '[]', '[]', '[]', datetime('now', '-10 seconds'))`);
    await run(db, `INSERT INTO saved_maps (name, locations_data, districts_data, roads_data, timestamp) VALUES ('beta', '[]', '[]', '[]', datetime('now'))`);

    const res = await request(app).get('/api/maps');
    expect(res.status).toBe(200);
    expect(res.body[0].name).toBe('beta');
    expect(res.body[1].name).toBe('alpha');
  });

  it('does not expose locations_data in the listing', async () => {
    await seedSavedMap(db, 'secret', {});
    const res = await request(app).get('/api/maps');
    expect(res.body[0].locations_data).toBeUndefined();
  });
});

// ─── DELETE /api/maps/:id ─────────────────────────────────────────────────────

describe('DELETE /api/maps/:id', () => {
  it('returns 401 without a token', async () => {
    const res = await request(app).delete('/api/maps/1');
    expect(res.status).toBe(401);
  });

  it('deletes a saved map by id', async () => {
    const r = await seedSavedMap(db, 'to_delete', {});
    const res = await request(app)
      .delete(`/api/maps/${r.lastID}`)
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(res.status).toBe(200);
    const rows = await all(db, 'SELECT * FROM saved_maps');
    expect(rows).toHaveLength(0);
  });

  it('returns 200 even for a non-existent id (sqlite behaviour)', async () => {
    const res = await request(app)
      .delete('/api/maps/9999')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(res.status).toBe(200);
  });
});

// ─── active map name ──────────────────────────────────────────────────────────

// Nothing tracked which saved map was live before: loading replaced the world and
// forgot where it came from. Exports name their files after it.

const activeMapName = (db) =>
  get(db, `SELECT value FROM global_settings WHERE key = 'active_map_name'`);

describe('active map name', () => {
  it('is unset before any map is saved or loaded', async () => {
    expect(await activeMapName(db)).toBeUndefined();
  });

  it('is recorded when a map is saved', async () => {
    await insertLocation(db);
    await request(app)
      .post('/api/maps/save')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ name: 'NIGHT_CITY' });

    expect((await activeMapName(db))?.value).toBe('NIGHT_CITY');
  });

  it('is recorded when a map is loaded', async () => {
    await seedSavedMap(db, 'WATSON');
    await request(app)
      .post('/api/maps/load/WATSON')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect((await activeMapName(db))?.value).toBe('WATSON');
  });

  it('follows the most recent load', async () => {
    await seedSavedMap(db, 'WATSON');
    await seedSavedMap(db, 'PACIFICA');
    await request(app).post('/api/maps/load/WATSON').set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    await request(app).post('/api/maps/load/PACIFICA').set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect((await activeMapName(db))?.value).toBe('PACIFICA');
  });

  it('is cleared when the world is wiped', async () => {
    await seedSavedMap(db, 'WATSON');
    await request(app).post('/api/maps/load/WATSON').set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    await request(app).post('/api/maps/clear').set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(await activeMapName(db)).toBeUndefined();
  });

  it('is not set by a load that 404s', async () => {
    await request(app)
      .post('/api/maps/load/NO_SUCH_MAP')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(await activeMapName(db)).toBeUndefined();
  });
});

// ─── what everybody is told ───────────────────────────────────────────────────

describe('telling everybody about another map', () => {
  const listen = () => {
    const said = [];
    const app = express();
    app.use(express.json());
    app.use('/api/maps', mapsRouteFactory(db, { emit: (event) => said.push(event) }, { emitUpdate: (payload) => said.push(payload), recordAction: () => {} }));
    const post = (path) => request(app).post(path).set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    return { said, post };
  };

  it('says it is changing before it changes, and that it is another map when it is in place', async () => {
    await seedSavedMap(db, 'city_told', { locations: [{ id: 4, name: 'TOLD', x: 0, y: 0, z: 0, shape: 'box' }] });
    const { said, post } = listen();
    expect((await post('/api/maps/load/city_told')).status).toBe(200);
    expect(said.slice(0, 2)).toEqual(['mapChanging', { newMap: true }]);
  });

  it('says an emptied map is empty, with nothing to wait for', async () => {
    const { said, post } = listen();
    expect((await post('/api/maps/clear')).status).toBe(200);
    expect(said).toEqual([{ emptied: true }]);
  });

  it('says nothing of a map it does not have', async () => {
    const { said, post } = listen();
    expect((await post('/api/maps/load/no_such_city')).status).toBe(404);
    expect(said).toEqual([]);
  });
});
