/**
 * An item renamed by a new version carries to the gear it is on (the user, 2026-12-15; systemBuilder/itemRenames.js): its lines take
 * the new name, and so keep their item, with whatever was changed on them by hand.
 */

import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require_ = createRequire(import.meta.url);
const { renamesBetween, withRenames } = require_('../systemBuilder/itemRenames');

const types = [{ id: 'weapons', label: 'WEAPONS', columns: [] }, { id: 'spells', label: 'SPELLS', cast: 'pools', columns: [] }];
const game = (...items) => ({ items: { types, list: items.map(([id, label, type = 'weapons']) => ({ id, label, type })) } });
const WAS = game(['axe', 'Axe'], ['bow', 'Bow'], ['gale', 'Gale', 'spells']);
const line = (name, more = {}) => ({ name, qty: 1, ...more });
const named = (data) => (typeof data.inventory === 'string' ? JSON.parse(data.inventory) : data.inventory).map((l) => l.name);
const after = (now, ...lines) => withRenames({ might: 3, inventory: lines }, renamesBetween(WAS, now));

describe('what a version renamed', () => {
  it('by its id: the old name, the new one and its type; none for one gone, new, the same, or only in other capitals', () => {
    expect([...renamesBetween(WAS, game(['axe', ' Great Axe '], ['bow', 'BOW'], ['club', 'Club']))]).toEqual([['axe', { to: 'Great Axe', type: 'weapons' }]]);
    expect(renamesBetween(WAS, WAS).size).toBe(0);
    for (const nothing of [null, undefined, {}, { items: { list: 'x' } }]) expect(renamesBetween(nothing, WAS).size + renamesBetween(WAS, nothing).size).toBe(0);
  });

  it('two with one old name: the first, as a line finds it', () => {
    const twice = game(['axe', 'Axe'], ['axe2', 'AXE']);
    expect([...renamesBetween(twice, game(['axe', 'Axe'], ['axe2', 'Hatchet']))]).toEqual([]);
    expect(renamesBetween(twice, game(['axe', 'Hatchet'], ['axe2', 'Axe'])).get('axe').to).toBe('Hatchet');
  });
});

describe('on the gear', () => {
  it('each line of it takes the new name, all else as it was; the rest left', () => {
    const own = { type: 'weapons', values: { damage: '3d12' }, changed: { damage: { by: 'kes' } }, carry: 'stash' };
    const out = after(game(['axe', 'Great Axe'], ['bow', 'Bow'], ['gale', 'Big Gale', 'spells']), line(' AXE', own), line('Rope'), line('Gale'), 'junk', line('axe'));
    expect(out).toEqual({ might: 3, inventory: [line('Great Axe', own), line('Rope'), line('Big Gale'), 'junk', line('Great Axe')] });
  });

  it('two that swapped names swap; a new item taking the old name doesn\'t take the lines', () => {
    expect(named(after(game(['axe', 'Bow'], ['bow', 'Axe']), line('Axe'), line('Bow')))).toEqual(['Bow', 'Axe']);
    expect(named(after(game(['axe', 'Great Axe'], ['new', 'Axe']), line('Axe')))).toEqual(['Great Axe']);
  });

  it('a line made another type is something of its own', () => {
    expect(named(after(game(['axe', 'Great Axe']), line('Axe', { type: 'spells' })))).toEqual(['Axe']);
  });

  it('kept in the form it came, and the same data where nothing changes or nothing can be read', () => {
    const renames = renamesBetween(WAS, game(['axe', 'Great Axe']));
    const text = { inventory: JSON.stringify([line('Axe')]) };
    expect(withRenames(text, renames)).toEqual({ inventory: JSON.stringify([line('Great Axe')]) });
    for (const data of [{ inventory: [line('Rope')] }, { inventory: '{broken' }, {}, null]) expect(withRenames(data, renames)).toBe(data);
    expect(withRenames(text, new Map())).toBe(text);
  });
});
