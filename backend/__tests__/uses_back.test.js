import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

/**
 * GIVES BACK, on a feature's uses (2026-12-29; approved mockup docs/mockups/features-and-dice.html, part 9): all of them at the rest
 * that refills them, as ever, or only an amount, with dice in it. What a game may say, a rest and its preview, what the sheet is told,
 * and the `back` column of a list's and the items' files.
 */
const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { usesOf, choicesShown } = require_('../systemBuilder/choices.js');
const { restOn, restLine } = require_('../systemBuilder/resting.js');
const { readChoicesFile } = require_('../systemBuilder/choicesImport.js');
const { readItemsFile } = require_('../systemBuilder/itemsImport.js');

const GAME = (uses, extra = {}) => ({
  format: 1, name: 'Wandmoor', core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wit', label: 'Wit' }] }],
  rests: { long_rest: { counts_as: ['short_rest'] } },
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage', features: [{ id: 'spark', label: 'Spark', uses }] }] }],
  items: { list: [{ id: 'wand', label: 'Wand', needs: 'carried', features: [{ id: 'fear', label: 'Fear', uses: { count: '7', refill: 'long_rest', back: '1d6 + 1' } }] }] },
  ...extra,
});
const DEF = GAME({ count: '5', refill: 'short_rest', back: '@wit' });
const at = (uses) => checkDefinition(GAME(uses)).problems.map((p) => `${p.where}: ${p.message}`);
const SHEET = (used, wit = 2) => ({ wit, _choices: { classes: [{ option: 'mage', level: 1 }] }, _uses: used, inventory: JSON.stringify([{ name: 'Wand', qty: 1, carry: 'stowed' }]) });
const rest = (sheet, restId = 'long_rest', rng = null, definition = DEF) => restOn({ definition, restId, sheet, rng });
/** A d6 showing `face`. */
const showing = (face) => () => (face - 1) / 6 + 1e-9;

describe('what a game may say', () => {
  it('an amount, dice and all, where a rest refills them', () => {
    expect(checkDefinition(DEF).problems).toEqual([]);
    expect(at({ count: '5', refill: 'long_rest' })).toEqual([]);
    expect(at({ count: '5', back: '1' })).toEqual([expect.stringMatching(/uses, gives back: Only where a rest refills them$/)]);
    for (const back of ['', '  ', 4, null]) expect(at({ count: '5', refill: 'long_rest', back }), String(back)).toEqual([expect.stringMatching(/gives back: How many come back, or leave it out for all of them$/)]);
    expect(at({ count: '5', refill: 'long_rest', back: '@nope' })).toEqual([expect.stringMatching(/gives back: @nope: no stat or formula is called that$/)]);
    expect(at({ count: '5', refill: 'long_rest', back: '1d6 +' })).toHaveLength(1);
    expect(at({ count: '5', refill: 'long_rest', back: '1'.repeat(201) })).toEqual([expect.stringMatching(/At most 200 characters$/)]);
  });
});

describe('a rest', () => {
  it('gives back what it says, rolled, never past the most; and all of them where it says nothing', () => {
    const r = rest(SHEET({ fear: 5, spark: 4 }), 'long_rest', showing(3));
    expect(r.sheetPatch._uses).toEqual({ fear: 1, spark: 2 });
    expect(r.changes.map((c) => [c.label, c.from, c.to])).toEqual([['Spark uses', 1, 3], ['Fear uses', 2, 6]]);
    expect(restLine(DEF, 'Long rest', 'WREN', r)).toBe('LONG REST · WREN: Spark uses 1 → 3, Fear uses 2 → 6; rolled 1d6 + 1 = 4 (1d6: 3)');
    expect(rest(SHEET({ fear: 2 }), 'long_rest', showing(6)).sheetPatch._uses).toEqual({ fear: 0 });
    // A short one: only what it refills.
    expect(rest(SHEET({ fear: 5, spark: 4 }), 'short_rest', showing(3)).sheetPatch._uses).toEqual({ fear: 5, spark: 2 });
    expect(rest(SHEET({ spark: 4 }), 'long_rest', showing(1), GAME({ count: '5', refill: 'short_rest' })).sheetPatch._uses).toEqual({ spark: 0 });
  });

  it('gives none for an amount of 0 or less, half a one rounded as any amount is', () => {
    expect(rest(SHEET({ spark: 4 }, -3), 'short_rest', showing(1)).changes).toEqual([]);
    expect(rest(SHEET({ spark: 4 }, 3), 'short_rest', showing(1), GAME({ count: '5', refill: 'short_rest', back: '@wit / 2' })).sheetPatch._uses).toEqual({ spark: 2 });
  });

  it('a preview waits on its dice, and knows what has none', () => {
    const r = rest(SHEET({ fear: 5, spark: 4 }));
    expect(r.changes).toEqual([{ what: 'uses:spark', label: 'Spark uses', from: 1, to: 3 }, { what: 'uses:fear', label: 'Fear uses', from: 2, to: null, pending: ['1d6 + 1'] }]);
    expect(r.sheetPatch._uses).toEqual({ fear: 5, spark: 2 });
  });
});

