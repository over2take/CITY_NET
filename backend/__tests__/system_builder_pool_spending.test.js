import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'module';
import jwt from 'jsonwebtoken';
import { makeTestDb, run, get } from './helpers/testDb.js';
import { drain, until } from './helpers/until.js';

/**
 * Casting pools spent and put back (9d1b; approved mockup docs/mockups/magic-pools.html, answers 4 and 5): a slot or points
 * spent on the sheet, or put back by hand (Arcane Recovery), by the player or the GM; a rest refills each pool its own way,
 * ALL, HALF (at least 1) or BY an amount, at each spell level; the GM's REFILL puts every player's character's pools back.
 */

process.env.JWT_SECRET = 'test-secret';
const require_ = createRequire(import.meta.url);
const { pickAction } = require_('../systemBuilder/picking');
const { restOn, restLine } = require_('../systemBuilder/resting');
const { creationAction } = require_('../systemBuilder/creation');
const { PICKS_KEY } = require_('../systemBuilder/choices');
const { POOLS_KEY, spentWith, refilledAt } = require_('../systemBuilder/castingPools');
const runtime = require_('../systemBuilder/runtime');
const socketsFactory = (await import('../sockets/index.js')).default;

const SLOTS = { name: 'SPELL SLOTS', shape: 'level', levels: { 1: '4', 2: '3', 3: '2' }, refill: { rests: ['long_rest'] } };
const PACT = { name: 'PACT MAGIC', shape: 'one', count: '2', at: '3', refill: { rests: ['short_rest', 'long_rest'], how: 'half' } };
const MANA = { name: 'MANA', shape: 'points', count: '10', refill: { rests: ['long_rest'], how: 'by', by: '@int + 1d4' } };
const WILD = { name: 'WILD', shape: 'points', count: '3' };
const CLASSES = { id: 'classes', one: 'Class', many: 'Classes', levelled: true, again: true, options: [
  { id: 'wizard', label: 'Wizard', features: [{ id: 'spellcasting', label: 'Spellcasting', at: 1, pool: SLOTS }] },
  { id: 'warlock', label: 'Warlock', features: [{ id: 'pact_magic', label: 'Pact Magic', at: 1, pool: PACT }] },
  { id: 'adept', label: 'Adept', features: [{ id: 'mana', label: 'Mana', at: 1, pool: MANA }, { id: 'wild', label: 'Wild', at: 1, pool: WILD }] },
] };
const EMBER = { format: 1, name: 'Emberfall', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'int', label: 'Intellect' }] }],
  rests: { long_rest: { counts_as: ['short_rest'], refills: [] } }, choices: [CLASSES] };
const ALL = [{ option: 'wizard', level: 1 }, { option: 'warlock', level: 1 }, { option: 'adept', level: 1 }];
const sheet = (spent, picks = ALL) => ({ int: 3, [PICKS_KEY]: { classes: picks }, ...(spent ? { [POOLS_KEY]: spent } : {}) });

