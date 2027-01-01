import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

/**
 * Casting pools (9d1a; approved mockup docs/mockups/magic-pools.html, 2026-12-08): a class's feature gives a pool, BY SPELL
 * LEVEL (a Wizard's slots), ONE LEVEL (a Warlock's Pact Magic) or POINTS (mana), its size worked out on the character, what
 * is spent kept on the sheet, each with its own refill. Checked, worked out for the sheet, and carried in the system file.
 */

const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { poolsOf, workedOf, PICKS_KEY } = require_('../systemBuilder/choices');
const { POOLS_KEY, refillOf } = require_('../systemBuilder/castingPools');
const citysys = require_('../systemBuilder/citysys');
const { readChoicesFile } = require_('../systemBuilder/choicesImport');
const { readItemsFile } = require_('../systemBuilder/itemsImport');

const SLOTS = { name: 'SPELL SLOTS', shape: 'level', levels: { 1: '@wizard_level + 1', 2: 'if(@wizard_level >= 3, 2, 0)', 3: 'if(@wizard_level >= 5, 2, 0)' }, refill: { rests: ['long_rest'] } };
const PACT = { name: 'PACT MAGIC', shape: 'one', count: 'if(@warlock_level >= 2, 2, 1)', at: 'min(5, ceil(@warlock_level / 2))', refill: { rests: ['short_rest', 'long_rest'], how: 'all' } };
const MANA = { name: 'MANA', shape: 'points', count: '@adept_level * 4 + @int', refill: { rests: ['long_rest'], how: 'by', by: '@int' } };

const CLASSES = { id: 'classes', one: 'Class', many: 'Classes', levelled: true, again: true, options: [
  { id: 'wizard', label: 'Wizard', features: [{ id: 'spellcasting', label: 'Spellcasting', at: 1, pool: SLOTS }] },
  { id: 'warlock', label: 'Warlock', features: [{ id: 'pact_magic', label: 'Pact Magic', at: 1, pool: PACT }] },
  { id: 'adept', label: 'Adept', features: [{ id: 'mana', label: 'Mana', at: 1, pool: MANA }] },
  { id: 'fighter', label: 'Fighter', features: [{ id: 'second_wind', label: 'Second Wind', at: 1, uses: { count: '1', refill: 'short_rest' } }] },
] };
const EMBER = (lists = [CLASSES]) => ({ format: 1, name: 'Emberfall', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'int', label: 'Intellect' }] }], choices: lists });
const problems = (pool) => checkDefinition(EMBER([{ ...CLASSES, options: [{ id: 'mage', label: 'Mage', features: [{ id: 'arcane', label: 'Arcane', at: 1, pool }] }] }])).problems.map((p) => `${p.where}: ${p.message}`);
const W = 'list classes, option mage, feature arcane, pool';

