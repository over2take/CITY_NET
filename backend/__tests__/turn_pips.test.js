/**
 * THIS TURN in INITIATIVE.EXE (2026-12-17; approved mockup actions-tab, Q10 and Q11 A): each combatant's pips in a scene, from their sheet,
 * in the game's kinds. The GM sees everyone's; a player sees the characters', never an NPC's. None out of a fight, or in a game without kinds.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { createRequire } from 'module';
import { makeTestDb, run } from './helpers/testDb.js';

const require_ = createRequire(import.meta.url);
const { turnPipsFor, registerTurnPipHandlers } = require_('../sockets/turnPips');
const { pipsOf, TURN_KEY } = require_('../systemBuilder/thisTurn');
const runtime = require_('../systemBuilder/runtime');
const { checkDefinition } = require_('../systemBuilder/definition');
const { othersSeen } = require_('../systemBuilder/actionKinds');

const GAME = {
  format: 1, name: 'Pipline', core: { health: { model: 'pool' } },
  action_kinds: { list: [{ id: 'action', label: 'ACTION', color: '#ffcc00' }, { id: 'bonus', label: 'BONUS ACTION', count: '2' }, { id: 'legend', label: 'LEGENDARY', count: '0' }] },
};
const ID = 'sys_piplinepipline123';

describe('a sheet\'s pips', () => {
  it('each kind they have any of, how many used, never more than they have; none out of a fight', () => {
    expect(pipsOf(GAME, { [TURN_KEY]: { fight: true, spent: { bonus: 1, action: 5 } } })).toEqual([{ kind: 'action', max: 1, spent: 1 }, { kind: 'bonus', max: 2, spent: 1 }]);
    expect(pipsOf(GAME, { [TURN_KEY]: { fight: false, spent: { bonus: 1 } } })).toBeNull();
    expect(pipsOf(GAME, {})).toBeNull();
  });
});

describe('who sees whose', () => {
  let db;
  let npcToken;
  beforeEach(async () => {
    db = await makeTestDb();
    await run(db, `CREATE TABLE IF NOT EXISTS initiative_scene (scene_key TEXT PRIMARY KEY, combat_id INTEGER NOT NULL, combatants TEXT NOT NULL DEFAULT '[]',
      sides TEXT NOT NULL DEFAULT '[]', turn_index INTEGER DEFAULT 0, turn_counter INTEGER DEFAULT 1, pass_counter INTEGER DEFAULT 1, begun INTEGER DEFAULT 0, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP)`);
    const def = JSON.stringify(GAME);
    await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Pipline', def, def]);
    await new Promise((resolve) => runtime.load(db, resolve));
    const fighting = (spent) => JSON.stringify({ [TURN_KEY]: { fight: true, spent } });
    await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (?, ?, ?, 0)', ['kes', ID, fighting({ action: 1 })]);
    await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (?, ?, ?, 0)', ['vex', ID, '{}']);
    const npc = (await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc, npc_label) VALUES (?, ?, ?, 1, ?)', ['gm', ID, fighting({}), 'Guard'])).lastID;
    npcToken = (await run(db, "INSERT INTO locations (name, x, y, z, shape) VALUES ('GUARD', 0, 0, 0, 'enemy_rhombus')")).lastID;
    await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, ?)', [npcToken, npc]);
    await run(db, 'INSERT INTO initiative_scene (scene_key, combat_id, combatants) VALUES (?, 1, ?)', ['main', JSON.stringify([{ id: 'player:kes' }, { id: 'player:vex' }, { id: `npc:${npcToken}` }, { id: 'player:ghost' }])]);
  });

  it('the GM everyone\'s in the fight, the game\'s kinds with them; someone out of it, or without a sheet, none', async () => {
    const seen = await turnPipsFor(db, { system: ID, sceneKey: 'main', gm: true });
    expect(seen.kinds.map((k) => [k.id, k.color])).toEqual([['action', '#ffcc00'], ['bonus', expect.stringMatching(/^#/)], ['legend', expect.stringMatching(/^#/)]]);
    expect(seen.rows).toEqual({
      'player:kes': [{ kind: 'action', max: 1, spent: 1 }, { kind: 'bonus', max: 2, spent: 0 }],
      [`npc:${npcToken}`]: [{ kind: 'action', max: 1, spent: 0 }, { kind: 'bonus', max: 2, spent: 0 }],
    });
  });

  it('a player their own character\'s alone; never another\'s, nor an NPC\'s', async () => {
    const seen = (username) => turnPipsFor(db, { system: ID, sceneKey: 'main', gm: false, username }).then((p) => Object.keys(p.rows));
    expect([await seen('kes'), await seen('KES'), await seen('mo'), await seen('')]).toEqual([['player:kes'], ['player:kes'], [], []]);
  });

  it('PLAYERS SEE EACH OTHER\'S on (2026-12-17): every character\'s, still never an NPC\'s', async () => {
    const def = JSON.stringify({ ...GAME, action_kinds: { ...GAME.action_kinds, others: true } });
    await run(db, 'UPDATE custom_systems SET draft = ?, published = ? WHERE id = ?', [def, def, ID]);
    await new Promise((resolve) => runtime.load(db, resolve));
    expect(Object.keys((await turnPipsFor(db, { system: ID, sceneKey: 'main', gm: false, username: 'mo' })).rows)).toEqual(['player:kes']);
    // Checked: on or off, nothing else.
    expect(checkDefinition({ ...GAME, action_kinds: { ...GAME.action_kinds, others: 'yes' } }).problems).toEqual([{ where: 'action_kinds, others', message: 'On or off' }]);
    expect(checkDefinition({ ...GAME, action_kinds: { ...GAME.action_kinds, others: true } }).problems).toEqual([]);
    // Only true is on: anything else written by hand is off.
    expect([othersSeen({ action_kinds: { others: true } }), othersSeen({ action_kinds: { others: 'yes' } }), othersSeen({})]).toEqual([true, false, false]);
  });

  it('a kind a condition on them stops, crossed (2026-12-17): STUNNED, every one', async () => {
    await run(db, "UPDATE locations SET conditions = ? WHERE id = ?", [JSON.stringify([{ id: 'stunned' }]), npcToken]);
    expect((await turnPipsFor(db, { system: ID, sceneKey: 'main', gm: true })).rows[`npc:${npcToken}`]).toEqual([{ kind: 'action', max: 1, spent: 0, stopped: true }, { kind: 'bonus', max: 2, spent: 0, stopped: true }]);
  });

  it('nothing for a scene that isn\'t, a game without kinds, or no game', async () => {
    expect((await turnPipsFor(db, { system: ID, sceneKey: 'nowhere', gm: true })).rows).toEqual({});
    expect(await turnPipsFor(db, { system: 'generic', sceneKey: 'main', gm: true })).toEqual({ sceneKey: 'main', kinds: [], rows: {} });
  });

  it('over the socket: asked by someone signed in, answered to them alone, as the GM or a player', async () => {
    const answers = [];
    const handlers = {};
    const socket = { id: 's1', on: (e, fn) => { handlers[e] = fn; }, emit: (e, data) => answers.push({ e, data }) };
    let gm = false;
    const signedIn = new Map([['s1', { userName: 'kes' }]]);
    registerTurnPipHandlers(socket, { db, userSockets: signedIn, isAdminSocket: () => gm, getGameSystem: (cb) => cb(null, ID) });
    handlers.requestTurnPips({ sceneKey: 'main' });
    await expect.poll(() => answers.length).toBe(1);
    gm = true;
    handlers.requestTurnPips({ sceneKey: 'main' });
    await expect.poll(() => answers.length).toBe(2);
    expect(answers.map((a) => [a.e, Object.keys(a.data.rows).length])).toEqual([['turnPips', 1], ['turnPips', 2]]);
    // Not signed in: nothing.
    signedIn.clear();
    handlers.requestTurnPips({ sceneKey: 'main' });
    await new Promise((r) => setTimeout(r, 50));
    expect(answers).toHaveLength(2);
  });
});
