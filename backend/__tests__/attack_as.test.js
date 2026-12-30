/**
 * ATTACK AS (8b6a; approved mockup docs/mockups/waiting-hits.html, sections 1 and 2, answered 2026-11-25). An attack picked
 * on the map is made as YOU or as an NPC in the target's scene: the GM any with a sheet there, a player those they control,
 * never the target, the server asking it too. Each character's HIT waits for that character's DAMAGE alone, so a GM running
 * an Ogre and a Goblin sends each one's damage to its own target (before, the Goblin's attack let the Ogre's hit go and the
 * Ogre's damage reached the Goblin's target). A built-in game's sheet attack as an NPC is asked the scene the same way.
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
const { sameScene, attackAsProblem, characterKey, createAttacksWaiting, createHitsWaiting, isToHit } = require_('../tokens/attackAs');
const socketsFactory = (await import('../sockets/index.js')).default;

describe('the rules (tokens/attackAs.js)', () => {
  const at = (id, shape, map = null, floor = null) => ({ id, shape, battle_map_id: map, floor_index: floor });
  it('one scene: the same battle map and floor, or both on the city map', () => {
    expect(sameScene(at(1, 'x'), at(2, 'x'))).toBe(true);
    expect(sameScene(at(1, 'x', 7, 0), at(2, 'x', 7, 0))).toBe(true);
    expect(sameScene(at(1, 'x', 7, 0), at(2, 'x', 7, 1))).toBe(false);
    expect(sameScene(at(1, 'x', 7, 0), at(2, 'x', 8, 0))).toBe(false);
    expect(sameScene(at(1, 'x', 7, 0), at(2, 'x'))).toBe(false);
    // The city map has no floors: a stray floor index doesn't part two tokens there.
    expect(sameScene(at(1, 'x', null, 2), at(2, 'x', null, 0))).toBe(true);
  });
  it('who may be attacked as: an NPC in the target\'s scene, by the GM or its controller, never the target', () => {
    const target = at(1, 'rhombus', 7, 0);
    const ogre = at(2, 'enemy_rhombus', 7, 0);
    expect(attackAsProblem({ token: ogre, target, isGm: true, controls: false })).toBeNull();
    expect(attackAsProblem({ token: at(3, 'friendly_rhombus', 7, 0), target, isGm: false, controls: true })).toBeNull();
    expect(attackAsProblem({ token: ogre, target, isGm: false, controls: false })).toBe('Not one you may attack with');
    expect(attackAsProblem({ token: at(4, 'enemy_rhombus', 8, 0), target, isGm: true, controls: false })).toBe("Not in the target's scene");
    expect(attackAsProblem({ token: at(5, 'rhombus', 7, 0), target, isGm: true, controls: true })).toBe('Not an NPC');
    expect(attackAsProblem({ token: undefined, target, isGm: true, controls: true })).toBe('Not an NPC');
    expect(attackAsProblem({ token: ogre, target: undefined, isGm: true, controls: true })).toBe('No target');
    expect(attackAsProblem({ token: at(1, 'enemy_rhombus', 7, 0), target: at(1, 'enemy_rhombus', 7, 0), isGm: true, controls: true })).toBe('Not the target itself');
  });
  it('a to-hit from the sheet: a HIT of any dice; never another DICE line, a DAMAGE, or a failed roll', () => {
    const made = (kind, dice, more = {}) => ({ ok: true, kind, dice, value: 12, ...more });
    for (const dice of [[{ sides: 20, rolls: [7] }], [{ sides: 20, rolls: [7, 9] }], [{ sides: 10, rolls: [7] }], [{ sides: 6, rolls: [2, 3] }, { sides: 4, rolls: [1] }]]) {
      expect(isToHit(made('dice', dice, { toHit: true }))).toBe(true);
    }
    // One d20 on a column of another name, as before.
    expect(isToHit(made('dice', [{ sides: 20, rolls: [7] }]))).toBe(true);
    expect(isToHit(made('damage', [{ sides: 20, rolls: [7] }]))).toBe(false);
    expect(isToHit(made('dice', [{ sides: 20, rolls: [7, 9] }]))).toBe(false);
    expect(isToHit(made('dice', [{ sides: 20, rolls: [7] }, { sides: 6, rolls: [2] }]))).toBe(false);
    expect(isToHit(made('dice', [{ sides: 12, rolls: [7] }]))).toBe(false);
    expect(isToHit({ ...made('dice', [{ sides: 20, rolls: [7] }]), ok: false })).toBe(false);
    expect(isToHit(made('dice', []))).toBe(false);
    expect(isToHit(null)).toBe(false);
  });

  it('whose a hit is: the roller\'s own, or an NPC\'s by its token', () => {
    expect(characterKey(null)).toBe('self');
    expect(characterKey(undefined)).toBe('self');
    expect(characterKey(12)).toBe('npc:12');
  });
  it('the attacks waiting: one per window, whose it is kept; a roll answers its window\'s own, else that person\'s newest for the character', () => {
    const w = createAttacksWaiting();
    expect(w.get('map')).toBeNull();
    w.set('map', 'kes', { targetId: 1, as: null });
    w.set('map2', 'kes', { targetId: 2, as: null });
    w.set('ogre', 'kes', { targetId: 3, as: 12 });
    w.set('other', 'mira', { targetId: 4, as: null });
    expect(w.get('map')).toEqual({ targetId: 1, as: null, window: 'map', userName: 'kes' });
    expect(w.answeredBy('map', 'kes', 'self').targetId).toBe(1);
    expect(w.answeredBy('tab', 'kes', 'self').targetId).toBe(2);
    expect(w.answeredBy('map', 'kes', 'npc:12').targetId).toBe(3);
    expect(w.answeredBy('map', 'kes', 'npc:13')).toBeNull();
    // Picked again in the first window: now the newest.
    w.set('map', 'kes', { targetId: 5, as: null });
    expect(w.answeredBy('tab', 'kes', 'self').targetId).toBe(5);
    w.delete('map');
    expect(w.answeredBy('tab', 'kes', 'self').targetId).toBe(2);
    expect(w.answeredBy('tab', 'sam', 'self')).toBeNull();
  });
  it('what each sheet is told (2026-12-29): one attack for each character of that person\'s, the one its window would answer; told as they come and go', () => {
    const told = [];
    const w = createAttacksWaiting((who) => told.push(who));
    w.set('map', 'kes', { targetId: 1, targetName: 'RAT', attackType: 'melee', as: null, onThem: [{ change: 'edge', because: ['PRONE'] }] });
    w.set('other', 'mira', { targetId: 4, targetName: 'OWL', attackType: 'ranged', as: null });
    w.set('mira2', 'mira', { targetId: 5, targetName: 'BAT', attackType: 'ranged', as: null });
    w.madeAs('mira2', { as: 9, sheet: 3, name: 'Orc' });
    expect(w.aims('map', 'kes')).toEqual([{ as: null, sheet: null, target: 'RAT', way: 'melee', changes: [{ change: 'edge', because: ['PRONE'] }] }]);
    expect(w.aims('x', 'mira').map((a) => [a.as, a.sheet, a.target])).toEqual([[null, null, 'OWL'], [9, 3, 'BAT']]);
    expect(w.aims('map', 'sam')).toEqual([]);
    w.delete('map'); w.delete('map'); w.madeAs('map', { as: 1 });
    expect(told).toEqual(['kes', 'mira', 'mira', 'mira', 'kes']);
  });
  it('a HIT with two d20s kept is still a to-hit roll, where it is written with one', () => {
    const made = { ok: true, kind: 'dice', dice: [{ count: 2, sides: 20, rolls: [3, 4] }] };
    expect([isToHit(made), isToHit({ ...made, toHit: true })]).toEqual([false, true]);
  });
  it('the hits waiting: one per character, taken once, a late one given back as none, a person dropped whole', () => {
    const w = createHitsWaiting();
    w.set('s', 'npc:1', { targetId: 10, until: 100 });
    w.set('s', 'npc:2', { targetId: 20, until: 100 });
    w.set('s', 'npc:1', { targetId: 11, until: 100 });
    expect(w.take('s', 'npc:1', 50)).toEqual({ targetId: 11, until: 100 });
    expect(w.take('s', 'npc:1', 50)).toBeNull();
    expect(w.has('s', 'npc:2')).toBe(true);
    expect(w.take('s', 'npc:2', 101)).toBeNull();
    expect(w.has('s', 'npc:2')).toBe(false);
    w.set('s', 'self', { targetId: 30, until: 100 });
    w.set('t', 'self', { targetId: 40, until: 100 });
    w.letGo('s', 'nobody');
    w.letGo('u', 'self');
    expect(w.has('s', 'self')).toBe(true);
    w.drop('s');
    expect(w.has('s', 'self')).toBe(false);
    expect(w.take('t', 'self', 0)).toEqual({ targetId: 40, until: 100 });
  });
});

const ID = 'sys_attackasattackas1';
const GM = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');
const SYSTEM = {
  format: 1, name: 'Attack As', core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
  items: {
    // A HIT for the to-hit from the sheet: the Greataxe's always hits AC 0, the Shortbow's never does.
    types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'hit', label: 'HIT', kind: 'dice' }] }],
    list: [{ id: 'axe', label: 'Greataxe', type: 'weapons', values: { damage: '5', hit: '1d20 + 30' } }, { id: 'bow', label: 'Shortbow', type: 'weapons', values: { damage: '3', hit: '1d20 - 30' } }],
  },
  damage: { apply: 'auto' },
};
const carrying = (name) => JSON.stringify([{ name, qty: 1, enc: '', bundled: false, carry: 'readied', location: '' }]);

let db;
const setUp = async (system = SYSTEM) => {
  db = await makeTestDb();
  await run(db, `CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT,
    players_history TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)`);
  const def = JSON.stringify(system);
  await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Attack As', def, def]);
  await new Promise((resolve) => runtime.load(db, resolve));
  await run(db, 'INSERT INTO global_settings (key, value) VALUES (\'game_system\', ?)', [ID]);
  await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (\'kes\', ?, ?, 0)', [ID, JSON.stringify({ name: 'Kes', inventory: carrying('Shortbow') })]);
  await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (\'mira\', ?, ?, 0)', [ID, JSON.stringify({ name: 'Mira' })]);
  const token = async (name, shape, { owner = null, map = 7, floor = 0, controllers = null } = {}) => (await run(db,
    'INSERT INTO locations (name, shape, owner, controllers, x, z, battle_map_id, floor_index, melee_ac, ranged_ac, hp_current, hp_max, hp_temp) VALUES (?, ?, ?, ?, 3, 4, ?, ?, 0, 0, 20, 20, 0)',
    [name, shape, owner, controllers, map, floor])).lastID;
  const npc = async (name, shape, weapon, opts) => {
    const id = await token(name, shape, opts);
    const sheet = await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc, npc_label) VALUES (\'gm\', ?, ?, 1, ?)', [ID, JSON.stringify({ name, inventory: carrying(weapon) }), name]);
    await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, ?)', [id, sheet.lastID]);
    return id;
  };
  const t = {
    kes: await token('Kes', 'rhombus', { owner: 'kes' }),
    mira: await token('Mira', 'rhombus', { owner: 'mira' }),
    ogre: await npc('Ogre', 'enemy_rhombus', 'Greataxe'),
    goblin: await npc('Goblin', 'enemy_rhombus', 'Shortbow'),
    // Another floor of the same battle map; a friendly NPC given to Kes, here and on another map; one with no sheet.
    upstairs: await npc('Upstairs Ogre', 'enemy_rhombus', 'Greataxe', { floor: 1 }),
    pet: await npc('Pet', 'friendly_rhombus', 'Greataxe', { controllers: JSON.stringify({ all: false, users: ['kes'] }) }),
    farPet: await npc('Far Pet', 'friendly_rhombus', 'Greataxe', { map: 9, controllers: JSON.stringify({ all: false, users: ['kes'] }) }),
    bare: await token('Bare', 'enemy_rhombus'),
  };

  // What everyone is sent reaches each joined socket too, beside what only it is sent.
  const shared = [];
  const everyone = [];
  let connection;
  const io = { on: (e, cb) => { if (e === 'connection') connection = cb; }, emit: (event, data) => { shared.push({ event, data }); for (const h of everyone) h.push({ event, data }); }, to: () => ({ emit: () => {} }) };
  socketsFactory(io, db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
  const join = async (who, identity) => {
    const heard = [];
    everyone.push(heard);
    const handlers = {};
    connection({ id: `as-${who}`, on: (e, fn) => { handlers[e] = fn; }, emit: (event, d) => heard.push({ event, data: d }), broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
    handlers.identify(identity);
    await drain(db);
    return { who, handlers, heard };
  };
  // Rolls are sent to each socket on its own (rollSeen.js): a GM watching reads every line whole.
  const watcher = await join('watcher', { userName: 'gm', isAdmin: true, token: GM });
  const lines = () => watcher.heard.filter((e) => e.event === 'diceRollBroadcast').map((e) => e.data.historyString);
  const hp = async (id) => (await get(db, 'SELECT hp_current FROM locations WHERE id = ?', [id])).hp_current;
  /** `by` attacks `targetId`, as the NPC `as` (after the server has had the pick), and rolls its d20: a HIT, AC 0. */
  const attack = async (by, targetId, as) => {
    const before = by.heard.filter((e) => e.event === 'attackPending').length;
    by.handlers.initiateAttack({ targetId, attackType: 'melee' });
    await until(() => by.heard.filter((e) => e.event === 'attackPending').length > before, { label: 'the attack waiting for its roll' });
    if (as !== undefined) {
      by.handlers.attackAs({ locationId: as });
      await drain(db);
    }
    const rolled = shared.filter((e) => e.event === 'attackResult').length;
    by.handlers.requestDiceRoll({ userName: by.who, diceCounts: { 20: 1 }, modifiers: [], color: '#0f0' });
    await until(() => shared.filter((e) => e.event === 'attackResult').length > rolled, { label: 'the attack resolved' });
    return shared.filter((e) => e.event === 'attackResult').at(-1).data;
  };
  /** `by` rolls the first line of gear's DAMAGE from a sheet: their own, or the NPC's `as`; the line that says it. */
  const damage = async (by, as) => {
    const n = lines().length;
    by.handlers.requestSheetRoll({ gear: { line: 0, column: 'damage' }, ...(as !== undefined ? { location_id: as } : {}) });
    await until(() => lines().length > n && /DAMAGE/.test(lines().at(-1)), { label: 'the damage heard' });
    const said = lines().at(-1);
    await until(async () => (await get(db, 'SELECT COUNT(*) AS n FROM dice_rolls WHERE historyString = ?', [said])).n > 0, { label: 'kept' });
    return said;
  };
  return { ...t, join, lines, hp, attack, damage, shared };
};
afterEach(() => vi.restoreAllMocks());

