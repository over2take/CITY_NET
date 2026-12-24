import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { exampleItemsFile, itemsListFile, itemsFileName, withImportedItems, itemPartText, itemIdsOf, MAX_BYTES , itemsHint } from '../itemsImport';
import type { Definition } from '../systemsApi';

/**
 * The ITEMS tab's IMPORT as logic (8aL3b; approved mockup docs/mockups/items-layout.html, 2026-11-14, section 5): the
 * example made from the system (the user's call), the list as it is, read back by the server's own reader
 * (backend systemBuilder/itemsImport.js): the example without a mistake, the list unchanged.
 */

const require_ = createRequire(import.meta.url);
const { readItemsFile } = require_('../../../../backend/systemBuilder/itemsImport.js');
const { MAX_BYTES: SERVER_MAX } = require_('../../../../backend/systemBuilder/choicesImport.js');
const { checkDefinition } = require_('../../../../backend/systemBuilder/definition.js');

const TESTFALL = {
  format: 1, name: 'Testfall',
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }, { id: 'strain', label: 'Strain' }] }],
  derived: [{ id: 'might_mod', label: 'Might mod', formula: 'floor((@might - 10) / 2)' }],
  items: {
    slots: [{ id: 'attuned', label: 'ATTUNED', count: 3 }],
    installs: [{ id: 'cyberware', label: 'CYBERWARE', against: 'strain', limit: '@might' }],
    types: [
      { id: 'gear', label: 'GEAR', one: 'Gear', columns: [{ id: 'weight', label: 'WEIGHT', kind: 'number', unit: 'LB' }, { id: 'price', label: 'PRICE', kind: 'number' }] },
      { id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [
        { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'heals', label: 'HEALS', kind: 'dice' }, { id: 'range', label: 'RANGE', kind: 'text' },
        { id: 'ammo', label: 'AMMO', kind: 'count', button: 'FIRE' }, { id: 'grade', label: 'GRADE', kind: 'pick', options: ['LIGHT', 'HEAVY'] }] },
      { id: 'empty', label: 'EMPTY', columns: [] },
    ],
    list: [
      { id: 'pistol', label: 'Pistol', type: 'weapons', values: { damage: '2d6 + @might_mod', range: '30 m, more or less', ammo: 6, grade: 'LIGHT' }, description: 'A snub revolver; loud.' },
      { id: 'rounds', label: 'Pistol Rounds', type: 'gear', values: { weight: 0.05, price: 1 } },
      { id: 'jack', label: 'Cranial Jack', type: 'gear', needs: 'cyberware', cost: 0.25 },
      { id: 'boots', label: 'Boots of Quiet', needs: 'carried', features: [{ id: 'quiet', label: 'Quiet Step', text: 'Hush, now.', uses: { count: '1', refill: 'long_rest' } }] },
      { id: 'ring', label: 'Ring of Might', needs: 'attuned', features: [{ id: 'mighty', label: 'Mighty', modifiers: [{ target: 'might', amount: '2' }] }] },
    ],
  },
} as unknown as Definition;
const PLAIN = { format: 1, name: 'Marshford', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'str', label: 'Str' }] }], items: { list: [{ id: 'rope', label: 'Rope', values: { weight: 10 } }] } } as unknown as Definition;

