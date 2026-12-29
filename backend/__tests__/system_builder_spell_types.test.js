import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

/**
 * A type of spells (9d3a; approved mockup docs/mockups/spells-at-the-table.html, 2026-12-09, all recommended): a CLASSES
 * column of several of the game's classes, CAST FROM THE CASTING POOLS and PREPARED IN a slot on the type, THIS CLASS
 * PREPARES on a casting pool; checked, told to the sheet, read from an ITEMS file, and carried in the system file.
 */

const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { typesOf, valueProblem, classesOf, itemValues, typeNamed, defaultType, lineColumns } = require_('../systemBuilder/itemTypes');
const { spellOf } = require_('../systemBuilder/items');
const { itemsFromLines } = require_('../systemBuilder/itemsFromCatalogue');
const { itemsRenderedOf } = require_('../systemBuilder/choices');
const { readItemsFile } = require_('../systemBuilder/itemsImport');
const { buildFile, readFile } = require_('../systemBuilder/citysys');

const SLOTS = { name: 'SPELL SLOTS', shape: 'level', levels: { 1: '2' }, refill: { rests: ['long_rest'] }, prepares: true };
const SPELLS = { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', prepared: 'prepared', columns: [
  { id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'cost', label: 'COST', kind: 'number' }, { id: 'classes', label: 'CLASSES', kind: 'classes' },
  { id: 'damage', label: 'DAMAGE', kind: 'damage' },
] };
const ARCANE = {
  format: 1, name: 'Arcane', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'int', label: 'Intellect' }] }],
  rests: { long_rest: { name: 'Long rest' } },
  choices: [
    { id: 'classes', one: 'Class', many: 'Classes', levelled: true, again: true, options: [
      { id: 'wizard', label: 'Wizard', features: [{ id: 'spellcasting', label: 'Spellcasting', pool: SLOTS }] },
      { id: 'warlock', label: 'Warlock' }, { id: 'sorcerer', label: 'Sorcerer' },
    ] },
    { id: 'feats', one: 'Feat', many: 'Feats', options: [{ id: 'tough', label: 'Tough' }] },
  ],
  items: {
    slots: [{ id: 'prepared', label: 'PREPARED', count: '@int + 1' }],
    types: [SPELLS],
    list: [
      { id: 'fire_bolt', label: 'Fire Bolt', type: 'spells', values: { level: 0, cost: 0, classes: ['wizard', 'sorcerer'], damage: '2d10 FIRE' } },
      { id: 'hex', label: 'Hex', type: 'spells', values: { level: 1, cost: 2, classes: ['warlock'] } },
    ],
  },
};
const said = (def) => checkDefinition(def).problems.map((p) => `${p.where}: ${p.message}`);
const withType = (type, more = {}) => ({ ...ARCANE, items: { ...ARCANE.items, types: [type], ...more } });
const withSpell = (values) => ({ ...ARCANE, items: { ...ARCANE.items, list: [{ id: 'odd', label: 'Odd', type: 'spells', values }] } });

describe('a sound system of spells', () => {
  it('has no problems', () => {
    expect(said(ARCANE)).toEqual([]);
  });

  it('the game\'s classes: each option of its lists with levels, once, by name or id', () => {
    expect(classesOf(ARCANE)).toEqual([{ id: 'wizard', label: 'Wizard' }, { id: 'warlock', label: 'Warlock' }, { id: 'sorcerer', label: 'Sorcerer' }]);
    const twice = { ...ARCANE, choices: [...ARCANE.choices, { id: 'more', one: 'M', many: 'Ms', levelled: true, options: [{ id: 'wizard', label: 'Again' }, 'odd', { label: 'no id' }] }] };
    expect(classesOf(twice).map((c) => c.id)).toEqual(['wizard', 'warlock', 'sorcerer']);
    expect(classesOf({ choices: [{ levelled: true, options: [{ id: 'monk', label: ' ' }, { id: 'bard' }] }] })).toEqual([{ id: 'monk', label: 'monk' }, { id: 'bard', label: 'bard' }]);
    expect(classesOf({ format: 1 })).toEqual([]);
    expect(classesOf(null)).toEqual([]);
  });
});