describe('a hit per character (the GM running two NPCs, mockup section 2)', () => {
  it('the Ogre\'s hit on Kes and the Goblin\'s on Mira both wait; each one\'s damage reaches its own target', async () => {
    const t = await setUp();
    const gm = await t.join('gm', { userName: 'gm', isAdmin: true, token: GM });
    const ogre = await t.attack(gm, t.kes, t.ogre);
    expect(t.lines().find((l) => / → KES · /.test(l))).toMatch(/^Ogre \(.+\) rolled 1d20 \[\(\d+\)( [+-] \d+)? = \d+\] → KES · VS AC 0 · HIT$/);
    // The swing drawn from the Ogre's token, not the GM's.
    expect(ogre.attackerPos).toEqual({ x: 3, z: 4 });
    await t.attack(gm, t.mira, t.goblin);
    expect(await t.damage(gm, t.ogre)).toMatch(/Greataxe DAMAGE .* → KES · TAKES 5$/);
    expect(await t.hp(t.kes)).toBe(15);
    expect(await t.hp(t.mira)).toBe(20);
    expect(await t.damage(gm, t.goblin)).toMatch(/Shortbow DAMAGE .* → MIRA · TAKES 3$/);
    expect(await t.hp(t.mira)).toBe(17);
    // Each taken once; an NPC with no hit of its own only rolls.
    expect(await t.damage(gm, t.ogre)).not.toMatch(/→/);
    expect(await t.damage(gm, t.pet)).not.toMatch(/→/);
    expect(await t.hp(t.kes)).toBe(15);
  });

  it('a character attacking again lets only its own last hit go; YOU is its own character', async () => {
    const t = await setUp();
    const gm = await t.join('gm', { userName: 'gm', isAdmin: true, token: GM });
    await t.attack(gm, t.kes, t.ogre);
    await t.attack(gm, t.mira, t.goblin);
    // The Ogre again, at Mira: its hit on Kes goes, the Goblin's stays.
    await t.attack(gm, t.mira, t.ogre);
    expect(await t.damage(gm, t.goblin)).toMatch(/→ MIRA · TAKES 3$/);
    expect(await t.damage(gm, t.ogre)).toMatch(/→ MIRA · TAKES 5$/);
    expect(await t.hp(t.kes)).toBe(20);
    expect(await t.hp(t.mira)).toBe(12);
    // A player attacking as themselves: their own sheet's damage reaches it, an NPC's they control doesn't.
    const kes = await t.join('kes', 'kes');
    await t.attack(kes, t.ogre);
    expect(t.lines().find((l) => / → OGRE · /.test(l))).toMatch(/^Kes rolled 1d20/);
    expect(await t.damage(kes, t.pet)).not.toMatch(/→/);
    expect(await t.damage(kes)).toMatch(/Shortbow DAMAGE .* → OGRE · (.+ · )?TAKES 3$/);
    expect(await t.hp(t.ogre)).toBe(17);
  });

  it('CANCEL lets the picked character\'s go, the others\' still waiting', async () => {
    const t = await setUp();
    const gm = await t.join('gm', { userName: 'gm', isAdmin: true, token: GM });
    await t.attack(gm, t.kes, t.ogre);
    await t.attack(gm, t.mira, t.goblin);
    // A new attack picked as the Ogre, then cancelled: the Ogre's goes, the Goblin's stays.
    gm.handlers.initiateAttack({ targetId: t.mira, attackType: 'melee' });
    await until(() => gm.heard.filter((e) => e.event === 'attackPending').length === 3, { label: 'the third attack' });
    gm.handlers.attackAs({ locationId: t.ogre });
    await drain(db);
    gm.handlers.cancelAttack();
    expect(await t.damage(gm, t.ogre)).not.toMatch(/→/);
    expect(await t.damage(gm, t.goblin)).toMatch(/→ MIRA · TAKES 3$/);
    expect(await t.hp(t.kes)).toBe(20);
  });
});