describe('DOWNLOAD EXAMPLE: made from the system it comes from', () => {
  it('a text column\'s sample goes by what it is called: a RANGE a distance, a SAVE one of the game\'s stats, else words (2026-12-23)', () => {
    const def = { ...TESTFALL, items: { types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', columns: [
      { id: 'range', label: 'RANGE', kind: 'text' }, { id: 'save', label: 'SAVE', kind: 'text' }, { id: 'look', label: 'LOOK', kind: 'text' }] }], list: [] } } as unknown as Definition;
    const file = exampleItemsFile(def);
    expect(file).toMatch(/^Sample Spell, 30 m, Might half, A few words,/m);
    expect(file).toMatch(/^Sample Spell 2, melee, , ,/m);
    expect(readItemsFile(def, file).ok).toBe(true);
  });

  it('a section per type with its own columns; needs in its words; cost because it has an install; read back without a mistake', () => {
    const file = exampleItemsFile(TESTFALL);
    // In shops (8a7a3b2): the first sold, the second kept out; a type without a PRICE column has its own price column.
    expect(file).toContain('\n[gear]\nname, weight, price, in shops, buy back, needs, cost, words\nSample Gear, 2, 25, yes, , worn, , What the table reads about it.\nSample Gear 2, 1, 5, no, , attuned, , \n');
    expect(file).toContain('\n[weapons]\nname, damage, heals, range, ammo, grade, price, in shops, buy back, attacks, animation, needs, cost, words\nSample Weapon, 1d8 + @might_mod, 2d4 + 2, 30 m, 6, LIGHT, 25, yes, , ranged, arrow, worn, , What the table reads about it.\nSample Weapon 2, 1d6, 1d4, melee, 1, HEAVY, , no, , , , attuned, , \n');
    expect(file).toContain('\n[empty]\nname, price, in shops, buy back, needs, cost, words\n');
    expect(file).toContain('# price is what it costs in the shops, a number (a type with a PRICE column of its own has it there). in shops is yes or no:');
    expect(file).toContain('[features]\nitem, feature, words, uses, refill\nSample Gear, A feature, "What it does, in words.", 1, Short rest');
    expect(file).toContain('# needs is when its features count: worn, carried, attuned (a slot), cyberware (an install).');
    expect(file).toContain('# PICK ONE is one of its words: WEAPONS GRADE: LIGHT, HEAVY.');
    const read = readItemsFile(TESTFALL, file);
    expect(read.skipped).toEqual([]);
    expect(read.added.items.map((i: { item: string }) => i.item)).toEqual(['Sample Gear', 'Sample Gear 2', 'Sample Weapon', 'Sample Weapon 2', 'Sample EMPTY', 'Sample EMPTY 2']);
    expect(checkDefinition(withImportedItems(TESTFALL, read.items)).problems).toEqual([]);
  });

  it('a DAMAGE column\'s MOST LINES ARE in its sample rows (8b2b); the notes say how a type is written; read back without a mistake', () => {
    const typed = JSON.parse(JSON.stringify(TESTFALL)) as Definition & { items: { types: { columns: { id: string; usual?: string }[] }[] } };
    typed.items.types[1].columns[0].usual = 'piercing';
    const file = exampleItemsFile(typed);
    expect(file).toContain('\nSample Weapon, 1d8 + @might_mod PIERCING DMG, 2d4 + 2,');
    expect(file).toContain('\nSample Weapon 2, 1d6 PIERCING DMG, 1d4,');
    expect(file).toContain('# DAMAGE and DICE are dice, like 1d8 + @might_mod; a DAMAGE may name its type after them, 1d8 FIRE DMG, or several, 1d8 SLASHING + 2d6 FIRE.');
    const read = readItemsFile(typed, file);
    expect(read.skipped).toEqual([]);
    expect(checkDefinition(withImportedItems(typed, read.items)).problems).toEqual([]);
    // Its type switched off: plain dice.
    const off = { ...typed, damage: { types: { piercing: { on: false } } } } as unknown as Definition;
    expect(exampleItemsFile(off)).toContain('\nSample Weapon 2, 1d6, 1d4,');
  });

  it('a system with GEAR alone and no slots or installs: [gear], worn or carried, no cost column', () => {
    const file = exampleItemsFile(PLAIN);
    expect(file).toContain('\n[gear]\nname, weight, price, needs, words\nSample Gear, 2, 25, worn, What the table reads about it.\nSample Gear 2, 1, 5, carried, \n');
    expect(file).not.toContain('cost');
    expect(file).toContain('# needs is when its features count: worn, carried.');
    expect(file).toContain('1d8 + @str');
    expect(readItemsFile(PLAIN, file).skipped).toEqual([]);
  });

  it('an install and no slot: the second row installed, at a cost of 1', () => {
    const wired = { ...TESTFALL, items: { ...(TESTFALL.items as object), slots: [] } } as unknown as Definition;
    expect(exampleItemsFile(wired)).toContain('Sample Gear 2, 1, 5, no, , cyberware, 1, \n');
    expect(readItemsFile(wired, exampleItemsFile(wired)).skipped).toEqual([]);
  });
});

