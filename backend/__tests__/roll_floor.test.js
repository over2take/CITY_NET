/**
 * COUNTS AT LEAST (approved mockup docs/mockups/features-and-dice.html, part 7, 2026-12-28): a feature that makes each die, or the total, of
 * a roll count as at least so much, always or only if; and the log saying both numbers.
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { rollField } = require_('../systemBuilder/tableRolls');
const { makeRoll } = require_('../systemBuilder/rollStyles');
const { floorsOn } = require_('../systemBuilder/rollFloor');
const { choicesShown } = require_('../systemBuilder/choices');
const { previewFormulas } = require_('../systemBuilder/formulaPreview');
const { trySheet } = require_('../systemBuilder/trySheet');
const { readChoicesFile } = require_('../systemBuilder/choicesImport');
const citysys = require_('../systemBuilder/citysys');

const GAME = (changes, more = {}) => ({
  format: 1, name: 'Steadfall', core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'eyes', label: 'Eyes' }, { id: 'sneak', label: 'Sneak' }, { id: 'lore', label: 'Lore' }] }],
  rolls: [
    { id: 'check', label: 'Check', by: ['abilities'], dice: [{ count: '1', sides: 20 }], add: '@this',
      natural: [{ face: 1, label: 'Fumble', critical: 'failure' }],
      changes: [{ id: 'advantage', label: 'Advantage', extra: { dice: 1, keep: 'highest' } }] },
    { id: 'pair', label: 'Pair', by: ['eyes'], dice: [{ count: '2', sides: 6 }], add: '1', against: '12' },
  ],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'scout', label: 'Scout', features: [{ id: 'steady', label: 'Steady', at: 3, changes }] }] }],
  ...more,
});
const TEN = { roll: 'check', least: '10' };
const WREN = { name: 'Wren', eyes: 4, sneak: 7, lore: 0, _choices: { classes: [{ option: 'scout', level: 5 }] } };
/** Dice that show `faces` in turn, each `[face, sides]`. */
const showing = (...faces) => { let i = 0; return () => { const [f, s] = faces[i % faces.length]; i += 1; return (f - 1) / s; }; };
const roll = (changes, fieldId, faces, more = {}, data = WREN) => rollField({ definition: GAME(changes), data, fieldId, rng: showing(...faces), who: 'Wren', ...more });

describe('checked', () => {
  const said = (c) => checkDefinition(GAME([c])).problems.map((p) => `${p.where.split(', ').pop()}: ${p.message}`);
  it('a number or a formula, what of, and when', () => {
    for (const c of [TEN, { ...TEN, of: 'total' }, { ...TEN, least: '@eyes + 5', if: '@this > 0' }]) expect(said(c)).toEqual([]);
    expect(said({ ...TEN, of: 'die' })).toEqual(['of: total, or nothing for each die']);
    expect(said({ ...TEN, change: 'advantage' })).toEqual(['change: Not part of a lowest number']);
    expect(said({ ...TEN, least: '' })).toEqual(['least: Must be formula text']);
    expect(said({ ...TEN, least: '10 +' })).toHaveLength(1);
    expect(said({ ...TEN, if: '' })).toEqual(['if: Must be formula text']);
    expect(said({ ...TEN, if: '1'.repeat(201) })).toEqual(['if: At most 200 characters']);
    expect(said({ ...TEN, roll: 'gone' })).toEqual(['roll: Not one of this system\'s rolls']);
    expect(said({ ...TEN, least: 'has(nobody)' })).toEqual(['least: has(nobody): no option or feature is called that']);
    expect(said({ ...TEN, if: 'has(nobody)' })).toEqual(['if: has(nobody): no option or feature is called that']);
  });
  it('a change its player picks, as before', () => {
    expect(said({ roll: 'check', change: 'advantage' })).toEqual([]);
    expect(said({ roll: 'check', change: 'push' })).toEqual(['change: Not one of that roll\'s changes']);
    expect(said({ roll: 'check' })).toEqual(['change: Not one of that roll\'s changes']);
    expect(said({ roll: 'gone', change: 'advantage' })).toEqual(['roll: Not one of this system\'s rolls']);
    expect(said({ roll: 'check', change: 'advantage', of: 'total' })).toEqual(['of: Not part of a change']);
    expect(said('check')).toEqual(['change 1: Must name a roll and one of its changes']);
  });
});