describe('spent at the table', () => {
  const act = (data, action) => pickAction(EMBER, data, { kind: 'pool', ...action });

  it('a slot at a spell level, kept by level; put back by hand to none, the level left out', () => {
    const one = act(sheet(), { feature: 'spellcasting', level: 2, spent: 1 });
    expect(one.ok).toBe(true);
    expect(one.data[POOLS_KEY]).toEqual({ spellcasting: { 2: 1 } });
    const more = act(one.data, { feature: 'spellcasting', level: 1, spent: 4 });
    expect(more.data[POOLS_KEY]).toEqual({ spellcasting: { 1: 4, 2: 1 } });
    // Arcane Recovery: a slot put back by hand.
    const back = act(more.data, { feature: 'spellcasting', level: 2, spent: 0 });
    expect(back.data[POOLS_KEY]).toEqual({ spellcasting: { 1: 4 } });
    const none = act(back.data, { feature: 'spellcasting', level: '1', spent: '0' });
    expect(none.data).not.toHaveProperty(POOLS_KEY);
  });

  it('ONE LEVEL and POINTS: a count, beside the other pools', () => {
    const pact = act(sheet({ spellcasting: { 1: 2 } }), { feature: 'pact_magic', spent: 2 });
    expect(pact.data[POOLS_KEY]).toEqual({ spellcasting: { 1: 2 }, pact_magic: 2 });
    expect(act(pact.data, { feature: 'pact_magic', spent: 0 }).data[POOLS_KEY]).toEqual({ spellcasting: { 1: 2 } });
    expect(act(sheet(), { feature: 'mana', spent: 10 }).data[POOLS_KEY]).toEqual({ mana: 10 });
  });

  it('refused: a pool the character hasn\'t, a level it has no slots at, past all or below none, not a whole number', () => {
    expect(act(sheet(), { feature: 'nope', spent: 1 })).toEqual({ ok: false, error: 'This character has no such casting pool' });
    expect(act(sheet(null, [{ option: 'warlock', level: 1 }]), { feature: 'spellcasting', level: 1, spent: 1 }).error).toBe('This character has no such casting pool');
    expect(act(sheet(), { feature: 'spellcasting', level: 4, spent: 1 })).toEqual({ ok: false, error: 'SPELL SLOTS has no slots at that level' });
    expect(act(sheet(), { feature: 'spellcasting', spent: 1 }).error).toBe('SPELL SLOTS has no slots at that level');
    expect(act(sheet(), { feature: 'spellcasting', level: 3, spent: 3 })).toEqual({ ok: false, error: 'Between none and all 2 of them' });
    expect(act(sheet(), { feature: 'spellcasting', level: 3, spent: -1 }).error).toBe('Between none and all 2 of them');
    expect(act(sheet(), { feature: 'spellcasting', level: 3, spent: 1.5 }).error).toBe('Between none and all 2 of them');
    expect(act(sheet(), { feature: 'pact_magic', spent: 3 })).toEqual({ ok: false, error: 'Between none and all 2 of them' });
    expect(act(sheet(), { feature: 'mana', spent: -1 }).error).toBe('Between none and all 10 of them');
    expect(act(sheet(), { feature: 'mana', spent: 'x' }).error).toBe('Between none and all 10 of them');
  });

  it('a sheet\'s stored counts kept as they were for the pools not touched', () => {
    const pools = [{ feature: 'mana', shape: 'points', max: 10, spent: 0 }];
    expect(spentWith(pools, { gone: 3 }, { feature: 'mana', spent: 2 })).toEqual({ ok: true, stored: { gone: 3, mana: 2 } });
  });

  it('START OVER takes the spent counts off with the picks', () => {
    const made = { ...sheet({ mana: 4 }), _creating: { done: true, given: {} } };
    expect(creationAction({ ...EMBER, creation: { on: true } }, made, { kind: 'startOver' }, { gm: true }).data).not.toHaveProperty(POOLS_KEY);
  });
});

