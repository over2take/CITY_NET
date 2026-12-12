import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'module';
import jwt from 'jsonwebtoken';
import { makeTestDb, run, all } from './helpers/testDb.js';
import { drain, until } from './helpers/until.js';

/**
 * Material components (9d6d1; approved mockup docs/mockups/material-components.html, 2026-12-12, all A): a column kind ITEMS
 * NEEDED (`items`), the game's items each line needs with how many and whether a use USES them, on any type (answer 5A).
 * Checked, carried in an ITEMS file and the system file; and when a spell is cast, what the caster carries of each. A cast
 * without them is never stopped and nothing is taken off: the GM's line alone says what was missing or is used (answer 2A).
 */

process.env.JWT_SECRET = 'test-secret';
process.env.DICE_ANIM_MS = '0';
const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { typesOf, typesShown, valueProblem, itemValues, itemsKnown, lineColumns } = require_('../systemBuilder/itemTypes');
const { parseCatalogue } = require_('../shops/catalogueParse');
const { readItemsFile } = require_('../systemBuilder/itemsImport');
const { buildFile, readFile } = require_('../systemBuilder/citysys');
const { castAction, castLine, castLineGm, materialsOf, materialNotes } = require_('../systemBuilder/casting');
const runtime = require_('../systemBuilder/runtime');
const socketsFactory = (await import('../sockets/index.js')).default;

const SPELLS = { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [
  { id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'materials', label: 'MATERIALS', kind: 'items' },
] };
// On a type that isn't spells too (answer 5A): a kit needing its parts.
const GEAR = { id: 'gear', label: 'GEAR', one: 'Gear', columns: [{ id: 'weight', label: 'WEIGHT', kind: 'number' }, { id: 'parts', label: 'PARTS', kind: 'items' }] };
const GAME = {
  format: 1, name: 'Materials',
  items: {
    types: [GEAR, SPELLS],
    list: [
      { id: 'sulfur', label: 'Sulfur Pinch', type: 'gear' },
      { id: 'mirror', label: 'Silver Mirror', type: 'gear', values: { weight: 1 } },
      { id: 'chalk', label: 'Chalk', type: 'gear' },
      { id: 'kit', label: 'Ritual Kit', type: 'gear', values: { parts: [{ item: 'chalk', count: 2 }] } },
      { id: 'fan', label: 'Ember Fan', type: 'spells', values: { level: 0, damage: '3d6 FIRE', materials: [{ item: 'sulfur', count: 1, used: true }] } },
      { id: 'blink', label: 'Blink Step', type: 'spells', values: { level: 0, materials: [{ item: 'mirror', count: 1 }, { item: 'chalk', count: 2, used: true }] } },
      { id: 'spark', label: 'Spark', type: 'spells', values: { level: 0, damage: '1d10' } },
    ],
  },
};
const problemsOf = (def) => checkDefinition(def).problems;
const ANY = { known: () => true, refused: (n) => `@${n}` };
const column = (def = GAME, type = 'spells', id = 'materials') => typesOf(def).find((t) => t.id === type).columns.find((c) => c.id === id);
const withItem = (id, values) => ({ ...GAME, items: { ...GAME.items, list: GAME.items.list.map((i) => (i.id === id ? { ...i, values: { ...i.values, ...values } } : i)) } });
const line = (name, more = {}) => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', ...more });