describe('who may be picked, asked by the server', () => {
  it('another floor, another map, the target, no sheet, someone else\'s NPC, nothing that is a number: refused, the attack stays YOU\'s', async () => {
    const t = await setUp();
    const gm = await t.join('gm', { userName: 'gm', isAdmin: true, token: GM });
    const kes = await t.join('kes', 'kes');
    const stays = async (by, targetId, as) => {
      await t.attack(by, targetId, as);
      const line = t.lines().filter((l) => / · HIT$/.test(l)).at(-1);
      // As the one who rolled it, not "Ogre (gm)".
      expect(line).toMatch(/^\S+ rolled 1d20 /);
    };
    await stays(gm, t.kes, t.upstairs);
    await stays(gm, t.kes, t.farPet);
    await stays(gm, t.ogre, t.ogre);
    await stays(gm, t.kes, t.bare);
    await stays(gm, t.kes, '12');
    await stays(kes, t.ogre, t.goblin);
    await stays(kes, t.ogre, t.farPet);
    // Kes's own Pet, here: theirs to attack as; its damage reaches the Ogre.
    await t.attack(kes, t.ogre, t.pet);
    expect(t.lines().filter((l) => / → OGRE · /.test(l)).at(-1)).toMatch(/^Pet \(Kes\) rolled 1d20/);
    expect(await t.damage(kes, t.pet)).toMatch(/Greataxe DAMAGE .* → OGRE · (.+ · )?TAKES 5$/);
    // Back to YOU on the next attack, unasked.
    await t.attack(kes, t.ogre);
    expect(t.lines().filter((l) => / → OGRE · /.test(l)).at(-1)).toMatch(/^Kes rolled 1d20/);
  });

  it('YOU picked after an NPC, in one attack: the hit is one\'s own again, and the NPC\'s last hit still waits', async () => {
    const t = await setUp();
    const gm = await t.join('gm', { userName: 'gm', isAdmin: true, token: GM });
    await t.attack(gm, t.mira, t.ogre);
    gm.handlers.initiateAttack({ targetId: t.kes, attackType: 'melee' });
    await until(() => gm.heard.filter((e) => e.event === 'attackPending').length === 2, { label: 'the second attack' });
    gm.handlers.attackAs({ locationId: t.ogre });
    await drain(db);
    gm.handlers.attackAs({ locationId: null });
    await drain(db);
    const rolled = t.shared.filter((e) => e.event === 'attackResult').length;
    gm.handlers.requestDiceRoll({ userName: 'gm', diceCounts: { 20: 1 }, modifiers: [], color: '#0f0' });
    await until(() => t.shared.filter((e) => e.event === 'attackResult').length > rolled, { label: 'the attack resolved' });
    expect(t.lines().filter((l) => / → KES · /.test(l)).at(-1)).toMatch(/^gm rolled 1d20 /);
    // Picked by mistake and back: the Ogre's hit on Mira is still its own to take.
    expect(await t.damage(gm, t.ogre)).toMatch(/→ MIRA · TAKES 5$/);
    expect(await t.hp(t.kes)).toBe(20);
  });
});

