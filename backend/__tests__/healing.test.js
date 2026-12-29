/**
 * Healing (approved mockup docs/mockups/healing-spells.html, 2026-12-15, all A): a HEALING column's roll kept with its line, sent by
 * its roller (or the GM) to ONE, EACH in full, or SPLIT between them; at once, never past a maximum, one down back up, the dead not.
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
const { rollGear } = require_('../systemBuilder/gearRolls');
const { readItemsFile } = require_('../systemBuilder/itemsImport');
const { itemsRenderedOf } = require_('../systemBuilder/choices');
const healing = require_('../tokens/healing');
const { rollFor, emitRoll } = require_('../utils/rollSeen');
const socketsFactory = (await import('../sockets/index.js')).default;

const ID = 'sys_4ea14ea14ea14ea1';
const GM = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');
const GAME = (over = {}) => ({
  format: 1, name: 'Gracefall', core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'heart', label: 'Heart' }] }],
  items: {
    types: [
      { id: 'gear', label: 'GEAR', one: 'Gear', columns: [{ id: 'healing', label: 'HEALING', kind: 'heal' }] },
      { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'healing', label: 'HEALING', kind: 'heal' }, { id: 'higher', label: 'AT HIGHER LEVELS', kind: 'per_level' }] },
      { id: 'tools', label: 'TOOLS', columns: [{ id: 'effect', label: 'EFFECT', kind: 'dice' }] },
    ],
    list: [
      { id: 'potion', label: 'Potion', type: 'gear', values: { healing: '7' } },
      { id: 'circle', label: 'Circle', type: 'spells', values: { level: 1, healing: '5', higher: '2' }, heals: 'each' },
      { id: 'grace', label: 'Grace', type: 'spells', values: { level: 1, healing: '18 + @heart' }, heals: 'split' },
      { id: 'kit', label: 'Kit', type: 'tools', values: { effect: '4' } },
    ],
  },
  dying: { word: 'DOWN', npcs: { friendly: true, enemy: false }, how: 'count', to_live: 3, to_die: 3, save: { dice: '1d20', way: 'at_least', target: '10' } },
  ...over,
});
const LINES = [{ name: 'Potion', qty: 1 }, { name: 'Circle', qty: 1 }, { name: 'Grace', qty: 1 }, { name: 'Kit', qty: 1 }, { name: 'Poultice', qty: 1, type: 'gear', values: { healing: '3' } }];
const SHEET = { heart: 2, inventory: JSON.stringify(LINES) };

describe('a HEALING column, and who its item heals', () => {
  const problems = (definition) => checkDefinition(definition).problems.map((p) => `${p.where}: ${p.message}`);
  it('is checked: dice, one, each or split, only on an item with the column', () => {
    const base = GAME({ dying: undefined });
    expect(problems(base).filter((p) => /heal/i.test(p))).toEqual([]);
    const with_ = (patch, i = 0) => { const d = GAME({ dying: undefined }); Object.assign(d.items.list[i], patch); return problems(d).filter((p) => /heal/i.test(p)).join('\n'); };
    expect(with_({ heals: 'all' })).toContain('heals: one, each (in full) or split (between them)');
    expect(with_({ heals: 'one' })).toBe('');
    expect(with_({ heals: 'each' }, 3)).toContain('Only an item whose type has a HEALING column');
    expect(with_({ values: { healing: '2d8 FIRE DMG' } })).toContain('values, healing');
    const unit = GAME(); unit.items.types[0].columns[0].unit = 'HP';
    expect(problems(unit).join('\n')).toContain('Not part of a HEALING column');
  });

  it('rolls as DAMAGE does, with its levels above, and says who it heals; a line made by hand heals one', () => {
    const roll = (line, more = {}) => rollGear(GAME(), SHEET, line, 'healing', { rng: () => 0, who: 'Mira', ...more });
    expect(roll(0)).toMatchObject({ ok: true, kind: 'heal', value: 7, heals: 'one', line: 'Potion', label: 'HEALING' });
    expect(roll(1, { above: 2 })).toMatchObject({ value: 9, heals: 'each' });
    expect(roll(2)).toMatchObject({ value: 20, heals: 'split' });
    expect(roll(4)).toMatchObject({ value: 3, heals: 'one' });
    expect(rollGear(GAME(), SHEET, 3, 'effect', { rng: () => 0, who: 'M' })).not.toHaveProperty('heals');
  });

  it('the sheet is told who each heals; only those that do', () => {
    expect(itemsRenderedOf(GAME()).list.map((i) => i.heals)).toEqual(['one', 'each', 'split', undefined]);
  });

  it('a file says it: one, each or split, - and blank; a wrong word is skipped', () => {
    const read = (rows) => readItemsFile(GAME(), `[gear]\nname, healing, heals\n${rows.join('\n')}`);
    const out = read(['Potion, 2d4 + 2, each', 'Salve, 1d4, split', 'Balm, 1d4, one', 'Oil, 1d4, some']);
    const of = (r, name) => r.items.list.find((i) => i.label === name);
    expect(of(out, 'Potion')).toMatchObject({ heals: 'each', values: { healing: '2d4 + 2' } });
    expect(out.changed.items[0].parts).toContainEqual({ part: 'heals', from: 'one', to: 'each' });
    expect(of(out, 'Salve').heals).toBe('split');
    expect(of(out, 'Balm')).not.toHaveProperty('heals');
    expect(out.skipped[0].message).toBe('Oil: heals is one, each or split, not some');
    const spells = (word) => readItemsFile(GAME(), `[spells]\nname, heals\nGrace, ${word}`);
    expect(of(spells('-'), 'Grace')).not.toHaveProperty('heals');
    expect(spells('split').changed.items).toEqual([]);
    expect(of(spells(''), 'Grace').heals).toBe('split');
    // Made a type that heals nothing, it says nothing of whom.
    expect(of(readItemsFile(GAME(), '[tools]\nname, effect\nGrace, 2'), 'Grace')).not.toHaveProperty('heals');
  });
});

const { pickAction } = require_('../systemBuilder/picking');
const { healsWorked, healLine } = require_('../systemBuilder/featureHealing');
const { trySheet } = require_('../systemBuilder/trySheet');
/** A Warden with Second Wind (dice, two uses), Lay on Hands (20 points, split) and Kind Word (dice, no uses). */
const WARDEN = (over = {}) => GAME({ choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'warden', label: 'Warden', features: [
  { id: 'wind', label: 'Second Wind', uses: { count: '2' }, healing: { dice: '1d10 + @warden_level' } },
  { id: 'hands', label: 'Lay on Hands', uses: { count: '5 * @warden_level' }, healing: { points: true, how: 'split' } },
  { id: 'word', label: 'Kind Word', healing: { dice: '1', how: 'each' } },
  { id: 'late', label: 'Later', at: 9, healing: { dice: '1' } },
] }] }], ...over });
const WARDS = { ...SHEET, _choices: { classes: [{ option: 'warden', level: 4 }] } };

