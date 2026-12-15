import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import {
  presetPool, newPool, withShape, withPrepares, levelsOf, withNextLevel, withoutLevel, withRefill, withRest, refillWords, withCasting, withPreset, POOL_LIMITS,
  type CastingPool, type PresetId,
} from '../castingPools';

/**
 * A feature's CASTING POOL in the builder (9d2a; approved mockup docs/mockups/magic-pools.html): the presets, sized by the
 * class's level, checked and worked out by the server's own rule; a shape changed, a spell level added or taken away, the
 * refill kept as the server reads it, and said in words.
 */

const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../../../../backend/systemBuilder/definition.js');
const { poolsOf, PICKS_KEY } = require_('../../../../backend/systemBuilder/choices.js');

const RESTS = ['short_rest', 'long_rest', 'end_of_scene', 'end_of_session'];
const withPool = (pool: CastingPool) => ({ format: 1, name: 'Emberfall', choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [
  { id: 'wizard', label: 'Wizard', features: [{ id: 'magic', label: 'Magic', pool }] }] }] });
const at = (id: PresetId, level: number) => poolsOf(withPool(presetPool(id, '@wizard_level', RESTS)), { [PICKS_KEY]: { classes: [{ option: 'wizard', level }] } })[0];

describe('the presets', () => {
  it('every one checks clean on the server', () => {
    for (const id of ['full', 'half', 'pact', 'mana'] as PresetId[]) expect(checkDefinition(withPool(presetPool(id, '@wizard_level', RESTS))).problems).toEqual([]);
  });

  it('FULL CASTER: the slots at each spell level as the class goes up', () => {
    const slots = (level: number) => at('full', level).levels.map((l: { level: number; max: number }) => [l.level, l.max]);
    expect(slots(1)).toEqual([[1, 2]]);
    expect(slots(3)).toEqual([[1, 4], [2, 2]]);
    expect(slots(5)).toEqual([[1, 4], [2, 3], [3, 2]]);
    expect(slots(20)).toEqual([[1, 4], [2, 3], [3, 3], [4, 3], [5, 3], [6, 2], [7, 2], [8, 1], [9, 1]]);
    expect(at('full', 1).refill).toEqual({ rests: ['long_rest'], how: 'all' });
  });

  it('HALF CASTER: none at 1, from level 2, five spell levels at most', () => {
    expect(at('half', 1).levels).toEqual([]);
    expect(at('half', 5).levels.map((l: { max: number }) => l.max)).toEqual([4, 2]);
    expect(at('half', 17).levels.map((l: { max: number }) => l.max)).toEqual([4, 3, 3, 3, 1]);
    expect(at('half', 20).levels.map((l: { max: number }) => l.max)).toEqual([4, 3, 3, 3, 2]);
  });

  it('PACT MAGIC: a few slots, cast at one level that rises, back at a short or a long rest', () => {
    expect([at('pact', 1).max, at('pact', 1).at]).toEqual([1, 1]);
    expect([at('pact', 2).max, at('pact', 2).at]).toEqual([2, 1]);
    expect([at('pact', 11).max, at('pact', 11).at]).toEqual([3, 5]);
    expect([at('pact', 17).max, at('pact', 17).at]).toEqual([4, 5]);
    expect(at('pact', 1).refill.rests).toEqual(['short_rest', 'long_rest']);
  });

  it('MANA: points by the level; a system without a long rest refills at its first', () => {
    expect([at('mana', 3).shape, at('mana', 3).max]).toEqual(['points', 12]);
    expect(presetPool('mana', '@level', ['vigil', 'night']).refill).toEqual({ rests: ['vigil'] });
    expect(presetPool('pact', '@level', ['vigil']).refill).toEqual({ rests: [] });
    expect(newPool('@x', RESTS)).toEqual(presetPool('full', '@x', RESTS));
  });
});

