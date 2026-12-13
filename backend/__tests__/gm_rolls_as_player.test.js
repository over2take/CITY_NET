import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'module';
import jwt from 'jsonwebtoken';
import { makeTestDb, run, all } from './helpers/testDb.js';
import { drain, until } from './helpers/until.js';

/**
 * The GM plays a player's sheet as the player does (2026-12-12, the user: the GM's view of a player's sheet "should be the
 * same as the user view in case the GM needs to play as them"): a roll or a reading naming the player (`username`, no token
 * named) is the player's, from their sheet and in the log as theirs. Only the GM may name someone; a player naming another
 * rolls their own, as ever.
 */

process.env.JWT_SECRET = 'test-secret';
process.env.DICE_ANIM_MS = '0';
const require_ = createRequire(import.meta.url);
const runtime = require_('../systemBuilder/runtime');
const socketsFactory = (await import('../sockets/index.js')).default;

const ID = 'sys_gmrollsasplayer12';
const GAME = {
  format: 1, name: 'Played As',
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits', min: 1, max: 20 }] }],
  items: {
    types: [{ id: 'gear', label: 'GEAR', one: 'Gear', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
    list: [{ id: 'dart', label: 'Dart', type: 'gear', values: { hit: '@wits + 1', damage: '3' } }],
  },
};
const line = (name) => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '' });

const setUp = async () => {
  const db = await makeTestDb();
  await run(db, `CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT,
    players_history TEXT, seen_by TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)`);
  const def = JSON.stringify(GAME);
  await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Played As', def, def]);
  await new Promise((resolve) => runtime.load(db, resolve));
  await run(db, 'INSERT INTO global_settings (key, value) VALUES (\'game_system\', ?)', [ID]);
  // Sam's Wits 5, Rook's 9: whose sheet a roll read shows in its total.
  await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (\'sam\', ?, ?, 0)', [ID, JSON.stringify({ name: 'Sam', wits: 5, inventory: JSON.stringify([line('Dart')]) })]);
  await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (\'rook\', ?, ?, 0)', [ID, JSON.stringify({ name: 'Rook', wits: 9, inventory: JSON.stringify([line('Dart')]) })]);
  let connection;
  socketsFactory({ on: (e, cb) => { if (e === 'connection') connection = cb; }, emit: () => {}, to: () => ({ emit: () => {} }) },
    db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
  const join = async (who, identity) => {
    const handlers = {};
    connection({ id: `as-${who}`, on: (e, fn) => { handlers[e] = fn; }, emit: () => {}, broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
    handlers.identify(identity);
    await drain(db);
    return handlers;
  };
  const gm = await join('gm', { userName: 'gm', isAdmin: true, token: jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret') });
  const rook = await join('rook', 'rook');
  const rolls = () => all(db, 'SELECT username, total, historyString FROM dice_rolls ORDER BY id');
  return { db, gm, rook, rolls };
};

describe('the GM rolling as a player', () => {
  it('a line of the player\'s gear, from their sheet, in the log as theirs', async () => {
    const { gm, rolls } = await setUp();
    const answers = [];
    gm.requestSheetRoll({ gear: { line: 0, column: 'hit' }, username: 'sam' }, (a) => answers.push(a));
    await until(async () => (await rolls()).length === 1, { label: 'the roll logged' });
    const [roll] = await rolls();
    expect(roll.username).toBe('sam');
    // Sam's Wits 5, + 1.
    expect(roll.total).toBe(6);
    // Said as when Sam rolls it: by the name he signs in with.
    expect(roll.historyString).toMatch(/^sam rolled Dart HIT/);
    expect(answers[0]).toMatchObject({ ok: true });
  });

  it('the worked-out numbers read on the player\'s sheet, one line and all', async () => {
    const { gm } = await setUp();
    const one = await new Promise((resolve) => gm.readGearDice({ text: '@wits + 1', username: 'sam' }, resolve));
    expect(one).toMatchObject({ ok: true, low: 6, high: 6 });
    const all2 = await new Promise((resolve) => gm.readGearLines({ texts: ['@wits + 1'], username: 'rook' }, resolve));
    expect(all2).toMatchObject({ ok: true, reads: [{ ok: true, low: 10, high: 10 }] });
  });

  it('only the GM names someone: a player naming another rolls their own', async () => {
    const { rook, rolls } = await setUp();
    rook.requestSheetRoll({ gear: { line: 0, column: 'hit' }, username: 'sam' });
    await until(async () => (await rolls()).length === 1, { label: 'the roll logged' });
    const [roll] = await rolls();
    expect(roll.username).toBe('rook');
    expect(roll.total).toBe(10);
    const read = await new Promise((resolve) => rook.readGearDice({ text: '@wits + 1', username: 'sam' }, resolve));
    expect(read).toMatchObject({ low: 10 });
  });

  it('a player with no sheet here: nothing rolled', async () => {
    const { gm, db, rolls } = await setUp();
    gm.requestSheetRoll({ gear: { line: 0, column: 'hit' }, username: 'nobody' });
    await drain(db);
    expect(await rolls()).toEqual([]);
  });
});
