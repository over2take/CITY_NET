/**
 * Spells a feature gives by name, or casts with ITS OWN, and a caster's MODIFIER as @cast_mod (approved mockup
 * docs/mockups/features-and-dice.html, part 4, 2026-12-28): THESE SPELLS always ready, MORE TO PICK FROM on its class's lists, whose HIT, DC and
 * MODIFIER each rolls with.
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { learnsOf } = require_('../systemBuilder/learns');
const { learningsOf, learningsShown, learnAction, withSpellsSet, withWholeLists, grantedOf, castAsOf } = require_('../systemBuilder/learning');
const { rollGear, spellSaysOf, castModOf, readGearLines } = require_('../systemBuilder/gearRolls');
const { workedOf, poolsOf, itemsRenderedOf, PICKS_KEY } = require_('../systemBuilder/choices');
const { withImprovements } = require_('../systemBuilder/improvements');
const { previewFormulas } = require_('../systemBuilder/formulaPreview');
const { readItemsFile } = require_('../systemBuilder/itemsImport');
const { castAction } = require_('../systemBuilder/casting');
const { castModsIn } = require_('../systemBuilder/castMod');
const citysys = require_('../systemBuilder/citysys');

const SPELLS = { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', prepared: 'prepared', columns: [
  { id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'classes', label: 'CLASSES', kind: 'classes' }, { id: 'hit', label: 'HIT', kind: 'dice' },
  { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'healing', label: 'HEALING', kind: 'heal' }, { id: 'save', label: 'SAVE', kind: 'text' },
] };
const GEAR = { id: 'gear', label: 'GEAR', one: 'Gear', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }] };
const spell = (id, label, level, classes, values = {}, more = {}) => ({ id, label, type: 'spells', values: { level, classes, ...values }, ...more });
const CLASS_CAST = { spell_hit: { from: 'class' }, spell_dc: { from: 'class' } };
const pool = (stat, more = {}) => ({ name: 'SPELL SLOTS', shape: 'level', levels: { 1: '2', 2: '2' }, prepares: true, hit: `1d20 + @${stat}`, dc: `8 + @${stat}`, mod: `@${stat}`, ...more });
/** A Mage and a Priest, a Storm Domain that gives two by name and adds one, and a gift of no class. */
const GAME = (change = () => {}) => {
  const def = {
    format: 1, name: 'Giftfall', core: { advancement: ['milestone'] },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }, { id: 'faith', label: 'Faith' }, { id: 'charm', label: 'Charm' }] }],
    choices: [
      { id: 'classes', one: 'Class', many: 'Classes', levelled: true, again: true, options: [
        { id: 'mage', label: 'Mage', features: [{ id: 'arcana', label: 'Arcana', learns: { count: 2, least: 1, most: 1 }, pool: pool('wits') }] },
        { id: 'priest', label: 'Priest', features: [
          { id: 'devotion', label: 'Devotion', learns: { count: 2, least: 1, most: 1 }, pool: pool('faith') },
          { id: 'calling', label: 'Calling', choice: 'domains' }] },
      ] },
      { id: 'domains', one: 'Domain', many: 'Domains', picked: 'features', options: [{ id: 'storm', label: 'Storm Domain', features: [
        { id: 'storm_gifts', label: 'Storm Gifts', learns: { these: ['spark', 'gale'] } },
        { id: 'storm_list', label: 'Storm List', learns: { more: ['dart', 'quake'] } }] }] },
      { id: 'gifts', one: 'Gift', many: 'Gifts', options: [{ id: 'fey', label: 'Fey Blood', features: [
        { id: 'fey_light', label: 'Fey Light', learns: { these: ['light'], with: { hit: '1d20 + @charm + 2', dc: '10 + @charm', mod: '@charm' } } }] }] },
    ],
    items: { slots: [{ id: 'prepared', label: 'PREPARED', count: 1 }], types: [GEAR, SPELLS], list: [
      spell('spark', 'Spark', 1, ['mage'], { damage: '1d8 + @cast_mod', save: 'MIGHT' }, CLASS_CAST),
      spell('gale', 'Gale', 2, ['mage'], {}, CLASS_CAST),
      spell('dart', 'Dart', 1, ['mage'], { damage: '1d4 COLD' }, CLASS_CAST),
      spell('quake', 'Quake', 2, ['mage'], {}, CLASS_CAST),
      spell('light', 'Light', 0, ['mage'], { damage: '1d6 + @cast_mod RADIANT', save: 'GRACE' }, CLASS_CAST),
      spell('mend', 'Mend', 1, ['priest'], { healing: '1d8 + @cast_mod' }, CLASS_CAST),
      spell('hymn', 'Hymn', 1, ['priest'], {}, CLASS_CAST),
      { id: 'rod', label: 'Rod', type: 'gear', values: { damage: '1d6 + @cast_mod' } },
    ] },
  };
  change(def);
  return def;
};
const line = (name, type = 'spells') => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type });
const who = (picks, lines = [], more = {}) => ({ name: 'Wren', wits: 4, faith: 3, charm: 5, inventory: JSON.stringify(lines), [PICKS_KEY]: picks, ...more });
const STORM = { classes: [{ option: 'priest', level: 1 }], domains: [{ option: 'storm', from: 'calling' }] };
const said = (def) => checkDefinition(def).problems.map((p) => `${p.where}: ${p.message}`);
const itemOf = (def, id) => def.items.list.find((i) => i.id === id);
const saysOn = (data, id, def = GAME()) => spellSaysOf(def, data)(itemOf(def, id));
const roll = (data, index, column, def = GAME(), rng = () => 0) => rollGear(def, data, index, column, { rng, who: 'Wren' });

