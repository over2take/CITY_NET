import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import type { Definition } from '../systemsApi';
import { itemList, type Item } from '../items';
import { withItemType, withItemValue, withoutType, withType } from '../itemTypes';
import { dcOf, dcWords, hitOf, hitWords, isHitColumn, isSaveColumn, modFrom, withDc, withHit, withSave } from '../spellCasting';

/**
 * Where a spell's hit and DC come from, set on ITEMS (9d6e2b; approved mockup docs/mockups/class-spell-hit.html, all A): what
 * is written is what the server's own check takes; unsaid as before; and the words under the switches.
 */

const { checkDefinition } = createRequire(import.meta.url)('../../../../backend/systemBuilder/definition.js');

const casters = (over: Record<string, object> = {}) => [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: ['mage', 'bard', 'soldier'].map((id) => ({
  id, label: id[0].toUpperCase() + id.slice(1),
  features: id === 'soldier' ? [] : [{ id: `${id}_magic`, label: 'Magic', pool: { name: 'SLOTS', shape: 'level', levels: { 1: '2' }, hit: `1d20 + @${id}_level`, dc: `8 + @${id}_level`, ...over[id] } }],
})) }];
const game = (dart: object = {}, over: Record<string, object> = {}) => ({ format: 1, name: 'Emberfall', choices: casters(over), items: {
  types: [
    { id: 'gear', label: 'GEAR', one: 'Gear', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }] },
    { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [
      { id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'classes', label: 'CLASSES', kind: 'classes' }, { id: 'save', label: 'SAVE', kind: 'text' }] },
  ],
  list: [{ id: 'dart', label: 'Frost Dart', type: 'spells', ...dart }],
} }) as unknown as Definition;
const dart = (def: Definition): Item => itemList(def)[0];
const clean = (def: Definition) => expect(checkDefinition(def).problems).toEqual([]);

describe('what it says', () => {
  it('the HIT and SAVE columns by id or name, of their own kinds', () => {
    expect(isHitColumn({ id: 'hit', label: 'TO HIT', kind: 'dice' })).toBe(true);
    expect(isHitColumn({ id: 'x', label: ' Hit ', kind: 'dice' })).toBe(true);
    expect(isHitColumn({ id: 'hit', label: 'HIT', kind: 'text' })).toBe(false);
    expect(isSaveColumn({ id: 'save', label: 'RESIST', kind: 'text' })).toBe(true);
    expect(isSaveColumn({ id: 'save', label: 'SAVE', kind: 'dice' })).toBe(false);
  });

  it('unsaid: OWN HIT where one is typed, else none; no DC', () => {
    expect(hitOf(game(), dart(game()))).toEqual({ from: 'none' });
    const typed = game({ values: { hit: '1d20 + 8' } });
    expect(hitOf(typed, dart(typed))).toEqual({ from: 'own' });
    expect(dcOf(dart(game({ values: { save: 'MIGHT' } })))).toBeNull();
    const said = game({ values: { hit: '1d20 + 8' }, spell_hit: { from: 'class', mod: 2 }, spell_dc: { from: 'class' } });
    expect(hitOf(said, dart(said))).toEqual({ from: 'class', mod: 2 });
    expect(dcOf(dart(said))).toEqual({ from: 'class' });
    expect(hitOf(game({ spell_hit: { from: 'moon' } }), dart(game({ spell_hit: { from: 'moon' } })))).toEqual({ from: 'none' });
  });

  it('a MODIFIER: whole, within 100 either way, 0 and blank none', () => {
    expect(['8', '+8', '-2', '2.9', '500', '-500', '0', '', '-', 'x'].map(modFrom)).toEqual([8, 8, -2, 2, 100, -100, undefined, undefined, undefined, undefined]);
  });
});

