import { describe, it, expect } from 'vitest';
import { poolsWorkedOn, levelWord, refillWords, poolLines, poolAsked, spellOfItem, waysToPay, castDamageColumn, castHitColumn, MOST_PIPS, type PoolWorked } from '../casting';
import type { ItemShown, ItemsShown } from '../gearItems';
import type { InventoryItem } from '../inventory';

/**
 * Spells on the sheet (9d3c; approved mockup spells-at-the-table): the casting pools read from the last save, the CASTING
 * band's words, and the ways a spell can be paid for, as CAST's PAY WITH offers them.
 */

const SLOTS: PoolWorked = { feature: 'spellcasting', name: 'Spell Slots', shape: 'level', refill: { rests: ['long'], how: 'all' },
  levels: [{ level: 1, max: 4, spent: 1 }, { level: 2, max: 3, spent: 3 }, { level: 3, max: 2, spent: 0 }] };
const PACT: PoolWorked = { feature: 'pact', name: 'Pact Magic', shape: 'one', refill: { rests: ['short', 'long'], how: 'all' }, max: 2, spent: 1, at: 2 };
const MANA: PoolWorked = { feature: 'mana', name: 'Mana', shape: 'points', refill: { rests: ['long'], how: 'half' }, max: 10, spent: 3 };
const RESTS = [{ id: 'short', name: 'Short rest' }, { id: 'long', name: 'Long rest' }];
const spell = (id: string, values: Record<string, string | number>): ItemShown => ({ id, label: id[0].toUpperCase() + id.slice(1), needs: 'prepared', features: [], type: 'spells', values });

describe('the pools from the last save', () => {
  it('reads each well formed pool; a bad one, or none, is left out', () => {
    const data = { _worked: { pools: [SLOTS, PACT, MANA, { feature: 'x', name: 'X', shape: 'odd' }, { name: 'No feature', shape: 'points' }, 'junk'] } };
    expect(poolsWorkedOn(data)).toEqual([SLOTS, PACT, MANA]);
    expect(poolsWorkedOn({})).toEqual([]);
    expect(poolsWorkedOn({ _worked: { pools: 'none' } })).toEqual([]);
    expect(poolsWorkedOn(null)).toEqual([]);
  });

  it('holds counts to whole numbers, a refill to what it can be, ONE LEVEL to at least 1st', () => {
    const [p] = poolsWorkedOn({ _worked: { pools: [{ feature: 'f', name: 'F', shape: 'one', max: 2.5, spent: -1, at: 0, refill: { rests: ['long', 3], how: 'by', by: '@wits' } }] } });
    expect(p).toEqual({ feature: 'f', name: 'F', shape: 'one', max: 0, spent: 0, at: 1, refill: { rests: ['long'], how: 'by', by: '@wits' } });
    const [q] = poolsWorkedOn({ _worked: { pools: [{ feature: 'g', name: 'G', shape: 'level', levels: [{ level: 1, max: 2 }, 'x'], refill: { how: 'odd' } }] } });
    expect(q).toEqual({ feature: 'g', name: 'G', shape: 'level', levels: [{ level: 1, max: 2, spent: 0 }], refill: { rests: [], how: 'all' } });
  });
});

