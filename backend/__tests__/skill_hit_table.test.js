/**
 * A weapon's HIT at the table, whatever it rolls (approved mockup docs/mockups/weapon-rolls.html, all A, 2026-12-29): it answers the attack
 * waiting on the map, typed dice of any kind or a skill's own roll; what each person is told of it; the luck it spends; what its DAMAGE reads.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { createRequire } from 'module';
import jwt from 'jsonwebtoken';
import { makeTestDb, run, get } from './helpers/testDb.js';
import { drain, until } from './helpers/until.js';

process.env.JWT_SECRET = 'test-secret';
process.env.DICE_ANIM_MS = '0';
const require_ = createRequire(import.meta.url);
const runtime = require_('../systemBuilder/runtime');
const templates = require_('../sheets/templates');
const { marksOf } = require_('../systemBuilder/improveByUse');
const socketsFactory = (await import('../sockets/index.js')).default;

const ID = 'sys_00000000000000fb';
const GM = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');
// Every die is a D1 or set by its count, so what each comes to is known.
const SYSTEM = {
  format: 1, name: 'Skilled', core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'Abilities', stats: [{ id: 'ref', label: 'Reflex' }, { id: 'luck_stat', label: 'Luck' }] }, { id: 'skills', label: 'Skills', stats: [{ id: 'handgun', label: 'Handgun', tie: 'ref' }, { id: 'stealth', label: 'Stealth', tie: 'ref' }] }],
  rolls: [
    { id: 'check', label: 'CHECK', by: ['handgun'], dice: [{ count: '1', sides: 2 }], add: '@this + @tie', against: '10', changes: [{ id: 'aim', label: 'Aim', add: '5' }] },
    { id: 'pool', label: 'POOL', by: ['stealth'], read: 'count', at: 1, dice: [{ count: '@this + @tie', sides: 10 }], against: '1' },
  ],
  damage: { apply: 'auto', critical: { is: 'beaten', by: '50' } },
  items: { types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
    list: [
      { id: 'pistol', label: 'Pistol', type: 'weapons', values: { hit: 'roll handgun', damage: '@hit_by + 1' } },
      { id: 'club', label: 'Club', type: 'weapons', values: { hit: '2d6 + 30', damage: '4' } },
      { id: 'dart', label: 'Dart', type: 'weapons', values: { hit: 'roll stealth', damage: '2' } },
      { id: 'sword', label: 'Sword', type: 'weapons', values: { hit: '1d20 + 30', damage: '6' } },
    ] },
};
const SYSTEM_USED = { ...SYSTEM, core: { ...SYSTEM.core, advancement: ['use'] }, improve: { marked: 'success' } };
const PISTOL = 0; const CLUB = 1; const DART = 2; const SWORD = 3;

let db;
const setUp = async ({ change = () => {}, sheet = {} } = {}) => {
  db = await makeTestDb();
  await run(db, `CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT,
    players_history TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)`);
  const system = JSON.parse(JSON.stringify(SYSTEM));
  change(system);
  const def = JSON.stringify(system);
  await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Skilled', def, def]);
  await new Promise((resolve) => runtime.load(db, resolve));
  await run(db, 'INSERT INTO global_settings (key, value) VALUES (\'game_system\', ?)', [ID]);
  const data = { name: 'Kes', ref: 8, luck_stat: 3, handgun: 6, stealth: 2, inventory: JSON.stringify(['Pistol', 'Club', 'Dart', 'Sword'].map((name) => ({ name, qty: 1, carry: 'readied' }))), ...sheet };
  templates.applyDerived(ID, data);
  await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (\'kes\', ?, ?, 0)', [ID, JSON.stringify(data)]);
  const rat = (await run(db, 'INSERT INTO locations (name, shape, x, z, melee_ac, ranged_ac, hp_current, hp_max, hp_temp) VALUES (\'Rat\', \'friendly_rhombus\', 0, 0, 12, 12, 60, 60, 0)')).lastID;
  const everyone = []; const shared = [];
  let connection;
  const io = { on: (e, cb) => { if (e === 'connection') connection = cb; }, emit: (event, d) => { shared.push({ event, data: d }); for (const h of everyone) h.push({ event, data: d }); }, to: () => ({ emit: () => {} }) };
  socketsFactory(io, db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
  const join = async (who, identity) => {
    const heard = []; const handlers = {};
    everyone.push(heard);
    connection({ id: `skilled-${who}`, on: (e, fn) => { handlers[e] = fn; }, emit: (event, d) => heard.push({ event, data: d }), broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
    handlers.identify(identity);
    await drain(db);
    return { handlers, heard, lines: () => heard.filter((e) => e.event === 'diceRollBroadcast').map((e) => e.data) };
  };
  const gm = await join('gm', { userName: 'gm', isAdmin: true, token: GM });
  const kes = await join('kes', 'kes');
  const aim = async () => {
    const before = kes.heard.filter((e) => e.event === 'attackPending').length;
    kes.handlers.initiateAttack({ targetId: rat, attackType: 'melee' });
    await until(() => kes.heard.filter((e) => e.event === 'attackPending').length > before, { label: 'the attack' });
  };
  const results = () => shared.filter((e) => e.event === 'attackResult').map((e) => e.data);
  /** One of Kes's lines rolled: the answer, and what the GM and Kes were each told. */
  const roll = async (line, column, more = {}) => {
    const [n, m] = [gm.lines().length, kes.lines().length];
    const answer = await new Promise((ok) => kes.handlers.requestSheetRoll({ gear: { line, column, ...more } }, ok));
    if (!answer.ok) return { answer };
    await until(() => gm.lines().length > n && kes.lines().length > m, { label: 'heard' });
    return { answer, gm: gm.lines().at(-1), kes: kes.lines().at(-1) };
  };
  const sheetNow = async () => JSON.parse((await get(db, 'SELECT data FROM character_sheets WHERE username = \'kes\'')).data);
  const hp = async () => (await get(db, 'SELECT hp_current FROM locations WHERE id = ?', [rat])).hp_current;
  return { aim, roll, results, sheetNow, hp };
};
afterEach(async () => {
  await drain(db);
  await run(db, 'DELETE FROM custom_systems');
  await new Promise((ok) => runtime.load(db, ok));
  vi.restoreAllMocks();
});