describe('a MISS', () => {
  it('lets that character\'s last hit go, and only that one\'s', async () => {
    const t = await setUp();
    await run(db, 'UPDATE locations SET melee_ac = 99 WHERE id = ?', [t.goblin]);
    const gm = await t.join('gm', { userName: 'gm', isAdmin: true, token: GM });
    await t.attack(gm, t.kes, t.ogre);
    await t.attack(gm, t.mira, t.pet);
    // The Ogre swings at the Goblin, past any d20.
    await t.attack(gm, t.goblin, t.ogre);
    expect(t.lines().filter((l) => / → GOBLIN · /.test(l)).at(-1)).toMatch(/^Ogre \(gm\) rolled .* · MISS$/);
    expect(await t.damage(gm, t.ogre)).not.toMatch(/→/);
    expect(await t.hp(t.kes)).toBe(20);
    expect(await t.damage(gm, t.pet)).toMatch(/→ MIRA · TAKES 5$/);
  });
});

describe('a built-in game\'s sheet attack as an NPC: the target\'s scene asked the same way', () => {
  it('an NPC on another floor refused with its reason; nothing rolled', async () => {
    const t = await setUp();
    await run(db, 'UPDATE global_settings SET value = \'cyberpunk_red\' WHERE key = \'game_system\'');
    const gm = await t.join('gm', { userName: 'gm', isAdmin: true, token: GM });
    const n = t.lines().length;
    gm.handlers.sheetAttack({ targetId: t.kes, weaponIndex: 1, location_id: t.upstairs });
    await until(() => gm.heard.some((e) => e.event === 'sheetAttackError'), { label: 'refused' });
    expect(gm.heard.find((e) => e.event === 'sheetAttackError').data.message).toBe("CAN'T ATTACK AS THAT NPC // NOT IN THE TARGET'S SCENE");
    await drain(db);
    expect(t.lines().length).toBe(n);
  });
});

