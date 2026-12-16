import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'module';
import jwt from 'jsonwebtoken';
import { makeTestDb, run, get, all } from './helpers/testDb.js';
import { drain, until } from './helpers/until.js';

/**
 * An NPC's sheet does what a player's does (2026-12-15, the user: "NPC sheets shouldn't be much different from a player's, right?
 * I mean they don't need a bank"): the GM names its sheet (`npc_id`) and picks a class and its levels, wears and attunes, fires and
 * reloads, and casts. Only an NPC of the game running, and an action an NPC hasn't yet refuses rather than fall on the GM's own.
 * A player the GM gave a friendly NPC may use it, never change it.
 */

process.env.JWT_SECRET = 'test-secret';
process.env.DICE_ANIM_MS = '0';
const require_ = createRequire(import.meta.url);
const runtime = require_('../systemBuilder/runtime');
const { PICKS_KEY } = require_('../systemBuilder/choices');
const socketsFactory = (await import('../sockets/index.js')).default;

const ID = 'sys_ac7ac7ac7ac7ac7a';
const GAME = {
  format: 1, name: 'Peopled',
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
  derived: [{ id: 'guard', label: 'Guard', formula: '10 + @mage_level' }],
  choices: [
    { id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage', requires: '@wits >= 13', features: [{ id: 'focus', label: 'Focus', uses: { count: '2' },
      pool: { name: 'SLOTS', shape: 'level', levels: { 1: '2' }, hit: '1d20 + @wits', dc: '8 + @mage_level' } }] }] },
    { id: 'omens', one: 'Omen', many: 'Omens', table: 'd2', options: [{ id: 'crow', label: 'Crow', roll: '1-2' }] },
  ],
  items: {
    slots: [{ id: 'attuned', label: 'ATTUNED', count: 1 }],
    types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'ammo', label: 'AMMO', kind: 'count', button: 'FIRE' }] },
      { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'save', label: 'SAVE', kind: 'text' }] }],
    list: [{ id: 'gale', label: 'Gale', type: 'spells', values: { level: 1, save: 'MIGHT' }, spell_hit: { from: 'class' }, spell_dc: { from: 'class' } }, { id: 'bow', label: 'Bow', type: 'weapons', needs: 'attuned', values: { ammo: 6 }, features: [{ id: 'keen', label: 'Keen', modifiers: [{ target: 'wits', amount: '2' }] }] }],
  },
};
const line = (name) => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '' });

