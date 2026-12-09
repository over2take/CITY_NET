import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'module';
import { makeTestDb, run, get } from './helpers/testDb.js';
import { drain, until } from './helpers/until.js';

/**
 * LEARNS SPELLS (9d4a; approved mockup magic-pools, answer 12A; the user, 2026-12-09: the way in before what uses it): a
 * feature teaches a count of spells from its classes' lists between its levels; a spell learned is written into the book (a
 * stowed line of its type) and kept by the feature. The GM may teach past the lists and levels, never past the count; a
 * spell taken back by the GM, or by a player while making their character.
 */

const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { checkLearns, learnsOf } = require_('../systemBuilder/learns');
const { learningsOf, learningsShown, learnAction, knownOf, LEARNED_KEY } = require_('../systemBuilder/learning');
const { pickAction } = require_('../systemBuilder/picking');
const { PICKS_KEY, workedOf } = require_('../systemBuilder/choices');
const { WORN_KEY } = require_('../systemBuilder/items');
const { trySheet } = require_('../systemBuilder/trySheet');
const { buildFile, readFile } = require_('../systemBuilder/citysys');
const { readChoicesFile } = require_('../systemBuilder/choicesImport');
const runtime = require_('../systemBuilder/runtime');
const socketsFactory = require_('../sockets/index.js');

const SPELLS = { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', prepared: 'prepared', columns: [
  { id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'classes', label: 'CLASSES', kind: 'classes' },
] };
const spell = (id, label, level, classes) => ({ id, label, type: 'spells', values: { level, classes } });
const ARCANE = {
  format: 1, name: 'Arcane', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'int', label: 'Intellect' }] }],
  creation: { on: true },
  choices: [
    { id: 'classes', one: 'Class', many: 'Classes', levelled: true, again: true, options: [
      { id: 'mage', label: 'Mage', features: [
        { id: 'cantrips', label: 'Cantrips', learns: { count: 2, most: 0 } },
        { id: 'grimoire', label: 'Grimoire', learns: { count: 2, least: 1, most: 'ceil(@mage_level / 2)' } },
      ] },
      { id: 'warlock', label: 'Warlock' },
    ] },
    { id: 'feats', one: 'Feat', many: 'Feats', options: [
      { id: 'initiate', label: 'Initiate', features: [{ id: 'initiate_f', label: 'Hedge Magic', learns: { count: 1, classes: ['warlock'] } }] },
      { id: 'wild', label: 'Wild', features: [{ id: 'wild_f', label: 'Wild Talent', learns: { count: 1, most: '@int / 0' } }] },
    ] },
  ],
  items: {
    slots: [{ id: 'prepared', label: 'PREPARED', count: 3 }],
    types: [SPELLS, { id: 'gear', label: 'GEAR', columns: [] }],
    list: [
      spell('spark', 'Spark', 0, ['mage']), spell('glow', 'Glow', 0, ['mage']), spell('bolt', 'Arc Bolt', 1, ['mage']),
      spell('ward', 'Glass Ward', 1, ['mage']), spell('blink', 'Blink Step', 2, ['mage']), spell('fireball', 'Fireball', 3, ['mage']),
      spell('hex', 'Hex', 1, ['warlock']), spell('curse', 'Deep Curse', 3, ['warlock']), { id: 'rope', label: 'Rope', type: 'gear' },
    ],
  },
};
const line = (name, type) => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', ...(type ? { type } : {}) });
const MAGE = (level = 3, more = {}) => ({ int: 2, inventory: JSON.stringify([line('Rope', 'gear')]), [PICKS_KEY]: { classes: [{ option: 'mage', level }] }, ...more });
const lines = (data) => JSON.parse(data.inventory).map((l) => l.name);
const learn = (data, feature, item, gm = false) => learnAction(ARCANE, data, { kind: 'learn', feature, item }, { gm });
const said = (def) => checkDefinition(def).problems.map((p) => `${p.where}: ${p.message}`);
const withLearns = (learns, more = {}) => ({ ...ARCANE, ...more, choices: [{ ...ARCANE.choices[0], options: [{ ...ARCANE.choices[0].options[0], features: [{ id: 'f', label: 'F', learns }] }, ARCANE.choices[0].options[1]] }, ARCANE.choices[1]] });