describe('ITEMS NEEDED on a type', () => {
  it('on a type of spells and on one that isn\'t: no problems', () => {
    expect(problemsOf(GAME)).toEqual([]);
  });

  it('read with the game\'s items, each by id and name, a name of only spaces by its id', () => {
    const def = { ...GAME, items: { ...GAME.items, list: [...GAME.items.list, { id: 'blank', label: '  ', type: 'gear' }] } };
    expect(itemsKnown(def).slice(0, 2)).toEqual([{ id: 'sulfur', label: 'Sulfur Pinch' }, { id: 'mirror', label: 'Silver Mirror' }]);
    expect(itemsKnown(def).at(-1)).toEqual({ id: 'blank', label: 'blank' });
    expect(column().items).toEqual(itemsKnown(GAME));
    expect(column(GAME, 'gear', 'parts').items).toEqual(itemsKnown(GAME));
    // Another kind of column isn't told them.
    expect(column(GAME, 'spells', 'level').items).toBeUndefined();
  });

  it('its column takes nothing more than a name, said by the kind\'s own name', () => {
    const def = { ...GAME, items: { ...GAME.items, types: [{ ...GEAR, columns: [{ id: 'parts', label: 'PARTS', kind: 'items', options: ['A'] }] }, SPELLS] } };
    const problems = problemsOf(def).filter((p) => p.where.startsWith('type gear, column parts'));
    expect(problems).toHaveLength(1);
    expect(problems[0].message).toMatch(/ITEMS NEEDED column/);
  });
});

describe('its values', () => {
  const problem = (value, c = column()) => valueProblem(c, value, ANY);

  it('items of the game, each with how many 1 to 99, USED on or unsaid', () => {
    expect(problem([{ item: 'sulfur', count: 1, used: true }, { item: 'mirror', count: 99 }])).toBeNull();
    expect(problem([{ item: 'chalk', count: 0 }])).toBe('How many: 1 to 99');
    expect(problem([{ item: 'chalk', count: 100 }])).toBe('How many: 1 to 99');
    expect(problem([{ item: 'chalk', count: 1.5 }])).toBe('How many: 1 to 99');
    expect(problem([{ item: 'chalk' }])).toBe('How many: 1 to 99');
    expect(problem([{ item: 'chalk', count: 1, used: false }])).toBe('USED is on, or unsaid');
  });

  it('none at all, or not a list, is no value', () => {
    for (const v of [[], 'Sulfur Pinch', null, { item: 'sulfur', count: 1 }]) expect(problem(v)).toBe('Some of the game\'s items, each with how many');
  });

  it('an item that isn\'t one, twice, or with more than it says', () => {
    expect(problem([{ item: 'rope', count: 1 }])).toBe('No item is called rope');
    expect(problem([{ item: 3, count: 1 }])).toBe('An item of this game');
    expect(problem([{ item: 'chalk', count: 1 }, { item: 'chalk', count: 2 }])).toBe('Chalk is there twice');
    expect(problem([{ item: 'chalk', count: 1, price: 2 }])).toBe('Each an item, how many, and whether a use takes them');
    expect(problem(['chalk'])).toBe('Each an item, how many, and whether a use takes them');
  });

  it('at most 10 items', () => {
    const list = Array.from({ length: 11 }, (_, k) => ({ id: `i${k}`, label: `I${k}`, type: 'gear' }));
    const def = { ...GAME, items: { ...GAME.items, list } };
    const needs = list.map((i) => ({ item: i.id, count: 1 }));
    expect(problem(needs.slice(0, 10), column(def))).toBeNull();
    expect(problem(needs, column(def))).toBe('At most 10 items');
  });

  it('an item needing itself is a problem on the item; another item\'s isn\'t', () => {
    const problems = problemsOf(withItem('kit', { parts: [{ item: 'kit', count: 1 }] }));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatchObject({ message: 'An item can\'t need itself' });
    expect(problems[0].where).toMatch(/parts$/);
  });

  it('an item\'s values keep one that fits, drop one that doesn\'t; a line of its name takes it', () => {
    const fan = GAME.items.list.find((i) => i.id === 'fan');
    expect(itemValues(GAME, fan, ANY).materials).toEqual([{ item: 'sulfur', count: 1, used: true }]);
    expect(itemValues(GAME, { ...fan, values: { ...fan.values, materials: [{ item: 'rope', count: 1 }] } }, ANY).materials).toBeUndefined();
    expect(lineColumns(GAME, line('Ember Fan'), GAME.items.list, ANY).values.materials).toEqual([{ item: 'sulfur', count: 1, used: true }]);
  });
});