describe('a casting pool, checked', () => {
  it('the three shapes check clean, with or without a refill', () => {
    expect(checkDefinition(EMBER()).problems).toEqual([]);
    expect(problems({ name: 'SLOTS', shape: 'level', levels: { 1: '2' } })).toEqual([]);
  });

  it('a name, a shape of the three, and what the shape needs', () => {
    expect(problems('slots')).toEqual([`${W}: Must say what it is called, its shape and how many`]);
    expect(problems({ shape: 'level', levels: { 1: '2' } })).toEqual([`${W}, name: Must have a name`]);
    expect(problems({ name: 'x'.repeat(31), shape: 'level', levels: { 1: '2' } })).toEqual([`${W}, name: At most 30 characters`]);
    expect(problems({ name: 'SLOTS', shape: 'wands' })).toEqual([`${W}, shape: level (by spell level), one (one level) or points`]);
    expect(problems({ name: 'SLOTS', shape: 'level' })).toEqual([`${W}, levels: How many at each spell level`]);
    expect(problems({ name: 'SLOTS', shape: 'level', levels: { 0: '1', 11: '1', x: '1', '01': '1' } })).toEqual([
      `${W}, levels, 0: A spell level from 1 to 10`, `${W}, levels, 11: A spell level from 1 to 10`, `${W}, levels, x: A spell level from 1 to 10`, `${W}, levels, 01: A spell level from 1 to 10`]);
    expect(problems({ name: 'SLOTS', shape: 'level', levels: { 1: '2' }, count: '3', at: '1' })).toEqual([
      `${W}, count: Only on a pool of ONE LEVEL or POINTS: BY SPELL LEVEL says how many at each level`, `${W}, at: Only on a pool of ONE LEVEL or POINTS: BY SPELL LEVEL says how many at each level`]);
    expect(problems({ name: 'PACT', shape: 'one' })).toEqual([`${W}, count: How many slots`, `${W}, at: The level every slot is cast at`]);
    expect(problems({ name: 'MANA', shape: 'points', levels: { 1: '1' }, at: '2' })).toEqual([`${W}, levels: Only on a pool BY SPELL LEVEL`, `${W}, count: How many points`, `${W}, at: Only on a pool of ONE LEVEL`]);
    expect(problems({ name: 'MANA', shape: 'points', count: '5', wands: 1 })).toEqual([`${W}, wands: Not part of a casting pool`]);
  });

  it('its formulas checked as any formula is', () => {
    expect(problems({ name: 'MANA', shape: 'points', count: '5 *' }).join(' ')).toMatch(/pool, count/);
    expect(problems({ name: 'SLOTS', shape: 'level', levels: { 2: '2 +' } }).join(' ')).toMatch(/pool, levels, 2/);
  });

  it('a refill: the system\'s rests, ALL, HALF or BY an amount, BY needing how much', () => {
    expect(problems({ name: 'M', shape: 'points', count: '5', refill: 'rest' })).toEqual([`${W}, refill: Which rests, and how much comes back`]);
    expect(problems({ name: 'M', shape: 'points', count: '5', refill: { rests: ['nap', 3] } })).toEqual([
      `${W}, refill, rests: nap is not one of this system's rests`, `${W}, refill, rests: That is not one of this system's rests`]);
    expect(problems({ name: 'M', shape: 'points', count: '5', refill: { rests: 'long_rest' } })).toEqual([`${W}, refill, rests: A list of this system's rests`]);
    expect(problems({ name: 'M', shape: 'points', count: '5', refill: { how: 'most' } })).toEqual([`${W}, refill, how: all, half or by (an amount)`]);
    expect(problems({ name: 'M', shape: 'points', count: '5', refill: { how: 'by' } })).toEqual([`${W}, refill, by: How much comes back`]);
    expect(problems({ name: 'M', shape: 'points', count: '5', refill: { how: 'by', by: ' ' } })).toEqual([`${W}, refill, by: How much comes back`]);
    // Dice, as a rest's amounts: rolled when the rest is taken.
    expect(problems({ name: 'M', shape: 'points', count: '5', refill: { how: 'by', by: '1d4 + @int' } })).toEqual([]);
    expect(problems({ name: 'M', shape: 'points', count: '5', refill: { how: 'by', by: 2 } })).toEqual([]);
    expect(problems({ name: 'M', shape: 'points', count: '5', refill: { how: 'by', by: '1d1' } })).toEqual([`${W}, refill, by: A die has 2 to 1000 sides`]);
    expect(problems({ name: 'M', shape: 'points', count: '5', refill: { how: 'by', by: '2 +' } }).join(' ')).toMatch(/refill, by/);
    expect(problems({ name: 'M', shape: 'points', count: '5', refill: { how: 'all', by: '2' } })).toEqual([`${W}, refill, by: Only when it comes back BY an amount`]);
    expect(problems({ name: 'M', shape: 'points', count: '5', refill: { rests: Array(11).fill('long_rest') } })).toEqual([`${W}, refill, rests: At most 10`]);
    expect(problems({ name: 'M', shape: 'points', count: '5', refill: { rests: ['long_rest'], wait: 1 } })).toEqual([`${W}, refill, wait: Not part of a refill`]);
  });

  it('a refill read: ALL to start, BY with its amount, no rests ticked kept as none', () => {
    expect(refillOf({})).toEqual({ rests: [], how: 'all' });
    expect(refillOf(MANA)).toEqual({ rests: ['long_rest'], how: 'by', by: '@int' });
    expect(refillOf({ refill: { how: 'half', by: '2' } })).toEqual({ rests: [], how: 'half' });
  });
});

