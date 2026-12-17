import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'module';
import { makeTestDb, run, all } from './helpers/testDb.js';
import { drain, until } from './helpers/until.js';

/**
 * A spell's details when cast (9d6a2; approved mockup docs/mockups/spell-details.html, 2026-12-11): CAST answers how many
 * levels above the spell's own it was paid, and the DAMAGE rolled after adds its PER LEVEL ABOVE dice that many times
 * (answer 1A); the log's line names its MARKs that are on (answer 4B) and its SAVE's words, the DC as the GM wrote it for the
 * player to work out (answer 2A). Nothing here stops a cast.
 */

process.env.JWT_SECRET = 'test-secret';
const require_ = createRequire(import.meta.url);
const { castAction, castLine, spellDetails } = require_('../systemBuilder/casting');
const { rollGear } = require_('../systemBuilder/gearRolls');
const { WORN_KEY } = require_('../systemBuilder/items');
const { PICKS_KEY } = require_('../systemBuilder/choices');
const runtime = require_('../systemBuilder/runtime');
const socketsFactory = require_('../sockets/index.js');

const SLOTS = { name: 'SPELL SLOTS', shape: 'level', levels: { 1: '2', 2: '1', 3: '1' }, refill: { rests: ['long_rest'] } };
const PACT = { name: 'PACT MAGIC', shape: 'one', count: '2', at: '3', refill: { rests: ['long_rest'] } };
const MANA = { name: 'MANA', shape: 'points', count: '9', refill: { rests: ['long_rest'] } };
const SPELLS = { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [
  { id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'cost', label: 'COST', kind: 'number' },
  { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'save', label: 'SAVE', kind: 'text' }, { id: 'higher', label: 'AT HIGHER LEVELS', kind: 'per_level' },
  { id: 'ritual', label: 'Ritual', kind: 'mark' }, { id: 'concentration', label: 'CONCENTRATION', kind: 'mark' },
] };
const GAME = {
  format: 1, name: 'Detailed', rests: { long_rest: { name: 'Long rest' } },
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, again: true, options: [
    { id: 'mage', label: 'Mage', features: [{ id: 'arcana', label: 'Arcana', pool: SLOTS }] },
    { id: 'warlock', label: 'Warlock', features: [{ id: 'pact', label: 'Pact', pool: PACT }] },
    { id: 'adept', label: 'Adept', features: [{ id: 'mana', label: 'Mana', pool: MANA }] },
  ] }],
  items: {
    types: [SPELLS],
    list: [
      { id: 'lance', label: 'Thunder Lance', type: 'spells', values: { hit: '1d20 + 5', level: 1, cost: 2, damage: '2d8 LIGHTNING', higher: '1d8', concentration: true } },
      { id: 'burst', label: 'Fireburst', type: 'spells', values: { level: 2, damage: '3d6 FIRE', save: 'DEX · DC 8 + PROF + WIS · HALF', higher: '1d6 + 1', ritual: true } },
      { id: 'bolt', label: 'Bolt', type: 'spells', values: { level: 1, damage: '1d10' } },
      { id: 'spark', label: 'Spark', type: 'spells', values: { level: 0, damage: '1d10', higher: '1d10', save: '  ' } },
    ],
  },
};
const line = (name) => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '' });
const VESNA = { name: 'Vesna', inventory: JSON.stringify(['Thunder Lance', 'Fireburst', 'Bolt', 'Spark'].map(line)),
  [PICKS_KEY]: { classes: [{ option: 'mage', level: 5 }, { option: 'warlock', level: 1 }, { option: 'adept', level: 1 }] } };
const cast = (action) => castAction(GAME, VESNA, action, { gm: true });
/** Dice that answer in turn. */
const dice = (...answers) => { let i = 0; return () => answers[i++ % answers.length]; };