describe('each die', () => {
  it('a 4 counts as 10, both said, and the tray shows the 4; one over it is as it fell', () => {
    const low = roll([TEN], 'sneak', [[4, 20]]);
    expect(low.historyText).toBe('Wren rolled Check (Sneak) [4 → 10 + 7 = 17]');
    expect(low.total).toBe(17);
    expect(low.results).toEqual({ 20: [4] });
    expect(roll([TEN], 'sneak', [[10, 20]]).historyText).toBe('Wren rolled Check (Sneak) [10 + 7 = 17]');
    expect(roll([TEN], 'lore', [[4, 20]]).historyText).toBe('Wren rolled Check (Lore) [4 → 10]');
  });
  it('what it counts as is what everything after reads: a 1 is no fumble', () => {
    expect(roll([], 'sneak', [[1, 20]]).historyText).toBe('Wren rolled Check (Sneak) [1 + 7 = 8] — FUMBLE');
    expect(roll([TEN], 'sneak', [[1, 20]]).historyText).toBe('Wren rolled Check (Sneak) [1 → 10 + 7 = 17]');
  });
  it('with a change picked, each of its dice', () => {
    expect(roll([TEN], 'sneak', [[4, 20], [12, 20]], { chosen: ['advantage'] }).historyText).toBe('Wren rolled Check (Sneak) (Advantage) [(4 → 10 dropped, 12) | 12 + 7 = 19]');
  });
  it('several dice, never more than the highest face', () => {
    const made = roll([{ roll: 'pair', least: '10' }], 'eyes', [[2, 6], [6, 6]], { rollId: 'pair' });
    expect(made.historyText).toBe('Wren rolled Pair (Eyes) [(2 → 6, 6) | 12 + 1 = 13] — vs 12: SUCCESS');
    expect(made.results).toEqual({ 6: [2, 6] });
  });
  it('one taken away as it fell, and one that exploded raised too', () => {
    const made = (faces, explode) => makeRoll({ id: 'x', dice: [{ count: '1', sides: 10 }], explode }, Number, showing(...faces), [], [], { floors: { die: 5, total: null } });
    expect(made([[1, 10], [3, 10]], { on: 10, low: 1, once: true }).groups[0].faces).toEqual([{ value: 5, was: 1, kept: true }, { value: 3, kept: true, extra: true, minus: true }]);
    expect(made([[10, 10], [3, 10]], { on: 10, once: true }).total).toBe(15);
  });
  it('a die of the game\'s own: its number, not a face with none, the tray showing where it fell', () => {
    const def = { ...GAME([{ roll: 'fate', least: '2' }]), dice: [{ id: 'omen', name: 'Omen', faces: [{ n: 1 }, { n: 3 }, {}] }] };
    def.rolls = [...def.rolls, { id: 'fate', label: 'Fate', by: ['eyes'], dice: [{ count: '2', die: 'omen' }] }];
    expect(checkDefinition(def).problems).toEqual([]);
    const made = rollField({ definition: def, data: WREN, fieldId: 'eyes', rollId: 'fate', rng: showing([1, 3], [3, 3]), who: 'Wren' });
    expect(made.historyText).toBe('Wren rolled Fate (Eyes) [(1 → 2, ·) = 2]');
    expect(made.results).toEqual({ Omen: ['1', '·'] });
  });
});

describe('the total', () => {
  const FIFTEEN = { roll: 'check', least: '15', of: 'total' };
  it('never less, both said, and one over it as it came', () => {
    const low = roll([FIFTEEN], 'sneak', [[4, 20]]);
    expect(low.historyText).toBe('Wren rolled Check (Sneak) [4 + 7 = 11 → 15]');
    expect(low.total).toBe(15);
    expect(roll([FIFTEEN], 'sneak', [[9, 20]]).historyText).toBe('Wren rolled Check (Sneak) [9 + 7 = 16]');
    expect(roll([FIFTEEN], 'lore', [[4, 20]]).historyText).toBe('Wren rolled Check (Lore) [4 → 15]');
  });
  it('before a target is met, conditions and all', () => {
    const made = roll([{ roll: 'pair', least: '12', of: 'total' }], 'eyes', [[1, 6], [1, 6]], { rollId: 'pair', conditions: [{ id: 'hurt', short: 'HURT', modifiers: [{ target: 'all_rolls', amount: -1 }] }] });
    expect(made.historyText).toMatch(/^Wren rolled Pair \(Eyes\) \[\(1, 1\) \| 2 \+ 1( - 1 \(HURT\))? = [23] → 12\] — vs 12: SUCCESS$/);
  });
  it('with each die too: the die first', () => {
    expect(roll([TEN, { roll: 'check', least: '20', of: 'total' }], 'sneak', [[4, 20]]).historyText).toBe('Wren rolled Check (Sneak) [4 → 10 + 7 = 17 → 20]');
    expect(roll([{ roll: 'check', change: 'advantage' }, TEN], 'sneak', [[4, 20]]).total).toBe(17);
    expect(roll([TEN, FIFTEEN], 'lore', [[4, 20]]).historyText).toBe('Wren rolled Check (Lore) [4 → 10 = 10 → 15]');
  });
});

