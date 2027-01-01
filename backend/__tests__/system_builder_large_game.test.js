import { describe, it, expect, vi, afterEach } from 'vitest';
import { createRequire } from 'module';

// A large game (2026-12-28): 450 items and 250 options took 7 seconds to save one sheet, each item reading the whole game and the
// character's gear again. Counted, not timed, so a slow machine says the same.
const require_ = createRequire(import.meta.url);
const { typesOf, typeNamed } = require_('../systemBuilder/itemTypes');
const { workedOf, valueOn } = require_('../systemBuilder/choices');
const { workingItems } = require_('../systemBuilder/items');
const { trySheet } = require_('../systemBuilder/trySheet');
const { applyDerived, applyDerivedAll, setCustomMeta } = require_('../sheets/templates');

const game = (extra) => ({
  format: 1, name: 'Bigwick', stats: [{ id: 'core', label: 'CORE', stats: [{ id: 'might', label: 'Might' }] }],
  derived: [{ id: 'might_mod', label: 'Might mod', formula: 'floor((@might - 10) / 2)' }],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage', features: [{ id: 'craft', label: 'Craft', text: '', pool: { name: 'SLOTS', shape: 'level', levels: { 1: '2' }, refill: { rests: ['long_rest'] }, prepares: true } }] }] },
    { id: 'feats', one: 'Feat', many: 'Feats', options: Array.from({ length: 2 + Math.min(extra, 90) }, (_, i) => ({ id: `feat_${i}`, label: `Feat ${i}`, requires: `@might >= ${i % 2 ? 30 : 5}` })) }],
  items: { slots: [{ id: 'prepared', label: 'PREPARED', count: '@mage_level + 1' }],
    types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', prepared: 'prepared', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'classes', label: 'CLASSES', kind: 'classes' }] }, { id: 'gear', label: 'GEAR', one: 'Gear', columns: [] }],
    list: [{ id: 'spark', label: 'Spark', type: 'spells', values: { level: 1, classes: ['mage'] } }, { id: 'ring', label: 'Ring', type: 'gear', needs: 'worn' },
      ...Array.from({ length: extra }, (_, i) => ({ id: `more_${i}`, label: `More ${i}`, type: i % 2 ? 'spells' : 'gear', values: i % 2 ? { level: 1, classes: ['mage'] } : {} }))] },
});
const SHEET = { might: '14', _choices: { classes: [{ option: 'mage', level: 1 }] }, _worn: { spark: { attuned: true }, ring: { worn: true } },
  inventory: JSON.stringify([{ name: 'Spark', type: 'spells', carry: 'stowed' }, { name: 'Ring', type: 'gear', carry: 'readied' }]) };

afterEach(() => vi.restoreAllMocks());

describe('a write of several fields', () => {
  it('works the whole sheet out once, after every field, and not at all for none', () => {
    const recompute = vi.fn((d) => { d.total = d.a + d.b; return ['total']; });
    setCustomMeta((id) => (id === 'sys_many' ? { derived: { a: { target: 'half', divisor: 2 }, b: { target: 'third', divisor: 3 } }, recompute } : null));
    try {
      const d = { a: 9, b: 7 };
      expect(applyDerivedAll('sys_many', d, ['c', 'a', 'b'])).toEqual(['half', 'third', 'total']);
      expect(d).toEqual({ a: 9, b: 7, half: 4, third: 2, total: 16 });
      expect(recompute).toHaveBeenCalledTimes(1);
      expect(applyDerivedAll('sys_many', d, [])).toEqual([]);
      expect(recompute).toHaveBeenCalledTimes(1);
      // One field, or none named, as before.
      expect(applyDerived('sys_many', d)).toEqual(['total']);
      expect(applyDerived('sys_many', d, 'b')).toEqual(['third', 'total']);
    } finally { setCustomMeta(() => null); }
  });

  it('leaves a built-in game\'s sheet as one field at a time did', () => {
    const fields = { level: 5, str: 16, dex: 8, con: 14, int: 10, wis: 12, cha: 7 };
    const [one, all] = [{ ...fields }, { ...fields }];
    Object.keys(fields).forEach((f) => applyDerived('cities_without_number', one, f));
    applyDerivedAll('cities_without_number', all, Object.keys(fields));
    expect(all).toEqual(one);
    expect(all.str_mod).toBe(1);
  });
});

