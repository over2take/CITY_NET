import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import * as S from '../sharedSlots';
import { presetPool, withPreset, withShape } from '../castingPools';
import { poolLines, poolsWorkedOn } from '../casting';
import type { Definition } from '../systemsApi';

// SHARED SPELL SLOTS as logic (approved mockup docs/mockups/shared-slots.html, 2026-12-16), held to the server's own.

const server = createRequire(import.meta.url)('../../../../backend/systemBuilder/sharedSlots.js');
const game = (over: object = {}): Definition => ({ format: 1, name: 'Braid', choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [
  { id: 'mage', label: 'Mage', features: [{ id: 'm', label: 'M', pool: presetPool('full', '@mage_level', ['long_rest']) }] },
  { id: 'paladin', label: 'Paladin', features: [{ id: 'p', label: 'P', pool: { ...presetPool('half', '@paladin_level', ['long_rest']), shares: undefined } }] },
  { id: 'warlock', label: 'Warlock', features: [{ id: 'w', label: 'W', pool: presetPool('pact', '@warlock_level', ['long_rest']) }] },
  { id: 'fighter', label: 'Fighter' },
] }], ...over }) as unknown as Definition;
const said = (def: Definition) => JSON.parse(JSON.stringify(def.shared_slots));
const poolOf = (def: Definition, i: number) => (def.choices as { options: { features?: { pool: Record<string, unknown> }[] }[] }[])[0].options[i].features![0].pool;

describe('the rule', () => {
  it('its table and ways of counting are the server\'s', () => {
    expect(S.FULL).toEqual(server.FULL);
    expect(S.SHARES.map((s) => s.id).sort()).toEqual(Object.keys(server.SHARES).sort());
    expect(S.LIMITS).toEqual(server.LIMITS);
    expect(S.START).toEqual(server.START);
  });

  it('off until switched on; off again, what it says is kept', () => {
    expect(S.sharedOn(game())).toBe(false);
    const on = S.withSharedOn(game(), true);
    expect([S.sharedOn(on), said(on)]).toEqual([true, {}]);
    const named = S.withSharedName(on, 'THE WEAVE');
    const off = S.withSharedOn(named, false);
    expect([S.sharedOn(off), said(off)]).toEqual([false, { name: 'THE WEAVE', on: false }]);
    expect(said(S.withSharedOn(off, true))).toEqual({ name: 'THE WEAVE' });
  });

  it('switched on, a HALF CASTER made before the rule counts half; one changed since, or set, is left', () => {
    const on = S.withSharedOn(game(), true);
    expect([poolOf(on, 0).shares, poolOf(on, 1).shares, poolOf(on, 2).shares]).toEqual([undefined, 'half', undefined]);
    const set = game();
    poolOf(set, 1).shares = 'no';
    expect(poolOf(S.withSharedOn(set, true), 1).shares).toBe('no');
  });

  it('a number of the table changed; blanks at its end left out; as a FULL CASTER\'s, nothing stored', () => {
    const one = S.withSlots(S.withSharedOn(game(), true), 1, 3, 2);
    expect(said(one).slots[0]).toEqual([2, 0, 2]);
    expect(said(one).slots[1]).toEqual([3]);
    expect(said(S.withSlots(one, 1, 3, 0))).toEqual({});
    expect(said(S.withFullTable(one))).toEqual({});
    expect(said(S.withSlots(one, 2, 1, 99)).slots[1]).toEqual([20]);
    // A short table's last row runs to the top.
    expect(S.sharedOf(game({ shared_slots: { slots: [[1], [2, 1]] } })).slots[19]).toEqual([2, 1]);
  });

  it('its rests ticked in the system\'s order; the classes that share, by name', () => {
    const both = S.withSharedRefill(S.withSharedOn(game(), true), 'short_rest', true);
    expect(said(both).refills).toEqual(['short_rest', 'long_rest']);
    expect(said(S.withSharedRefill(S.withSharedRefill(both, 'short_rest', false), 'long_rest', false)).refills).toEqual([]);
    expect(S.sharedRests(both).length).toBeGreaterThan(1);
    expect(S.sharingClasses(game())).toEqual(['MAGE', 'PALADIN']);
    const no = game(); poolOf(no, 0).shares = 'no';
    expect(S.sharingClasses(no)).toEqual(['PALADIN']);
  });
});

describe('a pool\'s SHARES', () => {
  it('ALL is said by nothing; a preset brings its own; another shape starts again', () => {
    const full = presetPool('full', '@mage_level', []);
    expect(S.sharesOf(full)).toBe('all');
    const half = S.withShares(full, 'half_up');
    expect(half.shares).toBe('half_up');
    expect(S.withShares(half, 'all')).not.toHaveProperty('shares');
    expect(withPreset(half, 'full', '@mage_level', []).shares).toBeUndefined();
    expect(withPreset(full, 'half', '@mage_level', []).shares).toBe('half');
    expect(withShape(half, 'points').shares).toBeUndefined();
  });
});

describe('a shared pool on the CASTING band', () => {
  it('one line, each class\'s HIT and DC by its name', () => {
    const pools = poolsWorkedOn({ _worked: { pools: [{ feature: 'm', name: 'SPELL SLOTS', shape: 'level', levels: [{ level: 1, max: 4, spent: 1 }], refill: { rests: [] },
      members: [{ class_name: 'Mage', hit: '1d20 + @wits', hit_worked: { dice: [{ count: 1, sides: 20 }], add: 5 }, dc: 13 }, { class_name: 'Priest', dc: 11 }, { class_name: 'Paladin' }, 'x'] }] } });
    const [line] = poolLines(pools);
    expect(line.says).toEqual({ text: 'MAGE HIT +5 · DC 13 / PRIEST DC 11', title: 'Mage, to hit: 1d20 + @wits' });
    expect(line.parts[0]).toMatchObject({ label: '1ST', left: 3, max: 4 });
  });

  it('a class\'s own as before, no name on it', () => {
    const [line] = poolLines(poolsWorkedOn({ _worked: { pools: [{ feature: 'm', name: 'SLOTS', shape: 'level', levels: [], hit: '1d20 + 5', dc: 13, class_name: 'Mage' }] } }));
    expect(line.says).toEqual({ text: 'HIT 1d20 + 5 · DC 13', title: 'To hit: 1d20 + 5' });
  });
});