describe('a HIT answers the attack waiting', () => {
  it('typed dice of any kind, not one d20 alone; its DAMAGE goes to that target', async () => {
    const t = await setUp();
    await t.aim();
    const hit = await t.roll(CLUB, 'hit');
    expect(hit.answer.hit).toBe(true);
    expect(hit.gm.historyString).toMatch(/^Kes rolled Club HIT .*→ RAT · VS (AC|DEFENSE) 12 · HIT$/);
    expect(hit.kes.historyString).toMatch(/→ RAT · HIT$/);
    await until(() => t.results().length === 1, { label: 'the result' });
    await t.roll(CLUB, 'damage');
    await until(async () => (await t.hp()) === 56, { label: 'the damage taken' });
  });
  it('one d20 as it always did, word for word', async () => {
    const t = await setUp();
    await t.aim();
    const hit = await t.roll(SWORD, 'hit');
    expect(hit.gm.historyString).toMatch(/^Kes rolled Sword HIT 1d20 \+ 30 \[\d+ \+ 30 = \d+\] → RAT · VS (AC|DEFENSE) 12 · HIT$/);
  });
  it('a skill\'s roll: the GM told what it was against and hit by, players only that it hit; its DAMAGE reads it, and is no more the next time', async () => {
    const t = await setUp();
    await t.aim();
    // 14 and a D2: 15 or 16 against 12.
    const hit = await t.roll(PISTOL, 'hit');
    const by = hit.gm.total - 12;
    expect([3, 4]).toContain(by);
    expect(hit.gm.historyString).toMatch(new RegExp(`^Kes rolled Pistol HIT \\(HANDGUN\\) .*→ RAT · VS (AC|DEFENSE) 12 · HIT · BY ${by}$`));
    expect(hit.kes.historyString).toMatch(/→ RAT · HIT$/);
    expect(hit.kes.historyString).not.toMatch(/12|BY/);
    const damage = await t.roll(PISTOL, 'damage');
    expect([damage.gm.total, damage.gm.historyString]).toEqual([by + 1, expect.stringContaining(`DAMAGE (HIT BY ${by})`)]);
    await until(async () => (await t.hp()) === 60 - by - 1, { label: 'the damage taken' });
  });
  it('dice that are counted, against the defense as any total is', async () => {
    const t = await setUp();
    await t.aim();
    // Ten dice, each counting: 10 against 12.
    const miss = await t.roll(DART, 'hit');
    expect([miss.answer.hit, miss.gm.total]).toEqual([false, 10]);
    expect(miss.gm.historyString).toMatch(/· MISS$/);
  });
});