const setUp = async () => {
  const db = await makeTestDb();
  await run(db, `CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT,
    players_history TEXT, seen_by TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)`);
  const def = JSON.stringify(GAME);
  await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Peopled', def, def]);
  await new Promise((resolve) => runtime.load(db, resolve));
  await run(db, "INSERT INTO global_settings (key, value) VALUES ('game_system', ?)", [ID]);
  const save = async (username, data, npc, system = ID, label = null) => (await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc, npc_label) VALUES (?, ?, ?, ?, ?)', [username, system, JSON.stringify(data), npc, label])).lastID;
  const gear = { inventory: JSON.stringify([line('Bow'), { ...line('Gale'), type: 'spells' }]) };
  const ids = {
    // The GM's own character, which no NPC's action may ever touch.
    own: await save('gm', { name: 'Mine', wits: 10, ...gear }, 0),
    ogre: await save('gm', { name: 'Ogre Mage', wits: 10, ...gear }, 1),
    nameless: await save('gm', { wits: 10 }, 1, ID, 'Ganger'),
    elsewhere: await save('gm', { wits: 10 }, 1, 'cities_without_number'),
    sam: await save('sam', { name: 'Sam', wits: 14, ...gear }, 0),
  };
  const told = [];
  let connection;
  socketsFactory({ on: (e, cb) => { if (e === 'connection') connection = cb; }, emit: (event, data) => told.push({ event, data }), to: () => ({ emit: () => {} }) },
    db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
  const join = async (who, identity) => {
    const handlers = {};
    const heard = [];
    connection({ id: `as-${who}`, on: (e, fn) => { handlers[e] = fn; }, emit: (event, data) => heard.push({ event, data }), broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
    handlers.identify(identity);
    await drain(db);
    return { ...handlers, refused: () => heard.filter((h) => /Refused$/.test(h.event)).map((h) => h.data.error) };
  };
  const gm = await join('gm', { userName: 'gm', isAdmin: true, token: jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret') });
  const sam = await join('sam', 'sam');
  const of = async (id) => JSON.parse((await get(db, 'SELECT data FROM character_sheets WHERE id = ?', [id])).data);
  return { db, gm, sam, ids, of, told };
};
const pick = { kind: 'pick', list: 'classes', option: 'mage' };

describe('the GM on an NPC\'s sheet', () => {
  it('a class picked though it isn\'t met, its level set, a feature\'s use ticked, worked out, the window told; their own sheet untouched', async () => {
    const { gm, ids, of, told } = await setUp();
    const was = await of(ids.own);
    gm.choicesAction({ ...pick, npc_id: ids.ogre });
    await until(async () => (await of(ids.ogre)).guard === 11, { label: 'the class worked out' });
    gm.choicesAction({ kind: 'level', list: 'classes', option: 'mage', level: 5, npc_id: ids.ogre });
    await until(async () => (await of(ids.ogre)).guard === 15, { label: 'the level worked out' });
    gm.choicesAction({ kind: 'use', feature: 'focus', spent: 1, npc_id: ids.ogre });
    await until(async () => (await of(ids.ogre))._worked.uses.focus.spent === 1, { label: 'the use ticked' });
    expect((await of(ids.ogre))[PICKS_KEY].classes).toEqual([{ option: 'mage', level: 5 }]);
    await until(() => told.filter((t) => t.event === 'sheetUpdated').length === 3, { label: 'the windows told' });
    expect(told.filter((t) => t.event === 'sheetUpdated').map((t) => t.data)).toEqual(Array(3).fill({ npc_id: ids.ogre, system: ID }));
    expect(await of(ids.own)).toEqual(was);
  });

  it('WEAR with a slot, FIRE, answered', async () => {
    const { gm, ids, of } = await setUp();
    gm.itemAction({ kind: 'wear', item: 'bow', npc_id: ids.ogre });
    await until(async () => (await of(ids.ogre))._worked?.items?.find((i) => i.id === 'bow')?.worn === true, { label: 'the Bow worn' });
    gm.itemAction({ kind: 'attune', item: 'bow', npc_id: ids.ogre });
    await until(async () => (await of(ids.ogre))._worked?.items?.find((i) => i.id === 'bow')?.working === true, { label: 'the Bow attuned' });
    const answer = await new Promise((ok) => gm.countAction({ kind: 'spend', line: 0, column: 'ammo', npc_id: ids.ogre }, ok));
    expect(answer).toEqual({ ok: true, now: 5, most: 6 });
    expect(JSON.parse((await of(ids.ogre)).inventory)[0].counts).toEqual({ ammo: 5 });
    expect(JSON.parse((await of(ids.own)).inventory)[0]).not.toHaveProperty('counts');
  });

  it('ROLL FOR IT in the log by the NPC\'s name, else its label, in its token\'s color', async () => {
    const { db, gm, ids, told } = await setUp();
    const token = (await run(db, "INSERT INTO locations (name, x, y, z, shape, owner, color) VALUES ('OGRE', 0, 0, 0, 'enemy_rhombus', 'gm', '#ff8800')")).lastID;
    await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, ?)', [token, ids.ogre]);
    const rolls = () => all(db, 'SELECT username, color, historyString FROM dice_rolls ORDER BY id');
    gm.choicesAction({ kind: 'roll', list: 'omens', npc_id: ids.ogre });
    await until(async () => (await rolls()).length === 1, { label: 'the Ogre\'s roll logged' });
    gm.choicesAction({ kind: 'roll', list: 'omens', npc_id: ids.nameless });
    await until(async () => (await rolls()).length === 2, { label: 'the Ganger\'s roll logged' });
    expect(await rolls()).toEqual([
      { username: 'gm', color: '#ff8800', historyString: expect.stringMatching(/^Ogre Mage rolled Omen/) },
      { username: 'gm', color: '#00ff00', historyString: expect.stringMatching(/^Ganger rolled Omen/) },
    ]);
    expect(told.filter((t) => t.event === 'diceRollBroadcast').map((t) => t.data.userName)).toEqual(['Ogre Mage', 'Ganger']);
  });

  it('only an NPC of the game running: a player\'s sheet, another game\'s NPC, or none, refused', async () => {
    const { db, gm, ids, of } = await setUp();
    for (const npc_id of [ids.sam, ids.elsewhere, 9999, 'x', { id: ids.ogre }]) gm.choicesAction({ ...pick, npc_id });
    await until(() => gm.refused().length === 5, { label: 'five refusals' });
    expect(new Set(gm.refused())).toEqual(new Set(['No such NPC in this game']));
    await drain(db);
    for (const id of [ids.own, ids.sam, ids.elsewhere]) expect(await of(id)).not.toHaveProperty(PICKS_KEY);
  });

  it('what an NPC doesn\'t do yet is refused, never done to the GM\'s own character', async () => {
    const { db, gm, ids, of } = await setUp();
    const was = await of(ids.own);
    gm.levelAction({ kind: 'up', list: 'classes', option: 'mage', npc_id: ids.ogre });
    gm.restTake({ rest: 'long_rest', npc_id: ids.ogre });
    gm.recoverySpend({ pool: 'all', count: 1, npc_id: ids.ogre });
    gm.spendAction({ kind: 'buy', npc_id: ids.ogre });
    await until(() => gm.refused().length === 4, { label: 'each refused' });
    expect(new Set(gm.refused())).toEqual(new Set(['NPCs don\'t do that yet']));
    await drain(db);
    expect(await of(ids.own)).toEqual(was);
  });
});

/** The Ogre a level 3 Mage with its spell, on a token of its own, given to `users` (none: to nobody). */
const given = async (users, shape = 'friendly_rhombus') => {
  const t = await setUp();
  await run(t.db, 'UPDATE character_sheets SET data = ? WHERE id = ?', [JSON.stringify({ ...(await t.of(t.ids.ogre)), [PICKS_KEY]: { classes: [{ option: 'mage', level: 3 }] } }), t.ids.ogre]);
  const token = (await run(t.db, "INSERT INTO locations (name, x, y, z, shape, owner, color, controllers) VALUES ('OGRE', 0, 0, 0, ?, 'gm', '#ff8800', ?)", [shape, JSON.stringify({ all: false, users })])).lastID;
  await run(t.db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, ?)', [token, t.ids.ogre]);
  return { ...t, token, rolls: () => all(t.db, 'SELECT username, color, total, historyString FROM dice_rolls ORDER BY id') };
};

describe('CAST on an NPC', () => {
  it('its slot spent, the log by its name in its token\'s color with the spell\'s save, the window told; then its HIT, from its class', async () => {
    const { gm, ids, of, rolls, told } = await given([]);
    const answer = await new Promise((ok) => gm.castFromPool({ item: 'gale', feature: 'focus', level: 1, npc_id: ids.ogre }, ok));
    expect(answer).toEqual({ ok: true, above: 0 });
    expect((await of(ids.ogre))._worked.pools[0].levels).toEqual([{ level: 1, max: 2, spent: 1 }]);
    expect(await rolls()).toEqual([{ username: 'gm', color: '#ff8800', total: 0, historyString: 'Ogre Mage cast GALE · SLOTS at 1st level\nSAVE: MIGHT · DC 11' }]);
    expect(told.filter((t) => t.event === 'sheetUpdated').map((t) => t.data)).toEqual([{ npc_id: ids.ogre, system: ID }]);
    expect((await of(ids.own))).not.toHaveProperty('_pools_spent');
    await new Promise((ok) => gm.requestSheetRoll({ gear: { line: 1, column: 'hit' }, npc_id: ids.ogre }, ok));
    expect((await rolls())[1].historyString).toMatch(/ rolled Gale HIT \(MAGE\) for Ogre Mage 1d20 \+ @wits/);
  });
});

describe('an NPC rolled from its sheet, opened from the library', () => {
  it('on no token, or several: from its sheet, by its name; read the same; a player can\'t', async () => {
    const { db, gm, sam, ids } = await setUp();
    const read = (who, npc_id) => new Promise((ok) => { who.readGearDice({ text: '@wits + 1', npc_id }, ok); setTimeout(() => ok('nothing'), 400); });
    expect(await read(gm, ids.ogre)).toMatchObject({ ok: true, low: 11 });
    for (let i = 0; i < 2; i += 1) {
      const t = (await run(db, "INSERT INTO locations (name, x, y, z, shape, owner) VALUES ('OGRE', 0, 0, 0, 'enemy_rhombus', 'gm')")).lastID;
      await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, ?)', [t, ids.ogre]);
    }
    expect(await read(gm, ids.ogre)).toMatchObject({ ok: true, low: 11 });
    expect(await read(gm, ids.sam)).toBe('nothing');
    expect(await read(sam, ids.ogre)).toBe('nothing');
  });
});

describe('a player the GM gave the NPC to (the user, 2026-12-15: use it, not change it)', () => {
  it('casts, fires, wears, attunes and ticks on it, as its player would', async () => {
    const { sam, ids, of, rolls } = await given(['sam']);
    const was = await of(ids.sam);
    expect(await new Promise((ok) => sam.castFromPool({ item: 'gale', feature: 'focus', level: 1, npc_id: ids.ogre }, ok))).toEqual({ ok: true, above: 0 });
    expect(await rolls()).toEqual([expect.objectContaining({ username: 'sam', historyString: expect.stringMatching(/^Ogre Mage cast GALE/) })]);
    expect(await new Promise((ok) => sam.countAction({ kind: 'spend', line: 0, column: 'ammo', npc_id: ids.ogre }, ok))).toMatchObject({ ok: true, now: 5 });
    sam.itemAction({ kind: 'wear', item: 'bow', npc_id: ids.ogre });
    await until(async () => (await of(ids.ogre))._worked.items.find((i) => i.id === 'bow')?.worn === true, { label: 'worn' });
    sam.itemAction({ kind: 'attune', item: 'bow', npc_id: ids.ogre });
    await until(async () => (await of(ids.ogre))._worked.items.find((i) => i.id === 'bow')?.attuned === true, { label: 'attuned' });
    sam.choicesAction({ kind: 'use', feature: 'focus', spent: 1, npc_id: ids.ogre });
    await until(async () => (await of(ids.ogre))._worked.uses.focus.spent === 1, { label: 'a use ticked' });
    sam.choicesAction({ kind: 'pool', feature: 'focus', level: 1, spent: 0, npc_id: ids.ogre });
    await until(async () => (await of(ids.ogre))._worked.pools[0].levels[0].spent === 0, { label: 'a slot put back' });
    expect(sam.refused()).toEqual([]);
    // Their own character is never what changed.
    expect(await of(ids.sam)).toEqual(was);
  });

  it('never its picks, levels, installs, a slot\'s count or a level up; nor past a player\'s rules', async () => {
    const { db, sam, ids, of } = await given(['sam']);
    const was = await of(ids.ogre);
    const npc_id = ids.ogre;
    for (const kind of ['pick', 'drop', 'clear', 'level', 'roll', 'learn', 'unlearn', 'recovery']) sam.choicesAction({ kind, list: 'classes', option: 'mage', level: 9, npc_id });
    for (const kind of ['install', 'uninstall', 'slots']) sam.itemAction({ kind, item: 'bow', slot: 'attuned', count: 9, npc_id });
    sam.levelAction({ kind: 'up', list: 'classes', option: 'mage', npc_id });
    await until(() => sam.refused().length === 12, { label: 'twelve refusals' });
    expect(new Set(sam.refused())).toEqual(new Set(['Only the GM changes an NPC\'s sheet']));
    // ATTUNE before WEAR: the GM's own ANYWAY aside, refused as on their own sheet.
    sam.itemAction({ kind: 'attune', item: 'bow', npc_id });
    await until(() => sam.refused().length === 13, { label: 'the thirteenth' });
    expect(sam.refused()[12]).toBe('Wear Bow first');
    await drain(db);
    expect(await of(npc_id)).toEqual(was);
  });

  it('only while it is theirs: not given, given to another, or turned an enemy', async () => {
    for (const t of [await given([]), await given(['rook']), await given(['sam'], 'enemy_rhombus')]) {
      t.sam.itemAction({ kind: 'wear', item: 'bow', npc_id: t.ids.ogre });
      await until(() => t.sam.refused().length === 1, { label: 'refused' });
      expect(t.sam.refused()).toEqual(['The GM hasn\'t given you this NPC']);
      await drain(t.db);
      expect((await t.of(t.ids.ogre))).not.toHaveProperty('_worn');
    }
    const t = await given(['sam']);
    await run(t.db, "UPDATE locations SET controllers = NULL WHERE id = ?", [t.token]);
    t.sam.countAction({ kind: 'spend', line: 0, column: 'ammo', npc_id: t.ids.ogre }, () => {});
    await until(() => t.sam.refused().length === 1, { label: 'refused once taken back' });
  });
});

describe('anyone else', () => {
  it('a player naming an NPC is refused, and nothing is done to it or to them; on their own sheet, as ever', async () => {
    const { db, sam, ids, of } = await setUp();
    sam.choicesAction({ ...pick, npc_id: ids.ogre });
    const answer = [];
    sam.countAction({ kind: 'spend', line: 0, column: 'ammo', npc_id: ids.ogre }, (a) => answer.push(a));
    await until(() => sam.refused().length === 2, { label: 'both refused' });
    expect(sam.refused().sort()).toEqual(['Only the GM changes an NPC\'s sheet', 'The GM hasn\'t given you this NPC']);
    await drain(db);
    expect(await of(ids.ogre)).not.toHaveProperty(PICKS_KEY);
    expect(await of(ids.sam)).not.toHaveProperty(PICKS_KEY);
    sam.choicesAction(pick);
    await until(async () => !!(await of(ids.sam))[PICKS_KEY], { label: 'their own pick' });
  });
});
