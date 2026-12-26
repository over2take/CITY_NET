/**
 * WHAT'S NEW the first time a server runs a new major version: when it is due, that it stays due until closed, and that a new
 * server starts with nothing to be told. GitHub is a stand-in throughout.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { createRequire } from 'module';
import { makeTestDb, get, run } from './helpers/testDb.js';
import adminRouteFactory from '../routes/admin.js';

const require_ = createRequire(import.meta.url);
const { whatIsNew, SEEN_SETTING } = require_('../whatsNew.js');
const { elevatedUsers } = require_('../middleware/auth.js');
process.env.JWT_SECRET = 'test-secret';

describe('whatIsNew', () => {
  it('is due on a new major version, from the one last run', () => {
    expect(whatIsNew('1.14.12', '2.0.0')).toEqual({ from: '1.14.12' });
    expect(whatIsNew('1.14.12', '2.0.0-dev.40')).toEqual({ from: '1.14.12' });
    expect(whatIsNew('2.7.1', '3.0.0')).toEqual({ from: '2.7.1' });
  });

  it('is due where no version was ever kept: all that this major version brought', () => {
    expect(whatIsNew(undefined, '2.0.0')).toEqual({ from: '2.0.0-dev.0' });
    expect(whatIsNew(undefined, '2.3.1')).toEqual({ from: '2.0.0-dev.0' });
  });

  it('is not due within a major version, going back, or on a version nobody can read', () => {
    expect(whatIsNew('2.0.0', '2.0.0')).toBeNull();
    expect(whatIsNew('2.0.0-dev.3', '2.0.0')).toBeNull();
    expect(whatIsNew('2.0.0', '2.4.0')).toBeNull();
    expect(whatIsNew('3.0.0', '2.4.0')).toBeNull();
    expect(whatIsNew(undefined, 'dev')).toBeNull();
    expect(whatIsNew(undefined, '')).toBeNull();
  });
});

describe('the routes', () => {
  const sign = (user) => `Bearer ${jwt.sign({ id: 1, role: 'admin', isTemporary: false, ...user }, 'test-secret')}`;
  const GM = sign({ username: 'testadmin' });
  let db, app, was;
  beforeEach(async () => {
    db = await makeTestDb();
    app = express();
    app.use('/api/admin', adminRouteFactory(db, { emit: () => {} }, { emitUpdate: () => {}, recordAction: () => {} }));
    was = process.env.APP_VERSION;
    process.env.APP_VERSION = '2.1.0';
    vi.spyOn(globalThis, 'fetch').mockClear().mockImplementation(async () => ({ status: 200, ok: true, text: async () => '## 2.1.0\n- b\n## 2.0.0\n- a\n## 1.14.11\n- old\n' }));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    elevatedUsers.clear();
    if (was === undefined) delete process.env.APP_VERSION; else process.env.APP_VERSION = was;
  });
  const ask = (who = GM) => request(app).get('/api/admin/update/whats-new').set('Authorization', who);
  const close = (who = GM) => request(app).post('/api/admin/update/whats-new/seen').set('Authorization', who);
  const kept = async () => (await get(db, 'SELECT value FROM global_settings WHERE key = ?', [SEEN_SETTING]))?.value;
  const keep = (v) => run(db, 'INSERT INTO global_settings (key, value) VALUES (?, ?)', [SEEN_SETTING, v]);

  it('a server from before it was kept is told, each time until the GM closes it, then never again', async () => {
    for (let i = 0; i < 2; i++) {
      const { body } = await ask();
      expect(body).toMatchObject({ show: true, version: '2.1.0', read: true });
      expect(body.versions.map((v) => v.version)).toEqual(['2.1.0', '2.0.0']);
    }
    expect(await kept()).toBeUndefined();
    expect((await close()).body).toEqual({ ok: true });
    expect(await kept()).toBe('2.1.0');
    expect((await ask()).body).toEqual({ show: false });
  });

  it('a version known is told of everything since', async () => {
    await keep('1.14.10');
    expect((await ask()).body.versions.map((v) => v.version)).toEqual(['2.1.0', '2.0.0', '1.14.11']);
  });

  it('within a major version it keeps the new number and asks GitHub nothing', async () => {
    await keep('2.0.0');
    expect((await ask()).body).toEqual({ show: false });
    expect(await kept()).toBe('2.1.0');
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('is still due when GitHub does not answer', async () => {
    globalThis.fetch.mockImplementation(async () => { throw new Error('offline'); });
    expect((await ask()).body).toEqual({ show: true, version: '2.1.0', read: false, versions: [] });
  });

  it('is for the GM alone: an editor can neither read it nor close it for them', async () => {
    elevatedUsers.add('helper');
    const helper = sign({ username: 'helper', isTemporary: true });
    expect((await ask(helper)).status).toBe(403);
    expect((await close(helper)).status).toBe(403);
    expect(await kept()).toBeUndefined();
  });
});

describe('db.js on a server\'s first start', () => {
  // In a process and a file of its own: db.js opens and migrates whatever DB_PATH names.
  const started = (seed) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'citynet-whats-new-'));
    const file = path.join(dir, 'city.db');
    const script = `
      const sqlite3 = require(${JSON.stringify(require_.resolve('sqlite3'))});
      const seedDb = new sqlite3.Database(${JSON.stringify(file)});
      seedDb.serialize(() => { for (const s of ${JSON.stringify(seed)}) seedDb.run(s); });
      seedDb.close(() => {
        process.env.DB_PATH = ${JSON.stringify(file)};
        process.env.APP_VERSION = '2.1.0';
        console.log = () => {}; console.warn = () => {};
        const db = require(${JSON.stringify(require_.resolve('../db.js'))});
        // The admin made or brought up to date is the last of it: its password no longer the seed's.
        const look = () => db.get("SELECT password FROM admin", (e, admin) => {
          if (!admin || admin.password === 'seeded') return setTimeout(look, 20);
          db.get("SELECT value FROM global_settings WHERE key = '${SEEN_SETTING}'", (e2, row) =>
            process.stdout.write(JSON.stringify(row ? row.value : null), () => process.exit(0)));
        });
        look();
      });`;
    try {
      return JSON.parse(execFileSync(process.execPath, ['-e', script], { encoding: 'utf8', timeout: 60000 }));
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  };

  it('keeps its own version on a new server', () => {
    expect(started([])).toBe('2.1.0');
  });

  it('keeps none on a server that had a GM already', () => {
    expect(started(['CREATE TABLE admin (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE, password TEXT)', "INSERT INTO admin (username, password) VALUES ('admin', 'seeded')"])).toBeNull();
  });
});