describe('the type\'s settings (answer 1A)', () => {
  it('CAST FROM THE CASTING POOLS: pools, or nothing', () => {
    expect(said(withType({ ...SPELLS, cast: 'charges' }))).toEqual(['type spells, cast: pools (the casting pools), or nothing']);
    const { cast: _c, ...none } = SPELLS;
    expect(said(withType(none))).toEqual([]);
  });

  it('PREPARED IN: one of the system\'s slots, or nothing', () => {
    expect(said(withType({ ...SPELLS, prepared: 'attuned' }))).toEqual(['type spells, prepared: No slot is called attuned']);
    expect(said(withType({ ...SPELLS, prepared: 3 }))).toEqual(['type spells, prepared: One of this system\'s slots, or nothing']);
    expect(said(withType(SPELLS, { slots: undefined }))).toEqual(['type spells, prepared: No slot is called prepared']);
    const { prepared: _p, ...none } = SPELLS;
    expect(said(withType(none))).toEqual([]);
  });

  it('told to the sheet with the type; unsaid, not told', () => {
    const [type] = itemsRenderedOf(ARCANE).types;
    expect(type).toMatchObject({ id: 'spells', cast: 'pools', prepared: 'prepared' });
    expect(type.columns.find((c) => c.id === 'classes')).toEqual({ id: 'classes', label: 'CLASSES', kind: 'classes',
      classes: [{ id: 'wizard', label: 'Wizard' }, { id: 'warlock', label: 'Warlock' }, { id: 'sorcerer', label: 'Sorcerer' }] });
    const { cast: _c, prepared: _p, ...plain } = SPELLS;
    const [bare] = itemsRenderedOf(withType({ ...plain, cast: 'charges' })).types;
    expect(bare).not.toHaveProperty('cast');
    expect(bare).not.toHaveProperty('prepared');
  });
});

describe('a CLASSES column (answer 11A of magic-pools)', () => {
  it('needs the game\'s classes to pick from', () => {
    const noClasses = { ...ARCANE, choices: [ARCANE.choices[1]] };
    expect(said({ ...noClasses, items: { ...ARCANE.items, list: [] } })).toEqual(['type spells, column classes, kind: CLASSES picks from the game\'s classes: a list with levels on CHOICES']);
    expect(said(withType({ ...SPELLS, columns: [{ id: 'classes', label: 'CLASSES', kind: 'classes', options: ['A'] }] }, { list: [] })))
      .toEqual(['type spells, column classes, options: Not part of a CLASSES column']);
  });

  it('an item\'s value: several of them by id, each once', () => {
    const wrong = 'Some of Wizard, Warlock, Sorcerer';
    for (const v of [[], 'wizard', ['cleric'], ['wizard', 'cleric'], [3], null]) expect(said(withSpell({ classes: v })), JSON.stringify(v)).toEqual([`item odd, values, classes: ${wrong}`]);
    expect(said(withSpell({ classes: ['wizard', 'wizard'] }))).toEqual(['item odd, values, classes: A class is there twice']);
    expect(said(withSpell({ classes: ['sorcerer', 'wizard'] }))).toEqual([]);
    const column = typesOf(ARCANE)[0].columns.find((c) => c.id === 'classes');
    expect(valueProblem({ ...column, classes: [] }, ['wizard'], null)).toBe('Some of the game\'s classes');
  });

  it('the sheet is told an item\'s classes as they are kept', () => {
    expect(itemValues(ARCANE, ARCANE.items.list[0], { known: () => true, refused: () => '' }).classes).toEqual(['wizard', 'sorcerer']);
  });
});

