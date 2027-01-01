/**
 * A condition's number changed at the table, said in the log (8d3b; approved mockup docs/mockups/condition-number.html, answer 7
 * A): put on at a number, moved, taken off, and what AT THE MOST did, one line for the token, for everyone.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createRequire } from 'module';
import { makeTestDb, all, run } from './helpers/testDb.js';
import { until, drain } from './helpers/until.js';
import locationsRouteFactory from '../routes/locations.js';

process.env.JWT_SECRET = 'test-secret';
const require_ = createRequire(import.meta.url);
const { numberWords, atMost } = require_('../tokens/conditions');
const { conditionsOf } = require_('../systemBuilder/conditions');
const runtime = require_('../systemBuilder/runtime');
const GM = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');

const DEF = {
  format: 1, name: 'Logged', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
  conditions: {
    exhaustion: { name: 'Exhaustion', ends: 'number', number: { start: 1, most: 6, at_most: { condition: 'dead' } } },
    frightened: { ends: 'number', number: { start: 2, most: 4, at_most: { words: 'Flees in terror.' } } },
    dead: { name: 'Dead' },
  },
};
const OFFERED = conditionsOf(DEF);

describe('a number changed, in the log\'s words', () => {
  it('put on at a number, moved, taken off; one with no number says nothing; nothing changed, nothing said', () => {
    expect(numberWords([], [{ id: 'frightened', value: 3 }, { id: 'dead' }], OFFERED)).toEqual(['FRIGHTENED ON AT 3']);
    expect(numberWords([{ id: 'exhaustion', value: 2 }], [{ id: 'exhaustion', value: 3 }], OFFERED)).toEqual(['EXHAUSTION 2 → 3']);
    expect(numberWords([{ id: 'exhaustion', value: 2 }], [], OFFERED)).toEqual(['EXHAUSTION 2 → 0 · OFF']);
    expect(numberWords([{ id: 'exhaustion', value: 2 }, { id: 'dead' }], [{ id: 'exhaustion', value: 2 }], OFFERED)).toEqual([]);
    // Kept with no number: its PUT ON AT, on both sides.
    expect(numberWords([{ id: 'frightened' }], [{ id: 'frightened', value: 2 }], OFFERED)).toEqual([]);
    expect(numberWords([{ id: 'frightened' }], [{ id: 'frightened', value: 4 }], OFFERED)).toEqual(['FRIGHTENED 2 → 4']);
    // One the game no longer has: nothing.
    expect(numberWords([{ id: 'gone', value: 2 }], [], OFFERED)).toEqual([]);
  });

  it('come to its most: what AT THE MOST did, a condition put on or its words', () => {
    const before = [{ id: 'exhaustion', value: 5 }];
    const topped = atMost(before, [{ id: 'exhaustion', value: 6 }], OFFERED);
    expect(numberWords(before, topped.list, OFFERED, topped.reached)).toEqual(['EXHAUSTION 5 → 6 · AT THE MOST: DEAD ON']);
    const scared = atMost([], [{ id: 'frightened', value: 4 }], OFFERED);
    expect(numberWords([], scared.list, OFFERED, scared.reached)).toEqual(['FRIGHTENED ON AT 4 · AT THE MOST: Flees in terror.']);
  });
});

describe('a number changed in HEALTH, said in the log', () => {
  let db;
  let app;
  let emitted;
  let ids;
  beforeEach(async () => {
    db = await makeTestDb();
    emitted = [];
    await run(db, `CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT,
      players_history TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)`);
    const text = JSON.stringify(DEF);
    await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', ['sys_loggedloggedlogg', 'Logged', text, text]);
    await new Promise((resolve) => runtime.load(db, resolve));
    await run(db, "INSERT INTO global_settings (key, value) VALUES ('game_system', 'sys_loggedloggedlogg')");
    app = express();
    app.use(express.json());
    app.use('/api/locations', locationsRouteFactory(db, { emit: (event, data) => emitted.push({ event, data }) }, { emitUpdate: () => {}, recordAction: () => {} }));
    const add = async (name, shape, owner) => (await run(db, 'INSERT INTO locations (name, x, y, z, shape, owner) VALUES (?, 0, 0, 0, ?, ?)', [name, shape, owner])).lastID;
    ids = { ogre: await add('Ogre', 'enemy_rhombus', 'gm'), mira: await add('Mira', 'rhombus', 'mira') };
  });
  const put = (id, conditions) => request(app).put(`/api/locations/${id}/conditions`).set({ Authorization: `Bearer ${GM}` }).send({ conditions });
  const logged = async () => all(db, 'SELECT username, historyString FROM dice_rolls ORDER BY id');
  const lines = (n) => until(async () => (await logged()).length === n, { label: `${n} lines logged` });

  it('one line for the token, a player\'s under their name, an NPC\'s marked so, told to everyone as a quiet line', async () => {
    await put(ids.mira, [{ id: 'exhaustion', value: 2 }, { id: 'frightened' }]);
    await lines(1);
    expect(await logged()).toEqual([{ username: 'mira', historyString: 'MIRA · EXHAUSTION ON AT 2, FRIGHTENED ON AT 2' }]);
    const told = emitted.filter((e) => e.event === 'diceRollBroadcast');
    expect(told).toHaveLength(1);
    expect(told[0].data).toMatchObject({ userName: 'MIRA', account: 'mira', historyString: 'MIRA · EXHAUSTION ON AT 2, FRIGHTENED ON AT 2', quiet: true, total: 0 });
    await put(ids.ogre, [{ id: 'exhaustion', value: 5 }]);
    await put(ids.ogre, [{ id: 'exhaustion', value: 6 }]);
    await lines(3);
    expect((await logged()).slice(1)).toEqual([
      { username: 'OGRE (NPC)', historyString: 'OGRE (NPC) · EXHAUSTION ON AT 5' },
      { username: 'OGRE (NPC)', historyString: 'OGRE (NPC) · EXHAUSTION 5 → 6 · AT THE MOST: DEAD ON' },
    ]);
  });

  it('nothing said where no number moved: a plain condition on, or the same again', async () => {
    await put(ids.ogre, [{ id: 'dead' }]);
    await put(ids.ogre, [{ id: 'dead' }]);
    await drain(db);
    expect(await logged()).toEqual([]);
    expect(emitted.filter((e) => e.event === 'diceRollBroadcast')).toEqual([]);
  });
});
