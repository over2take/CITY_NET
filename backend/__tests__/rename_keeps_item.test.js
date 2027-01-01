import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

/**
 * One of the game's items renamed on a sheet stays that item (2026-12-17, the user: a Cutlass renamed "should still be a cutlass just unique
 * with a new name"; Spark renamed Spark D had become a spell written by hand). The line keeps `item`, the id, once renamed: it is that item
 * and nothing else, worn, cast and rolled as it, its NAME UNIQUE to that character; the game's own item is unchanged for everyone else.
 */

const require_ = createRequire(import.meta.url);
const { lineColumns, itemOfLine, lineIsItem } = require_('../systemBuilder/itemTypes');
const { itemsShown, itemsHeld, itemAction, carriedNames, carriedIn, heldItem, WORN_KEY } = require_('../systemBuilder/items');
const { withChanges, uniqueColumns, keepColumns } = require_('../systemBuilder/uniqueLines');
const { castAction, materialsOf } = require_('../systemBuilder/casting');
const { reloadCount } = require_('../systemBuilder/gearCounts');
const { renamesBetween, withRenames } = require_('../systemBuilder/itemRenames');
const { knownOf } = require_('../systemBuilder/learning');
const { readInventory } = require_('../shops/placement');

const GAME = {
  format: 1, name: 'Renamewell',
  items: {
    slots: [{ id: 'attuned', label: 'ATTUNED', count: 3 }],
    types: [
      { id: 'gear', label: 'GEAR', one: 'Gear', columns: [] },
      { id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'ammo', label: 'AMMO', kind: 'count', reload: ['rounds'] }] },
      { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'materials', label: 'MATERIALS', kind: 'items' }] },
    ],
    list: [
      { id: 'cutlass', label: 'Cutlass', type: 'weapons', needs: 'worn', values: { damage: '1d8' }, features: [{ id: 'parry', label: 'Parry', modifiers: [{ target: 'might', amount: '1' }] }] },
      { id: 'pistol', label: 'Pistol', type: 'weapons', values: { damage: '2d6', ammo: 6 } },
      { id: 'rounds', label: 'Pistol Rounds', type: 'gear' }, { id: 'sulfur', label: 'Sulfur Pinch', type: 'gear' },
      { id: 'spark', label: 'Spark', type: 'spells', values: { level: 0, damage: '1d10', materials: [{ item: 'sulfur', count: 1, used: true }] } },
    ],
  },
};
const ITEMS = GAME.items.list;
const line = (name, type, more = {}) => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', ...(type ? { type } : {}), ...more });
const ANY = { known: () => true, refused: () => '' };
const at = (data) => ({ ...data, inventory: JSON.stringify(data.inventory) });

describe('which it is', () => {
  it('by its link once renamed, and nothing else; else by its name, as before', () => {
    expect(itemOfLine(ITEMS, line('Glimmer', null, { item: 'cutlass' })).id).toBe('cutlass');
    expect(itemOfLine(ITEMS, line('Cutlass')).id).toBe('cutlass');
    // Linked to one, named like another: the one it is linked to. Linked to one the GM took out: nothing.
    expect(itemOfLine(ITEMS, line('Pistol', null, { item: 'cutlass' })).id).toBe('cutlass');
    expect(itemOfLine(ITEMS, line('Cutlass', null, { item: 'gone' }))).toBeUndefined();
    expect([lineIsItem(line('Glimmer', null, { item: 'cutlass' }), ITEMS[0]), lineIsItem(line('Pistol', null, { item: 'cutlass' }), ITEMS[1]), lineIsItem(line(' cutlass '), ITEMS[0])]).toEqual([true, false, true]);
  });

  it('its columns, type and all, are the item\'s', () => {
    expect(lineColumns(GAME, line('Glimmer', null, { item: 'cutlass' }), ITEMS, ANY)).toMatchObject({ type: 'weapons', item: 'cutlass', values: { damage: '1d8' } });
  });

  it('carried, worn and working as it: its features count', () => {
    const data = { inventory: [line('Glimmer', null, { item: 'cutlass' })], [WORN_KEY]: { cutlass: { worn: true } } };
    expect(carriedIn(carriedNames(data), ITEMS[0])).toBe(true);
    expect(itemsShown(GAME, data).items.find((i) => i.id === 'cutlass')).toMatchObject({ worn: true, working: true });
    expect(itemAction(GAME, { inventory: [line('Glimmer', null, { item: 'cutlass' })] }, { kind: 'wear', item: 'cutlass' })).toMatchObject({ ok: true });
    // Another line named Cutlass but linked to the Pistol is no Cutlass.
    expect(carriedIn(carriedNames({ inventory: [line('Cutlass', null, { item: 'pistol' })] }), ITEMS[0])).toBe(false);
  });
});