describe('a feature that heals', () => {
  const heal = (action, data = WARDS) => pickAction(WARDEN(), data, { kind: 'heal', ...action }, { rng: () => 0 });
  it('is checked: its dice, or its uses, and who', () => {
    const bad = (healing, uses) => { const d = WARDEN({ dying: undefined }); Object.assign(d.choices[0].options[0].features[0], { healing, uses }); return checkDefinition(d).problems.filter((p) => /healing/.test(p.where)).map((p) => p.message).join('\n'); };
    expect(checkDefinition(WARDEN({ dying: undefined })).problems.filter((p) => /healing/.test(p.where))).toEqual([]);
    expect(bad({ dice: '' })).toBe('Dice, like 1d10 + @level');
    expect(bad({ dice: '1d10 + @nope' })).toContain('@nope');
    expect(bad({ points: true })).toContain('needs USES');
    expect(bad({ points: true, dice: '1d4' }, { count: '2' })).toContain('no dice');
    expect(bad({ points: 1 }, { count: '2' })).toBe('On, or nothing');
    expect(bad({ dice: '1d4', how: 'all' })).toContain('one, each (in full), split (between them) or self');
    expect(bad('1d4')).toContain('Must say its dice');
    expect(bad({ dice: '1d4', who: 'me' })).not.toBe('');
  });

  it('dice spend one use; none left, refused; one with no uses, as often as they like; one not unlocked, not theirs', () => {
    const first = heal({ feature: 'wind' });
    expect(first.healed).toMatchObject({ kind: 'heal', line: 'Second Wind', value: 5, heals: 'one' });
    expect(first.data._uses).toEqual({ wind: 1 });
    const second = heal({ feature: 'wind' }, first.data);
    expect(heal({ feature: 'wind' }, second.data)).toEqual({ ok: false, error: 'No Second Wind left: rest, or ask your GM' });
    expect(heal({ feature: 'word' })).toMatchObject({ ok: true, healed: { value: 1, heals: 'each' } });
    expect(heal({ feature: 'word' }).data).not.toHaveProperty('_uses');
    expect(heal({ feature: 'late' }).error).toBe('This character has no such healing');
    expect(heal({ feature: 'nope' }).ok).toBe(false);
  });

  it('its uses as the healing: as many as asked, never more than are left', () => {
    const some = heal({ feature: 'hands', points: 12 });
    expect(some.healed).toMatchObject({ value: 12, heals: 'split', dice: [] });
    expect(some.data._uses).toEqual({ hands: 12 });
    for (const points of [9, 0, -1, 1.5, '4', undefined]) expect(heal({ feature: 'hands', points }, some.data)).toEqual({ ok: false, error: 'From 1 to 8 of Lay on Hands' });
  });

  it('its line, its button\'s words, and what the sheet is told', () => {
    expect(healLine('Kes', heal({ feature: 'wind' }).healed)).toBe('Kes rolled Second Wind HEALING 1d10 + @warden_level [1 + 4 = 5]');
    expect(healLine('Kes', heal({ feature: 'hands', points: 12 }).healed)).toBe('Kes used 12 of Lay on Hands: 12 HEALING');
    expect(healsWorked(WARDEN(), WARDS)).toEqual({ wind: { text: '1d10 + 4' }, hands: { points: true }, word: { text: '1' } });
    expect(healsWorked(GAME(), SHEET)).toBeNull();
    const shown = require_('../systemBuilder/choices').choicesShown(WARDEN())[0].options[0].features;
    expect(shown.map((f) => f.healing)).toEqual([{ how: 'one' }, { how: 'split' }, { how: 'each' }, { how: 'one' }]);
  });

  it('on TRY IT: rolled to the tray, the use spent', () => {
    const tried = trySheet(WARDEN(), { sheet: { ...WARDS, name: 'Kes' }, action: { act: 'choices', kind: 'heal', feature: 'wind' } }, { rng: () => 0 });
    expect(tried.ok).toBe(true);
    expect(tried.rolls[0].historyString).toBe('Kes rolled Second Wind HEALING 1d10 + @warden_level [1 + 4 = 5]');
    expect(tried.sheet._uses).toEqual({ wind: 1 });
  });
});

