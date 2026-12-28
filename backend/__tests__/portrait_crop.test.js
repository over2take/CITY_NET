import { describe, it, expect, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { makeTestDb, get, all, run } from './helpers/testDb.js';
import sheetsRouteFactory from '../routes/sheets.js';
import locationsRouteFactory from '../routes/locations.js';
import { cleanCrop, cutOf, ringColor } from '../sheets/portraitCrop.js';
import { copyNpcs, listNpcs } from '../sheets/npcLibrary.js';
import { charactersOf, newCharacter, playCharacter, readPutAway } from '../sheets/characterLibrary.js';
import { listPlayerCharacters } from '../sheets/playerCharacters.js';

// CROP.EXE's answer (2026-12-27): whose they may set, what is kept of it, and that it goes wherever the picture goes and no further.

const sign = (who) => `Bearer ${jwt.sign(who, 'test-secret')}`;
const GM = sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false });
const VEX = sign({ username: 'vex', role: 'player' });
const KIT = sign({ username: 'kit', role: 'player' });
const CROP = { x: 0.5, y: 0.6, z: 1.25, line: 0, a: 1, open: true };
const FACE = '/uploads/portraits/vex.png';

let db;
let app;
let emitted;
const kept = async (who) => JSON.parse((await get(db, 'SELECT portrait_crop FROM character_sheets WHERE username = ? AND is_npc = 0', [who])).portrait_crop);
const put = (auth, crop = CROP, { of = FACE, query = '', cut = null, name = 'cut.png', keep = false } = {}) => {
  const ask = request(app).put(`/api/sheets/portrait-crop${query}`).set('Authorization', auth).field('of', of).field('crop', JSON.stringify(crop));
  if (keep) ask.field('keep_cut', '1');
  return cut ? ask.attach('cut', Buffer.from(cut), { filename: name, contentType: 'image/png' }) : ask;
};

beforeEach(async () => {
  db = await makeTestDb();
  emitted = [];
  const io = { emit: (event, payload) => emitted.push({ event, payload }) };
  app = express().use(express.json()).use('/api/sheets', sheetsRouteFactory(db, io)).use('/api/locations', locationsRouteFactory(db, io, { emitUpdate: () => {}, recordAction: () => {} }));
  await run(db, `INSERT INTO global_settings (key, value) VALUES ('game_system', 'cwn')`);
  for (const who of ['vex', 'kit']) await run(db, `INSERT INTO character_sheets (username, system, data, portrait_url) VALUES (?, 'cwn', '{"name":"X"}', ?)`, [who, `/uploads/portraits/${who}.png`]);
});

const npc = async (data = {}) => {
  const { lastID } = await run(db, `INSERT INTO character_sheets (username, system, data, is_npc, npc_label, portrait_url, portrait_crop) VALUES ('gm', 'cwn', ?, 1, 'Fixer', '/npc-headshots/1.png', ?)`,
    [JSON.stringify(data), JSON.stringify({ ...CROP, cut: '/uploads/portraits/face.png' })]);
  return lastID;
};
const token = async (shape, color, owner = null) => (await run(db, `INSERT INTO locations (name, x, y, z, shape, color, owner) VALUES ('T', 0, 0, 0, ?, ?, ?)`, [shape, color, owner])).lastID;

describe('a crop', () => {
  it('is held to its limits, rounded, and nothing else of what was sent is kept', () => {
    expect(cleanCrop(JSON.stringify({ ...CROP, x: -3, y: 9, z: 40, line: -9, a: 1.234567, cut: '/x.png', name: 'n' }))).toEqual({ x: 0, y: 1, z: 4, line: -1.4, a: 1.2346, open: true });
    expect(cleanCrop({ ...CROP, open: 'yes', z: 0.1, line: 5 })).toEqual({ ...CROP, z: 0.7, line: 1, open: false });
  });
  it('is none at all where a number is missing or isn\'t one', () => {
    for (const bad of [undefined, null, 'x', '{', '3', 7, {}, { ...CROP, x: '0.5' }, { ...CROP, z: null }, { ...CROP, a: Infinity }]) expect(cleanCrop(bad)).toBeNull();
  });
  it('names its cut-out file, and the ring its color', () => {
    expect([cutOf(null), cutOf('{'), cutOf('{}'), cutOf('{"cut":"/a.png"}')]).toEqual([null, null, null, '/a.png']);
    expect([null, { shape: 'rhombus', color: '#ff4fd8' }, { shape: 'rhombus' }, { shape: 'enemy_rhombus', color: '#fff' }, { shape: 'friendly_rhombus', color: '#fff' }].map((t) => ringColor(t)))
      .toEqual([null, '#ff4fd8', null, '#ff0000', '#00ccff']);
  });
});