describe('checked', () => {
  const at = (learns) => said(GAME((d) => { d.choices[1].options[0].features[0].learns = learns; })).filter((p) => p.includes('storm_gifts')).map((p) => p.replace(/^.*storm_gifts, learns(, )?/, ''));
  it('a sound game passes, and its file carries it all', () => {
    expect(said(GAME())).toEqual([]);
    const read = citysys.readFile(JSON.stringify(citysys.buildFile({ definition: GAME(), version: 1, origin: 'sys_giftgiftgiftgift' })));
    expect(read.problems).toEqual([]);
    expect(read.file.definition.choices).toEqual(GAME().choices);
  });
  it('spells of this game, each once, and nothing a list has', () => {
    expect(at({ these: ['spark', 'rod', 7] })).toEqual(['these: rod is not one of this game\'s spells', 'these: 7 is not one of this game\'s spells']);
    expect(at({ more: ['spark', 'spark'] })).toEqual(['more: A spell named twice']);
    expect(at({ these: [] })).toEqual(['these: 1 to 40 of this game\'s spells']);
    expect(at({ more: Array.from({ length: 41 }, () => 'spark') })).toEqual(['more: 1 to 40 of this game\'s spells']);
    expect(at({ these: ['spark'], count: 2, always: true })).toEqual(['count: Not with THESE SPELLS', 'always: Not with THESE SPELLS']);
    expect(at({ these: ['spark'], more: ['dart'] })).toEqual(['more: Not with THESE SPELLS']);
    expect(at({ more: ['dart'], with: { mod: '2' } })).toEqual(['with: Not with MORE TO PICK FROM']);
  });
  it('ITS OWN: any of the three, each read as a pool\'s is', () => {
    expect(at({ count: 1, with: { dc: '12' } })).toEqual([]);
    expect(at({ all: true, with: {} })).toEqual(['with: Its own HIT, DC or MODIFIER, or nothing']);
    expect(at({ these: ['spark'], with: { hit: '1d20 + @luck', speed: 3 } })).toEqual(['with, speed: Not part of ITS OWN', 'with, hit: @luck: no stat or formula is called that']);
    expect(at({ these: ['spark'], with: { hit: ' ', dc: '8 +' } })).toEqual(['with, hit: Dice to hit, like 1d20 + @int_mod + @prof, or nothing', expect.stringMatching(/^with, dc: /)]);
    expect(at({ these: ['spark'], with: { mod: '1'.repeat(201), hit: '1'.repeat(201) } })).toEqual(['with, hit: At most 200 characters', 'with, mod: At most 200 characters']);
  });
  it('a pool\'s MODIFIER is a formula', () => {
    const pooled = (mod) => said(GAME((d) => { d.choices[0].options[0].features[0].pool.mod = mod; })).filter((p) => p.includes('arcana')).map((p) => p.split('arcana, ')[1]);
    expect(pooled('@wits +')).toEqual([expect.stringMatching(/^pool, mod: /)]);
    expect(pooled('1'.repeat(201))).toEqual(['pool, mod: At most 200 characters']);
  });
  it('@cast_mod in an item\'s dice only where someone says a MODIFIER', () => {
    const none = GAME((d) => { for (const o of d.choices[0].options) delete o.features[0].pool.mod; delete d.choices[2].options[0].features[0].learns.with; });
    expect(castModsIn(none)).toEqual([]);
    expect(said(none)).toContain('item spark, values, damage: @cast_mod: no stat or formula is called that');
    expect(castModsIn(GAME())).toEqual(['@wits', '@faith', '@charm']);
    // Said on an improvement, or on an item's feature, too.
    expect(castModsIn({ levels: { improvements: [{ id: 'a', learns: { these: ['x'], with: { mod: '3' } } }] } })).toEqual(['3']);
    expect(castModsIn({ items: { list: [{ id: 'i', features: [{ id: 'f', pool: { mod: '4' } }] }] } })).toEqual(['4']);
  });
  it('read as it is meant', () => {
    expect(learnsOf({ learns: { these: ['a'], with: { mod: '1' } } })).toMatchObject({ all: true, always: true, count: 0, these: ['a'], own: { mod: '1' } });
    expect(learnsOf({ learns: { more: ['a'] } })).toMatchObject({ all: false, count: 0, more: ['a'] });
    expect(learnsOf({ learns: { count: 2 } })).not.toHaveProperty('own');
  });
});