describe('the CASTING band', () => {
  it('names levels as a book does', () => {
    expect([0, 1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 111].map(levelWord)).toEqual(['CANTRIP', '1ST', '2ND', '3RD', '4TH', '11TH', '12TH', '13TH', '21ST', '22ND', '23RD', '111TH']);
  });

  it('says when a pool comes back, by its rests\' names', () => {
    expect(refillWords(SLOTS.refill, RESTS)).toBe('LONG REST');
    expect(refillWords(PACT.refill, RESTS)).toBe('SHORT REST OR LONG REST');
    expect(refillWords(MANA.refill, RESTS)).toBe('HALF ON LONG REST');
    expect(refillWords({ rests: ['long'], how: 'by', by: '@wits' }, RESTS)).toBe('@WITS ON LONG REST');
    expect(refillWords({ rests: ['long'], how: 'by' }, RESTS)).toBe('SOME ON LONG REST');
    expect(refillWords({ rests: ['gone'], how: 'all' }, RESTS)).toBe('');
    expect(refillWords({ rests: [], how: 'all' }, RESTS)).toBe('');
  });

  it('draws slots by level, ONE LEVEL at its level, points as pips up to a dozen and numbers past', () => {
    expect(poolLines([SLOTS, PACT, MANA], RESTS)).toEqual([
      { feature: 'spellcasting', name: 'SPELL SLOTS', refill: 'LONG REST', parts: [
        { label: '1ST', left: 3, max: 4, pips: true, spent: 1, level: 1 }, { label: '2ND', left: 0, max: 3, pips: true, spent: 3, level: 2 }, { label: '3RD', left: 2, max: 2, pips: true, spent: 0, level: 3 }] },
      { feature: 'pact', name: 'PACT MAGIC', refill: 'SHORT REST OR LONG REST', parts: [{ label: 'AT 2ND', left: 1, max: 2, pips: true, spent: 1 }] },
      { feature: 'mana', name: 'MANA', refill: 'HALF ON LONG REST', parts: [{ label: '', left: 7, max: 10, pips: true, spent: 3 }] },
    ]);
    expect(poolLines([{ ...MANA, max: MOST_PIPS + 1 }])[0].parts[0].pips).toBe(false);
    expect(poolLines([{ ...MANA, max: MOST_PIPS }])[0].parts[0].pips).toBe(true);
    expect(poolLines([{ ...PACT, max: 30 }])[0].parts[0].pips).toBe(true);
    expect(poolLines([MANA])[0].refill).toBe('');
  });

  it('set by hand: the server\'s pool action, a level for slots by level, held between none and all (2026-12-09)', () => {
    const [slots, , mana] = poolLines([SLOTS, PACT, MANA]);
    expect(poolAsked(slots, slots.parts[0], 0)).toEqual({ kind: 'pool', feature: 'spellcasting', level: 1, spent: 0 });
    expect(poolAsked(mana, mana.parts[0], 4)).toEqual({ kind: 'pool', feature: 'mana', spent: 4 });
    expect(poolAsked(mana, mana.parts[0], -1).spent).toBe(0);
    expect(poolAsked(mana, mana.parts[0], 11).spent).toBe(10);
  });
});

describe('paying for a spell', () => {
  it('reads LEVEL and COST off the item; a level unsaid is 1, a bad cost none', () => {
    expect(spellOfItem(spell('bolt', { level: 2, cost: 3 }))).toEqual({ level: 2, cost: 3 });
    expect(spellOfItem(spell('bolt', { cost: 0 }))).toEqual({ level: 1, cost: 0 });
    expect(spellOfItem(spell('bolt', { level: 1.5, cost: -1 }))).toEqual({ level: 1, cost: null });
    expect(spellOfItem(spell('bolt', { level: '2', cost: '3' }))).toEqual({ level: 1, cost: null });
    expect(spellOfItem({ ...spell('bolt', {}), values: undefined })).toEqual({ level: 1, cost: null });
  });

  it('a cantrip is free: nothing to pick', () => {
    expect(waysToPay(spell('spark', { level: 0 }), [SLOTS, PACT, MANA])).toEqual({ free: true, ways: [] });
  });

  it('a slot of its level or higher with one left, ONE LEVEL at or above it, its COST in points', () => {
    expect(waysToPay(spell('ward', { level: 1, cost: 7 }), [SLOTS, PACT, MANA])).toEqual({ free: false, ways: [
      { action: { item: 'ward', feature: 'spellcasting', level: 1 }, label: 'SPELL SLOTS · 1ST (3 LEFT)' },
      { action: { item: 'ward', feature: 'spellcasting', level: 3 }, label: 'SPELL SLOTS · 3RD (2 LEFT)' },
      { action: { item: 'ward', feature: 'pact' }, label: 'PACT MAGIC · AT 2ND (1 LEFT)' },
      { action: { item: 'ward', feature: 'mana' }, label: '7 MANA (7 LEFT)' },
    ] });
    // 3rd level: only the 3rd slots; PACT MAGIC at 2nd is too low; a COST past what is left can't pay.
    expect(waysToPay(spell('ball', { level: 3, cost: 8 }), [SLOTS, PACT, MANA]).ways.map((w) => w.label)).toEqual(['SPELL SLOTS · 3RD (2 LEFT)']);
    // No COST: points can't pay; none left of ONE LEVEL, nothing from it.
    expect(waysToPay(spell('ward', { level: 2 }), [MANA, { ...PACT, spent: 2 }]).ways).toEqual([]);
  });
});

