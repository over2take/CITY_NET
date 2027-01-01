import { describe, it, expect, beforeEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { makeTestDb, all, run } from './helpers/testDb.js';
import roadsRouteFactory from '../routes/roads.js';

const require_ = createRequire(import.meta.url);

const ADMIN_TOKEN = jwt.sign(
  { id: 1, username: 'testadmin', role: 'admin', isTemporary: false },
  'test-secret'
);

const makeApp = (db) => {
  const app = express();
  app.use(express.json());
  const io = { emit: () => {} };
  app.use('/api/roads', roadsRouteFactory(db, io, { emitUpdate: () => {}, recordAction: () => {} }));
  return app;
};

let db;
let app;

beforeEach(async () => {
  db = await makeTestDb();
  app = makeApp(db);
});

// ─── GET /api/roads ───────────────────────────────────────────────────────────

describe('GET /api/roads', () => {
  it('returns an empty array when no roads exist', async () => {
    const res = await request(app).get('/api/roads');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('returns all stored road segments', async () => {
    await run(db, `INSERT INTO roads (x1, z1, x2, z2, width) VALUES (0, 0, 10, 10, 4)`);
    await run(db, `INSERT INTO roads (x1, z1, x2, z2, width) VALUES (10, 10, 20, 20, 3)`);

    const res = await request(app).get('/api/roads');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
  });
});

// ─── POST /api/roads ──────────────────────────────────────────────────────────

describe('POST /api/roads', () => {
  it('stores a single road segment', async () => {
    const res = await request(app)
      .post('/api/roads')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send([{ x1: 0, z1: 0, x2: 10, z2: 10, width: 4 }]);

    expect(res.status).toBe(200);
    const rows = await all(db, 'SELECT * FROM roads');
    expect(rows).toHaveLength(1);
    expect(rows[0].x1).toBe(0);
    expect(rows[0].x2).toBe(10);
    expect(rows[0].width).toBe(4);
  });

  it('stores multiple road segments in one request', async () => {
    const segments = [
      { x1: 0, z1: 0, x2: 10, z2: 0, width: 4 },
      { x1: 10, z1: 0, x2: 20, z2: 0, width: 4 },
      { x1: 20, z1: 0, x2: 30, z2: 0, width: 3 },
    ];

    const res = await request(app)
      .post('/api/roads')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send(segments);

    expect(res.status).toBe(200);
    const rows = await all(db, 'SELECT * FROM roads');
    expect(rows).toHaveLength(3);
  });

  it('defaults width to 4 when not provided', async () => {
    await request(app)
      .post('/api/roads')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send([{ x1: 0, z1: 0, x2: 5, z2: 5 }]);

    const rows = await all(db, 'SELECT * FROM roads');
    expect(rows[0].width).toBe(4);
  });

  it('keeps the mark of a City Gen 2.0 road, and gives none to any other', async () => {
    const at = (x1, more) => ({ x1, z1: 0, x2: x1 + 10, z2: 0, width: 4, ...more });
    await request(app)
      .post('/api/roads')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send([at(0, { joined: 1 }), at(10), at(20, { joined: 0 }), at(30, { joined: 'yes' })]);

    const res = await request(app).get('/api/roads');
    expect(res.body.map(r => [r.x1, r.joined])).toEqual([[0, 1], [10, 0], [20, 0], [30, 1]]);
  });

  it('puts a whole city\'s in with one write, each kept, and one UNDO entry naming them all', async () => {
    const recorded = [];
    const own = express();
    own.use(express.json({ limit: '10mb' }));
    own.use('/api/roads', roadsRouteFactory(db, { emit: () => {} }, { emitUpdate: () => {}, recordAction: (...a) => recorded.push(a) }));
    const writes = [];
    const [realAll, realRun, realPrepare] = [db.all, db.run, db.prepare];
    db.all = function (sql, ...rest) { if (/^INSERT/.test(sql)) writes.push(sql.length); return realAll.call(this, sql, ...rest); };
    db.run = function (sql, ...rest) { if (/^INSERT/.test(sql)) writes.push(sql.length); return realRun.call(this, sql, ...rest); };
    db.prepare = () => { throw new Error('one at a time'); };
    const send = (n) => request(own).post('/api/roads').set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send(Array.from({ length: n }, (_, i) => ({ x1: i + 0.1, z1: -i / 3, x2: i + 1, z2: 7.7, width: 6, joined: i % 2 })));
    try {
      expect((await send(900)).body.message).toBe('Stored 900 road segments');
      expect(writes).toHaveLength(1);
      // More than one statement holds.
      writes.length = 0;
      expect((await send(5001)).status).toBe(200);
      expect(writes).toHaveLength(2);
    } finally { Object.assign(db, { all: realAll, run: realRun, prepare: realPrepare }); }
    const rows = await all(db, 'SELECT * FROM roads ORDER BY id');
    expect(rows).toHaveLength(5901);
    // To the last digit: streets meet where their ends are the same.
    expect(rows[7]).toMatchObject({ x1: 7.1, z1: -7 / 3, x2: 8, z2: 7.7, width: 6, joined: 1 });
    expect(recorded.map(([type, what]) => [type, what.ids.length])).toEqual([['road_create', 900], ['road_create', 5001]]);
    expect([...recorded[0][1].ids, ...recorded[1][1].ids].sort((a, b) => a - b)).toEqual(rows.map((r) => r.id));
  });

  it('one that can\'t be stored refuses them all, none kept and nothing to undo', async () => {
    const recorded = vi.fn();
    const own = express();
    own.use(express.json({ limit: '10mb' }));
    own.use('/api/roads', roadsRouteFactory(db, { emit: () => {} }, { emitUpdate: () => {}, recordAction: recorded }));
    const good = (i) => ({ x1: i, z1: 0, x2: i + 1, z2: 0 });
    for (const list of [[good(0), { x1: 1 }], [good(0), null], [...Array.from({ length: 5000 }, (_, i) => good(i)), { x1: 1 }]]) {
      const res = await request(own).post('/api/roads').set('Authorization', `Bearer ${ADMIN_TOKEN}`).send(list);
      expect(res.status).toBe(500);
    }
    expect(await all(db, 'SELECT id FROM roads')).toEqual([]);
    expect(recorded).not.toHaveBeenCalled();
    expect((await request(own).post('/api/roads').set('Authorization', `Bearer ${ADMIN_TOKEN}`).send([])).body.message).toBe('Stored 0 road segments');
    expect(recorded).not.toHaveBeenCalled();
  });

  it('returns 401 without a token', async () => {
    const res = await request(app)
      .post('/api/roads')
      .send([{ x1: 0, z1: 0, x2: 10, z2: 10, width: 4 }]);

    expect(res.status).toBe(401);
  });
});

// ─── DELETE /api/roads/:id ────────────────────────────────────────────────────

describe('DELETE /api/roads/:id', () => {
  it('removes only the specified segment', async () => {
    await run(db, `INSERT INTO roads (x1, z1, x2, z2, width) VALUES (0, 0, 10, 0, 4)`);
    await run(db, `INSERT INTO roads (x1, z1, x2, z2, width) VALUES (10, 0, 20, 0, 4)`);
    const [first] = await all(db, 'SELECT id FROM roads ORDER BY id ASC LIMIT 1');

    const res = await request(app)
      .delete(`/api/roads/${first.id}`)
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    const remaining = await all(db, 'SELECT * FROM roads');
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).not.toBe(first.id);
  });

  it('returns 404 for a non-existent id', async () => {
    const res = await request(app)
      .delete('/api/roads/9999')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(res.status).toBe(404);
  });

  it('returns 401 without a token for DELETE /:id', async () => {
    const res = await request(app).delete('/api/roads/1');
    expect(res.status).toBe(401);
  });
});

// ─── DELETE /api/roads ────────────────────────────────────────────────────────

describe('DELETE /api/roads', () => {
  it('removes all road segments', async () => {
    await run(db, `INSERT INTO roads (x1, z1, x2, z2, width) VALUES (0, 0, 10, 10, 4)`);
    await run(db, `INSERT INTO roads (x1, z1, x2, z2, width) VALUES (10, 10, 20, 20, 4)`);

    const res = await request(app)
      .delete('/api/roads')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    const rows = await all(db, 'SELECT * FROM roads');
    expect(rows).toHaveLength(0);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).delete('/api/roads');
    expect(res.status).toBe(401);
  });
});

// ─── An existing server ───────────────────────────────────────────────────────

describe('a database from before roads had a mark', () => {
  it('gets the column when db.js opens it, and its roads keep the look they have', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'citynet-roads-'));
    try {
      const script = `
        process.env.DB_PATH = ${JSON.stringify(path.join(dir, 'city.db'))};
        console.log = () => {}; console.warn = () => {};
        const sqlite3 = require(${JSON.stringify(require_.resolve('sqlite3'))});
        const old = new sqlite3.Database(process.env.DB_PATH);
        old.serialize(() => {
          old.run('CREATE TABLE roads (id INTEGER PRIMARY KEY AUTOINCREMENT, x1 REAL NOT NULL, z1 REAL NOT NULL, x2 REAL NOT NULL, z2 REAL NOT NULL, width REAL DEFAULT 4)');
          old.run('INSERT INTO roads (x1, z1, x2, z2, width) VALUES (0, 0, 10, 0, 6)');
        });
        old.close(() => {
          const db = require(${JSON.stringify(require_.resolve('../db.js'))});
          db.all('SELECT x2, width, joined FROM roads', (err, rows) => {
            // Exit rather than close: db.js's other startup work may still be queued.
            process.stdout.write(JSON.stringify({ err: err && err.message, rows }), () => process.exit(0));
          });
        });`;
      const out = JSON.parse(execFileSync(process.execPath, ['-e', script], { encoding: 'utf8', timeout: 60000 }));
      expect(out).toEqual({ err: null, rows: [{ x2: 10, width: 6, joined: 0 }] });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