it('the sheet is told, by the names of what it reads', () => {
  expect(choicesShown(DEF)[0].options[0].features[0].uses).toEqual({ refill: 'Short rest', back: 'WIT' });
  expect(choicesShown(GAME({ count: '5', refill: 'short_rest' }))[0].options[0].features[0].uses).toEqual({ refill: 'Short rest' });
  expect(usesOf(DEF, SHEET({ fear: 1 })).map((u) => [u.feature.id, u.back])).toEqual([['spark', '@wit'], ['fear', '1d6 + 1']]);
});

describe('the files', () => {
  const HEAD = 'option, feature, uses, refill, back';
  const read = (...lines) => readChoicesFile(DEF, 'classes', ['[features]', HEAD, ...lines].join('\n'));
  const spark = (r) => r.list.options[0].features[0].uses;

  it('a list: kept where the file says nothing, changed, cleared, and gone with its rest', () => {
    expect(readChoicesFile(DEF, 'classes', '[features]\noption, feature, uses, refill\nMage, Spark, 5, Short rest').changes).toBe(0);
    expect([read('Mage, Spark, , , ').changes, read('Mage, Spark, , , @wit').changes]).toEqual([0, 0]);
    const changed = read('Mage, Spark, , , 1d4');
    expect([spark(changed), changed.changed.features[0].parts]).toEqual([{ count: '5', refill: 'short_rest', back: '1d4' }, [{ part: 'back', from: '@wit', to: '1d4' }]]);
    const cleared = read('Mage, Spark, , , -');
    expect([spark(cleared), cleared.changed.features[0].parts]).toEqual([{ count: '5', refill: 'short_rest' }, [{ part: 'back', from: '@wit', to: '' }]]);
    expect(spark(read('Mage, Spark, , -, '))).toEqual({ count: '5' });
  });

  it('a list: a new feature\'s, and what is refused, by line', () => {
    const r = read('Mage, Glow, 3, Long rest, 1d4', 'Mage, Dim, 3, Long rest, -', 'Mage, Hum, 3, , 1', 'Mage, Buzz, 3, Long rest, @nope', 'Mage, Spark, , , 1d', 'Mage, Spark, , -, 2');
    expect(r.list.options[0].features.map((f) => [f.id, f.uses])).toEqual([['spark', DEF.choices[0].options[0].features[0].uses],
      ['glow', { count: '3', refill: 'long_rest', back: '1d4' }], ['dim', { count: '3', refill: 'long_rest' }]]);
    expect(r.skipped.map((s) => [s.line, s.message])).toEqual([[5, 'Hum: back needs a refill'], [6, 'Buzz: back: @nope: no stat or formula is called that'],
      [7, expect.stringMatching(/^Spark: back: /)], [8, 'Spark: back needs a refill']]);
  });

  it('the items, the same', () => {
    const items = (...lines) => readItemsFile(DEF, ['[features]', 'item, feature, uses, refill, back', ...lines].join('\n'));
    const fear = (r) => r.items.list[0].features[0].uses;
    expect([items('Wand, Fear, , , ').changes, items('Wand, Fear, , , 1d6 + 1').changes]).toEqual([0, 0]);
    const changed = items('Wand, Fear, , , 2');
    expect([fear(changed), changed.changed.features[0].parts]).toEqual([{ count: '7', refill: 'long_rest', back: '2' }, [{ part: 'back', from: '1d6 + 1', to: '2' }]]);
    expect(fear(items('Wand, Fear, , , -'))).toEqual({ count: '7', refill: 'long_rest' });
    const r = items('Wand, Light, 3, Long rest, 1d4', 'Wand, Dark, 3, , 1', 'Wand, Fear, , , @nope');
    expect(r.items.list[0].features[1]).toMatchObject({ label: 'Light', uses: { count: '3', refill: 'long_rest', back: '1d4' } });
    expect(r.skipped.map((s) => s.message)).toEqual(['Dark: back needs a refill', 'Fear: back: @nope: no stat or formula is called that']);
  });
});

