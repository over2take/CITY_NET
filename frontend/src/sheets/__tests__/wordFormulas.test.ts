import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { readWords, wordNumbers } from '../wordFormulas';

// Numbers in words (2026-12-22): a {formula} put in its place by the number the server worked out for the character.
const server = createRequire(import.meta.url)('../../../../backend/systemBuilder/wordFormulas.js');

describe('words read on a character', () => {
  it('each {formula} its number, spaces inside no matter; one with none, and bare braces, as typed', () => {
    const numbers = { 'if(@level >= 5, 2, 1)': 2, '@wits': -3, '1 / 3': 0.33 };
    expect(readWords('You fire {if(@level >= 5, 2, 1)} beams, { @wits } off, {1 / 3} left, {@levl} odd, {} bare.', numbers))
      .toBe('You fire 2 beams, −3 off, 0.33 left, {@levl} odd, {} bare.');
    expect([readWords('Plain.', numbers), readWords('{toString} {constructor}', {})]).toEqual(['Plain.', '{toString} {constructor}']);
  });

  it('as the server reads them itself, for a gift\'s notice', () => {
    const game = { format: 1, name: 'G', stats: [{ id: 'a', label: 'A', stats: [{ id: 'wits', label: 'Wits' }] }], moves: { list: [{ id: 'm', text: '{@wits - 14} and {@wits / 3} and {@oops +}' }] } };
    const text = game.moves.list[0].text;
    expect(readWords(text, server.wordsWorked(game, { wits: 10 }))).toBe(server.readWords(game, { wits: 10 }, text));
    expect(readWords(text, server.wordsWorked(game, { wits: 10 }))).toBe('−4 and 3.33 and {@oops +}');
  });

  it('only numbers taken from what a sheet carries', () => {
    expect(wordNumbers({ a: 1, b: 'x', c: null, d: NaN })).toEqual({ a: 1 });
    expect([wordNumbers(undefined), wordNumbers([1]), wordNumbers('x')]).toEqual([{}, {}, {}]);
  });
});
