/**
 * What an item says beside its columns (approved mockup docs/mockups/spells-attacks-rerolls.html, parts 2 and 3, 2026-12-29): HEALING that gives
 * temporary health, PER LEVEL ABOVE once for every so many levels, and a spell's TARGETS: checked, rolled, said, and kept by the ITEMS file.
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { rollGear } = require_('../systemBuilder/gearRolls');
const { itemsRenderedOf } = require_('../systemBuilder/choices');
const { castAction, castLine } = require_('../systemBuilder/casting');
const { targetsOf, targetsSaid, everyOf } = require_('../systemBuilder/castHigher');
const { readItemsFile } = require_('../systemBuilder/itemsImport');

const SPELLS = { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [
  { id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'healing', label: 'HEALING', kind: 'heal' }, { id: 'higher', label: 'HIGHER', kind: 'per_level' },
] };
const GEAR = { id: 'gear', label: 'GEAR', one: 'Gear', columns: [{ id: 'healing', label: 'HEALING', kind: 'heal' }] };
const spell = (id, label, values, more = {}) => ({ id, label, type: 'spells', values: { level: 2, ...values }, ...more });
const GAME = (change = () => {}) => {
  const def = {
    format: 1, name: 'Higherfall', core: { health: { model: 'pool' } }, stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', options: [{ id: 'mage', label: 'Mage', features: [{ id: 'arcana', label: 'Arcana', pool: { name: 'SLOTS', shape: 'level', levels: { 2: '3', 3: '3', 4: '3', 5: '3', 6: '3' } } }] }] }],
    items: { types: [{ ...GEAR }, { ...SPELLS }], list: [
      spell('blade', 'Ghost Blade', { damage: '1d8', higher: '1d8' }, { higher_every: 2 }),
      spell('bolt', 'Bolt', { damage: '1d8', higher: '1d8' }),
      spell('hold', 'Hold', {}, { targets: { count: 1, more: 1 } }),
      spell('bless', 'Bless', { higher: '1d4' }, { targets: { count: 3 } }),
      spell('ward', 'Ward', { healing: '1d4 + 4', higher: '5' }, { temp: true }),
      { id: 'tonic', label: 'Tonic', type: 'gear', values: { healing: '2d4' } },
    ] },
  };
  change(def, def.items);
  return def;
};
const line = (name, type = 'spells') => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type });
const LINES = ['Ghost Blade', 'Bolt', 'Hold', 'Bless', 'Ward'].map((n) => line(n)).concat(line('Tonic', 'gear'));
const WREN = { name: 'Wren', wits: 2, _choices: { classes: [{ option: 'mage' }] }, inventory: JSON.stringify(LINES) };
const itemOf = (def, id) => def.items.list.find((i) => i.id === id);
const roll = (index, column, above) => rollGear(GAME(), WREN, index, column, { rng: () => 0, who: 'Wren', above });
const cast = (item, level, def = GAME()) => castAction(def, WREN, { item, feature: 'arcana', level });
const said = (r) => castLine('WREN', r);
const problems = (change) => checkDefinition(GAME(change)).problems.map((p) => `${p.where.split(', ').pop()}: ${p.message}`);

describe('checked', () => {
  it('each only where its type has what it is about', () => {
    expect(problems()).toEqual([]);
    expect(problems((d) => { itemOf(d, 'ward').temp = 'yes'; })).toEqual(['temp: On, or nothing']);
    expect(problems((d) => { d.items.types[0].columns = [{ id: 'note', label: 'NOTE', kind: 'text' }]; delete itemOf(d, 'tonic').values; itemOf(d, 'tonic').temp = true; })).toEqual(['temp: Only an item whose type has a HEALING column, in a game whose health is hit points']);
    expect(problems((d) => { d.core.health = { model: 'wounds', levels: 3 }; }).some((p) => p.startsWith('temp: Only an item'))).toBe(true);
    expect(problems((d) => { itemOf(d, 'tonic').higher_every = 2; })).toEqual(['higher_every: Only an item whose type has a PER LEVEL ABOVE column']);
    for (const n of [0, 21, 1.5, '2']) expect(problems((d) => { itemOf(d, 'blade').higher_every = n; }), String(n)).toEqual(['higher_every: Every 1 to 20 levels']);
    expect(problems((d) => { itemOf(d, 'blade').higher_every = 20; })).toEqual([]);
  });
  it('targets: a spell\'s, how many and how many more', () => {
    expect(problems((d) => { itemOf(d, 'tonic').targets = { count: 1 }; })).toEqual(['targets: Only a spell, cast from the casting pools']);
    expect(problems((d) => { itemOf(d, 'hold').targets = 3; })).toEqual(['targets: How many, and how many more for each level above']);
    for (const count of [0, 100, undefined]) expect(problems((d) => { itemOf(d, 'hold').targets = { count }; }), String(count)).toEqual(['targets: From 1 to 99']);
    expect(problems((d) => { itemOf(d, 'hold').targets = { count: 1, more: 0 }; })).toEqual(['more: From 1 to 99, or nothing']);
    expect(problems((d) => { itemOf(d, 'hold').targets = { count: 1, who: 'x' }; })).toHaveLength(1);
  });
});

describe('cast higher', () => {
  it('EVERY 2: its dice once for each two levels above, none for the odd one', () => {
    expect([1, 2, 3, 4].map((above) => roll(0, 'damage', above).history.replace(/ \[.*/, ''))).toEqual(['1d8', '2d8', '2d8', '3d8'].map((d) => `Wren rolled Ghost Blade DAMAGE ${d}`));
    expect(roll(1, 'damage', 3).history).toContain('DAMAGE 4d8 [');
    expect(everyOf(itemOf(GAME(), 'bolt'))).toBe(1);
    expect(cast('blade', 4).words).toBe('SLOTS at 4th level (2 levels higher: +1d8 for every 2)');
    expect(cast('bolt', 4).words).toBe('SLOTS at 4th level (2 levels higher: +1d8 each)');
  });
  it('TARGETS: said when cast, more for each level above; nothing by hand to add', () => {
    expect(said(cast('hold', 4))).toBe('WREN cast HOLD · SLOTS at 4th level · 3 TARGETS');
    expect(said(cast('hold', 2))).toBe('WREN cast HOLD · SLOTS at 2nd level · 1 TARGET');
    expect(said(cast('bless', 3))).toBe('WREN cast BLESS · SLOTS at 3rd level (1 level higher: +1d4 each) · 3 TARGETS');
    expect(cast('bolt', 2).targets).toBeUndefined();
    expect([targetsOf({}), targetsOf({ targets: { count: 2, more: 1 } }, -3), targetsSaid(null)]).toEqual([null, 2, null]);
  });
});

