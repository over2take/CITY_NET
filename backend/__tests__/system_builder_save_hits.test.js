import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'module';
import jwt from 'jsonwebtoken';
import { makeTestDb, run, get, all } from './helpers/testDb.js';
import { drain, until } from './helpers/until.js';

/**
 * A save spell at a target (9d6c3a; approved mockup docs/mockups/save-spell-target.html, 2026-12-12, all A; the user: "the same
 * attack process we already have"). Kes attacks Jack and casts Ember Fan, a spell with a SAVE and no HIT: its DAMAGE, sent aimed,
 * uses the attack as a HIT would and reaches Jack; with a SAVE it waits for the GM even where damage is applied at once (answer
 * 1 A), kept with what HALF would take, each part halved before Jack's fire resistance (13 → 6 → 3). The GM's HALF takes that,
 * NONE takes nothing; the log says SAVED. The save itself is the table's: nothing rolls for Jack.
 */

process.env.JWT_SECRET = 'test-secret';
process.env.DICE_ANIM_MS = '0';
const require_ = createRequire(import.meta.url);
const runtime = require_('../systemBuilder/runtime');
const { shownTo, appliedWords, dismissedWords, keepHit, waitingOnLines } = require_('../tokens/waitingHits');
const { hitOnTarget } = require_('../tokens/hitOnTarget');
const socketsFactory = (await import('../sockets/index.js')).default;

const ID = 'sys_savehitssavehits1';
const GM = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');
const SYSTEM = {
  format: 1, name: 'Save Hits', core: { health: { model: 'pool' } },
  items: {
    types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [
      { id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'save', label: 'SAVE', kind: 'text' },
      { id: 'heals', label: 'HEALS', kind: 'dice' },
    ] }],
    list: [
      // 13 FIRE every time: Jack resists fire, so 6; on a save 6, then 3.
      { id: 'fan', label: 'Ember Fan', type: 'spells', values: { level: 0, damage: '13 FIRE', save: 'MIGHT · DC 8 · HALF' } },
      { id: 'bolt', label: 'Arc Bolt', type: 'spells', values: { level: 0, damage: '13 FIRE', heals: '2d4' } },
    ],
  },
  damage: { apply: 'auto' },
};
const line = (name) => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type: 'spells' });