describe('a large game', () => {
  it('reads a character\'s gear no more often for having more items and options', () => {
    const reads = (extra) => { const d = game(extra); const spy = vi.spyOn(JSON, 'parse'); workedOf(d, { ...SHEET }); const n = spy.mock.calls.filter(([t]) => t === SHEET.inventory).length; spy.mockRestore(); return n; };
    const few = reads(0);
    expect(few).toBeGreaterThan(0);
    expect(reads(400)).toBe(few);
  });

  it('says the same of a character as a small one does', () => {
    const [small, large] = [0, 400].map((n) => trySheet(game(n), { sheet: { ...SHEET }, action: { act: 'typed' } }, { rng: () => 0.5 }));
    expect(large.ok).toBe(true);
    const { unmet: more, ...rest } = large.sheet._worked;
    const { unmet, ...same } = small.sheet._worked;
    expect(rest).toEqual(same);
    expect(rest.items).toEqual([{ id: 'spark', needs: 'prepared', spell: true, attuned: true, working: true }, { id: 'ring', needs: 'worn', worn: true, working: true }]);
    expect(unmet).toEqual(['feat_1']);
    expect(more).toHaveLength(46);
  });

  it('has a spell work only where the character carries it, whatever else the sheet keeps of it', () => {
    const d = game(4);
    const worn = { ...SHEET._worn, more_1: { attuned: true } };
    const working = (inventory) => workedOf(d, { ...SHEET, _worn: worn, inventory: JSON.stringify(inventory) }).items.filter((i) => i.working).map((i) => i.id);
    expect(workingItems(d, { ...SHEET, _worn: worn }).map((i) => i.id)).toEqual(['spark', 'ring']);
    expect(working([...JSON.parse(SHEET.inventory), { name: 'More 1', type: 'spells', carry: 'stowed' }])).toEqual(['spark', 'ring', 'more_1']);
  });

  it('gives a spell its class\'s DC, and none where its own line says one', () => {
    const d = game(0);
    d.items.types[0].columns.push({ id: 'save', label: 'SAVE', kind: 'text' });
    d.items.list[0] = { ...d.items.list[0], values: { ...d.items.list[0].values, save: 'MIGHT' }, spell_dc: { from: 'class', mod: 1 } };
    d.choices[0].options[0].features[0].pool.dc = '8 + @might_mod';
    const dc = (values) => workedOf(d, { ...SHEET, might_mod: 2, inventory: JSON.stringify([{ name: 'Spark', type: 'spells', carry: 'stowed', ...(values ? { values } : {}) }]) }).items[0].dc;
    expect(dc()).toBe(11);
    expect(dc({ save: 'MIGHT · DC 15' })).toBe(undefined);
  });

  it('works its types out once, and again when its types, items or lists are others', () => {
    const d = game(3);
    const made = typesOf(d);
    expect(typesOf(d)).toBe(made);
    d.items = { ...d.items, types: [...d.items.types, { id: 'arms', label: 'ARMS', columns: [] }] };
    expect(typesOf(d).map((t) => t.id)).toEqual(['spells', 'gear', 'arms']);
    expect(typeNamed(d, 'arms').label).toBe('ARMS');
    d.choices = [{ id: 'classes', levelled: true, options: [{ id: 'bard', label: 'Bard' }] }];
    expect(typesOf(d)[0].columns[1].classes).toEqual([{ id: 'bard', label: 'Bard' }]);
    d.items = { ...d.items, types: [{ id: 'kits', label: 'KITS', columns: [{ id: 'needs', label: 'NEEDS', kind: 'items' }] }], list: [{ id: 'nail', label: 'Nail' }] };
    d.items.list = [{ id: 'rope', label: 'Rope' }];
    expect(typesOf(d)[0].columns[0].items).toEqual([{ id: 'rope', label: 'Rope' }]);
    d.items.list = [{ id: 'hook', label: 'Hook' }];
    expect(typesOf(d)[0].columns[0].items).toEqual([{ id: 'hook', label: 'Hook' }]);
    expect(typesOf(null).map((t) => t.id)).toEqual(['gear']);
  });

  it('reads a formula on the sheet as it is now, not as it was', () => {
    const d = game(0); const sheet = { ...SHEET };
    expect(valueOn(d, sheet, '@might + 1')).toBe(15);
    sheet.might = '20';
    expect(valueOn(d, sheet, '@might + 1')).toBe(21);
    expect(valueOn(d, sheet, undefined)).toBe(null);
  });
});
