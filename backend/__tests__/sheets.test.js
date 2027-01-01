import { describe, it, expect, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { makeTestDb, get, all, run } from './helpers/testDb.js';
import sheetsRouteFactory from '../routes/sheets.js';
import { TEMPLATES, filterPublicData, isValidSystem, getLinkedFields } from '../sheets/templates.js';

const ADMIN_TOKEN = jwt.sign(
  { id: 1, username: 'testadmin', role: 'admin', isTemporary: false },
  'test-secret'
);
// Secure-mode player token: passes authenticate but must NOT reach admin routes
const PLAYER_TOKEN = jwt.sign(
  { username: 'ghost', role: 'player' },
  'test-secret'
);

let db;
let app;
let emitted;

const makeApp = (database) => {
  const application = express();
  application.use(express.json());
  emitted = [];
  const io = { emit: (event, payload) => emitted.push({ event, payload }) };
  application.use('/api/sheets', sheetsRouteFactory(database, io));
  return application;
};

const insertSheet = (database, overrides = {}) => {
  const s = { username: 'GHOST', system: 'cyberpunk_red', data: '{}', is_npc: 0, npc_label: null, ...overrides };
  return run(database,
    `INSERT INTO character_sheets (username, system, data, is_npc, npc_label) VALUES (?, ?, ?, ?, ?)`,
    [s.username, s.system, s.data, s.is_npc, s.npc_label]
  );
};

const setSystem = (database, system) =>
  run(database, `INSERT INTO global_settings (key, value) VALUES ('game_system', ?)`, [system]);

beforeEach(async () => {
  db = await makeTestDb();
  app = makeApp(db);
});

// ─── Template metadata ────────────────────────────────────────────────────────

describe('sheet template metadata', () => {
  it('knows the shipped systems', () => {
    expect(isValidSystem('generic')).toBe(true);
    expect(isValidSystem('cyberpunk_red')).toBe(true);
    expect(isValidSystem('dnd_hombrew_9000')).toBe(false);
  });

  it('filterPublicData keeps only public fields', () => {
    const data = { name: 'VIPER', role: 'Rogue', description: 'Ghost of the grid', int: 8, sp_body: 11 };
    const filtered = filterPublicData('cyberpunk_red', data);
    expect(filtered).toEqual({ name: 'VIPER', role: 'Rogue', description: 'Ghost of the grid' });
  });

  it('filterPublicData never leaks combat fields even if listed public', () => {
    // Defensive: combatFields wins over publicFields by construction
    Object.values(TEMPLATES).forEach(meta => {
      meta.combatFields.forEach(f => {
        const filtered = filterPublicData(
          Object.keys(TEMPLATES).find(k => TEMPLATES[k] === meta),
          { [f]: 99 }
        );
        expect(filtered[f]).toBeUndefined();
      });
    });
  });

  it('filterPublicData tolerates string and object data', () => {
    expect(filterPublicData('cyberpunk_red', '{"name":"NYX"}')).toEqual({ name: 'NYX' });
    expect(filterPublicData('cyberpunk_red', null)).toEqual({});
  });

  it('declares hp/hp_max/cash as linked fields on every shipped system', () => {
    Object.keys(TEMPLATES).forEach(system => {
      const linked = getLinkedFields(system);
      expect(linked.hp).toBe('token_hp');
      expect(linked.hp_max).toBe('token_hp_max');
      expect(linked.cash).toBe('bank_balance');
    });
  });
});

// ─── GET /api/sheets/system ───────────────────────────────────────────────────

describe('GET /api/sheets/system', () => {
  it('returns the default system when unset', async () => {
    const res = await request(app).get('/api/sheets/system');
    expect(res.status).toBe(200);
    expect(res.body.system).toBe('generic');
    expect(res.body.systems.map(s => s.id)).toContain('cyberpunk_red');
  });

  it('returns the stored system', async () => {
    await setSystem(db, 'cyberpunk_red');
    const res = await request(app).get('/api/sheets/system');
    expect(res.body.system).toBe('cyberpunk_red');
  });
});

// ─── PUT /api/sheets/system ───────────────────────────────────────────────────

describe('PUT /api/sheets/system', () => {
  it('sets the system and emits gameSystemChanged', async () => {
    const res = await request(app)
      .put('/api/sheets/system')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ system: 'cyberpunk_red' });
    expect(res.status).toBe(200);
    const row = await get(db, `SELECT value FROM global_settings WHERE key = 'game_system'`);
    expect(row.value).toBe('cyberpunk_red');
    expect(emitted.some(e => e.event === 'gameSystemChanged' && e.payload.system === 'cyberpunk_red')).toBe(true);
    // Every screen redraws the map: its tokens, and which of a game's own shops each building is (8a7b3c1), go by the game.
    expect(emitted.some(e => e.event === 'dataUpdated' && e.payload.isRhombusOnly === true)).toBe(true);
  });

  it('rejects unknown systems', async () => {
    const res = await request(app)
      .put('/api/sheets/system')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ system: 'calvinball' });
    expect(res.status).toBe(400);
  });

  it('rejects unauthenticated calls', async () => {
    const res = await request(app).put('/api/sheets/system').send({ system: 'generic' });
    expect(res.status).toBe(401);
  });

  it('rejects secure-mode player tokens', async () => {
    const res = await request(app)
      .put('/api/sheets/system')
      .set('Authorization', `Bearer ${PLAYER_TOKEN}`)
      .send({ system: 'generic' });
    expect(res.status).toBe(403);
  });
});

