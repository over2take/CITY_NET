import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

/**
 * What a line's own card says beside its columns' boxes, the server's half (2026-12-17, the user: "we will need this for custom items and
 * weapons too"): its WORDS, who its HEALING heals, a MARK on or off and its ITEMS NEEDED. Its own where it says, over its item's: used by
 * a cast and a roll, UNIQUE by whom and when, kept through a trade, and the GM's alone with PLAYERS CHANGE GEAR off.
 */

const require_ = createRequire(import.meta.url);
const { withChanges, uniqueColumns, keepColumns } = require_('../systemBuilder/uniqueLines');
const { castAction } = require_('../systemBuilder/casting');
const { itemAction, heldItem, WORN_KEY } = require_('../systemBuilder/items');
const { lineColumns } = require_('../systemBuilder/itemTypes');
const { rollGear } = require_('../systemBuilder/gearRolls');
const { placeUploaded, readInventory } = require_('../shops/placement');

const GAME = {
  format: 1, name: 'Cardwork',
  items: {
    types: [
      { id: 'gear', label: 'GEAR', one: 'Gear', columns: [] },
      { id: 'potions', label: 'POTIONS', one: 'Potion', columns: [{ id: 'healing', label: 'HEALING', kind: 'heal' }, { id: 'holy', label: 'HOLY', kind: 'mark' }] },
      { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'ritual', label: 'RITUAL', kind: 'mark' }, { id: 'materials', label: 'MATERIALS', kind: 'items' }] },
    ],
    list: [
      { id: 'sulfur', label: 'Sulfur Pinch', type: 'gear' }, { id: 'chalk', label: 'Chalk', type: 'gear' },
      { id: 'draught', label: 'Draught', type: 'potions', values: { healing: '4', holy: true }, heals: 'each', description: 'Bitter.' },
      { id: 'fan', label: 'Ember Fan', type: 'spells', values: { level: 0, ritual: true, materials: [{ item: 'sulfur', count: 1, used: true }, { item: 'chalk', count: 2 }] } },
    ],
  },
};
const line = (name, type, more = {}) => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type, ...more });
const sheet = (...lines) => ({ inventory: lines });
const pinch = (count = 1) => [{ item: 'sulfur', count, used: true }];
const AT = '2026-12-17T10:00:00.000Z';
const LATER = '2026-12-18T10:00:00.000Z';

describe('its own over its item\'s', () => {
  it('a MARK off and ITEMS NEEDED emptied are none, not the item\'s', () => {
    const of = (values) => lineColumns(GAME, line('Ember Fan', 'spells', { values }), GAME.items.list, { known: () => true, refused: () => '' }).values;
    expect(of(undefined)).toMatchObject({ ritual: true, materials: expect.any(Array) });
    expect(of({ ritual: false, materials: [] })).toEqual({ level: 0 });
    const held = (values) => heldItem(GAME, sheet(line('Ember Fan', 'spells', { values })), GAME.items.list[3]).values;
    expect(held({ ritual: false })).toEqual({ level: 0, materials: GAME.items.list[3].values.materials });
    expect(held({ materials: [] })).toEqual({ level: 0, ritual: true });
    expect(held({ materials: pinch(3) })).toEqual({ level: 0, ritual: true, materials: pinch(3) });
    // The game's own is never changed by it.
    expect(GAME.items.list[3].values.ritual).toBe(true);
  });

  it('a HEALING heals who the line says: one written by hand, or the game\'s changed', () => {
    const heals = (l) => rollGear(GAME, sheet(l), 0, 'healing', { rng: () => 0, who: 'Mira' }).heals;
    expect([heals(line('Draught', 'potions')), heals(line('Draught', 'potions', { heals: 'split' })), heals(line('Draught', 'potions', { heals: 'all' }))]).toEqual(['each', 'split', 'each']);
    const brew = (more) => heals(line('My Brew', 'potions', { values: { healing: '6' }, ...more }));
    expect([brew(), brew({ heals: 'split' })]).toEqual(['one', 'split']);
  });

  it('a spell written by hand says its RITUAL, and USE takes its materials', () => {
    const data = { ...sheet(line('Moth Light', 'spells', { values: { level: 0, ritual: true, materials: pinch() } }), line('Sulfur Pinch', 'gear', { qty: 2 })), [WORN_KEY]: {} };
    const ticked = itemAction(GAME, data, { kind: 'useMaterials', item: 'own:moth light', on: true });
    expect(ticked).toMatchObject({ ok: true, data: { _use_materials: { 'own:moth light': true } } });
    const cast = castAction(GAME, ticked.data, { item: 'own:moth light' });
    expect(cast).toMatchObject({ ok: true, marks: ['RITUAL'], materials: [expect.objectContaining({ item: 'sulfur', taken: true })] });
    const left = typeof cast.data.inventory === 'string' ? JSON.parse(cast.data.inventory) : cast.data.inventory;
    expect(left.find((l) => l.name === 'Sulfur Pinch').qty).toBe(1);
    // The game's own with its materials taken off it uses nothing up.
    const none = itemAction(GAME, sheet(line('Ember Fan', 'spells', { values: { materials: [] } })), { kind: 'useMaterials', item: 'fan', on: true });
    expect(none).toEqual({ ok: false, error: 'Ember Fan uses nothing up' });
  });
});

