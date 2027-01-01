/**
 * Armor that takes damage off, at the table (approved mockup docs/mockups/armor.html, all A, 2026-12-29): a hit's damage meets what its target
 * wears, on a player's sheet or an NPC's; what it uses up is written to that sheet with it; a hit that waited is worked out again when it is
 * applied, so two never use the same soak; a weapon that halves armor does by SEND TO as well; players are told an NPC's once it is revealed.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { createRequire } from 'module';
import jwt from 'jsonwebtoken';
import { makeTestDb, run, get, all } from './helpers/testDb.js';
import { drain, until } from './helpers/until.js';

process.env.JWT_SECRET = 'test-secret';
process.env.DICE_ANIM_MS = '0';
const require_ = createRequire(import.meta.url);
const runtime = require_('../systemBuilder/runtime');
const { hitOnTarget, takeOff } = require_('../tokens/hitOnTarget');
const socketsFactory = (await import('../sockets/index.js')).default;

const ID = 'sys_armorarmorarmor01';
const GM = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');
const ARMOR = { is: 'armor.plate', several: 'best', wears: 'through', by: 1, soak: 'shield.left' };
const SYSTEM = ({ apply = 'auto', armor = ARMOR, damage = {}, ...more } = {}) => ({
  format: 1, name: 'Plates', core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'tough', label: 'Toughness' }] }],
  items: {
    types: [
      { id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'save', label: 'SAVE', kind: 'text' }] },
      { id: 'armor', label: 'ARMOR', one: 'Armor', columns: [{ id: 'plate', label: 'PLATE', kind: 'count', button: 'ABLATE' }, { id: 'die', label: 'TAKES OFF', kind: 'dice' }] },
      { id: 'shield', label: 'SHIELDS', one: 'Shield', columns: [{ id: 'left', label: 'SHIELD', kind: 'count', button: 'USE' }] },
    ],
    list: [
      { id: 'rifle', label: 'Rifle', type: 'weapons', values: { damage: '18' } },
      { id: 'blade', label: 'Blade', type: 'weapons', values: { damage: '18' }, armor_counts: 'half' },
      { id: 'blast', label: 'Blast', type: 'weapons', values: { damage: '18', save: 'WITS · HALF' } },
      { id: 'vest', label: 'Vest', type: 'armor', values: { plate: 11, die: '1d6' } },
      { id: 'panel', label: 'Panel', type: 'shield', values: { left: 15 } },
    ],
  },
  damage: { apply, ...(armor ? { armor } : {}), ...damage },
  ...more,
});
const line = (name) => ({ name, qty: 1, enc: '', bundled: false, carry: 'readied', location: '' });
const WORN = (...names) => ({ inventory: JSON.stringify(names.map(line)), _worn: Object.fromEntries(names.map((n) => [n.toLowerCase(), { worn: true }])) });

let db;
const setUp = async ({ system = SYSTEM(), troll = { name: 'Troll', ...WORN('Vest') }, bram = { name: 'Bram', ...WORN('Vest') }, settings = { hit_totals_gm_only: '0' } } = {}) => {
  db = await makeTestDb();
  await run(db, `CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT,
    players_history TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)`);
  const def = JSON.stringify(system);
  await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Plates', def, def]);
  await new Promise((resolve) => runtime.load(db, resolve));
  for (const [key, value] of Object.entries({ game_system: ID, ...settings })) await run(db, 'INSERT INTO global_settings (key, value) VALUES (?, ?)', [key, value]);
  await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (\'kes\', ?, ?, 0)', [ID, JSON.stringify({ name: 'Kes', inventory: JSON.stringify(['Rifle', 'Blade', 'Blast'].map(line)) })]);
  await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (\'bram\', ?, ?, 0)', [ID, JSON.stringify(bram)]);
  const trollId = (await run(db, 'INSERT INTO locations (name, shape, x, z, melee_ac, ranged_ac, hp_current, hp_max, hp_temp) VALUES (\'Troll\', \'friendly_rhombus\', 0, 0, 0, 0, 60, 60, 0)')).lastID;
  const bramId = (await run(db, 'INSERT INTO locations (name, shape, owner, x, z, melee_ac, hp_current, hp_max, hp_temp) VALUES (\'Bram\', \'rhombus\', \'bram\', 0, 0, 0, 60, 60, 0)')).lastID;
  const sheet = await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc, npc_label) VALUES (\'gm\', ?, ?, 1, \'Troll\')', [ID, JSON.stringify(troll)]);
  await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, ?)', [trollId, sheet.lastID]);

  const shared = [];
  const everyone = [];
  let connection;
  const io = { on: (e, cb) => { if (e === 'connection') connection = cb; }, emit: (event, data) => { shared.push({ event, data }); for (const h of everyone) h.push({ event, data }); }, to: () => ({ emit: () => {} }) };
  socketsFactory(io, db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
  const join = async (who, identity) => {
    const heard = [];
    everyone.push(heard);
    const handlers = {};
    connection({ id: `armor-${who}`, on: (e, fn) => { handlers[e] = fn; }, emit: (event, d) => heard.push({ event, data: d }), broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
    handlers.identify(identity);
    await drain(db);
    const ask = (event, payload) => new Promise((resolve) => handlers[event](payload, resolve));
    const lines = () => heard.filter((e) => e.event === 'diceRollBroadcast').map((e) => e.data);
    return { handlers, heard, ask, lines, said: () => lines().at(-1).historyString };
  };
  const gm = await join('gm', { userName: 'gm', isAdmin: true, token: GM });
  const kes = await join('kes', 'kes');
  const hp = async (id) => (await get(db, 'SELECT hp_current FROM locations WHERE id = ?', [id])).hp_current;
  /** What somebody's gear has left: { vest: { plate: 10 } }, a line that has spent nothing left out. */
  const spent = async (npc) => {
    const row = await get(db, npc ? 'SELECT data FROM character_sheets WHERE is_npc = 1' : 'SELECT data FROM character_sheets WHERE username = \'bram\'');
    const data = JSON.parse(row.data);
    return { left: Object.fromEntries(JSON.parse(data.inventory).filter((l) => l.counts).map((l) => [l.name, l.counts])), armor: data._worked && data._worked.armor };
  };
  /** Kes rolls a line's DAMAGE: 0 the Rifle, 1 the Blade, 2 the Blast. */
  const roll = async (gear) => {
    const [n, m] = [gm.lines().length, kes.lines().length];
    kes.handlers.requestSheetRoll({ gear: { line: gear, column: 'damage' } });
    await until(() => gm.lines().length > n && kes.lines().length > m && /DAMAGE/.test(gm.said()), { label: 'the damage heard' });
    await until(async () => (await get(db, 'SELECT COUNT(*) AS n FROM dice_rolls WHERE historyString = ?', [gm.said()])).n > 0, { label: 'kept' });
    return { gm: gm.said().replace(/^.*?→ /, ''), kes: kes.said().replace(/^.*?→ /, '') };
  };
  /** Kes attacks a token and hits, then rolls a line's DAMAGE at it. */
  const hit = async (targetId, gear = 0) => {
    const before = kes.heard.filter((e) => e.event === 'attackPending').length;
    kes.handlers.initiateAttack({ targetId, attackType: 'melee' });
    await until(() => kes.heard.filter((e) => e.event === 'attackPending').length > before, { label: 'the attack' });
    const n = shared.filter((e) => e.event === 'attackResult').length;
    kes.handlers.requestDiceRoll({ userName: 'kes', diceCounts: { 20: 1 }, modifiers: [], color: '#0f0' });
    await until(() => shared.filter((e) => e.event === 'attackResult').length > n, { label: 'the hit' });
    return roll(gear);
  };
  const act = async (payload) => {
    const n = gm.lines().length;
    const r = await gm.ask('waitingHitAct', payload);
    await until(() => gm.lines().length > n, { label: 'said' });
    return r;
  };
  return { gm, kes, hp, spent, roll, hit, act, troll: trollId, bram: bramId, shared };
};
afterEach(() => vi.restoreAllMocks());