// ─── GET /api/sheets ──────────────────────────────────────────────────────────

describe('GET /api/sheets (admin list)', () => {
  it('lists player and NPC sheets', async () => {
    await insertSheet(db, { username: 'GHOST' });
    await insertSheet(db, { username: 'admin', is_npc: 1, npc_label: 'Gang Member' });
    const res = await request(app)
      .get('/api/sheets')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    const npc = res.body.find(r => r.is_npc === 1);
    expect(npc.npc_label).toBe('Gang Member');
  });

  it('rejects player tokens', async () => {
    const res = await request(app)
      .get('/api/sheets')
      .set('Authorization', `Bearer ${PLAYER_TOKEN}`);
    expect(res.status).toBe(403);
  });
});

// ─── GET /api/sheets/user/:username ──────────────────────────────────────────

describe('GET /api/sheets/user/:username', () => {
  it('returns the full sheet including combat fields for admin', async () => {
    await setSystem(db, 'cyberpunk_red');
    await insertSheet(db, { username: 'GHOST', data: JSON.stringify({ name: 'GHOST', sp_body: 11 }) });
    const res = await request(app)
      .get('/api/sheets/user/GHOST')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(res.status).toBe(200);
    expect(res.body.data.sp_body).toBe(11);
  });

  it('carries the player\'s token for the vitals box in the GM\'s view, rounds left and all; null with none (8s3d2)', async () => {
    await setSystem(db, 'generic');
    await insertSheet(db, { username: 'GHOST', system: 'generic' });
    const get = () => request(app).get('/api/sheets/user/GHOST').set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect((await get()).body.token).toBeNull();
    await run(db, `INSERT INTO locations (name, x, y, z, shape, owner, hp_current, hp_max, conditions) VALUES ('GHOST', 0, 0, 0, 'rhombus', 'GHOST', 7, 12, '[{"id":"prone","left":2}]')`);
    expect((await get()).body.token).toMatchObject({ owner: 'GHOST', hp_current: 7, hp_max: 12, conditions: '[{"id":"prone","left":2}]' });
  });

  it('404s when the player has no sheet on the active system', async () => {
    await setSystem(db, 'generic');
    await insertSheet(db, { username: 'GHOST', system: 'cyberpunk_red' });
    const res = await request(app)
      .get('/api/sheets/user/GHOST')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(res.status).toBe(404);
  });
});

// ─── PUT /api/sheets/user/:username ──────────────────────────────────────────