describe('THESE SPELLS', () => {
  it('known and in the book, ready without preparing, whoever\'s list they are on; nothing to pick', () => {
    const def = GAME();
    const data = withWholeLists(def, who(STORM));
    expect(JSON.parse(data.inventory).map((l) => l.name)).toEqual(['Spark', 'Gale']);
    expect([...grantedOf(def, data)]).toEqual([['spark', 'Storm Gifts'], ['gale', 'Storm Gifts']]);
    expect(learningsShown(def, data).find((l) => l.feature === 'storm_gifts')).toMatchObject({ learned: ['spark', 'gale'], left: 0, all: true, these: true, always: true, offers: [], past: [] });
    expect(castAction(def, data, { item: 'spark', feature: 'devotion', level: 1 })).toMatchObject({ ok: true, name: 'Spark' });
    expect(learnAction(def, data, { kind: 'unlearn', feature: 'storm_gifts', item: 'spark' }, { gm: true })).toEqual({ ok: false, error: 'Storm Gifts gives its spells by name: nothing to pick' });
    expect(withSpellsSet(def, data, { storm_gifts: [] }, { gm: true })).toEqual({ error: 'Storm Gifts gives its spells by name: nothing to pick' });
  });
  it('one the game has no more is left out; an improvement\'s work too', () => {
    const gone = GAME((d) => { d.items.list = d.items.list.filter((i) => i.id !== 'gale'); });
    expect(learningsOf(gone, who(STORM)).find((l) => l.feature.id === 'storm_gifts').learned).toEqual(['spark']);
    const better = withImprovements(GAME((d) => { d.levels = { improvements: [{ id: 'gift', label: 'Gift', on: 'all', at: [1], learns: { these: ['light'] } }] }; }));
    expect(JSON.parse(withWholeLists(better, who({ classes: [{ option: 'mage', level: 1 }] })).inventory).map((l) => l.name)).toEqual(['Light']);
  });
});

describe('MORE TO PICK FROM', () => {
  const offers = (def, data, feature) => learningsShown(def, data).find((l) => l.feature === feature).offers;
  it('its class\'s other features offer them, within their levels; it teaches none itself', () => {
    const def = GAME();
    expect(learningsShown(def, who(STORM)).map((l) => l.feature)).toEqual(['devotion', 'storm_gifts']);
    expect(offers(def, who(STORM), 'devotion')).toEqual(['dart', 'mend', 'hymn']);
    expect(offers(def, who({ classes: [{ option: 'priest', level: 1 }] }), 'devotion')).toEqual(['mend', 'hymn']);
    const learned = learnAction(def, who(STORM), { kind: 'learn', feature: 'devotion', item: 'dart' });
    expect(learned.ok).toBe(true);
    expect(learnAction(def, who(STORM), { kind: 'learn', feature: 'devotion', item: 'quake' }).error).toContain('is a level 2 spell');
    expect(learnAction(def, who({ classes: [{ option: 'priest', level: 1 }] }), { kind: 'learn', feature: 'devotion', item: 'dart' }).error).toBe('Dart isn\'t on the lists Devotion teaches from');
  });
  it('another class\'s are as they were; from a feature of no class, every list has them', () => {
    const def = GAME((d) => { d.choices[2].options[0].features.push({ id: 'fey_list', label: 'Fey List', learns: { more: ['hymn'] } }); });
    const both = { classes: [{ option: 'mage', level: 1 }, { option: 'priest', level: 1 }], domains: STORM.domains };
    expect(offers(def, who(both), 'arcana')).toEqual(['spark', 'dart']);
    expect(offers(def, who({ ...both, gifts: [{ option: 'fey' }] }), 'arcana')).toEqual(['spark', 'dart', 'hymn']);
  });
});