describe('what is kept, and who is told', () => {
  it('only a HEALING that came to something, where an amount heals', () => {
    const made = { ok: true, kind: 'heal', value: 7, line: 'Potion', heals: 'each' };
    expect(healing.healableGear(made, { model: 'pool' })).toEqual({ what: 'Potion', total: 7, how: 'each' });
    expect(healing.healableGear(made, null)).not.toBeNull();
    for (const m of ['harm', 'none']) expect(healing.healableGear(made, { model: m })).toBeNull();
    expect(healing.healableGear({ ...made, value: 0 }, null)).toBeNull();
    expect(healing.healableGear({ ...made, kind: 'damage' }, null)).toBeNull();
  });

  it('its roller and the GM alone', () => {
    const data = { historyString: 'x', healing: { user: 'mira', heal: { rollId: 3 } } };
    expect(rollFor(data, false)).toEqual({ historyString: 'x' });
    expect(rollFor(data, true)).toEqual({ historyString: 'x', heal: { rollId: 3 } });
    const heard = {};
    const sockets = new Map(['gm', 'mira', 'kes', 'watcher'].map((id) => [id, { id, emit: (e, d) => { heard[id] = d; } }]));
    emitRoll({ emit: vi.fn() }, sockets, (s) => s.id === 'gm', data, (s) => (s.id === 'watcher' ? null : s.id));
    expect(Object.keys(heard).filter((id) => heard[id].heal)).toEqual(['gm', 'mira']);
    // Nobody's: a watcher, with no name either, isn't its roller.
    emitRoll({ emit: vi.fn() }, sockets, () => false, { ...data, healing: { user: null, heal: {} } }, () => null);
    expect(Object.keys(heard).filter((id) => heard[id].heal)).toEqual([]);
  });
});