// The to-hit from the sheet (the user, 2026-12-01: "I attack as me and roll the HIT option on the sheet but it remains"): while an
// attack waits, a gear line's HIT, one d20 and what is added, rolled for the character attacking, answers it as DICE_ROLLER's d20
// does: HIT or MISS, said with what it was aimed at, the animation, and a HIT's damage to come.
describe('the to-hit from the sheet', () => {
  /** `by` attacks `targetId` as the NPC `as`, and leaves it waiting for its roll. */
  const aim = async (t, by, targetId, as) => {
    const before = by.heard.filter((e) => e.event === 'attackPending').length;
    by.handlers.initiateAttack({ targetId, attackType: 'melee' });
    await until(() => by.heard.filter((e) => e.event === 'attackPending').length > before, { label: 'the attack waiting for its roll' });
    by.handlers.attackAs({ locationId: as });
    await drain(db);
  };
  /** `by` rolls the NPC `as`'s first line's HIT from its sheet: the line that says it. */
  const rollHit = async (t, by, as) => {
    const n = t.lines().length;
    by.handlers.requestSheetRoll({ gear: { line: 0, column: 'hit' }, location_id: as });
    await until(() => t.lines().length > n && / HIT /.test(t.lines().at(-1)), { label: 'the HIT heard' });
    return t.lines().at(-1);
  };
  const results = (t) => t.shared.filter((e) => e.event === 'attackResult').map((e) => e.data);

  it('a HIT: said with its target, the animation drawn, and the damage after it reaching the target', async () => {
    const t = await setUp();
    const gm = await t.join('gm', { userName: 'gm', isAdmin: true, token: GM });
    await aim(t, gm, t.kes, t.ogre);
    expect(await rollHit(t, gm, t.ogre)).toMatch(/Greataxe HIT .* → KES · VS AC 0 · HIT$/);
    await until(() => results(t).length > 0, { label: 'the attack resolved' });
    expect(results(t).at(-1)).toMatchObject({ hit: true, targetId: t.kes, attackerPos: { x: 3, z: 4 } });
    expect(await t.damage(gm, t.ogre)).toMatch(/Greataxe DAMAGE .* → KES · TAKES 5$/);
    expect(await t.hp(t.kes)).toBe(15);
  });

  it('a MISS: said, the attack over, nothing waiting for the damage; a d20 after it answers nothing', async () => {
    const t = await setUp();
    const gm = await t.join('gm', { userName: 'gm', isAdmin: true, token: GM });
    await aim(t, gm, t.mira, t.goblin);
    expect(await rollHit(t, gm, t.goblin)).toMatch(/Shortbow HIT .* → MIRA · VS AC 0 · MISS$/);
    await until(() => results(t).length > 0, { label: 'the attack resolved' });
    expect(results(t).at(-1)).toMatchObject({ hit: false, targetId: t.mira });
    expect(await t.damage(gm, t.goblin)).not.toMatch(/→/);
    expect(await t.hp(t.mira)).toBe(20);
    const n = t.lines().length;
    gm.handlers.requestDiceRoll({ userName: 'gm', diceCounts: { 20: 1 }, modifiers: [], color: '#0f0' });
    await until(() => t.lines().length > n, { label: 'the d20' });
    expect(t.lines().at(-1)).not.toMatch(/→/);
    expect(results(t)).toHaveLength(1);
  });

  it('another character\'s HIT, or the attacker\'s DAMAGE, answers nothing: the attack still waits for its own to-hit', async () => {
    const t = await setUp();
    const gm = await t.join('gm', { userName: 'gm', isAdmin: true, token: GM });
    await aim(t, gm, t.kes, t.ogre);
    // The Goblin's HIT, the Ogre attacking: only rolled.
    expect(await rollHit(t, gm, t.goblin)).not.toMatch(/→/);
    // The Ogre's DAMAGE before any to-hit: only rolled.
    expect(await t.damage(gm, t.ogre)).not.toMatch(/→/);
    expect(results(t)).toHaveLength(0);
    expect(await t.hp(t.kes)).toBe(20);
    // Its own HIT still answers it.
    expect(await rollHit(t, gm, t.ogre)).toMatch(/→ KES · VS AC 0 · HIT$/);
    await until(() => results(t).length > 0, { label: 'the attack resolved' });
  });

  it('players are told HIT or MISS and the target, not what it was against', async () => {
    const t = await setUp();
    const gm = await t.join('gm', { userName: 'gm', isAdmin: true, token: GM });
    const kes = await t.join('kes', 'kes');
    await aim(t, gm, t.kes, t.ogre);
    await rollHit(t, gm, t.ogre);
    await until(() => kes.heard.some((e) => e.event === 'diceRollBroadcast' && / HIT /.test(e.data.historyString)), { label: 'Kes told' });
    const theirs = kes.heard.filter((e) => e.event === 'diceRollBroadcast').at(-1).data;
    expect(theirs.historyString).toMatch(/Greataxe HIT .* → KES · HIT$/);
    expect(theirs.historyString).not.toMatch(/VS AC/);
  });

  // Answered once in the log (9d6c2; mockup spell-details, answer 3A): whether it settled the attack, so CAST stops on a miss.
  it('the roll answers: HIT true, MISS false, none waiting null, nothing to roll refused', async () => {
    const t = await setUp();
    const gm = await t.join('gm', { userName: 'gm', isAdmin: true, token: GM });
    const ask = (gear, as) => new Promise((resolve) => gm.handlers.requestSheetRoll({ gear, location_id: as }, resolve));
    await aim(t, gm, t.kes, t.ogre);
    expect(await ask({ line: 0, column: 'hit' }, t.ogre)).toEqual({ ok: true, hit: true });
    await aim(t, gm, t.mira, t.goblin);
    expect(await ask({ line: 0, column: 'hit' }, t.goblin)).toEqual({ ok: true, hit: false });
    // No attack waiting: rolled, nothing settled.
    expect(await ask({ line: 0, column: 'hit' }, t.goblin)).toEqual({ ok: true, hit: null });
    expect(await ask({ line: 0, column: 'damage' }, t.ogre)).toEqual({ ok: true, hit: null });
    expect(await ask({ line: 0, column: 'nope' }, t.ogre)).toEqual({ ok: false, error: 'Not a DAMAGE, HEALING or DICE column' });
  });

  it('a player\'s own attack on an NPC answered the same: their own HIT settles it, MISS false', async () => {
    const t = await setUp();
    const kes = await t.join('kes', 'kes');
    const before = kes.heard.filter((e) => e.event === 'attackPending').length;
    kes.handlers.initiateAttack({ targetId: t.ogre, attackType: 'ranged' });
    await until(() => kes.heard.filter((e) => e.event === 'attackPending').length > before, { label: 'Kes\'s attack waiting' });
    // Kes's Shortbow, from her own sheet: its HIT always misses AC 0 here.
    expect(await new Promise((resolve) => kes.handlers.requestSheetRoll({ gear: { line: 0, column: 'hit' } }, resolve))).toEqual({ ok: true, hit: false });
    await until(() => results(t).length > 0, { label: 'the attack resolved' });
    expect(results(t).at(-1)).toMatchObject({ hit: false, targetId: t.ogre });
  });
});