describe('a character\'s pools, worked out', () => {
  const sheet = (picks, more = {}) => ({ int: 3, [PICKS_KEY]: { classes: picks }, ...more });

  it('only the classes with a pool give one: a Fighter has none, and no pools are said', () => {
    const fighter = sheet([{ option: 'fighter', level: 3 }]);
    expect(poolsOf(EMBER(), fighter)).toEqual([]);
    expect(workedOf(EMBER(), fighter)).not.toHaveProperty('pools');
  });

  it('BY SPELL LEVEL: each level\'s slots from its formula, a level of none left out, spent kept within', () => {
    const wizard3 = sheet([{ option: 'wizard', level: 3 }], { [POOLS_KEY]: { spellcasting: { 1: 2, 2: 9 } } });
    // And (9d6e1b2) whose it is: the class that gave it.
    expect(poolsOf(EMBER(), wizard3)).toEqual([{ feature: 'spellcasting', name: 'SPELL SLOTS', shape: 'level', refill: { rests: ['long_rest'], how: 'all' },
      levels: [{ level: 1, max: 4, spent: 2 }, { level: 2, max: 2, spent: 2 }], class: 'wizard', class_name: 'Wizard' }]);
  });

  it('ONE LEVEL: how many and the level they are cast at; POINTS: how many; a Wizard 5 / Warlock 2 has both pools, each its own', () => {
    const both = sheet([{ option: 'wizard', level: 5 }, { option: 'warlock', level: 2 }], { [POOLS_KEY]: { pact_magic: 1 } });
    const [slots, pact] = poolsOf(EMBER(), both);
    expect(slots.levels.map((l) => [l.level, l.max])).toEqual([[1, 6], [2, 2], [3, 2]]);
    expect(pact).toEqual({ feature: 'pact_magic', name: 'PACT MAGIC', shape: 'one', refill: { rests: ['short_rest', 'long_rest'], how: 'all' }, max: 2, spent: 1, at: 1, class: 'warlock', class_name: 'Warlock' });
    const adept = sheet([{ option: 'adept', level: 2 }], { [POOLS_KEY]: { mana: 'x' } });
    expect(poolsOf(EMBER(), adept)).toEqual([{ feature: 'mana', name: 'MANA', shape: 'points', refill: { rests: ['long_rest'], how: 'by', by: '@int' }, max: 11, spent: 0, class: 'adept', class_name: 'Adept' }]);
    expect(workedOf(EMBER(), both).pools.map((p) => p.name)).toEqual(['SPELL SLOTS', 'PACT MAGIC']);
  });

  it('an item gives one as a feature does, while it works: a Staff of Embers carried', () => {
    const staffed = { ...EMBER(), items: { list: [{ id: 'staff', label: 'Staff of Embers', needs: 'carried', features: [{ id: 'embers', label: 'Embers', pool: { name: 'CHARGES', shape: 'points', count: '7' } }] }] } };
    const carrying = { inventory: JSON.stringify([{ name: 'Staff of Embers', qty: 1, carry: 'stowed' }]) };
    expect(poolsOf(staffed, carrying).map((p) => [p.name, p.max])).toEqual([['CHARGES', 7]]);
    // An item's is no class's.
    expect(poolsOf(staffed, carrying)[0]).not.toHaveProperty('class');
    expect(poolsOf(staffed, {})).toEqual([]);
  });

  it('a size it can\'t work out, or below 0, is none; a cast-at level is at least 1', () => {
    const odd = EMBER([{ ...CLASSES, options: [{ id: 'odd', label: 'Odd', features: [{ id: 'oddpool', label: 'Odd', at: 1, pool: { name: 'ODD', shape: 'one', count: '-3', at: '0' } }] }] }]);
    expect(poolsOf(odd, sheet([{ option: 'odd', level: 1 }]))).toEqual([{ feature: 'oddpool', name: 'ODD', shape: 'one', refill: { rests: [], how: 'all' }, max: 0, spent: 0, at: 1, class: 'odd', class_name: 'Odd' }]);
  });
});

describe('the files that change a list or items (9d2a)', () => {
  it('a CHOICES file changing a feature\'s words keeps its casting pool, and says so', () => {
    const r = readChoicesFile(EMBER(), 'classes', ['[features]', 'option, feature, level, words', 'Wizard, Spellcasting, 1, Arcane study.'].join('\n'));
    expect(r.list.options[0].features[0]).toEqual({ id: 'spellcasting', label: 'Spellcasting', at: 1, text: 'Arcane study.', pool: SLOTS });
    expect(r.notes).toEqual([{ line: 3, message: 'Wizard · Spellcasting keeps its casting pool, set in the builder' }]);
  });

  it('an ITEMS file the same', () => {
    const staffed = { ...EMBER(), items: { list: [{ id: 'staff', label: 'Staff of Embers', features: [{ id: 'embers', label: 'Embers', pool: MANA }] }] } };
    const r = readItemsFile(staffed, ['[features]', 'item, feature, words', 'Staff of Embers, Embers, Warm to hold.'].join('\n'));
    expect(r.items.list[0].features).toEqual([{ id: 'embers', label: 'Embers', text: 'Warm to hold.', pool: MANA }]);
    expect(r.notes).toEqual([{ line: 3, message: 'Staff of Embers · Embers keeps its casting pool, set in the builder' }]);
  });
});