describe('DOWNLOAD THIS LIST: the items as they are, back unchanged', () => {
  it('each type\'s items under its own columns, features below, notes for what a file never carries', () => {
    const file = itemsListFile(TESTFALL);
    expect(file).toContain('\n[weapons]\nname, damage, heals, range, ammo, grade, price, in shops, buy back, attacks, animation, needs, cost, words\nPistol, 2d6 + @might_mod, , "30 m, more or less", 6, LIGHT, , , , , , worn, , "A snub revolver; loud."\n');
    expect(file).toContain('\n[gear]\nname, weight, price, in shops, buy back, needs, cost, words\nPistol Rounds, 0.05, 1, , , worn, , \nCranial Jack, , , , , cyberware, 0.25, \nBoots of Quiet, , , , , carried, , \nRing of Might, , , , , attuned, , \n');
    // A type with no items has no section.
    expect(file).not.toContain('[empty]');
    expect(file).toContain('Boots of Quiet, Quiet Step, "Hush, now.", 1, Long rest');
    expect(file).toContain('# Ring of Might · Mighty also has modifiers, set in the builder');
    // A feature's resistances (8b3b), said beside it.
    const shaped = TESTFALL as unknown as { items: { list: { id: string; features?: object[] }[] } };
    const warm = { ...TESTFALL, items: { ...shaped.items, list: shaped.items.list.map((i) => (i.id !== 'ring' ? i : { ...i, features: (i.features ?? []).map((f) => ({ ...f, resistances: [{ kind: 'resist', type: 'cold' }] })) })) } } as unknown as Definition;
    expect(itemsListFile(warm)).toContain('# Ring of Might · Mighty also has modifiers, resistances, set in the builder');
    const read = readItemsFile(TESTFALL, file);
    expect(read).toMatchObject({ changes: 0, skipped: [] });
    expect(read.items).toEqual(TESTFALL.items);
  });

  it('a name starting with #, a slot named apart from its id: written so they read back unchanged', () => {
    const odd = { ...TESTFALL, items: { ...(TESTFALL.items as object), slots: [{ id: 'attuned', label: 'Bonded', count: 1 }],
      list: [{ id: 'pick', label: '#1 Pick', type: 'gear', needs: 'attuned' }] } } as unknown as Definition;
    const file = itemsListFile(odd);
    expect(file).toContain('"#1 Pick", , , , , bonded, , ');
    const read = readItemsFile(odd, file);
    expect(read).toMatchObject({ changes: 0, skipped: [] });
    expect(read.items).toEqual(odd.items);
  });

  it('a {formula} in the words (2026-12-22), commas and all: back unchanged', () => {
    const words = 'You fire {if(@might >= 17, 4, if(@might >= 11, 3, 1))} beams, "each" its own.';
    const def = { ...PLAIN, items: { ...(PLAIN.items as object), list: [{ id: 'ray', label: 'Ray', description: words }] } } as unknown as Definition;
    const read = readItemsFile(def, itemsListFile(def));
    expect([read.changes, read.skipped, (read.items.list as { description: string }[])[0].description]).toEqual([0, [], words]);
  });

  it('a system making no types: one [gear] section, back unchanged', () => {
    const file = itemsListFile(PLAIN);
    expect(file).toContain('[gear]\nname, weight, price, needs, words\nRope, 10, , worn, \n');
    expect(readItemsFile(PLAIN, file)).toMatchObject({ changes: 0, skipped: [] });
  });

  it('a column or type named like another, or like what every item has, goes by its id', () => {
    const odd = { ...PLAIN, items: { types: [{ id: 'a', label: 'KIT', columns: [{ id: 'w1', label: 'WEIGHT', kind: 'number' }, { id: 'w2', label: 'WEIGHT', kind: 'number' }, { id: 'n', label: 'NAME', kind: 'text' }] }, { id: 'b', label: 'KIT', columns: [] }],
      list: [{ id: 'x', label: 'X', type: 'a', values: { w1: 1, w2: 2, n: 'n' } }, { id: 'y', label: 'Y', type: 'b' }] } } as unknown as Definition;
    const file = itemsListFile(odd);
    expect(file).toContain('[a]\nname, w1, w2, n, price, in shops, buy back, needs, words');
    expect(file).toContain('[b]\nname, price, in shops, buy back, needs, words');
  });
});

