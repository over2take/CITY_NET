/**
 * A person's own settings, on their account (6c4b3a): the dice tray's ROLL or LANDED to begin
 * with, so it follows them to any computer. Players and the GM each have their own; anyone signed
 * in reads and changes only theirs; only known settings, each one of its choices, are kept.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { makeTestDb, all } from './helpers/testDb.js';

process.env.JWT_SECRET = 'test-secret';
const require_ = createRequire(import.meta.url);
const express = require_('express');
const request = require_('supertest');
const meRoute = require_('../routes/me.js');
const { elevatedUsers } = require_('../middleware/auth');
const { SETTINGS, accountOf, problemWith } = require_('../accounts/settings');

const BACKEND = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const sign = (payload) => `Bearer ${jwt.sign(payload, 'test-secret')}`;
const GM = sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false });
const KES = sign({ username: 'kes', role: 'player' });
const ROOK = sign({ username: 'rook', role: 'player' });

let db;
let app;
beforeEach(async () => {
  db = await makeTestDb();
  app = express();
  app.use(express.json());
  app.use('/api/me', meRoute(db));
  elevatedUsers.clear();
});

describe('your settings', () => {
  it('start as each setting starts: the dice tray rolls, and its bell is on', async () => {
    const res = await request(app).get('/api/me/settings').set('Authorization', KES);
    expect([res.status, res.body]).toEqual([200, { trayMotion: 'roll', trayNotify: 'on', theme: null, font: null, textSize: null, tokenAnimation: null }]);
    expect(SETTINGS.trayMotion).toEqual({ choices: ['roll', 'landed'], start: 'roll' });
    expect(SETTINGS.trayNotify).toEqual({ choices: ['on', 'off'], start: 'on' });
    // The theme (2026-12-12): none until one is picked, so the browser's own stands.
    expect(SETTINGS.theme).toEqual({ choices: ['classic', 'vaporwave', 'cyberpunk', 'crimson', 'ocean', 'solar', 'monochrome'], start: null });
  });

  it('keep the tray\'s bell apart from its motion (6c4g)', async () => {
    const put = await request(app).put('/api/me/settings').set('Authorization', KES).send({ trayNotify: 'off' });
    expect([put.status, put.body]).toEqual([200, { trayMotion: 'roll', trayNotify: 'off', theme: null, font: null, textSize: null, tokenAnimation: null }]);
    await request(app).put('/api/me/settings').set('Authorization', KES).send({ trayMotion: 'landed' });
    expect((await request(app).get('/api/me/settings').set('Authorization', KES)).body).toEqual({ trayMotion: 'landed', trayNotify: 'off', theme: null, font: null, textSize: null, tokenAnimation: null });
    const res = await request(app).put('/api/me/settings').set('Authorization', KES).send({ trayNotify: 'quiet' });
    expect([res.status, res.body.error]).toEqual([400, 'trayNotify is one of on, off']);
  });

  it('keep a TEXT SIZE, none until one is picked; never one the app hasn\'t (2026-12-18)', async () => {
    const { TEXT_SIZES } = require_('../accounts/settings');
    // The frontend's sheets/textSize.ts SIZE_IDS, word for word.
    expect(TEXT_SIZES).toEqual(['0.9', '1', '1.1', '1.25', '1.5']);
    const put = await request(app).put('/api/me/settings').set('Authorization', KES).send({ textSize: '1.25' });
    expect([put.status, put.body.textSize]).toEqual([200, '1.25']);
    const bad = await request(app).put('/api/me/settings').set('Authorization', KES).send({ textSize: '3' });
    expect([bad.status, bad.body.error]).toEqual([400, 'textSize is one of 0.9, 1, 1.1, 1.25, 1.5']);
    expect((await request(app).get('/api/me/settings').set('Authorization', KES)).body.textSize).toBe('1.25');
  });

  it('keep TOKEN ANIMATION, none until ON or OFF is picked (2026-12-27)', async () => {
    for (const tokenAnimation of ['off', 'on']) {
      expect((await request(app).put('/api/me/settings').set('Authorization', KES).send({ tokenAnimation })).status).toBe(200);
      expect((await request(app).get('/api/me/settings').set('Authorization', KES)).body.tokenAnimation).toBe(tokenAnimation);
    }
    expect((await request(app).put('/api/me/settings').set('Authorization', KES).send({ tokenAnimation: 'slow' })).status).toBe(400);
  });

  it('keep a FONT, none until one is picked; never one the app hasn\'t (2026-12-18)', async () => {
    const { FONTS } = require_('../accounts/settings');
    // The frontend's sheets/userFonts.ts FONT_IDS, word for word.
    expect(FONTS).toEqual(['theme', 'plain', 'readable', 'dyslexic', 'arial', 'verdana', 'tahoma', 'trebuchet', 'georgia', 'times', 'segoe', 'calibri', 'consolas', 'lucida', 'comic', 'helvetica']);
    const put = await request(app).put('/api/me/settings').set('Authorization', KES).send({ font: 'dyslexic' });
    expect([put.status, put.body.font]).toEqual([200, 'dyslexic']);
    expect((await request(app).get('/api/me/settings').set('Authorization', KES)).body.font).toBe('dyslexic');
    const bad = await request(app).put('/api/me/settings').set('Authorization', KES).send({ font: 'Wingdings' });
    expect([bad.status, bad.body.error]).toEqual([400, `font is one of ${FONTS.join(', ')}`]);
    expect((await request(app).get('/api/me/settings').set('Authorization', KES)).body.font).toBe('dyslexic');
  });

  it('keep a theme picked in the game, the GM\'s as a player\'s; never one the app hasn\'t (2026-12-12)', async () => {
    await request(app).put('/api/me/settings').set('Authorization', KES).send({ theme: 'ocean' }).expect(200);
    await request(app).put('/api/me/settings').set('Authorization', GM).send({ theme: 'solar' }).expect(200);
    expect((await request(app).get('/api/me/settings').set('Authorization', KES)).body.theme).toBe('ocean');
    expect((await request(app).get('/api/me/settings').set('Authorization', GM)).body.theme).toBe('solar');
    const bad = await request(app).put('/api/me/settings').set('Authorization', KES).send({ theme: 'hotdog-stand' });
    expect(bad.status).toBe(400);
    expect((await request(app).get('/api/me/settings').set('Authorization', KES)).body.theme).toBe('ocean');
  });

  it('are kept on your account, and read back as you left them', async () => {
    const put = await request(app).put('/api/me/settings').set('Authorization', KES).send({ trayMotion: 'landed' });
    expect([put.status, put.body]).toEqual([200, { trayMotion: 'landed', trayNotify: 'on', theme: null, font: null, textSize: null, tokenAnimation: null }]);
    expect((await request(app).get('/api/me/settings').set('Authorization', KES)).body).toEqual({ trayMotion: 'landed', trayNotify: 'on', theme: null, font: null, textSize: null, tokenAnimation: null });
    await request(app).put('/api/me/settings').set('Authorization', KES).send({ trayMotion: 'roll' });
    expect((await request(app).get('/api/me/settings').set('Authorization', KES)).body).toEqual({ trayMotion: 'roll', trayNotify: 'on', theme: null, font: null, textSize: null, tokenAnimation: null });
    expect(await all(db, 'SELECT kind, username, key, value FROM account_settings')).toEqual([{ kind: 'player', username: 'kes', key: 'trayMotion', value: 'roll' }]);
  });

  it('are your own: another player and the GM each keep theirs', async () => {
    await request(app).put('/api/me/settings').set('Authorization', KES).send({ trayMotion: 'landed' });
    expect((await request(app).get('/api/me/settings').set('Authorization', ROOK)).body).toEqual({ trayMotion: 'roll', trayNotify: 'on', theme: null, font: null, textSize: null, tokenAnimation: null });
    expect((await request(app).get('/api/me/settings').set('Authorization', GM)).body).toEqual({ trayMotion: 'roll', trayNotify: 'on', theme: null, font: null, textSize: null, tokenAnimation: null });
    await request(app).put('/api/me/settings').set('Authorization', GM).send({ trayMotion: 'landed' });
    expect((await all(db, 'SELECT kind, username FROM account_settings ORDER BY kind')).map((r) => `${r.kind}:${r.username}`)).toEqual(['gm:gm', 'player:kes']);
  });

  it('keep a GM and a player of the same name apart', async () => {
    const playerGm = sign({ username: 'gm', role: 'player' });
    await request(app).put('/api/me/settings').set('Authorization', playerGm).send({ trayMotion: 'landed' });
    expect((await request(app).get('/api/me/settings').set('Authorization', GM)).body).toEqual({ trayMotion: 'roll', trayNotify: 'on', theme: null, font: null, textSize: null, tokenAnimation: null });
  });

  it('are a granted editor\'s own player settings', async () => {
    elevatedUsers.add('kes');
    const editor = sign({ username: 'kes', isTemporary: true });
    await request(app).put('/api/me/settings').set('Authorization', editor).send({ trayMotion: 'landed' });
    expect((await request(app).get('/api/me/settings').set('Authorization', KES)).body).toEqual({ trayMotion: 'landed', trayNotify: 'on', theme: null, font: null, textSize: null, tokenAnimation: null });
  });

  it('take only a setting there is, as one of its choices, saving nothing otherwise', async () => {
    for (const [body, said] of [
      [{ trayMotion: 'spin' }, 'trayMotion is one of roll, landed'],
      [{ volume: 'loud' }, 'No setting called volume'],
      [{ trayMotion: 'landed', volume: 'loud' }, 'No setting called volume'],
      [{ theme: 'hotdog-stand' }, 'theme is one of classic, vaporwave, cyberpunk, crimson, ocean, solar, monochrome'],
      [{}, 'Send the settings to change, as { name: choice }'],
      [['landed'], 'Send the settings to change, as { name: choice }'],
      [{ __proto__: null, constructor: 'x' }, 'No setting called constructor'],
    ]) {
      const res = await request(app).put('/api/me/settings').set('Authorization', KES).send(body);
      expect([res.status, res.body.error], JSON.stringify(body)).toEqual([400, said]);
    }
    expect(await all(db, 'SELECT * FROM account_settings')).toEqual([]);
  });

  it('need you signed in: no token, a bad one, a password reset or a revoked editor gets none', async () => {
    expect((await request(app).get('/api/me/settings')).status).toBe(401);
    expect((await request(app).get('/api/me/settings').set('Authorization', 'Bearer nonsense')).status).toBe(400);
    expect((await request(app).put('/api/me/settings').set('Authorization', sign({ username: 'kes', role: 'player_reset' })).send({ trayMotion: 'landed' })).status).toBe(403);
    expect((await request(app).get('/api/me/settings').set('Authorization', sign({ username: 'kes', isTemporary: true }))).status).toBe(401);
    expect(await all(db, 'SELECT * FROM account_settings')).toEqual([]);
  });

  it('ignore a saved choice the setting no longer has, starting it again', async () => {
    await new Promise((resolve) => db.run("INSERT INTO account_settings VALUES ('player', 'kes', 'trayMotion', 'wobble')", resolve));
    await new Promise((resolve) => db.run("INSERT INTO account_settings VALUES ('player', 'kes', 'oldThing', 'x')", resolve));
    expect((await request(app).get('/api/me/settings').set('Authorization', KES)).body).toEqual({ trayMotion: 'roll', trayNotify: 'on', theme: null, font: null, textSize: null, tokenAnimation: null });
  });
});

describe('whose settings a token is', () => {
  it('the GM\'s own login, a player, or a granted editor as the player; nothing else', () => {
    expect(accountOf({ id: 1, username: 'gm', role: 'admin', isTemporary: false })).toEqual({ kind: 'gm', username: 'gm' });
    expect(accountOf({ username: 'kes', role: 'player' })).toEqual({ kind: 'player', username: 'kes' });
    expect(accountOf({ username: 'kes', isTemporary: true })).toEqual({ kind: 'player', username: 'kes' });
    for (const u of [null, {}, { role: 'player' }, { username: '', role: 'player' }, { username: 'kes', role: 'player_reset' }]) expect(accountOf(u), JSON.stringify(u)).toBeNull();
    expect(problemWith({ trayMotion: 'landed' })).toBeNull();
  });

  it('is served at /api/me, behind sign-in', () => {
    expect(fs.readFileSync(path.join(BACKEND, 'server.js'), 'utf8')).toMatch(/app\.use\('\/api\/me', require\('\.\/routes\/me'\)\(db\)\);/);
  });
});