describe('PUT /api/sheets/user/:username', () => {
  it('merges field patches and emits sheetUpdated', async () => {
    await setSystem(db, 'cyberpunk_red');
    await insertSheet(db, { username: 'GHOST', data: JSON.stringify({ name: 'GHOST', int: 5 }) });

    const res = await request(app)
      .put('/api/sheets/user/GHOST')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ fields: { int: 8, ref: 7 } });
    expect(res.status).toBe(200);

    const row = await get(db, `SELECT data FROM character_sheets WHERE username = 'GHOST'`);
    const data = JSON.parse(row.data);
    expect(data).toEqual({ name: 'GHOST', int: 8, ref: 7 });
    expect(emitted.some(e => e.event === 'sheetUpdated' && e.payload.username === 'GHOST')).toBe(true);
  });

  it('never stores linked fields (hp, cash) in the sheet JSON', async () => {
    await setSystem(db, 'cyberpunk_red');
    await insertSheet(db, { username: 'GHOST', data: JSON.stringify({ name: 'GHOST' }) });

    const res = await request(app)
      .put('/api/sheets/user/GHOST')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ fields: { hp: 12, hp_max: 40, cash: 9999, int: 6 } });
    expect(res.status).toBe(200);

    const row = await get(db, `SELECT data FROM character_sheets WHERE username = 'GHOST'`);
    const data = JSON.parse(row.data);
    expect(data).toEqual({ name: 'GHOST', int: 6 }); // hp/cash live on token & bank
  });

  it('rejects a missing fields object', async () => {
    const res = await request(app)
      .put('/api/sheets/user/GHOST')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({});
    expect(res.status).toBe(400);
  });

  it('rejects player tokens', async () => {
    const res = await request(app)
      .put('/api/sheets/user/GHOST')
      .set('Authorization', `Bearer ${PLAYER_TOKEN}`)
      .send({ fields: { int: 10 } });
    expect(res.status).toBe(403);
  });
});

// ─── DB constraints ───────────────────────────────────────────────────────────

describe('character_sheets constraints', () => {
  it('enforces one sheet per player per system', async () => {
    await insertSheet(db, { username: 'GHOST', system: 'cyberpunk_red' });
    await expect(insertSheet(db, { username: 'GHOST', system: 'cyberpunk_red' })).rejects.toThrow();
  });

  it('allows the same player on different systems', async () => {
    await insertSheet(db, { username: 'GHOST', system: 'cyberpunk_red' });
    await insertSheet(db, { username: 'GHOST', system: 'generic' });
    const rows = await all(db, `SELECT * FROM character_sheets WHERE username = 'GHOST'`);
    expect(rows).toHaveLength(2);
  });

  it('allows many NPC sheets under one owner', async () => {
    await insertSheet(db, { username: 'admin', system: 'cyberpunk_red', is_npc: 1, npc_label: 'Gang Member' });
    await insertSheet(db, { username: 'admin', system: 'cyberpunk_red', is_npc: 1, npc_label: 'Fixer' });
    const rows = await all(db, `SELECT * FROM character_sheets WHERE is_npc = 1`);
    expect(rows).toHaveLength(2);
  });
});

// ─── POST /api/sheets/portrait ────────────────────────────────────────────────