describe('LEARNS SPELLS on a feature, checked', () => {
  it('a sound one passes', () => {
    expect(said(ARCANE)).toEqual([]);
  });

  it('its count, classes, levels and nothing else; a game with no type of spells', () => {
    const at = (learns) => said(withLearns(learns)).filter((p) => p.includes('learns'));
    expect(at({ count: 0 })).toEqual(['list classes, option mage, feature f, learns, count: A number from 1 to 20']);
    expect(at({ count: 21 })[0]).toMatch(/count: A number from 1 to 20/);
    expect(at({ count: 1.5 })[0]).toMatch(/count:/);
    expect(at({ count: 1, classes: [] })).toEqual(['list classes, option mage, feature f, learns, classes: One or more of this game\'s classes']);
    expect(at({ count: 1, classes: 'mage' })[0]).toMatch(/One or more/);
    expect(at({ count: 1, classes: ['bard'] })).toEqual(['list classes, option mage, feature f, learns, classes: bard is not one of this game\'s classes']);
    expect(at({ count: 1, classes: ['mage', 'mage'] })).toEqual(['list classes, option mage, feature f, learns, classes: A class named twice']);
    expect(at({ count: 1, least: -1 })).toEqual(['list classes, option mage, feature f, learns, least: A spell level from 0 to 20']);
    expect(at({ count: 1, least: 21 })[0]).toMatch(/least/);
    expect(at({ count: 1, least: 2, most: 1 })).toEqual(['list classes, option mage, feature f, learns, most: Below its lowest level']);
    expect(at({ count: 1, most: 21 })[0]).toMatch(/most: A spell level from 0 to 20, or a formula/);
    expect(at({ count: 1, most: true })[0]).toMatch(/most: A spell level from 0 to 20, or a formula/);
    expect(at({ count: 1, most: 'ceil(' }).length).toBe(1);
    expect(at({ count: 1, odd: 1 })).toEqual(['list classes, option mage, feature f, learns, odd: Not part of LEARNS SPELLS']);
    expect(at('two')).toEqual(['list classes, option mage, feature f, learns: Must say how many spells it teaches']);
    expect(at({ count: 1, most: 2, least: 2, classes: ['warlock'] })).toEqual([]);
    const plain = withLearns({ count: 1 }, { items: { ...ARCANE.items, types: [{ ...SPELLS, cast: undefined }] } });
    expect(said(plain)).toContain('list classes, option mage, feature f, learns: This game has no type of spells to learn from: set CAST FROM THE CASTING POOLS on one');
  });

  it('never on an item\'s feature', () => {
    const def = { ...ARCANE, items: { ...ARCANE.items, list: [...ARCANE.items.list, { id: 'wand', label: 'Wand', type: 'gear', features: [{ id: 'wf', label: 'Lore', learns: { count: 1 } }] }] } };
    expect(said(def)).toContain('item wand, feature wf, learns: An item\'s feature counts while it is worn: no level, list or increase');
  });

  it('read: its count, classes, least and most; none for a feature without', () => {
    expect(learnsOf({ learns: { count: 2 } })).toEqual({ count: 2, classes: [], least: 0, most: null });
    expect(learnsOf({ learns: { count: 30, classes: ['mage', 3], least: 1, most: '@x' } })).toEqual({ count: 20, classes: ['mage'], least: 1, most: '@x' });
    expect(learnsOf({ learns: { count: 1, least: -2, most: '  ' } })).toEqual({ count: 1, classes: [], least: 0, most: null });
    expect([learnsOf({}), learnsOf({ learns: { count: 0 } }), learnsOf(null)]).toEqual([null, null, null]);
    const problems = [];
    checkLearns({ count: 1 }, 'x', { formula: () => {}, classIds: new Set(), spells: true, problems });
    expect(problems).toEqual([]);
  });

  it('a CHOICES file changing the feature\'s words keeps it, and says so', () => {
    const r = readChoicesFile(ARCANE, 'classes', ['[features]', 'option, feature, level, words', 'Mage, Grimoire, 1, A book of the art.'].join('\n'));
    expect(r.list.options[0].features[1]).toMatchObject({ id: 'grimoire', text: 'A book of the art.', learns: { count: 2, least: 1, most: 'ceil(@mage_level / 2)' } });
    expect(r.notes).toEqual([{ line: 3, message: 'Mage · Grimoire keeps the spells it teaches, set in the builder' }]);
  });

  it('carried in the system file', () => {
    const read = readFile(JSON.stringify(buildFile({ definition: ARCANE, version: 1, origin: 'sys_arcanelearnings1' })));
    expect(read.problems).toEqual([]);
    expect(read.file.definition.choices[0].options[0].features[1].learns).toEqual({ count: 2, least: 1, most: 'ceil(@mage_level / 2)' });
  });
});

