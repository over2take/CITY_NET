/**
 * A roll taken again, or added to, at the table (approved mockup docs/mockups/spells-attacks-rerolls.html, part 14, answer 6A, 2026-12-29): offered
 * to its roller alone, on their last roll, for one use of the feature; the attack it answered judged anew; and gone once they roll anything else.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'module';
import jwt from 'jsonwebtoken';
import { makeTestDb, run, get } from './helpers/testDb.js';
import { drain, until } from './helpers/until.js';

process.env.JWT_SECRET = 'test-secret';
process.env.DICE_ANIM_MS = '0';
const require_ = createRequire(import.meta.url);
const runtime = require_('../systemBuilder/runtime');
const templates = require_('../sheets/templates');
const socketsFactory = (await import('../sockets/index.js')).default;

const ID = 'sys_00000000000000ea';
const GM = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');
const SYSTEM = {
  format: 1, name: 'Secondwind', core: { health: { model: 'pool' } },
  stats: [{ id: 'main', label: 'MAIN', stats: [{ id: 'might', label: 'Might' }] }],
  rolls: [{ id: 'attack', label: 'Attack', hits: true, dice: [{ count: '1', sides: 20 }] }, { id: 'save', label: 'Save', by: ['main'], dice: [{ count: '1', sides: 20 }], add: '@this' }],
  damage: { critical: { is: 'face', at: '20' } },
  choices: [{ id: 'paths', one: 'Path', many: 'Paths', options: [{ id: 'bold', label: 'Bold', features: [
    { id: 'stubborn', label: 'Stubborn', uses: { count: '1', refill: 'long_rest' }, changes: [{ roll: 'save', offer: 'again' }] },
    { id: 'guided', label: 'Guided', uses: { count: '2', refill: 'long_rest' }, changes: [{ roll: 'save', offer: 'die', add: '1d4' }, { roll: 'attack', offer: 'die', add: '1d2 + 98' }] }] }] }],
  items: { types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
    list: [{ id: 'sword', label: 'Sword', type: 'weapons', values: { hit: '1d20 - 50', damage: '1d8' } }] },
};
const GEAR = JSON.stringify([{ name: 'Sword', qty: 1, carry: 'readied' }]);
const BOLD = { might: 3, inventory: GEAR, _choices: { paths: [{ option: 'bold' }] } };

let db; let shared; let sent; let join; let troll; let open;
const sheetOf = async (name) => JSON.parse((await get(db, 'SELECT data FROM character_sheets WHERE username = ? AND is_npc = 0', [name])).data);
const logged = async () => ((await get(db, 'SELECT group_concat(historyString, char(10)) AS said FROM (SELECT * FROM dice_rolls ORDER BY id)')).said || '').split('\n').filter(Boolean);
const ask = (person, payload, event = 'requestSheetRoll') => new Promise((ok) => person.handlers[event](payload, ok));
/** What a window was told of rolls, the shared ones among them. */
const rolls = (window) => sent.filter((s) => s.event === 'diceRollBroadcast' && s.id === window).map((s) => s.data);
const offered = (window) => rolls(window).map((r) => r.offer).filter(Boolean);
const SAVE = { fieldId: 'might', rollId: 'save' };
const saved = async (person, window, n = 1) => { person.handlers.requestSheetRoll(SAVE); await until(() => offered(window).length >= n, { label: 'offered' }); return offered(window).at(-1); };