describe('PRICE and IN SHOPS (8a7a3b2)', () => {
  const SHOPPED = { ...TESTFALL, items: { ...(TESTFALL.items as object), list: [
    { id: 'pistol', label: 'Pistol', type: 'weapons', values: { damage: '2d6', ammo: 6 }, price: 200, in_shops: true },
    { id: 'rounds', label: 'Pistol Rounds', type: 'gear', values: { weight: 0.05, price: 1 }, in_shops: true },
    { id: 'ring', label: 'Ring of Might', type: 'gear', price: 5000, in_shops: false },
    { id: 'rope', label: 'Rope', type: 'gear' },
  ] } } as unknown as Definition;

  it('written as each item has them: its own price where its type has no PRICE column; IN SHOPS only where it says; back unchanged', () => {
    const file = itemsListFile(SHOPPED);
    expect(file).toContain('\nPistol, 2d6, , , 6, , 200, yes, , , , worn, , \n');
    expect(file).toContain('\nPistol Rounds, 0.05, 1, yes, , worn, , \nRing of Might, , , no, , worn, , \nRope, , , , , worn, , \n');
    const read = readItemsFile(SHOPPED, file);
    expect(read).toMatchObject({ changes: 0, skipped: [] });
    expect(read.items).toEqual(SHOPPED.items);
    expect(checkDefinition(withImportedItems(SHOPPED, read.items)).problems).toEqual([]);
  });

  it('a column named PRICE under another id holds the price too: no own price column beside it', () => {
    const named = { ...PLAIN, items: { types: [{ id: 'kit', label: 'KIT', columns: [{ id: 'cost', label: 'PRICE', kind: 'number' }] }], list: [{ id: 'x', label: 'X', type: 'kit', values: { cost: 4 } }] } } as unknown as Definition;
    expect(itemsListFile(named)).toContain('[kit]\nname, price, in shops, buy back, needs, words\nX, 4, , , worn, \n');
  });

  it('a game without types of its own: neither column, as before', () => {
    expect(itemsListFile(PLAIN)).not.toContain('in shops');
    expect(exampleItemsFile(PLAIN)).not.toContain('in shops');
  });
});

describe('the import box\'s hint (8a7a5)', () => {
  it('the system\'s first type headed by the columns its file has, and the features; read back without a mistake', () => {
    const hint = itemsHint(TESTFALL);
    expect(hint).toBe('Paste a table here, or upload a file. DOWNLOAD EXAMPLE gives one in the right shape.\n\n[gear]\nname, weight, price, in shops, buy back, needs, cost, words\n\n[features]\nitem, feature, words, uses, refill');
    // Its table, below the words: read back without a mistake.
    expect(readItemsFile(TESTFALL, hint.slice(hint.indexOf('\n\n') + 2)).skipped).toEqual([]);
    expect(itemsHint(PLAIN)).toContain('[gear]\nname, weight, price, needs, words\n');
  });
});

