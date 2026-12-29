/**
 * A feature that SPENDS another's uses, or a slot (approved mockup docs/mockups/features-and-dice.html, 2026-12-28, part 2): checked,
 * paid by USE and by HEAL, its dice reading @slot, said in the log, and kept by the uploads.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { createRequire } from 'module';
import jwt from 'jsonwebtoken';
import { makeTestDb, run, get, all } from './helpers/testDb.js';
import { drain, until } from './helpers/until.js';

process.env.JWT_SECRET = 'test-secret';
const require_ = createRequire(import.meta.url);
const runtime = require_('../systemBuilder/runtime');
const { checkDefinition } = require_('../systemBuilder/definition');
const { pickAction } = require_('../systemBuilder/picking');
const { choicesShown, workedOf } = require_('../systemBuilder/choices');
const { healsWorked, healLine } = require_('../systemBuilder/featureHealing');
const { useLine } = require_('../systemBuilder/featureCost');
const { previewFormulas } = require_('../systemBuilder/formulaPreview');
const { trySheet } = require_('../systemBuilder/trySheet');
const { readChoicesFile } = require_('../systemBuilder/choicesImport');
const { readItemsFile } = require_('../systemBuilder/itemsImport');
const socketsFactory = (await import('../sockets/index.js')).default;

const ID = 'sys_c057c057c057c057';
const FEATURES = () => [
  { id: 'focus', label: 'Focus', uses: { count: '@monk_level', refill: 'short_rest' } },
  { id: 'blow', label: 'Staggering Blow', spends: { feature: 'focus' } },
  { id: 'flurry', label: 'Flurry', spends: { feature: 'focus', count: 3 } },
  { id: 'mend', label: 'Mend', spends: { feature: 'focus', count: 2 }, healing: { dice: '1d6' } },
  { id: 'slots', label: 'Slots', pool: { name: 'Spell Slots', shape: 'level', levels: { 1: '2', 2: '1' } } },
  { id: 'pact', label: 'Pact', pool: { name: 'Pact', shape: 'one', count: '1', at: '2' } },
  { id: 'mana', label: 'Mana', pool: { name: 'Mana', shape: 'points', count: '9' } },
  { id: 'smite', label: 'Smite', spends: { slot: 1 } },
  { id: 'surge', label: 'Surge', spends: { slot: 2 }, healing: { dice: '1d8 + @slot d8' } },
  { id: 'late', label: 'Late', at: 9, spends: { feature: 'focus' } },
];
const GAME = (patch = () => {}) => {
  const d = { format: 1, name: 'Focal', core: { health: { model: 'pool' } }, stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'heart', label: 'Heart' }] }],
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'monk', label: 'Monk', features: FEATURES() }, { id: 'other', label: 'Other' }] }],
    items: { list: [{ id: 'wand', label: 'Wand', features: [{ id: 'charges', label: 'Charges', uses: { count: '3' } }, { id: 'bolt', label: 'Bolt', spends: { feature: 'charges' } }] }] } };
  patch(d.choices[0].options[0].features, d);
  return d;
};
const WREN = { name: 'Wren', heart: 2, _choices: { classes: [{ option: 'monk', level: 5 }] } };
const of = (features, id) => features.find((f) => f.id === id);
const act = (action, data = WREN, game = GAME()) => pickAction(game, data, action, { rng: () => 0 });
const use = (feature, more, data) => act({ kind: 'useFeature', feature, ...more }, data);

describe('SPENDS, checked', () => {
  const bad = (id, spends, more = {}) => checkDefinition(GAME((fs) => Object.assign(of(fs, id), { spends }, more))).problems.filter((p) => /spends/.test(p.where)).map((p) => p.message).join('\n');
  it('another feature with uses and how many, or a slot, never both or with uses of its own', () => {
    expect(checkDefinition(GAME()).problems).toEqual([]);
    expect(bad('blow', { feature: 'nope' })).toBe('Not one of this system\'s features with uses');
    expect(bad('blow', { feature: 'flurry' })).toBe('Not one of this system\'s features with uses');
    expect(bad('blow', { feature: 'charges' })).toBe('');
    for (const count of [0, 100, 1.5, '2']) expect(bad('blow', { feature: 'focus', count })).toBe('From 1 to 99');
    for (const slot of [0, 11, '1']) expect(bad('blow', { slot })).toBe('A slot\'s level from 1 to 10');
    expect(bad('blow', { slot: 1, feature: 'focus' })).toContain('not both');
    expect(bad('blow', { slot: 1, count: 2 })).toContain('not both');
    expect(bad('blow', { feature: 'focus' }, { uses: { count: '1' } })).toContain('one or the other');
    expect(bad('blow', 'focus')).toBe('Must say whose uses, or a slot');
    expect(bad('blow', { feature: 'focus', who: 'me' })).toBe('Not part of what a feature spends');
  });

  it('@slot is read only by the dice of a feature that spends one', () => {
    const healing = (id) => checkDefinition(GAME((fs) => { of(fs, id).healing = { dice: '1d8 + @slot' }; })).problems.map((p) => p.message).join('\n');
    expect(healing('surge')).toBe('');
    expect(healing('mend')).toContain('@slot');
  });

  it('the formula box reads @slot as the least level it takes, only where one is spent', () => {
    const read = (slot) => previewFormulas(GAME(), [{ text: '1d8 + @slot d8', kind: 'refill', ...(slot === undefined ? {} : { slot }) }])[0];
    expect(read(2)).toMatchObject({ ok: true, value: 3, most: 24, reads: [{ id: 'slot', label: 'the slot\'s level', value: 2 }] });
    for (const no of [undefined, 0, 11, '2']) expect(read(no)).toMatchObject({ ok: false });
  });
});

describe('SPENDS, paid', () => {
  it('another\'s uses, as many as it says, and says what is left; too few, refused with why', () => {
    const one = use('blow');
    expect(one).toMatchObject({ ok: true, used: { name: 'Staggering Blow', paid: '1 FOCUS · 4 LEFT' } });
    expect(one.data._uses).toEqual({ focus: 1 });
    expect(useLine('Wren', one.used)).toBe('Wren used STAGGERING BLOW · 1 FOCUS · 4 LEFT');
    const three = use('flurry', {}, one.data);
    expect(three).toMatchObject({ used: { paid: '3 FOCUS · 1 LEFT' }, data: { _uses: { focus: 4 } } });
    expect(use('flurry', {}, three.data)).toEqual({ ok: false, error: 'Flurry spends 3 Focus: only 1 left' });
    const none = use('blow', {}, three.data).data;
    for (const id of ['blow', 'flurry']) expect(use(id, {}, none)).toEqual({ ok: false, error: 'No Focus left: rest, or ask your GM' });
  });

  it('only a feature they have that spends, whose uses they have', () => {
    for (const id of ['late', 'focus', 'nope', 'bolt']) expect(use(id)).toEqual({ ok: false, error: 'This character has no such feature to use' });
    const other = GAME((fs, d) => { d.choices[0].options[1].features = [{ id: 'copy', label: 'Copy', spends: { feature: 'focus' } }]; });
    expect(act({ kind: 'useFeature', feature: 'copy' }, { _choices: { classes: [{ option: 'other', level: 1 }] } }, other)).toEqual({ ok: false, error: 'This character doesn\'t have what Copy spends' });
    const held = { inventory: JSON.stringify([{ name: 'Wand', qty: 1, carry: 'readied' }]), _worn: { wand: { worn: true } } };
    expect(act({ kind: 'useFeature', feature: 'bolt' }, held)).toMatchObject({ ok: true, data: { _uses: { charges: 1 } } });
  });

  it('a slot the player picks, at its level or higher; never points', () => {
    expect(use('smite', { pool: 'slots', level: 1 })).toMatchObject({ used: { paid: 'SPELL SLOTS AT 1ST LEVEL · 1 LEFT' }, data: { _pools: { slots: { 1: 1 } } } });
    expect(use('smite', { pool: 'pact' })).toMatchObject({ used: { paid: 'PACT AT 2ND LEVEL · 0 LEFT' }, data: { _pools: { pact: 1 } } });
    const pick = 'Pick a slot of 1st level or higher';
    for (const more of [{}, { pool: 'mana' }, { pool: 'nope' }, { pool: 'slots' }, { pool: 'slots', level: 3 }]) expect(use('smite', more)).toEqual({ ok: false, error: pick });
    const spent = { ...WREN, _pools: { slots: { 1: 2 } } };
    expect(use('smite', { pool: 'slots', level: 1 }, spent)).toEqual({ ok: false, error: 'No 1st-level Spell Slots left' });
    expect(act({ kind: 'heal', feature: 'surge', pool: 'slots', level: 1 })).toEqual({ ok: false, error: 'Pick a slot of 2nd level or higher' });
  });

  it('HEAL pays the same, its dice reading the slot\'s level', () => {
    const mend = act({ kind: 'heal', feature: 'mend' });
    expect(mend.data._uses).toEqual({ focus: 2 });
    expect(healLine('Wren', mend.healed)).toBe('Wren rolled Mend HEALING 1d6 [1 = 1] · 2 FOCUS · 3 LEFT');
    const surge = act({ kind: 'heal', feature: 'surge', pool: 'slots', level: 2 });
    expect(surge).toMatchObject({ healed: { value: 3, dice: [{ count: 1 }, { count: 2 }] }, data: { _pools: { slots: { 2: 1 } } } });
    expect(act({ kind: 'heal', feature: 'mend' }, { ...WREN, _uses: { focus: 4 } })).toEqual({ ok: false, error: 'Mend spends 2 Focus: only 1 left' });
    // What the slot adds isn't known before one is picked.
    expect(healsWorked(GAME(), WREN)).toEqual({ mend: { text: '1d6' }, surge: { text: null } });
  });
});

describe('SPENDS, told', () => {
  it('the sheet: what each spends by name, and which they have', () => {
    const shown = choicesShown(GAME())[0].options[0].features;
    expect(of(shown, 'flurry').spends).toEqual({ feature: 'focus', label: 'Focus', count: 3 });
    expect(of(shown, 'blow').spends.count).toBe(1);
    expect(of(shown, 'surge').spends).toEqual({ slot: 2 });
    expect(of(shown, 'focus')).not.toHaveProperty('spends');
    expect(workedOf(GAME(), WREN).acts).toEqual(['blow', 'flurry', 'mend', 'smite', 'surge']);
  });

  it('TRY IT: spent on its sheet, with the same line', () => {
    const tried = trySheet(GAME(), { sheet: WREN, action: { act: 'choices', kind: 'useFeature', feature: 'blow' } });
    expect(tried).toMatchObject({ ok: true, sheet: { _uses: { focus: 1 } } });
    expect(tried.rolls.map((r) => r.historyString)).toEqual(['Wren used STAGGERING BLOW · 1 FOCUS · 4 LEFT']);
  });

  it('an upload keeps it, says so, and gives it no uses', () => {
    const words = readChoicesFile(GAME(), 'classes', '[features]\noption,feature,words\nMonk,Flurry,Two more strikes');
    expect(of(words.list.options[0].features, 'flurry')).toMatchObject({ text: 'Two more strikes', spends: { feature: 'focus', count: 3 } });
    expect(words.notes[0].message).toContain('keeps what it spends');
    const uses = readChoicesFile(GAME(), 'classes', '[features]\noption,feature,words,uses\nMonk,Flurry,Two more strikes,2');
    expect(uses.skipped[0].message).toContain('it spends something else');
    expect(of(uses.list.options[0].features, 'flurry')).toEqual(of(FEATURES(), 'flurry'));
    const bolt = readItemsFile(GAME(), '[features]\nitem,feature,words,uses\nWand,Bolt,A dart,2');
    expect(bolt.skipped[0].message).toContain('it spends something else');
  });
});

describe('at the table', () => {
  let db;
  afterEach(() => new Promise((ok) => db.close(ok)));
  it('USE by a player: spent, said to everyone and kept in the log; with none left, told why', async () => {
    db = await makeTestDb();
    await run(db, 'CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT, players_history TEXT, seen_by TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)');
    await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Focal', JSON.stringify(GAME()), JSON.stringify(GAME())]);
    await new Promise((ok) => runtime.load(db, ok));
    await run(db, "INSERT INTO global_settings (key, value) VALUES ('game_system', ?)", [ID]);
    await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (?, ?, ?, 0)', ['wren', ID, JSON.stringify({ ...WREN, _uses: { focus: 2 } })]);
    const heard = [];
    const io = { on: (e, cb) => { if (e === 'connection') io.connect = cb; }, emit: (event, data) => heard.push({ event, data }), to: () => ({ emit: () => {} }), sockets: { sockets: new Map() } };
    socketsFactory(io, db, { elevatedUsers: new Set(), emitUpdate: () => {}, recordAction: () => {} });
    const on = {};
    io.connect({ id: 'wren', on: (e, fn) => { on[e] = fn; }, emit: (event, data) => heard.push({ event, data }), broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
    on.identify('wren');
    await drain(db);
    on.choicesAction({ kind: 'useFeature', feature: 'flurry' });
    const line = 'Wren used FLURRY · 3 FOCUS · 0 LEFT';
    await until(() => heard.some((h) => h.event === 'diceRollBroadcast' && h.data.historyString === line), { label: 'the line said' });
    expect((await all(db, 'SELECT historyString FROM dice_rolls')).map((r) => r.historyString)).toEqual([line]);
    expect(JSON.parse((await get(db, "SELECT data FROM character_sheets WHERE username = 'wren'")).data)._uses).toEqual({ focus: 5 });
    on.choicesAction({ kind: 'useFeature', feature: 'blow' });
    await until(() => heard.some((h) => h.event === 'choicesRefused'), { label: 'refused' });
    expect(heard.find((h) => h.event === 'choicesRefused').data.error).toBe('No Focus left: rest, or ask your GM');
  });
});

describe('THEY PICK how many (2026-12-29; approved mockup docs/mockups/spells-attacks-rerolls.html, part 7)', () => {
  const PICK = (spends = {}, more = {}) => GAME((fs) => Object.assign(of(fs, 'mend'), { spends: { feature: 'focus', count: 1, upto: '@level', ...spends }, healing: { dice: '@spent d6' } }, more));
  const heal = (spent, game = PICK(), data = WREN) => pickAction(game, data, { kind: 'heal', feature: 'mend', spent }, { rng: () => 0 });
  it('up to a formula, never with a slot', () => {
    expect(checkDefinition(PICK()).problems).toEqual([]);
    for (const upto of ['1 +', '', 5]) expect(checkDefinition(PICK({ upto })).problems.length, String(upto)).toBeGreaterThan(0);
    expect(checkDefinition(GAME((fs) => { of(fs, 'smite').spends = { slot: 1, upto: '2' }; })).problems.length).toBeGreaterThan(0);
    // @spent is only for one that lets them pick.
    expect(checkDefinition(GAME((fs) => { of(fs, 'mend').healing = { dice: '@spent d6' }; })).problems).toHaveLength(1);
  });
  it('spends that many, its dice reading them; the log says so', () => {
    const r = heal(3);
    expect(r).toMatchObject({ ok: true, healed: { value: 3 } });
    expect(r.data._uses).toEqual({ focus: 3 });
    expect(healLine('WREN', r.healed)).toContain('3d6 [');
    expect(healLine('WREN', r.healed)).toContain('3 FOCUS · 2 LEFT');
  });
  it('from its least to its most, whole, and no more than are left', () => {
    for (const n of [0, 6, 1.5, '2', undefined]) expect(heal(n), String(n)).toMatchObject({ ok: false, error: 'Mend spends from 1 to 5: pick how many' });
    expect(heal(5).ok).toBe(true);
    expect(heal(3, PICK(), { ...WREN, _uses: { focus: 3 } }).ok).toBe(false);
    expect(heal(1, PICK({ count: 2 })).ok).toBe(false);
    expect(heal(1, PICK({ upto: '0' }))).toMatchObject({ ok: false, error: 'Mend can\'t be used yet' });
  });
  it('the sheet is told they pick, and the most they may', () => {
    expect(choicesShown(PICK())[0].options[0].features.find((f) => f.id === 'mend').spends).toEqual({ feature: 'focus', label: 'Focus', count: 1, pick: true });
    expect(workedOf(PICK(), WREN).spendsMost).toEqual({ mend: 5 });
    expect(workedOf(PICK({ upto: '@level / 2' }), WREN).spendsMost).toEqual({ mend: 2 });
    expect(workedOf(PICK({ upto: '5000' }), WREN).spendsMost.mend).toBeLessThanOrEqual(999);
    expect(workedOf(GAME(), WREN).spendsMost).toBeUndefined();
  });
  it('a box reads @spent only where it is asked for', () => {
    const read = (item) => previewFormulas(PICK(), [item])[0];
    expect(read({ text: '@spent d6', kind: 'refill', spent: 1 }).ok).toBe(true);
    expect(read({ text: '@spent d6', kind: 'refill' }).ok).toBe(false);
  });
});