describe('ALSO AT, another rest that gives some back (2026-12-29)', () => {
  const ALSO = (also, more = {}) => ({ count: '5', refill: 'long_rest', ...more, also });
  it('another of the game\'s rests, all or an amount', () => {
    expect(at(ALSO({ rest: 'short_rest' }))).toEqual([]);
    expect(at(ALSO({ rest: 'short_rest', back: '1' }))).toEqual([]);
    expect(at({ count: '5', also: { rest: 'short_rest' } })).toEqual([expect.stringMatching(/Only where a rest refills them$/)]);
    expect(at(ALSO({ rest: 'long_rest' }))).toEqual([expect.stringMatching(/rest: Another rest than the one that refills them$/)]);
    expect(at(ALSO({ rest: 'nap' }))).toEqual([expect.stringMatching(/rest: Not one of this system's rests$/)]);
    expect(at(ALSO('short_rest'))).toEqual([expect.stringMatching(/Must say which rest$/)]);
    expect(at(ALSO({ rest: 'short_rest', back: '@nope' }))).toHaveLength(1);
  });
  it('one back at a short rest, all of them at a long one, though that counts as both', () => {
    const def = GAME(ALSO({ rest: 'short_rest', back: '1' }));
    const left = (restId, used) => { const r = rest(SHEET({ spark: used }), restId, null, def); return r.sheetPatch._uses?.spark ?? used; };
    expect(left('short_rest', 4)).toBe(3);
    expect(left('long_rest', 4)).toBe(0);
    expect(left('short_rest', 0)).toBe(0);
  });
  it('the sheet is told it by the rest\'s name', () => {
    const feature = (uses) => choicesShown(GAME(uses))[0].options[0].features[0].uses;
    expect(feature(ALSO({ rest: 'short_rest', back: '1' })).also).toEqual({ rest: 'Short rest', back: '1' });
    expect(feature(ALSO(undefined))).not.toHaveProperty('also');
  });
  it('a list\'s file: set, changed, cleared with -, left alone, and refused', () => {
    const def = GAME(ALSO({ rest: 'short_rest', back: '1' }));
    const read = (cells, from = def) => readChoicesFile(from, 'classes', `[features]\noption, feature, level, uses, refill, also, also back\nMage, Spark, 1, 5, Long Rest, ${cells}\n`);
    const uses = (cells, from) => read(cells, from).list.options[0].features[0].uses;
    expect(uses(', ').also).toEqual({ rest: 'short_rest', back: '1' });
    expect(uses('Short Rest, 2').also).toEqual({ rest: 'short_rest', back: '2' });
    expect(uses('Short Rest, -').also).toEqual({ rest: 'short_rest' });
    expect(uses('-, ')).not.toHaveProperty('also');
    expect(uses('Short Rest, 1d4', GAME({ count: '5', refill: 'long_rest' })).also).toEqual({ rest: 'short_rest', back: '1d4' });
    for (const bad of ['Nap, 1', 'Long Rest, 1', '-, 1', 'Short Rest, @nope']) expect(read(bad).skipped, bad).toHaveLength(1);
  });
  it('the items\' file, the same', () => {
    const r = readItemsFile(DEF, '[features]\nitem, feature, uses, refill, back, also, also back\nWand, Fear, 7, Long Rest, 1d6 + 1, Short Rest, 1\n');
    expect(r.items.list[0].features[0].uses).toEqual({ count: '7', refill: 'long_rest', back: '1d6 + 1', also: { rest: 'short_rest', back: '1' } });
  });
});