beforeEach(async () => {
  db = await makeTestDb();
  await run(db, `CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT,
    players_history TEXT, seen_by TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)`);
  const def = JSON.stringify(SYSTEM);
  await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Secondwind', def, def]);
  await new Promise((ok) => runtime.load(db, ok));
  await run(db, "INSERT INTO global_settings (key, value) VALUES ('game_system', ?), ('apply_damage', 'auto')", [ID]);
  const save = async (username, data, npc) => { templates.applyDerived(ID, data); return (await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc, npc_label) VALUES (?, ?, ?, ?, ?)', [username, ID, JSON.stringify(data), npc, npc ? data.name : null])).lastID; };
  await save('kes', { name: 'Kes', ...BOLD }, 0);
  await save('wren', { name: 'Wren', ...BOLD }, 0);
  troll = await save('gm', { name: 'Troll', ...BOLD }, 1);
  for (const [id, shape, owner, name] of [[1, 'rhombus', 'kes', 'KES'], [2, 'enemy_rhombus', null, 'TROLL'], [4, 'enemy_rhombus', null, 'RAT']]) {
    await run(db, "INSERT INTO locations (id, name, x, y, z, shape, owner, melee_ac, ranged_ac, hp_current, hp_max, conditions) VALUES (?, ?, 0, 0, 0, ?, ?, 10, 10, 20, 20, '[]')", [id, name, shape, owner]);
  }
  await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (2, ?)', [troll]);
  shared = []; sent = []; open = [];
  let connection;
  const connected = new Map();
  const io = { on: (e, cb) => { if (e === 'connection') connection = cb; }, emit: (event, data) => { shared.push({ event, data }); for (const id of connected.keys()) sent.push({ id, event, data }); },
    to: (id) => ({ emit: (event, data) => sent.push({ id, event, data }) }), sockets: { sockets: connected, adapter: { rooms: new Map() } } };
  socketsFactory(io, db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
  join = async (who, { window = who, ...more } = {}) => {
    const heard = []; const handlers = {};
    const socket = { id: window, on: (e, fn) => { handlers[e] = fn; }, emit: (event, data) => { heard.push({ event, data }); sent.push({ id: window, event, data }); }, broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} };
    connected.set(window, socket);
    connection(socket);
    open.push(handlers);
    handlers.identify({ userName: who, ...more });
    await drain(db);
    return { handlers, heard };
  };
});
afterEach(async () => {
  // Every window closed: who is here is kept past one test.
  for (const h of open) h.disconnect();
  await drain(db);
  await run(db, 'DELETE FROM custom_systems');
  await new Promise((ok) => runtime.load(db, ok));
});

describe('ROLL AGAIN on one\'s own last roll', () => {
  it('every window of the roller\'s is offered it, no one else\'s; taken, it is paid for, said to all and logged', async () => {
    const kes = await join('kes');
    await join('kes', { window: 'kes-tab' });
    await join('wren');
    const offer = await saved(kes, 'kes');
    expect(offer.offers).toEqual([{ feature: 'stubborn', label: 'Stubborn', does: 'again', left: 1 }, { feature: 'guided', label: 'Guided', does: 'die', add: '1d4', left: 2 }]);
    await until(() => rolls('wren').length === 1 && offered('kes-tab').length === 1, { label: 'everyone told' });
    expect(rolls('wren')[0].offer).toBeUndefined();
    expect(await ask(kes, { id: offer.id, feature: 'stubborn' }, 'takeRollOffer')).toEqual({ ok: true });
    await until(async () => (await logged()).length === 2, { label: 'the second line' });
    expect((await logged())[1]).toMatch(/^Kes rolled again, STUBBORN: Save \(Might\) \[\d+ \+ 3 = \d+\] · .*0 LEFT$/i);
    expect((await sheetOf('kes'))._uses).toEqual({ stubborn: 1 });
    await until(() => rolls('wren').length === 2 && offered('kes').length === 2, { label: 'said to all' });
    // GUIDED is still there, under its new number; STUBBORN isn't.
    expect(offered('kes').at(-1).offers.map((o) => o.feature)).toEqual(['guided']);
    expect(offered('kes').at(-1).id).not.toBe(offer.id);
  });
  it('a tray opened after it, or again, is told what it still offers: its roller\'s, on that line alone', async () => {
    const kes = await join('kes'); const wren = await join('wren');
    const history = async (who) => { who.heard.length = 0; who.handlers.requestDiceHistory(); await until(() => who.heard.some((h) => h.event === 'diceRollHistory'), { label: 'the history' }); return who.heard.find((h) => h.event === 'diceRollHistory').data; };
    kes.handlers.requestSheetRoll({ fieldId: 'might', rollId: 'save' });
    await until(() => rolls('kes').length === 1, { label: 'rolled' });
    expect((await history(kes)).map((l) => [l.account, l.offer])).toEqual([['kes', offered('kes')[0]]]);
    expect((await history(wren)).map((l) => 'offer' in l)).toEqual([false]);
    // Both taken, one after the other: each time only the newest line offers what is left, and then none does.
    await ask(kes, { id: offered('kes')[0].id, feature: 'stubborn' }, 'takeRollOffer');
    await until(() => rolls('kes').length === 2, { label: 'rolled again' });
    expect((await history(kes)).map((l) => l.offer?.offers.map((o) => o.feature))).toEqual([undefined, ['guided']]);
    await ask(kes, { id: offered('kes').at(-1).id, feature: 'guided' }, 'takeRollOffer');
    await until(() => rolls('kes').length === 3, { label: 'the die said' });
    expect((await history(kes)).map((l) => l.offer)).toEqual([undefined, undefined, undefined]);
    // A HIT's the same; gone once something else is rolled.
    await ask(kes, { gear: { line: 0, column: 'hit' } });
    await until(() => rolls('kes').length === 4, { label: 'the hit' });
    expect((await history(kes)).at(-1).offer.offers.map((o) => o.feature)).toEqual(['guided']);
    await ask(kes, { gear: { line: 0, column: 'damage' } });
    await until(() => rolls('kes').length === 5, { label: 'the damage' });
    expect((await history(kes)).map((l) => l.offer)).toEqual(Array(5).fill(undefined));
  });
  it('a die added to the one rolled again', async () => {
    const kes = await join('kes');
    const first = await saved(kes, 'kes');
    await ask(kes, { id: first.id, feature: 'stubborn' }, 'takeRollOffer');
    await until(() => offered('kes').length === 2, { label: 'offered again' });
    const again = rolls('kes').at(-1).total;
    expect(await ask(kes, { id: offered('kes').at(-1).id, feature: 'guided' }, 'takeRollOffer')).toEqual({ ok: true });
    await until(() => rolls('kes').length === 3, { label: 'the die said' });
    const last = rolls('kes').at(-1);
    expect(last.total - again).toBeGreaterThanOrEqual(1);
    expect(last.total - again).toBeLessThanOrEqual(4);
    expect(Object.values(last.results).flat()).toHaveLength(1);
    expect(last.offer).toBeUndefined();
  });
  it('never another\'s, an old number\'s, a feature that offers nothing, or anything malformed', async () => {
    const kes = await join('kes'); const wren = await join('wren');
    const { id } = await saved(kes, 'kes');
    const no = { ok: false, error: 'That isn\'t offered on this roll any more' };
    expect(await ask(wren, { id, feature: 'stubborn' }, 'takeRollOffer')).toEqual(no);
    for (const bad of [{ id: id + 1, feature: 'stubborn' }, { id, feature: 'nope' }, { id, feature: 5 }, { feature: 'stubborn' }, null, 'x']) expect((await ask(kes, bad, 'takeRollOffer')).ok, JSON.stringify(bad)).toBe(false);
    expect((await sheetOf('kes'))._uses).toBeUndefined();
    expect(await logged()).toHaveLength(1);
  });
  it('pressed twice at once, it is taken once', async () => {
    const kes = await join('kes');
    const { id } = await saved(kes, 'kes');
    const answers = await Promise.all([1, 2].map(() => ask(kes, { id, feature: 'guided' }, 'takeRollOffer')));
    expect(answers.filter((a) => a.ok)).toHaveLength(1);
    expect((await sheetOf('kes'))._uses).toEqual({ guided: 1 });
  });
  it('not in another game, once the table has gone over to one', async () => {
    const kes = await join('kes');
    const { id } = await saved(kes, 'kes');
    const other = 'sys_00000000000000eb'; const def = JSON.stringify({ ...SYSTEM, name: 'Elsewhere' });
    await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [other, 'Elsewhere', def, def]);
    await new Promise((ok) => runtime.load(db, ok));
    await run(db, "UPDATE global_settings SET value = ? WHERE key = 'game_system'", [other]);
    expect(await ask(kes, { id, feature: 'stubborn' }, 'takeRollOffer')).toEqual({ ok: false, error: 'That isn\'t offered on this roll any more' });
    expect((await sheetOf('kes'))._uses).toBeUndefined();
  });
  it('gone once they roll anything else, or leave; another\'s roll changes nothing', async () => {
    const kes = await join('kes'); const wren = await join('wren');
    const first = await saved(kes, 'kes');
    await saved(wren, 'wren');
    const later = await saved(kes, 'kes', 2);
    expect((await ask(kes, { id: first.id, feature: 'stubborn' }, 'takeRollOffer')).ok).toBe(false);
    kes.handlers.requestDiceRoll({ userName: 'kes', diceCounts: { 6: 1 }, modifiers: [], color: '#0f0' });
    expect((await ask(kes, { id: later.id, feature: 'stubborn' }, 'takeRollOffer')).ok).toBe(false);
    const third = await saved(kes, 'kes', 3);
    kes.handlers.disconnect();
    const back = await join('kes');
    expect((await ask(back, { id: third.id, feature: 'stubborn' }, 'takeRollOffer')).ok).toBe(false);
    expect((await sheetOf('kes'))._uses).toBeUndefined();
  });
  it('a use spent elsewhere since is not there to spend', async () => {
    const kes = await join('kes');
    const { id } = await saved(kes, 'kes');
    const data = { ...(await sheetOf('kes')), _uses: { stubborn: 1 } };
    await run(db, "UPDATE character_sheets SET data = ? WHERE username = 'kes'", [JSON.stringify(data)]);
    expect((await ask(kes, { id, feature: 'stubborn' }, 'takeRollOffer')).ok).toBe(false);
    expect(await logged()).toHaveLength(1);
  });
  it('an NPC\'s, by the GM who rolled it, off its own sheet', async () => {
    const gm = await join('gm', { isAdmin: true, token: GM });
    gm.handlers.requestSheetRoll({ ...SAVE, npc_id: troll });
    await until(() => offered('gm').length === 1, { label: 'offered' });
    expect(await ask(gm, { id: offered('gm')[0].id, feature: 'stubborn' }, 'takeRollOffer')).toEqual({ ok: true });
    await until(async () => (await logged()).length === 2, { label: 'logged' });
    expect(JSON.parse((await get(db, 'SELECT data FROM character_sheets WHERE id = ?', [troll])).data)._uses).toEqual({ stubborn: 1 });
  });
});

