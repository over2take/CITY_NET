/**
 * The builder's formula box (formula box 1; approved mockup docs/mockups/formula-box.html,
 * 2026-10-29): a modifier's amount, a requirement or a feature's uses read as the game reads it,
 * worked out for the sample character with every level at 3, or its mistake said before PUBLISH:
 * one that doesn't read, a name the system hasn't got (with the nearest real one), and an amount
 * reading a formula.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createRequire } from 'module';
import { makeTestDb } from './helpers/testDb.js';

process.env.JWT_SECRET = 'test-secret';
const require_ = createRequire(import.meta.url);
const { previewFormula, previewFormulas, SAMPLE_LEVEL, SAMPLE_OLD, MOST, nearest } = require_('../systemBuilder/formulaPreview');
const { elevatedUsers } = require_('../middleware/auth');
const systemsRoute = require_('../routes/systems.js');

const GM = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');
const EDITOR = jwt.sign({ username: 'ghost', isTemporary: true }, 'test-secret');

const DEF = {
  format: 1,
  name: 'Hearth',
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'str', label: 'Strength' }, { id: 'con', label: 'Constitution' }] }],
  samples: { str: 16, con: 14 },
  lookups: { mod: { bands: [{ upTo: 9, value: -1 }, { upTo: 13, value: 0 }, { value: 2 }] } },
  derived: [{ id: 'con_mod', label: 'CON modifier', formula: 'mod(@con)' }],
  core: { health: { model: 'pool' } },
  choices: [
    { id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'fighter', label: 'Fighter', features: [] }] },
  ],
};

describe('what a box reads of the gear (8a5c)', () => {
  it('@capacity worked out for the sample, @carried 0, a worn sum 0; each a name it knows, said in words', () => {
    const geared = { ...DEF, items: {
      types: [{ id: 'armor', label: 'ARMOR', one: 'Armor', columns: [{ id: 'weight', label: 'WEIGHT', kind: 'number' }] }],
      encumbrance: { column: 'weight', capacity: '@str * 10 + @con_mod' },
    } };
    const read = previewFormula(geared, '@capacity - @carried + @armor_weight', 'formula');
    expect(read).toMatchObject({ ok: true, value: 162 });
    expect(read.reads).toEqual([
      { id: 'capacity', label: 'Can carry', value: 162 }, { id: 'carried', label: 'Carried', value: 0 }, { id: 'armor_weight', label: 'Armor WEIGHT worn', value: 0 },
    ]);
    // Without encumbrance they are no names of the system's.
    expect(previewFormula(DEF, '@carried', 'formula')).toMatchObject({ ok: false, problem: "@carried isn't one of this system's names" });
  });
});

describe('a formula read for the box', () => {
  it('works out a level formula with every level at the sample level, saying each name it reads', () => {
    expect(SAMPLE_LEVEL).toBe(3);
    expect(previewFormula(DEF, '2 * @level', 'amount')).toEqual({ ok: true, value: 6, reads: [{ id: 'level', label: 'Level', value: 3 }] });
    expect(previewFormula(DEF, '@fighter_level + @classes_level', 'amount').value).toBe(6);
  });

  it('reads the sample\'s stats, its formulas worked out, tables and functions', () => {
    expect(previewFormula(DEF, '@str', 'amount')).toEqual({ ok: true, value: 16, reads: [{ id: 'str', label: 'Strength', value: 16 }] });
    expect(previewFormula(DEF, '@con_mod + 1', 'uses')).toEqual({ ok: true, value: 3, reads: [{ id: 'con_mod', label: 'CON modifier', value: 2 }] });
    expect(previewFormula(DEF, 'floor(@level / 2) + mod(@str)', 'amount').value).toBe(3);
    expect(previewFormula(DEF, '@str >= 13', 'requires').value).toBe(1);
    expect(previewFormula(DEF, '@con >= 15', 'requires').value).toBe(0);
  });

  it('a condition with a number\'s modifier (8d2a): @value its number, 2 for the sample; without saying so, a name it hasn\'t', () => {
    expect(previewFormula(DEF, '-2 * @value', 'formula', undefined, null, true)).toEqual({ ok: true, value: -4, reads: [{ id: 'value', label: 'its number', value: 2 }] });
    expect(previewFormula(DEF, '@value', 'formula')).toMatchObject({ ok: false, name: 'value' });
    expect(previewFormulas(DEF, [{ text: '@value', kind: 'formula', number: true }, { text: '@value', kind: 'formula', number: 'yes' }]).map((r) => r.ok)).toEqual([true, false]);
  });

  it('says a name the system hasn\'t got, and the nearest real one when there is one', () => {
    expect(previewFormula(DEF, '2 * @lvl', 'amount')).toEqual({ ok: false, problem: "@lvl isn't one of this system's names", name: 'lvl', suggest: 'level' });
    expect(previewFormula(DEF, '@strenght', 'requires')).toEqual({ ok: false, problem: "@strenght isn't one of this system's names", name: 'strenght' });
    expect(nearest('fightr_level', ['fighter_level', 'level'])).toBe('fighter_level');
    // A tie goes to the first named.
    expect(nearest('lvel', ['level', 'lvl'])).toBe('level');
  });

  it('refuses an amount reading a formula, as PUBLISH does, but not a requirement or uses', () => {
    expect(previewFormula(DEF, '@con_mod', 'amount')).toEqual({ ok: false, problem: '@con_mod is a formula: an amount reads stats as typed and levels' });
    expect(previewFormula(DEF, '@con_mod', 'requires').ok).toBe(true);
    expect(previewFormula(DEF, '@con_mod', 'uses').ok).toBe(true);
  });

  it('lets an amount read a level even where a formula has the same id', () => {
    const both = { ...DEF, derived: [...DEF.derived, { id: 'classes_level', formula: '1' }] };
    expect(previewFormula(both, '@classes_level', 'amount')).toMatchObject({ ok: true, value: 3 });
  });

  it('says what doesn\'t read, and that an empty box is empty', () => {
    expect(previewFormula(DEF, '2 * (@level', 'amount')).toMatchObject({ ok: false });
    expect(previewFormula(DEF, '2 * (@level', 'amount').problem).not.toBe('Empty');
    expect(previewFormula(DEF, '  ', 'amount')).toEqual({ ok: false, problem: 'Empty' });
    expect(previewFormula(DEF, 'nope(1)', 'amount').ok).toBe(false);
  });

  it('has no levels without a levelled list', () => {
    const flat = { ...DEF, choices: [] };
    expect(previewFormula(flat, '@level', 'amount')).toMatchObject({ ok: false, problem: "@level isn't one of this system's names" });
  });

  it('reads at most MOST formulas a request, a kind it doesn\'t know as a requirement', () => {
    const many = Array.from({ length: MOST + 5 }, () => ({ text: '1', kind: 'amount' }));
    expect(previewFormulas(DEF, many)).toHaveLength(MOST);
    expect(previewFormulas(DEF, [{ text: '@con_mod', kind: 'nonsense' }])[0].ok).toBe(true);
    expect(previewFormulas(DEF, 'not a list')).toEqual([]);
  });
});

describe('a roll\'s ADD and AGAINST, and a rest\'s amount (formula box 2)', () => {
  const ROLLING = {
    ...DEF,
    stats: [...DEF.stats, { id: 'skills', label: 'SKILLS', stats: [{ id: 'athletics', label: 'Athletics', tie: 'str' }] }],
    samples: { ...DEF.samples, athletics: 2 },
    derived: [...DEF.derived, { id: 'str_mod', label: 'STR modifier', formula: 'mod(@str)' }],
    rolls: [
      { id: 'save', label: 'Save', dice: [{ count: '1', sides: 20 }], add: '@this_mod', by: ['con'] },
      { id: 'skill', label: 'Skill', dice: [{ count: '2', sides: 6 }], add: '@this + @tie_mod', by: ['skills'] },
    ],
  };

  it('reads the first stat a roll is ROLLED BY as @this, with its modifier, and a skill\'s tie', () => {
    expect(previewFormula(ROLLING, '@this_mod + 1', 'add', undefined, 'save')).toEqual({
      ok: true, value: 3, reads: [{ id: 'this_mod', label: 'rolled stat\'s modifier', value: 2 }], rolling: 'Constitution',
    });
    expect(previewFormula(ROLLING, '@this + @tie_mod', 'add', undefined, 'skill')).toEqual({
      ok: true, value: 4, reads: [{ id: 'this', label: 'rolled stat', value: 2 }, { id: 'tie_mod', label: 'tied stat\'s modifier', value: 2 }], rolling: 'Athletics',
    });
    expect(previewFormula(ROLLING, '@tie', 'against', undefined, 'skill').value).toBe(16);
    // Stats, formulas and levels read as in any formula.
    expect(previewFormula(ROLLING, '@str_mod + @level', 'add', undefined, 'save').value).toBe(5);
  });

  it('knows a roll\'s own names only in a roll, and samples nothing for a roll it can\'t find', () => {
    expect(previewFormula(ROLLING, '@thsi', 'against', undefined, 'save')).toEqual({ ok: false, problem: '@thsi isn\'t one of this system\'s names', name: 'thsi', suggest: 'this' });
    expect(previewFormula(ROLLING, '@this', 'amount')).toMatchObject({ ok: false, name: 'this' });
    expect(previewFormula(ROLLING, '@this + 13', 'against', undefined, 'gone')).toEqual({ ok: true, value: 13, reads: [{ id: 'this', label: 'rolled stat', value: 0 }] });
  });

  it('works a rest\'s amount out with its dice as the least and the most, naming the character\'s own numbers', () => {
    expect(previewFormula(ROLLING, '1d8 + @con_mod', 'refill')).toEqual({ ok: true, value: 3, most: 10, reads: [{ id: 'con_mod', label: 'CON modifier', value: 2 }] });
    expect(previewFormula(ROLLING, '2d6', 'refill')).toEqual({ ok: true, value: 2, most: 12, reads: [] });
    expect(previewFormula(ROLLING, '@athletics d4', 'refill')).toMatchObject({ value: 2, most: 8 });
    expect(previewFormula(ROLLING, '5', 'refill')).toEqual({ ok: true, value: 5, reads: [] });
    // Levels too (rest levels), at the sample level.
    expect(previewFormula(ROLLING, '@level d6', 'refill')).toEqual({ ok: true, value: 3, most: 18, reads: [{ id: 'level', label: 'Level', value: 3 }] });
    // A sheet field reads by its label too.
    expect(previewFormula(ROLLING, '@hp_max', 'refill').reads).toEqual([{ id: 'hp_max', label: expect.any(String), value: 10 }]);
  });

  it('says a rest amount\'s mistakes: a name it hasn\'t got, a table, dice that don\'t read', () => {
    expect(previewFormula(ROLLING, '@con_md', 'refill')).toEqual({ ok: false, problem: '@con_md isn\'t one of this system\'s names', name: 'con_md', suggest: 'con_mod' });
    expect(previewFormula(ROLLING, 'mod(@con)', 'refill').ok).toBe(false);
    expect(previewFormula(ROLLING, '1d1', 'refill')).toEqual({ ok: false, problem: 'A die has 2 to 1000 sides' });
  });

  it('takes the new kinds and a roll in a request', () => {
    expect(previewFormulas(ROLLING, [{ text: '@this', kind: 'add', roll: 'save' }, { text: '1d4', kind: 'refill' }]).map((r) => [r.value, r.most])).toEqual([[14, undefined], [1, 4]]);
  });
});

describe('the route', () => {
  let app;
  beforeEach(async () => {
    elevatedUsers.add('ghost');
    const db = await makeTestDb();
    app = express();
    app.use(express.json());
    app.use('/api/systems', systemsRoute(db));
  });
  afterEach(() => elevatedUsers.delete('ghost'));
  const post = (body, token = GM) => request(app).post('/api/systems/preview-formulas').set({ Authorization: `Bearer ${token}` }).send(body);

  it('reads each formula against the draft sent', async () => {
    const res = await post({ definition: DEF, formulas: [{ text: '2 * @level', kind: 'amount' }, { text: '@lvl', kind: 'amount' }] });
    expect(res.status).toBe(200);
    expect(res.body.sampleLevel).toBe(3);
    expect(res.body.results.map((r) => r.ok)).toEqual([true, false]);
    expect(res.body.results[0].value).toBe(6);
  });

  it('refuses a draft it can\'t read at all', async () => {
    expect((await post({ definition: 'nope', formulas: [] })).status).toBe(400);
  });

  it('is the main admin\'s alone', async () => {
    expect((await post({ definition: DEF, formulas: [] }, EDITOR)).status).toBe(403);
    expect((await request(app).post('/api/systems/preview-formulas').send({ definition: DEF })).status).toBe(401);
  });
});

describe('a formula of STATS & RULES (formula box 3)', () => {
  it('reads stats, other formulas and tables, and says a name the system hasn\'t got with the nearest', () => {
    expect(previewFormula(DEF, '@con_mod + @str', 'formula')).toEqual({ ok: true, value: 18, reads: [
      { id: 'con_mod', label: 'CON modifier', value: 2 }, { id: 'str', label: 'Strength', value: 16 },
    ] });
    expect(previewFormula(DEF, '@strr + 1', 'formula')).toEqual({ ok: false, problem: '@strr isn\'t one of this system\'s names', name: 'strr', suggest: 'str' });
    expect(previewFormulas(DEF, [{ text: '@con_mod', kind: 'formula' }])[0].ok).toBe(true);
  });
});

describe('a cost of raising a stat (7f2b, SPEND XP)', () => {
  it('reads the stat as it is and as it will be, the sample raising one from SAMPLE_OLD', () => {
    expect(SAMPLE_OLD).toBe(2);
    expect(previewFormula(DEF, '@new * 5 + @old + @str', 'cost')).toEqual({ ok: true, value: 33, reads: [
      { id: 'new', label: 'New rating', value: 3 }, { id: 'old', label: 'Rating now', value: 2 }, { id: 'str', label: 'Strength', value: 16 },
    ] });
    expect(previewFormula(DEF, '@nwe * 5', 'cost')).toEqual({ ok: false, problem: '@nwe isn\'t one of this system\'s names', name: 'nwe', suggest: 'new' });
    expect(previewFormulas(DEF, [{ text: '@old', kind: 'cost' }])[0]).toMatchObject({ ok: true, value: 2 });
  });

  it('a cost\'s own names only in a cost: never in an option\'s, read as a formula', () => {
    expect(previewFormulas(DEF, [{ text: '@new * 5', kind: 'formula' }, { text: '20 - @str', kind: 'formula' }])).toEqual([
      expect.objectContaining({ ok: false, name: 'new' }),
      { ok: true, value: 4, reads: [{ id: 'str', label: 'Strength', value: 16 }] },
    ]);
  });
});

describe('IMPROVE BY USE\'s boxes (7f3a2)', () => {
  const USED = { ...DEF, core: { ...DEF.core, advancement: ['use'] }, improve: { stats: 'abilities' } };
  it('dice and formulas as a rest\'s amount, reading @this as the sample\'s first stat that improves', () => {
    expect(previewFormula(USED, 'd100', 'improve')).toEqual({ ok: true, value: 1, most: 100, reads: [] });
    expect(previewFormula(USED, '@this', 'improve')).toEqual({ ok: true, value: 16, reads: [{ id: 'this', label: 'Strength', value: 16 }] });
    expect(previewFormula(USED, '1d10 + @con', 'improve')).toMatchObject({ ok: true, value: 15, most: 24 });
    expect(previewFormula(USED, '@thsi', 'improve')).toMatchObject({ ok: false, name: 'thsi', suggest: 'this' });
    // With nothing to improve, @this reads 0; a rest's amount never has it.
    expect(previewFormula({ ...DEF, stats: [] }, '@this', 'improve')).toMatchObject({ ok: true, value: 0, reads: [{ id: 'this', label: 'the stat', value: 0 }] });
    expect(previewFormula(USED, '@this', 'refill')).toMatchObject({ ok: false, name: 'this' });
    expect(previewFormulas(USED, [{ text: '@this + 1', kind: 'improve' }])[0]).toMatchObject({ ok: true, value: 17 });
  });
});