describe('THIS CLASS PREPARES on a casting pool (answer 2A)', () => {
  it('true, or nothing', () => {
    const pooled = (pool) => ({ ...ARCANE, choices: [{ ...ARCANE.choices[0], options: [{ id: 'wizard', label: 'Wizard', features: [{ id: 'spellcasting', label: 'Spellcasting', pool }] }, ...ARCANE.choices[0].options.slice(1)] }, ARCANE.choices[1]] });
    for (const v of [false, 'yes', 1]) expect(said(pooled({ ...SLOTS, prepares: v })), String(v)).toEqual(['list classes, option wizard, feature spellcasting, pool, prepares: true, or nothing']);
    const { prepares: _p, ...unsaid } = SLOTS;
    expect(said(pooled(unsaid))).toEqual([]);
  });
});

describe('an ITEMS file', () => {
  const read = (...lines) => readItemsFile(ARCANE, lines.join('\n'));
  it('reads CLASSES by name or id, ; between, each once', () => {
    const r = read('[spells]', 'name, level, cost, classes, damage', 'Magic Missile, 1, 2, Wizard; SORCERER; wizard, 3d4 + 3 FORCE', 'Eldritch Blast, 0, 0, warlock, 1d10 FORCE');
    expect(r.skipped).toEqual([]);
    expect(r.items.list.find((i) => i.label === 'Magic Missile').values.classes).toEqual(['wizard', 'sorcerer']);
    expect(r.items.list.find((i) => i.label === 'Eldritch Blast').values.classes).toEqual(['warlock']);
    expect(checkDefinition({ ...ARCANE, items: r.items }).problems).toEqual([]);
  });

  it('by id where the name differs, and a stray ; or space ignored', () => {
    const mage = { ...ARCANE, choices: [{ ...ARCANE.choices[0], options: [{ ...ARCANE.choices[0].options[0], label: 'Mage' }, ...ARCANE.choices[0].options.slice(1)] }, ARCANE.choices[1]] };
    const r = readItemsFile(mage, ['[spells]', 'name, level, classes', 'Shield, 1, wizard ;  Sorcerer;'].join('\n'));
    expect(r.skipped).toEqual([]);
    expect(r.items.list.find((i) => i.label === 'Shield').values.classes).toEqual(['wizard', 'sorcerer']);
  });

  it('a class the game hasn\'t is named, the row skipped', () => {
    const r = read('[spells]', 'name, level, classes', 'Cure Wounds, 1, Cleric; Wizard');
    expect(r.skipped).toEqual([{ line: 3, message: 'Cure Wounds: CLASSES are some of Wizard, Warlock, Sorcerer, with ; between: not Cleric' }]);
  });
});

describe('the system file', () => {
  it('carries the type\'s settings, a CLASSES column and its values, and THIS CLASS PREPARES, back unchanged', () => {
    const file = buildFile({ definition: ARCANE, version: 1, origin: 'sys_arcanearcanearca' });
    const back = readFile(JSON.stringify(file));
    expect(back.problems).toEqual([]);
    expect(back.file.definition.items).toEqual(ARCANE.items);
    expect(back.file.definition.choices).toEqual(ARCANE.choices);
  });
});

