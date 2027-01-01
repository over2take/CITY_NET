/**
 * A feature's own roll (approved mockup docs/mockups/hits-and-defense.html, part 3, 2026-12-28): a button on the sheet that rolls what the
 * feature GIVES, paying what using it costs or nothing, and putting on what it puts on.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { createRequire } from 'module';
import jwt from 'jsonwebtoken';
import { makeTestDb, run, get, all } from './helpers/testDb.js';
import { drain, until } from './helpers/until.js';

process.env.JWT_SECRET = 'test-secret';
const require_ = createRequire(import.meta.url);
const runtime = require_('../systemBuilder/runtime');
const { checkDefinition } = require_('../systemBuilder/definition');
const { givenRoll, saidWith, slotForRoll } = require_('../systemBuilder/givenRoll');
const { choicesShown, workedOf } = require_('../systemBuilder/choices');
const { marksOf } = require_('../systemBuilder/improveByUse');
const { previewFormulas } = require_('../systemBuilder/formulaPreview');
const { trySheet } = require_('../systemBuilder/trySheet');
const { readChoicesFile } = require_('../systemBuilder/choicesImport');
const socketsFactory = (await import('../sockets/index.js')).default;

const ID = 'sys_91fe91fe91fe91fe';
const GM = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');
const FEATURES = () => [
  { id: 'trick', label: 'Trick Shot', uses: { count: '3', refill: 'short_rest' }, rolls: ['trick_die', 'notice'] },
  { id: 'keen', label: 'Keen Senses', rolls: ['notice', 'check'] },
  { id: 'spare', label: 'Spare Dice', uses: { count: '1' }, rolls: ['trick_die'], roll_free: true, puts_on: { condition: 'raging' } },
  { id: 'fury', label: 'Fury', uses: { count: '2' }, rolls: ['trick_die'], puts_on: { condition: 'raging' } },
  { id: 'cheer', label: 'Cheer', rolls: ['trick_die'], puts_on: { condition: 'blessed', who: 'picked' } },
  { id: 'slots', label: 'Slots', pool: { name: 'Slots', shape: 'level', levels: { 2: '1', 3: '1' } } },
  { id: 'smite', label: 'Smite', spends: { slot: 2 }, rolls: ['smite_dice'] },
  { id: 'late', label: 'Late', at: 9, rolls: ['notice'] },
];
const GAME = (change = () => {}) => {
  const d = {
    format: 1, name: 'Trickfall', core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'eyes', label: 'Eyes' }, { id: 'might', label: 'Might' }, { id: 'grit', label: 'Grit' }] }],
    conditions: { raging: { name: 'Raging', ends: 'removed' }, blessed: { name: 'Blessed', ends: 'removed' } },
    parts: { luck: { on: true } }, luck: { most: '3', on: ['notice'] },
    rolls: [
      { id: 'trick_die', label: 'Trick die', dice: [{ count: '1', sides: 8 }] },
      { id: 'notice', label: 'Notice', by: ['eyes'], dice: [{ count: '1', sides: 20 }], add: '@this', changes: [{ id: 'push', label: 'Push', add: '2', cost: { from: 'grit', amount: 1 } }] },
      { id: 'check', label: 'Check', by: ['abilities'], dice: [{ count: '1', sides: 20 }], add: '@this' },
      { id: 'smite_dice', label: 'Smite dice', dice: [{ count: '@slot + 1', sides: 8 }] },
    ],
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'ranger', label: 'Ranger', features: FEATURES() }] }],
  };
  change(d.choices[0].options[0].features, d);
  return d;
};
const WREN = { name: 'Wren', eyes: 4, might: 2, grit: 1, _choices: { classes: [{ option: 'ranger', level: 5 }] } };
const of = (features, id) => features.find((f) => f.id === id);
const roll = (asked, more = {}, data = WREN, game = GAME()) => givenRoll(game, data, typeof asked === 'string' ? { feature: asked } : asked, { rng: () => 0, who: 'Wren', ...more });

describe('checked', () => {
  it('SPENDS NOTHING is true on a feature that gives rolls, or nothing', () => {
    expect(checkDefinition(GAME()).problems).toEqual([]);
    const bad = (id, value) => checkDefinition(GAME((fs) => { of(fs, id).roll_free = value; })).problems.map((p) => p.message);
    for (const v of [false, 'yes', 1]) expect(bad('trick', v)).toEqual(['true, on a feature that gives rolls, or nothing']);
    expect(bad('slots', true)).toEqual(['true, on a feature that gives rolls, or nothing']);
  });
  it('a roll\'s box reads @slot only where a feature that spends one gives it, as the least it takes', () => {
    const read = (id, game = GAME()) => previewFormulas(game, [{ text: '@slot + 1', kind: 'add', roll: id }])[0];
    expect(read('smite_dice')).toMatchObject({ ok: true, value: 3, reads: [{ id: 'slot', label: 'the slot\'s level', value: 2 }] });
    expect(read('trick_die')).toMatchObject({ ok: false, name: 'slot' });
    expect(slotForRoll(GAME(), 'trick_die')).toBe(null);
    expect(read('smite_dice', GAME((fs) => { of(fs, 'smite').roll_free = true; }))).toMatchObject({ ok: false });
    expect(slotForRoll(GAME((fs, d) => { d.items = { list: [{ id: 'rod', label: 'Rod', features: [{ id: 'zap', label: 'Zap', spends: { slot: 1 }, rolls: ['smite_dice'] }] }] }; }), 'smite_dice')).toBe(1);
  });
});

describe('one press', () => {
  it('rolls and spends a use, saying what is left; with none left, nothing is rolled', () => {
    const one = roll('trick', { rollId: 'trick_die' });
    expect(one).toMatchObject({ ok: true, paid: '2 LEFT', data: { _uses: { trick: 1 } }, made: { total: 1 } });
    expect(one).not.toHaveProperty('putsOn');
    expect(saidWith(one.made, [one.paid, null]).historyText).toBe('Wren rolled Trick die [1] · 2 LEFT');
    expect(roll('trick', { rollId: 'trick_die' }, { ...WREN, _uses: { trick: 3 } })).toEqual({ ok: false, error: 'No Trick Shot left: rest, or ask your GM' });
  });
  it('SPENDS NOTHING: rolled with none left, nothing paid and nothing put on', () => {
    const data = { ...WREN, _uses: { spare: 1 } };
    const free = roll('spare', { rollId: 'trick_die' }, data);
    expect(free).toMatchObject({ ok: true, paid: null });
    expect(free.data).toBe(data);
    expect(free).not.toHaveProperty('putsOn');
    expect(saidWith(free.made, [free.paid])).toBe(free.made);
  });
  it('a feature that costs nothing just rolls, for the one stat its roll is by', () => {
    const notice = roll('keen', { rollId: 'notice' });
    expect(notice).toMatchObject({ paid: null, made: { total: 5, historyText: 'Wren rolled Notice (Eyes) [1 + 4 = 5]' } });
    expect(notice.data).toBe(WREN);
  });
  it('a roll by several asks which, and takes only one of them', () => {
    for (const fieldId of [undefined, '', 'nope']) expect(roll('keen', { rollId: 'check', fieldId })).toEqual({ ok: false, error: 'Pick what Check is rolled for' });
    expect(roll('keen', { rollId: 'check', fieldId: 'might' }).made.total).toBe(3);
    // By one alone, whatever is asked.
    expect(roll('keen', { rollId: 'notice', fieldId: 'might' }).made.total).toBe(5);
  });
  it('only a roll the feature gives, of a feature they have', () => {
    for (const [id, rollId] of [['keen', 'trick_die'], ['late', 'notice'], ['nope', 'notice'], ['slots', 'notice'], ['trick', undefined]]) {
      expect(roll(id, { rollId })).toEqual({ ok: false, error: 'This character has no such roll to make' });
    }
    expect(roll(null, { rollId: 'notice' }).ok).toBe(false);
    expect(roll({ feature: 'late' }, { rollId: 'notice' }, { ...WREN, _choices: { classes: [{ option: 'ranger', level: 9 }] } }).ok).toBe(true);
  });
  it('a slot: its level read by the dice, the slot spent; none picked, nothing rolled', () => {
    const smite = roll({ feature: 'smite', pool: 'slots', level: 3 }, { rollId: 'smite_dice' });
    expect(smite).toMatchObject({ paid: 'SLOTS AT 3RD LEVEL · 0 LEFT', data: { _pools: { slots: { 3: 1 } } }, made: { total: 4 } });
    expect(roll('smite', { rollId: 'smite_dice' })).toEqual({ ok: false, error: 'Pick a slot of 2nd level or higher' });
  });
  it('changes and luck as any roll, each paid with the use', () => {
    const both = roll('trick', { rollId: 'notice', changes: ['push'], luck: 2 });
    expect(both.made.total).toBe(1 + 4 + 2 + 2);
    expect(both.data).toMatchObject({ grit: 0, _luck: 1, _uses: { trick: 1 } });
    expect(roll('trick', { rollId: 'notice', changes: ['push'] }, { ...WREN, grit: 0 })).toEqual({ ok: false, error: 'Push costs 1 GRIT, and there are only 0' });
    expect(roll('trick', { rollId: 'trick_die', luck: 1 }).ok).toBe(false);
    // Asked of the roll given, not of another by the same stat.
    expect(roll('keen', { rollId: 'check', fieldId: 'eyes', luck: 1 }).ok).toBe(false);
  });
  it('a stat it is rolled for is marked, where improving is by use', () => {
    const game = GAME((fs, d) => { d.core.advancement = ['use']; d.improve = { marked: 'any' }; });
    expect(checkDefinition(game).problems).toEqual([]);
    expect(marksOf(game, roll('keen', { rollId: 'notice' }, WREN, game).data)).toEqual(['eyes']);
  });
  it('the players\' own words get the same tail', () => {
    expect(saidWith({ historyText: 'a', players: { historyText: 'b', board: 1 } }, ['2 LEFT', 'RAGING ON'])).toEqual({ historyText: 'a · 2 LEFT · RAGING ON', players: { historyText: 'b · 2 LEFT · RAGING ON', board: 1 } });
  });
});

describe('told', () => {
  it('the sheet: which rolls, by id too, and whether rolling is free; each on ACTIONS', () => {
    const shown = choicesShown(GAME())[0].options[0].features;
    expect(of(shown, 'trick')).toMatchObject({ rolls: ['Trick die', 'Notice'], rollIds: ['trick_die', 'notice'] });
    expect(of(shown, 'trick')).not.toHaveProperty('rollFree');
    expect(of(shown, 'spare').rollFree).toBe(true);
    expect(workedOf(GAME(), WREN).acts).toEqual(['trick', 'keen', 'spare', 'fury', 'cheer', 'smite']);
  });
  it('TRY IT: rolled, spent and put on its token, in one line', () => {
    const tried = trySheet(GAME(), { sheet: WREN, conditions: [], action: { act: 'roll', given: { feature: 'fury' }, rollId: 'trick_die' } }, { rng: () => 0 });
    expect(tried).toMatchObject({ ok: true, sheet: { _uses: { fury: 1 } }, made: { kind: 'roll', total: 1 } });
    expect(tried.rolls.map((r) => r.historyString)).toEqual(['Wren rolled Trick die [1] · 1 LEFT · RAGING ON']);
    expect(tried.points.conditions).toEqual([{ id: 'raging' }]);
    const cheer = trySheet(GAME(), { sheet: WREN, conditions: [], action: { act: 'roll', given: { feature: 'cheer' }, rollId: 'trick_die' } }, { rng: () => 0 });
    expect(cheer.rolls[0].heal).toMatchObject({ what: 'Cheer', putsOn: 'Blessed', puts: 'blessed' });
    expect(cheer.rolls[0].historyString).toBe('Wren rolled Trick die [1]');
    expect(trySheet(GAME(), { sheet: WREN, action: { act: 'roll', given: { feature: 'nope' }, rollId: 'trick_die' } })).toEqual({ ok: false, error: 'This character has no such roll to make' });
  });
  it('an upload keeps the roll and that it spends nothing', () => {
    const up = readChoicesFile(GAME(), 'classes', '[features]\noption,feature,words\nRanger,Spare Dice,More of them');
    expect(of(up.list.options[0].features, 'spare')).toMatchObject({ text: 'More of them', rolls: ['trick_die'], roll_free: true });
  });
});

describe('at the table', () => {
  let db;
  afterEach(async () => { await drain(db); await new Promise((ok) => db.close(ok)); });
  const setUp = async () => {
    db = await makeTestDb();
    const definition = GAME();
    await run(db, `CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT,
      players_history TEXT, seen_by TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)`);
    await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, definition.name, JSON.stringify(definition), JSON.stringify(definition)]);
    await new Promise((ok) => runtime.load(db, ok));
    await run(db, "INSERT INTO global_settings (key, value) VALUES ('game_system', ?)", [ID]);
    const ids = {};
    for (const [key, shape, owner] of [['wren', 'rhombus', 'wren'], ['kes', 'rhombus', 'kes'], ['ogre', 'enemy_rhombus', 'gm']]) {
      ids[key] = (await run(db, 'INSERT INTO locations (name, x, y, z, shape, owner, hp_current, hp_max) VALUES (?, 0, 0, 0, ?, ?, 10, 20)', [key, shape, owner])).lastID;
    }
    await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (?, ?, ?, 0)', ['wren', ID, JSON.stringify(WREN)]);
    const npc = (await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc, npc_label) VALUES (?, ?, ?, 1, ?)', ['gm', ID, JSON.stringify({ ...WREN, name: 'Ogre' }), 'Ogre'])).lastID;
    await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, ?)', [ids.ogre, npc]);
    const heard = new Map();
    const io = { on: (e, cb) => { if (e === 'connection') io.connect = cb; }, emit: (event, d) => { for (const s of heard.values()) s.push({ event, data: d }); }, to: (id) => ({ emit: (event, d) => heard.get(id).push({ event, data: d }) }) };
    socketsFactory(io, db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
    const join = async (who, identity = who) => {
      const on = {};
      heard.set(who, []);
      io.connect({ id: who, on: (e, fn) => { on[e] = fn; }, emit: (event, d) => heard.get(who).push({ event, data: d }), broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
      on.identify(identity);
      await drain(db);
      return { ...on, rolls: () => heard.get(who).filter((h) => h.event === 'diceRollBroadcast').map((h) => h.data), told: (event) => heard.get(who).filter((h) => h.event === event).map((h) => h.data) };
    };
    const gm = await join('gm', { userName: 'gm', isAdmin: true, token: GM });
    const wren = await join('wren');
    const kes = await join('kes');
    const lines = async () => (await all(db, 'SELECT historyString FROM dice_rolls ORDER BY id')).map((r) => r.historyString);
    const uses = async (where = "username = 'wren' AND is_npc = 0") => JSON.parse((await get(db, `SELECT data FROM character_sheets WHERE ${where}`)).data)._uses;
    const on = async (key) => JSON.parse((await get(db, 'SELECT conditions FROM locations WHERE id = ?', [ids[key]])).conditions || '[]');
    return { gm, wren, kes, npc, ids, lines, uses, on };
  };
  const ask = (feature, rollId, more = {}) => ({ fieldId: '', rollId, given: { feature }, ...more });

  it('a player\'s: dice to everyone, the use spent, the condition on their token, one line; then none left', async () => {
    const t = await setUp();
    t.wren.requestSheetRoll(ask('fury', 'trick_die'));
    await until(() => t.kes.rolls().length === 1, { label: 'said to everyone' });
    expect(t.kes.rolls()[0].historyString).toMatch(/^Wren rolled Trick die \[\d\] · 1 LEFT · RAGING ON$/);
    expect(t.kes.rolls()[0]).toMatchObject({ account: 'wren', results: { 8: [expect.any(Number)] } });
    expect(await t.lines()).toEqual([t.kes.rolls()[0].historyString]);
    expect(await t.uses()).toEqual({ fury: 1 });
    expect(await t.on('wren')).toEqual([{ id: 'raging' }]);
    expect(t.wren.told('sheetUpdated')).not.toEqual([]);
    t.wren.requestSheetRoll(ask('fury', 'trick_die'));
    t.wren.requestSheetRoll(ask('fury', 'trick_die'));
    await until(() => t.wren.told('choicesRefused').length === 1, { label: 'refused' });
    expect(t.wren.told('choicesRefused')).toEqual([{ error: 'No Fury left: rest, or ask your GM' }]);
    await until(() => t.kes.rolls().length === 2, { label: 'the second said' });
    expect(await t.uses()).toEqual({ fury: 2 });
  });
  it('an NPC\'s, rolled by the GM: its own use, its own token; a player can\'t', async () => {
    const t = await setUp();
    t.wren.requestSheetRoll(ask('fury', 'trick_die', { location_id: t.ids.ogre }));
    t.gm.requestSheetRoll(ask('fury', 'trick_die', { location_id: t.ids.ogre }));
    await until(() => t.kes.rolls().length === 1, { label: 'said' });
    expect(t.kes.rolls()[0].historyString).toMatch(/rolled Trick die for Ogre \[\d\] · 1 LEFT · RAGING ON$/);
    expect(await t.uses(`id = ${t.npc}`)).toEqual({ fury: 1 });
    expect(await t.uses()).toBeUndefined();
    expect(await t.on('ogre')).toEqual([{ id: 'raging' }]);
    expect(await t.on('wren')).toEqual([]);
  });
  it('one put on who they pick is sent from its line, by who rolled it or the GM', async () => {
    const t = await setUp();
    t.wren.requestSheetRoll(ask('cheer', 'trick_die'));
    await until(() => t.wren.rolls().length === 1, { label: 'said' });
    const { heal } = t.wren.rolls()[0];
    expect(heal).toMatchObject({ what: 'Cheer', from: 'Wren', putsOn: 'Blessed' });
    expect(t.kes.rolls()[0].heal).toBeUndefined();
    expect(t.kes.rolls()[0].historyString).toMatch(/^Wren rolled Trick die \[\d\]$/);
    expect(await t.on('wren')).toEqual([]);
    expect(await new Promise((ok) => t.wren.healRoll({ rollId: heal.rollId, targets: [{ locationId: t.ids.kes }] }, ok))).toMatchObject({ ok: true });
    expect(await t.on('kes')).toEqual([{ id: 'blessed' }]);
  });
  it('one that costs nothing changes no sheet, and tells nobody to read one', async () => {
    const t = await setUp();
    t.wren.requestSheetRoll(ask('keen', 'notice'));
    await until(() => t.kes.rolls().length === 1, { label: 'said' });
    expect(t.kes.rolls()[0].historyString).toMatch(/^Wren rolled Notice \(Eyes\) \[\d+ \+ 4 = \d+\]$/);
    expect(t.wren.told('sheetUpdated')).toEqual([]);
  });
});
