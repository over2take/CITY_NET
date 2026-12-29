/**
 * A feature that PUTS ON a condition, and HEALS as temporary health or THEMSELVES (approved mockup docs/mockups/features-and-dice.html, part 3,
 * 2026-12-28): one press pays and does it all; who they pick is sent to from the tray, as healing is.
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
const { checkDefinition } = require_('../systemBuilder/definition');
const { pickAction } = require_('../systemBuilder/picking');
const { choicesShown, workedOf } = require_('../systemBuilder/choices');
const { healLine, keptToSend } = require_('../systemBuilder/featureHealing');
const { trySheet } = require_('../systemBuilder/trySheet');
const { withPutOn } = require_('../tokens/conditions');
const socketsFactory = (await import('../sockets/index.js')).default;

const ID = 'sys_5fa15fa15fa15fa1';
const GM = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');
const GAME = (change = () => {}, over = {}) => {
  const features = [
    { id: 'fury', label: 'Fury', uses: { count: '2', refill: 'long_rest' }, puts_on: { condition: 'raging' } },
    { id: 'bless', label: 'Bless', uses: { count: '1' }, puts_on: { condition: 'blessed', who: 'picked' } },
    { id: 'vigor', label: 'Vigor', healing: { dice: '8', temp: true, how: 'self' }, puts_on: { condition: 'raging' } },
    { id: 'ward', label: 'Ward', healing: { dice: '6', temp: true, how: 'each' }, puts_on: { condition: 'blessed', who: 'picked' } },
    { id: 'wind', label: 'Second Wind', healing: { dice: '5', how: 'self' } },
    { id: 'tire', label: 'Tire', puts_on: { condition: 'weary' } },
  ];
  change(features);
  return {
    format: 1, name: 'Furyfall', core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
    conditions: {
      raging: { name: 'Raging', ends: 'rounds', rounds: 10, applied: true, modifiers: [{ target: 'might', amount: 2 }] },
      blessed: { name: 'Blessed', ends: 'removed' },
      weary: { name: 'Weary', ends: 'number', number: { start: 1, most: 2, again: 'adds', at_most: { condition: 'blessed' } } },
    },
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'barb', label: 'Barb', features }] }],
    ...over,
  };
};
const SHEET = { name: 'Bram', might: 3, _choices: { classes: [{ option: 'barb', level: 1 }] } };
const of = (features, id) => features.find((f) => f.id === id);

describe('checked', () => {
  const problems = (definition) => checkDefinition(definition).problems.map((p) => `${p.where}: ${p.message}`).join('\n');
  it('a condition the game has, on themselves or who they pick', () => {
    expect(problems(GAME())).toBe('');
    const with_ = (id, puts) => problems(GAME((fs) => { of(fs, id).puts_on = puts; }));
    expect(with_('fury', 'raging')).toContain('Must say which condition');
    expect(with_('fury', { condition: 'gone' })).toContain('Not one of this system\'s conditions');
    expect(with_('fury', { condition: 'raging', who: 'all' })).toContain('puts on, who');
    expect(with_('fury', { condition: 'raging', turns: 3 })).toContain('turns');
  });
  it('temporary health, only where health is hit points; themselves, a feature alone', () => {
    const heal = (h, over) => problems(GAME((fs) => { of(fs, 'wind').healing = h; }, over));
    expect(heal({ dice: '5', temp: 'yes' })).toContain('temp: On, or nothing');
    expect(heal({ dice: '5', how: 'us' })).toContain('how:');
    const boxes = { core: { health: { model: 'typed', types: [{ id: 'bashing', label: 'Bashing' }, { id: 'lethal', label: 'Lethal' }] } } };
    expect(problems(GAME(() => {}, boxes))).toContain('Temporary health is for a game whose health is hit points');
  });
});

describe('one press', () => {
  const act = (action, sheet = SHEET, definition = GAME()) => pickAction(definition, sheet, action, { rng: () => 0 });
  it('USE pays its own uses and carries what it puts on; none left, refused', () => {
    const done = act({ kind: 'useFeature', feature: 'fury' });
    expect(done).toMatchObject({ ok: true, used: { name: 'Fury', paid: '1 LEFT', putsOn: { id: 'raging', name: 'Raging', picked: false } } });
    expect(done.data._uses).toEqual({ fury: 1 });
    expect(act({ kind: 'useFeature', feature: 'fury' }, { ...SHEET, _uses: { fury: 2 } })).toEqual({ ok: false, error: 'No Fury left: rest, or ask your GM' });
    expect(act({ kind: 'useFeature', feature: 'wind' }).ok).toBe(false);
  });
  it('HEAL carries it too, as temporary health', () => {
    expect(act({ kind: 'heal', feature: 'vigor' }).healed).toMatchObject({ value: 8, temp: true, heals: 'self', putsOn: { id: 'raging', picked: false } });
    expect(healLine('Bram', { ...act({ kind: 'heal', feature: 'vigor' }).healed, on: 'RAGING ON' })).toBe('Bram rolled Vigor TEMPORARY HEALTH 8 [0 + 8 = 8] · RAGING ON');
    expect(healLine('Bram', { points: true, value: 3, line: 'Hands' })).toBe('Bram used 3 of Hands: 3 HEALING');
  });
  it('kept to send: the healing, the condition, or both; nothing where it is all on themselves', () => {
    const kept = (feature, kind = 'heal', health = null) => { const d = act({ kind, feature }); return keptToSend(d.healed || d.used, health); };
    expect(kept('ward')).toEqual({ what: 'Ward', total: 6, how: 'each', temp: true, puts_on: { id: 'blessed', name: 'Blessed' } });
    expect(kept('ward', 'heal', { model: 'harm' })).toEqual({ what: 'Ward', total: 0, how: 'each', puts_on: { id: 'blessed', name: 'Blessed' } });
    expect(kept('bless', 'useFeature')).toEqual({ what: 'Bless', total: 0, how: 'each', puts_on: { id: 'blessed', name: 'Blessed' } });
    expect(kept('vigor')).toEqual({ what: 'Vigor', total: 8, how: 'one', temp: true });
    expect(kept('fury', 'useFeature')).toBeNull();
  });
  it('the sheet is told, and the feature is on ACTIONS', () => {
    const shown = choicesShown(GAME())[0].options[0].features;
    expect(of(shown, 'bless')).toMatchObject({ putsOn: { id: 'blessed', name: 'Blessed', picked: true } });
    expect(of(shown, 'vigor').healing).toEqual({ how: 'self', temp: true });
    expect(of(shown, 'wind')).not.toHaveProperty('putsOn');
    // With no uses and no kind of action, too.
    expect(workedOf(GAME(), SHEET).acts).toContain('tire');
  });
});

describe('what it puts on a token', () => {
  const offered = require_('../systemBuilder/conditions').conditionsOf(GAME());
  it('its rounds with it; on already, said; a number adds, and at its most puts on the next', () => {
    expect(withPutOn([], 'raging', offered)).toEqual({ list: [{ id: 'raging', left: 10 }], changed: true, words: 'RAGING ON' });
    expect(withPutOn([{ id: 'raging', left: 3 }], 'raging', offered)).toEqual({ list: [{ id: 'raging', left: 3 }], changed: false, words: 'RAGING ON ALREADY' });
    expect(withPutOn([{ id: 'weary', value: 1 }], 'weary', offered)).toEqual({ list: [{ id: 'weary', value: 2 }, { id: 'blessed' }], changed: true, words: 'WEARY 1 → 2 · AT THE MOST: BLESSED ON' });
    expect(withPutOn([], 'gone', offered)).toBeNull();
  });
});

describe('on TRY IT', () => {
  const press = (action, conditions = [], more = {}) => trySheet(GAME(), { sheet: SHEET, action: { act: 'choices', ...action }, conditions, ...more }, { rng: () => 0 });
  it('goes on the character, its modifiers worked out; a reminder where the table has them off', () => {
    const r = press({ kind: 'useFeature', feature: 'fury' });
    expect(r.points).toEqual({ lines: [], conditions: [{ id: 'raging', left: 10 }] });
    expect(r.rolls[0].historyString).toBe('Bram used FURY · 1 LEFT · RAGING ON');
    expect(r.rolls[0]).not.toHaveProperty('heal');
    expect(r.sheet._conditions_applied).toEqual(['raging']);
    expect(press({ kind: 'useFeature', feature: 'fury' }, [], { modifiers: false }).sheet._conditions_applied).toEqual([]);
    expect(press({ kind: 'useFeature', feature: 'fury' }, [{ id: 'raging', left: 4 }])).not.toHaveProperty('points');
  });
  it('one for who they pick waits in the tray; one on themselves says so', () => {
    expect(press({ kind: 'useFeature', feature: 'bless' })).not.toHaveProperty('points');
    expect(press({ kind: 'useFeature', feature: 'bless' }).rolls[0].heal).toEqual({ what: 'Bless', total: 0, how: 'each', putsOn: 'Blessed', puts: 'blessed' });
    expect(press({ kind: 'heal', feature: 'vigor' }).rolls[0]).toMatchObject({ heal: { total: 8, how: 'one', temp: true, self: true }, historyString: expect.stringContaining('RAGING ON') });
  });
});

describe('at the table', () => {
  let db;
  afterEach(async () => { await drain(db); await new Promise((ok) => db.close(ok)); });
  const setUp = async (definition = GAME()) => {
    db = await makeTestDb();
    await run(db, `CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT,
      players_history TEXT, seen_by TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)`);
    await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, definition.name, JSON.stringify(definition), JSON.stringify(definition)]);
    await new Promise((ok) => runtime.load(db, ok));
    await run(db, "INSERT INTO global_settings (key, value) VALUES ('game_system', ?)", [ID]);
    const ids = {};
    const token = async (key, shape, owner, temp = 0) => {
      ids[key] = (await run(db, 'INSERT INTO locations (name, x, y, z, shape, owner, hp_current, hp_max, hp_temp) VALUES (?, 0, 0, 0, ?, ?, 10, 20, ?)', [key, shape, owner, temp])).lastID;
    };
    await token('bram', 'rhombus', 'bram');
    await token('bram2', 'rhombus', 'bram');
    await token('kes', 'rhombus', 'kes', 9);
    await token('ogre', 'enemy_rhombus', 'gm');
    for (const u of ['bram', 'kes', 'nomad']) await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (?, ?, ?, 0)', [u, ID, JSON.stringify({ ...SHEET, name: u[0].toUpperCase() + u.slice(1) })]);
    const npc = (await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc, npc_label) VALUES (?, ?, ?, 1, ?)', ['gm', ID, JSON.stringify({ ...SHEET, name: 'Ogre' }), 'Ogre'])).lastID;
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
      const got = () => heard.get(who);
      return { ...on, got, heals: () => got().filter((h) => h.event === 'diceRollBroadcast' && h.data.heal).map((h) => h.data.heal),
        send: (rollId, ...to) => new Promise((ok) => on.healRoll({ rollId, targets: to.map((locationId) => ({ locationId })) }, ok)) };
    };
    const gm = await join('gm', { userName: 'gm', isAdmin: true, token: GM });
    const bram = await join('bram');
    const kes = await join('kes');
    const nomad = await join('nomad');
    const on = async (key) => { const r = await get(db, 'SELECT conditions, hp_temp, hp_current FROM locations WHERE id = ?', [ids[key]]); return { conditions: JSON.parse(r.conditions || '[]'), temp: r.hp_temp, hp: r.hp_current }; };
    const lines = async () => (await all(db, 'SELECT historyString, players_history FROM dice_rolls ORDER BY id'));
    const sheet = async (u) => JSON.parse((await get(db, 'SELECT data FROM character_sheets WHERE username = ? AND is_npc = 0', [u])).data);
    return { gm, bram, kes, nomad, npc, ids, on, lines, sheet };
  };

  it('on themselves: every token they have, the sheet worked out, one line', async () => {
    const t = await setUp();
    t.bram.choicesAction({ kind: 'useFeature', feature: 'fury' });
    await until(async () => (await t.lines()).length === 1 && (await t.sheet('bram'))._conditions_applied?.length === 1, { label: 'on the sheet' });
    expect((await t.lines())[0].historyString).toBe('Bram used FURY · 1 LEFT · RAGING ON');
    expect((await t.on('bram')).conditions).toEqual([{ id: 'raging', left: 10 }]);
    expect((await t.on('bram2')).conditions).toEqual([{ id: 'raging', left: 10 }]);
    expect(await t.sheet('bram')).toMatchObject({ _conditions_applied: ['raging'], _uses: { fury: 1 } });
    expect(t.bram.heals()).toEqual([]);
    expect((await t.on('kes')).conditions).toEqual([]);
  });

  it('with no token, the use is spent and the line says why nothing went on', async () => {
    const t = await setUp();
    t.nomad.choicesAction({ kind: 'useFeature', feature: 'fury' });
    await until(async () => (await t.lines()).length === 1, { label: 'said' });
    expect((await t.lines())[0].historyString).toBe('Nomad used FURY · 1 LEFT · NO TOKEN TO PUT RAGING ON');
  });

  it('an NPC\'s goes on its own token', async () => {
    const t = await setUp();
    t.gm.choicesAction({ kind: 'useFeature', feature: 'fury', npc_id: t.npc, location_id: t.ids.ogre });
    await until(async () => (await t.lines()).length === 1, { label: 'said' });
    expect((await t.on('ogre')).conditions).toEqual([{ id: 'raging', left: 10 }]);
  });

  it('on who they pick: kept with its line, sent by who used it, never to an enemy but by the GM, once each', async () => {
    const t = await setUp();
    t.bram.choicesAction({ kind: 'useFeature', feature: 'bless' });
    await until(() => t.bram.heals().length === 1, { label: 'kept' });
    const kept = t.bram.heals()[0];
    expect(kept).toMatchObject({ what: 'Bless', from: 'Bram', total: 0, how: 'each', putsOn: 'Blessed', healed: [] });
    expect(t.gm.heals()).toHaveLength(1);
    expect(t.kes.heals()).toEqual([]);
    expect(await t.bram.send(kept.rollId, t.ids.ogre)).toEqual({ ok: false, error: 'Only the GM heals an enemy' });
    expect(await t.bram.send(kept.rollId, t.ids.kes)).toEqual({ ok: true, healed: ['KES'] });
    expect(await t.on('kes')).toEqual({ conditions: [{ id: 'blessed' }], temp: 9, hp: 10 });
    await until(async () => (await t.lines()).length === 2 && (await t.sheet('kes'))._conditions_applied?.length === 1, { label: 'said, and on the sheet' });
    expect((await t.lines())[1].historyString).toBe('BRAM · Bless → KES · BLESSED ON');
    expect(await t.bram.send(kept.rollId, t.ids.kes)).toEqual({ ok: false, error: 'It healed KES already' });
    // Whatever its health, with none set; and nothing in it to hide from the players.
    await run(db, 'UPDATE locations SET hp_max = 0 WHERE id = ?', [t.ids.ogre]);
    expect(await t.gm.send(kept.rollId, t.ids.ogre)).toMatchObject({ ok: true });
    expect((await t.on('ogre')).conditions).toEqual([{ id: 'blessed' }]);
    await until(async () => (await t.lines()).length === 3, { label: 'the enemy said' });
    expect((await t.lines())[2]).toEqual({ historyString: 'BRAM · Bless → OGRE · BLESSED ON', players_history: null });
  });

  it('temporary health: the higher of the two, never added, health as it was; with its condition', async () => {
    const t = await setUp();
    t.bram.choicesAction({ kind: 'heal', feature: 'ward' });
    await until(() => t.bram.heals().length === 1, { label: 'kept' });
    const { rollId } = t.bram.heals()[0];
    expect(await t.bram.send(rollId, t.ids.kes, t.ids.bram)).toMatchObject({ ok: true });
    expect(await t.on('kes')).toEqual({ conditions: [{ id: 'blessed' }], temp: 9, hp: 10 });
    expect(await t.on('bram2')).toEqual({ conditions: [{ id: 'blessed' }], temp: 6, hp: 10 });
    await until(async () => (await t.lines()).length === 3, { label: 'said' });
    expect((await t.lines()).slice(1).map((l) => l.historyString)).toEqual([
      'BRAM · Ward → KES · KEEPS THE 9 TEMPORARY HEALTH THEY HAVE · BLESSED ON', 'BRAM · Ward → BRAM · 6 TEMPORARY HEALTH · BLESSED ON']);
    // One with no health set takes temporary health too.
    await run(db, 'UPDATE locations SET hp_max = 0 WHERE id = ?', [t.ids.ogre]);
    expect(await t.gm.send(rollId, t.ids.ogre)).toMatchObject({ ok: true });
    await until(async () => (await t.lines()).length === 4, { label: 'the enemy said' });
    expect((await t.lines())[3]).toEqual({ historyString: 'BRAM · Ward → OGRE · 6 TEMPORARY HEALTH · BLESSED ON', players_history: 'BRAM · Ward → OGRE · TEMPORARY HEALTH · BLESSED ON' });
  });

  it('on themselves at once: given already when the tray hears it; the condition in the same press', async () => {
    const t = await setUp();
    t.bram.choicesAction({ kind: 'heal', feature: 'vigor' });
    await until(async () => (await t.lines()).length === 2, { label: 'said' });
    expect(await t.on('bram')).toEqual({ conditions: [{ id: 'raging', left: 10 }], temp: 8, hp: 10 });
    expect(t.bram.heals()[0]).toMatchObject({ temp: true, healed: [{ name: 'BRAM', amount: 8 }] });
    expect((await t.lines()).map((l) => l.historyString)).toEqual(['Bram rolled Vigor TEMPORARY HEALTH 8 [0 + 8 = 8] · RAGING ON', 'BRAM · Vigor → BRAM · 8 TEMPORARY HEALTH']);
    t.bram.choicesAction({ kind: 'heal', feature: 'wind' });
    await until(async () => (await t.lines()).length === 4, { label: 'healed' });
    expect(await t.on('bram')).toMatchObject({ temp: 8, hp: 15 });
  });

  it('with no token, healing themselves waits in the tray to be sent', async () => {
    const t = await setUp();
    t.nomad.choicesAction({ kind: 'heal', feature: 'wind' });
    await until(() => t.nomad.heals().length === 1, { label: 'kept' });
    expect(t.nomad.heals()[0]).toMatchObject({ total: 5, how: 'one', healed: [] });
  });
});
