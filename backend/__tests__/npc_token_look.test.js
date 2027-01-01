import { describe, it, expect, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { makeTestDb, get, run } from './helpers/testDb.js';
import sheetsRouteFactory from '../routes/sheets.js';
import locationsRouteFactory from '../routes/locations.js';
import { cleanColor } from '../sheets/tokenRing.js';
import { ringColor } from '../sheets/portraitCrop.js';
import { copyNpcs } from '../sheets/npcLibrary.js';
import { turnIntoNpcs } from '../sheets/playerCharacters.js';
import { tokensOf } from '../sheets/npcHealth.js';

// How an NPC looks on the map is the GM's (the user, 2026-12-27): its ring and color on its sheet, so all its tokens and its copies have them, its
// face held back from players while SHADOW is on; and every map told when any of it changes.

const sign = (who) => `Bearer ${jwt.sign(who, 'test-secret')}`;
const GM = sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false });
const VEX = sign({ username: 'vex', role: 'player' });
const TOLD = [{ event: 'dataUpdated', payload: { isRhombusOnly: true } }];

let db;
let app;
let emitted;
let npc;
const tokens = [];
const color = (auth, sent, id = npc) => request(app).put(`/api/sheets/npcs/${id}/token-color`).set('Authorization', auth).send({ color: sent });
const kept = async (id = npc) => get(db, 'SELECT token_ring, token_color, portrait_crop FROM character_sheets WHERE id = ?', [id]);
const onMap = async (auth) => { const rows = (await request(app).get('/api/locations').set('Authorization', auth)).body; return tokens.map((id) => rows.find((r) => r.id === id)); };
/** What everyone's maps were told by it, windows left out. */
const tells = async (send) => { emitted = []; expect((await send).status).toBe(200); return emitted.filter((e) => e.event === 'dataUpdated'); };

beforeEach(async () => {
  db = await makeTestDb();
  emitted = [];
  const io = { emit: (event, payload) => emitted.push({ event, payload }) };
  app = express().use(express.json()).use('/api/sheets', sheetsRouteFactory(db, io)).use('/api/locations', locationsRouteFactory(db, io, { emitUpdate: () => {}, recordAction: () => {} }));
  await run(db, "INSERT INTO global_settings (key, value) VALUES ('game_system', 'cwn')");
  npc = (await run(db, "INSERT INTO character_sheets (username, system, data, is_npc, npc_label, portrait_url) VALUES ('gm', 'cwn', '{\"name\":\"Rex\"}', 1, 'Rex', '/r.png')")).lastID;
  tokens.length = 0;
  // An enemy and a friendly from one sheet, and one with none.
  for (const [shape, linked] of [['enemy_rhombus', true], ['friendly_rhombus', true], ['enemy_rhombus', false]]) {
    const { lastID } = await run(db, "INSERT INTO locations (name, x, y, z, shape, color) VALUES ('Rex', 0, 0, 0, ?, 'var(--danger)')", [shape]);
    tokens.push(lastID);
    if (linked) await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, ?)', [lastID, npc]);
  }
});