describe('refilled at a rest, each pool its own way', () => {
  const rest = (restId, spent, rng = () => 0) => restOn({ definition: EMBER, restId, sheet: sheet(spent), rng });
  const SPENT = { spellcasting: { 1: 3, 2: 3, 3: 1 }, pact_magic: 2, mana: 9, wild: 2 };

  it('a long rest: SLOTS all back at every level, PACT half (at least 1), MANA by its amount; WILD, no rest ticked, stays spent', () => {
    const done = rest('long_rest', SPENT);
    // @int 3 + 1d4 rolled 1.
    expect(done.sheetPatch[POOLS_KEY]).toEqual({ pact_magic: 1, mana: 5, wild: 2 });
    expect(done.changes.filter((c) => c.what.startsWith('pool:'))).toEqual([
      { what: 'pool:spellcasting:1', label: 'SPELL SLOTS level 1', from: 1, to: 4 },
      { what: 'pool:spellcasting:2', label: 'SPELL SLOTS level 2', from: 0, to: 3 },
      { what: 'pool:spellcasting:3', label: 'SPELL SLOTS level 3', from: 1, to: 2 },
      { what: 'pool:pact_magic', label: 'PACT MAGIC', from: 0, to: 1 },
      { what: 'pool:mana', label: 'MANA', from: 1, to: 5 },
    ]);
    expect(done.rolls.map((r) => [r.amount, r.value])).toEqual([['@int + 1d4', 4]]);
    expect(restLine(EMBER, 'Long rest', 'Vex', done)).toContain('SPELL SLOTS level 1 1 → 4');
  });

  it('a short rest: only what it refills, PACT; a long rest counts as one, so PACT too', () => {
    const short = rest('short_rest', SPENT);
    expect(short.sheetPatch[POOLS_KEY]).toEqual({ spellcasting: { 1: 3, 2: 3, 3: 1 }, pact_magic: 1, mana: 9, wild: 2 });
    expect(short.changes.map((c) => c.what)).toEqual(['pool:pact_magic']);
  });

  it('never past what was spent: HALF of one spent gives one back, BY more than spent gives it all', () => {
    const done = rest('long_rest', { pact_magic: 1, mana: 2 }, () => 0.99);
    expect(done.sheetPatch[POOLS_KEY]).toEqual({});
    expect(done.changes).toEqual([{ what: 'pool:pact_magic', label: 'PACT MAGIC', from: 1, to: 2 }, { what: 'pool:mana', label: 'MANA', from: 8, to: 10 }]);
  });

  it('nothing spent, nothing said and nothing written; a rest that refills none of the spent, the same', () => {
    const none = rest('long_rest', null);
    expect(none.sheetPatch).not.toHaveProperty(POOLS_KEY);
    // MANA's amount not even rolled.
    expect(none.rolls).toEqual([]);
    const endScene = rest('end_of_scene', SPENT);
    expect(endScene.sheetPatch).not.toHaveProperty(POOLS_KEY);
    expect(endScene.changes).toEqual([]);
  });

  it('HALF of the most, rounded down, and at least 1: 1 back of 3, 1 back of 1', () => {
    const half = (count, spent) => refilledAt([{ feature: 'p', name: 'P', shape: 'one', max: count, spent, refill: { rests: ['long_rest'], how: 'half' } }], {}, new Set(['long_rest']), () => 0);
    expect(half(3, 3).stored).toEqual({ p: 2 });
    expect(half(1, 1).stored).toEqual({});
  });

  it('BY SPELL LEVEL waiting on dice: only the levels with some spent wait', () => {
    const pool = { feature: 's', name: 'S', shape: 'level', levels: [{ level: 1, max: 4, spent: 2 }, { level: 2, max: 3, spent: 0 }], refill: { rests: ['long_rest'], how: 'by', by: '1d4' } };
    const done = refilledAt([pool], { s: { 1: 2 } }, new Set(['long_rest']), () => null);
    expect(done).toEqual({ stored: { s: { 1: 2 } }, changes: [{ what: 'pool:s:1', label: 'S level 1', from: 2, to: null, pending: ['1d4'] }] });
  });

  it('a preview: BY waits on its dice, the rest worked out', () => {
    const preview = restOn({ definition: EMBER, restId: 'long_rest', sheet: sheet({ mana: 9, pact_magic: 2 }) });
    expect(preview.changes).toEqual([
      { what: 'pool:pact_magic', label: 'PACT MAGIC', from: 0, to: 1 },
      { what: 'pool:mana', label: 'MANA', from: 1, to: null, pending: ['@int + 1d4'] },
    ]);
    expect(preview.sheetPatch[POOLS_KEY]).toEqual({ pact_magic: 1, mana: 9 });
  });

  it('BY an amount without dice is worked out in a preview too, and one below 0 gives nothing back', () => {
    const fixed = { ...EMBER, choices: [{ ...CLASSES, options: [{ id: 'adept', label: 'Adept', features: [
      { id: 'mana', label: 'Mana', at: 1, pool: { ...MANA, refill: { rests: ['long_rest'], how: 'by', by: '@int' } } },
      { id: 'wild', label: 'Wild', at: 1, pool: { ...WILD, refill: { rests: ['long_rest'], how: 'by', by: '0 - 2' } } },
    ] }] }] };
    const preview = restOn({ definition: fixed, restId: 'long_rest', sheet: sheet({ mana: 9, wild: 2 }, [{ option: 'adept', level: 1 }]) });
    expect(preview.changes).toEqual([{ what: 'pool:mana', label: 'MANA', from: 1, to: 4 }]);
    expect(preview.sheetPatch[POOLS_KEY]).toEqual({ mana: 6, wild: 2 });
  });
});