describe('when a spell is cast', () => {
  const VESNA = { name: 'Vesna', inventory: JSON.stringify([
    line('Ember Fan'), line('Blink Step'), line('Spark'),
    line('Silver Mirror'), line('Chalk', { qty: 2, carry: 'readied' }), line('chalk ', { qty: 3 }),
    // Not carried: left behind, not counted.
    line('Sulfur Pinch', { qty: 5, carry: 'stashed' }),
  ]) };
  const item = (id) => GAME.items.list.find((i) => i.id === id);

  it('each item it needs, with how many the caster carries: their carried lines of its name, each line\'s QTY', () => {
    expect(materialsOf(GAME, item('fan'), VESNA)).toEqual([{ item: 'sulfur', label: 'Sulfur Pinch', count: 1, used: true, has: 0 }]);
    expect(materialsOf(GAME, item('blink'), VESNA)).toEqual([
      { item: 'mirror', label: 'Silver Mirror', count: 1, used: false, has: 1 },
      { item: 'chalk', label: 'Chalk', count: 2, used: true, has: 5 },
    ]);
    expect(materialsOf(GAME, item('spark'), VESNA)).toEqual([]);
    // A value that doesn't fit is none.
    const odd = withItem('fan', { materials: [{ item: 'rope', count: 1 }] });
    expect(materialsOf(odd, odd.items.list.find((i) => i.id === 'fan'), VESNA)).toEqual([]);
  });

  it('the GM\'s notes: what is missing, else what a cast uses; nothing for one carried and kept', () => {
    expect(materialNotes([{ label: 'Sulfur Pinch', count: 1, used: true, has: 0 }])).toEqual(['WITHOUT SULFUR PINCH ×1 (HAS 0)']);
    expect(materialNotes([{ label: 'Chalk', count: 3, used: false, has: 2 }])).toEqual(['WITHOUT CHALK ×3 (HAS 2)']);
    expect(materialNotes([{ label: 'Chalk', count: 2, used: true, has: 2 }])).toEqual(['USES 2 CHALK (HAS 2)']);
    expect(materialNotes([{ label: 'Silver Mirror', count: 1, used: false, has: 1 }])).toEqual([]);
    expect(materialNotes(undefined)).toEqual([]);
  });

  it('never stops a cast; the line players see is as before, the GM\'s has the notes under it', () => {
    const fan = castAction(GAME, VESNA, { item: 'fan' }, { gm: false });
    expect(fan).toMatchObject({ ok: true, materials: [{ label: 'Sulfur Pinch', has: 0 }] });
    expect(castLine('Vesna', fan)).toBe('Vesna cast EMBER FAN · a cantrip, nothing spent');
    expect(castLineGm('Vesna', fan)).toBe('Vesna cast EMBER FAN · a cantrip, nothing spent\nWITHOUT SULFUR PINCH ×1 (HAS 0)');
    const blink = castAction(GAME, VESNA, { item: 'blink' }, { gm: false });
    expect(castLineGm('Vesna', blink)).toBe('Vesna cast BLINK STEP · a cantrip, nothing spent\nUSES 2 CHALK (HAS 5)');
    const spark = castAction(GAME, VESNA, { item: 'spark' }, { gm: false });
    expect(castLineGm('Vesna', spark)).toBe(castLine('Vesna', spark));
  });
});

