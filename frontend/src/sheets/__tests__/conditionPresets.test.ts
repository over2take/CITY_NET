import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { presetFor, PRESETS } from '../conditionPresets';
import { withCondition } from '../conditions';
import type { Definition } from '../systemsApi';

/**
 * A condition's NUMBER from a preset (8d2b; approved mockup docs/mockups/condition-number.html): EXHAUSTION (D&D 5E 2014, 2024),
 * FRIGHTENED, CLUMSY and DRAINED (PF2E), fitted to the system, saying what it couldn't place. Held to the server's checks.
 */
const require_ = createRequire(import.meta.url);
const server = require_('../../../../backend/systemBuilder/conditions.js');
const { checkDefinition } = require_('../../../../backend/systemBuilder/definition.js');

const FULL: Definition = {
  format: 1, name: 'Full',
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'dex', label: 'Dexterity' }, { id: 'walk', label: 'Speed' }, { id: 'level', label: 'Level' }] }],
  derived: [{ id: 'hp_max', label: 'Max HP', formula: '10 + @level' }],
  conditions: { dead: { name: 'Dead' } },
};
const BARE: Definition = { format: 1, name: 'Bare', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }] };
const into = (def: Definition, preset: Parameters<typeof presetFor>[2], id = 'exhausted') => {
  const made = presetFor(def, id, preset);
  return { ...made, def: withCondition(def, id, made.patch) };
};
const number = (def: Definition, id: string) => server.conditionsOf(def).find((c: { id: string }) => c.id === id);