const setUp = async ({ apply = null } = {}) => {
  const db = await makeTestDb();
  await run(db, `CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT,
    players_history TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)`);
  const def = JSON.stringify(SYSTEM);
  await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Save Hits', def, def]);
  await new Promise((resolve) => runtime.load(db, resolve));
  await run(db, 'INSERT INTO global_settings (key, value) VALUES (\'game_system\', ?)', [ID]);
  if (apply) await run(db, 'INSERT INTO global_settings (key, value) VALUES (\'apply_damage\', ?)', [apply]);
  await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (\'kes\', ?, ?, 0)', [ID, JSON.stringify({ name: 'Kes', inventory: JSON.stringify([line('Ember Fan'), line('Arc Bolt')]) })]);
  await run(db, 'INSERT INTO locations (name, shape, owner, x, z, battle_map_id, floor_index, melee_ac, ranged_ac, hp_current, hp_max, hp_temp) VALUES (\'Kes\', \'rhombus\', \'kes\', 1, 1, 7, 0, 10, 10, 20, 20, 0)');
  const jack = (await run(db, 'INSERT INTO locations (name, shape, x, z, battle_map_id, floor_index, melee_ac, ranged_ac, hp_current, hp_max, hp_temp) VALUES (\'Jack\', \'enemy_rhombus\', 3, 4, 7, 0, 30, 30, 20, 20, 0)')).lastID;
  const sheet = await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc, npc_label) VALUES (\'gm\', ?, ?, 1, \'Jack\')', [ID, JSON.stringify({ name: 'Jack', _resistances: [{ kind: 'resist', type: 'fire' }] })]);
  await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, ?)', [jack, sheet.lastID]);

  const shared = [];
  let connection;
  socketsFactory({ on: (e, cb) => { if (e === 'connection') connection = cb; }, emit: (event, data) => shared.push({ event, data }), to: () => ({ emit: () => {} }) },
    db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
  const join = async (who, identity) => {
    const handlers = {};
    const heard = [];
    connection({ id: `save-${who}`, on: (e, fn) => { handlers[e] = fn; }, emit: (event, d) => heard.push({ event, data: d }), broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
    handlers.identify(identity);
    await drain(db);
    return { handlers, heard };
  };
  const gm = await join('gm', { userName: 'gm', isAdmin: true, token: GM });
  const kes = await join('kes', 'kes');
  const lines = async () => (await all(db, 'SELECT historyString FROM dice_rolls ORDER BY id')).map((r) => r.historyString);
  const hp = async () => (await get(db, 'SELECT hp_current FROM locations WHERE id = ?', [jack])).hp_current;
  const waiting = () => all(db, 'SELECT * FROM waiting_hits ORDER BY id');
  const attack = async () => {
    const before = kes.heard.filter((e) => e.event === 'attackPending').length;
    kes.handlers.initiateAttack({ targetId: jack, attackType: 'melee' });
    await until(() => kes.heard.filter((e) => e.event === 'attackPending').length > before, { label: 'the attack waiting' });
  };
  const roll = (gear) => new Promise((resolve) => kes.handlers.requestSheetRoll({ gear }, resolve));
  const act = (payload) => new Promise((resolve) => gm.handlers.waitingHitAct({ locationId: jack, ...payload }, resolve));
  return { db, jack, gm, kes, shared, lines, hp, waiting, attack, roll, act };
};

describe('a save spell cast at the target of an attack', () => {
  it('its aimed DAMAGE uses the attack and waits on Jack with its SAVE, though damage is applied at once; HALF takes 3', async () => {
    const t = await setUp();
    await t.attack();
    expect(await t.roll({ line: 0, column: 'damage', aim: true })).toEqual({ ok: true, hit: null });
    // The attack over, drawn as a HIT; nothing rolled to hit.
    await until(() => t.shared.some((e) => e.event === 'attackResult'), { label: 'the attack resolved' });
    expect(t.shared.find((e) => e.event === 'attackResult').data).toMatchObject({ hit: true, targetId: t.jack, attackType: 'ranged', animation: 'shot', damageType: 'fire' });
    await until(async () => (await t.waiting()).length === 1, { label: 'the hit kept' });
    const [hit] = await t.waiting();
    expect(hit).toMatchObject({ location_id: t.jack, taken: 6, rolled: 13, save: 'MIGHT · DC 8 · HALF', half_taken: 3, what: 'Ember Fan', from_name: 'Kes' });
    expect(await t.hp()).toBe(20);
    // The attack is over: a d20 after it settles nothing more.
    t.kes.handlers.requestDiceRoll({ userName: 'kes', diceCounts: { 20: 1 }, modifiers: [], color: '#0f0' });
    await until(async () => (await t.lines()).length === 2, { label: 'the d20' });
    // Still waiting, it would have said "→ JACK · VS AC 30 · MISS".
    expect((await t.lines())[1]).not.toMatch(/→/);
    expect(t.shared.filter((e) => e.event === 'attackResult')).toHaveLength(1);
    // The line: what a save leaves, the SAVE's words, then where it went on a line of its own.
    await until(async () => (await t.lines()).length >= 1, { label: 'the line kept' });
    expect((await t.lines())[0]).toMatch(/= 13 FIRE DMG → 6 FIRE DMG on a save\nSAVE: MIGHT · DC 8\n→ JACK · .*WOULD TAKE 6 OF 13/);

    // The tray told it a SAVE's, with what ALL and HALF would take (9d6c3b).
    await until(async () => Number.isInteger((await t.waiting())[0].roll_id), { label: 'tied to its line' });
    const rollId = (await t.waiting())[0].roll_id;
    const told = await new Promise((resolve) => t.gm.handlers.waitingOnLines({ rollIds: [rollId] }, resolve));
    expect(told).toEqual({ ok: true, lines: [{ rollId, hitId: hit.id, locationId: t.jack, save: 'MIGHT · DC 8 · HALF', taken: 6, halfTaken: 3 }] });

    // Jack saved: HALF.
    expect(await t.act({ act: 'half', hitId: hit.id })).toEqual({ ok: true, done: 1 });
    expect(await t.hp()).toBe(17);
    expect(await t.waiting()).toEqual([]);
    await until(async () => (await t.lines()).some((l) => /SAVED: HALF/.test(l)), { label: 'HALF said' });
    expect((await t.lines()).at(-1)).toBe('APPLIED BY GM · SAVED: HALF · JACK TAKES 3 OF 13 (from KES · Ember Fan)');
  });

  it('aimed, a DICE that isn\'t a to-hit uses nothing: the attack still waits', async () => {
    const t = await setUp();
    await t.attack();
    expect(await t.roll({ line: 1, column: 'heals', aim: true })).toEqual({ ok: true, hit: null });
    await drain(t.db);
    expect(t.shared.some((e) => e.event === 'attackResult')).toBe(false);
    // Its DAMAGE, aimed, still reaches Jack.
    await t.roll({ line: 1, column: 'damage', aim: true });
    await until(async () => (await t.hp()) === 14, { label: 'the damage applied' });
  });

  it('a SAVE of only spaces is none: applied at once', async () => {
    const t = await setUp();
    const done = await new Promise((resolve) => hitOnTarget(t.db, { system: ID, definition: SYSTEM, health: runtime.health(ID), targetId: t.jack,
      made: { value: 13, parts: [{ value: 13, label: 'FIRE', type: 'fire' }] }, from: { name: 'Kes', what: 'Ember Fan' }, save: '   ' }, resolve));
    expect(done).toMatchObject({ applied: true });
    expect(await t.hp()).toBe(14);
    expect(await t.waiting()).toEqual([]);
  });

  it('NONE: nothing taken, the log saying SAVED; ALL: the whole, as APPLY', async () => {
    const t = await setUp();
    await t.attack();
    await t.roll({ line: 0, column: 'damage', aim: true });
    await until(async () => (await t.waiting()).length === 1, { label: 'the first kept' });
    const [first] = await t.waiting();
    expect(await t.act({ act: 'dismiss', hitId: first.id })).toEqual({ ok: true, done: 1 });
    expect(await t.hp()).toBe(20);
    await until(async () => (await t.lines()).some((l) => /SAVED: NONE/.test(l)), { label: 'NONE said' });
    expect((await t.lines()).at(-1)).toBe('SAVED: NONE BY GM · Ember Fan on JACK');

    await t.attack();
    await t.roll({ line: 0, column: 'damage', aim: true });
    await until(async () => (await t.waiting()).length === 1, { label: 'the second kept' });
    const [second] = await t.waiting();
    expect(await t.act({ act: 'apply', hitId: second.id })).toEqual({ ok: true, done: 1 });
    expect(await t.hp()).toBe(14);
  });

  it('a spell with no SAVE cast at the target: applied at once, as a HIT\'s damage is; no HALF for it', async () => {
    const t = await setUp();
    await t.attack();
    await t.roll({ line: 1, column: 'damage', aim: true });
    await until(async () => (await t.hp()) === 14, { label: 'applied at once' });
    expect(await t.waiting()).toEqual([]);
    // A hit with no SAVE waiting (a game that confirms), and HALF asked of it: refused.
    await new Promise((resolve) => keepHit(t.db, { location_id: t.jack, system: ID, target_name: 'Jack', taken: 6, rolled: 13, from_name: 'Kes', what: 'Arc Bolt', words: 'x', totals_hidden: 0 }, resolve));
    const [plain] = await t.waiting();
    expect(await t.act({ act: 'half', hitId: plain.id })).toEqual({ ok: false, error: 'Only a hit with a SAVE is taken by half' });
    expect(await t.hp()).toBe(14);
  });

  it('not aimed, or no attack waiting: only rolled, the attack still waiting for its own', async () => {
    const t = await setUp();
    await t.roll({ line: 0, column: 'damage', aim: true });
    await t.attack();
    await t.roll({ line: 0, column: 'damage' });
    await until(async () => (await t.lines()).length === 2, { label: 'both rolled' });
    expect((await t.lines()).every((l) => !/→ JACK/.test(l))).toBe(true);
    expect(await t.waiting()).toEqual([]);
    expect(t.shared.some((e) => e.event === 'attackResult')).toBe(false);
  });

  it('a game that applies nothing still applies nothing, and keeps nothing', async () => {
    const t = await setUp({ apply: 'off' });
    await t.attack();
    await t.roll({ line: 0, column: 'damage', aim: true });
    await until(async () => (await t.lines()).length === 1, { label: 'the line kept' });
    expect((await t.lines())[0]).toMatch(/→ JACK · .*NOT APPLIED: APPLY DAMAGE IS OFF/);
    expect(await t.waiting()).toEqual([]);
  });
});

describe('a kept SAVE, as shown and said', () => {
  const hit = { id: 1, target_name: 'Jack', taken: 6, rolled: 13, half_taken: 3, from_name: 'Kes', what: 'Ember Fan', words: 'w', players: null, totals_hidden: 0, created_at: 'now', save: 'MIGHT · DC 8 · HALF' };

  it('its SAVE and what HALF would take, where APPLY\'s number is shown; neither for a hit with none', () => {
    expect(shownTo([hit], { may: true, editor: true }).hits[0]).toMatchObject({ save: 'MIGHT · DC 8 · HALF', halfTaken: 3, taken: 6 });
    expect(shownTo([{ ...hit, totals_hidden: 1 }], { may: true, editor: false }).hits[0]).toMatchObject({ save: 'MIGHT · DC 8 · HALF', halfTaken: null, taken: null });
    const { save: _s, half_taken: _h, ...plain } = hit;
    expect(shownTo([{ ...plain, save: null, half_taken: null }], { may: true, editor: true }).hits[0]).not.toHaveProperty('save');
  });

  it('HALF\'s and NONE\'s words; an APPLY and a DISMISS of any other hit as before', () => {
    expect(appliedWords(hit, 'gm', { half: true })).toEqual({ words: 'APPLIED BY GM · SAVED: HALF · JACK TAKES 3 OF 13 (from KES · Ember Fan)' });
    expect(appliedWords({ ...hit, totals_hidden: 1 }, 'gm', { half: true })).toEqual({ words: 'APPLIED BY GM · SAVED: HALF · JACK TAKES 3 OF 13 (from KES · Ember Fan)', players: 'APPLIED BY GM · SAVED: HALF · JACK (from KES · Ember Fan)' });
    expect(appliedWords(hit, 'gm')).toEqual({ words: 'APPLIED BY GM · JACK TAKES 6 OF 13 (from KES · Ember Fan)' });
    expect(dismissedWords(hit, 'gm')).toEqual({ words: 'SAVED: NONE BY GM · Ember Fan on JACK' });
    expect(dismissedWords({ ...hit, save: null }, 'mira')).toEqual({ words: 'DISMISSED BY MIRA · Ember Fan on JACK' });
  });
});

describe('the tray told a SAVE\'s amounts (9d6c3b)', () => {
  it('to the GM always; to a player applying their own character\'s, only where its numbers aren\'t kept from them', async () => {
    const t = await setUp();
    const own = (await get(t.db, 'SELECT id FROM locations WHERE owner = ?', ['kes'])).id;
    const keep = (rollId, hidden) => new Promise((resolve) => keepHit(t.db, { location_id: own, system: ID, target_name: 'Kes', taken: 6, rolled: 13, half_taken: 3, save: 'DEX · HALF',
      from_name: 'Jack', what: 'Spit', words: 'x', totals_hidden: hidden, roll_id: rollId }, resolve));
    await keep(71, 1);
    await keep(72, 0);
    const ask = (caller) => new Promise((resolve) => waitingOnLines(t.db, [71, 72], ID, caller, resolve));
    const gm = await ask({ editor: true });
    expect(gm.map((l) => [l.rollId, l.taken, l.halfTaken])).toEqual([[71, 6, 3], [72, 6, 3]]);
    const kes = await ask({ player: 'kes' });
    expect(kes.map((l) => [l.rollId, l.save, l.taken, l.halfTaken])).toEqual([[71, 'DEX · HALF', null, null], [72, 'DEX · HALF', 6, 3]]);
  });
});