describe('an ITEMS file, a spell\'s COST beside an install\'s cost (9d3b2)', () => {
  const WIRED = { ...ARCANE, stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'int', label: 'Intellect' }, { id: 'strain', label: 'Strain' }] }],
    items: { ...ARCANE.items, installs: [{ id: 'cyberware', label: 'CYBERWARE', against: 'strain', limit: '10' }],
      types: [SPELLS, { id: 'gear', label: 'GEAR', columns: [] }] } };
  const read = (def, ...lines) => readItemsFile(def, lines.join('\n'));

  it('COST is the spell\'s own column, INSTALL COST what installing it costs', () => {
    const r = read(WIRED, '[spells]', 'name, level, cost, classes, needs, install cost', 'Chip Spell, 1, 3, Wizard, cyberware, 0.5');
    expect(r.skipped).toEqual([]);
    expect(r.items.list.find((i) => i.label === 'Chip Spell')).toMatchObject({ needs: 'cyberware', cost: 0.5, values: { level: 1, cost: 3 } });
    // Without INSTALL COST, the spell's COST is its own and nothing is installed.
    const plain = read(WIRED, '[spells]', 'name, level, cost, classes', 'Mana Bolt, 1, 2, Wizard');
    expect(plain.skipped).toEqual([]);
    const bolt = plain.items.list.find((i) => i.label === 'Mana Bolt');
    expect(bolt.values.cost).toBe(2);
    expect(bolt).not.toHaveProperty('cost');
  });

  it('a type without a COST of its own: COST and INSTALL COST both what installing costs', () => {
    for (const head of ['cost', 'install cost']) {
      const r = read(WIRED, '[gear]', `name, needs, ${head}`, 'Jack, cyberware, 0.25');
      expect(r.skipped, head).toEqual([]);
      expect(r.notes, head).toEqual([]);
      expect(r.items.list.find((i) => i.label === 'Jack').cost, head).toBe(0.25);
    }
  });

  it('what isn\'t read is said in the words the downloads use; with no installs, either is ignored', () => {
    expect(read(WIRED, '[spells]', 'name, colour', 'X').notes[0].message).toBe('The colour column isn\'t one of SPELLS\'s: only name, level, cost, classes, damage, price, in shops, buy back, rolls to hit, hit modifier, dc, dc modifier, own dc, targets, targets more, attacks, animation, needs, install cost, words');
    expect(read(WIRED, '[gear]', 'name, colour', 'X').notes[0].message).toBe('The colour column isn\'t one of GEAR\'s: only name, price, in shops, buy back, needs, cost, words');
    expect(read(ARCANE, '[spells]', 'name, install cost', 'X').notes[0].message).toBe('This system has no installs, so the install cost column is ignored');
  });
});

describe('CLASSES read back (9d3b2)', () => {
  const read = (...lines) => readItemsFile(ARCANE, lines.join('\n'));
  it('kept in the game\'s order; the same ones are no change, others said with ; between', () => {
    const same = read('[spells]', 'name, classes', 'Fire Bolt, Sorcerer; Wizard');
    expect(same.changes).toBe(0);
    const other = read('[spells]', 'name, classes', 'Fire Bolt, Warlock; Wizard');
    expect(other.items.list.find((i) => i.id === 'fire_bolt').values.classes).toEqual(['wizard', 'warlock']);
    expect(other.changed.items[0].parts).toEqual([{ part: 'classes', from: 'wizard; sorcerer', to: 'wizard; warlock' }]);
    const fewer = read('[spells]', 'name, classes', 'Fire Bolt, Wizard');
    expect(fewer.changed.items[0].parts).toEqual([{ part: 'classes', from: 'wizard; sorcerer', to: 'wizard' }]);
  });
});

describe('a type of spells listed first (9d3c: Testfall\'s Knife was a spell)', () => {
  const GEAR = { id: 'gear', label: 'GEAR', one: 'Gear', columns: [{ id: 'weight', label: 'WEIGHT', kind: 'number' }] };
  const FIRST = { ...ARCANE, items: { ...ARCANE.items, types: [SPELLS, GEAR], list: [...ARCANE.items.list, { id: 'knife', label: 'Knife' }] } };

  it('an item or a line naming no type is of the first that isn\'t spells, and no spell', () => {
    expect(defaultType(typesOf(FIRST)).id).toBe('gear');
    expect(typeNamed(FIRST, undefined).id).toBe('gear');
    expect(typeNamed(FIRST, 'spells').id).toBe('spells');
    expect(spellOf(FIRST, FIRST.items.list.find((i) => i.id === 'knife'))).toBeNull();
    expect(lineColumns(FIRST, { name: 'Rope', values: { weight: 2 } }, FIRST.items.list).type).toBe('gear');
    expect(lineColumns(FIRST, { name: 'Knife' }, FIRST.items.list).type).toBe('gear');
  });

  it('every type spells: the first, as before', () => {
    expect(defaultType(typesOf(ARCANE)).id).toBe('spells');
  });

  it('a shop\'s catalogue lines with no type become the default type\'s items', () => {
    const { items } = itemsFromLines(FIRST, { general: [{ name: 'Lantern' }] });
    expect(items.map((i) => [i.label, i.type])).toEqual([['Lantern', 'gear']]);
  });
});