describe('POST /api/sheets/portrait', () => {
  it('rejects unauthenticated requests', async () => {
    const res = await request(app)
      .post('/api/sheets/portrait')
      .attach('portrait', Buffer.from('fake-img'), { filename: 'p.jpg', contentType: 'image/jpeg' });
    expect(res.status).toBe(401);
  });

  it('rejects unsupported file extension', async () => {
    await setSystem(db, 'cyberpunk_red');
    await insertSheet(db, { username: 'testadmin', system: 'cyberpunk_red' });
    const res = await request(app)
      .post('/api/sheets/portrait')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .attach('portrait', Buffer.from('fake-img'), { filename: 'p.exe', contentType: 'application/octet-stream' });
    expect(res.status).toBe(400);
  });

  it('admin uploads portrait for themselves and emits sheetUpdated', async () => {
    await setSystem(db, 'cyberpunk_red');
    await insertSheet(db, { username: 'testadmin', system: 'cyberpunk_red' });
    const res = await request(app)
      .post('/api/sheets/portrait')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .attach('portrait', Buffer.from('fake-png'), { filename: 'me.png', contentType: 'image/png' });
    expect(res.status).toBe(200);
    expect(res.body.portrait_url).toMatch(/^\/uploads\/portraits\/.+\.png$/);
    const evt = emitted.find(e => e.event === 'sheetUpdated');
    expect(evt?.payload.username).toBe('testadmin');
  });

  it('player token uploads own portrait', async () => {
    await setSystem(db, 'cyberpunk_red');
    await insertSheet(db, { username: 'ghost', system: 'cyberpunk_red' });
    const res = await request(app)
      .post('/api/sheets/portrait')
      .set('Authorization', `Bearer ${PLAYER_TOKEN}`)
      .attach('portrait', Buffer.from('fake-jpg'), { filename: 'me.jpg', contentType: 'image/jpeg' });
    expect(res.status).toBe(200);
    expect(res.body.portrait_url).toMatch(/^\/uploads\/portraits\/.+\.jpg$/);
    // The token list read again, which ID.EXE draws the picture from (2026-12-18).
    expect(emitted.map((e) => e.event)).toEqual(['sheetUpdated', 'dataUpdated']);
  });

  it('admin uploads portrait for a specific user via ?username=', async () => {
    await setSystem(db, 'cyberpunk_red');
    await insertSheet(db, { username: 'GHOST', system: 'cyberpunk_red' });
    const res = await request(app)
      .post('/api/sheets/portrait?username=GHOST')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .attach('portrait', Buffer.from('fake-webp'), { filename: 'ghost.webp', contentType: 'image/webp' });
    expect(res.status).toBe(200);
    const updated = await get(db, `SELECT portrait_url FROM character_sheets WHERE username = 'GHOST'`);
    expect(updated.portrait_url).toMatch(/\.webp$/);
  });

  it('admin uploads a portrait for an NPC via ?npc_id=', async () => {
    await setSystem(db, 'cyberpunk_red');
    const { lastID } = await run(db,
      `INSERT INTO character_sheets (username, system, data, is_npc, npc_label) VALUES ('testadmin', 'cyberpunk_red', '{}', 1, 'Gang Member')`);
    const res = await request(app)
      .post(`/api/sheets/portrait?npc_id=${lastID}`)
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .attach('portrait', Buffer.from('fake-png'), { filename: 'npc.png', contentType: 'image/png' });
    expect(res.status).toBe(200);
    const updated = await get(db, `SELECT portrait_url FROM character_sheets WHERE id = ?`, [lastID]);
    expect(updated.portrait_url).toMatch(/\.png$/);
    expect(emitted.map((e) => e.event)).toEqual(['dataUpdated', 'npcPictureChanged']);
  });

  it('an NPC\'s, on a token: its open token window told, as a stock headshot\'s is (2026-12-18)', async () => {
    await setSystem(db, 'cyberpunk_red');
    const { lastID } = await run(db, `INSERT INTO character_sheets (username, system, data, is_npc, npc_label) VALUES ('testadmin', 'cyberpunk_red', '{}', 1, 'Fixer')`);
    await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, ?)', [42, lastID]);
    emitted.length = 0;
    const res = await request(app).post(`/api/sheets/portrait?npc_id=${lastID}`).set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .attach('portrait', Buffer.from('fake-png-2'), { filename: 'npc.png', contentType: 'image/png' });
    expect(res.status).toBe(200);
    await vi.waitFor(() => expect(emitted.find((e) => e.event === 'npcLinkChanged')?.payload).toEqual({ location_id: 42, sheet_id: lastID }));
    expect(emitted.some((e) => e.event === 'dataUpdated')).toBe(true);
  });

  it('npc_id targeting 404s for a missing NPC', async () => {
    const res = await request(app)
      .post('/api/sheets/portrait?npc_id=99999')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .attach('portrait', Buffer.from('fake-png'), { filename: 'npc.png', contentType: 'image/png' });
    expect(res.status).toBe(404);
  });
});

// ─── Derived fields (Humanity → EMP) ─────────────────────────────────────────

describe('CP:R Humanity drives EMP', () => {
  it('admin PUT of humanity recomputes emp = floor(humanity/10)', async () => {
    await setSystem(db, 'cyberpunk_red');
    await insertSheet(db, { username: 'GHOST', system: 'cyberpunk_red', data: JSON.stringify({ emp: 7, emp_max: 7 }) });
    const res = await request(app)
      .put('/api/sheets/user/GHOST')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ fields: { humanity: 34 } });
    expect(res.status).toBe(200);
    const row = await get(db, `SELECT data FROM character_sheets WHERE username = 'GHOST'`);
    const data = JSON.parse(row.data);
    expect(data.humanity).toBe(34);
    expect(data.emp).toBe(3);
  });

  it('non-derived fields leave emp alone', async () => {
    await setSystem(db, 'cyberpunk_red');
    await insertSheet(db, { username: 'GHOST', system: 'cyberpunk_red', data: JSON.stringify({ emp: 7 }) });
    await request(app)
      .put('/api/sheets/user/GHOST')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ fields: { cool: 5 } });
    const row = await get(db, `SELECT data FROM character_sheets WHERE username = 'GHOST'`);
    expect(JSON.parse(row.data).emp).toBe(7);
  });
});