describe('what a character can learn', () => {
  it('each unlocked feature: its count, what is left, its class\'s list by default, its levels worked out', () => {
    const l = learningsOf(ARCANE, MAGE(3));
    expect(l.map((x) => [x.feature.id, x.count, x.left, x.classes, x.least, x.most, x.grows])).toEqual([['cantrips', 2, 2, ['mage'], 0, 0, false], ['grimoire', 2, 2, ['mage'], 1, 2, true]]);
    expect(learningsOf(ARCANE, MAGE(5)).find((x) => x.feature.id === 'grimoire').most).toBe(3);
    // A feat's feature: no class of its own, so any spell, or the classes it names.
    const feats = (option) => ({ ...MAGE(1), [PICKS_KEY]: { classes: [{ option: 'mage', level: 1 }], feats: [{ option }] } });
    expect(learningsOf(ARCANE, feats('initiate')).find((x) => x.feature.id === 'initiate_f')).toMatchObject({ classes: ['warlock'], most: null });
    // A formula that can't be read allows nothing past the lowest level.
    expect(learningsOf(ARCANE, feats('wild')).find((x) => x.feature.id === 'wild_f')).toMatchObject({ classes: [], most: 0 });
    expect(learningsOf(ARCANE, { int: 1 })).toEqual([]);
    // A formula below its lowest level: its lowest.
    const low = withLearns({ count: 1, least: 2, most: '@int - 1' });
    expect(learningsOf(low, MAGE(1)).find((x) => x.feature.id === 'f').most).toBe(2);
    // More learned than it now teaches (the GM made it fewer): none left, never fewer.
    expect(learningsOf(ARCANE, { ...MAGE(3), [LEARNED_KEY]: { grimoire: ['bolt', 'ward', 'blink'] } }).find((x) => x.feature.id === 'grimoire').left).toBe(0);
  });

  it('offers what is on its lists within its levels and not known; past its highest level, greyed', () => {
    const data = learn(MAGE(3), 'cantrips', 'spark').data;
    const shown = learningsShown(ARCANE, data);
    expect(shown[0]).toEqual({ feature: 'cantrips', count: 2, learned: ['spark'], left: 1, classes: ['mage'], least: 0, most: 0, offers: ['glow'], past: [] });
    // Greyed: only the level just past one that grows (Fireball, 3rd); never the next spells for one fixed at a level (cantrips).
    expect(shown[1]).toMatchObject({ feature: 'grimoire', offers: ['bolt', 'ward', 'blink'], past: ['fireball'] });
    expect(learningsShown(ARCANE, MAGE(1))[1]).toMatchObject({ most: 1, offers: ['bolt', 'ward'], past: ['blink'] });
    expect(learningsShown(ARCANE, MAGE(5))[1]).toMatchObject({ most: 3, past: [] });
    // Known in the book already (a line of its name), though never learned: not offered.
    const carried = { ...MAGE(3), inventory: JSON.stringify([line('Arc Bolt', 'spells')]) };
    expect(knownOf(ARCANE, carried).has('bolt')).toBe(true);
    expect(learningsShown(ARCANE, carried)[1].offers).toEqual(['ward', 'blink']);
    // Stashed, it isn't in the book: offered again.
    expect(learningsShown(ARCANE, { ...carried, inventory: JSON.stringify([{ ...line('Arc Bolt', 'spells'), carry: 'stash' }]) })[1].offers).toContain('bolt');
  });

  it('the sheet is told, only with some', () => {
    expect(workedOf(ARCANE, MAGE(3)).learns.map((l) => l.feature)).toEqual(['cantrips', 'grimoire']);
    expect(workedOf(ARCANE, { int: 1 })).not.toHaveProperty('learns');
  });
});