// Critical hits (criticals.js, 2026-12-28): a game's own rule, at the table. The dice come up as told, in turn, the last over again.
describe('a critical hit', () => {
  const GAME = {
    ...SYSTEM, damage: { apply: 'auto', critical: { is: 'face', at: '20 - @might', does: 'twice', highest: 'hits', lowest: 'misses' } },
    items: { ...SYSTEM.items, list: [{ ...SYSTEM.items.list[0], values: { damage: '1d4 + 1', hit: '1d20 + 2' } }, { ...SYSTEM.items.list[1], critical: '18', values: { damage: '1d4', hit: '1d20' } }] },
  };
  const dice = (...faces) => { const left = [...faces]; vi.spyOn(require_('crypto'), 'randomInt').mockImplementation((min, max) => { const [n, sides] = left.length > 1 ? left.shift() : left[0]; return min + Math.floor(((n - 0.5) / sides) * (max - min)); }); };
  const start = async (def = GAME, ac = 15) => {
    const t = await setUp(def);
    await run(db, 'UPDATE locations SET melee_ac = ?', [ac]);
    const gm = await t.join('gm', { userName: 'gm', isAdmin: true, token: GM });
    const result = () => t.shared.filter((e) => e.event === 'attackResult').at(-1).data;
    /** The NPC's own HIT from its sheet, at Kes: the line that says it. */
    const swing = async (as) => {
      const before = gm.heard.filter((e) => e.event === 'attackPending').length;
      gm.handlers.initiateAttack({ targetId: t.kes, attackType: 'melee' });
      await until(() => gm.heard.filter((e) => e.event === 'attackPending').length > before, { label: 'the attack waiting' });
      gm.handlers.attackAs({ locationId: as });
      await drain(db);
      const done = t.shared.filter((e) => e.event === 'attackResult').length;
      gm.handlers.requestSheetRoll({ gear: { line: 0, column: 'hit' }, location_id: as });
      await until(() => t.shared.filter((e) => e.event === 'attackResult').length > done, { label: 'the attack resolved' });
      return t.lines().filter((l) => / HIT /.test(l)).at(-1);
    };
    return { t, gm, swing, result };
  };

  it('said, told to the map, and its damage rolled as one, once', async () => {
    const { t, gm, swing, result } = await start();
    dice([20, 20], [3, 4], [4, 4], [2, 4]);
    expect(await swing(t.ogre)).toMatch(/Greataxe HIT for Ogre 1d20 \+ 2 \[20 \+ 2 = 22\] → KES · VS AC 15 · CRITICAL$/);
    expect(result()).toMatchObject({ hit: true, critical: true });
    expect(await t.damage(gm, t.ogre)).toMatch(/Greataxe CRITICAL DAMAGE \(DICE TWICE\) for Ogre 1d4 \+ 1 \[\(3, 4\) \+ 1 = 8\] → KES · TAKES 8$/);
    expect(await t.hp(t.kes)).toBe(12);
    expect(await t.damage(gm, t.ogre)).toMatch(/Greataxe DAMAGE for Ogre 1d4 \+ 1 \[2 \+ 1 = 3\]$/);
  });

  it('a plain hit after a critical one is plain', async () => {
    const { t, gm, swing, result } = await start();
    dice([20, 20], [15, 20], [3, 4]);
    await swing(t.ogre);
    expect(await swing(t.ogre)).toMatch(/· VS AC 15 · HIT$/);
    expect(result().critical).toBe(false);
    expect(await t.damage(gm, t.ogre)).toMatch(/Greataxe DAMAGE for Ogre 1d4 \+ 1 \[3 \+ 1 = 4\] → KES/);
  });

  it('by the weapon\'s own face', async () => {
    const { t, swing } = await start();
    dice([18, 20]);
    expect(await swing(t.goblin)).toMatch(/Shortbow HIT .* · CRITICAL$/);
    expect(await swing(t.ogre)).toMatch(/Greataxe HIT .* · HIT$/);
  });

  it('the lowest face misses, everyone told so; the highest hits past the total, the GM alone told why', async () => {
    const { t, swing, result } = await start(GAME, 1);
    const kes = await t.join('kes', 'kes');
    const told = () => kes.heard.filter((e) => e.event === 'diceRollBroadcast' && / HIT /.test(e.data.historyString)).at(-1)?.data.historyString;
    dice([1, 20]);
    expect(await swing(t.ogre)).toMatch(/· VS AC 1 · MISS · LOWEST FACE$/);
    expect(result()).toMatchObject({ hit: false, critical: false });
    await until(() => /MISS/.test(told() ?? ''), { label: 'Kes told of the miss' });
    expect(told()).toMatch(/→ KES · MISS · LOWEST FACE$/);
    await run(db, 'UPDATE locations SET melee_ac = 40');
    dice([20, 20]);
    expect(await swing(t.ogre)).toMatch(/· VS AC 40 · CRITICAL · HIGHEST FACE$/);
    await until(() => /CRITICAL/.test(told() ?? ''), { label: 'Kes told of the hit' });
    expect(told()).toMatch(/→ KES · CRITICAL$/);
  });

  it('from DICE_ROLLER\'s d20, read on the attacker\'s sheet: an NPC\'s, the player\'s own, or on none', async () => {
    const { t, gm, result } = await start();
    await run(db, "UPDATE character_sheets SET data = json_set(data, '$.might', 2) WHERE username = 'kes' OR npc_label = 'Ogre'");
    dice([18, 20]);
    await t.attack(gm, t.kes, t.ogre);
    expect(result().critical).toBe(true);
    await t.attack(gm, t.kes, t.goblin);
    expect(result()).toMatchObject({ hit: true, critical: false });
    // The GM has no sheet: the game's own number, 20.
    await t.attack(gm, t.kes);
    expect(result()).toMatchObject({ hit: true, critical: false });
    const kes = await t.join('kes', 'kes');
    await t.attack(kes, t.ogre);
    expect(result().critical).toBe(true);
    // A d4 beside the d20 is no face of its own.
    dice([4, 4], [19, 20]);
    kes.handlers.initiateAttack({ targetId: t.ogre, attackType: 'melee' });
    await until(() => kes.heard.filter((e) => e.event === 'attackPending').length === 2, { label: 'the last attack' });
    const n = t.shared.filter((e) => e.event === 'attackResult').length;
    kes.handlers.requestDiceRoll({ userName: 'kes', diceCounts: { 4: 1, 20: 1 }, modifiers: [], color: '#0f0' });
    await until(() => t.shared.filter((e) => e.event === 'attackResult').length > n, { label: 'the last resolved' });
    expect(result().critical).toBe(true);
  });

  it('for what its target has on, by how the weapon attacks, everyone told which; its dice and the ones more', async () => {
    const def = { ...GAME, damage: { apply: 'auto', critical: { is: 'face', more: '1', more_for: 'melee' } }, conditions: { held: { name: 'Held', ends: 'removed', critical: 'melee' } },
      items: { ...GAME.items, list: [GAME.items.list[0], { ...GAME.items.list[1], critical: undefined, attacks: 'ranged' }] } };
    const { t, gm, swing, result } = await start(def);
    const kes = await t.join('kes', 'kes');
    const told = () => kes.heard.filter((e) => e.event === 'diceRollBroadcast' && / HIT /.test(e.data.historyString)).at(-1)?.data.historyString;
    await run(db, 'UPDATE locations SET conditions = ? WHERE id = ?', [JSON.stringify([{ id: 'held' }]), t.kes]);
    dice([15, 20], [1, 4], [2, 4], [3, 4]);
    expect(await swing(t.ogre)).toMatch(/→ KES · VS AC 15 · CRITICAL · HELD$/);
    expect(result()).toMatchObject({ hit: true, critical: true });
    await until(() => /CRITICAL/.test(told() ?? ''), { label: 'Kes told of it' });
    expect(told()).toMatch(/→ KES · CRITICAL · HELD$/);
    expect(await t.damage(gm, t.ogre)).toMatch(/Greataxe CRITICAL DAMAGE \(DICE TWICE, 1 MORE\) for Ogre 1d4 \+ 1 \[\(1, 2\) \+ 3 \+ 1 = 7\] → KES · TAKES 7$/);
    dice([16, 20]);
    expect(await swing(t.goblin)).toMatch(/Shortbow HIT .* · HIT$/);
    dice([3, 20]);
    expect(await swing(t.ogre)).toMatch(/ · MISS$/);
    // DICE_ROLLER's d20, sent as a melee attack; and one it no longer has.
    dice([15, 20]);
    await t.attack(gm, t.kes, t.ogre);
    expect(result().critical).toBe(true);
    await run(db, "UPDATE locations SET conditions = '[]'");
    await t.attack(gm, t.kes, t.ogre);
    expect(result()).toMatchObject({ hit: true, critical: false });
  });

  it('in a game that says nothing of them, the total alone, as ever', async () => {
    const { t, gm, swing, result } = await start({ ...GAME, damage: { apply: 'auto' } });
    dice([20, 20], [3, 4]);
    expect(await swing(t.ogre)).toMatch(/· VS AC 15 · HIT$/);
    expect(result().critical).toBe(false);
    expect(await t.damage(gm, t.ogre)).toMatch(/Greataxe DAMAGE for Ogre 1d4 \+ 1 \[3 \+ 1 = 4\] → KES · TAKES 4$/);
  });
});

