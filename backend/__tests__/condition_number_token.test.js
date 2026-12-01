/**
 * A condition's number on a token (8d1b1; approved mockup docs/mockups/condition-number.html, answers 3, 5 and 7 A): kept as
 * `value`, put on at its PUT ON AT, changed by whoever may change the token (0 taking it off), got again adding or keeping the
 * higher, and AT THE MOST putting another condition on or saying its words.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createRequire } from 'module';
import { makeTestDb, get, run } from './helpers/testDb.js';
import locationsRouteFactory from '../routes/locations.js';

process.env.JWT_SECRET = 'test-secret';
const require_ = createRequire(import.meta.url);
const { parseTokenConditions, checkTokenConditions, entryFor, putOnAgain, atMost } = require_('../tokens/conditions');
const { conditionsOf } = require_('../systemBuilder/conditions');
const runtime = require_('../systemBuilder/runtime');
const { putOn } = require_('../tokens/dyingTable');
const GM = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');

const CONDITIONS = {
  exhaustion: { name: 'Exhaustion', ends: 'number', number: { start: 1, most: 6, at_most: { condition: 'dead' } } },
  frightened: { ends: 'number', number: { start: 2, most: 4, again: 'higher', at_most: { words: 'Flees in terror.' } } },
  dead: { name: 'Dead' },
};
const DEF = { format: 1, name: 'Tired', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }], conditions: CONDITIONS };
const OFFERED = conditionsOf(DEF);
const of = (id) => OFFERED.find((c) => c.id === id);

describe('a token\'s number, the rules', () => {
  it('kept as stored, only a whole number above 0', () => {
    expect(parseTokenConditions('[{"id":"exhaustion","value":3},{"id":"frightened","value":0},{"id":"dead","value":1.5}]'))
      .toEqual([{ id: 'exhaustion', value: 3 }, { id: 'frightened' }, { id: 'dead' }]);
  });

  it('as sent, 1 to the most; unsent, the number it had, or its PUT ON AT; 0 takes it off', () => {
    expect(checkTokenConditions([{ id: 'exhaustion', value: 3 }, { id: 'frightened' }], OFFERED)).toEqual({ ok: true, value: [{ id: 'exhaustion', value: 3 }, { id: 'frightened', value: 2 }] });
    expect(checkTokenConditions([{ id: 'exhaustion' }], OFFERED, [], [{ id: 'exhaustion', value: 4 }])).toEqual({ ok: true, value: [{ id: 'exhaustion', value: 4 }] });
    expect(checkTokenConditions([{ id: 'exhaustion', value: 0 }, { id: 'dead' }], OFFERED)).toEqual({ ok: true, value: [{ id: 'dead' }] });
    for (const value of [7, -1, 2.5, '3']) {
      expect(checkTokenConditions([{ id: 'exhaustion', value }], OFFERED)).toEqual({ ok: false, error: 'Exhaustion\'s number must be a whole number from 0 to 6' });
    }
    // A condition with no number carries none, whatever is sent.
    expect(checkTokenConditions([{ id: 'dead', value: 3 }], OFFERED)).toEqual({ ok: true, value: [{ id: 'dead' }] });
  });

  it('a condition as it goes on: its number at its PUT ON AT, or as given, 1 to the most', () => {
    expect(entryFor(of('frightened'))).toEqual({ id: 'frightened', value: 2 });
    expect(entryFor(of('frightened'), 3)).toEqual({ id: 'frightened', value: 3 });
    expect(entryFor(of('frightened'), 9)).toEqual({ id: 'frightened', value: 4 });
    expect(entryFor(of('frightened'), 0)).toEqual({ id: 'frightened', value: 1 });
    expect(entryFor(of('dead'))).toEqual({ id: 'dead' });
    expect(entryFor({ id: 'poisoned', ends: 'rounds', rounds: 3 })).toEqual({ id: 'poisoned', left: 3 });
  });

  it('got again: Exhaustion adds, Frightened keeps the higher, never past the most; one with no number stays', () => {
    expect(putOnAgain([], of('exhaustion'))).toEqual({ list: [{ id: 'exhaustion', value: 1 }], changed: true });
    expect(putOnAgain([{ id: 'exhaustion', value: 2 }], of('exhaustion'))).toEqual({ list: [{ id: 'exhaustion', value: 3 }], changed: true });
    expect(putOnAgain([{ id: 'exhaustion', value: 2 }], of('exhaustion'), 3).list).toEqual([{ id: 'exhaustion', value: 5 }]);
    expect(putOnAgain([{ id: 'exhaustion', value: 5 }], of('exhaustion'), 3).list).toEqual([{ id: 'exhaustion', value: 6 }]);
    expect(putOnAgain([{ id: 'exhaustion', value: 6 }], of('exhaustion'))).toEqual({ list: [{ id: 'exhaustion', value: 6 }], changed: false });
    expect(putOnAgain([{ id: 'frightened', value: 3 }], of('frightened'))).toEqual({ list: [{ id: 'frightened', value: 3 }], changed: false });
    expect(putOnAgain([{ id: 'frightened', value: 1 }], of('frightened'))).toEqual({ list: [{ id: 'frightened', value: 2 }], changed: true });
    expect(putOnAgain([{ id: 'frightened', value: 1 }], of('frightened'), 4).list).toEqual([{ id: 'frightened', value: 4 }]);
    // Kept with no number (put on before it had one): counted from its PUT ON AT.
    expect(putOnAgain([{ id: 'exhaustion' }], of('exhaustion')).list).toEqual([{ id: 'exhaustion', value: 2 }]);
    expect(putOnAgain([{ id: 'dead' }], of('dead'))).toEqual({ list: [{ id: 'dead' }], changed: false });
    // The others on the token kept as they are.
    expect(putOnAgain([{ id: 'dead' }, { id: 'exhaustion', value: 1 }], of('exhaustion')).list).toEqual([{ id: 'dead' }, { id: 'exhaustion', value: 2 }]);
  });

  it('AT THE MOST: come to it since, its condition put on once, or its words; there already, nothing', () => {
    expect(atMost([{ id: 'exhaustion', value: 5 }], [{ id: 'exhaustion', value: 6 }], OFFERED))
      .toEqual({ list: [{ id: 'exhaustion', value: 6 }, { id: 'dead' }], reached: [{ id: 'exhaustion', name: 'Exhaustion', put: 'Dead' }] });
    // Put on at its most from nothing.
    expect(atMost([], [{ id: 'exhaustion', value: 6 }], OFFERED).list).toEqual([{ id: 'exhaustion', value: 6 }, { id: 'dead' }]);
    // Dead on already: not twice, still said.
    expect(atMost([{ id: 'exhaustion', value: 5 }, { id: 'dead' }], [{ id: 'exhaustion', value: 6 }, { id: 'dead' }], OFFERED).list).toEqual([{ id: 'exhaustion', value: 6 }, { id: 'dead' }]);
    expect(atMost([{ id: 'exhaustion', value: 6 }], [{ id: 'exhaustion', value: 6 }], OFFERED)).toEqual({ list: [{ id: 'exhaustion', value: 6 }], reached: [] });
    expect(atMost([{ id: 'exhaustion', value: 2 }], [{ id: 'exhaustion', value: 5 }], OFFERED).reached).toEqual([]);
    expect(atMost([], [{ id: 'frightened', value: 4 }], OFFERED)).toEqual({ list: [{ id: 'frightened', value: 4 }], reached: [{ id: 'frightened', name: 'Frightened', words: 'Flees in terror.' }] });
    // Its condition not in the game (switched off since): nothing put on, nothing said.
    const without = OFFERED.filter((c) => c.id !== 'dead');
    expect(atMost([], [{ id: 'exhaustion', value: 6 }], without)).toEqual({ list: [{ id: 'exhaustion', value: 6 }], reached: [] });
  });
});

describe('a token\'s number at the table', () => {
  let db;
  let app;
  let ids;
  beforeEach(async () => {
    db = await makeTestDb();
    const text = JSON.stringify(DEF);
    await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', ['sys_tiredtiredtired01', 'Tired', text, text]);
    await new Promise((resolve) => runtime.load(db, resolve));
    await run(db, "INSERT INTO global_settings (key, value) VALUES ('game_system', 'sys_tiredtiredtired01')");
    app = express();
    app.use(express.json());
    app.use('/api/locations', locationsRouteFactory(db, { emit: () => {} }, { emitUpdate: () => {}, recordAction: () => {} }));
    const add = async (name, shape, owner) => (await run(db, 'INSERT INTO locations (name, x, y, z, shape, owner) VALUES (?, 0, 0, 0, ?, ?)', [name, shape, owner])).lastID;
    ids = { ogre: await add('OGRE', 'enemy_rhombus', 'gm'), mira: await add('MIRA', 'rhombus', 'mira'), miraOnMap: await add('MIRA', 'rhombus', 'mira') };
  });
  const put = (id, conditions) => request(app).put(`/api/locations/${id}/conditions`).set({ Authorization: `Bearer ${GM}` }).send({ conditions });
  const stored = async (id) => JSON.parse((await get(db, 'SELECT conditions FROM locations WHERE id = ?', [id])).conditions);

  it('HEALTH sends the number: kept on every copy of a player\'s token; up to the most, DEAD put on and what was reached said', async () => {
    const one = await put(ids.mira, [{ id: 'exhaustion' }]);
    expect(one.body).toEqual({ id: ids.mira, conditions: [{ id: 'exhaustion', value: 1 }] });
    expect(await stored(ids.miraOnMap)).toEqual([{ id: 'exhaustion', value: 1 }]);
    const top = await put(ids.mira, [{ id: 'exhaustion', value: 6 }]);
    expect(top.body).toEqual({ id: ids.mira, conditions: [{ id: 'exhaustion', value: 6 }, { id: 'dead' }], reached: [{ id: 'exhaustion', name: 'Exhaustion', put: 'Dead' }] });
    expect(await stored(ids.miraOnMap)).toEqual([{ id: 'exhaustion', value: 6 }, { id: 'dead' }]);
    // Lowered to 0: off.
    expect((await put(ids.mira, [{ id: 'exhaustion', value: 0 }, { id: 'dead' }])).body.conditions).toEqual([{ id: 'dead' }]);
    expect((await put(ids.ogre, [{ id: 'frightened', value: 5 }])).body).toEqual({ error: 'Frightened\'s number must be a whole number from 0 to 4' });
  });

  it('put on by the game (stabilize\'s condition, putOn): got again as its own rule says, and AT THE MOST after', async () => {
    const row = async () => get(db, 'SELECT id, shape, owner, conditions FROM locations WHERE id = ?', [ids.ogre]);
    const put1 = async (id) => putOn(db, { runtime, system: 'sys_tiredtiredtired01', row: await row(), id });
    expect(await put1('exhaustion')).toBe(true);
    expect(await stored(ids.ogre)).toEqual([{ id: 'exhaustion', value: 1 }]);
    expect(await put1('exhaustion')).toBe(true);
    expect(await stored(ids.ogre)).toEqual([{ id: 'exhaustion', value: 2 }]);
    await run(db, 'UPDATE locations SET conditions = ? WHERE id = ?', [JSON.stringify([{ id: 'exhaustion', value: 5 }]), ids.ogre]);
    expect(await put1('exhaustion')).toBe(true);
    expect(await stored(ids.ogre)).toEqual([{ id: 'exhaustion', value: 6 }, { id: 'dead' }]);
    // Dead again: nothing to do.
    expect(await put1('dead')).toBe(false);
    expect(await put1('nowhere')).toBe(false);
  });
});