describe('LEARN', () => {
  it('written into the book, a stowed line of its type, kept by its feature; its room counted', () => {
    const done = learn(MAGE(3), 'grimoire', 'bolt');
    expect(done.ok).toBe(true);
    expect(JSON.parse(done.data.inventory)[1]).toEqual({ name: 'Arc Bolt', qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type: 'spells' });
    expect(done.data[LEARNED_KEY]).toEqual({ grimoire: ['bolt'] });
    const two = learn(done.data, 'grimoire', 'blink').data;
    expect(lines(two)).toEqual(['Rope', 'Arc Bolt', 'Blink Step']);
    expect(learn(two, 'grimoire', 'ward').error).toBe('Grimoire has taught all 2 of its spells');
    expect(learn(two, 'grimoire', 'ward', true).error).toBe('Grimoire has taught all 2 of its spells');
    // Kept as a list where the sheet had one.
    expect(learn({ ...MAGE(3), inventory: [] }, 'grimoire', 'bolt').data.inventory).toEqual([line('Arc Bolt', 'spells')]);
    expect(learn({ ...MAGE(3), inventory: 'not json' }, 'grimoire', 'bolt').data.inventory).toBe(JSON.stringify([line('Arc Bolt', 'spells')]));
  });

  it('refused, and why: known, off its lists, past its levels (the GM past both), no such feature, not a spell', () => {
    const data = learn(MAGE(3), 'grimoire', 'bolt').data;
    expect(learn(data, 'cantrips', 'bolt').error).toBe('Arc Bolt is in their book already');
    expect(learn(MAGE(3), 'grimoire', 'hex').error).toBe('Hex isn\'t on the lists Grimoire teaches from');
    expect(learn(MAGE(3), 'grimoire', 'fireball').error).toBe('Fireball is a level 3 spell: Grimoire teaches levels 1 to 2');
    expect(learn(MAGE(3), 'cantrips', 'bolt').error).toBe('Arc Bolt is a level 1 spell: Cantrips teaches level 0');
    expect(learn(MAGE(3), 'grimoire', 'spark').error).toBe('Spark is a level 0 spell: Grimoire teaches levels 1 to 2');
    expect(learn(MAGE(3), 'grimoire', 'hex', true).ok).toBe(true);
    expect(learn(MAGE(3), 'grimoire', 'fireball', true).ok).toBe(true);
    expect(learn(MAGE(3), 'warcry', 'bolt').error).toBe('This character has no such feature that teaches spells');
    expect(learn(MAGE(3), 'grimoire', 'rope').error).toBe('Not a spell of this game');
    expect(learn(MAGE(3), 'grimoire', 'nothing').error).toBe('Not a spell of this game');
    expect(learnAction(ARCANE, MAGE(3), { kind: 'drop', feature: 'grimoire' }).error).toBe('Nothing to do');
    expect(learnAction(ARCANE, MAGE(3), null).error).toBe('Nothing to do');
  });

  it('a feat\'s feature naming no class teaches any spell; levels "and up" where unbounded', () => {
    const data = { ...MAGE(1), [PICKS_KEY]: { classes: [{ option: 'mage', level: 1 }], feats: [{ option: 'initiate' }] } };
    expect(learn(data, 'initiate_f', 'curse').ok).toBe(true);
    expect(learn(data, 'initiate_f', 'bolt').error).toBe('Arc Bolt isn\'t on the lists Hedge Magic teaches from');
    // One naming no class, and of no class: any spell.
    const wild = { ...MAGE(1), [PICKS_KEY]: { classes: [{ option: 'mage', level: 1 }], feats: [{ option: 'wild' }] } };
    expect(learn(wild, 'wild_f', 'spark').ok).toBe(true);
    const noLevels = withLearns({ count: 1, least: 2 });
    const d = { ...MAGE(1) };
    expect(learnAction(noLevels, d, { kind: 'learn', feature: 'f', item: 'bolt' }).error).toBe('Arc Bolt is a level 1 spell: F teaches levels 2 and up');
  });
});