describe('changed in the builder', () => {
  const slots: CastingPool = { name: 'SLOTS', shape: 'level', levels: { 1: '4', 2: '3' }, refill: { rests: ['long_rest'] } };

  it('another shape keeps the name and refill, and starts its size again', () => {
    expect(withShape(slots, 'one')).toEqual({ name: 'SLOTS', shape: 'one', count: '2', at: '1', refill: { rests: ['long_rest'] } });
    expect(withShape(slots, 'points')).toEqual({ name: 'SLOTS', shape: 'points', count: '2', refill: { rests: ['long_rest'] } });
    expect(withShape({ name: 'M', shape: 'points', count: '9' }, 'level')).toEqual({ name: 'M', shape: 'level', levels: { 1: '2' } });
    expect(withShape(slots, 'level')).toBe(slots);
  });

  it('+ SPELL LEVEL adds the next, to the most; × takes one away but never the last', () => {
    expect(withNextLevel(slots).levels).toEqual({ 1: '4', 2: '3', 3: '1' });
    expect(levelsOf({ ...slots, levels: { 10: '1', 2: '1', x: '1' } })).toEqual([2, 10]);
    const full = { ...slots, levels: { [String(POOL_LIMITS.levels)]: '1' } };
    expect(withNextLevel(full)).toBe(full);
    expect(withNextLevel({ name: 'S', shape: 'level' }).levels).toEqual({ 1: '1' });
    expect(withoutLevel(slots, 1).levels).toEqual({ 2: '3' });
    const one = { ...slots, levels: { 1: '4' } };
    expect(withoutLevel(one, 1)).toBe(one);
  });

  it('the refill kept as the server reads it: ALL said by nothing, BY with an amount, no rests no refill', () => {
    expect(withRefill(slots, { how: 'by' }).refill).toEqual({ rests: ['long_rest'], how: 'by', by: '1' });
    expect(withRefill({ ...slots, refill: { how: 'by', by: '1d4' } }, { how: 'half' }).refill).toEqual({ how: 'half' });
    expect(withRefill({ ...slots, refill: { how: 'by', by: '1d4' } }, { how: 'all' })).not.toHaveProperty('refill');
    expect(withRefill(slots, { by: '' , how: 'by' }).refill).toEqual({ rests: ['long_rest'], how: 'by', by: '' });
    expect(withRest(slots, 'short_rest', true).refill).toEqual({ rests: ['long_rest', 'short_rest'] });
    expect(withRest(slots, 'long_rest', true).refill).toEqual({ rests: ['long_rest'] });
    expect(withRest(slots, 'long_rest', false)).not.toHaveProperty('refill');
  });

  it('said in words', () => {
    const rests = [{ id: 'short_rest', label: 'SHORT REST' }, { id: 'long_rest', label: 'LONG REST' }];
    expect(refillWords(slots, rests)).toBe('All back at a LONG REST.');
    expect(refillWords({ ...slots, refill: { rests: ['short_rest', 'long_rest'], how: 'half' } }, rests)).toBe('Half the most (at least 1) back at a SHORT REST or a LONG REST.');
    expect(refillWords({ ...slots, refill: { rests: ['dusk'], how: 'by', by: '1d4' } }, rests)).toBe('1d4 back at a DUSK.');
    expect(refillWords({ ...slots, refill: { rests: ['long_rest'], how: 'by', by: '' } }, rests)).toBe('? back at a LONG REST.');
    expect(refillWords({ name: 'S', shape: 'points', count: '1' }, rests)).toBe('No rest ticked: only the GM\'s REFILL puts it back.');
  });
});

describe('THIS CLASS PREPARES (9d3b1)', () => {
  it('on stores true, off nothing; kept through another shape', () => {
    const slots = presetPool('full', '@wizard_level', ['long_rest']);
    expect(withPrepares(slots, true).prepares).toBe(true);
    expect(withPrepares(withPrepares(slots, true), false)).toEqual(slots);
    expect(withShape(withPrepares(slots, true), 'points').prepares).toBe(true);
    expect(withShape(slots, 'points')).not.toHaveProperty('prepares');
  });
});

describe('SPELL HIT and SAVE DC (9d6e2a; approved mockup class-spell-hit, answer 3A)', () => {
  const slots = presetPool('full', '@wizard_level', ['long_rest']);
  const both = withCasting(slots, { hit: '1d20 + @wizard_level', dc: '8 + @wizard_level' });

  it('written as typed, clean on the server and worked out there; blank stores nothing', () => {
    expect(both).toEqual({ ...slots, hit: '1d20 + @wizard_level', dc: '8 + @wizard_level' });
    expect(checkDefinition(withPool(both)).problems).toEqual([]);
    expect(poolsOf(withPool(both), { [PICKS_KEY]: { classes: [{ option: 'wizard', level: 3 }] } })[0]).toMatchObject({ hit: '1d20 + @wizard_level', dc: 11 });
    expect(withCasting(both, { hit: '  ' })).toEqual({ ...slots, dc: '8 + @wizard_level' });
    expect(withCasting(withCasting(both, { hit: '' }), { dc: '' })).toEqual(slots);
  });

  it('kept, with PREPARES, through another shape and through a preset, which writes the rest over', () => {
    const kept = { hit: both.hit, dc: both.dc, prepares: true };
    expect(withShape(withPrepares(both, true), 'points')).toMatchObject({ shape: 'points', ...kept });
    expect(withPreset(withPrepares(both, true), 'pact', '@wizard_level', RESTS)).toEqual({ ...presetPool('pact', '@wizard_level', RESTS), ...kept });
    // Nothing to keep: the preset alone.
    expect(withPreset(slots, 'mana', '@wizard_level', RESTS)).toEqual(presetPool('mana', '@wizard_level', RESTS));
  });
});
