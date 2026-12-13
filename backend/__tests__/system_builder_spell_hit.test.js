import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

/**
 * A spell's hit and DC from its caster's class (9d6e1b1; approved mockup docs/mockups/class-spell-hit.html, 2026-12-12, all A):
 * each spell's ROLLS TO HIT (the class's, a MODIFIER added; its own HIT; or none) and its save's DC (the class's, a DC
 * MODIFIER added; or its own formula). Said nothing, a spell is as it was (answer 1A). Checked, read from ITEMS files, carried
 * in the system file. Rolling with them is 9d6e1b2's.
 */

const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { hitFromOf, ownHitOf, isHit, isSpell } = require_('../systemBuilder/spellHit');
const { readItemsFile } = require_('../systemBuilder/itemsImport');
const citysys = require_('../systemBuilder/citysys');

const SPELLS = { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [
  { id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'save', label: 'SAVE', kind: 'text' },
] };
const GEAR = { id: 'gear', label: 'GEAR', one: 'Gear', columns: [{ id: 'weight', label: 'WEIGHT', kind: 'number' }] };
const GAME = (list) => ({ format: 1, name: 'Hitfall', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
  items: { types: [GEAR, SPELLS], list } });
const DART = { id: 'dart', label: 'Frost Dart', type: 'spells', values: { hit: '1d20 + @wits + 8', level: 1 } };
const FAN = { id: 'fan', label: 'Ember Fan', type: 'spells', values: { level: 1, save: 'MIGHT' } };
const problems = (item) => checkDefinition(GAME([item])).problems.map((p) => `${p.where}: ${p.message}`);

describe('where a spell\'s hit comes from', () => {
  it('said nothing, as before: its own where its HIT has a formula, else none', () => {
    expect(hitFromOf(GAME([]), DART)).toBe('own');
    expect(hitFromOf(GAME([]), FAN)).toBe('none');
    expect(ownHitOf(GAME([]), DART)).toBe('1d20 + @wits + 8');
    expect(ownHitOf(GAME([]), FAN)).toBeNull();
    // A HIT of only spaces is none.
    expect(hitFromOf(GAME([]), { ...FAN, values: { ...FAN.values, hit: '  ' } })).toBe('none');
  });

  it('as it says: the class\'s, its own, or none', () => {
    expect(hitFromOf(GAME([]), { ...FAN, spell_hit: { from: 'class', mod: 2 } })).toBe('class');
    expect(hitFromOf(GAME([]), { ...DART, spell_hit: { from: 'class' } })).toBe('class');
    expect(hitFromOf(GAME([]), { ...DART, spell_hit: { from: 'none' } })).toBe('none');
    // One it can't read is as if unsaid.
    expect(hitFromOf(GAME([]), { ...DART, spell_hit: { from: 'maybe' } })).toBe('own');
  });

  it('a spell is an item of a type cast from the pools; HIT a DICE column called HIT, by id or name', () => {
    expect(isSpell(GAME([]), DART)).toBe(true);
    expect(isSpell(GAME([]), { id: 'rope', label: 'Rope', type: 'gear' })).toBe(false);
    expect(isHit({ id: 'hit', label: 'X', kind: 'dice' })).toBe(true);
    expect(isHit({ id: 'roll', label: 'Hit', kind: 'dice' })).toBe(true);
    expect(isHit({ id: 'hit', label: 'HIT', kind: 'text' })).toBe(false);
  });
});