describe('whose HIT, DC and MODIFIER', () => {
  it('a spell given by name is its class\'s, though it is on another\'s list', () => {
    const data = who(STORM, [line('Spark'), line('Dart')]);
    expect(saysOn(data, 'spark')).toEqual({ mod: 3, hit: { text: '1d20 + @faith', of: 'PRIEST', mod: 0, over: [] }, dc: 11 });
    // A Priest who is a Mage too casts it as either: the higher, as one on both lists.
    const both = who({ classes: [{ option: 'priest', level: 1 }, { option: 'mage', level: 1 }], domains: STORM.domains }, [line('Spark'), line('Dart'), line('Mend')]);
    expect(saysOn(both, 'spark')).toMatchObject({ mod: 4, hit: { of: 'MAGE', over: ['PRIEST'] }, dc: 12 });
    expect(saysOn({ ...both, faith: 9 }, 'spark')).toMatchObject({ mod: 9, hit: { of: 'PRIEST', over: ['MAGE'] }, dc: 17 });
    // One MORE TO PICK FROM adds is its class's as well; a spell on one list, that class's alone.
    expect(saysOn({ ...both, faith: 9 }, 'dart')).toMatchObject({ mod: 9, dc: 17 });
    expect(saysOn(both, 'mend')).toMatchObject({ mod: 3, hit: { of: 'PRIEST', over: [] }, dc: 11 });
  });
  it('ITS OWN, with no class at all; the higher where a class of theirs casts it too', () => {
    const data = who({ gifts: [{ option: 'fey' }] }, [line('Light')]);
    expect(saysOn(data, 'light')).toEqual({ mod: 5, hit: { text: '1d20 + @charm + 2', of: 'FEY LIGHT', mod: 0, over: [] }, dc: 15 });
    expect(saysOn(who({ gifts: [{ option: 'fey' }], classes: [{ option: 'mage', level: 1 }] }, [line('Light')], { wits: 20 }), 'light')).toMatchObject({ mod: 20, hit: { of: 'MAGE', over: ['FEY LIGHT'] }, dc: 28 });
    // Only what it says is its own: with no DC there, the class's.
    const def = GAME((d) => { d.choices[2].options[0].features[0].learns.with = { mod: '@charm' }; });
    expect(saysOn(who({ gifts: [{ option: 'fey' }] }, [line('Light')]), 'light', def)).toEqual({ mod: 5, hit: { text: '1d20', of: null, mod: 0, over: [] } });
    expect(castAsOf(def, data).get('light').own).toEqual([{ feature: 'fey_light', name: 'Fey Light', mod: 5 }]);
  });
  it('none of it in a game that says none', () => {
    const plain = GAME((d) => { d.choices = d.choices.slice(0, 1); for (const o of d.choices[0].options) { delete o.features[0].pool.mod; o.features = o.features.slice(0, 1); } });
    expect(castAsOf(plain, who({ classes: [{ option: 'mage', level: 1 }] })).size).toBe(0);
    expect(saysOn(who({ classes: [{ option: 'mage', level: 1 }] }, [line('Dart')]), 'dart', plain)).toEqual({ hit: { text: '1d20 + @wits', of: 'MAGE', mod: 0, over: [] }, dc: 12 });
  });
  it('casters who share slots each keep their own', () => {
    const pools = poolsOf(GAME((d) => { d.shared_slots = {}; }), who({ classes: [{ option: 'mage', level: 1 }, { option: 'priest', level: 1 }] }));
    expect(pools).toHaveLength(1);
    expect(pools[0].members.map((p) => p.mod)).toEqual([4, 3]);
  });
});