describe('a spell renamed', () => {
  const book = (more = {}) => ({ inventory: [line('Spark D', 'spells', { item: 'spark' }), line('Sulfur Pinch', 'gear', { qty: 2 })], ...more });

  it('is the game\'s, never one written by hand', () => {
    expect(itemsHeld(GAME, book()).map((i) => i.id)).not.toContain('own:spark d');
    expect(knownOf(GAME, book()).has('spark')).toBe(true);
  });

  it('cast as it, its own changes kept, its materials the game\'s', () => {
    const data = book({ inventory: [line('Spark D', 'spells', { item: 'spark', values: { level: 0, damage: '2d10' } }), line('Sulfur Pinch', 'gear', { qty: 2 })] });
    expect(heldItem(GAME, data, ITEMS[4]).values.damage).toBe('2d10');
    expect(castAction(GAME, data, { item: 'spark' })).toMatchObject({ ok: true, name: 'Spark' });
  });
});

describe('a material or ammunition renamed is still what it was', () => {
  it('counted as the Sulfur Pinch a spell needs', () => {
    const data = { inventory: [line('Spark', 'spells'), line('Brimstone', 'gear', { item: 'sulfur', qty: 3 })] };
    expect(materialsOf(GAME, ITEMS[4], data)).toEqual([expect.objectContaining({ item: 'sulfur', has: 3 })]);
  });

  it('RELOAD takes from it', () => {
    const data = { inventory: [line('Pistol', null, { counts: { ammo: 1 } }), line('Lucky Rounds', 'gear', { item: 'rounds', qty: 9 })] };
    const out = reloadCount(GAME, data, 0, 'ammo');
    expect(out).toMatchObject({ ok: true, took: 5 });
    expect(readInventory(at(out.data)).map((l) => [l.name, l.qty, l.item])).toEqual([['Pistol', 1, undefined], ['Lucky Rounds', 4, 'rounds']]);
  });
});

describe('UNIQUE to that character', () => {
  it('its NAME, by whom and when; back to the item\'s name, nothing', () => {
    expect(uniqueColumns(GAME, line('Glimmer', null, { item: 'cutlass' }))).toEqual(['_name']);
    expect(uniqueColumns(GAME, line(' cutlass ', null, { item: 'cutlass' }))).toEqual([]);
    const first = withChanges(GAME, [line('Cutlass')], [line('Glimmer', null, { item: 'cutlass' })], { by: 'kes' }, '2026-12-17T10:00:00.000Z');
    expect(first[0].changed).toEqual({ _name: { by: 'kes', at: '2026-12-17T10:00:00.000Z' } });
  });

  it('the line it was, through a rename: what was changed before stays whose it was', () => {
    const before = [line('Cutlass', null, { values: { damage: '2d8' }, changed: { damage: { by: 'kes', at: 'then' } } })];
    const after = withChanges(GAME, before, [line('Glimmer', null, { item: 'cutlass', values: { damage: '2d8' } })], { by: 'mo' }, 'now');
    expect(after[0].changed).toEqual({ damage: { by: 'kes', at: 'then' }, _name: { by: 'mo', at: 'now' } });
  });

  it('a player changing a renamed one\'s DAMAGE type, its AMMO and its words: every change kept, each theirs, the line still the item (2026-12-18)', () => {
    const before = [line('Glimmer', null, { item: 'pistol', changed: { _name: { by: 'kes', at: 'then' } } })];
    const next = line('Glimmer', null, { item: 'pistol', values: { damage: '2d6 FIRE DMG', ammo: 8 }, description: 'Old and loud.' });
    const after = withChanges(GAME, before, [next], { by: 'kes' }, 'now');
    expect(after[0].values).toEqual({ damage: '2d6 FIRE DMG', ammo: 8 });
    expect(after[0].changed).toEqual({ _name: { by: 'kes', at: 'then' }, damage: { by: 'kes', at: 'now' }, ammo: { by: 'kes', at: 'now' }, _description: { by: 'kes', at: 'now' } });
    expect(uniqueColumns(GAME, after[0])).toEqual(['damage', 'ammo', '_description', '_name']);
    expect(itemOfLine(ITEMS, after[0]).id).toBe('pistol');
  });

  it('PLAYERS CHANGE GEAR off: renamed, it keeps its values as stored', () => {
    const before = [line('Cutlass', null, { values: { damage: '3d8' } })];
    expect(keepColumns(before, [line('Glimmer', null, { item: 'cutlass' })], GAME)).toEqual([line('Glimmer', null, { item: 'cutlass', values: { damage: '3d8' } })]);
  });

  it('the GM renaming the game\'s Cutlass leaves the name their player gave it', () => {
    const after = { ...GAME, items: { ...GAME.items, list: ITEMS.map((i) => (i.id === 'cutlass' ? { ...i, label: 'Sabre' } : i)) } };
    const renames = renamesBetween(GAME, after);
    expect(readInventory(withRenames({ inventory: [line('Glimmer', null, { item: 'cutlass' }), line('Cutlass'), line('Cutlass', null, { item: 'pistol' })] }, renames)).map((l) => l.name)).toEqual(['Glimmer', 'Sabre', 'Cutlass']);
  });
});
