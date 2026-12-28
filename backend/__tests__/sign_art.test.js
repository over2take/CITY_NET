import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { makeTestDb } from './helpers/testDb.js';
import signArtFactory from '../routes/sign_art.js';
import { fitOf, isSign, pictureKind } from '../signArt.js';
import { LIMITS } from '../middleware/uploadConstraints.js';

/** SIGN_ART (2026-12-26): the GM's own pictures on the city's signs. */

process.env.JWT_SECRET = 'test-secret';
const GM = jwt.sign({ id: 1, username: 'admin', role: 'admin', isTemporary: false }, 'test-secret');
const PLAYER = jwt.sign({ username: 'vex', role: 'player' }, 'test-secret');
const PNG = (n) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`picture ${n}`)]);
const WEBP = (n) => Buffer.from(`RIFF0000WEBP picture ${n}`);

let dir, app, io;
beforeAll(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'citynet-signart-')); });
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));
beforeEach(async () => {
  for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f));
  io = { emit: vi.fn() };
  app = express();
  app.use(express.json());
  app.use('/api/sign-art', signArtFactory(await makeTestDb(), io, { dir }));
});

const put = (at, { picture, original, ...fields }) => {
  const req = request(app).put(`/api/sign-art/${at}`).set('Authorization', `Bearer ${GM}`);
  for (const [k, v] of Object.entries(fields)) req.field(k, v);
  if (picture) req.attach('picture', picture, 'sign');
  if (original) req.attach('original', original, 'original');
  return req;
};
const list = async (token) => (await (token ? request(app).get('/api/sign-art').set('Authorization', `Bearer ${token}`) : request(app).get('/api/sign-art'))).body;
const remove = (at = '') => request(app).delete(`/api/sign-art${at}`).set('Authorization', `Bearer ${GM}`);
const onDisk = () => fs.readdirSync(dir).length;
const read = (url) => fs.readFileSync(path.join(dir, path.basename(url)));

describe('a picture on a sign', () => {
  it('is kept cut and as it was picked, and everyone is told there is a change', async () => {
    expect((await put('banner/3', { picture: WEBP(1), original: PNG(2), fit: 'tile', across: '4', light: '#FFAA00' })).status).toBe(200);
    expect(io.emit.mock.calls).toEqual([['signArtChanged']]);
    const [row] = await list(GM);
    expect(row).toMatchObject({ kind: 'banner', cell: 3, fit: 'tile', across: 4, light: '#ffaa00' });
    expect(row.url).toMatch(/^\/uploads\/sign_art\/[0-9a-f]{64}\.webp$/);
    expect(row.original).toMatch(/^\/uploads\/sign_art\/[0-9a-f]{64}\.png$/);
    expect([read(row.url), read(row.original)]).toEqual([WEBP(1), PNG(2)]);
  });

  it('anyone can see which there are, and only the GM where the picture as it was picked is', async () => {
    await put('neon/0', { picture: PNG(1), original: PNG(2) });
    for (const token of [undefined, PLAYER]) {
      const [row] = await list(token);
      expect(row.url).toBeTruthy();
      expect(row).not.toHaveProperty('original');
    }
  });

  it('fitted another way it keeps the one that was picked, and the old cut goes', async () => {
    await put('poster/1', { picture: PNG(1), original: PNG(2) });
    const [was] = await list(GM);
    expect((await put('poster/1', { picture: PNG(3), fit: 'whole' })).status).toBe(200);
    const [now, ...more] = await list(GM);
    expect(more).toEqual([]);
    expect(now).toMatchObject({ fit: 'whole', original: was.original });
    expect(read(now.url)).toEqual(PNG(3));
    expect(onDisk()).toBe(2);
  });

  it('PUT BACK takes one, PUT ALL BACK takes all, and a file another sign uses stays', async () => {
    await put('shop/0', { picture: PNG(1), original: PNG(9) });
    await put('shop/1', { picture: PNG(2), original: PNG(9) });
    await put('corp/7', { picture: PNG(3), original: PNG(4) });
    expect(onDisk()).toBe(5);
    expect((await remove('/shop/0')).status).toBe(200);
    expect((await list(GM)).map((r) => `${r.kind}/${r.cell}`)).toEqual(['corp/7', 'shop/1']);
    expect(onDisk()).toBe(4);
    io.emit.mockClear();
    expect((await remove()).status).toBe(200);
    expect(await list(GM)).toEqual([]);
    expect(onDisk()).toBe(0);
    expect(io.emit.mock.calls).toEqual([['signArtChanged']]);
  });

  it('only the GM can change one: a player and someone not signed in are refused, and it stays', async () => {
    await put('banner/3', { picture: PNG(1), original: PNG(2) });
    const was = await list(GM);
    for (const token of [undefined, PLAYER]) {
      const as = (req) => (token ? req.set('Authorization', `Bearer ${token}`) : req);
      for (const req of [request(app).put('/api/sign-art/banner/3').attach('picture', PNG(3), 'sign'), request(app).delete('/api/sign-art/banner/3'), request(app).delete('/api/sign-art')]) {
        expect([401, 403]).toContain((await as(req)).status);
      }
    }
    expect(await list(GM)).toEqual(was);
    expect(onDisk()).toBe(2);
  });

  it('replaced by another, both files of the first are gone', async () => {
    await put('blade/2', { picture: PNG(1), original: PNG(2) });
    await put('blade/2', { picture: PNG(3), original: PNG(4) });
    expect(onDisk()).toBe(2);
  });
});

