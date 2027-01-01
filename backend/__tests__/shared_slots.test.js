/**
 * Shared spell slots (approved mockup docs/mockups/shared-slots.html, 2026-12-16, all A): two casting classes or more draw on one set of
 * slots by their casting levels added up, each counting as its pool SHARES; one class keeps its own, as does one NOT SHARED and PACT
 * MAGIC; POINTS add up; what is spent stays spent as classes come; each class keeps its own HIT and DC.
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { poolsOf, workedOf, PICKS_KEY } = require_('../systemBuilder/choices');
const { POOLS_KEY, poolBy } = require_('../systemBuilder/castingPools');
const { sharedRuleOf, FULL } = require_('../systemBuilder/sharedSlots');
const { castAction } = require_('../systemBuilder/casting');
const { pickAction } = require_('../systemBuilder/picking');
const { classHitOf, dcOf } = require_('../systemBuilder/gearRolls');
const { restOn } = require_('../systemBuilder/resting');
const citysys = require_('../systemBuilder/citysys');

const slots = (id) => ({ name: `${id} SLOTS`, shape: 'level', levels: { 1: '2', 2: `if(@${id.toLowerCase()}_level >= 3, 1, 0)` }, refill: { rests: ['short_rest'] } });
const GAME = (over = {}, shares = {}) => {
  const cls = (id, pool, more = []) => ({ id, label: id[0].toUpperCase() + id.slice(1), features: [{ id: `${id}_magic`, label: 'Magic', pool: { ...pool, ...(shares[id] ? { shares: shares[id] } : {}) } }, ...more] });
  return {
    format: 1, name: 'Braid', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }, { id: 'heart', label: 'Heart' }] }],
    choices: [
      { id: 'classes', one: 'Class', many: 'Classes', levelled: true, again: true, picks: 5, options: [
        cls('mage', { ...slots('MAGE'), hit: '1d20 + 5', dc: '13' }), cls('priest', { ...slots('PRIEST'), hit: '1d20 + 3', dc: '11' }), cls('paladin', slots('PALADIN')),
        cls('warlock', { name: 'PACT', shape: 'one', count: '2', at: '1', refill: { rests: ['short_rest'] } }),
        cls('adept', { name: 'MANA', shape: 'points', count: '@adept_level * 4', refill: { rests: ['long_rest'] } }), cls('monk', { name: 'KI', shape: 'points', count: '@monk_level', refill: { rests: ['short_rest'] } }),
        { id: 'fighter', label: 'Fighter', features: [{ id: 'path', label: 'Path', choice: 'paths' }] },
      ] },
      { id: 'paths', one: 'Path', many: 'Paths', picked: 'features', options: [{ id: 'knight', label: 'Knight', features: [{ id: 'knight_magic', label: 'Knight magic', pool: { ...slots('FIGHTER'), shares: 'third' } }] }] },
    ],
    items: {
      types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'cost', label: 'COST', kind: 'number' }, { id: 'classes', label: 'CLASSES', kind: 'classes' }] }],
      list: [{ id: 'dart', label: 'Dart', type: 'spells', values: { level: 1, cost: 6, classes: ['mage'] } }, { id: 'mend', label: 'Mend', type: 'spells', values: { level: 1, classes: ['priest'] }, spell_hit: { from: 'class' }, spell_dc: { from: 'class' } }],
    },
    shared_slots: { ...over },
  };
};
const being = (levels, more = {}) => ({ [PICKS_KEY]: { classes: Object.entries(levels).filter(([, level]) => level > 0).map(([option, level]) => ({ option, level })), ...(more.picks || {}) },
  inventory: JSON.stringify([{ name: 'Dart', qty: 1, carry: 'stowed', type: 'spells' }, { name: 'Mend', qty: 1, carry: 'stowed', type: 'spells' }]), ...(more.spent ? { [POOLS_KEY]: more.spent } : {}) });
const maxes = (pool) => pool.levels.map((l) => l.max);
const names = (pools) => pools.map((p) => p.name);

describe('the rule, checked', () => {
  const bad = (shared_slots) => checkDefinition({ ...GAME(), shared_slots }).problems.map((p) => `${p.where}: ${p.message}`);
  it('sound as it starts; its name, rests and table held to their shape', () => {
    expect(bad({})).toEqual([]);
    expect(bad(undefined)).toEqual([]);
    expect(bad({ on: false, name: 'THE WEAVE', refills: ['short_rest'], slots: [[1], [], [2, 20]] })).toEqual([]);
    expect(bad('yes')).toEqual(['shared_slots: Must say what the shared slots are called, and how many']);
    expect(bad({ on: 1, name: ' ', refills: 'x', slots: [] }).map((m) => m.split(':')[0])).toEqual(['shared_slots, on', 'shared_slots, name', 'shared_slots, refills', 'shared_slots, slots']);
    expect(bad({ refills: ['nap'], slots: [[2], [21], [1.5], 'x'], odd: 1 })).toEqual(['shared_slots, odd: Not part of shared spell slots', 'shared_slots, refills 1: Not one of this system\'s rests',
      ...[2, 3, 4].map((n) => `shared_slots, slots, casting level ${n}: How many at each spell level, each 0 to 20`)]);
    expect(bad({ slots: Array(21).fill([1]) })).toHaveLength(1);
    expect(bad({ slots: [Array(11).fill(1)] })).toHaveLength(1);
  });

  it('a pool SHARES one of its ways; POINTS all or none; ONE LEVEL never', () => {
    const of = (id, shares) => checkDefinition(GAME({}, { [id]: shares })).problems.map((p) => p.message);
    for (const s of ['all', 'half', 'half_up', 'third', 'no']) expect(of('mage', s)).toEqual([]);
    expect(of('mage', 'most')).toEqual(['all, half, half_up, third or no']);
    expect([of('adept', 'no'), of('adept', 'all')]).toEqual([[], []]);
    expect(of('adept', 'half')).toEqual(['POINTS share all of them, or not: all or no']);
    expect(of('warlock', 'all')).toEqual(['A pool of ONE LEVEL never shares']);
  });

  it('off where it isn\'t written, or switched off; on, what it starts with', () => {
    expect([sharedRuleOf({}), sharedRuleOf({ shared_slots: { on: false, name: 'X' } })]).toEqual([null, null]);
    expect(sharedRuleOf({ shared_slots: {} })).toEqual({ name: 'SPELL SLOTS', refills: ['long_rest'], slots: FULL });
    expect(FULL).toHaveLength(20);
  });

  it('carried in the system\'s file whole', () => {
    const def = GAME({ name: 'THE WEAVE', slots: [[1], [2, 1]] }, { priest: 'half' });
    const back = citysys.readFile(JSON.stringify(citysys.buildFile({ definition: def, version: 1, origin: 'sys_0123456789abcdef' })));
    expect(back.problems).toEqual([]);
    const got = back.file.definition;
    expect({ ...got, ...(got.shared_slots ? {} : { shared_slots: back.file.shared_slots }) }.shared_slots).toEqual(def.shared_slots);
    expect(JSON.stringify(back.file)).toContain('"shares":"half"');
  });
});

describe('one set of slots', () => {
  // Said here apart from the code that decides it: D&D's table, and what each way of counting makes of a level.
  const TABLE = '2|3|42|43|432|433|4331|4332|43331|43332|433321|433321|4333211|4333211|43332111|43332111|433321111|433331111|433332111|433332211'.split('|').map((r) => [...r].map(Number));
  const COUNTS = { all: [1, 1, 0], half: [1, 2, 0], half_up: [1, 2, 1], third: [1, 3, 0] };
  const counted = (way, level) => { const [, by, up] = COUNTS[way]; let n = 0; for (let l = by; l <= level + (up ? by - 1 : 0); l += by) n += 1; return n; };

  it('every way of counting with every other, at every pair of levels', () => {
    let tried = 0;
    for (const a of Object.keys(COUNTS)) for (const b of Object.keys(COUNTS)) {
      const def = GAME({}, { mage: a, priest: b });
      for (let x = 1; x <= 20; x += 1) for (let y = 1; y <= 20; y += 3) {
        const pools = poolsOf(def, being({ mage: x, priest: y }));
        const casting = counted(a, x) + counted(b, y);
        const label = `${a} ${x} + ${b} ${y}`;
        expect(names(pools), label).toEqual(['SPELL SLOTS']);
        expect(maxes(pools[0]), label).toEqual(casting ? TABLE[Math.min(20, casting) - 1] : []);
        tried += 1;
      }
    }
    expect(tried).toBe(16 * 20 * 7);
  });

  it('three classes; one casting class keeps its own; the rule off, each its own', () => {
    const def = GAME({}, { paladin: 'half' });
    expect(maxes(poolsOf(def, being({ mage: 3, priest: 1, paladin: 5 }))[0])).toEqual([4, 3, 3]);
    expect(names(poolsOf(def, being({ paladin: 5, fighter: 3 })))).toEqual(['PALADIN SLOTS']);
    expect(maxes(poolsOf(def, being({ paladin: 5 }))[0])).toEqual([2, 1]);
    for (const off of [{ ...def, shared_slots: { on: false } }, { ...def, shared_slots: undefined }]) expect(names(poolsOf(off, being({ mage: 3, priest: 2 })))).toEqual(['MAGE SLOTS', 'PRIEST SLOTS']);
  });

  it('NOT SHARED and PACT MAGIC stay beside it; with only one left sharing, nothing is joined', () => {
    expect(names(poolsOf(GAME({}, { paladin: 'no' }), being({ mage: 3, warlock: 2, paladin: 5, priest: 2 })))).toEqual(['SPELL SLOTS', 'PACT', 'PALADIN SLOTS']);
    expect(names(poolsOf(GAME({}, { priest: 'no' }), being({ mage: 3, priest: 2 })))).toEqual(['MAGE SLOTS', 'PRIEST SLOTS']);
    expect(names(poolsOf(GAME(), being({ mage: 3, warlock: 2 })))).toEqual(['MAGE SLOTS', 'PACT']);
  });

  it('a subclass casts by its class\'s level; its class and it are one caster', () => {
    const knight = { picks: { paths: [{ option: 'knight', from: 'path' }] } };
    const def = GAME();
    expect(checkDefinition(def).problems).toEqual([]);
    expect(maxes(poolsOf(def, being({ fighter: 7, mage: 1 }, knight))[0])).toEqual([4, 2]);
    expect(names(poolsOf(def, being({ fighter: 7 }, knight)))).toEqual(['FIGHTER SLOTS']);
    const both = GAME();
    both.choices[0].options[6].features.push({ id: 'fighter_magic', label: 'Magic', pool: slots('FIGHTER') });
    expect(poolsOf(both, being({ fighter: 7 }, knight))).toHaveLength(2);
    // Counted once, by the more of the two: 7 + 1.
    expect(maxes(poolsOf(both, being({ fighter: 7, mage: 1 }, knight))[0])).toEqual([4, 3, 3, 2]);
  });

  it('an item\'s pool is nobody\'s class: never joined', () => {
    const def = GAME();
    def.items.types.push({ id: 'gear', label: 'GEAR', columns: [] });
    def.items.list.push({ id: 'staff', label: 'Staff', type: 'gear', needs: 'carried', features: [{ id: 'well', label: 'Well', pool: { name: 'STAFF', shape: 'level', levels: { 1: '3' } } }] });
    const data = being({ mage: 1, priest: 1 });
    data.inventory = JSON.stringify([{ name: 'Staff', qty: 1, carry: 'stowed', type: 'gear' }]);
    expect(names(poolsOf(def, data))).toEqual(['SPELL SLOTS', 'STAFF']);
  });

  it('the GM\'s own table, name and rests; past its last row, that row', () => {
    const def = GAME({ name: 'THE WEAVE', refills: ['short_rest'], slots: [[1], [0, 2]] });
    const [one] = poolsOf(def, being({ mage: 1, priest: 1 }));
    expect(one).toMatchObject({ name: 'THE WEAVE', refill: { rests: ['short_rest'], how: 'all' }, levels: [{ level: 2, max: 2, spent: 0 }] });
    expect(poolsOf(def, being({ mage: 9, priest: 9 }))[0].levels).toEqual(one.levels);
  });

  it('POINTS add up, back as the first class\'s come back; slots and points never mix', () => {
    const pools = poolsOf(GAME(), being({ adept: 2, monk: 3 }, { spent: { adept_magic: 5, monk_magic: 1 } }));
    expect(pools).toHaveLength(1);
    expect(pools[0]).toMatchObject({ name: 'MANA', shape: 'points', max: 11, spent: 6, refill: { rests: ['long_rest'] } });
    expect(names(poolsOf(GAME({}, { monk: 'no' }), being({ adept: 2, monk: 3 })))).toEqual(['MANA', 'KI']);
    expect(names(poolsOf(GAME(), being({ mage: 1, adept: 1 })))).toEqual(['MAGE SLOTS', 'MANA']);
  });
});

describe('spending it', () => {
  const ready = (def, levels, spent) => being(levels, spent ? { spent } : {});
  const spentOf = (def, data) => poolsOf(def, data)[0].levels.map((l) => l.spent);

  it('what each class had spent stays spent as they join, and as they part; never past the most', () => {
    const def = GAME();
    expect(spentOf(def, ready(def, { mage: 3 }, { mage_magic: { 1: 1 } }))).toEqual([1, 0]);
    expect(spentOf(def, ready(def, { mage: 3, priest: 2 }, { mage_magic: { 1: 1 }, priest_magic: { 1: 1 } }))).toEqual([2, 0, 0]);
    expect(spentOf(def, ready(def, { mage: 1, priest: 1 }, { mage_magic: { 1: 2 }, priest_magic: { 1: 2 } }))).toEqual([3]);
    // Kept badly, nothing.
    expect(spentOf(def, ready(def, { mage: 1, priest: 1 }, { mage_magic: 'x', priest_magic: { 1: -4 } }))).toEqual([0]);
  });

  it('CAST pays from it, whichever class\'s is named, once; kept under the first class', () => {
    const def = GAME();
    const start = ready(def, { mage: 3, priest: 2 }, { mage_magic: { 1: 1 }, priest_magic: { 1: 1 } });
    for (const feature of ['mage_magic', 'priest_magic']) {
      const done = castAction(def, start, { item: 'dart', feature, level: 3 }, { gm: true });
      expect(done).toMatchObject({ ok: true, words: expect.stringContaining('SPELL SLOTS at 3rd level') });
      expect(done.data[POOLS_KEY]).toEqual({ mage_magic: { 1: 2, 3: 1 } });
      expect(spentOf(def, done.data)).toEqual([2, 0, 1]);
    }
    let data = ready(def, { mage: 1, priest: 1 });
    for (let i = 0; i < 3; i += 1) data = castAction(def, data, { item: 'dart', feature: 'mage_magic', level: 1 }, { gm: true }).data;
    expect(castAction(def, data, { item: 'dart', feature: 'mage_magic', level: 1 }, { gm: true }).error).toMatch(/^No 1st-level SPELL SLOTS left/);
    expect(poolBy(poolsOf(def, data), 'nope')).toBeUndefined();
  });

  it('points paid from all of it, more than either class has alone', () => {
    const def = GAME();
    const done = castAction(def, ready(def, { adept: 1, monk: 4 }), { item: 'dart', feature: 'monk_magic' }, { gm: true });
    expect(done).toMatchObject({ ok: true, words: '6 MANA' });
    expect(poolsOf(def, done.data)[0]).toMatchObject({ max: 8, spent: 6 });
  });

  it('a slot ticked by hand and put back', () => {
    const def = GAME();
    const at = (data, spent) => pickAction(def, data, { kind: 'pool', feature: 'mage_magic', level: 1, spent });
    const two = at(ready(def, { mage: 3, priest: 2 }, { priest_magic: { 1: 1 } }), 2);
    expect(two.data[POOLS_KEY]).toEqual({ mage_magic: { 1: 2 } });
    expect(at(two.data, 0).data).not.toHaveProperty(POOLS_KEY);
    expect(at(two.data, 5).ok).toBe(false);
  });

  it('its own rests bring it all back, not each class\'s', () => {
    const def = GAME();
    const data = ready(def, { mage: 3, priest: 2 }, { mage_magic: { 1: 1, 2: 1 }, priest_magic: { 1: 1 } });
    const after = (restId) => restOn({ definition: def, restId, sheet: data, rng: () => 0 });
    expect(after('short_rest').changes).toEqual([]);
    expect(after('long_rest').changes.map((c) => [c.label, c.from, c.to])).toEqual([['SPELL SLOTS level 1', 2, 4], ['SPELL SLOTS level 2', 2, 3]]);
    // Each class's own refill still counts while it is the only one casting.
    const alone = restOn({ definition: def, restId: 'short_rest', sheet: ready(def, { mage: 3 }, { mage_magic: { 1: 1 } }), rng: () => 0 });
    expect(alone.changes.map((c) => [c.label, c.from, c.to])).toEqual([['MAGE SLOTS level 1', 1, 2]]);
  });
});

describe('each class still casts as itself', () => {
  it('a spell rolls with its own class\'s HIT and DC, the higher for one on both lists', () => {
    const def = GAME();
    const data = being({ mage: 3, priest: 2 });
    const item = (id) => def.items.list.find((i) => i.id === id);
    const nameOf = { known: () => true, refused: (n) => n };
    expect(classHitOf(def, data, item('mend'), nameOf)).toMatchObject({ text: '1d20 + 3', of: 'PRIEST' });
    expect(dcOf(def, data, item('mend'))).toBe(11);
    const both = { ...item('mend'), values: { level: 1, classes: ['mage', 'priest'] } };
    expect(classHitOf(def, data, both, nameOf)).toMatchObject({ text: '1d20 + 5', of: 'MAGE', over: ['PRIEST'] });
    expect(dcOf(def, data, both)).toBe(13);
  });

  it('the sheet is told each class\'s, worked out', () => {
    const { pools } = workedOf(GAME(), being({ mage: 3, priest: 2, paladin: 2 }));
    expect(pools).toHaveLength(1);
    expect(pools[0].members.map((m) => [m.class_name, m.dc, m.hit_worked && m.hit_worked.add])).toEqual([['Mage', 13, 5], ['Priest', 11, 3], ['Paladin', undefined, undefined]]);
    expect(pools[0]).not.toHaveProperty('hit');
  });
});