describe('taken at once', () => {
  it('a player\'s: off the hit, worn down on their sheet with it, their sheet told, everybody told', async () => {
    const t = await setUp();
    const said = await t.hit(t.bram);
    expect(said.gm).toBe('BRAM · ARMOR STOPS 11 · TAKES 7 OF 18 · PLATE WEARS DOWN 11 → 10');
    expect(said.kes).toBe(said.gm);
    expect(await t.hp(t.bram)).toBe(53);
    // The sheet shows it at once: its line, and what is worked out for the bar under its health.
    expect(await t.spent()).toEqual({ left: { Vest: { plate: 10 } }, armor: { off: { label: 'PLATE', now: 10, most: 11, text: '10 OF 11' } } });
    expect(t.shared.some((e) => e.event === 'sheetUpdated' && e.data.username === 'bram')).toBe(true);
    expect((await t.hit(t.bram)).gm).toBe('BRAM · ARMOR STOPS 10 · TAKES 8 OF 18 · PLATE WEARS DOWN 10 → 9');
  });

  it('an NPC\'s: the GM told all of it, players none until it is revealed; a weapon that halves it halves it', async () => {
    const t = await setUp();
    const said = await t.hit(t.troll, 1);
    expect(said.gm).toBe('TROLL · ARMOR STOPS 6 (HALF OF 11) · HIDDEN FROM PLAYERS · TAKES 12 OF 18 · PLATE WEARS DOWN 11 → 10');
    // Neither the armor nor what it took, which would tell them.
    expect(said.kes).toBe('TROLL');
    expect(await t.hp(t.troll)).toBe(48);
    expect((await t.spent(true)).left).toEqual({ Vest: { plate: 10 } });
    const shown = await setUp({ troll: { name: 'Troll', ...WORN('Vest'), _revealed: ['_armor'] } });
    const told = await shown.hit(shown.troll);
    expect(told.kes).toBe('TROLL · ARMOR STOPS 11 · TAKES 7 OF 18 · PLATE WEARS DOWN 11 → 10');
    expect(told.gm).toBe(told.kes);
  });

  it('a hit soaked whole takes nothing, in any kind of health, and the soak is still used', async () => {
    const t = await setUp({ system: SYSTEM({ core: { health: { model: 'typed', types: [{ id: 'bashing', label: 'Bashing' }] } } }), troll: { name: 'Troll', ...WORN('Vest', 'Panel') }, settings: {} });
    const big = await t.hit(t.troll);
    expect(big.gm).toBe('TROLL · SHIELD STOPS 15: 15 → 0 · ARMOR STOPS 3 (UP TO 11) · HIDDEN FROM PLAYERS · TAKES 0 OF 18');
    expect((await t.spent(true)).left).toEqual({ Panel: { left: 0 } });
    expect(await t.hp(t.troll)).toBe(60);
  });

  it('wears down on a critical alone, where the game says so', async () => {
    const at20 = { critical: { is: 'face', at: '1', does: 'say' } };
    const t = await setUp({ system: SYSTEM({ armor: { is: 'armor.plate', wears: 'crit' }, damage: at20 }) });
    // Any face is critical here.
    expect((await t.hit(t.bram)).gm).toBe('BRAM · ARMOR STOPS 11 · TAKES 7 OF 18 · PLATE WEARS DOWN 11 → 10');
    const never = await setUp({ system: SYSTEM({ armor: { is: 'armor.plate', wears: 'crit' }, damage: { critical: { is: 'face', at: '21', does: 'say' } } }) });
    expect((await never.hit(never.bram)).gm).toBe('BRAM · ARMOR STOPS 11 · TAKES 7 OF 18');
    expect((await never.spent()).left).toEqual({});
  });

  it('a game that says nothing of armor is as it was, whatever is worn', async () => {
    const t = await setUp({ system: SYSTEM({ armor: null }) });
    expect((await t.hit(t.bram, 1)).gm).toBe('BRAM · TAKES 18');
    expect(await t.spent()).toEqual({ left: {}, armor: undefined });
  });
});