describe('at the table', () => {
  let db;
  afterEach(() => new Promise((ok) => db.close(ok)));
  const setUp = async (definition = GAME()) => {
    db = await makeTestDb();
    await run(db, `CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT,
      players_history TEXT, seen_by TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)`);
    await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, definition.name, JSON.stringify(definition), JSON.stringify(definition)]);
    await new Promise((ok) => runtime.load(db, ok));
    await run(db, "INSERT INTO global_settings (key, value) VALUES ('game_system', ?)", [ID]);
    const ids = {};
    const token = async (key, name, shape, owner, hp, max, dying = null) => {
      ids[key] = (await run(db, 'INSERT INTO locations (name, x, y, z, shape, owner, hp_current, hp_max, dying) VALUES (?, 0, 0, 0, ?, ?, ?, ?, ?)', [name, shape, owner, hp, max, dying && JSON.stringify(dying)])).lastID;
    };
    await token('mira', 'mira', 'rhombus', 'mira', 14, 22);
    await token('kes', 'kes', 'rhombus', 'kes', 5, 24);
    await token('kes2', 'kes', 'rhombus', 'kes', 5, 24);
    await token('sam', 'sam', 'rhombus', 'sam', 0, 18, { state: 'dying', saves: 1, fails: 2, made: 3, turns: 0, due: true });
    await token('bran', 'Bran', 'friendly_rhombus', 'gm', 9, 12);
    await token('goblin', 'Goblin', 'enemy_rhombus', 'gm', 3, 7);
    await token('corpse', 'Corpse', 'friendly_rhombus', 'gm', 0, 7, { state: 'dead' });
    await token('crate', 'Crate', 'box', null, 3, 7);
    for (const u of ['mira', 'kes', 'sam']) await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (?, ?, ?, 0)', [u, ID, JSON.stringify({ ...SHEET, name: u[0].toUpperCase() + u.slice(1) })]);
    const io = { on: (e, cb) => { if (e === 'connection') io.connect = cb; }, emit: (event, d) => { for (const s of heard.values()) s.push({ event, data: d }); }, to: (id) => ({ emit: (event, d) => heard.get(id).push({ event, data: d }) }) };
    const heard = new Map();
    const emitUpdate = vi.fn();
    socketsFactory(io, db, { elevatedUsers: new Set(), emitUpdate, recordAction: vi.fn() });
    const join = async (who, identity = who) => {
      const on = {};
      heard.set(who, []);
      io.connect({ id: who, on: (e, fn) => { on[e] = fn; }, emit: (event, d) => heard.get(who).push({ event, data: d }), broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
      on.identify(identity);
      await drain(db);
      const got = () => heard.get(who);
      const ask = (event, payload) => new Promise((ok) => on[event](payload, ok));
      return { ...on, got, heals: () => got().filter((h) => h.event === 'diceRollBroadcast' && h.data.heal).map((h) => h.data.heal), ask,
        heal: (rollId, ...t) => ask('healRoll', { rollId, targets: t.map((x) => (Array.isArray(x) ? { locationId: x[0], amount: x[1] } : { locationId: x })) }) };
    };
    const gm = await join('gm', { userName: 'gm', isAdmin: true, token: GM });
    const mira = await join('mira');
    const kes = await join('kes');
    const hp = async (key) => (await get(db, 'SELECT hp_current FROM locations WHERE id = ?', [ids[key]])).hp_current;
    const lines = async () => (await all(db, 'SELECT historyString, players_history FROM dice_rolls ORDER BY id')).map((r) => r);
    /** Mira rolls line `line`'s HEALING: its kept roll's id. */
    const roll = async (line, who = mira) => {
      const before = who.heals().length;
      who.requestSheetRoll({ gear: { line, column: 'healing' } });
      await until(() => who.heals().length === before + 1, { label: 'the healing kept' });
      return who.heals().at(-1).rollId;
    };
    return { gm, mira, kes, ids, hp, lines, roll, emitUpdate, join };
  };

  it('ONE: the roller and the GM told they may send it; it goes to one, once, and says so', async () => {
    const t = await setUp();
    const id = await t.roll(0);
    expect(t.mira.heals()[0]).toEqual({ rollId: id, what: 'Potion', from: 'Mira', total: 7, how: 'one', left: 7, healed: [] });
    expect(t.gm.heals()).toHaveLength(1);
    expect(t.kes.heals()).toEqual([]);
    expect(await t.mira.heal(id, t.ids.kes, t.ids.bran)).toEqual({ ok: false, error: 'It heals one person' });
    expect(await t.mira.heal(id, t.ids.kes)).toEqual({ ok: true, healed: ['KES'] });
    // Every token of a player's is them.
    expect([await t.hp('kes'), await t.hp('kes2')]).toEqual([12, 12]);
    await until(async () => (await t.lines()).length === 2, { label: 'said' });
    expect((await t.lines())[1]).toEqual({ historyString: 'MIRA · Potion → KES · HEALS 7 · 12 / 24', players_history: null });
    expect(await t.mira.heal(id, t.ids.bran)).toEqual({ ok: false, error: 'It healed KES already' });
    expect(t.emitUpdate).toHaveBeenCalledWith({ isRhombusOnly: true });
    const news = t.mira.got().filter((h) => h.event === 'rollHealed');
    expect(news.at(-1).data).toMatchObject({ rollId: id, healed: [{ name: 'KES', amount: 7 }] });
    expect(t.gm.got().some((h) => h.event === 'rollHealed')).toBe(true);
    expect(t.kes.got().some((h) => h.event === 'rollHealed')).toBe(false);
    expect(t.kes.got().some((h) => h.event === 'sheetUpdated' && h.data.username === 'kes')).toBe(true);
  });

  it('EACH gets it all, once each, never past a maximum; the GM may send any, and ONE to more', async () => {
    const t = await setUp();
    const id = await t.roll(1);
    expect(await t.mira.heal(id, t.ids.mira, t.ids.bran)).toMatchObject({ ok: true, healed: ['MIRA', 'BRAN'] });
    expect([await t.hp('mira'), await t.hp('bran')]).toEqual([19, 12]);
    expect(await t.mira.heal(id, t.ids.kes, t.ids.bran)).toEqual({ ok: false, error: 'It healed BRAN already' });
    expect(await t.hp('kes')).toBe(5);
    expect(await t.gm.heal(id, t.ids.kes)).toMatchObject({ ok: true });
    const one = await t.roll(0);
    expect(await t.gm.heal(one, t.ids.kes, t.ids.bran)).toMatchObject({ ok: true });
  });

  it('SPLIT: an amount each, never more than it has, what is left kept; two sends at once share it', async () => {
    const t = await setUp();
    const id = await t.roll(2);
    expect(await t.mira.heal(id, t.ids.kes)).toEqual({ ok: false, error: 'How much for KES?' });
    for (const bad of [0, -3, 1.5, '4']) expect((await t.mira.heal(id, [t.ids.kes, bad])).ok).toBe(false);
    expect(await t.mira.heal(id, [t.ids.kes, 12], [t.ids.mira, 9])).toEqual({ ok: false, error: 'Only 20 left to share out' });
    expect(await t.hp('kes')).toBe(5);
    expect(await t.mira.heal(id, [t.ids.kes, 8], [t.ids.sam, 4])).toMatchObject({ ok: true });
    expect([await t.hp('kes'), await t.hp('sam')]).toEqual([13, 4]);
    // 8 left: two sends of 6 together, only one of them fits.
    const both = await Promise.all([t.mira.heal(id, [t.ids.kes, 6]), t.gm.heal(id, [t.ids.kes, 6])]);
    expect(both.filter((b) => b.ok)).toHaveLength(1);
    expect(both.find((b) => !b.ok).error).toBe('Only 2 left to share out');
    expect(await t.hp('kes')).toBe(19);
    const shown = (await healing.healingsOf(db, [id], { gm: true })).get(id);
    expect(shown).toMatchObject({ left: 2, healed: [{ name: 'KES', amount: 14 }, { name: 'SAM', amount: 4 }] });
  });

  it('one down comes back up, their saves cleared; the dead are not healed', async () => {
    const t = await setUp();
    const id = await t.roll(1);
    // Who may not know they are dead is told only that it does nothing; the GM, and their own player, why.
    expect(await t.mira.heal(id, t.ids.sam, t.ids.corpse)).toEqual({ ok: false, error: 'The healing has no effect on CORPSE' });
    expect(await t.gm.heal(id, t.ids.sam, t.ids.corpse)).toEqual({ ok: false, error: 'CORPSE is dead: healing won\'t bring them back' });
    // An NPC they placed, let edit once, is still not theirs.
    await run(db, "UPDATE locations SET owner = 'mira' WHERE name = 'Corpse'");
    expect((await t.mira.heal(id, t.ids.corpse)).error).toBe('The healing has no effect on CORPSE');
    await run(db, "UPDATE locations SET dying = '{\"state\":\"dead\"}' WHERE shape = 'rhombus' AND owner = 'mira'");
    expect(await t.mira.heal(id, t.ids.mira)).toEqual({ ok: false, error: 'MIRA is dead: healing won\'t bring them back' });
    expect(await t.hp('sam')).toBe(0);
    expect(await t.mira.heal(id, t.ids.sam)).toMatchObject({ ok: true });
    await until(async () => (await get(db, 'SELECT dying FROM locations WHERE id = ?', [t.ids.sam])).dying === null, { label: 'their saves cleared' });
    await until(async () => (await t.lines()).some((l) => l.historyString === 'MIRA · Circle → SAM · HEALS 5 · BACK UP · 5 / 18'), { label: 'said' });
  });

  it('one at 0 the game has no dying word for is said to be back up too', async () => {
    const t = await setUp(GAME({ dying: undefined }));
    await run(db, 'UPDATE locations SET hp_current = 0 WHERE id = ?', [t.ids.bran]);
    const id = await t.roll(1);
    expect(await t.mira.heal(id, t.ids.bran)).toMatchObject({ ok: true });
    await until(async () => (await t.lines()).some((l) => l.historyString === 'MIRA · Circle → BRAN · HEALS 5 · BACK UP · 5 / 12'), { label: 'said' });
  });

  it('a player never heals an enemy, or with another\'s roll; the GM does, the players told only that it was', async () => {
    const t = await setUp();
    const id = await t.roll(1);
    expect(await t.mira.heal(id, t.ids.goblin)).toEqual({ ok: false, error: 'Only the GM heals an enemy' });
    expect(await t.kes.heal(id, t.ids.kes)).toEqual({ ok: false, error: 'That roll can\'t be sent' });
    expect((await t.gm.heal(id, t.ids.crate)).ok).toBe(false);
    expect(await t.gm.heal(id, t.ids.goblin)).toMatchObject({ ok: true });
    expect(await t.hp('goblin')).toBe(7);
    await until(async () => (await t.lines()).length === 2, { label: 'said' });
    expect((await t.lines())[1]).toEqual({ historyString: 'MIRA · Circle → GOBLIN · HEALS 4 · 7 / 7', players_history: 'MIRA · Circle → GOBLIN · HEALED' });
  });

  it('a bad send does nothing: nobody, gone, twice, no health set, too many, another game\'s', async () => {
    const t = await setUp();
    const id = await t.roll(1);
    expect((await t.mira.heal(id)).error).toBe('Pick who it heals');
    expect((await t.mira.heal(id, 0)).error).toBe('Nobody to heal');
    expect((await t.mira.heal(id, 9999)).error).toBe('They are gone');
    expect((await t.mira.heal(id, t.ids.kes, t.ids.kes2)).error).toBe('KES is there twice');
    expect((await t.mira.heal(id, ...Array.from({ length: 31 }, (_, i) => i + 1))).error).toBe('At most 30 at once');
    await run(db, 'UPDATE locations SET hp_max = NULL, hp_current = NULL WHERE id = ?', [t.ids.bran]);
    expect((await t.mira.heal(id, t.ids.bran)).error).toBe('BRAN has no health set');
    await run(db, "UPDATE healing_rolls SET system = 'sys_other'");
    expect((await t.mira.heal(id, t.ids.kes)).error).toBe('That roll was made in another game');
    expect(await t.hp('kes')).toBe(5);
  });

  it('the picker: each person with their health and whether they are down or dead; enemies the GM\'s; who it went to already', async () => {
    const t = await setUp();
    const id = await t.roll(1);
    const ids = ['kes', 'sam', 'bran', 'goblin', 'corpse', 'crate'].map((k) => t.ids[k]);
    await t.mira.heal(id, t.ids.kes);
    const seen = await t.mira.ask('healPreview', { rollId: id, ids });
    expect(seen.targets).toEqual([
      { locationId: t.ids.kes, name: 'KES', current: 10, max: 24, state: null, healed: true },
      { locationId: t.ids.sam, name: 'SAM', current: 0, max: 18, state: 'down', healed: false },
      { locationId: t.ids.bran, name: 'BRAN', current: 9, max: 12, state: null, healed: false },
      { locationId: t.ids.corpse, name: 'CORPSE', current: 0, max: 7, state: 'down', healed: false },
    ]);
    expect((await t.gm.ask('healPreview', { rollId: id, ids: [t.ids.corpse, t.ids.sam] })).targets.map((x) => x.state)).toEqual(['dead', 'down']);
    expect((await t.gm.ask('healPreview', { rollId: id, ids })).targets.map((x) => x.name)).toContain('GOBLIN');
    expect(await t.kes.ask('healPreview', { rollId: id, ids })).toEqual({ ok: false, error: 'That roll can\'t be sent' });
  });

  it('the history says it again to its roller and the GM, after a reload', async () => {
    const t = await setUp();
    const id = await t.roll(2);
    await t.mira.heal(id, [t.ids.kes, 8]);
    await until(async () => (await t.lines()).length === 2, { label: 'said' });
    const history = async (who) => { who.got().length = 0; who.requestDiceHistory(); await until(() => who.got().some((h) => h.event === 'diceRollHistory'), { label: 'history' }); return who.got().find((h) => h.event === 'diceRollHistory').data; };
    expect((await history(t.mira))[0].heal).toMatchObject({ rollId: id, left: 12, healed: [{ name: 'KES', amount: 8 }] });
    expect((await history(t.gm))[0].heal).toBeTruthy();
    expect((await history(t.kes)).some((l) => l.heal)).toBe(false);
  });

  it('a feature\'s HEAL: rolled, its use spent, and sent as a spell\'s is', async () => {
    const t = await setUp(WARDEN());
    await run(db, 'UPDATE character_sheets SET data = ? WHERE username = ?', [JSON.stringify({ ...WARDS, name: 'Mira' }), 'mira']);
    t.mira.choicesAction({ kind: 'heal', feature: 'hands', points: 12 });
    await until(() => t.mira.heals().length === 1, { label: 'kept' });
    const shown = t.mira.heals()[0];
    expect(shown).toMatchObject({ what: 'Lay on Hands', from: 'Mira', total: 12, how: 'split', left: 12 });
    expect(t.gm.heals()).toHaveLength(1);
    expect(t.kes.heals()).toEqual([]);
    expect(await t.mira.heal(shown.rollId, [t.ids.kes, 12])).toMatchObject({ ok: true });
    expect(await t.hp('kes')).toBe(17);
    expect(JSON.parse((await get(db, "SELECT data FROM character_sheets WHERE username = 'mira'")).data)._uses).toEqual({ hands: 12 });
    expect((await t.lines())[0].historyString).toBe('Mira used 12 of Lay on Hands: 12 HEALING');
    t.mira.choicesAction({ kind: 'heal', feature: 'hands', points: 9 });
    await until(() => t.mira.got().some((h) => h.event === 'choicesRefused'), { label: 'refused' });
    expect(t.mira.heals()).toHaveLength(1);
  });

  it('a game whose health is harm levels keeps none: the roll is only said', async () => {
    const t = await setUp(GAME({ core: { health: { model: 'harm', levels: [{ id: 'hurt', label: 'Hurt', slots: 2 }] } }, dying: undefined }));
    t.mira.requestSheetRoll({ gear: { line: 0, column: 'healing' } });
    await until(() => t.mira.got().some((h) => h.event === 'diceRollBroadcast'), { label: 'rolled' });
    expect(t.mira.heals()).toEqual([]);
    expect(await all(db, 'SELECT * FROM healing_rolls')).toEqual([]);
  });
});
