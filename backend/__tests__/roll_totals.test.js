import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

/**
 * SHOW WHAT EACH ROLLS (2026-12-29; approved mockup docs/mockups/features-and-dice.html, part 9): what each stat of a group adds to its
 * one roll, worked out as the roll itself would, on every save, for the sheet to say. Off until the GM turns it on.
 */
const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { rollTotals } = require_('../systemBuilder/rollTotals.js');
const { rollField } = require_('../systemBuilder/tableRolls.js');
const { metaOf } = require_('../systemBuilder/runtime.js');

const GAME = ({ rolls, on = true, ...extra } = {}) => ({
  format: 1, name: 'Tallymoor',
  stats: [
    { id: 'abilities', label: 'ABILITIES', stats: [{ id: 'dex', label: 'Dexterity' }] },
    { id: 'skills', label: 'SKILLS', ...(on ? { rolls: true } : {}), stats: [{ id: 'sneak', label: 'Sneak', tie: 'dex' }, { id: 'lore', label: 'Lore' }] },
  ],
  derived: [{ id: 'dex_mod', formula: 'floor((@dex - 10) / 2)' }],
  rolls: rolls ?? [{ id: 'check', label: 'Check', by: ['skills'], dice: [{ count: '1', sides: 20 }], add: '@this * 2 + @tie_mod' }],
  ...extra,
});
const DATA = { dex: 16, dex_mod: 3, sneak: 2, lore: 1 };

it('a group says true, or nothing', () => {
  expect(checkDefinition(GAME()).problems).toEqual([]);
  const def = GAME();
  def.stats[1].rolls = false;
  expect(checkDefinition(def).problems).toEqual([{ where: 'stats skills, show what each rolls', message: 'true, or left out' }]);
});

describe('what each adds', () => {
  it('as the roll adds it, only for a group that shows it', () => {
    const totals = rollTotals(GAME(), DATA);
    expect(totals).toEqual({ sneak: 7, lore: 2 });
    for (const id of ['sneak', 'lore']) expect(rollField({ definition: GAME(), data: DATA, fieldId: id, rng: () => 0, who: 'WREN' }).result.add).toBe(totals[id]);
    expect(rollTotals(GAME({ on: false }), DATA)).toBeNull();
    expect(rollTotals({}, DATA)).toBeNull();
  });

  it('with what a feature gives, as rolls read it', () => {
    const def = GAME({ choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'scout', label: 'Scout', features: [{ id: 'quiet', label: 'Quiet', modifiers: [{ target: 'sneak', amount: '1' }] }] }] }] });
    expect(rollTotals(def, { ...DATA, _choices: { classes: [{ option: 'scout', level: 1 }] } })).toEqual({ sneak: 9, lore: 2 });
  });

  it('only a stat with one roll, that adds a number to its dice', () => {
    const roll = (over) => ({ id: 'check', label: 'Check', by: ['skills'], dice: [{ count: '1', sides: 20 }], add: '@this', ...over });
    const two = { ...roll({}), id: 'other', label: 'Other', by: ['lore'] };
    expect(rollTotals(GAME({ rolls: [roll({}), two] }), DATA)).toEqual({ sneak: 2 });
    expect(rollTotals(GAME({ rolls: [roll({ read: 'highest' })] }), DATA)).toEqual({ sneak: 2, lore: 1 });
    for (const rolls of [[], [roll({ add: undefined })], [roll({ read: 'count', at: 5 })], [roll({ read: 'symbols' })]]) expect(rollTotals(GAME({ rolls }), DATA)).toBeNull();
    // One that can't be worked out says nothing.
    expect(rollTotals(GAME({ rolls: [roll({ add: '@this +' })] }), DATA)).toEqual({});
  });
});

it('written with every save beside the sheet\'s other numbers', () => {
  const system = (def) => metaOf(def);
  const saved = (def) => { const data = { dex: 16, sneak: 2, lore: 0 }; system(def).recompute(data); return data; };
  expect(saved(GAME())._worked).toEqual({ rolls: { sneak: 7, lore: 0 } });
  expect(saved(GAME({ on: false }))).not.toHaveProperty('_worked');
});
