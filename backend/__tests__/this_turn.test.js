/**
 * THIS TURN (2026-12-17; approved mockup docs/mockups/actions-tab.html, all A): how many of each kind of action a character has a turn,
 * worked out on them, and how many are used while they are in a fight. The initiative tracker puts them in it and gives each kind back,
 * at their own turn's start or, for a kind that comes back with the round, at the round's; the fight's end takes it off. A pip is
 * ticked or taken back by whoever plays the sheet. It never stops anything.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { createRequire } from 'module';
import { vi } from 'vitest';
import { makeTestDb, get, run, all } from './helpers/testDb.js';
import { until, drain } from './helpers/until.js';

const require_ = createRequire(import.meta.url);
const { turnMaxes, turnOf, turnSet, turnUse, turnStarts, turnEnds, pipsOf, stoppedBy, thingOf, TURN_KEY } = require_('../systemBuilder/thisTurn');
const { conditionsOnCharacter } = require_('../tokens/thisTurn');
const { checkDefinition } = require_('../systemBuilder/definition');
const { conditionsOf } = require_('../systemBuilder/conditions');
const socketsFactory = (await import('../sockets/index.js')).default;
const { pickAction } = require_('../systemBuilder/picking');
const { workedOf } = require_('../systemBuilder/choices');
const runtime = require_('../systemBuilder/runtime');
const mod = await import('../sockets/initiative.js');
const registerInitiativeHandlers = mod.registerInitiativeHandlers || mod.default.registerInitiativeHandlers;

const GAME = {
  format: 1, name: 'Turnwise', core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'haste', label: 'Haste' }] }],
  action_kinds: { list: [
    { id: 'action', label: 'ACTION' }, { id: 'bonus', label: 'BONUS ACTION', count: '1 + @haste' },
    { id: 'reaction', label: 'REACTION', back: 'round' }, { id: 'legend', label: 'LEGENDARY', count: '0' },
  ] },
};

describe('how many a turn', () => {
  it('each kind\'s COUNT on the character, unsaid 1; one they have none of isn\'t there; none with the rule off', () => {
    expect(turnMaxes(GAME, { haste: 2 })).toEqual({ action: 1, bonus: 3, reaction: 1 });
    expect(turnMaxes(GAME, { haste: -5 })).toEqual({ action: 1, reaction: 1 });
    expect(turnMaxes({ ...GAME, action_kinds: { ...GAME.action_kinds, on: false } }, {})).toEqual({});
    expect(turnMaxes({ format: 1, name: 'x' }, {})).toEqual({});
    // On the sheet, worked out on each save.
    expect(workedOf(GAME, { haste: 1 }).turn).toEqual({ action: 1, bonus: 2, reaction: 1 });
  });
});

describe('ticked and given back', () => {
  it('a pip ticked or taken back, 0 to as many as they have; never another kind, nor one they have none of', () => {
    const one = turnSet(GAME, { haste: 1 }, { of: 'bonus', spent: 2 });
    expect(one).toEqual({ ok: true, data: { haste: 1, [TURN_KEY]: { fight: false, spent: { bonus: 2 } } } });
    expect(turnSet(GAME, one.data, { of: 'bonus', spent: 0 }).data).toEqual({ haste: 1 });
    expect(turnSet(GAME, {}, { of: 'bonus', spent: 2 })).toEqual({ ok: false, error: 'From none to all 1' });
    expect(turnSet(GAME, {}, { of: 'legend', spent: 1 }).ok).toBe(false);
    expect(turnSet(GAME, {}, { of: 'action', spent: 0.5 }).ok).toBe(false);
    // Through the sheet's own way in, for the player and the GM alike.
    expect(pickAction(GAME, {}, { kind: 'turn', of: 'action', spent: 1 })).toMatchObject({ ok: true, data: { [TURN_KEY]: { spent: { action: 1 } } } });
  });

  it('a turn starting gives back all but what comes back with the round; the round\'s the rest; both put them in the fight', () => {
    const spent = { [TURN_KEY]: { fight: true, spent: { action: 1, bonus: 1, reaction: 1 } } };
    expect(turnStarts(GAME, spent, 'turn_start')[TURN_KEY]).toEqual({ fight: true, spent: { reaction: 1 } });
    expect(turnStarts(GAME, spent, 'round_start')[TURN_KEY]).toEqual({ fight: true, spent: { action: 1, bonus: 1 } });
    expect(turnStarts(GAME, {}, 'round_start')[TURN_KEY]).toEqual({ fight: true, spent: {} });
    expect(turnStarts(GAME, spent, 'join')[TURN_KEY]).toEqual({ fight: true, spent: { action: 1, bonus: 1, reaction: 1 } });
    expect(turnEnds(spent)).toEqual({});
    // Anything else on it is left as it was; made-up numbers are dropped.
    expect(turnOf({ [TURN_KEY]: { fight: 'yes', spent: { action: 2, bonus: -1, odd: 'x', half: 1.5, many: 1000 } } })).toEqual({ fight: false, spent: { action: 2 }, used: {} });
  });
});

describe('ticked by what is used (2026-12-17)', () => {
  const fighting = (more = {}) => ({ haste: 1, [TURN_KEY]: { fight: true, spent: {}, ...more } });
  const use = (data, key, of = 'action', count = 1) => turnUse(GAME, data, { key, of, count });

  it('in a fight, its kind ticked once a thing: its DAMAGE after its HIT, or a second swing, takes no more', () => {
    const hit = use(fighting(), 'line:0');
    expect(hit.data[TURN_KEY]).toEqual({ fight: true, spent: { action: 1 }, used: { 'line:0': 'action' } });
    expect(use(hit.data, 'line:0').data).toBe(hit.data);
    // Another thing ticks again, never past what they have: never refused, nothing stopped.
    const again = use(hit.data, 'line:1');
    expect(again).toMatchObject({ ok: true, data: { [TURN_KEY]: { spent: { action: 1 }, used: { 'line:0': 'action', 'line:1': 'action' } } } });
    expect(use(fighting(), 'feature:wind', 'bonus', 2).data[TURN_KEY].spent).toEqual({ bonus: 2 });
    expect(use(fighting(), 'feature:wind', 'bonus', 5).data[TURN_KEY].spent).toEqual({ bonus: 2 });
    // Through the sheet's own way in.
    expect(pickAction(GAME, fighting(), { kind: 'turnUse', key: 'line:2', of: 'action', count: 1 }).data[TURN_KEY].spent).toEqual({ action: 1 });
  });

  it('a pip taken back by hand: the next press ticks it, the same thing again included; one ticked by hand forgets nothing', () => {
    const swung = use(fighting(), 'line:0').data;
    const back = turnSet(GAME, use(swung, 'feature:wind', 'bonus').data, { of: 'action', spent: 0 }).data;
    expect(back[TURN_KEY]).toEqual({ fight: true, spent: { bonus: 1 }, used: { 'feature:wind': 'bonus' } });
    expect(use(back, 'line:0').data[TURN_KEY].spent).toEqual({ action: 1, bonus: 1 });
    expect(turnSet(GAME, swung, { of: 'action', spent: 1 }).data[TURN_KEY].used).toEqual({ 'line:0': 'action' });
  });

  it('out of a fight nothing; a kind they have none of, no thing named, or a count that isn\'t, refused', () => {
    const calm = { haste: 1 };
    expect(use(calm, 'line:0')).toEqual({ ok: true, data: calm });
    expect(use(fighting(), 'line:0', 'legend').ok).toBe(false);
    expect([use(fighting(), '').ok, use(fighting(), 'x'.repeat(81)).ok, use(fighting(), 'line:0', 'action', 0).ok, use(fighting(), 'line:0', 'action', 1.5).ok]).toEqual([false, false, false, false]);
  });

  it('given back with its kind: the thing can tick again; the round\'s kinds keep theirs till the round', () => {
    const used = { [TURN_KEY]: { fight: true, spent: { action: 1, reaction: 1 }, used: { 'line:0': 'action', 'feature:parry': 'reaction' } } };
    expect(turnStarts(GAME, used, 'turn_start')[TURN_KEY]).toEqual({ fight: true, spent: { reaction: 1 }, used: { 'feature:parry': 'reaction' } });
    expect(turnStarts(GAME, used, 'round_start')[TURN_KEY]).toEqual({ fight: true, spent: { action: 1 }, used: { 'line:0': 'action' } });
    expect(turnEnds(used)).toEqual({});
    // Made-up ones dropped: not a kind's name, a key too long.
    expect(turnOf({ [TURN_KEY]: { fight: true, used: { 'line:0': 'action', 'line:1': 3, ['x'.repeat(81)]: 'action' } } }).used).toEqual({ 'line:0': 'action' });
  });
});

describe('stopped by a condition (2026-12-17; approved mockup actions-tab, section 6, all A)', () => {
  const STOPPING = { ...GAME, conditions: { dazed: { name: 'Dazed', stops: ['reaction'] }, slow: { name: 'Slow', stops: ['bonus', 'reaction'] } },
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', options: [{ id: 'fighter', label: 'Fighter', features: [{ id: 'wind', label: 'Second Wind' }] }] }] };
  const fighting = (more = {}) => ({ haste: 1, inventory: JSON.stringify([{ name: 'Cutlass', qty: 1 }]), [TURN_KEY]: { fight: true, spent: {}, ...more } });

  it('STUNNED and UNCONSCIOUS stop every kind to start; a GM\'s own STOPS some, or none; each kind to what stops it', () => {
    expect(conditionsOf(STOPPING).filter((c) => c.stops).map((c) => [c.id, c.stops])).toEqual([['stunned', 'all'], ['unconscious', 'all'], ['dazed', ['reaction']], ['slow', ['bonus', 'reaction']]]);
    expect([...stoppedBy(STOPPING, ['stunned'])]).toEqual([['action', ['STUNNED']], ['bonus', ['STUNNED']], ['reaction', ['STUNNED']], ['legend', ['STUNNED']]]);
    expect(Object.fromEntries(stoppedBy(STOPPING, ['dazed', 'slow', 'blinded']))).toEqual({ bonus: ['SLOW'], reaction: ['DAZED', 'SLOW'] });
    // STUNNED told to stop nothing; nothing in a game without kinds.
    expect(stoppedBy({ ...STOPPING, conditions: { stunned: { stops: [] } } }, ['stunned']).size).toBe(0);
    expect(conditionsOf({ ...STOPPING, conditions: { stunned: { stops: [] } } }).find((c) => c.id === 'stunned')).not.toHaveProperty('stops');
    // A kind since taken out of the game: let be.
    expect(Object.fromEntries(stoppedBy({ ...STOPPING, conditions: { dazed: { name: 'Dazed', stops: ['reaction', 'flying'] } } }, ['dazed']))).toEqual({ reaction: ['DAZED'] });
    expect(stoppedBy({ ...STOPPING, action_kinds: { ...GAME.action_kinds, on: false } }, ['stunned']).size).toBe(0);
  });

  it('checked: every kind, or some of the game\'s, each once; never in a game without kinds', () => {
    const problems = (stops, def = STOPPING) => checkDefinition({ ...def, conditions: { dazed: { name: 'Dazed', stops } } }).problems.map((p) => p.message);
    expect([problems('all'), problems(['reaction']), problems([])]).toEqual([[], [], []]);
    expect(problems(['reaction', 'reaction'])).toEqual(['A kind is there twice']);
    expect(problems(['flying'])).toEqual(['No kind of action is called flying']);
    expect(problems('most')).toEqual(['Every kind of action, or some of them']);
  });

  it('a stopped kind ticks nothing, its pips crossed; the thing kept as used, said by what, once', () => {
    const stopped = stoppedBy(STOPPING, ['dazed']);
    const first = turnUse(STOPPING, fighting(), { key: 'feature:wind', of: 'reaction', count: 1 }, { stopped });
    expect(first).toMatchObject({ ok: true, stoppedBy: 'DAZED', thing: 'Second Wind', data: { [TURN_KEY]: { spent: {}, used: { 'feature:wind': 'reaction' } } } });
    expect(turnUse(STOPPING, first.data, { key: 'feature:wind', of: 'reaction', count: 1 }, { stopped })).toEqual({ ok: true, data: first.data });
    // A kind not stopped ticks as ever.
    expect(turnUse(STOPPING, fighting(), { key: 'line:0', of: 'action', count: 1 }, { stopped }).data[TURN_KEY].spent).toEqual({ action: 1 });
    // Stopped by two: both said.
    expect(turnUse(STOPPING, fighting(), { key: 'feature:wind', of: 'reaction', count: 1 }, { stopped: stoppedBy(STOPPING, ['dazed', 'slow']) }).stoppedBy).toBe('DAZED and SLOW');
    expect(pipsOf(STOPPING, fighting(), stopped)).toEqual([{ kind: 'action', max: 1, spent: 0 }, { kind: 'bonus', max: 2, spent: 0 }, { kind: 'reaction', max: 1, spent: 0, stopped: true }]);
    expect([thingOf(STOPPING, fighting(), 'line:0'), thingOf(STOPPING, fighting(), 'reload:0:ammo'), thingOf(STOPPING, fighting(), 'line:9'), thingOf(STOPPING, fighting(), 'odd')]).toEqual(['Cutlass', "Cutlass's RELOAD", 'a thing', 'odd']);
  });

  it('at the table: a STUNNED player\'s Cutlass ticks nothing, and the log says it was used while STUNNED', async () => {
    const ID = 'sys_stoppedwhilestunned';
    const db = await makeTestDb();
    await run(db, 'CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT, players_history TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)');
    const def = JSON.stringify(STOPPING);
    await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Stopwise', def, def]);
    await new Promise((resolve) => runtime.load(db, resolve));
    await run(db, "INSERT INTO global_settings (key, value) VALUES ('game_system', ?)", [ID]);
    await run(db, "INSERT INTO locations (name, x, y, z, shape, owner, conditions) VALUES ('KES', 0, 0, 0, 'rhombus', 'kes', ?)", [JSON.stringify([{ id: 'stunned' }])]);
    await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (?, ?, ?, 0)', ['kes', ID, JSON.stringify({ name: 'Kes', ...fighting() })]);
    let connect;
    socketsFactory({ on: (e, cb) => { if (e === 'connection') connect = cb; }, emit: () => {}, to: () => ({ emit: () => {} }) }, db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
    const on = {};
    connect({ id: 'kes', on: (e, fn) => { on[e] = fn; }, emit: () => {}, broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
    on.identify({ userName: 'kes' });
    await drain(db);
    const log = async () => (await all(db, 'SELECT historyString FROM dice_rolls ORDER BY id').catch(() => [])).map((r) => r.historyString);
    on.choicesAction({ kind: 'turnUse', key: 'line:0', of: 'action', count: 1 });
    await until(async () => (await log()).length === 1, { label: 'said in the log' });
    expect(await log()).toEqual(['Kes used Cutlass · while STUNNED']);
    const saved = JSON.parse((await get(db, 'SELECT data FROM character_sheets WHERE username = ?', ['kes'])).data)[TURN_KEY];
    expect(saved).toEqual({ fight: true, spent: {}, used: { 'line:0': 'action' } });
    // Again, the same thing: said once.
    on.choicesAction({ kind: 'turnUse', key: 'line:0', of: 'action', count: 1 });
    await drain(db);
    expect(await log()).toHaveLength(1);
  });

  it('an NPC\'s sheet on two tokens: the conditions of the one it was opened from (2026-12-22)', async () => {
    const db = await makeTestDb();
    const token = async (list) => (await run(db, "INSERT INTO locations (name, x, y, z, shape, owner, conditions) VALUES ('Orc', 0, 0, 0, 'enemy_rhombus', 'gm', ?)", [JSON.stringify(list)])).lastID;
    const [first, second, other] = [await token([]), await token([{ id: 'stunned' }]), await token([{ id: 'prone' }])];
    for (const id of [first, second]) await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, 5)', [id]);
    const on = (locationId) => conditionsOnCharacter(db, { npcSheetId: 5, locationId });
    expect([await on(second), await on(first), await on(undefined), await on(other), await on({ bad: 1 })]).toEqual([['stunned'], [], [], [], []]);
    expect(await conditionsOnCharacter(db, { npcSheetId: 6, locationId: second })).toEqual([]);
  });

  it('at the table: the GM presses an NPC\'s Cutlass on the STUNNED one of its two tokens', async () => {
    const ID = 'sys_stoppednpcstunned';
    const db = await makeTestDb();
    const def = JSON.stringify(STOPPING);
    await run(db, 'CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT, players_history TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)').catch(() => {});
    await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Stopnpc', def, def]);
    await new Promise((resolve) => runtime.load(db, resolve));
    await run(db, "INSERT INTO global_settings (key, value) VALUES ('game_system', ?)", [ID]);
    const sheet = (await run(db, "INSERT INTO character_sheets (username, system, data, is_npc, npc_label) VALUES ('gm', ?, ?, 1, 'Orc')", [ID, JSON.stringify({ name: 'Orc', ...fighting() })])).lastID;
    const tokens = [];
    for (const list of [[], [{ id: 'stunned' }]]) {
      const id = (await run(db, "INSERT INTO locations (name, x, y, z, shape, owner, controllers, conditions) VALUES ('Orc', 0, 0, 0, 'friendly_rhombus', 'gm', ?, ?)", [JSON.stringify({ all: true, users: [] }), JSON.stringify(list)])).lastID;
      await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, ?)', [id, sheet]);
      tokens.push(id);
    }
    let connect;
    socketsFactory({ on: (e, cb) => { if (e === 'connection') connect = cb; }, emit: () => {}, to: () => ({ emit: () => {} }) }, db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
    const on = {};
    connect({ id: 'kes', on: (e, fn) => { on[e] = fn; }, emit: () => {}, broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
    on.identify({ userName: 'kes' });
    await drain(db);
    const log = async () => (await all(db, 'SELECT historyString FROM dice_rolls ORDER BY id').catch(() => [])).map((r) => r.historyString);
    on.choicesAction({ kind: 'turnUse', key: 'line:0', of: 'action', count: 1, npc_id: sheet, location_id: tokens[1] });
    await until(async () => (await log()).length === 1, { label: 'said in the log' });
    expect(await log()).toEqual(['Orc used Cutlass · while STUNNED']);
  });
});

describe('at the table', () => {
  const ID = 'sys_turnwiseturnwise1';
  let db;
  let emitted;
  let handlers;
  const turn = async (username = 'kes') => JSON.parse((await get(db, 'SELECT data FROM character_sheets WHERE username = ?', [username])).data)[TURN_KEY];
  const npcTurn = async (sheetId) => JSON.parse((await get(db, 'SELECT data FROM character_sheets WHERE id = ?', [sheetId])).data)[TURN_KEY];

  beforeEach(async () => {
    db = await makeTestDb();
    await run(db, `CREATE TABLE IF NOT EXISTS initiative_combat (id INTEGER PRIMARY KEY AUTOINCREMENT, turn_counter INTEGER DEFAULT 1,
      pass_counter INTEGER DEFAULT 1, system TEXT DEFAULT 'generic', mode TEXT DEFAULT 'individual', created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`);
    await run(db, `CREATE TABLE IF NOT EXISTS initiative_scene (scene_key TEXT PRIMARY KEY, combat_id INTEGER NOT NULL, combatants TEXT NOT NULL DEFAULT '[]',
      sides TEXT NOT NULL DEFAULT '[]', turn_index INTEGER DEFAULT 0, turn_counter INTEGER DEFAULT 1, pass_counter INTEGER DEFAULT 1, begun INTEGER DEFAULT 0, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP)`);
    const def = JSON.stringify(GAME);
    await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Turnwise', def, def]);
    await new Promise((resolve) => runtime.load(db, resolve));
    await run(db, "INSERT INTO global_settings (key, value) VALUES ('game_system', ?)", [ID]);
    for (const u of ['kes', 'vex']) await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (?, ?, ?, 0)', [u, ID, JSON.stringify({ name: u })]);
    emitted = [];
    let connect;
    registerInitiativeHandlers({ on: (e, cb) => { if (e === 'connection') connect = cb; }, emit: (event, data) => emitted.push({ event, data }), to: () => ({ emit: () => {} }) }, db, { emitUpdate: () => {} });
    handlers = {};
    connect({ id: 'gm', on: (e, fn) => { handlers[e] = fn; }, emit: () => {}, use: () => {}, join: () => {} });
  });

  const scene = async (combatants, begun = 0) => {
    const combat = (await run(db, 'INSERT INTO initiative_combat (system) VALUES (?)', [ID])).lastID;
    await run(db, 'INSERT INTO initiative_scene (scene_key, combat_id, combatants, turn_index, begun) VALUES (?, ?, ?, 0, ?)', ['main', combat, JSON.stringify(combatants), begun]);
    return combat;
  };
  const spend = (username, spent) => run(db, 'UPDATE character_sheets SET data = ? WHERE username = ?', [JSON.stringify({ name: username, [TURN_KEY]: { fight: true, spent } }), username]);

  it('joining puts them in the fight, nothing given back', async () => {
    await scene([{ id: 'player:vex' }], 1);
    // Used, but out of a fight.
    await run(db, 'UPDATE character_sheets SET data = ? WHERE username = ?', [JSON.stringify({ name: 'kes', [TURN_KEY]: { fight: false, spent: { action: 1 } } }), 'kes']);
    handlers['initiative:roll']({ sceneKey: 'main', combatant: { id: 'player:kes', name: 'KES', score: 12 } });
    await until(async () => (await turn('kes'))?.fight === true, { label: 'KES in the fight' });
    expect(await turn('kes')).toEqual({ fight: true, spent: { action: 1 } });
  });

  it('BEGIN puts everyone in the fight, and tells their sheets', async () => {
    await scene([{ id: 'player:kes' }, { id: 'player:vex' }]);
    handlers['initiative:begin']({ sceneKey: 'main' });
    await until(async () => (await turn('kes'))?.fight === true && (await turn('vex'))?.fight === true, { label: 'both in the fight' });
    await until(() => ['kes', 'vex'].every((u) => emitted.some((e) => e.event === 'sheetUpdated' && e.data.username === u)), { label: 'both told' });
  });

  it('NEXT: the next one\'s turn gives back theirs alone; the round coming round gives back REACTION', async () => {
    await scene([{ id: 'player:kes' }, { id: 'player:vex' }], 1);
    await spend('kes', { action: 1, reaction: 1 });
    await spend('vex', { action: 1, reaction: 1 });
    handlers['initiative:next']({ sceneKey: 'main' });
    await until(async () => (await turn('vex'))?.spent.action === undefined, { label: 'VEX\'s turn' });
    expect([await turn('kes'), await turn('vex')]).toEqual([{ fight: true, spent: { action: 1, reaction: 1 } }, { fight: true, spent: { reaction: 1 } }]);
    handlers['initiative:next']({ sceneKey: 'main' });
    await until(async () => (await turn('kes'))?.spent.action === undefined, { label: 'round two, KES\'s turn' });
    expect([await turn('kes'), await turn('vex')]).toEqual([{ fight: true, spent: {} }, { fight: true, spent: {} }]);
  });

  it('an NPC\'s sheet, by its token', async () => {
    const npc = (await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc, npc_label) VALUES (?, ?, ?, 1, ?)', ['gm', ID, '{}', 'Guard'])).lastID;
    const tok = (await run(db, "INSERT INTO locations (name, x, y, z, shape) VALUES ('GUARD', 0, 0, 0, 'enemy_rhombus')")).lastID;
    await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, ?)', [tok, npc]);
    await scene([{ id: `npc:${tok}` }]);
    handlers['initiative:begin']({ sceneKey: 'main' });
    await until(async () => (await npcTurn(npc))?.fight === true, { label: 'the NPC in the fight' });
    await until(() => emitted.some((e) => e.event === 'sheetUpdated' && e.data.npc_id === npc), { label: 'its sheet told' });
  });

  it('the fight over: END, END COMBAT or taken out of it, THIS TURN gone', async () => {
    const combat = await scene([{ id: 'player:kes' }, { id: 'player:vex' }], 1);
    await spend('kes', { action: 1 });
    await spend('vex', { action: 1 });
    handlers['initiative:remove']({ sceneKey: 'main', combatantId: 'player:vex' });
    await until(async () => (await turn('vex')) === undefined, { label: 'VEX out' });
    expect(await turn('kes')).toEqual({ fight: true, spent: { action: 1 } });
    handlers['initiative:end']({ sceneKey: 'main' });
    await until(async () => (await turn('kes')) === undefined, { label: 'KES out' });
    // END COMBAT, every scene of it.
    await spend('kes', { action: 1 });
    await run(db, 'INSERT INTO initiative_scene (scene_key, combat_id, combatants, begun) VALUES (?, ?, ?, 1)', ['side', combat, JSON.stringify([{ id: 'player:kes' }])]);
    handlers['initiative:end_combat']({ combatId: combat });
    await until(async () => (await turn('kes')) === undefined, { label: 'KES out again' });
  });
});