describe('the rest', () => {
  it('file names; the limit as the server\'s; a preview put in place; each change in words; the ids', () => {
    expect(itemsFileName(TESTFALL, 'example')).toBe('testfall-items-example.csv');
    expect(itemsFileName(TESTFALL, 'list')).toBe('testfall-items.csv');
    expect(MAX_BYTES).toBe(SERVER_MAX);
    expect(withImportedItems(TESTFALL, { list: [] }).items).toEqual({ list: [] });
    expect(withImportedItems(TESTFALL, {})).not.toHaveProperty('items');
    expect(itemPartText(TESTFALL, { part: 'needs', from: 'worn', to: 'attuned' })).toBe('NEEDS WORN → ATTUNED');
    expect(itemPartText(TESTFALL, { part: 'needs', from: 'cyberware', to: '' })).toBe('NEEDS CYBERWARE → nothing');
    expect(itemPartText(TESTFALL, { part: 'words', from: '', to: 'x'.repeat(70) })).toBe(`WORDS nothing → "${'x'.repeat(59)}…"`);
    expect(itemPartText(TESTFALL, { part: 'refill', from: 'long_rest', to: 'short_rest' })).toBe('REFILL LONG REST → SHORT REST');
    expect(itemPartText(TESTFALL, { part: 'damage', from: '2d6', to: '3d6' })).toBe('DAMAGE 2d6 → 3d6');
    expect(itemIdsOf(TESTFALL.items as Record<string, unknown>)).toEqual(['pistol', 'rounds', 'jack', 'boots', 'quiet', 'ring', 'mighty']);
    expect(itemIdsOf(undefined)).toEqual([]);
  });
});

describe('CLASSES in the files (9d3b1)', () => {
  const ARCANE = {
    format: 1, name: 'Arcane', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'int', label: 'Intellect' }] }],
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'wizard', label: 'Wizard' }, { id: 'warlock', label: 'Warlock' }] }],
    items: {
      types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'classes', label: 'CLASSES', kind: 'classes' }] }],
      list: [
        { id: 'hex', label: 'Hex', type: 'spells', values: { level: 1, classes: ['warlock', 'wizard'] } },
        { id: 'light', label: 'Light', type: 'spells', values: { level: 0, classes: ['wizard'] } },
        { id: 'odd', label: 'Odd', type: 'spells', values: { level: 2 } },
      ],
    },
  } as unknown as Definition;

  it('DOWNLOAD THIS LIST writes them by name, ; between, in the game\'s order; back unchanged', () => {
    const file = itemsListFile(ARCANE);
    expect(file).toContain('# CLASSES is several of this system\'s classes, by name, with ; between: Wizard; Warlock.');
    // (9d6e1b1: a spell's ROLLS TO HIT, HIT MODIFIER, DC, DC MODIFIER and OWN DC after IN SHOPS, blank where unsaid.)
    expect(file).toContain('\nHex, 1, "Wizard; Warlock", , , , , , , , , worn, ');
    expect(file).toContain('\nLight, 0, Wizard, , , , , , , , , worn, ');
    expect(file).toContain('\nOdd, 2, , , , , , , , , , worn, ');
    const read = readItemsFile(ARCANE, file);
    expect(read).toMatchObject({ skipped: [] });
    // Read back in the game's order: Hex's two classes as Wizard first.
    const back = (read.items as { list: { id: string; values?: { classes?: string[] } }[] }).list;
    expect(back.find((i) => i.id === 'hex')!.values!.classes).toEqual(['wizard', 'warlock']);
    expect(back.find((i) => i.id === 'light')!.values!.classes).toEqual(['wizard']);
  });

  it('DOWNLOAD EXAMPLE fills them from the game\'s own, read back without a mistake', () => {
    const file = exampleItemsFile(ARCANE);
    expect(file).toContain('Sample Spell, 2, Wizard,');
    expect(file).toContain('Sample Spell 2, 1, "Wizard; Warlock",');
    const read = readItemsFile(ARCANE, file);
    expect(read.skipped).toEqual([]);
    expect(checkDefinition({ ...ARCANE, items: read.items }).problems).toEqual([]);
  });

  it('no CLASSES column, no note', () => {
    expect(itemsListFile(TESTFALL)).not.toContain('# CLASSES');
  });
});

