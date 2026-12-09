import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

/**
 * A type of spells (9d3a; approved mockup docs/mockups/spells-at-the-table.html, 2026-12-09, all recommended): a CLASSES
 * column of several of the game's classes, CAST FROM THE CASTING POOLS and PREPARED IN a slot on the type, THIS CLASS
 * PREPARES on a casting pool; checked, told to the sheet, read from an ITEMS file, and carried in the system file.
 */

const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { typesOf, valueProblem, classesOf, itemValues } = require_('../systemBuilder/itemTypes');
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