describe('UNIQUE', () => {
  it('each that isn\'t its item\'s; the same read loosely isn\'t, nor one written by hand', () => {
    const potion = (more) => uniqueColumns(GAME, line('Draught', 'potions', more));
    expect(potion({ description: 'Sweet.', heals: 'split', values: { holy: false } })).toEqual(['holy', '_description', '_heals']);
    expect(potion({ description: ' Bitter. ', heals: 'each', values: { holy: true } })).toEqual([]);
    // Its words taken off it, and one who heals no one can.
    expect([potion({ description: '' }), potion({ heals: 'all' })]).toEqual([['_description'], []]);
    expect(uniqueColumns(GAME, line('Chalk', 'gear', { heals: 'each' }))).toEqual([]);
    const spell = (materials) => uniqueColumns(GAME, line('Ember Fan', 'spells', { values: { materials } }));
    expect([spell([{ item: 'chalk', count: 2 }, ...pinch()]), spell(pinch()), spell([])]).toEqual([[], ['materials'], ['materials']]);
    expect(uniqueColumns(GAME, line('My Brew', 'potions', { description: 'Mine.', heals: 'split' }))).toEqual([]);
    // A MARK off, ITEMS NEEDED emptied, where the item had none: nothing of its own.
    const bare = { ...GAME, items: { ...GAME.items, list: [{ id: 'fan', label: 'Ember Fan', type: 'spells', values: {} }] } };
    expect(uniqueColumns(bare, line('Ember Fan', 'spells', { values: { ritual: false, materials: [] } }))).toEqual([]);
  });

  it('who and when, kept while it stays as it is, items in any order', () => {
    const was = [line('Ember Fan', 'spells', { description: 'Mine.', values: { materials: [...pinch(2), { item: 'chalk', count: 1 }] } })];
    const first = withChanges(GAME, '[]', was, { by: 'kes' }, AT);
    expect(first[0].changed).toEqual({ materials: { by: 'kes', at: AT }, _description: { by: 'kes', at: AT } });
    const next = [{ ...was[0], description: 'Ours.', values: { materials: [{ item: 'chalk', count: 1 }, ...pinch(2)] } }];
    expect(withChanges(GAME, first, next, { by: 'gm', gm: true }, LATER)[0].changed).toEqual({ materials: { by: 'kes', at: AT }, _description: { by: 'gm', gm: true, at: LATER } });
    const more = [{ ...was[0], values: { materials: [...pinch(3), { item: 'chalk', count: 1 }] } }];
    expect(withChanges(GAME, first, more, { by: 'mo' }, LATER)[0].changed.materials).toEqual({ by: 'mo', at: LATER });
  });
});

describe('carried on', () => {
  it('PLAYERS CHANGE GEAR off: each as stored, none on a new line', () => {
    const stored = line('Draught', 'potions', { description: 'Sweet.', heals: 'split' });
    const { description: _d, heals: _h, ...bare } = stored;
    expect(keepColumns([stored], [line('Draught', 'potions', { description: 'x', heals: 'one', qty: 3 }), line('My Brew', 'potions', { description: 'y', heals: 'each' })])).toEqual([{ ...stored, qty: 3 }, line('My Brew', 'potions')]);
    expect(keepColumns([stored], [bare])).toEqual([stored]);
  });

  it('a trade keeps them, and another bought is a line of its own', () => {
    for (const own of [{ description: 'Mine.' }, { heals: 'split' }]) {
      const got = readInventory(placeUploaded('cardwork', 'type:potions', { name: 'Draught', fields: {} }, sheet(line('Draught', 'potions', own)), ['healing', 'holy']).patch);
      expect(got).toHaveLength(2);
      expect(got[0]).toMatchObject(own);
    }
    // Untouched, it stacks as it did.
    expect(readInventory(placeUploaded('cardwork', 'type:potions', { name: 'Draught', fields: {} }, sheet(line('Draught', 'potions')), ['healing', 'holy']).patch).map((l) => l.qty)).toEqual([2]);
  });
});