describe('PUT /api/sheets/portrait-crop', () => {
  it('a player\'s own, whoever they name, and everyone told', async () => {
    const res = await put(VEX, CROP, { query: '?username=kit' });
    expect(res.status).toBe(200);
    expect(JSON.parse(res.body.portrait_crop)).toEqual(CROP);
    expect(await kept('vex')).toEqual(CROP);
    expect((await get(db, `SELECT portrait_crop FROM character_sheets WHERE username = 'kit'`)).portrait_crop).toBeNull();
    expect(emitted).toEqual([{ event: 'sheetUpdated', payload: { username: 'vex' } }, { event: 'dataUpdated', payload: {} }]);
  });
  it('never an NPC\'s by a player, who sets their own instead; the GM\'s, a player\'s or an NPC\'s, its token told', async () => {
    const id = await npc();
    const on = await token('enemy_rhombus', '#ffffff');
    await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, ?)', [on, id]);
    const was = (await get(db, 'SELECT portrait_crop FROM character_sheets WHERE id = ?', [id])).portrait_crop;
    expect((await put(VEX, CROP, { query: `?npc_id=${id}` })).status).toBe(200);
    expect((await get(db, 'SELECT portrait_crop FROM character_sheets WHERE id = ?', [id])).portrait_crop).toBe(was);
    emitted.length = 0;
    expect((await put(GM, { ...CROP, z: 2 }, { query: `?npc_id=${id}`, of: '/npc-headshots/1.png' })).status).toBe(200);
    expect(JSON.parse((await get(db, 'SELECT portrait_crop FROM character_sheets WHERE id = ?', [id])).portrait_crop)).toEqual({ ...CROP, z: 2 });
    await vi.waitFor(() => expect(emitted.map((e) => e.event).sort()).toEqual(['dataUpdated', 'npcLinkChanged', 'npcPictureChanged']));
    expect((await put(GM, { ...CROP, z: 3 }, { query: '?username=kit', of: '/uploads/portraits/kit.png' })).status).toBe(200);
    expect((await kept('kit')).z).toBe(3);
  });
  it('a cut-out one is a file of its own, kept when asked, gone when not, and never one a caller names', async () => {
    expect((await put(VEX, { ...CROP, cut: '/uploads/portraits/kit.png' })).status).toBe(200);
    expect(await kept('vex')).toEqual(CROP);
    await put(VEX, CROP, { cut: 'cut-1' });
    const { cut } = await kept('vex');
    expect(cut).toMatch(/^\/uploads\/portraits\/[0-9a-f]{64}\.png$/);
    await put(VEX, { ...CROP, z: 2 }, { keep: true });
    expect(await kept('vex')).toEqual({ ...CROP, z: 2, cut });
    await put(VEX);
    expect(await kept('vex')).toEqual(CROP);
    expect((await get(db, `SELECT portrait_url FROM character_sheets WHERE username = 'vex'`)).portrait_url).toBe(FACE);
  });
  it('refused: signed out, no crop, another kind of file, no picture, a picture changed since', async () => {
    expect((await request(app).put('/api/sheets/portrait-crop').send({})).status).toBe(401);
    expect((await put(VEX, { x: 1 })).status).toBe(400);
    expect((await put(VEX, CROP, { cut: 'x', name: 'cut.jpg' })).status).toBe(400);
    expect(await put(VEX, CROP, { of: '/uploads/portraits/old.png' })).toMatchObject({ status: 409, body: { error: 'THE PICTURE HAS CHANGED SINCE. OPEN CROP AGAIN' } });
    expect((await get(db, `SELECT portrait_crop FROM character_sheets WHERE username = 'vex'`)).portrait_crop).toBeNull();
    await run(db, `UPDATE character_sheets SET portrait_url = NULL WHERE username = 'kit'`);
    expect(await put(KIT)).toMatchObject({ status: 404, body: { error: 'THEY HAVE NO PICTURE' } });
    expect((await put(GM, CROP, { query: '?npc_id=999' })).status).toBe(404);
  });
});

describe('GET /api/sheets/portrait-crop', () => {
  const read = async (auth, query = '') => (await request(app).get(`/api/sheets/portrait-crop${query}`).set('Authorization', auth)).body;
  it('the picture, its crop and the token\'s own color: a player\'s in the city first', async () => {
    expect(await read(VEX)).toEqual({ portrait_url: FACE, portrait_crop: null, ring: null, color: null });
    const inside = await token('rhombus', '#111111', 'vex');
    await run(db, 'UPDATE locations SET battle_map_id = 7 WHERE id = ?', [inside]);
    await token('rhombus', '#ff4fd8', 'vex');
    await token('rhombus', '#222222', 'kit');
    await put(VEX);
    const mine = await read(VEX, '?username=kit');
    expect(mine).toMatchObject({ portrait_url: FACE, color: '#ff4fd8' });
    expect(JSON.parse(mine.portrait_crop)).toEqual(CROP);
    expect((await read(GM, '?username=kit')).color).toBe('#222222');
  });
  it('an NPC\'s for the GM alone, its ring its side\'s', async () => {
    const id = await npc();
    await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, ?)', [await token('friendly_rhombus', '#ffffff'), id]);
    expect(await read(GM, `?npc_id=${id}`)).toMatchObject({ portrait_url: '/npc-headshots/1.png', color: '#00ccff' });
    expect((await read(VEX, `?npc_id=${id}`)).portrait_url).toBe(FACE);
  });
});