describe('checked', () => {
  it('each way, clean', () => {
    for (const item of [
      { ...FAN, spell_hit: { from: 'class', mod: 8 }, spell_dc: { from: 'class', mod: -1 } },
      { ...DART, spell_hit: { from: 'own' }, spell_dc: { from: 'own', formula: '8 + @wits' } },
      { ...FAN, spell_hit: { from: 'none' } },
    ]) expect(problems(item)).toEqual([]);
  });

  it('where from: one of its words; a modifier only on the class\'s, whole, within 100', () => {
    expect(problems({ ...FAN, spell_hit: { from: 'mine' } })).toEqual(['item fan, spell_hit, from: class (its caster\'s), own (its HIT) or none']);
    expect(problems({ ...FAN, spell_hit: { from: 'own', mod: 2 } })).toEqual(['item fan, spell_hit, mod: Only added to the class\'s SPELL HIT']);
    expect(problems({ ...FAN, spell_hit: { from: 'class', mod: 1.5 } })).toEqual(['item fan, spell_hit, mod: A whole number from -100 to 100']);
    expect(problems({ ...FAN, spell_hit: { from: 'class', mod: 101 } })).toEqual(['item fan, spell_hit, mod: A whole number from -100 to 100']);
    expect(problems({ ...FAN, spell_hit: { from: 'class', mod: -100 } })).toEqual([]);
    expect(problems({ ...FAN, spell_hit: 'class' })).toEqual(['item fan, spell_hit: Where its hit comes from: class, own or none']);
    expect(problems({ ...FAN, spell_hit: { from: 'class', reach: 2 } })).toEqual(['item fan, spell_hit, reach: Not part of a spell\'s hit']);
  });

  it('the DC: class or own; its modifier only on the class\'s; an OWN DC needs a formula, and only it has one', () => {
    expect(problems({ ...FAN, spell_dc: { from: 'mine' } })).toEqual(['item fan, spell_dc, from: class (its caster\'s) or own (a formula)']);
    expect(problems({ ...FAN, spell_dc: { from: 'own', mod: 1, formula: '8' } })).toEqual(['item fan, spell_dc, mod: Only added to the class\'s SAVE DC']);
    expect(problems({ ...FAN, spell_dc: { from: 'class', mod: 200 } })).toEqual(['item fan, spell_dc, mod: A whole number from -100 to 100']);
    expect(problems({ ...FAN, spell_dc: { from: 'own' } })).toEqual(['item fan, spell_dc, formula: Must be formula text']);
    expect(problems({ ...FAN, spell_dc: { from: 'own', formula: '8 +' } })).toHaveLength(1);
    expect(problems({ ...FAN, spell_dc: { from: 'own', formula: '8 + ' + '1 + '.repeat(60) + '1' } })).toEqual(['item fan, spell_dc, formula: At most 200 characters']);
    expect(problems({ ...FAN, spell_dc: { from: 'class', formula: '8' } })).toEqual(['item fan, spell_dc, formula: Only an OWN DC has a formula']);
    expect(problems({ ...FAN, spell_dc: 'class' })).toEqual(['item fan, spell_dc: Where its save\'s DC comes from: class or own']);
  });

  it('only on a spell', () => {
    const rope = { id: 'rope', label: 'Rope', type: 'gear', spell_hit: { from: 'class' }, spell_dc: { from: 'class' } };
    expect(problems(rope)).toEqual(['item rope, spell_hit: Only a spell, of a type cast from the casting pools', 'item rope, spell_dc: Only a spell, of a type cast from the casting pools']);
  });
});

