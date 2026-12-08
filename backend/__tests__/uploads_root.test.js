import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
import { makeTestDb, run, get } from './helpers/testDb.js';

/**
 * Where uploads are kept (2026-12-07): backend/uploads, or UPLOADS_DIR, which the browser journeys set to a folder of each
 * run's own so they never write into a real install's. And a building deleted takes its battle map images with it: it used
 * to look for them two folders up from routes/, at the repository's root, and never found them.
 */

const require_ = createRequire(import.meta.url);
process.env.JWT_SECRET = 'test-secret';
const ADMIN_TOKEN = jwt.sign({ id: 1, username: 'testadmin', role: 'admin', isTemporary: false }, 'test-secret');

/** A module loaded afresh, as the server loads it at start, with UPLOADS_DIR as given (undefined: not set). */
const fresh = (dir, ...modules) => {
  const was = process.env.UPLOADS_DIR;
  if (dir === undefined) delete process.env.UPLOADS_DIR; else process.env.UPLOADS_DIR = dir;
  try {
    for (const m of ['../uploadsRoot', ...modules]) delete require_.cache[require_.resolve(m)];
    return modules.length ? require_(modules[0]) : require_('../uploadsRoot');
  } finally {
    if (was === undefined) delete process.env.UPLOADS_DIR; else process.env.UPLOADS_DIR = was;
  }
};

let ROOT;
beforeAll(() => { ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'citynet-uploads-root-')); });
afterAll(() => fs.rmSync(ROOT, { recursive: true, force: true }));

describe('where uploads are kept', () => {
  it('backend/uploads when nothing says otherwise, the folder a Docker install mounts', () => {
    const { UPLOADS_ROOT, uploadsPath } = fresh(undefined);
    expect(UPLOADS_ROOT).toBe(path.join(__dirname, '..', 'uploads'));
    expect(uploadsPath('music')).toBe(path.join(__dirname, '..', 'uploads', 'music'));
  });

  it('UPLOADS_DIR when set, as the browser journeys set it', () => {
    const { UPLOADS_ROOT, uploadsPath } = fresh(ROOT);
    expect(UPLOADS_ROOT).toBe(path.resolve(ROOT));
    expect(uploadsPath('battle_maps', 'a.png')).toBe(path.join(ROOT, 'battle_maps', 'a.png'));
  });

  it('an address the app serves, as its file under the uploads; never one outside them', () => {
    const { uploadedFile } = fresh(ROOT);
    expect(uploadedFile('/uploads/battle_maps/a.png')).toBe(path.join(ROOT, 'battle_maps', 'a.png'));
    for (const bad of ['/uploads/../server.js', '/uploads/battle_maps/../../x', '/uploads/', '/other/a.png', 'uploads/a.png', null, 5]) {
      expect(uploadedFile(bad), String(bad)).toBeNull();
    }
  });
});

describe('a building deleted takes its battle maps\' images', () => {
  it('its own image files go from the uploads; another building\'s stay', async () => {
    const factory = fresh(ROOT, '../routes/locations.js');
    const db = await makeTestDb();
    // As db.js makes it (the test database leaves it to the battle map tests).
    await run(db, `CREATE TABLE IF NOT EXISTS battle_maps (id INTEGER PRIMARY KEY AUTOINCREMENT, location_id INTEGER NOT NULL, designation TEXT NOT NULL, image_url TEXT NOT NULL, order_index INTEGER NOT NULL)`);
    const app = express();
    app.use(express.json());
    app.use('/api/locations', factory(db, { emit: () => {} }, { emitUpdate: () => {}, recordAction: () => {} }));
    const maps = path.join(ROOT, 'battle_maps');
    fs.mkdirSync(maps, { recursive: true });
    for (const f of ['gone.png', 'kept.png']) fs.writeFileSync(path.join(maps, f), 'x');
    const gone = await run(db, `INSERT INTO locations (name, x, y, z) VALUES ('GONE', 0, 0, 0)`);
    const kept = await run(db, `INSERT INTO locations (name, x, y, z) VALUES ('KEPT', 0, 0, 0)`);
    await run(db, `INSERT INTO battle_maps (location_id, designation, image_url, order_index) VALUES (?, 'Lobby', '/uploads/battle_maps/gone.png', 0)`, [gone.lastID]);
    await run(db, `INSERT INTO battle_maps (location_id, designation, image_url, order_index) VALUES (?, 'Lobby', '/uploads/battle_maps/kept.png', 0)`, [kept.lastID]);

    const res = await request(app).delete(`/api/locations/${gone.lastID}`).set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(res.status).toBe(200);
    expect(fs.readdirSync(maps)).toEqual(['kept.png']);
    expect(await get(db, 'SELECT * FROM battle_maps WHERE location_id = ?', [gone.lastID])).toBeUndefined();
  });
});