describe('with no attack waiting', () => {
  it('a skill\'s HIT is against its roll\'s own number, and its DAMAGE reads what it won by; before any, there is none to go by', async () => {
    const t = await setUp();
    const none = await t.roll(PISTOL, 'damage');
    expect([none.gm.total, none.gm.historyString]).toEqual([1, expect.stringContaining('NO HIT TO GO BY: HIT BY 0')]);
    const hit = await t.roll(PISTOL, 'hit');
    expect(hit.answer).toEqual({ ok: true, hit: null });
    const damage = await t.roll(PISTOL, 'damage');
    expect([damage.gm.total, damage.gm.historyString]).toEqual([hit.gm.total - 10 + 1, expect.stringContaining(`ROLL WON BY ${hit.gm.total - 10}`)]);
    expect(t.results()).toEqual([]);
  });
});

describe('what a skill\'s roll takes with it', () => {
  it('IMPROVE BY USE marks the skill, by whether it hit', async () => {
    const t = await setUp({ change: (d) => { d.core.advancement = ['use']; d.improve = { marked: 'success' }; } });
    await t.aim();
    expect((await t.roll(DART, 'hit')).answer.hit).toBe(false);
    await t.aim();
    expect((await t.roll(PISTOL, 'hit')).answer.hit).toBe(true);
    await until(async () => marksOf(SYSTEM_USED, await t.sheetNow()).includes('handgun'), { label: 'the skill marked' });
    // The one that missed isn't, though ten dice counted against its own 1.
    expect(marksOf(SYSTEM_USED, await t.sheetNow())).toEqual(['handgun']);
  });
  const LUCKY = (d) => { d.luck = { name: 'LUCK', most: '@luck_stat', each: 'plus', on: 'all', refills: ['long_rest'] }; };
  it('its changes; one it hasn\'t changes nothing, as on the skill\'s own ROLL', async () => {
    const t = await setUp();
    expect((await t.roll(PISTOL, 'hit', { changes: ['aim'] })).gm.total).toBeGreaterThanOrEqual(20);
    expect((await t.roll(PISTOL, 'hit', { changes: ['nothing_of_it'] })).gm.total).toBeLessThanOrEqual(16);
  });
  it('luck, spent on the sheet; typed dice never do', async () => {
    const t = await setUp({ change: LUCKY });
    const lucky = await t.roll(PISTOL, 'hit', { luck: 2 });
    expect(lucky.gm.total).toBeGreaterThanOrEqual(17);
    const left = (s) => s._luck;
    await until(async () => left(await t.sheetNow()) === 1, { label: 'the luck spent' });
    await t.roll(CLUB, 'hit', { luck: 1 });
    await drain(db);
    expect(left(await t.sheetNow())).toBe(1);
  });
});