describe('temporary health', () => {
  it('rolled as it, by name, for the tray to give', () => {
    expect(roll(4, 'healing')).toMatchObject({ temp: true, value: 5 });
    expect(roll(4, 'healing').history).toContain('rolled Ward TEMPORARY HEALTH 1d4 + 4 [');
    const tonic = roll(5, 'healing');
    expect(tonic.temp).toBeUndefined();
    expect(tonic.history).toContain('rolled Tonic HEALING 2d4 [');
  });
  it('the sheet is told each that says one', () => {
    const shown = Object.fromEntries(itemsRenderedOf(GAME()).list.map((i) => [i.id, i]));
    expect(shown.ward.temp).toBe(true);
    expect(shown.blade.higher_every).toBe(2);
    expect(shown.hold.targets).toEqual({ count: 1, more: 1 });
    for (const k of ['temp', 'higher_every', 'targets']) expect(shown.bolt).not.toHaveProperty(k);
  });
});

describe('the ITEMS file', () => {
  const read = (text, def = GAME()) => readItemsFile(def, text);
  const FILE = (rows) => `[spells]\nname, level, temporary, every, targets, targets more\n${rows.join('\n')}\n`;
  const got = (r, id) => (({ temp, higher_every, targets }) => ({ temp, higher_every, targets }))(itemOf({ items: r.items }, id));
  it('set, changed, cleared with -, and left as it is where empty', () => {
    const r = read(FILE(['Bolt, 2, , 3, 2, 1', 'Ghost Blade, 2, , 1, ,', 'Hold, 2, , , -,', 'Bless, 2, , , , 2', 'Ward, 2, no, , ,']));
    expect(r.skipped).toEqual([]);
    expect(got(r, 'bolt')).toEqual({ temp: undefined, higher_every: 3, targets: { count: 2, more: 1 } });
    expect(got(r, 'blade').higher_every).toBeUndefined();
    expect(got(r, 'hold').targets).toBeUndefined();
    expect(got(r, 'bless').targets).toEqual({ count: 3, more: 2 });
    expect(got(r, 'ward').temp).toBeUndefined();
    expect(checkDefinition({ ...GAME(), items: r.items }).problems).toEqual([]);
    // TARGETS cleared takes its MORE with it, and both are in the preview.
    expect(JSON.stringify({ ...r, items: null })).toMatch(/"part":"targets","from":"1","to":"".*"part":"targets more","from":"1","to":""/);
    const same = read(FILE(['Hold, 2, , , ,', 'Ward, 2, , , ,', 'Ghost Blade, 2, , , ,']));
    expect(same.items.list).toEqual(GAME().items.list);
  });
  it('a mistake skips its line', () => {
    const r = read(FILE(['Bolt, 2, maybe, , ,', 'Hold, 2, , 0, ,', 'Bless, 2, , , lots,', 'Ghost Blade, 2, , , , 1', 'Ward, 2, , 21, ,']));
    expect(r.skipped.map((s) => s.message.replace(/^.*?: /, ''))).toEqual([
      expect.stringContaining('temporary is yes or no, not maybe'), expect.stringContaining('every is a number from 1 to 20, not 0'), expect.stringContaining('targets is a number from 1 to 99, not lots'),
      expect.stringContaining('targets more needs targets'), expect.stringContaining('every is a number from 1 to 20, not 21')]);
  });
  it('an item moved to a type without them keeps none', () => {
    const r = read('[gear]\nname\nBless\n');
    expect(got(r, 'bless')).toEqual({ temp: undefined, higher_every: undefined, targets: itemOf(r, 'bless').type === 'gear' ? undefined : { count: 3 } });
  });
});