// The sheet in its own tab (2026-12-23, the user: "rolling a hit or attack from a standalone character sheet in another tab doesn't hit
// the target"): a connection of its own, with no map to pick an attack on. Its rolls answer the attack picked in that person's map
// window, and a HIT rolled in either waits for the DAMAGE rolled in either.
describe('the sheet in its own tab', () => {
  const results = (t) => t.shared.filter((e) => e.event === 'attackResult').map((e) => e.data);
  /** `by` attacks `targetId` from this window, as the NPC `as` where given, and leaves it waiting. */
  const aim = async (by, targetId, as) => {
    const before = by.heard.filter((e) => e.event === 'attackPending').length;
    by.handlers.initiateAttack({ targetId, attackType: 'melee' });
    await until(() => by.heard.filter((e) => e.event === 'attackPending').length > before, { label: 'the attack waiting for its roll' });
    if (as !== undefined) by.handlers.attackAs({ locationId: as });
    await drain(db);
  };
  const ask = (by, gear, as) => new Promise((resolve) => by.handlers.requestSheetRoll({ gear, ...(as !== undefined ? { location_id: as } : {}) }, resolve));
  const HIT = { line: 0, column: 'hit' };
  /** Kes at the map and with her sheet in its own tab, the Ogre one her Shortbow always hits. */
  const kesTwice = async () => {
    const t = await setUp();
    await run(db, 'UPDATE locations SET melee_ac = -99 WHERE id = ?', [t.ogre]);
    return { ...t, map: await t.join('kes', 'kes'), tab: await t.join('kes-tab', 'kes') };
  };

  it('its HIT answers the attack picked on the map, said to the window it was picked in; its DAMAGE reaches the target', async () => {
    const t = await kesTwice();
    await aim(t.map, t.ogre);
    expect(await ask(t.tab, HIT)).toEqual({ ok: true, hit: true });
    expect(t.lines().at(-1)).toMatch(/Shortbow HIT .* → OGRE · VS AC -99 · HIT$/);
    await until(() => results(t).length > 0, { label: 'the attack resolved' });
    expect(results(t)).toHaveLength(1);
    expect(results(t)[0]).toMatchObject({ hit: true, targetId: t.ogre, attackerId: 'as-kes', attackerName: 'kes', attackerPos: { x: 3, z: 4 } });
    expect(await t.damage(t.tab)).toMatch(/→ OGRE · (.+ · )?TAKES 3$/);
    expect(await t.hp(t.ogre)).toBe(17);
    // Answered: the next HIT, from either, is only a roll.
    expect(await ask(t.tab, HIT)).toEqual({ ok: true, hit: null });
    expect(await ask(t.map, HIT)).toEqual({ ok: true, hit: null });
  });

  it('a HIT in one window waits for the DAMAGE in the other, both ways, and is taken once', async () => {
    const t = await kesTwice();
    await aim(t.map, t.ogre);
    await ask(t.tab, HIT);
    expect(await t.damage(t.map)).toMatch(/→ OGRE · (.+ · )?TAKES 3$/);
    expect(await t.damage(t.tab)).not.toMatch(/→/);
    await aim(t.map, t.ogre);
    await ask(t.map, HIT);
    expect(await t.damage(t.tab)).toMatch(/→ OGRE · (.+ · )?TAKES 3$/);
    expect(await t.damage(t.map)).not.toMatch(/→/);
    expect(await t.hp(t.ogre)).toBe(14);
  });

  it('a new attack picked on the map lets the last HIT go, rolled in the tab or not: its DAMAGE is not the old target\'s', async () => {
    const t = await kesTwice();
    await aim(t.map, t.ogre);
    await ask(t.tab, HIT);
    await aim(t.map, t.goblin);
    expect(await t.damage(t.tab)).not.toMatch(/→/);
    expect(await t.hp(t.ogre)).toBe(20);
    // The new one still waits for its own to-hit.
    expect(await ask(t.tab, HIT)).toEqual({ ok: true, hit: false });
  });

  it('a spell with no HIT cast there: its DAMAGE, sent aimed, reaches the target and ends the attack', async () => {
    const t = await kesTwice();
    await aim(t.map, t.ogre);
    await ask(t.tab, { line: 0, column: 'damage', aim: true });
    expect(t.lines().at(-1)).toMatch(/→ OGRE · (.+ · )?TAKES 3$/);
    await until(() => results(t).length > 0, { label: 'the attack resolved' });
    expect(results(t)[0]).toMatchObject({ hit: true, attackerId: 'as-kes' });
    expect(await ask(t.map, HIT)).toEqual({ ok: true, hit: null });
  });

  it('a MISS there ends the attack and lets the last hit go; so does CANCEL on the map', async () => {
    const t = await kesTwice();
    await aim(t.map, t.goblin);
    expect(await ask(t.tab, HIT)).toEqual({ ok: true, hit: false });
    expect(await ask(t.map, HIT)).toEqual({ ok: true, hit: null });
    await aim(t.map, t.ogre);
    await ask(t.tab, HIT);
    await aim(t.map, t.ogre);
    t.map.handlers.cancelAttack();
    expect(await ask(t.tab, HIT)).toEqual({ ok: true, hit: null });
    expect(await t.damage(t.tab)).not.toMatch(/→/);
    expect(await t.hp(t.ogre)).toBe(20);
  });

  it('never someone else\'s attack, and a d20 from DICE_ROLLER answers only its own window\'s', async () => {
    const t = await kesTwice();
    const gm = await t.join('gm', { userName: 'gm', isAdmin: true, token: GM });
    await aim(gm, t.mira);
    expect(await ask(t.tab, HIT)).toEqual({ ok: true, hit: null });
    expect(results(t)).toHaveLength(0);
    await aim(t.map, t.ogre);
    const n = t.lines().length;
    t.tab.handlers.requestDiceRoll({ userName: 'kes', diceCounts: { 20: 1 }, modifiers: [], color: '#0f0' });
    await until(() => t.lines().length > n, { label: 'the d20' });
    expect(t.lines().at(-1)).not.toMatch(/→/);
    expect(await ask(t.tab, HIT)).toEqual({ ok: true, hit: true });
  });

  it('the GM rolling from a player\'s sheet answers the GM\'s own attack, never the player\'s', async () => {
    const t = await kesTwice();
    const gm = await t.join('gm', { userName: 'gm', isAdmin: true, token: GM });
    const asKes = (gear) => new Promise((resolve) => gm.handlers.requestSheetRoll({ gear, username: 'kes' }, resolve));
    await aim(t.map, t.ogre);
    expect(await asKes(HIT)).toEqual({ ok: true, hit: null });
    await aim(gm, t.mira);
    expect(await asKes(HIT)).toEqual({ ok: true, hit: false });
    expect(t.lines().at(-1)).toMatch(/→ MIRA · /);
    expect(await ask(t.tab, HIT)).toEqual({ ok: true, hit: true });
  });

  it('two map windows, an attack in each: a window\'s own first, else the last picked for the character rolling', async () => {
    const t = await setUp();
    const gm = (who) => t.join(who, { userName: 'gm', isAdmin: true, token: GM });
    const [one, two, tab] = [await gm('one'), await gm('two'), await gm('tab')];
    await aim(one, t.kes, t.ogre);
    await aim(two, t.mira, t.ogre);
    await ask(one, HIT, t.ogre);
    expect(t.lines().at(-1)).toMatch(/→ KES · /);
    await aim(one, t.kes, t.ogre);
    await ask(tab, HIT, t.ogre);
    expect(t.lines().at(-1)).toMatch(/→ KES · /);
    // Only the second window's is left; then one as the Goblin, which the Ogre's HIT is not for.
    await aim(one, t.kes, t.goblin);
    await ask(tab, HIT, t.ogre);
    expect(t.lines().at(-1)).toMatch(/→ MIRA · /);
    expect(await ask(tab, HIT, t.ogre)).toEqual({ ok: true, hit: null });
    await until(() => results(t).length === 3, { label: 'the three resolved' });
    expect(results(t).map((r) => r.attackerId)).toEqual(['as-one', 'as-one', 'as-two']);
  });

  it('closing the tab leaves the attack; closing the map window ends it; a HIT waits while a window is open', async () => {
    const t = await kesTwice();
    await aim(t.map, t.ogre);
    t.tab.handlers.disconnect();
    expect(await ask(t.map, HIT)).toEqual({ ok: true, hit: true });
    // The map window closed with a new attack waiting: the attack is gone, the tab's HIT on its own again.
    const tab = await t.join('kes-tab-2', 'kes');
    await aim(t.map, t.ogre);
    t.map.handlers.disconnect();
    expect(await ask(tab, HIT)).toEqual({ ok: true, hit: null });
    // A HIT made on the map still waits for the tab's DAMAGE, the map closed.
    const map = await t.join('kes-map-2', 'kes');
    await aim(map, t.ogre);
    await ask(map, HIT);
    map.handlers.disconnect();
    expect(await t.damage(tab)).toMatch(/→ OGRE · (.+ · )?TAKES 3$/);
    // With the last window closed it goes.
    const last = await t.join('kes-map-3', 'kes');
    await aim(last, t.ogre);
    await ask(last, HIT);
    last.handlers.disconnect();
    tab.handlers.disconnect();
    const back = await t.join('kes-back', 'kes');
    expect(await t.damage(back)).not.toMatch(/→/);
    expect(await t.hp(t.ogre)).toBe(17);
  });
});