describe('what a spell says beyond its level', () => {
  it('its PER LEVEL ABOVE dice, its MARKs that are on by their names, its SAVE\'s words', () => {
    const [lance, burst, bolt, spark] = GAME.items.list;
    expect(spellDetails(GAME, lance)).toEqual({ perLevel: '1d8', marks: ['CONCENTRATION'], save: null });
    expect(spellDetails(GAME, burst)).toEqual({ perLevel: '1d6 + 1', marks: ['RITUAL'], save: 'DEX · DC 8 + PROF + WIS · HALF' });
    expect(spellDetails(GAME, bolt)).toEqual({ perLevel: null, marks: [], save: null });
    // Words that are only spaces are no SAVE.
    expect(spellDetails(GAME, spark).save).toBeNull();
  });

  it('a SAVE by its name where its id is another; a TEXT column of another name isn\'t one', () => {
    const renamed = { ...GAME, items: { ...GAME.items, types: [{ ...SPELLS, columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'range', label: 'RANGE', kind: 'text' }, { id: 'resist', label: 'Save', kind: 'text' }] }],
      list: [{ id: 'x', label: 'X', type: 'spells', values: { level: 1, resist: 'CON', range: '60 ft' } }] } };
    expect(spellDetails(renamed, renamed.items.list[0]).save).toBe('CON');
    const none = { ...renamed, items: { ...renamed.items, list: [{ id: 'y', label: 'Y', type: 'spells', values: { level: 1, range: '60 ft' } }] } };
    expect(spellDetails(none, none.items.list[0]).save).toBeNull();
  });
});

describe('CAST says how far above its own level', () => {
  it('a slot BY SPELL LEVEL: its level less the spell\'s, said with the dice it adds', () => {
    const done = cast({ item: 'lance', feature: 'arcana', level: 3 });
    expect(done).toMatchObject({ ok: true, above: 2, marks: ['CONCENTRATION'], save: null, words: 'SPELL SLOTS at 3rd level (2 levels higher: +1d8 each)' });
    expect(cast({ item: 'lance', feature: 'arcana', level: 2 }).words).toBe('SPELL SLOTS at 2nd level (1 level higher: +1d8 each)');
    expect(cast({ item: 'lance', feature: 'arcana', level: 1 })).toMatchObject({ above: 0, words: 'SPELL SLOTS at 1st level' });
  });

  it('a spell without PER LEVEL ABOVE: still counted, its extra dice by hand as before', () => {
    expect(cast({ item: 'bolt', feature: 'arcana', level: 2 })).toMatchObject({ above: 1, words: 'SPELL SLOTS at 2nd level (cast higher: extra dice by hand)' });
  });

  it('ONE LEVEL: the pool\'s level less the spell\'s', () => {
    expect(cast({ item: 'burst', feature: 'pact' })).toMatchObject({ above: 1, words: 'PACT MAGIC at 3rd level (1 level higher: +1d6 + 1 each)' });
  });

  it('points and cantrips: none above', () => {
    expect(cast({ item: 'lance', feature: 'mana' })).toMatchObject({ above: 0, words: '2 MANA' });
    expect(cast({ item: 'spark' })).toMatchObject({ above: 0, words: 'a cantrip, nothing spent', marks: [], save: null });
  });

  it('the log\'s line: its MARKs; its SAVE said on its DAMAGE\'s line instead (2026-12-12)', () => {
    expect(castLine('Vesna', cast({ item: 'burst', feature: 'arcana', level: 3 })))
      .toBe('Vesna cast FIREBURST · SPELL SLOTS at 3rd level (1 level higher: +1d6 + 1 each) · RITUAL');
    expect(castLine('Vesna', cast({ item: 'lance', feature: 'arcana', level: 1 }))).toBe('Vesna cast THUNDER LANCE · SPELL SLOTS at 1st level · CONCENTRATION');
    expect(castLine('Vesna', cast({ item: 'bolt', feature: 'arcana', level: 1 }))).toBe('Vesna cast BOLT · SPELL SLOTS at 1st level');
    // One said before 9d6a2, with no marks or save, as it was.
    expect(castLine('Wren', { name: 'Hex', words: '1 MANA' })).toBe('Wren cast HEX · 1 MANA');
  });
});