describe('what is refused, with nothing kept', () => {
  it.each([['no such kind', 'door/0'], ['no such number', 'banner/14'], ['not a number', 'banner/x'], ['a name every object has', 'constructor/0']])('%s', async (_, at) => {
    expect((await put(at, { picture: PNG(1), original: PNG(2) })).status).toBe(404);
    expect(onDisk()).toBe(0);
  });

  it('something that isn\'t a picture, whatever it is called', async () => {
    const svg = Buffer.from('<svg onload="alert(1)"></svg>');
    for (const files of [{ picture: svg, original: PNG(1) }, { picture: PNG(1), original: svg }]) {
      const res = await put('banner/0', files);
      expect(res.status).toBe(400);
      expect(res.body.reason).toBe('UNSUPPORTED_FORMAT');
    }
    expect(onDisk()).toBe(0);
    expect(io.emit).not.toHaveBeenCalled();
  });

  it('one that is too big, nothing at all, and a new fit for a sign that was put back in the meantime', async () => {
    expect((await put('banner/0', { picture: Buffer.concat([PNG(1), Buffer.alloc(LIMITS.sign_art)]), original: PNG(1) })).status).toBe(413);
    expect((await put('banner/0', { fit: 'zoom' })).status).toBe(400);
    expect((await put('banner/0', { picture: PNG(1) })).status).toBe(409);
    expect(onDisk()).toBe(0);
  });
});

describe('the rules', () => {
  it('a fit it doesn\'t know is ZOOM TO FIT, and the tiles stay within 1 to 6', () => {
    expect(fitOf({ fit: 'spin', across: 'many', light: 'red' })).toEqual({ fit: 'zoom', across: 2, light: '#ffffff' });
    expect([0, 1, 6, 99].map((across) => fitOf({ across }).across)).toEqual([2, 1, 6, 6]);
  });
  it('a sign is there by its kind and number', () => {
    expect([isSign('neon', 15), isSign('neon', 16), isSign('neon', -1), isSign('neon', 1.5), isSign('halo', 0)]).toEqual([true, false, false, false, false]);
  });
  it('a file is what its first bytes say', () => {
    expect([PNG(1), WEBP(1), Buffer.from('RIFF0000WAVE sound'), Buffer.from('GIF89a......'), Buffer.from('')].map(pictureKind)).toEqual(['.png', '.webp', null, null, null]);
  });
});
