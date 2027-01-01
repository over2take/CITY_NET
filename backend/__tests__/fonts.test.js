import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import fs from 'fs';
import os from 'os';
import path from 'path';
import fontsFactory from '../routes/fonts.js';
import { LIMITS } from '../middleware/uploadConstraints.js';

/**
 * The signs' fonts (8z4a, Phase 8's end: the one upload with no tests of its own): listed for anyone, uploaded and
 * deleted by the GM (a player's token is refused in gm_route_auth.test.js), refused in the same words every other upload
 * uses. Kept in a folder of this run's, never the app's own uploads/fonts.
 */

process.env.JWT_SECRET = 'test-secret';
const ADMIN_TOKEN = jwt.sign({ id: 1, username: 'admin', role: 'admin', isTemporary: false }, 'test-secret');

let FONTS;
let app;
const onDisk = () => fs.readdirSync(FONTS).sort();

beforeAll(() => { FONTS = fs.mkdtempSync(path.join(os.tmpdir(), 'citynet-fonts-')); });
afterAll(() => fs.rmSync(FONTS, { recursive: true, force: true }));
beforeEach(() => {
  for (const f of fs.readdirSync(FONTS)) fs.rmSync(path.join(FONTS, f));
  app = express();
  app.use(express.json());
  app.use('/api/fonts', fontsFactory(null, { emit: () => {} }, { dir: FONTS }));
});

const upload = (filename, body = Buffer.from('font bytes'), token = ADMIN_TOKEN) => {
  const req = request(app).post('/api/fonts');
  if (token) req.set('Authorization', `Bearer ${token}`);
  return req.attach('font', body, { filename, contentType: 'application/octet-stream' });
};
const remove = (file, token = ADMIN_TOKEN) => {
  const req = request(app).delete(`/api/fonts/${file}`);
  return token ? req.set('Authorization', `Bearer ${token}`) : req;
};

describe('GET /api/fonts', () => {
  it('lists the fonts there are, by name, with where each is served, for anyone: no token needed', async () => {
    fs.writeFileSync(path.join(FONTS, 'Orbitron.ttf'), 'x');
    fs.writeFileSync(path.join(FONTS, 'Mono.woff2'), 'x');
    fs.writeFileSync(path.join(FONTS, 'notes.txt'), 'x');
    const res = await request(app).get('/api/fonts');
    expect(res.status).toBe(200);
    expect([...res.body].sort((a, b) => a.name.localeCompare(b.name))).toEqual([
      { name: 'Mono', file: 'Mono.woff2', url: '/uploads/fonts/Mono.woff2' },
      { name: 'Orbitron', file: 'Orbitron.ttf', url: '/uploads/fonts/Orbitron.ttf' },
    ]);
  });

  it('an empty list where there are none', async () => {
    expect((await request(app).get('/api/fonts')).body).toEqual([]);
  });
});

describe('POST /api/fonts', () => {
  it('keeps a font as sent and answers where it is served', async () => {
    const res = await upload('Orbitron.ttf', Buffer.from('the font'));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ name: 'Orbitron', file: 'Orbitron.ttf', url: '/uploads/fonts/Orbitron.ttf' });
    expect(fs.readFileSync(path.join(FONTS, 'Orbitron.ttf'), 'utf8')).toBe('the font');
  });

  it('takes each kind a sign can use, its extension kept in lower case', async () => {
    for (const f of ['a.ttf', 'b.otf', 'c.woff', 'd.woff2', 'E.TTF']) expect((await upload(f)).status, f).toBe(200);
    expect(onDisk()).toEqual(['E.ttf', 'a.ttf', 'b.otf', 'c.woff', 'd.woff2']);
  });

  it('a name made safe: anything but letters, digits, - and _ becomes _, and a path in it is dropped', async () => {
    expect((await upload('My Font (Bold).ttf')).body.file).toBe('My_Font__Bold_.ttf');
    expect((await upload('../../server.ttf')).body.file).toBe('server.ttf');
    expect(onDisk()).toEqual(['My_Font__Bold_.ttf', 'server.ttf']);
  });

  it('the same name again replaces the font', async () => {
    await upload('Mono.ttf', Buffer.from('first'));
    await upload('Mono.ttf', Buffer.from('second'));
    expect(onDisk()).toEqual(['Mono.ttf']);
    expect(fs.readFileSync(path.join(FONTS, 'Mono.ttf'), 'utf8')).toBe('second');
  });

  it('refuses what isn\'t a font as every upload does, naming it and what would do, and keeps nothing', async () => {
    const res = await upload('payload.html');
    expect(res.status).toBe(400);
    expect(res.body.reason).toBe('UNSUPPORTED_FORMAT');
    expect(res.body.error).toBe('"payload.html" is .html, which is not supported. Use .ttf, .otf, .woff, .woff2 — up to 5.0MB.');
    for (const f of ['x.svg', 'x.js', 'x']) expect((await upload(f)).status, f).toBe(400);
    expect(onDisk()).toEqual([]);
  });

  it('refuses a font over the limit with a 413 saying so, where it was Express\'s own 500 page, and keeps nothing', async () => {
    const res = await upload('Huge.ttf', Buffer.alloc(LIMITS.font + 1));
    expect(res.status).toBe(413);
    expect(res.body).toMatchObject({ reason: 'FILE_TOO_LARGE', error: '"Huge.ttf" is over the 5.0MB limit.' });
    expect((await upload('Fits.ttf', Buffer.alloc(LIMITS.font - 1))).status).toBe(200);
    expect(onDisk()).toEqual(['Fits.ttf']);
  });

  it('asks for a file, and a token', async () => {
    expect((await request(app).post('/api/fonts').set('Authorization', `Bearer ${ADMIN_TOKEN}`)).status).toBe(400);
    expect((await upload('a.ttf', undefined, null)).status).toBe(401);
    expect(onDisk()).toEqual([]);
  });
});

describe('DELETE /api/fonts/:file', () => {
  it('takes that font away, and only it', async () => {
    fs.writeFileSync(path.join(FONTS, 'Gone.ttf'), 'x');
    fs.writeFileSync(path.join(FONTS, 'Kept.ttf'), 'x');
    const res = await remove('Gone.ttf');
    expect(res.status).toBe(200);
    expect(onDisk()).toEqual(['Kept.ttf']);
  });

  it('404 for a font that isn\'t there; 400 for a file that is no font; 401 with no token', async () => {
    fs.writeFileSync(path.join(FONTS, 'Kept.ttf'), 'x');
    expect((await remove('Missing.ttf')).status).toBe(404);
    expect((await remove('Kept.html')).status).toBe(400);
    expect((await remove('Kept.ttf', null)).status).toBe(401);
    expect(onDisk()).toEqual(['Kept.ttf']);
  });

  it('never reaches outside its folder: a path in the name is dropped', async () => {
    const outside = path.join(path.dirname(FONTS), `${path.basename(FONTS)}-outside.ttf`);
    fs.writeFileSync(outside, 'x');
    try {
      const res = await remove(encodeURIComponent(`../${path.basename(outside)}`));
      expect(res.status).toBe(404);
      expect(fs.existsSync(outside)).toBe(true);
    } finally {
      fs.rmSync(outside, { force: true });
    }
  });
});
