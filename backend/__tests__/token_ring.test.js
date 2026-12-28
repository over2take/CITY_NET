import { describe, it, expect, beforeEach } from 'vitest';
import express from 'express';
import fs from 'fs';
import path from 'path';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { makeTestDb, get, run } from './helpers/testDb.js';
import sheetsRouteFactory from '../routes/sheets.js';
import locationsRouteFactory from '../routes/locations.js';
import { RINGS, cleanRing } from '../sheets/tokenRing.js';
import { charactersOf, newCharacter, playCharacter } from '../sheets/characterLibrary.js';

// The ring of a photo token (2026-12-27): whose they may pick, that it stays with the character, and that the map gets it.

const sign = (who) => `Bearer ${jwt.sign(who, 'test-secret')}`;
const GM = sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false });
const VEX = sign({ username: 'vex', role: 'player' });
const ZED = sign({ username: 'zed', role: 'player' });

let db;
let app;
let emitted;
const kept = async (who, system = 'cwn') => (await get(db, 'SELECT token_ring FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0', [who, system])).token_ring;
const put = (auth, ring, query = '') => request(app).put(`/api/sheets/token-ring${query}`).set('Authorization', auth).send({ ring });
const read = async (auth, query = '') => (await request(app).get(`/api/sheets/token-ring${query}`).set('Authorization', auth)).body;

beforeEach(async () => {
  db = await makeTestDb();
  emitted = [];
  const io = { emit: (event, payload) => emitted.push({ event, payload }) };
  app = express().use(express.json()).use('/api/sheets', sheetsRouteFactory(db, io)).use('/api/locations', locationsRouteFactory(db, io, { emitUpdate: () => {}, recordAction: () => {} }));
  await run(db, "INSERT INTO global_settings (key, value) VALUES ('game_system', 'cwn')");
  for (const who of ['vex', 'kit']) await run(db, `INSERT INTO character_sheets (username, system, data) VALUES (?, 'cwn', '{"name":"X"}')`, [who]);
  // Vex's character in another game, which is not the one played.
  await run(db, "INSERT INTO character_sheets (username, system, data, token_ring) VALUES ('vex', 'dnd5e', '{}', 'stars')");
});

describe('a ring', () => {
  it('is one of the list, which is the map\'s own', () => {
    expect(['plain', 'runes', 'nope', '', null, undefined, {}, 'PLAIN'].map(cleanRing)).toEqual(['plain', 'runes', null, null, null, null, null, null]);
    const drawn = fs.readFileSync(path.join(__dirname, '..', '..', 'frontend', 'src', 'utils', 'ringPatterns.ts'), 'utf8');
    expect([...drawn.matchAll(/\{ id: '(\w+)', name: '/g)].map((m) => m[1])).toEqual(RINGS);
  });
});

describe('/api/sheets/token-ring', () => {
  it('a player\'s own, in the game played, whoever they name; everyone told', async () => {
    expect(await read(VEX)).toEqual({ ring: null });
    const res = await put(VEX, 'hazard', '?username=kit');
    expect([res.status, res.body]).toEqual([200, { ring: 'hazard' }]);
    expect([await kept('vex'), await kept('vex', 'dnd5e'), await kept('kit')]).toEqual(['hazard', 'stars', null]);
    expect(emitted).toEqual([{ event: 'dataUpdated', payload: { isRhombusOnly: true } }]);
    expect(await read(VEX, '?username=kit')).toEqual({ ring: 'hazard' });
  });
  it('any player\'s for the GM, and any NPC\'s, which no player can set', async () => {
    expect((await put(GM, 'neon', '?username=kit')).status).toBe(200);
    expect(await kept('kit')).toBe('neon');
    expect(await read(GM, '?username=kit')).toEqual({ ring: 'neon' });
    const { lastID } = await run(db, "INSERT INTO character_sheets (username, system, data, is_npc) VALUES ('gm', 'cwn', '{}', 1)");
    const npcs = async () => (await get(db, 'SELECT token_ring FROM character_sheets WHERE id = ?', [lastID])).token_ring;
    expect((await put(VEX, 'neon', `?npc_id=${lastID}`)).status).toBe(200);
    expect([await npcs(), await kept('vex')]).toEqual([null, 'neon']);
    expect((await put(GM, 'runes', `?npc_id=${lastID}`)).body).toEqual({ ring: 'runes' });
    expect([await npcs(), await read(GM, `?npc_id=${lastID}`)]).toEqual(['runes', { ring: 'runes' }]);
    expect(await put(GM, 'runes', '?npc_id=999')).toMatchObject({ status: 404, body: { error: 'NPC not found' } });
  });
  it('refused: signed out, no such ring, and no sheet yet, which reads as none', async () => {
    expect((await request(app).put('/api/sheets/token-ring').send({ ring: 'neon' })).status).toBe(401);
    expect((await request(app).get('/api/sheets/token-ring')).status).toBe(401);
    for (const bad of ['nope', null, undefined, 3]) expect((await put(VEX, bad)).status).toBe(400);
    expect(await put(ZED, 'neon')).toMatchObject({ status: 404, body: { error: 'OPEN YOUR CHARACTER SHEET ONCE FIRST' } });
    expect(await read(ZED)).toEqual({ ring: null });
    expect([await kept('vex'), emitted]).toEqual([null, []]);
  });
});

describe('where it goes', () => {
  it('to their token on the map, picture or none, and to no other kind of token', async () => {
    const token = async (shape, owner) => (await run(db, "INSERT INTO locations (name, x, y, z, shape, color, owner) VALUES ('T', 0, 0, 0, ?, '#fff', ?)", [shape, owner])).lastID;
    const [mine, theirs, box] = [await token('rhombus', 'vex'), await token('rhombus', 'kit'), await token('box', 'vex')];
    await put(VEX, 'radar');
    const rows = (await request(app).get('/api/locations').set('Authorization', VEX)).body;
    const at = (id) => rows.find((r) => r.id === id);
    expect([mine, theirs, box].map((id) => at(id).token_ring)).toEqual(['radar', null, null]);
    expect(at(mine).portrait_url).toBeNull();
    await run(db, "UPDATE character_sheets SET portrait_url = '/v.png' WHERE username = 'vex' AND system = 'cwn'");
    expect((await request(app).get('/api/locations').set('Authorization', VEX)).body.find((r) => r.id === mine)).toMatchObject({ portrait_url: '/v.png', token_ring: 'radar' });
  });
  it('to CROP.EXE with the picture', async () => {
    await run(db, "UPDATE character_sheets SET portrait_url = '/v.png' WHERE username = 'vex' AND system = 'cwn'");
    await put(VEX, 'embers');
    expect((await request(app).get('/api/sheets/portrait-crop').set('Authorization', VEX)).body.ring).toBe('embers');
  });
  it('away with a character put away and back when they are played again; a new one has none', async () => {
    await put(VEX, 'glitch');
    const io = { emit: () => {} };
    const [{ id: first }] = await charactersOf(db, { system: 'cwn', username: 'vex' });
    await newCharacter(db, io, { system: 'cwn', username: 'vex', gm: true });
    expect(await kept('vex')).toBeNull();
    expect((await get(db, 'SELECT token_ring FROM put_away_characters WHERE id = ?', [first])).token_ring).toBe('glitch');
    await playCharacter(db, io, { system: 'cwn', username: 'vex', id: first, gm: true });
    expect(await kept('vex')).toBe('glitch');
  });
});