describe('a crop goes where its picture goes', () => {
  it('and a new picture starts with none, uploaded or a stock headshot', async () => {
    const clear = async (send) => { await put(VEX); expect((await send).status).toBe(200); return (await get(db, `SELECT portrait_crop FROM character_sheets WHERE username = 'vex'`)).portrait_crop; };
    expect(await clear(request(app).post('/api/sheets/portrait').set('Authorization', VEX).attach('portrait', Buffer.from('n'), { filename: 'n.png', contentType: 'image/png' }))).toBeNull();
    await run(db, `UPDATE character_sheets SET portrait_url = ? WHERE username = 'vex'`, [FACE]);
    expect(await clear(request(app).post('/api/sheets/portrait-url').set('Authorization', GM).send({ username: 'vex', url: '/npc-headshots/1.png' }))).toBeNull();
    const [a, b] = [await npc(), await npc()];
    const crop = async (id) => (await get(db, 'SELECT portrait_crop FROM character_sheets WHERE id = ?', [id])).portrait_crop;
    await request(app).post(`/api/sheets/portrait?npc_id=${a}`).set('Authorization', GM).attach('portrait', Buffer.from('n'), { filename: 'n.png', contentType: 'image/png' });
    await request(app).post('/api/sheets/portrait-url').set('Authorization', GM).send({ npc_id: b, url: '/npc-headshots/2.png' });
    expect([await crop(a), await crop(b)]).toEqual([null, null]);
  });
  it('to the map, but never a silhouetted NPC\'s to a player: the cut-out one is their face too', async () => {
    const [shown, hidden] = [await npc(), await npc({ portrait_shadow_filter: 1 })];
    const on = [await token('enemy_rhombus', '#fff'), await token('enemy_rhombus', '#fff')];
    await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, ?), (?, ?)', [on[0], shown, on[1], hidden]);
    const mine = await token('rhombus', '#fff', 'vex');
    await token('rhombus', '#fff', 'kit');
    await put(VEX);
    const seen = async (auth) => {
      const rows = (await request(app).get('/api/locations').set('Authorization', auth)).body;
      const card = async (id) => (await request(app).get(`/api/sheets/npcs/link-public/${id}`).set('Authorization', auth)).body;
      return [...on, mine].map((id) => !!rows.find((r) => r.id === id).portrait_crop).concat(!!(await card(on[0])).portrait_crop, !!(await card(on[1])).portrait_crop);
    };
    expect(await seen(GM)).toEqual([true, true, true, true, true]);
    expect(await seen(VEX)).toEqual([true, false, true, true, false]);
    expect((await request(app).get('/api/locations').set('Authorization', KIT)).body.find((r) => r.owner === 'kit').portrait_crop).toBeNull();
    expect((await request(app).get(`/api/sheets/npcs/link/${on[1]}`).set('Authorization', GM)).body.portrait_crop).toBeTruthy();
  });
  it('into the NPC library and a copy, and with a character put away and played again', async () => {
    const id = await npc();
    const { made } = await copyNpcs(db, 'cwn', [id], null, 'gm');
    const rows = await listNpcs(db, 'cwn');
    expect(rows.map((r) => JSON.parse(r.portrait_crop).cut)).toEqual(['/uploads/portraits/face.png', '/uploads/portraits/face.png']);
    expect(rows.some((r) => r.id === made[0].id)).toBe(true);
    await put(VEX);
    const [{ id: first }] = await charactersOf(db, { system: 'cwn', username: 'vex' });
    const io = { emit: () => {} };
    const { id: second } = await newCharacter(db, io, { system: 'cwn', username: 'vex', gm: true });
    const crops = async () => Object.fromEntries((await charactersOf(db, { system: 'cwn', username: 'vex' })).map((c) => [c.id, c.crop && JSON.parse(c.crop)]));
    expect(await crops()).toEqual({ [first]: CROP, [second]: null });
    expect((await listPlayerCharacters(db, 'cwn')).filter((c) => c.portrait_crop).map((c) => c.id)).toEqual([first]);
    expect(JSON.parse((await readPutAway(db, { system: 'cwn', id: first })).portrait_crop)).toEqual(CROP);
    expect((await playCharacter(db, io, { system: 'cwn', username: 'vex', id: first, gm: true })).ok).toBe(true);
    expect(await kept('vex')).toEqual(CROP);
    expect((await all(db, 'SELECT portrait_crop FROM put_away_characters')).map((r) => r.portrait_crop)).toEqual([null]);
  });
});