describe('one type alone, and a type of spells told (9d3b2; approved mockup magic-pools, answer 13A)', () => {
  const SPELLED = {
    ...TESTFALL,
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'wizard', label: 'Wizard' }] }],
    items: {
      ...(TESTFALL as unknown as { items: object }).items,
      types: [...(TESTFALL as unknown as { items: { types: object[] } }).items.types,
        { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'cost', label: 'COST', kind: 'number' }, { id: 'classes', label: 'CLASSES', kind: 'classes' }] }],
      list: [...(TESTFALL as unknown as { items: { list: object[] } }).items.list,
        { id: 'spark', label: 'Spark', type: 'spells', values: { level: 0, cost: 0, classes: ['wizard'] }, features: [{ id: 'crackle', label: 'Crackle', text: 'Bright.' }] }],
    },
  } as unknown as Definition;

  it('the list of one type: its section and its items\' features only, notes for its columns; back unchanged', () => {
    const file = itemsListFile(SPELLED, 'spells');
    expect(file).toContain('\n[spells]\nname, level, cost, classes, price, in shops, buy back, rolls to hit, hit modifier, dc, dc modifier, own dc, needs, install cost, words\nSpark, 0, 0, Wizard, , , , , , , , , worn, , \n');
    expect(file).not.toContain('[weapons]');
    expect(file).not.toContain('[gear]');
    expect(file).toContain('Spark, Crackle, Bright., , ');
    expect(file).not.toContain('Boots of Quiet, Quiet Step');
    expect(file).not.toContain('# PICK ONE');
    expect(file).toContain('# LEVEL is the spell\'s level: 0 is a cantrip, always ready and free to cast.');
    expect(file).toContain('# COST is what casting it spends from a pool of points, like MANA.');
    const read = readItemsFile(SPELLED, file);
    expect(read).toMatchObject({ changes: 0, skipped: [] });
    expect(read.items).toEqual(SPELLED.items);
    // The whole list says the spells too; a type no one has is the whole list.
    expect(itemsListFile(SPELLED)).toContain('# LEVEL is the spell\'s level');
    expect(itemsListFile(SPELLED, 'nope')).toBe(itemsListFile(SPELLED));
    expect(itemsListFile(TESTFALL)).not.toContain('# LEVEL is');
    // A LEVEL and a COST on a type that isn't spells are no spell's.
    const ranked = { ...TESTFALL, items: { ...(TESTFALL as unknown as { items: object }).items, types: [{ id: 'gear', label: 'GEAR', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'cost', label: 'COST', kind: 'number' }] }] } } as unknown as Definition;
    expect(itemsListFile(ranked)).not.toContain('# LEVEL is');
    expect(itemsListFile(ranked)).not.toContain('# COST is');
  });

  it('the example of one type: its section alone, its features sampled on it, read back without a mistake', () => {
    const file = exampleItemsFile(SPELLED, 'weapons');
    expect(file).toContain('\n[weapons]\n');
    expect(file).not.toContain('[spells]');
    expect(file).toContain('[features]\nitem, feature, words, uses, refill\nSample Weapon, A feature');
    expect(file).toContain('# PICK ONE is one of its words: WEAPONS GRADE: LIGHT, HEAVY.');
    expect(file).not.toContain('# LEVEL is');
    expect(readItemsFile(SPELLED, file).skipped).toEqual([]);
    expect(exampleItemsFile(SPELLED, 'spells')).toContain('Sample Spell, 2, 25, Wizard,');
  });

  it('a section keeps the name it has in the whole file, where two types share one', () => {
    const twins = { ...TESTFALL, items: { ...(TESTFALL as unknown as { items: object }).items, types: [
      { id: 'gear', label: 'GEAR', columns: [] }, { id: 'gear_2', label: 'GEAR', columns: [] }] } } as unknown as Definition;
    expect(exampleItemsFile(twins, 'gear_2')).toContain('\n[gear_2]\n');
  });

  it('a CLASSES change said by the names of the classes', () => {
    expect(itemPartText(SPELLED, { part: 'classes', from: 'wizard', to: 'wizard; ghost' })).toBe('CLASSES WIZARD → WIZARD, GHOST');
    expect(itemPartText(SPELLED, { part: 'classes', from: '', to: 'wizard' })).toBe('CLASSES nothing → WIZARD');
    expect(itemPartText(TESTFALL, { part: 'classes', from: '', to: 'wizard' })).toBe('CLASSES nothing → wizard');
    // Another column of a game with CLASSES is said as it is.
    expect(itemPartText(SPELLED, { part: 'range', from: '', to: 'melee' })).toBe('RANGE nothing → melee');
  });

  it('its file named for the type', () => {
    expect(itemsFileName(SPELLED, 'list', 'spells')).toBe('testfall-spells.csv');
    expect(itemsFileName(SPELLED, 'example', 'spells')).toBe('testfall-spells-example.csv');
    expect(itemsFileName(SPELLED, 'list')).toBe('testfall-items.csv');
    expect(itemsFileName(SPELLED, 'list', 'nope')).toBe('testfall-items.csv');
  });
});