describe('an ITEMS file', () => {
  const def = GAME([DART, FAN]);
  const read = (...lines) => readItemsFile(def, ['[spells]', 'name, rolls to hit, hit modifier, dc, dc modifier, own dc', ...lines].join('\n'));
  const item = (r, id) => r.items.list.find((i) => i.id === id);

  it('each way read; a blank cell leaves its part', () => {
    const r = read('Ember Fan, class, +8, class, -1, ', 'Frost Dart, , , own, , 8 + @wits');
    expect(r.skipped).toEqual([]);
    expect(item(r, 'fan')).toMatchObject({ spell_hit: { from: 'class', mod: 8 }, spell_dc: { from: 'class', mod: -1 } });
    // Frost Dart's hit unsaid still, its own; its DC its own formula.
    expect(item(r, 'dart')).not.toHaveProperty('spell_hit');
    expect(item(r, 'dart').spell_dc).toEqual({ from: 'own', formula: '8 + @wits' });
    expect(r.changed.items.find((c) => c.item === 'Ember Fan').parts).toEqual([{ part: 'rolls to hit', from: '', to: 'class +8' }, { part: 'dc', from: '', to: 'class -1' }]);
  });

  it('no is none; a modifier alone is the class\'s; - clears; the same again changes nothing', () => {
    const had = GAME([{ ...DART, spell_hit: { from: 'class', mod: 2 }, spell_dc: { from: 'class' } }, FAN]);
    const r = readItemsFile(had, '[spells]\nname, rolls to hit, hit modifier, dc\nFrost Dart, , -, -\nEmber Fan, NO, , \n');
    expect(r.skipped).toEqual([]);
    expect(item(r, 'dart').spell_hit).toEqual({ from: 'class' });
    expect(item(r, 'dart')).not.toHaveProperty('spell_dc');
    expect(item(r, 'fan').spell_hit).toEqual({ from: 'none' });
    const mod = readItemsFile(GAME([DART, FAN]), '[spells]\nname, hit modifier\nEmber Fan, 3\n');
    expect(item(mod, 'fan').spell_hit).toEqual({ from: 'class', mod: 3 });
    const same = readItemsFile(had, '[spells]\nname, rolls to hit, hit modifier, dc\nFrost Dart, class, +2, class\n');
    expect(same.changed.items).toEqual([]);
  });

  it('- on ROLLS TO HIT clears it; class to own drops the modifier; a new spell\'s row gives it them', () => {
    const had = GAME([{ ...DART, spell_hit: { from: 'class', mod: 2 } }, { ...FAN, spell_hit: { from: 'class', mod: 4 } }]);
    const r = readItemsFile(had, '[spells]\nname, rolls to hit, dc\nFrost Dart, -, \nEmber Fan, own, \nArc Bolt, class, class\n');
    expect(r.skipped).toEqual([]);
    expect(item(r, 'dart')).not.toHaveProperty('spell_hit');
    expect(item(r, 'fan').spell_hit).toEqual({ from: 'own' });
    expect(r.items.list.find((i) => i.label === 'Arc Bolt')).toMatchObject({ type: 'spells', spell_hit: { from: 'class' }, spell_dc: { from: 'class' } });
  });

  it('words it doesn\'t know, a modifier that isn\'t whole, an own DC that isn\'t a formula: the line skipped, saying why', () => {
    const r = read('Ember Fan, maybe, , , , ', 'Frost Dart, class, 2.5, , , ', 'Ember Fan, , , always, , ', 'Frost Dart, , , , x, ', 'Ember Fan, , , own, , 8 + @nothing');
    expect(r.skipped.map((s) => s.message)).toEqual([
      'Ember Fan: rolls to hit is class, own or no, not maybe',
      'Frost Dart: hit modifier is a whole number, like +2, not 2.5',
      'Ember Fan: dc is class or own, not always',
      'Frost Dart: dc modifier is a whole number, like +1, not x',
      'Ember Fan: @nothing isn\'t one of this system\'s names',
    ]);
  });

  it('a modifier out of reach skips the line, as the builder would refuse it', () => {
    const r = read('Ember Fan, class, +500, , , ');
    expect(r.skipped.map((s) => s.message)).toEqual(['Ember Fan: A whole number from -100 to 100']);
  });
});

describe('the system file', () => {
  it('carries both out and back unchanged', () => {
    const def = GAME([{ ...DART, spell_hit: { from: 'own' }, spell_dc: { from: 'own', formula: '8 + @wits' } }, { ...FAN, spell_hit: { from: 'class', mod: 2 }, spell_dc: { from: 'class' } }]);
    const read = citysys.readFile(JSON.stringify({ citysys: 1, manifest: { name: 'Hitfall', origin: 'o' }, definition: def }));
    expect(read.problems).toEqual([]);
    expect(read.file.definition.items).toEqual(def.items);
  });
});