describe('@cast_mod in dice', () => {
  const data = who(STORM, [line('Spark'), line('Mend'), line('Rod', 'gear')]);
  it('rolled with its caster\'s; a thing no class casts, with their highest; none, 0', () => {
    expect(roll(data, 0, 'damage')).toMatchObject({ ok: true, value: 4 });
    expect(roll(data, 0, 'damage').history).toContain('1d8 + @cast_mod [1 + 3 = 4]\nSAVE: MIGHT · DC 11');
    expect(roll(data, 1, 'healing')).toMatchObject({ ok: true, value: 4 });
    expect(roll(data, 2, 'damage')).toMatchObject({ ok: true, value: 4 });
    // A Mage who is a Priest too heals as the Priest: the spell is on no other list.
    const both = who({ classes: [{ option: 'mage', level: 1 }, { option: 'priest', level: 1 }] }, [line('Mend')], { wits: 9 });
    expect(roll(both, 0, 'healing')).toMatchObject({ ok: true, value: 4 });
    // Half of 9, rounded down.
    const half = GAME((d) => { d.choices[0].options[0].features[0].pool.mod = '@wits / 2'; });
    expect(poolsOf(half, both).map((p) => p.mod)).toEqual([4, 3]);
    expect(roll(who({}, [line('Rod', 'gear')]), 0, 'damage')).toMatchObject({ ok: true, value: 1 });
    expect(castModOf(GAME(), who({ classes: [{ option: 'mage', level: 1 }, { option: 'priest', level: 1 }] }), null)).toBe(4);
  });
  it('in a DAMAGE that names its types, with ITS OWN', () => {
    expect(roll(who({ gifts: [{ option: 'fey' }] }, [line('Light')]), 0, 'damage')).toMatchObject({ ok: true, value: 6, parts: [{ value: 6, label: 'RADIANT' }] });
  });
  it('a stat of the game\'s own by that name stays the game\'s', () => {
    const def = GAME((d) => { d.stats[0].stats.push({ id: 'cast_mod', label: 'Cast Mod' }); });
    expect(roll({ ...data, cast_mod: 7 }, 0, 'damage', def)).toMatchObject({ value: 8 });
  });
  it('the sheet is told each spell\'s number, and its items keep the dice', () => {
    const w = workedOf(GAME(), data);
    expect(w.items.find((i) => i.id === 'spark')).toMatchObject({ mod: 3, dc: 11 });
    expect(itemsRenderedOf(GAME()).list.find((i) => i.id === 'spark').values.damage).toBe('1d8 + @cast_mod');
    const read = readGearLines(GAME(), data, ['1d6 + @cast_mod', '1d6 + (-1)']);
    expect(read.reads[0]).toMatchObject({ ok: true, low: 4, high: 9, used: [{ token: '@cast_mod', label: 'The caster\'s modifier', value: 3 }] });
    expect(read.reads[1]).toMatchObject({ ok: true, low: 0, high: 5 });
  });
  it('read in the builder\'s box for an item\'s dice, and nowhere else', () => {
    const read = (f, def = GAME()) => previewFormulas(def, [f])[0];
    expect(read({ text: '1d8 + @cast_mod', kind: 'damage' })).toMatchObject({ ok: true, reads: [{ id: 'cast_mod', label: 'The caster\'s modifier' }] });
    expect(read({ text: '1d8 FIRE + @cast_mod COLD', kind: 'damage' })).toMatchObject({ ok: true });
    expect(read({ text: '1d8 + @cast_mod', kind: 'refill', cast: true })).toMatchObject({ ok: true });
    expect(read({ text: '1d8 + @cast_mod', kind: 'refill' })).toMatchObject({ ok: false });
    expect(read({ text: '1d8 + @cast_mod', kind: 'damage' }, GAME((d) => { d.choices = []; d.items.list = []; }))).toMatchObject({ ok: false });
    const fixed = GAME((d) => { d.choices[0].options[0].features[0].pool.mod = '6'; });
    expect(read({ text: '1d8 + @cast_mod', kind: 'damage' }, fixed)).toMatchObject({ value: 7, most: 14 });
  });
  it('an ITEMS file may say it', () => {
    const file = (def) => readItemsFile(def, ['[spells]', 'name, level, damage', 'Bolt, 1, 1d8 + @cast_mod'].join('\n'));
    expect(file(GAME()).items.list.find((i) => i.label === 'Bolt').values.damage).toBe('1d8 + @cast_mod');
  });
});