describe('PER LEVEL ABOVE and MARK in ITEMS files (9d6a1)', () => {
  const MARKED = { format: 1, name: 'Marked', items: {
    types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [
      { id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' },
      { id: 'higher', label: 'AT HIGHER LEVELS', kind: 'per_level' }, { id: 'ritual', label: 'RITUAL', kind: 'mark' },
    ] }],
    list: [
      { id: 'lance', label: 'Thunder Lance', type: 'spells', values: { level: 1, damage: '2d8', higher: '1d8', ritual: true } },
      { id: 'burst', label: 'Fireburst', type: 'spells', values: { level: 2, damage: '3d6' } },
    ],
  } } as unknown as Definition;

  it('the example says what each is, writes yes and no and dice, and reads back with nothing skipped', () => {
    const file = exampleItemsFile(MARKED);
    expect(file).toContain('# PER LEVEL ABOVE is dice added to DAMAGE and HEALING for each level the spell is cast above its own, like 1d6.');
    expect(file).toContain('# A MARK, like RITUAL, is yes or no: yes shows its name as a tag on the line.');
    expect(file).toMatch(/Sample Spell, [^\n]*, 1d8, yes,/);
    expect(file).toMatch(/Sample Spell 2, [^\n]*, 1d6, no,/);
    expect(readItemsFile(MARKED, file).skipped).toEqual([]);
  });

  it('a list without either says nothing of them', () => {
    const plain = { ...MARKED, items: { ...(MARKED.items as object), types: [{ id: 'spells', label: 'SPELLS', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }] }] } } as unknown as Definition;
    const file = exampleItemsFile(plain);
    expect(file).not.toContain('PER LEVEL ABOVE');
    expect(file).not.toContain('A MARK');
  });

  it('DOWNLOAD THIS LIST: a MARK on as yes, off as nothing, back unchanged', () => {
    const file = itemsListFile(MARKED);
    expect(file).toContain('Thunder Lance, 1, 2d8, 1d8, yes,');
    expect(file).toContain('Fireburst, 2, 3d6, , ,');
    const read = readItemsFile(MARKED, file);
    expect(read).toMatchObject({ changes: 0, skipped: [] });
    expect(read.items).toEqual(MARKED.items);
  });
});

describe('ITEMS NEEDED in ITEMS files (9d6d1)', () => {
  const NEEDING = { format: 1, name: 'Needing', items: {
    types: [
      { id: 'gear', label: 'GEAR', one: 'Gear', columns: [{ id: 'weight', label: 'WEIGHT', kind: 'number' }] },
      { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [
        { id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'materials', label: 'MATERIALS', kind: 'items' },
      ] },
    ],
    list: [
      { id: 'sulfur', label: 'Sulfur Pinch', type: 'gear' },
      { id: 'chalk', label: 'Chalk', type: 'gear', values: { weight: 1 } },
      { id: 'fan', label: 'Ember Fan', type: 'spells', values: { level: 1, materials: [{ item: 'sulfur', count: 1, used: true }, { item: 'chalk', count: 2 }] } },
      { id: 'spark', label: 'Spark', type: 'spells', values: { level: 0 } },
    ],
  } } as unknown as Definition;

  it('the example says how it is written, writes the game\'s items, and reads back with nothing skipped', () => {
    const file = exampleItemsFile(NEEDING);
    expect(file).toContain('# ITEMS NEEDED, like MATERIALS, is this system\'s items by name, ; between, each with x and how many, and used where a use');
    expect(file).toMatch(/Sample Spell, [^\n]*, Sulfur Pinch x1 used,/);
    expect(file).toMatch(/Sample Spell 2, [^\n]*, "Sulfur Pinch x1; Chalk x2",/);
    expect(readItemsFile(NEEDING, file).skipped).toEqual([]);
  });

  it('a list without one says nothing of it', () => {
    const plain = { ...NEEDING, items: { ...(NEEDING.items as object), types: [{ id: 'spells', label: 'SPELLS', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }] }] } } as unknown as Definition;
    expect(exampleItemsFile(plain)).not.toContain('ITEMS NEEDED');
  });

  it('DOWNLOAD THIS LIST: by name with how many and used, none as nothing, back unchanged', () => {
    const file = itemsListFile(NEEDING);
    expect(file).toContain('Ember Fan, 1, "Sulfur Pinch x1 used; Chalk x2",');
    expect(file).toContain('Spark, 0, ,');
    const read = readItemsFile(NEEDING, file);
    expect(read).toMatchObject({ changes: 0, skipped: [] });
    expect(read.items).toEqual(NEEDING.items);
  });
});