describe('waiting under CONFIRM', () => {
  const BOTH = { bram: { name: 'Bram', ...WORN('Vest', 'Panel') } };

  it('uses nothing up until it is applied; the second of two is worked out again as the first left the armor', async () => {
    const t = await setUp({ system: SYSTEM({ apply: 'confirm' }), ...BOTH });
    expect((await t.hit(t.bram)).gm).toBe('BRAM · SHIELD STOPS 15: 15 → 0 · ARMOR STOPS 3 (UP TO 11) · WAITING ON ITS HEALTH · WOULD TAKE 0 OF 18');
    await t.hit(t.bram);
    expect(await t.spent()).toMatchObject({ left: {} });
    const list = () => t.gm.ask('waitingHits', { locationId: t.bram }).then((r) => r.hits.map((h) => [h.id, h.taken, h.words]));
    const [first, second] = await list();
    expect(second[1]).toBe(0);
    await t.act({ locationId: t.bram, act: 'apply', hitId: first[0] });
    expect(t.gm.said()).toBe('APPLIED BY GM · BRAM TAKES 0 OF 18 · SHIELD STOPS 15: 15 → 0 (from KES · Rifle)');
    expect((await t.spent()).left).toEqual({ Panel: { left: 0 } });
    // The one still waiting says what it would take now, before anybody presses APPLY.
    expect(await list()).toEqual([[second[0], 7, 'ARMOR STOPS 11 · WOULD TAKE 7 OF 18']]);
    await t.act({ locationId: t.bram, act: 'apply', hitId: second[0] });
    expect(t.gm.said()).toBe('APPLIED BY GM · BRAM TAKES 7 OF 18 · PLATE WEARS DOWN 11 → 10 (from KES · Rifle)');
    expect(await t.hp(t.bram)).toBe(53);
    expect((await t.spent()).left).toEqual({ Vest: { plate: 10 }, Panel: { left: 0 } });
  });

  it('APPLY ALL takes each in turn so; a DISMISS uses nothing', async () => {
    const t = await setUp({ system: SYSTEM({ apply: 'confirm' }), ...BOTH });
    for (let n = 0; n < 3; n += 1) await t.hit(t.bram);
    const { hits } = await t.gm.ask('waitingHits', { locationId: t.bram });
    await t.act({ locationId: t.bram, act: 'dismiss', hitId: hits[0].id });
    expect((await t.spent()).left).toEqual({});
    const n = t.gm.lines().length;
    expect(await t.gm.ask('waitingHitAct', { locationId: t.bram, act: 'apply_all' })).toEqual({ ok: true, done: 2 });
    await until(() => t.gm.lines().length >= n + 2, { label: 'both said' });
    expect(await t.hp(t.bram)).toBe(53);
    expect((await t.spent()).left).toEqual({ Vest: { plate: 10 }, Panel: { left: 0 } });
  });

  it('a SAVE\'s, ALL or HALF, each as armor is then, on the tray\'s line too', async () => {
    const t = await setUp({ system: SYSTEM({ armor: { is: 'armor.plate', wears: 'through' } }) });
    await t.hit(t.bram, 2);
    await until(async () => (await all(db, 'SELECT id FROM waiting_hits WHERE roll_id IS NOT NULL')).length > 0, { label: 'tied to its line' });
    const [kept] = await all(db, 'SELECT * FROM waiting_hits');
    expect([kept.taken, kept.half_taken]).toEqual([7, 0]);
    // Three plates gone since: the numbers follow.
    const worn = JSON.parse((await get(db, 'SELECT data FROM character_sheets WHERE username = \'bram\'')).data);
    await run(db, 'UPDATE character_sheets SET data = ? WHERE username = \'bram\'', [JSON.stringify({ ...worn, inventory: JSON.stringify([{ ...line('Vest'), counts: { plate: 8 } }]) })]);
    const { lines } = await t.gm.ask('waitingOnLines', { rollIds: [kept.roll_id] });
    expect(lines).toEqual([{ rollId: kept.roll_id, hitId: kept.id, locationId: t.bram, save: 'WITS · HALF', taken: 10, halfTaken: 1 }]);
    await t.act({ locationId: t.bram, act: 'half', hitId: kept.id });
    expect(t.gm.said()).toBe('APPLIED BY GM · SAVED: HALF · BRAM TAKES 1 OF 18 · PLATE WEARS DOWN 8 → 7 (from KES · Blast)');
    expect(await t.hp(t.bram)).toBe(59);
  });

  it('a save made uses up only what half the hit met', async () => {
    const t = await setUp({ system: SYSTEM({ apply: 'confirm' }), ...BOTH });
    await t.hit(t.bram, 2);
    const { hits } = await t.gm.ask('waitingHits', { locationId: t.bram });
    await t.act({ locationId: t.bram, act: 'half', hitId: hits[0].id });
    expect(t.gm.said()).toBe('APPLIED BY GM · SAVED: HALF · BRAM TAKES 0 OF 18 · SHIELD STOPS 9: 15 → 6 (from KES · Blast)');
    expect((await t.spent()).left).toEqual({ Panel: { left: 6 } });
  });

  it('an NPC\'s that stopped none of it but wore down: players hear the damage, and nothing of its armor', async () => {
    const t = await setUp({ system: SYSTEM({ apply: 'confirm', armor: { is: 'armor.plate', wears: 'through', least: 18 } }) });
    await t.hit(t.troll);
    const { hits } = await t.gm.ask('waitingHits', { locationId: t.troll });
    await t.act({ locationId: t.troll, act: 'apply', hitId: hits[0].id });
    expect(t.gm.said()).toBe('APPLIED BY GM · TROLL TAKES 18 · PLATE WEARS DOWN 11 → 10 (from KES · Rifle)');
    expect(t.kes.said()).toBe('APPLIED BY GM · TROLL TAKES 18 (from KES · Rifle)');
  });

  it('DICE rolled when the hit was, not again when it is applied; what an NPC\'s armor lost is the GM\'s', async () => {
    const system = SYSTEM({ apply: 'confirm', armor: { is: 'armor.die', soak: 'shield.left' } });
    const t = await setUp({ system, troll: { name: 'Troll', ...WORN('Vest', 'Panel') } });
    const said = (await t.hit(t.troll)).gm;
    const [, rolled] = /ARMOR STOPS \d+ \(1d6 \[(\d)\]\)/.exec(said);
    const took = Math.max(0, 3 - Number(rolled));
    const { hits } = await t.gm.ask('waitingHits', { locationId: t.troll });
    expect(hits[0].taken).toBe(took);
    await t.act({ locationId: t.troll, act: 'apply', hitId: hits[0].id });
    expect(t.gm.said()).toBe(`APPLIED BY GM · TROLL TAKES ${took} OF 18 · SHIELD STOPS 15: 15 → 0 (from KES · Rifle)`);
    expect(t.kes.said()).toBe('APPLIED BY GM · TROLL (from KES · Rifle)');
    expect(await t.hp(t.troll)).toBe(60 - took);
  });
});