describe('SPELL HIT and SAVE DC on a pool (9d6e1a; approved mockup class-spell-hit, answer 3A)', () => {
  const ARCANE = { ...SLOTS, hit: '1d20 + @int + 2', dc: '8 + @int + 2' };
  const mage = (pool) => EMBER([{ ...CLASSES, options: [{ id: 'mage', label: 'Mage', features: [{ id: 'arcane', label: 'Arcane', at: 1, pool }] }] }]);

  it('both check clean; either may be left out', () => {
    expect(problems(ARCANE)).toEqual([]);
    expect(problems({ ...SLOTS, hit: '1d20 + @int' })).toEqual([]);
    expect(problems({ ...SLOTS, dc: '8 + @int' })).toEqual([]);
  });

  it('SPELL HIT is dice reading the system\'s names; blank or not words is a problem; too long is', () => {
    expect(problems({ ...SLOTS, hit: '1d20 + @wits' })).toEqual([`${W}, hit: @wits: no stat or formula is called that`]);
    expect(problems({ ...SLOTS, hit: '  ' })).toEqual([`${W}, hit: Dice to hit, like 1d20 + @int_mod + @prof, or nothing`]);
    expect(problems({ ...SLOTS, hit: 20 })).toEqual([`${W}, hit: Dice to hit, like 1d20 + @int_mod + @prof, or nothing`]);
    expect(problems({ ...SLOTS, hit: '1d20 + ' + '1 + '.repeat(60) + '1' })).toEqual([`${W}, hit: At most 200 characters`]);
    expect(problems({ ...SLOTS, hit: '1d20 +' })).toHaveLength(1);
  });

  it('SAVE DC a formula, checked as any is', () => {
    expect(problems({ ...SLOTS, dc: '8 +' })).toHaveLength(1);
    expect(problems({ ...SLOTS, dc: '' })).toEqual([`${W}, dc: Must be formula text`]);
    expect(problems({ ...SLOTS, dc: '8 + ' + '1 + '.repeat(60) + '1' })).toEqual([`${W}, dc: At most 200 characters`]);
  });

  it('worked out on the character: SPELL HIT as typed, SAVE DC a whole number; neither said where the pool has none', () => {
    const sheet = { int: 3, [PICKS_KEY]: { classes: [{ option: 'mage', level: 2 }] } };
    expect(poolsOf(mage(ARCANE), sheet)[0]).toMatchObject({ hit: '1d20 + @int + 2', dc: 13 });
    // Said trimmed; only spaces, none (the check calls that a problem).
    expect(poolsOf(mage({ ...SLOTS, hit: '  1d20 + @int  ' }), sheet)[0].hit).toBe('1d20 + @int');
    expect(poolsOf(mage({ ...SLOTS, hit: '   ' }), sheet)[0]).not.toHaveProperty('hit');
    const plain = poolsOf(mage(SLOTS), sheet)[0];
    expect(plain).not.toHaveProperty('hit');
    expect(plain).not.toHaveProperty('dc');
    // A DC that comes to a fraction is the whole number under it; one it can't work out (no number at all) is null.
    expect(poolsOf(mage({ ...SLOTS, dc: '8 + @int / 2' }), sheet)[0].dc).toBe(9);
    expect(poolsOf(mage({ ...SLOTS, dc: 'log(0)' }), sheet)[0].dc).toBeNull();
  });

  it('carried in the system file unchanged', () => {
    const def = mage(ARCANE);
    const read = citysys.readFile(JSON.stringify({ citysys: 1, manifest: { name: 'Emberfall', origin: 'o' }, definition: def }));
    expect(read.problems).toEqual([]);
    expect(read.file.definition.choices[0].options[0].features[0].pool).toEqual(ARCANE);
  });
});

describe('the system file', () => {
  it('carries every pool out and back unchanged', () => {
    const def = EMBER();
    const text = JSON.stringify({ citysys: 1, manifest: { name: 'Emberfall', origin: 'o' }, definition: def });
    const read = citysys.readFile(text);
    expect(read.problems).toEqual([]);
    expect(read.file.definition.choices[0].options.map((o) => o.features[0].pool)).toEqual([SLOTS, PACT, MANA, undefined]);
  });
});
