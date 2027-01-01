import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { fixWords, formulasIn, insertInWords, sampleWords, wordShapes } from '../wordsBox';
import type { Definition } from '../systemsApi';

// The builder's WORDS boxes as logic (2026-12-22): formulas put in with their braces, and what the sample character reads.
const server = createRequire(import.meta.url)('../../../../backend/systemBuilder/wordFormulas.js');

describe('a words box', () => {
  it('finds the formulas the server finds, each once', () => {
    const text = 'You fire { if(@level >= 5, 2, 1) } beams, {@wits} and {@wits}, {} {  }.';
    expect(formulasIn(text)).toEqual(['if(@level >= 5, 2, 1)', '@wits']);
    expect(formulasIn(text)).toEqual([...new Set(server.formulasIn(text))]);
    const long = `{${'1'.repeat(1001)}}`;
    expect([formulasIn(long), server.formulasIn(long)]).toEqual([[], []]);
  });

  it('puts a name in with braces of its own, the cursor after them; a table\'s inside its ( )', () => {
    expect(insertInWords('You fire  beams.', 9, '@level')).toEqual({ text: 'You fire {@level} beams.', cursor: 17 });
    expect(insertInWords('', 0, 'floor()')).toEqual({ text: '{floor()}', cursor: 7 });
    expect(insertInWords('Hi', 99, '@wits')).toEqual({ text: 'Hi{@wits}', cursor: 9 });
  });

  it('inside a formula\'s braces, only the name; after them, braces again', () => {
    expect(insertInWords('{2 * }', 5, '@level')).toEqual({ text: '{2 * @level}', cursor: 11 });
    expect(insertInWords('{@level} ', 9, '@wits').text).toBe('{@level} {@wits}');
  });

  it('what the sample reads, with the values behind it; a slip said and left as typed', () => {
    const text = 'Fire {if(@level >= 5, 2, 1)} beams, {@level / 9} m, {@lvl} odd, {@wits} new.';
    const level = [{ id: 'level', label: 'Level', value: 3 }];
    expect(sampleWords(text, {
      'if(@level >= 5, 2, 1)': { ok: true, value: 1, reads: level }, '@level / 9': { ok: true, value: 1 / 3, reads: level },
      '@lvl': { ok: false, problem: 'No @lvl', name: 'lvl', suggest: 'level' }, '@wits': null,
    })).toEqual({
      reads: 'Fire 1 beams, 0.33 m, {@lvl} odd, {@wits} new.', of: 'Level 3',
      mistakes: [{ formula: '@lvl', problem: 'No @lvl', name: 'lvl', suggest: 'level' }],
    });
    expect(sampleWords('Plain.', {})).toEqual({ reads: null, of: '', mistakes: [] });
  });

  it('puts a misspelt name right in its own formula only', () => {
    const m = { formula: '@lvl + @lvl2', problem: '', name: 'lvl', suggest: 'level' };
    expect(fixWords('An @lvl, { @lvl + @lvl2 }, {@lvl}.', m)).toBe('An @lvl, { @level + @lvl2 }, {@lvl}.');
    expect(fixWords('{@x}', { formula: '@x', problem: '' })).toBe('{@x}');
  });

  it('the ready-made formulas only where the game has levels, each one the server reads', () => {
    const def = { format: 1, name: 'G', choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage', features: [] }] }] } as unknown as Definition;
    expect(wordShapes({ format: 1, name: 'G' } as unknown as Definition)).toEqual([]);
    const words = wordShapes(def).map((s) => `{${s.formula}}`).join(' ');
    expect(server.readWords(def, { _choices: { classes: [{ option: 'mage', level: 5 }] } }, words)).toBe('2 10 2');
  });
});