describe('UNLEARN', () => {
  const making = (data) => ({ ...data, _creating: { at: 'list:classes' } });
  it('the GM takes one back: its line, its learned mark and what it was prepared as; its room back', () => {
    const data = { ...learn(learn(MAGE(3), 'grimoire', 'bolt').data, 'grimoire', 'ward').data, [WORN_KEY]: { bolt: { attuned: true }, ring: { worn: true } } };
    const back = learnAction(ARCANE, data, { kind: 'unlearn', feature: 'grimoire', item: 'bolt' }, { gm: true });
    expect(back.ok).toBe(true);
    expect(lines(back.data)).toEqual(['Rope', 'Glass Ward']);
    expect(back.data[LEARNED_KEY]).toEqual({ grimoire: ['ward'] });
    expect(back.data[WORN_KEY]).toEqual({ ring: { worn: true } });
    expect(learningsOf(ARCANE, back.data).find((l) => l.feature.id === 'grimoire').left).toBe(1);
    // The last: no learned key and no prepared state left over.
    const last = learnAction(ARCANE, { ...back.data, [WORN_KEY]: { ward: { attuned: true } } }, { kind: 'unlearn', feature: 'grimoire', item: 'ward' }, { gm: true }).data;
    expect(last).not.toHaveProperty(LEARNED_KEY);
    expect(last).not.toHaveProperty(WORN_KEY);
    expect(lines(last)).toEqual(['Rope']);
  });

  it('a player only while making their character; one never learned through it, refused; its line gone already, still taken back', () => {
    const data = learn(MAGE(3), 'grimoire', 'bolt').data;
    expect(learnAction(ARCANE, data, { kind: 'unlearn', feature: 'grimoire', item: 'bolt' }).error).toBe('Only your GM takes a spell back once your character is made');
    expect(learnAction(ARCANE, making(data), { kind: 'unlearn', feature: 'grimoire', item: 'bolt' }).ok).toBe(true);
    expect(learnAction(ARCANE, { ...data, _creating: { done: true } }, { kind: 'unlearn', feature: 'grimoire', item: 'bolt' }).ok).toBe(false);
    expect(learnAction(ARCANE, making(data), { kind: 'unlearn', feature: 'grimoire', item: 'ward' }).error).toBe('Glass Ward wasn\'t learned through Grimoire');
    const lost = learnAction(ARCANE, { ...data, inventory: '[]' }, { kind: 'unlearn', feature: 'grimoire', item: 'bolt' }, { gm: true });
    expect(lost.ok).toBe(true);
    expect(lost.data).not.toHaveProperty(LEARNED_KEY);
  });
});