describe('the presets', () => {
  it('five, as the mockup lists them', () => {
    expect(PRESETS.map((p) => p.label)).toEqual(['EXHAUSTION (D&D 5E 2014)', 'EXHAUSTION (D&D 5E 2024)', 'FRIGHTENED (PF2E)', 'CLUMSY (PF2E)', 'DRAINED (PF2E)']);
  });

  it('EXHAUSTION 2014: 1 to 6, the system\'s DEAD at 6, lowered by a long rest, the six steps; its modifiers left as they were', () => {
    const r = into({ ...FULL, conditions: { ...FULL.conditions as object, exhausted: { modifiers: [{ target: 'dex', amount: -1 }] } } } as Definition, 'exhaustion_2014');
    expect(r.missing).toEqual([]);
    expect(r.patch).toEqual({ name: 'Exhaustion', short: 'EXH', ends: 'number', number: {
      most: 6, at_most: { condition: 'dead' }, rest: { at: ['long_rest'], by: 1 },
      steps: ['Disadvantage on ability checks.', 'Speed halved.', 'Disadvantage on attack rolls and saving throws.', 'Hit point maximum halved.', 'Speed reduced to 0.', 'Death.'],
    } });
    expect(checkDefinition(r.def).problems).toEqual([]);
    expect(number(r.def, 'exhausted')).toMatchObject({ name: 'Exhaustion', modifiers: [{ target: 'dex', amount: -1 }], number: { start: 1, most: 6, again: 'adds' } });
  });

  it('EXHAUSTION 2024: −2 × @value on all rolls, the system\'s Speed −5 × @value', () => {
    const r = into(FULL, 'exhaustion_2024');
    expect(r.missing).toEqual([]);
    expect(r.patch.modifiers).toEqual([{ target: 'all_rolls', amount: '-2 * @value' }, { target: 'walk', amount: '-5 * @value' }]);
    // Its Speed modifier made: APPLIED, so the sheet's Speed follows it.
    expect(r.patch.applied).toBe(true);
    expect(number(r.def, 'exhausted').applied).toBe(true);
    expect(r.patch.number).not.toHaveProperty('steps');
    expect(checkDefinition(r.def).problems).toEqual([]);
  });

  it('FRIGHTENED, CLUMSY, DRAINED: 1 to 4, keeping the higher; lowered at the end of the turn, by nothing, by a long rest', () => {
    const f = into(FULL, 'frightened', 'frightened');
    // ALL ROLLS alone reaches every roll: left as it was.
    expect(f.patch).toEqual({ name: 'Frightened', short: 'FRI', ends: 'number', number: { most: 4, again: 'higher', turn: { by: 1 } }, modifiers: [{ target: 'all_rolls', amount: '-@value' }] });
    const c = into(FULL, 'clumsy', 'clumsy_x');
    expect(c.patch).toEqual({ name: 'Clumsy', short: 'CLU', ends: 'number', number: { most: 4, again: 'higher' }, modifiers: [{ target: 'dex', amount: '-@value' }], applied: true });
    const d = into(FULL, 'drained', 'drained_x');
    expect(d.patch).toEqual({ name: 'Drained', short: 'DRN', ends: 'number', number: { most: 4, again: 'higher', rest: { at: ['long_rest'], by: 1 } }, modifiers: [{ target: 'hp_max', amount: '-@value * @level' }], applied: true });
    for (const r of [f, c, d]) { expect(r.missing).toEqual([]); expect(checkDefinition(r.def).problems).toEqual([]); }
  });

  it('a system without what it changes: the rest made, what it can\'t place said; DEAD as words; the server still agrees', () => {
    const e = into(BARE, 'exhaustion_2024');
    expect(e.patch.number).toMatchObject({ at_most: { words: 'Death.' } });
    expect(e.patch.modifiers).toEqual([{ target: 'all_rolls', amount: '-2 * @value' }]);
    expect(e.missing).toEqual(['SPEED −5 × @value: no Speed in this system']);
    expect(e.patch).not.toHaveProperty('applied');
    const c = into(BARE, 'clumsy', 'clumsy_x');
    expect(c.patch).not.toHaveProperty('modifiers');
    expect(c.patch).not.toHaveProperty('applied');
    expect(c.missing).toEqual(['DEXTERITY −@value: no Dexterity in this system']);
    expect(into(BARE, 'drained', 'drained_x').missing).toEqual(['MAX HP −@value × @level: no Max HP stat or formula in this system']);
    const noLevel = { ...FULL, stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'dex', label: 'Dexterity' }] }], derived: [{ id: 'hp_max', label: 'Max HP', formula: '10' }] } as Definition;
    expect(into(noLevel, 'drained', 'drained_x').missing).toEqual(['MAX HP −@value × @level: no LEVEL in this system']);
    for (const r of [e, c]) expect(checkDefinition(r.def).problems).toEqual([]);
    // Found by its id where its name says otherwise.
    const paced = { ...BARE, stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'speed', label: 'Pace' }] }] } as Definition;
    expect(into(paced, 'exhaustion_2024').patch.modifiers).toEqual([{ target: 'all_rolls', amount: '-2 * @value' }, { target: 'speed', amount: '-5 * @value' }]);
  });

  it('the rest: LONG REST where on, else the first rest on; none on, said', () => {
    const noLong = { ...FULL, rests: { long_rest: { on: false } } } as Definition;
    expect(into(noLong, 'exhaustion_2014').patch.number).toMatchObject({ rest: { at: ['short_rest'], by: 1 } });
    const none = { ...FULL, rests: { short_rest: { on: false }, long_rest: { on: false }, end_of_scene: { on: false }, end_of_session: { on: false } } } as Definition;
    const r = into(none, 'drained', 'drained_x');
    expect(r.patch.number).not.toHaveProperty('rest');
    expect(r.missing).toEqual(['a rest to lower it: none is on']);
    // DEAD named so, though not its id; never the condition itself.
    expect(into({ ...FULL, conditions: { gone: { name: ' dead ' } } } as Definition, 'exhaustion_2014').patch.number).toMatchObject({ at_most: { condition: 'gone' } });
    expect(into(FULL, 'exhaustion_2014', 'dead').patch.number).toMatchObject({ at_most: { words: 'Death.' } });
  });
});