describe('GET /api/sheets/own', () => {
  it('returns the parsed sheet data for the authenticated player', async () => {
    await setSystem(db, 'shadowrun_6e');
    await insertSheet(db, { username: 'ghost', system: 'shadowrun_6e', data: JSON.stringify({ reaction: 5, intuition: 2 }) });
    const res = await request(app).get('/api/sheets/own').set('Authorization', `Bearer ${PLAYER_TOKEN}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ reaction: 5, intuition: 2 });
  });

  it('returns 404 when the player has no sheet on the active system', async () => {
    await setSystem(db, 'shadowrun_6e');
    await insertSheet(db, { username: 'ghost', system: 'cyberpunk_red', data: '{}' });
    const res = await request(app).get('/api/sheets/own').set('Authorization', `Bearer ${PLAYER_TOKEN}`);
    expect(res.status).toBe(404);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get('/api/sheets/own');
    expect(res.status).toBe(401);
  });

  it('does not return another player\'s sheet', async () => {
    await setSystem(db, 'shadowrun_6e');
    await insertSheet(db, { username: 'other_player', system: 'shadowrun_6e', data: JSON.stringify({ reaction: 9, intuition: 9 }) });
    const res = await request(app).get('/api/sheets/own').set('Authorization', `Bearer ${PLAYER_TOKEN}`);
    expect(res.status).toBe(404);
  });
});

describe('GET /api/sheets/stun/:location_id (SR6 stun track)', () => {
  it('returns the owner sheet stun for a player token; {} off-system', async () => {
    await setSystem(db, 'shadowrun_6e');
    await insertSheet(db, { username: 'GHOST', system: 'shadowrun_6e', data: JSON.stringify({ stun_current: 4, stun_monitor: 10 }) });
    const loc = await run(db, `INSERT INTO locations (name, x, y, z, shape, owner) VALUES ('GHOST', 0, 0, 0, 'rhombus', 'GHOST')`);
    const res = await request(app).get(`/api/sheets/stun/${loc.lastID}`);
    expect(res.body).toEqual({ stun_current: 4, stun_monitor: 10 });
  });

  it('returns the linked NPC sheet stun for an enemy token', async () => {
    await setSystem(db, 'shadowrun_6e');
    const npc = await insertSheet(db, { username: 'admin', system: 'shadowrun_6e', is_npc: 1, npc_label: 'Punk', data: JSON.stringify({ stun_current: 2, stun_monitor: 9 }) });
    const loc = await run(db, `INSERT INTO locations (name, x, y, z, shape) VALUES ('Punk', 0, 0, 0, 'enemy_rhombus')`);
    await run(db, `INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, ?)`, [loc.lastID, npc.lastID]);
    const res = await request(app).get(`/api/sheets/stun/${loc.lastID}`);
    expect(res.body).toEqual({ stun_current: 2, stun_monitor: 9 });
  });

  it('returns {} when the system is not SR6 or nothing backs the token', async () => {
    await setSystem(db, 'cyberpunk_red');
    const loc = await run(db, `INSERT INTO locations (name, x, y, z, shape, owner) VALUES ('GHOST', 0, 0, 0, 'rhombus', 'GHOST')`);
    expect((await request(app).get(`/api/sheets/stun/${loc.lastID}`)).body).toEqual({});
  });
});

// ─── concurrent writes at a real call site ────────────────────────────────────

/**
 * The helper's own tests prove the queue works. These prove a converted route uses it.
 *
 * Twenty-two writers were changed, and a passing suite only showed none of them broke —
 * not that any of them actually serialises now. That is the part worth pinning at the
 * level people meet it: two requests, arriving together, both landing.
 */
describe('two writers, one sheet, through the routes', () => {
  const patchAs = (fields) => request(app)
    .put('/api/sheets/user/GHOST')
    .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
    .send({ fields });

  beforeEach(async () => {
    await setSystem(db, 'cyberpunk_red');
    await insertSheet(db, {
      username: 'GHOST',
      data: JSON.stringify({ name: 'Ghost', luck: 5, body: 6, notes: 'keep me' }),
    });
  });

  it('keeps both edits when two admin patches land together', async () => {
    // The GM editing two fields from two places at once - or, in the real case, a GM
    // editing one field while the player edits another.
    await Promise.all([patchAs({ luck: 1 }), patchAs({ body: 9 })]);

    const row = await get(db, `SELECT data FROM character_sheets WHERE username = 'GHOST'`);
    const data = JSON.parse(row.data);
    expect(data.luck).toBe(1);
    expect(data.body).toBe(9);
    // And nothing either of them mentioned survives untouched.
    expect(data.notes).toBe('keep me');
    expect(data.name).toBe('Ghost');
  });

  it('does not lose an edit to a burst of them', async () => {
    const fields = ['a', 'b', 'c', 'd', 'e', 'f'];
    await Promise.all(fields.map((f, i) => patchAs({ [f]: i })));

    const row = await get(db, `SELECT data FROM character_sheets WHERE username = 'GHOST'`);
    const data = JSON.parse(row.data);
    fields.forEach((f, i) => expect(data[f], f).toBe(i));
    expect(data.notes).toBe('keep me');
  });

  it('rests every CWN sheet one System Strain down, players and NPCs, without discarding an edit made at the same moment', async () => {
    // Untested until 4f2b: 821dae0 wrote SR6's Edge here instead, and nothing noticed.
    await run(db, `DELETE FROM global_settings WHERE key = 'game_system'`);
    await setSystem(db, 'cities_without_number');
    await run(db, `UPDATE character_sheets SET system = 'cities_without_number', data = ? WHERE username = 'GHOST'`,
      [JSON.stringify({ name: 'Ghost', system_strain: 3, notes: 'keep me' })]);
    await insertSheet(db, { username: 'VEX', system: 'cities_without_number', data: JSON.stringify({ system_strain: 0 }) });
    await insertSheet(db, { username: 'GANGER', system: 'cities_without_number', data: JSON.stringify({ system_strain: 1 }), is_npc: 1, npc_label: 'Ganger' });
    await insertSheet(db, { username: 'JUNO', system: 'cyberpunk_red', data: JSON.stringify({ system_strain: 2 }) });

    const [rested] = await Promise.all([
      request(app).post('/api/sheets/cwn-rest').set('Authorization', `Bearer ${ADMIN_TOKEN}`),
      patchAs({ notes: 'edited mid-rest' }),
    ]);
    expect(rested.body).toEqual({ rested: 2 });

    const dataOf = async (username) => JSON.parse((await get(db, `SELECT data FROM character_sheets WHERE username = ?`, [username])).data);
    const ghost = await dataOf('GHOST');
    expect(ghost.system_strain).toBe(2);
    expect(ghost.notes).toBe('edited mid-rest');
    expect(ghost).not.toHaveProperty('edge');
    expect((await dataOf('GANGER')).system_strain).toBe(0);
    // No strain to recover, or another system's sheet: untouched.
    expect(await dataOf('VEX')).toEqual({ system_strain: 0 });
    expect(await dataOf('JUNO')).toEqual({ system_strain: 2 });
    // Only a player's own window is told; an NPC's has no player.
    expect(emitted.filter((e) => e.event === 'sheetUpdated').map((e) => e.payload.username)).toContain('GHOST');
    expect(emitted.filter((e) => e.event === 'sheetUpdated').map((e) => e.payload.username)).not.toContain('GANGER');
  });

  it('resets LUCK table-wide without discarding an edit made at the same moment', async () => {
    // The bulk reset scans every sheet, so it is the writer most likely to be holding a
    // stale copy by the time it reaches the last player.
    await run(db, `UPDATE character_sheets SET data = ? WHERE username = 'GHOST'`,
      [JSON.stringify({ name: 'Ghost', luck: 0, luck_max: 7, notes: 'keep me' })]);

    await Promise.all([
      request(app).post('/api/sheets/reset-luck').set('Authorization', `Bearer ${ADMIN_TOKEN}`),
      patchAs({ notes: 'edited mid-reset' }),
    ]);

    const row = await get(db, `SELECT data FROM character_sheets WHERE username = 'GHOST'`);
    const data = JSON.parse(row.data);
    expect(data.luck).toBe(7);
    expect(data.notes).toBe('edited mid-reset');
  });
});