describe('REFILL POOLS, the GM\'s', () => {
  const ID = 'sys_poolpoolpoolpool1';
  const GM = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');
  let db;
  let handlers;
  let emitted;
  const setUp = async (as, system = true) => {
    db = await makeTestDb();
    if (system) {
      const def = JSON.stringify(EMBER);
      await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Emberfall', def, def]);
      await new Promise((resolve) => runtime.load(db, resolve));
      await run(db, 'INSERT INTO global_settings (key, value) VALUES (\'game_system\', ?)', [ID]);
    }
    for (const [who, data, npc] of [['kes', sheet({ mana: 4 }), 0], ['ash', sheet({ spellcasting: { 1: 1 } }), 0], ['bo', sheet({}), 0], ['npc', sheet({ mana: 2 }), 1]]) {
      await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (?, ?, ?, ?)', [who, ID, JSON.stringify(data), npc]);
    }
    emitted = [];
    let connection;
    socketsFactory({ on: (e, cb) => { if (e === 'connection') connection = cb; }, emit: (event, data) => emitted.push({ event, data }), to: () => ({ emit: () => {} }) },
      db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
    handlers = {};
    connection({ id: `pools-${as}`, on: (e, fn) => { handlers[e] = fn; }, emit: (event, data) => emitted.push({ event, data }), broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
    handlers.identify(as === 'gm' ? { userName: 'gm', isAdmin: true, token: GM } : as);
    await drain(db);
  };
  const pools = async (who) => JSON.parse((await get(db, 'SELECT data FROM character_sheets WHERE username = ?', [who])).data)[POOLS_KEY];

  it('every player\'s character full again, NPCs left; said how many; a player may not', async () => {
    await setUp('kes');
    expect(await new Promise((ok) => handlers.refillPools(ok))).toEqual({ ok: false, error: 'The GM\'s to do' });
    await setUp('gm');
    expect(await new Promise((ok) => handlers.refillPools({}, ok))).toEqual({ ok: true, refilled: 2 });
    expect(await pools('kes')).toBeUndefined();
    expect(await pools('ash')).toBeUndefined();
    // What the sheet draws, worked out again (9d3e).
    const { _worked } = JSON.parse((await get(db, "SELECT data FROM character_sheets WHERE username = 'kes'")).data);
    expect(_worked.pools.map((p) => p.spent ?? p.levels.map((l) => l.spent)).flat().every((n) => n === 0)).toBe(true);
    expect(await pools('npc')).toEqual({ mana: 2 });
    expect(emitted.filter((e) => e.event === 'sheetUpdated').map((e) => e.data.username).sort()).toEqual(['ash', 'kes']);
    expect(await new Promise((ok) => handlers.refillPools(ok))).toEqual({ ok: true, refilled: 0 });
  });

  it('a player spends from their own character\'s pool over the socket; past all is refused to them', async () => {
    await setUp('kes');
    handlers.choicesAction({ kind: 'pool', feature: 'mana', spent: 6 });
    await until(async () => (await pools('kes'))?.mana === 6, { label: 'six spent' });
    handlers.choicesAction({ kind: 'pool', feature: 'mana', spent: 11 });
    await until(() => emitted.some((e) => e.event === 'choicesRefused'), { label: 'refused' });
    expect(emitted.find((e) => e.event === 'choicesRefused').data).toEqual({ error: 'Between none and all 10 of them' });
    expect(await pools('kes')).toEqual({ mana: 6 });
  });

  it('no built system running: said so', async () => {
    await setUp('gm', false);
    expect(await new Promise((ok) => handlers.refillPools(ok))).toEqual({ ok: false, error: 'No built system is running' });
  });
});