describe('the DAMAGE rolled after a cast higher', () => {
  const roll = (index, above, column = 'damage', rng = dice(0)) => rollGear(GAME, VESNA, index, column, { rng, who: 'Vesna', above });

  it('dice of one kind made more: 2 levels of 1d8 on 2d8 LIGHTNING is 2d8 + 2d8, of its type', () => {
    const r = roll(0, 2);
    expect(r.ok).toBe(true);
    expect(r.text).toBe('2d8 + 2d8 LIGHTNING');
    expect(r.dice.map((d) => d.rolls.length)).toEqual([2, 2]);
    expect(r.parts).toEqual([{ value: 4, label: 'LIGHTNING', type: 'lightning' }]);
    expect(r.history).toBe('Vesna rolled Thunder Lance DAMAGE 2d8 + 2d8 LIGHTNING [(1, 1) + (1, 1)] = 4 LIGHTNING DMG');
  });

  it('anything else, each in brackets: 1d6 + 1 twice', () => {
    expect(roll(1, 2).text).toBe('3d6 + (1d6 + 1) + (1d6 + 1) FIRE');
    expect(roll(1, 2).value).toBe(3 + 2 + 2);
  });

  it('nothing more without levels above, or without PER LEVEL ABOVE, or for a column not DAMAGE', () => {
    expect(roll(0, 0).text).toBe('2d8 LIGHTNING');
    expect(roll(0, -1).text).toBe('2d8 LIGHTNING');
    expect(roll(0, 1.5).text).toBe('2d8 LIGHTNING');
    expect(roll(2, 3).text).toBe('1d10');
    expect(roll(0, 2, 'hit').text).toBe('1d20 + 5');
  });

  it('plain dice too, and never more than 20 levels', () => {
    const plain = { ...GAME, items: { ...GAME.items, list: [{ ...GAME.items.list[0], values: { ...GAME.items.list[0].values, damage: '2d8' } }] } };
    expect(rollGear(plain, VESNA, 0, 'damage', { rng: dice(0), who: 'Vesna', above: 2 }).text).toBe('2d8 + 2d8');
    expect(roll(0, 99).text).toBe('2d8 + 20d8 LIGHTNING');
  });
});