describe('a HIT added to', () => {
  it('answers the attack it was made for anew: a miss, then a hit whose DAMAGE lands', async () => {
    const kes = await join('kes');
    kes.handlers.initiateAttack({ targetId: 4, attackType: 'melee' });
    await until(() => kes.heard.some((e) => e.event === 'attackPending'), { label: 'the attack waiting' });
    expect(await ask(kes, { gear: { line: 0, column: 'hit' } })).toEqual({ ok: true, hit: false });
    await until(() => offered('kes').length === 1, { label: 'offered' });
    expect((await logged())[0]).toMatch(/MISS/);
    expect(await ask(kes, { id: offered('kes')[0].id, feature: 'guided' }, 'takeRollOffer')).toEqual({ ok: true });
    await until(async () => (await logged()).length === 2, { label: 'the second line' });
    expect((await logged())[1]).toMatch(/^Kes added GUIDED to Sword HIT .*\(GUIDED\).* · .*1 LEFT/);
    // A natural 20 says CRITICAL in place of HIT.
    expect((await logged())[1]).toMatch(/→ RAT .*(HIT|CRITICAL)/);
    expect((await logged())[1]).not.toMatch(/MISS/);
    expect((await ask(kes, { gear: { line: 0, column: 'damage' } })).ok).toBe(true);
    await until(async () => (await get(db, 'SELECT hp_current FROM locations WHERE id = 4')).hp_current < 20, { label: 'the damage landed' });
  });
});