describe('an ITEMS file', () => {
  const read = (...lines) => readItemsFile(GAME, lines.join('\n'));
  const values = (r, id) => r.items.list.find((i) => i.id === id).values;

  it('items by name or id, ; between, x and how many (1 unsaid), USED in any case, USED UP as first written', () => {
    const r = read('[spells]', 'name, materials', 'Ember Fan, "sulfur pinch X2 Used Up; mirror"', 'Spark, Chalk ×3 USED');
    expect(r.skipped).toEqual([]);
    expect(values(r, 'fan').materials).toEqual([{ item: 'sulfur', count: 2, used: true }, { item: 'mirror', count: 1 }]);
    expect(values(r, 'spark').materials).toEqual([{ item: 'chalk', count: 3, used: true }]);
    expect(r.changed.items.find((c) => c.item === 'Ember Fan').parts).toEqual([{ part: 'materials', from: 'Sulfur Pinch x1 used', to: 'Sulfur Pinch x2 used; Silver Mirror x1' }]);
  });

  it('the same items said again change nothing, in whatever order their parts were kept', () => {
    const kept = withItem('fan', { materials: [{ used: true, count: 1, item: 'sulfur' }] });
    const r = readItemsFile(kept, '[spells]\nname, materials\nEmber Fan, Sulfur Pinch x1 used\n');
    expect(r.changed.items).toEqual([]);
    expect(r.same).toBe(1);
  });

  it('- takes them away', () => {
    const r = read('[spells]', 'name, materials', 'Ember Fan, -');
    expect('materials' in values(r, 'fan')).toBe(false);
  });

  it('an item that isn\'t one, or how many that isn\'t, skips the line, saying why', () => {
    const r = read('[spells]', 'name, materials', 'Ember Fan, Bat Guano', 'Spark, Chalk x0', 'Blink Step, Chalk; Chalk');
    expect(r.skipped).toEqual([
      { line: 3, message: 'Ember Fan: MATERIALS: no item is called Bat Guano' },
      { line: 4, message: 'Spark: MATERIALS: How many: 1 to 99' },
      { line: 5, message: 'Blink Step: MATERIALS: Chalk is there twice' },
    ]);
  });

  it('an item made by a row above is known; an item needing itself skips its line', () => {
    const r = read('[gear]', 'name, parts', 'Candle, ', 'Altar Kit, Candle x4', 'Ritual Kit, Ritual Kit');
    expect(r.skipped).toEqual([{ line: 5, message: 'Ritual Kit: PARTS: an item can\'t need itself' }]);
    const candle = r.items.list.find((i) => i.label === 'Candle');
    expect(r.items.list.find((i) => i.label === 'Altar Kit').values.parts).toEqual([{ item: candle.id, count: 4 }]);
  });
});

describe('a shop\'s catalogue', () => {
  it('ITEMS NEEDED is neither read nor said left blank: a line bought takes the item\'s own', () => {
    const types = typesShown(GAME, GAME.items.list);
    const notes = [];
    const out = parseCatalogue('[spells]\r\nname, price, level, materials\r\nEmber Fan, 50, 0, Chalk x2\r\nSpark, 5, 0, \r\n', { types, names: ANY, notes });
    const lines = out.sections['type:spells'];
    expect(lines.map((l) => l.fields)).toEqual([{ level: 0 }, { level: 0 }]);
    expect(notes.filter((n) => /MATERIALS/.test(n.message))).toEqual([]);
  });
});

describe('the system file', () => {
  it('carries the kind and its values back unchanged', () => {
    const file = buildFile({ definition: GAME, version: 1, origin: 'sys_materialsmaterials' });
    const back = readFile(JSON.stringify(file));
    expect(back.problems).toEqual([]);
    expect(back.file.definition.items).toEqual(GAME.items);
  });
});