describe('a spell\'s hit and DC in ITEMS files (9d6e1b1)', () => {
  const HITTING = { format: 1, name: 'Hitfall', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }], items: {
    types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'level', label: 'LEVEL', kind: 'number' }] }],
    list: [
      { id: 'dart', label: 'Frost Dart', type: 'spells', values: { hit: '1d20 + @wits + 8', level: 1 }, spell_hit: { from: 'own' }, spell_dc: { from: 'own', formula: '8 + @wits' } },
      { id: 'fan', label: 'Ember Fan', type: 'spells', values: { level: 1 }, spell_hit: { from: 'class', mod: 2 }, spell_dc: { from: 'class', mod: -1 } },
      { id: 'spark', label: 'Spark', type: 'spells', values: { level: 0 }, spell_hit: { from: 'none' } },
      { id: 'glow', label: 'Glow', type: 'spells', values: { level: 0 } },
    ],
  } } as unknown as Definition;

  it('the example says how they are written, and reads back with nothing skipped', () => {
    const file = exampleItemsFile(HITTING);
    expect(file).toContain('# rolls to hit is class (the caster\'s class\'s SPELL HIT), own (its own HIT) or no;');
    expect(file).toMatch(/name, hit, level, price, in shops, buy back, rolls to hit, hit modifier, dc, dc modifier, own dc, attacks, animation, needs, words/);
    expect(file).toMatch(/Sample Spell, [^\n]*, class, \+2, class, , , ranged, arrow, worn,/);
    expect(file).toMatch(/Sample Spell 2, [^\n]*, no, , , , , , , carried,/);
    expect(readItemsFile(HITTING, file).skipped).toEqual([]);
  });

  it('DOWNLOAD THIS LIST: each spell\'s as it is, unsaid as blanks, back unchanged', () => {
    const file = itemsListFile(HITTING);
    expect(file).toContain('Frost Dart, 1d20 + @wits + 8, 1, , , , own, , own, , 8 + @wits, , , worn,');
    expect(file).toContain('Ember Fan, , 1, , , , class, +2, class, -1, , , , worn,');
    expect(file).toContain('Spark, , 0, , , , no, , , , , , , worn,');
    expect(file).toContain('Glow, , 0, , , , , , , , , , , worn,');
    const read = readItemsFile(HITTING, file);
    expect(read).toMatchObject({ changes: 0, skipped: [] });
    expect(read.items).toEqual(HITTING.items);
  });

  it('a type that isn\'t spells has no such columns', () => {
    expect(itemsListFile(HITTING).split('\n').filter((l) => l.startsWith('name,')).every((l) => l.includes('rolls to hit'))).toBe(true);
    const plain = { ...HITTING, items: { types: [{ id: 'gear', label: 'GEAR', one: 'Gear', columns: [] }], list: [{ id: 'rope', label: 'Rope', type: 'gear' }] } } as unknown as Definition;
    expect(itemsListFile(plain)).not.toContain('rolls to hit');
    expect(exampleItemsFile(plain)).not.toContain('rolls to hit');
  });
});
