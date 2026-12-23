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
const { rollGear } = require_('../systemBuilder/gearRolls');
const { PICKS_KEY, workedOf, itemsRenderedOf } = require_('../systemBuilder/choices');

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

describe('rolled with the caster\'s class (9d6e1b2; answers: one class\'s list uses it, both lists the higher, none NO CASTING CLASS)', () => {
  const pool = (stat) => ({ name: `${stat.toUpperCase()} SLOTS`, shape: 'level', levels: { 1: '2' }, hit: `1d20 + @${stat} + 2`, dc: `8 + @${stat} + 2` });
  const COLUMNS = [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'classes', label: 'CLASSES', kind: 'classes' },
    { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'save', label: 'SAVE', kind: 'text' }];
  const SPELLBOOK = (list) => ({ format: 1, name: 'Classfall',
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }, { id: 'cha', label: 'Charm' }] }],
    choices: [
      { id: 'classes', one: 'Class', many: 'Classes', levelled: true, again: true, options: [
        { id: 'mage', label: 'Mage', features: [{ id: 'arcana', label: 'Arcana', at: 1, pool: pool('wits') }] },
        { id: 'bard', label: 'Bard', features: [{ id: 'song', label: 'Song', at: 1, pool: pool('cha') }] },
        { id: 'fighter', label: 'Fighter', features: [] },
      ] },
      { id: 'domains', one: 'Domain', many: 'Domains', spell_lists: true, options: [{ id: 'storm', label: 'Storm', features: [] }] },
    ],
    items: { types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: COLUMNS }], list } });
  const DART2 = { id: 'dart', label: 'Frost Dart', type: 'spells', values: { level: 1, classes: ['mage', 'bard'], damage: '2d8' }, spell_hit: { from: 'class', mod: 8 } };
  const FAN2 = { id: 'fan', label: 'Ember Fan', type: 'spells', values: { level: 1, classes: ['mage'], damage: '3d6', save: 'MIGHT' }, spell_dc: { from: 'class', mod: 1 } };
  const GALE = { id: 'gale', label: 'Gale', type: 'spells', values: { level: 1, classes: ['storm'], hit: '1d20', damage: '1d6' }, spell_hit: { from: 'class' } };
  const BOLT = { id: 'bolt', label: 'Arc Bolt', type: 'spells', values: { level: 1, classes: ['mage'], hit: '1d20 + 5', damage: '1d10' } };
  const DEF = SPELLBOOK([DART2, FAN2, GALE, BOLT]);
  const line = (name) => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type: 'spells' });
  const caster = (...classes) => ({ name: 'Vesna', wits: 3, cha: 5, inventory: JSON.stringify(['Frost Dart', 'Ember Fan', 'Gale', 'Arc Bolt'].map(line)),
    [PICKS_KEY]: { classes: classes.map((option) => ({ option, level: 1 })) } });
  // A d20 always 1: what is added shows in the total.
  const roll = (data, index, column, def = DEF) => rollGear(def, data, index, column, { rng: () => 0, who: 'Vesna' });

  it('a spell on one of the caster\'s lists: that class\'s SPELL HIT, its MODIFIER added, the class named', () => {
    const r = roll(caster('mage'), 0, 'hit');
    expect(r).toMatchObject({ ok: true, label: 'HIT (MAGE)', text: '1d20 + @wits + 2 + 8', value: 1 + 3 + 2 + 8, kind: 'dice' });
    expect(r.history).toMatch(/^Vesna rolled Frost Dart HIT \(MAGE\) 1d20 \+ @wits \+ 2 \+ 8 \[/);
    // One d20 and what is added: a waiting attack takes it as a to-hit, as a weapon's.
    expect(r.dice.map((d) => [d.count, d.sides])).toEqual([[1, 20]]);
  });

  it('on both of a Mage-Bard\'s lists: the higher, the Bard\'s here (Charm 5 over Wits 3)', () => {
    expect(roll(caster('mage', 'bard'), 0, 'hit')).toMatchObject({ label: 'HIT (BARD)', value: 1 + 5 + 2 + 8 });
  });

  it('on none of theirs (a domain\'s list): the higher of any they cast with; none at all: 1d20 and the modifier, NO CASTING CLASS', () => {
    expect(roll(caster('mage'), 2, 'hit')).toMatchObject({ label: 'HIT (MAGE)', value: 1 + 3 + 2 });
    expect(roll(caster('mage', 'bard'), 2, 'hit')).toMatchObject({ label: 'HIT (BARD)' });
    expect(roll(caster('fighter'), 0, 'hit')).toMatchObject({ ok: true, label: 'HIT · NO CASTING CLASS', text: '1d20 + 8', value: 9 });
  });

  it('its own HIT, as before; one that rolls no attack refuses', () => {
    expect(roll(caster('mage', 'bard'), 3, 'hit')).toMatchObject({ label: 'HIT', text: '1d20 + 5', value: 6 });
    const none = SPELLBOOK([DART2, FAN2, GALE, { ...BOLT, spell_hit: { from: 'none' } }]);
    expect(roll(caster('mage'), 3, 'hit', none)).toEqual({ ok: false, error: 'Arc Bolt rolls no attack' });
    // Its DAMAGE still rolls.
    expect(roll(caster('mage'), 3, 'damage', none)).toMatchObject({ ok: true, kind: 'damage' });
  });

  it('a class whose pool has no SPELL HIT gives none: the next that has one', () => {
    const quiet = SPELLBOOK([DART2]);
    quiet.choices[0].options[0].features[0].pool = { name: 'WITS SLOTS', shape: 'level', levels: { 1: '2' } };
    // A Mage-only spell, its Mage saying no SPELL HIT: the Bard's, the one that does.
    const mageOnly = SPELLBOOK([{ ...DART2, values: { ...DART2.values, classes: ['mage'] } }]);
    mageOnly.choices[0].options[0].features[0].pool = { name: 'WITS SLOTS', shape: 'level', levels: { 1: '2' } };
    expect(roll(caster('mage', 'bard'), 0, 'hit', mageOnly)).toMatchObject({ label: 'HIT (BARD)' });
    expect(roll(caster('mage'), 0, 'hit', quiet)).toMatchObject({ label: 'HIT · NO CASTING CLASS' });
  });

  it('a negative modifier taken away', () => {
    const minus = SPELLBOOK([{ ...DART2, spell_hit: { from: 'class', mod: -2 } }]);
    expect(roll(caster('mage'), 0, 'hit', minus)).toMatchObject({ text: '1d20 + @wits + 2 - 2', value: 1 + 3 + 2 - 2 });
  });

  it('the SAVE\'s line says its DC: the class\'s and its modifier, a Mage-only spell the Mage\'s though the Bard\'s is higher', () => {
    expect(roll(caster('mage', 'bard'), 1, 'damage').history).toMatch(/\nSAVE: MIGHT · DC 14$/);
    const own = SPELLBOOK([DART2, { ...FAN2, spell_dc: { from: 'own', formula: '10 + @wits' } }]);
    expect(roll(caster('mage'), 1, 'damage', own).history).toMatch(/\nSAVE: MIGHT · DC 13$/);
    // One that comes to a fraction: the whole number under it.
    const half = SPELLBOOK([DART2, { ...FAN2, spell_dc: { from: 'own', formula: '10 + @wits / 2' } }]);
    expect(roll(caster('mage'), 1, 'damage', half).history).toMatch(/\nSAVE: MIGHT · DC 11$/);
    // Said nothing: its words alone, as before; a class DC with no class to give it, the same.
    const plain = SPELLBOOK([DART2, { ...FAN2, spell_dc: undefined }]);
    expect(roll(caster('mage'), 1, 'damage', plain).history).toMatch(/\nSAVE: MIGHT$/);
    expect(roll(caster('fighter'), 1, 'damage').history).toMatch(/\nSAVE: MIGHT$/);
    // The waiting hit keeps it, DC and all.
    expect(roll(caster('mage'), 1, 'damage').save).toBe('MIGHT · DC 14');
  });

  describe('told to the sheet (9d6e3a)', () => {
    const said = (data, def = DEF) => Object.fromEntries(workedOf(def, data).items.map((i) => [i.id, { hit: i.hit, dc: i.dc }]));

    it('each carried spell: its class\'s HIT as it will roll, whose, its modifier; its DC; its own, or none, nothing', () => {
      expect(said(caster('mage'))).toEqual({
        dart: { hit: { text: '1d20 + @wits + 2 + 8', of: 'MAGE', mod: 8, over: [] }, dc: undefined },
        fan: { hit: undefined, dc: 14 },
        gale: { hit: { text: '1d20 + @wits + 2', of: 'MAGE', mod: 0, over: [] }, dc: undefined },
        bolt: { hit: undefined, dc: undefined },
      });
    });

    it('the higher of two, saying whose it was over; a Mage-only spell the Mage\'s; with none, NO CASTING CLASS and no DC', () => {
      const both = said(caster('mage', 'bard'));
      expect(both.dart.hit).toEqual({ text: '1d20 + @cha + 2 + 8', of: 'BARD', mod: 8, over: ['MAGE'] });
      expect(both.fan.dc).toBe(14);
      const none = said(caster('fighter'));
      expect(none.dart.hit).toEqual({ text: '1d20 + 8', of: null, mod: 8, over: [] });
      expect(none.fan).toEqual({ hit: undefined, dc: undefined });
    });

    it('what it says is what rolls', () => {
      for (const data of [caster('mage'), caster('mage', 'bard'), caster('fighter')]) {
        expect(said(data).dart.hit.text).toBe(roll(data, 0, 'hit').text);
      }
    });

    it('each pool\'s SPELL HIT worked out for the CASTING band, and its DC (9d6e3b); one with no plain sum, or none, without', () => {
      const pools = (def = DEF, data = caster('mage', 'bard')) => workedOf(def, data).pools.map((p) => [p.name, p.hit_worked, p.dc]);
      expect(pools()).toEqual([['WITS SLOTS', { dice: [{ count: 1, sides: 20 }], add: 5 }, 13], ['CHA SLOTS', { dice: [{ count: 1, sides: 20 }], add: 7 }, 15]]);
      const odd = SPELLBOOK([]);
      odd.choices[0].options[0].features[0].pool = { ...pool('wits'), hit: '1d20 * 2' };
      delete odd.choices[0].options[1].features[0].pool.hit;
      expect(pools(odd).map((p) => p[1])).toEqual([undefined, undefined]);
    });

    it('a HIT kept while its OWN HIT is off isn\'t told as its value; its own is', () => {
      const values = (def, id) => itemsRenderedOf(def).list.find((i) => i.id === id).values;
      expect(values(DEF, 'gale')).not.toHaveProperty('hit');
      expect(values(DEF, 'gale')).toMatchObject({ damage: '1d6' });
      expect(values(DEF, 'bolt').hit).toBe('1d20 + 5');
      expect(values(SPELLBOOK([{ ...BOLT, spell_hit: { from: 'none' } }]), 'bolt')).not.toHaveProperty('hit');
    });

    it('a HIT typed on the line itself is the line\'s, over the class\'s and over none', () => {
      const typed = { ...caster('mage'), inventory: JSON.stringify([{ ...line('Frost Dart'), values: { hit: '1d20 + 1' } }]) };
      expect(roll(typed, 0, 'hit')).toMatchObject({ ok: true, label: 'HIT', text: '1d20 + 1' });
      expect(roll(typed, 0, 'hit', SPELLBOOK([{ ...DART2, spell_hit: { from: 'none' } }]))).toMatchObject({ ok: true, text: '1d20 + 1' });
      // Blank, or words that aren't dice, are nothing of its own.
      const blank = { ...typed, inventory: JSON.stringify([{ ...line('Frost Dart'), values: { hit: ' ' } }]) };
      expect(roll(blank, 0, 'hit')).toMatchObject({ label: 'HIT (MAGE)' });
    });
  });
});