describe('SEND TO', () => {
  it('its picker says what each would take and uses nothing; sent, armor counts as the weapon says; HALF halved first', async () => {
    const t = await setUp();
    await t.roll(1);
    await until(async () => (await all(db, 'SELECT roll_id FROM sendable_rolls')).length > 0, { label: 'kept to send' });
    const { roll_id: rollId } = await get(db, 'SELECT roll_id FROM sendable_rolls');
    const targets = [{ locationId: t.troll, half: false }, { locationId: t.bram, half: true }];
    const seen = await t.gm.ask('sendRollPreview', { rollId, targets });
    expect(seen.targets.map((x) => [x.name, x.taken, x.words])).toEqual([
      ['TROLL', 12, 'ARMOR STOPS 6 (HALF OF 11) · WOULD TAKE 12 OF 18'], ['BRAM', 3, 'SAVED: HALF · ARMOR STOPS 6 (HALF OF 11) · WOULD TAKE 3 OF 18']]);
    expect((await t.spent()).left).toEqual({});
    expect(await t.gm.ask('sendRoll', { rollId, targets })).toEqual({ ok: true, sent: ['TROLL', 'BRAM'] });
    expect([await t.hp(t.troll), await t.hp(t.bram)]).toEqual([48, 57]);
    expect([(await t.spent(true)).left, (await t.spent()).left]).toEqual([{ Vest: { plate: 10 } }, { Vest: { plate: 10 } }]);
  });

  it('DICE wait for the hit itself: the picker says them unrolled', async () => {
    const system = SYSTEM({ armor: { is: 'armor.die' } });
    const t = await setUp({ system });
    const dry = await new Promise((resolve) => { hitOnTarget(db, { system: ID, definition: system, health: { model: 'pool' }, targetId: t.troll, made: { value: 18 }, dry: true }, resolve); });
    expect(dry.words).toBe('TROLL · ARMOR STOPS 1d6, ROLLED WHEN IT HITS · WOULD TAKE 18');
  });
});

describe('what the HEALTH window does', () => {
  it('damage typed by hand is taken as typed: no armor in its way', async () => {
    const t = await setUp();
    const row = await get(db, 'SELECT * FROM locations WHERE id = ?', [t.troll]);
    const done = await new Promise((resolve) => { takeOff(db, { system: ID, health: { model: 'pool' }, target: { row, player: false, sheet: null }, amount: 18 }, resolve); });
    expect(done.ok).toBe(true);
    expect(await t.hp(t.troll)).toBe(42);
    expect((await t.spent(true)).left).toEqual({});
  });
});