describe('whose it is, and when', () => {
  it('only a character with the feature, at its level, on its roll', () => {
    const plain = 'Wren rolled Check (Sneak) [4 + 7 = 11]';
    expect(roll([TEN], 'sneak', [[4, 20]], {}, { ...WREN, _choices: { classes: [{ option: 'scout', level: 2 }] } }).historyText).toBe(plain);
    expect(roll([TEN], 'sneak', [[4, 20]], {}, { ...WREN, _choices: {} }).historyText).toBe(plain);
    expect(roll([{ roll: 'pair', least: '10' }], 'sneak', [[4, 20]]).historyText).toBe(plain);
  });
  it('ONLY IF reads the stat rolled: one with something in it', () => {
    const trained = [{ ...TEN, if: '@this > 0' }];
    expect(roll(trained, 'sneak', [[4, 20]]).total).toBe(17);
    expect(roll(trained, 'lore', [[4, 20]]).historyText).toBe('Wren rolled Check (Lore) [4]');
  });
  it('a formula of the sheet\'s, rounded down; the higher of two', () => {
    expect(roll([{ ...TEN, least: '@eyes * 1.4' }], 'lore', [[2, 20]]).total).toBe(5);
    const read = (t) => ({ '3': 3, '9': 9, '6': 6, no: 0 }[t]);
    const has = (...c) => [{ changes: c }, {}, { changes: [{ roll: 'check', change: 'advantage' }] }];
    expect(floorsOn(has({ roll: 'check', least: '3' }, { roll: 'check', least: '9' }, { roll: 'check', least: '6' }), 'check', read)).toEqual({ die: 9, total: null });
    expect(floorsOn(has({ roll: 'check', least: '9', if: 'no' }, { roll: 'check', least: '6', of: 'total' }), 'check', read)).toEqual({ die: null, total: 6 });
    expect(floorsOn(has(), 'check', read)).toEqual({ die: null, total: null });
  });
  it('an item\'s while it is worn, and in TRY IT as at the table', () => {
    const def = GAME([], { items: { list: [{ id: 'boots', label: 'Soft Boots', needs: 'worn', features: [{ id: 'hush', label: 'Hush', changes: [TEN] }] }] } });
    expect(checkDefinition(def).problems).toEqual([]);
    const line = (worn) => ({ ...WREN, inventory: JSON.stringify([{ name: 'Soft Boots', qty: 1, carry: 'readied' }]), _worn: { boots: { worn } } });
    const total = (data) => rollField({ definition: def, data, fieldId: 'sneak', rng: showing([4, 20]), who: 'Wren' }).total;
    expect([total(line(true)), total(line(false))]).toEqual([17, 11]);
    const tried = trySheet(GAME([TEN]), { sheet: WREN, conditions: [], action: { act: 'roll', fieldId: 'sneak' } }, { rng: showing([4, 20]) });
    expect(JSON.stringify(tried)).toContain('4 → 10 + 7 = 17');
  });
});

describe('said, and carried', () => {
  it('the sheet says it in the game\'s words', () => {
    const def = GAME([TEN, { roll: 'pair', least: '@eyes', of: 'total', if: '@sneak > 0' }, { roll: 'check', change: 'advantage' }]);
    expect(choicesShown(def)[0].options[0].features[0].changes).toEqual(['Each die at least 10 on Check', 'At least EYES on Pair if SNEAK > 0', 'Advantage on Check']);
  });
  it('its boxes read the stat rolled', () => {
    expect(previewFormulas(GAME([TEN]), [{ text: '@this > 0', kind: 'add', roll: 'check' }])[0]).toMatchObject({ ok: true, rolling: 'Eyes' });
  });
  it('kept by the CHOICES file and the system\'s own', () => {
    const def = GAME([{ ...TEN, of: 'total', if: '@this > 0' }]);
    const read = readChoicesFile(def, 'classes', '[features]\noption,feature,words\nScout,Steady,Never slips');
    expect(read.ok).toBe(true);
    expect(read.list.options[0].features[0]).toMatchObject({ text: 'Never slips', changes: [{ ...TEN, of: 'total', if: '@this > 0' }] });
    expect(citysys.readFile(citysys.fileText(citysys.buildFile({ definition: def, version: 1, origin: 'sys_1' }))).file.definition.choices).toEqual(def.choices);
  });
});