describe('an NPC\'s color', () => {
  it('is one a color box sends', () => {
    expect(['#ff8800', '#FF8800', '#f80', 'red', 'var(--danger)', '#ff8800;', '', null, undefined, 5].map(cleanColor)).toEqual(['#ff8800', '#ff8800', ...Array(8).fill(null)]);
  });
  it('is the GM\'s to set and to put back, everyone told; no player\'s', async () => {
    expect(await tells(color(GM, '#8800FF'))).toEqual(TOLD);
    expect((await kept()).token_color).toBe('#8800ff');
    expect((await color(GM, '#00ff88')).body).toEqual({ color: '#00ff88' });
    emitted = [];
    expect((await color(VEX, '#ffffff')).status).toBeGreaterThanOrEqual(401);
    for (const bad of ['red', undefined, 7, '']) expect((await color(GM, bad)).status).toBe(400);
    expect((await color(GM, '#ffffff', 999)).status).toBe(404);
    const player = (await run(db, "INSERT INTO character_sheets (username, system, data) VALUES ('vex', 'cwn', '{}')")).lastID;
    expect((await color(GM, '#ffffff', player)).status).toBe(404);
    expect([(await kept()).token_color, (await kept(player)).token_color, emitted]).toEqual(['#00ff88', null, []]);
    expect((await color(GM, null)).body).toEqual({ color: null });
    expect((await kept()).token_color).toBeNull();
  });
  it('is in CROP.EXE, before its side\'s, and in the log', async () => {
    const crop = async () => (await request(app).get(`/api/sheets/portrait-crop?npc_id=${npc}`).set('Authorization', GM)).body.color;
    expect([await crop(), (await tokensOf(db, npc)).map((t) => t.color)]).toEqual(['#ff0000', ['var(--danger)', 'var(--danger)']]);
    await color(GM, '#8800ff');
    expect([await crop(), (await tokensOf(db, npc)).map((t) => t.color)]).toEqual(['#8800ff', ['#8800ff', '#8800ff']]);
    expect([ringColor(null, '#8800ff'), ringColor(null)]).toEqual(['#8800ff', null]);
  });
});

describe('on the map', () => {
  it('its ring and color are on all of its tokens, for everyone, and on no other', async () => {
    await color(GM, '#8800ff');
    await request(app).put(`/api/sheets/token-ring?npc_id=${npc}`).set('Authorization', GM).send({ ring: 'runes' });
    for (const who of [GM, VEX]) expect((await onMap(who)).map((r) => [r.token_ring, r.token_color])).toEqual([['runes', '#8800ff'], ['runes', '#8800ff'], [null, null]]);
  });
  it('its face too, but with SHADOW on no player is sent it, and every map is told at once', async () => {
    const faces = async (who) => (await onMap(who)).map((r) => r.portrait_url);
    expect(await faces(VEX)).toEqual(['/r.png', '/r.png', null]);
    const field = (fields) => request(app).put(`/api/sheets/npcs/${npc}?location_id=${tokens[0]}`).set('Authorization', GM).send({ fields });
    expect(await tells(field({ portrait_shadow_filter: 1 }))).toEqual(TOLD);
    expect([await faces(VEX), await faces(GM)]).toEqual([[null, null, null], ['/r.png', '/r.png', null]]);
    expect((await onMap(VEX))[0].portrait_shadow_filter).toBe(1);
    expect(await tells(field({ notes: 'x' }))).toEqual([]);
  });
  it('told as a sheet is put on a token, taken off it, or deleted', async () => {
    const link = `/api/sheets/npcs/${npc}/link`;
    expect(await tells(request(app).post(link).set('Authorization', GM).send({ location_id: tokens[2] }))).toEqual(TOLD);
    expect((await onMap(VEX))[2].portrait_url).toBe('/r.png');
    expect(await tells(request(app).delete(`${link}/${tokens[2]}`).set('Authorization', GM))).toEqual(TOLD);
    expect(await tells(request(app).delete(`/api/sheets/npcs/${npc}`).set('Authorization', GM))).toEqual(TOLD);
    expect((await onMap(GM)).map((r) => r.portrait_url)).toEqual([null, null, null]);
  });
});

describe('copies', () => {
  it('of an NPC have its ring and color; of a player\'s character its ring, the color its side\'s', async () => {
    await run(db, "UPDATE character_sheets SET token_ring = 'stars', token_color = '#8800ff' WHERE id = ?", [npc]);
    const { made: [copy] } = await copyNpcs(db, 'cwn', [npc], null, 'gm');
    expect(await kept(copy.id)).toMatchObject({ token_ring: 'stars', token_color: '#8800ff' });
    const player = (await run(db, "INSERT INTO character_sheets (username, system, data, token_ring) VALUES ('vex', 'cwn', '{\"name\":\"Vex\"}', 'radar')")).lastID;
    const { made: [turned] } = await turnIntoNpcs(db, 'cwn', [player], { folder: null, header_id: null }, 'gm');
    expect(await kept(turned.id)).toMatchObject({ token_ring: 'radar', token_color: null });
  });
});