describe('written as the server takes it', () => {
  it('each way, the HIT typed kept whichever it is', () => {
    const typed = game({ values: { hit: '1d20 + 8', save: 'MIGHT' } });
    for (const [hit, stored] of [[{ from: 'class', mod: 8 }, { from: 'class', mod: 8 }], [{ from: 'class', mod: 0 }, { from: 'class' }], [{ from: 'own', mod: 8 }, { from: 'own' }], [{ from: 'none', mod: 8 }, { from: 'none' }]] as const) {
      const next = withHit(typed, 'dart', hit);
      expect(dart(next)).toMatchObject({ values: { hit: '1d20 + 8' } });
      expect(dart(next).spell_hit).toEqual(stored);
      clean(next);
    }
    for (const [dc, stored] of [[{ from: 'class', mod: -1, formula: '9' }, { from: 'class', mod: -1 }], [{ from: 'own', mod: 1, formula: '8 + @mage_level' }, { from: 'own', formula: '8 + @mage_level' }]] as const) {
      const next = withDc(typed, 'dart', dc);
      expect(dart(next).spell_dc).toEqual(stored);
      clean(next);
    }
    expect(dart(withDc(withDc(typed, 'dart', { from: 'class' }), 'dart', null))).not.toHaveProperty('spell_dc');
    expect(dart(withDc(typed, 'dart', { from: 'own' })).spell_dc).toEqual({ from: 'own', formula: '' });
  });

  it('a SAVE\'s first word brings the class\'s DC, where a class gives one; words there before, or said already, are left', () => {
    const none = game();
    expect(dart(withSave(none, dart(none), 'save', 'M'))).toMatchObject({ values: { save: 'M' }, spell_dc: { from: 'class' } });
    clean(withSave(none, dart(none), 'save', 'MIGHT'));
    const worded = game({ values: { save: 'MIGHT' } });
    expect(dart(withSave(worded, dart(worded), 'save', 'WITS'))).not.toHaveProperty('spell_dc');
    const own = game({ spell_dc: { from: 'own', formula: '15' } });
    expect(dart(withSave(own, dart(own), 'save', 'WITS')).spell_dc).toEqual({ from: 'own', formula: '15' });
    const noDcs = game({}, { mage: { dc: undefined }, bard: { dc: undefined } });
    expect(dart(withSave(noDcs, dart(noDcs), 'save', 'WITS'))).not.toHaveProperty('spell_dc');
    expect(dart(withSave(none, dart(none), 'save', ' '))).not.toHaveProperty('spell_dc');
  });

  it('no longer a spell, by its type or its type\'s casting, it says neither; another edit leaves them', () => {
    const said = game({ spell_hit: { from: 'class' }, spell_dc: { from: 'class' } });
    const gone = (def: Definition) => { expect(dart(def)).not.toHaveProperty('spell_hit'); expect(dart(def)).not.toHaveProperty('spell_dc'); clean(def); };
    gone(withItemType(said, 'dart', 'gear'));
    gone(withoutType(said, 'spells'));
    gone(withType(said, 'spells', { cast: null }));
    expect(dart(withItemValue(said, 'dart', 'save', 'MIGHT'))).toMatchObject({ spell_hit: { from: 'class' }, spell_dc: { from: 'class' } });
    expect(dart(withType(said, 'spells', { label: 'MAGIC' }))).toMatchObject({ spell_hit: { from: 'class' } });
  });
});

describe('in words', () => {
  const hit = (d: object, over = {}) => { const def = game(d, over); return hitWords(def, dart(def)); };
  const dc = (d: object, over = {}) => { const def = game(d, over); return dcWords(def, dart(def)); };
  const MAGE = { values: { classes: ['mage'] }, spell_hit: { from: 'class', mod: 8 }, spell_dc: { from: 'class', mod: -1 } };

  it('the class\'s, by each class on its list, with the modifier', () => {
    expect(hit(MAGE)).toEqual({ said: 'Its caster\'s class\'s SPELL HIT + 8: MAGE 1d20 + @mage_level + 8.', missing: null });
    expect(dc(MAGE)).toEqual({ said: 'Its caster\'s class\'s SAVE DC − 1: MAGE 8 + @mage_level − 1.', missing: null });
    // On no list, any class that casts.
    expect(hit({ spell_hit: { from: 'class' } }).said).toBe('Its caster\'s class\'s SPELL HIT: MAGE 1d20 + @mage_level, BARD 1d20 + @bard_level. With two of them, the higher.');
  });

  it('what is missing: a class on its list without one, or none in the game', () => {
    expect(hit({ ...MAGE, values: { classes: ['mage', 'bard', 'soldier'] } }, { bard: { hit: undefined } }).missing).toBe('BARD has no SPELL HIT yet: write it on its CASTING POOL, on CHOICES.');
    // Only on that one's list, though another class has one.
    expect(hit({ ...MAGE, values: { classes: ['bard'] } }, { bard: { hit: undefined } }).missing).toBe('BARD has no SPELL HIT yet: write it on its CASTING POOL, on CHOICES.');
    expect(hit({ spell_hit: { from: 'class' } }, { bard: { hit: undefined } }).missing).toBeNull();
    expect(hit(MAGE, { mage: { hit: ' ' }, bard: { hit: undefined } })).toEqual({ said: 'Its caster\'s class\'s SPELL HIT + 8.', missing: 'No class has a SPELL HIT yet: write one on its CASTING POOL, on CHOICES.' });
    expect(dc(MAGE, { mage: { dc: undefined }, bard: { dc: undefined } }).missing).toBe('No class has a SAVE DC yet: write one on its CASTING POOL, on CHOICES.');
  });

  it('its own, and none', () => {
    expect(hit({ values: { hit: '1d20' } })).toEqual({ said: 'Its own, whoever casts it.', missing: null });
    expect(hit({ spell_hit: { from: 'own' } }).missing).toBe('Write its HIT, or switch OWN HIT off.');
    expect(hit({}).said).toBe('No HIT: CAST rolls its damage only, as a save spell does.');
    expect(dc({ spell_dc: { from: 'own', formula: '15' } })).toEqual({ said: 'Its own, whoever casts it.', missing: null });
    expect(dc({ spell_dc: { from: 'own', formula: '' } }).missing).toBe('Write its DC, or switch OWN DC off.');
    expect(dc({}).said).toBe('No DC: its SAVE is said as it is written.');
  });
});