describe('through the sockets', () => {
  it('CAST answers its levels above; the DAMAGE asked with them adds the dice; the log says the marks and the save', async () => {
    const db = await makeTestDb();
    await run(db, `CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT,
      players_history TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)`);
    const ID = 'sys_castdetails12345';
    const def = JSON.stringify(GAME);
    await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Detailed', def, def]);
    await new Promise((resolve) => runtime.load(db, resolve));
    await run(db, 'INSERT INTO global_settings (key, value) VALUES (\'game_system\', ?)', [ID]);
    await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (\'vesna\', ?, ?, 0)', [ID, JSON.stringify({ ...VESNA, [WORN_KEY]: { lance: { attuned: true }, burst: { attuned: true } } })]);
    let connection;
    socketsFactory({ on: (e, cb) => { if (e === 'connection') connection = cb; }, emit: () => {}, to: () => ({ emit: () => {} }) },
      db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
    const handlers = {};
    connection({ id: 'details-vesna', on: (e, fn) => { handlers[e] = fn; }, emit: () => {}, broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
    handlers.identify('vesna');
    await drain(db);
    const lines = async () => (await all(db, 'SELECT historyString FROM dice_rolls ORDER BY id')).map((r) => r.historyString);

    const answers = [];
    handlers.castFromPool({ item: 'lance', feature: 'arcana', level: 3 }, (a) => answers.push(a));
    await until(() => answers.length === 1, { label: 'the cast answered' });
    expect(answers).toEqual([{ ok: true, above: 2 }]);
    expect(await lines()).toEqual(['Vesna cast THUNDER LANCE · SPELL SLOTS at 3rd level (2 levels higher: +1d8 each) · CONCENTRATION']);
    handlers.requestSheetRoll({ gear: { line: 0, column: 'damage', above: 2 } });
    await until(async () => (await lines()).length === 2, { label: 'the damage logged' });
    expect((await lines())[1]).toMatch(/^Vesna rolled Thunder Lance DAMAGE 2d8 \+ 2d8 LIGHTNING \[/);

    // A level that isn't whole adds nothing.
    handlers.requestSheetRoll({ gear: { line: 0, column: 'damage', above: '2' } });
    await until(async () => (await lines()).length === 3, { label: 'the plain damage logged' });
    expect((await lines())[2]).toMatch(/^Vesna rolled Thunder Lance DAMAGE 2d8 LIGHTNING \[/);

    // The SAVE's words in the cast's line.
    handlers.castFromPool({ item: 'burst', feature: 'arcana', level: 2 }, (a) => answers.push(a));
    await until(() => answers.length === 2, { label: 'the second cast answered' });
    expect(answers[1]).toEqual({ ok: true, above: 0 });
    expect((await lines())[3]).toBe('Vesna cast FIREBURST · SPELL SLOTS at 2nd level · RITUAL');
    // Its DAMAGE after it says the SAVE, and what it does on one.
    handlers.requestSheetRoll({ gear: { line: 1, column: 'damage' } });
    await until(async () => (await lines()).length === 5, { label: 'the save\'s damage logged' });
    expect((await lines())[4]).toMatch(/^Vesna rolled Fireburst DAMAGE 3d6 FIRE \[.*\] = \d+ FIRE DMG → \d+ FIRE DMG on a save\nSAVE: DEX · DC 8 \+ PROF \+ WIS$/);
  });
});

describe('the SAVE on its DAMAGE\'s line (2026-12-12)', () => {
  const roll = (data, index, column = 'damage', rng = dice(0.5), def = GAME) => rollGear(def, data, index, column, { rng, who: 'Vesna' });

  it('HALF: what a made save leaves, each type\'s half rounded down', () => {
    // 0.5 of a d6 is a 4: 3d6 is 12, half 6.
    const r = roll(VESNA, 1);
    // Two lines (2026-12-12, "hard to read"): what a save leaves after the damage, the SAVE's words under it, HALF left out.
    expect(r.history).toBe('Vesna rolled Fireburst DAMAGE 3d6 FIRE [(4, 4, 4)] = 12 FIRE DMG → 6 FIRE DMG on a save\nSAVE: DEX · DC 8 + PROF + WIS');
    // An odd total: 3 of a d6 three times is 9, half 4.
    expect(roll(VESNA, 1, 'damage', dice(0.4)).history).toMatch(/= 9 FIRE DMG → 4 FIRE DMG on a save\nSAVE: /);
  });

  it('two types halved each; plain dice halved as one number', () => {
    const two = { ...GAME, items: { ...GAME.items, list: GAME.items.list.map((i) => (i.id === 'burst' ? { ...i, values: { ...i.values, damage: '1d6 FIRE + 1d6 COLD' } } : i)) } };
    expect(roll(VESNA, 1, 'damage', dice(0.4), two).history).toMatch(/= 3 FIRE \+ 3 COLD DMG \(6\) → 1 FIRE \+ 1 COLD DMG on a save\nSAVE: DEX · DC 8 \+ PROF \+ WIS$/);
    const plain = { ...GAME, items: { ...GAME.items, list: GAME.items.list.map((i) => (i.id === 'burst' ? { ...i, values: { ...i.values, damage: '3d6' } } : i)) } };
    expect(roll(VESNA, 1, 'damage', dice(0.5), plain).history).toBe('Vesna rolled Fireburst DAMAGE 3d6 [(4, 4, 4) = 12] → 6 on a save\nSAVE: DEX · DC 8 + PROF + WIS');
  });

  it('words with no HALF said as written; no SAVE, nothing; never on its HIT', () => {
    const negates = { ...GAME, items: { ...GAME.items, list: GAME.items.list.map((i) => (i.id === 'burst' ? { ...i, values: { ...i.values, save: 'CON · NEGATES' } } : i)) } };
    expect(roll(VESNA, 1, 'damage', dice(0.5), negates).history).toMatch(/= 12 FIRE DMG\nSAVE: CON · NEGATES$/);
    // HALF alone: the number, and no SAVE line left to say.
    const halfOnly = { ...GAME, items: { ...GAME.items, list: GAME.items.list.map((i) => (i.id === 'burst' ? { ...i, values: { ...i.values, save: 'half' } } : i)) } };
    expect(roll(VESNA, 1, 'damage', dice(0.5), halfOnly).history).toMatch(/= 12 FIRE DMG → 6 FIRE DMG on a save$/);
    expect(roll(VESNA, 0).history).not.toMatch(/SAVE/);
    // Spark's SAVE is only spaces: none.
    expect(roll(VESNA, 3).history).not.toMatch(/SAVE/);
    const both = { ...GAME, items: { ...GAME.items, list: GAME.items.list.map((i) => (i.id === 'lance' ? { ...i, values: { ...i.values, save: 'DEX · HALF' } } : i)) } };
    expect(roll(VESNA, 0, 'hit', dice(0.5), both).history).not.toMatch(/SAVE/);
    expect(roll(VESNA, 0, 'damage', dice(0.5), both).history).toMatch(/= 10 LIGHTNING DMG → 5 LIGHTNING DMG on a save\nSAVE: DEX$/);
  });

  it('a line\'s own SAVE over its item\'s', () => {
    const own = { ...VESNA, inventory: JSON.stringify([line('Thunder Lance'), { ...line('Fireburst'), values: { save: 'WIS · HALF' } }]) };
    expect(roll(own, 1).history).toMatch(/→ 6 FIRE DMG on a save\nSAVE: WIS$/);
  });
});

describe('a SAVE with no DAMAGE, on the cast\'s own line (9d6e3b)', () => {
  const GALE = { id: 'gale', label: 'Gale', type: 'spells', values: { level: 0, save: 'MIGHT · PUSHED BACK' }, spell_dc: { from: 'own', formula: '13' } };
  const game = (item) => ({ ...GAME, items: { ...GAME.items, list: [item] } });
  const said = (item, values, gear = [{ ...line(item.label), ...(values ? { values } : {}) }]) =>
    castLine('Vesna', castAction(game(item), { ...VESNA, inventory: JSON.stringify(gear) }, { item: item.id }, { gm: true }));

  it('its words and its DC under the cast; no DC, its words; a DAMAGE says it instead; no SAVE, nothing', () => {
    expect(said(GALE)).toBe('Vesna cast GALE · a cantrip, nothing spent\nSAVE: MIGHT · DC 13 · PUSHED BACK');
    expect(said({ ...GALE, spell_dc: undefined })).toBe('Vesna cast GALE · a cantrip, nothing spent\nSAVE: MIGHT · PUSHED BACK');
    expect(said({ ...GALE, values: { ...GALE.values, damage: '1d6' } })).toBe('Vesna cast GALE · a cantrip, nothing spent');
    expect(said({ ...GALE, values: { level: 0 } })).toBe('Vesna cast GALE · a cantrip, nothing spent');
  });

  it('as the line on their sheet has it: its own SAVE, or a DAMAGE written there', () => {
    expect(said(GALE, { save: 'WITS' })).toBe('Vesna cast GALE · a cantrip, nothing spent\nSAVE: WITS · DC 13');
    expect(said(GALE, { damage: '1d4' })).toBe('Vesna cast GALE · a cantrip, nothing spent');
    expect(said(GALE, null, [line('Rope'), { ...line('gale '), values: { save: 'WITS' } }])).toContain('SAVE: WITS');
  });
});
