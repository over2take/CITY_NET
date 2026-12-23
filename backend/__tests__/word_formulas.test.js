import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'module';
import { makeTestDb, run } from './helpers/testDb.js';

/**
 * Numbers in words (2026-12-22; approved mockup docs/mockups/actions-tab.html, section 5): a {formula} in the WORDS of an item, a
 * feature, an improvement, a move or a character's own gear line, worked out on whoever reads it.
 */

const require_ = createRequire(import.meta.url);
const { LIMITS, formulasIn, wordsWorked, readWords } = require_('../systemBuilder/wordFormulas');
const { checkDefinition } = require_('../systemBuilder/definition');
const runtime = require_('../systemBuilder/runtime');
const { giveItem, ITEMS_CATALOGUE } = require_('../sheets/giving');

const BEAMS = 'if(@level >= 5, 2, 1)';
const GAME = {
  format: 1, name: 'Wordwell',
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
  derived: [{ id: 'wits_mod', formula: 'floor((@wits - 10) / 2)' }],
  core: { advancement: ['milestone'] },
  levels: { improvements: [{ id: 'asi', label: 'Improvement', text: 'Take {1 + 1} points.', increase: { points: 2, most: 2, stats: 'abilities' } }] },
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage', improvements: { asi: [4] }, features: [
    { id: 'ward', label: 'Ward', text: 'Holds { @mage_level * 5 } hurt.' }, { id: 'deep', label: 'Deep Ward', at: 3, text: 'Holds {@mage_level * 10} hurt, {@wits_mod} more.' }] }] }],
  moves: { list: [{ id: 'dash', label: 'DASH', text: 'Move {6 + @wits_mod} squares.' }] },
  items: { slots: [], types: [{ id: 'gear', label: 'GEAR', one: 'Gear', columns: [] }], list: [
    { id: 'ray', label: 'Force Ray', type: 'gear', needs: 'carried', description: `You fire {${BEAMS}} beams.`, features: [{ id: 'hum', label: 'Hum', text: 'Heard {@level * 3} m away.' }] },
    { id: 'odd', label: 'Odd Box', type: 'gear', needs: 'carried', description: 'A slip {@levl +} and {} and {just words}.' }] },
};
const mage = (level, more = {}) => ({ wits: 14, wits_mod: 2, _choices: { classes: [{ option: 'mage', level }] }, ...more });

describe('the formulas in words', () => {
  it('between braces, trimmed, in order; empty braces, or none, no formula', () => {
    expect(formulasIn(`You fire {${BEAMS}} beams, { @wits } feet.`)).toEqual([BEAMS, '@wits']);
    expect([formulasIn('No braces.'), formulasIn('{} { }'), formulasIn(undefined), formulasIn(5)]).toEqual([[], [], [], []]);
  });

  it('a name the game hasn\'t got, or a has() of nothing in it, is left as typed, never read as 0', () => {
    const text = '{@lvl} {@wits_mdo + 2} {has(nothing)} {has(ward)} {@level}';
    expect(readWords(GAME, mage(3), text)).toBe('{@lvl} {@wits_mdo + 2} {has(nothing)} 1 3');
    const slips = { ...GAME, moves: { list: [{ id: 'dash', label: 'DASH', text }] } };
    expect(Object.keys(wordsWorked(slips, mage(3)))).not.toEqual(expect.arrayContaining(['@lvl']));
    expect(wordsWorked(slips, mage(3))).toMatchObject({ '@level': 3, 'has(ward)': 1 });
  });

  it('never a problem for publishing, a slip too', () => {
    expect(checkDefinition(GAME).problems).toEqual([]);
  });

  it('an item\'s, its features\', a pick\'s, an improvement\'s and a move\'s, worked out on the character; a slip left out', () => {
    expect(wordsWorked(GAME, mage(1))).toEqual({ [BEAMS]: 1, '@level * 3': 3, '@mage_level * 5': 5, '@mage_level * 10': 10, '@wits_mod': 2, '1 + 1': 2, '6 + @wits_mod': 8 });
    expect(wordsWorked(GAME, mage(6))).toMatchObject({ [BEAMS]: 2, '@mage_level * 5': 30 });
  });

  it('their own line\'s words too, first of all; a game with none, null; no more than the limit', () => {
    const inventory = JSON.stringify([{ name: 'Old Ray', description: 'Hums {@wits - 4} times.' }, { name: 'Rope' }]);
    expect(wordsWorked(GAME, mage(1, { inventory }))['@wits - 4']).toBe(10);
    expect(wordsWorked({ format: 1, name: 'Plain' }, { inventory: 'not { json' })).toBeNull();
    expect(wordsWorked({ format: 1, name: 'Slips', moves: { list: [{ id: 'a', text: 'A {slip}.' }] } }, {})).toBeNull();
    const many = Array.from({ length: LIMITS.formulas + 5 }, (_, i) => ({ id: `m${i}`, text: `{${i} + 0}` }));
    const worked = wordsWorked({ format: 1, name: 'Many', moves: { list: many } }, { inventory: JSON.stringify([{ name: 'Mine', description: '{7 * 7}' }]) });
    expect([Object.keys(worked).length, worked['7 * 7']]).toEqual([LIMITS.formulas, 49]);
  });

  it('read by the server itself: each its number, a slip as typed, two places at most, a proper minus', () => {
    expect(readWords(GAME, mage(6), `You fire {${BEAMS}} beams, {@levl +} odd, {1 / 3} left, {2 - 5} off, {} bare.`)).toBe('You fire 2 beams, {@levl +} odd, 0.33 left, −3 off, {} bare.');
    expect([readWords(GAME, mage(6), 'Plain.'), readWords(GAME, mage(6), undefined)]).toEqual(['Plain.', undefined]);
  });
});

describe('in the running game', () => {
  const ID = 'sys_wordformulas0001';
  const running = async () => {
    const db = await makeTestDb();
    const def = JSON.stringify(GAME);
    await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Wordwell', def, def]);
    await new Promise((resolve) => runtime.load(db, resolve));
    return db;
  };
  const save = (data) => { require_('../sheets/templates').applyDerived(ID, data); return data; };

  it('on every save, beside the sheet\'s other worked numbers; at the new level too while LEVEL_UP.EXE is open', async () => {
    await running();
    const saved = save({ wits: 14, _choices: { classes: [{ option: 'mage', level: 2 }] } });
    expect(saved._worked.words).toMatchObject({ [BEAMS]: 1, '@mage_level * 10': 20, '6 + @wits_mod': 8 });
    expect(saved._worked).not.toHaveProperty('levelWords');
    const leveling = save({ ...saved, _leveling: { list: 'classes', option: 'mage' } });
    expect([leveling._worked.words['@mage_level * 10'], leveling._worked.levelWords['@mage_level * 10'], leveling._worked.levelWords['6 + @wits_mod']]).toEqual([20, 30, 8]);
  });

  it('a gift\'s notice as the one given it reads it, each their own', async () => {
    const db = await running();
    for (const [who, level] of [['kes', 6], ['mo', 1]]) await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (?, ?, ?, 0)', [who, ID, JSON.stringify(mage(level))]);
    const notify = vi.fn();
    await giveItem(db, { emit: () => {} }, { system: ID, catalogue: ITEMS_CATALOGUE, id: 'ray', players: ['kes', 'mo'] }, notify);
    expect(Object.fromEntries(notify.mock.calls.map(([who, n]) => [who, n.holds]))).toEqual({ kes: 'WORKS CARRIED · You fire 2 beams.', mo: 'WORKS CARRIED · You fire 1 beams.' });
  });
});