describe('the DAMAGE a cast rolls after', () => {
  const SHOWN: ItemsShown = {
    slots: [], list: [spell('bolt', { level: 1, damage: '2d6 FIRE' }), spell('ward', { level: 1 })],
    types: [{ id: 'spells', label: 'SPELLS', one: 'SPELL', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
  };
  const line = (name: string, values?: Record<string, string>): InventoryItem => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type: 'spells', ...(values ? { values } : {}) });

  it('its first DAMAGE with something in it, the line\'s own before the item\'s; none without', () => {
    expect(castDamageColumn(SHOWN, line('Bolt'))).toBe('damage');
    expect(castDamageColumn(SHOWN, line('Ward'))).toBeNull();
    expect(castDamageColumn(SHOWN, line('Ward', { damage: '1d4' }))).toBe('damage');
    expect(castDamageColumn({ ...SHOWN, types: [] }, line('Bolt'))).toBeNull();
    expect(castDamageColumn(undefined, line('Bolt'))).toBeNull();
  });
});

describe('a cast spell\'s HIT (9d6c2)', () => {
  const typed = (columns: { id: string; label: string; kind: string }[], values: Record<string, unknown>): ItemsShown => ({
    slots: [], list: [{ id: 'bolt', label: 'Arc Bolt', needs: 'worn', features: [], type: 'spells', values }],
    types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns } as never],
  });
  const at = (shown: ItemsShown) => castHitColumn(shown, { name: 'Arc Bolt', qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type: 'spells' } as InventoryItem);

  it('a DICE column called HIT, by its id or its name, with something in it', () => {
    expect(at(typed([{ id: 'hit', label: 'HIT', kind: 'dice' }], { hit: '1d20 + 5' }))).toBe('hit');
    expect(at(typed([{ id: 'attack', label: 'Hit', kind: 'dice' }], { attack: '1d20' }))).toBe('attack');
    expect(at(typed([{ id: 'hit', label: 'HIT', kind: 'dice' }], {}))).toBeNull();
  });

  it('another DICE column is no HIT, nor a HIT that is words', () => {
    expect(at(typed([{ id: 'heals', label: 'HEALS', kind: 'dice' }], { heals: '2d4' }))).toBeNull();
    expect(at(typed([{ id: 'heals', label: 'HEALS', kind: 'dice' }, { id: 'hit', label: 'HIT', kind: 'dice' }], { heals: '2d4', hit: '1d20' }))).toBe('hit');
    expect(at(typed([{ id: 'hit', label: 'HIT', kind: 'text' }], { hit: 'melee' }))).toBeNull();
  });
});

describe('each pool\'s HIT and DC on the CASTING band (9d6e3b; approved mockup class-spell-hit, answer 4A)', () => {
  const says = (more: object) => poolLines(poolsWorkedOn({ _worked: { pools: [{ ...SLOTS, ...more }] } }))[0].says;
  it('worked out, with the formula behind it; one alone; as typed where it has no plain sum; none, nothing', () => {
    const worked = { dice: [{ count: 1, sides: 20 }], add: 5 };
    expect(says({ hit: '1d20 + @wits', hit_worked: worked, dc: 13 })).toEqual({ text: 'HIT +5 · DC 13', title: 'To hit: 1d20 + @wits' });
    expect(says({ dc: 13 })).toEqual({ text: 'DC 13' });
    expect(says({ hit: '2d6 + 3', hit_worked: { dice: [{ count: 2, sides: 6 }], add: 3 } })).toMatchObject({ text: 'HIT 2d6+3' });
    expect(says({ hit: '1d20 * 2' })).toMatchObject({ text: 'HIT 1d20 * 2' });
    expect(says({ dc: null, hit_worked: 'x' })).toBeUndefined();
    // Badly formed: as typed, never a crash.
    for (const hit_worked of [{}, { dice: [] }, { dice: 2, add: 1 }]) expect(says({ hit: '1d20', hit_worked })).toMatchObject({ text: 'HIT 1d20' });
  });
});