describe('the ways in', () => {
  it('pickAction hands learn and unlearn on', () => {
    expect(pickAction(ARCANE, MAGE(3), { kind: 'learn', feature: 'grimoire', item: 'bolt' }).data[LEARNED_KEY]).toEqual({ grimoire: ['bolt'] });
    expect(pickAction(ARCANE, MAGE(3), { kind: 'learn', feature: 'grimoire', item: 'fireball' }, { gm: true }).ok).toBe(true);
    expect(pickAction(ARCANE, MAGE(3), { kind: 'unlearn', feature: 'grimoire', item: 'bolt' }).error).toBe('Arc Bolt wasn\'t learned through Grimoire');
  });

  it('TRY IT the same', () => {
    const done = trySheet(ARCANE, { sheet: MAGE(3), action: { act: 'choices', kind: 'learn', feature: 'grimoire', item: 'bolt' } });
    expect(done.ok).toBe(true);
    expect(done.sheet[LEARNED_KEY]).toEqual({ grimoire: ['bolt'] });
  });

  it('through the socket: learned, then told why not', async () => {
    const db = await makeTestDb();
    const ID = 'sys_arcanelearning12';
    const def = JSON.stringify(ARCANE);
    await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Arcane Learning', def, def]);
    await new Promise((resolve) => runtime.load(db, resolve));
    await run(db, 'INSERT INTO global_settings (key, value) VALUES (\'game_system\', ?)', [ID]);
    await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (\'wren\', ?, ?, 0)', [ID, JSON.stringify({ name: 'Wren', ...MAGE(3) })]);
    let connection;
    socketsFactory({ on: (e, cb) => { if (e === 'connection') connection = cb; }, emit: () => {}, to: () => ({ emit: () => {} }) },
      db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
    const handlers = {};
    const heard = [];
    connection({ id: 'learning-wren', on: (e, fn) => { handlers[e] = fn; }, emit: (event, data) => heard.push({ event, data }), broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
    handlers.identify('wren');
    await drain(db);
    const stored = async () => JSON.parse((await get(db, 'SELECT data FROM character_sheets WHERE username = ?', ['wren'])).data);
    handlers.choicesAction({ kind: 'learn', feature: 'grimoire', item: 'bolt' });
    await until(async () => (await stored())[LEARNED_KEY]?.grimoire?.length === 1, { label: 'Arc Bolt learned' });
    expect(JSON.parse((await stored()).inventory).map((l) => l.name)).toEqual(['Rope', 'Arc Bolt']);
    expect((await stored())._worked.learns.find((l) => l.feature === 'grimoire').left).toBe(1);
    handlers.choicesAction({ kind: 'learn', feature: 'grimoire', item: 'fireball' });
    await until(() => heard.some((e) => e.event === 'choicesRefused'), { label: 'refused' });
    expect(heard.find((e) => e.event === 'choicesRefused').data.error).toBe('Fireball is a level 3 spell: Grimoire teaches levels 1 to 2');
  });
});

describe('LEARNS SPELLS on an improvement (the approved 12A: on a feature or an improvement)', () => {
  const { withImprovements } = require_('../systemBuilder/improvements');
  const PAGES = { id: 'pages', label: 'New Pages', learns: { count: 2, least: 1, most: 'ceil(@mage_level / 2)' } };
  const LORE = { id: 'lore', label: 'Lore', learns: { count: 1, most: 0 }, on: 'all', at: [2] };
  const GROWING = { ...ARCANE, levels: { improvements: [PAGES, LORE] },
    choices: [{ ...ARCANE.choices[0], options: [{ ...ARCANE.choices[0].options[0], improvements: { pages: [2, 3] } }, ARCANE.choices[0].options[1]] }, ARCANE.choices[1]] };

  it('checked as a feature\'s, and enough on its own: it gives spells to learn', () => {
    expect(said(GROWING)).toEqual([]);
    expect(said({ ...GROWING, levels: { improvements: [{ ...PAGES, learns: { count: 0 } }, LORE] } })).toContain('levels, improvement pages, learns, count: A number from 1 to 20');
    expect(said({ ...GROWING, levels: { improvements: [{ id: 'pages', label: 'New Pages' }, LORE] } })).toContain('levels, improvement pages: Gives points, a pick, or points or a pick, or spells to learn');
  });

  it('each copy teaches its own count: ON EACH CLASS from the class\'s list, ONE FOR ALL any spell', () => {
    const running = withImprovements(GROWING);
    const at3 = learningsOf(running, MAGE(3));
    expect(at3.map((l) => [l.feature.id, l.count, l.classes])).toEqual([
      ['cantrips', 2, ['mage']], ['grimoire', 2, ['mage']], ['pages@mage@2', 2, ['mage']], ['pages@mage@3', 2, ['mage']], ['lore@2', 1, []],
    ]);
    expect(learningsOf(running, MAGE(2)).map((l) => l.feature.id)).not.toContain('pages@mage@3');
    const one = learnAction(running, MAGE(3), { kind: 'learn', feature: 'pages@mage@2', item: 'blink' });
    expect(one.data[LEARNED_KEY]).toEqual({ 'pages@mage@2': ['blink'] });
    expect(learnAction(running, MAGE(3), { kind: 'learn', feature: 'lore@2', item: 'spark' }).ok).toBe(true);
  });
});