describe('through the sockets', () => {
  it('the GM hears what was missing or used; the player, and the history replayed to them, only the cast', async () => {
    const db = await makeTestDb();
    await run(db, `CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT,
      players_history TEXT, seen_by TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)`);
    const ID = 'sys_materialsmaterial1';
    const def = JSON.stringify(GAME);
    await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Materials', def, def]);
    await new Promise((resolve) => runtime.load(db, resolve));
    await run(db, 'INSERT INTO global_settings (key, value) VALUES (\'game_system\', ?)', [ID]);
    await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (\'vesna\', ?, ?, 0)', [ID, JSON.stringify({ name: 'Vesna',
      inventory: JSON.stringify([line('Ember Fan'), line('Spark'), line('Blink Step'), line('Silver Mirror'), line('Chalk', { qty: 2 })]) })]);
    const shared = [];
    let connection;
    socketsFactory({ on: (e, cb) => { if (e === 'connection') connection = cb; }, emit: (event, data) => shared.push({ event, data }), to: () => ({ emit: () => {} }) },
      db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
    const join = async (who, identity) => {
      const handlers = {};
      const heard = [];
      connection({ id: `materials-${who}`, on: (e, fn) => { handlers[e] = fn; }, emit: (event, d) => heard.push({ event, data: d }), broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
      handlers.identify(identity);
      await drain(db);
      return { handlers, heard };
    };
    const gm = await join('gm', { userName: 'gm', isAdmin: true, token: jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret') });
    const vesna = await join('vesna', 'vesna');
    const rolls = (who) => who.heard.filter((e) => e.event === 'diceRollBroadcast').map((e) => e.data.historyString);
    const cast = (item) => new Promise((resolve) => vesna.handlers.castFromPool({ item }, resolve));

    // Missing: the GM's line says so, Vesna's doesn't; neither goes out to everyone alike.
    expect(await cast('fan')).toEqual({ ok: true, above: 0 });
    await until(() => rolls(gm).length === 1 && rolls(vesna).length === 1, { label: 'each told the cast' });
    expect(rolls(gm)).toEqual(['Vesna cast EMBER FAN · a cantrip, nothing spent\nWITHOUT SULFUR PINCH ×1 (HAS 0)']);
    expect(rolls(vesna)).toEqual(['Vesna cast EMBER FAN · a cantrip, nothing spent']);
    expect(shared.filter((e) => e.event === 'diceRollBroadcast')).toEqual([]);

    // Used and carried: the same, kept for the history as each would see it.
    expect(await cast('blink')).toEqual({ ok: true, above: 0 });
    await until(() => rolls(gm).length === 2 && rolls(vesna).length === 2, { label: 'each told the second cast' });
    expect(rolls(gm)[1]).toBe('Vesna cast BLINK STEP · a cantrip, nothing spent\nUSES 2 CHALK (HAS 2)');
    expect(rolls(vesna)[1]).toBe('Vesna cast BLINK STEP · a cantrip, nothing spent');

    // No materials: one line for all, as a cast always went.
    expect(await cast('spark')).toEqual({ ok: true, above: 0 });
    await until(() => shared.some((e) => e.event === 'diceRollBroadcast'), { label: 'the plain cast told to all' });
    expect(shared.filter((e) => e.event === 'diceRollBroadcast').map((e) => e.data.historyString)).toEqual(['Vesna cast SPARK · a cantrip, nothing spent']);

    expect(await all(db, 'SELECT historyString, players_history FROM dice_rolls ORDER BY id')).toEqual([
      { historyString: 'Vesna cast EMBER FAN · a cantrip, nothing spent\nWITHOUT SULFUR PINCH ×1 (HAS 0)', players_history: 'Vesna cast EMBER FAN · a cantrip, nothing spent' },
      { historyString: 'Vesna cast BLINK STEP · a cantrip, nothing spent\nUSES 2 CHALK (HAS 2)', players_history: 'Vesna cast BLINK STEP · a cantrip, nothing spent' },
      { historyString: 'Vesna cast SPARK · a cantrip, nothing spent', players_history: null },
    ]);
    // Nothing is taken off her gear.
    const sheet = JSON.parse((await all(db, 'SELECT data FROM character_sheets WHERE username = \'vesna\''))[0].data);
    expect(JSON.parse(sheet.inventory).find((l) => l.name === 'Chalk').qty).toBe(2);
  });
});
